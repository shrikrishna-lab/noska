import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js"
import { renderEmailShell, renderTicketStrip, renderDataRows, escEmail } from "../_shared/email/system.ts"

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? ""
const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
const supabase = createClient(supabaseUrl, supabaseKey)

function generateCode(): string {
  // Unambiguous alphabet (no 0/O/1/I) so codes read correctly from emails.
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")
}

async function clerkApi(path: string, method: string, body?: unknown): Promise<Response | null> {
  const key = Deno.env.get("CLERK_SECRET_KEY")
  if (!key) return null
  return fetch(`https://api.clerk.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  })
}

async function getResendConfig(): Promise<{ apiKey: string; fromEmail: string }> {
  const envKey = Deno.env.get("RESEND_API_KEY") ?? ""
  const envFrom = Deno.env.get("FROM_EMAIL") ?? ""
  if (envKey && envFrom) return { apiKey: envKey, fromEmail: envFrom }
  try {
    const { data } = await supabase
      .from("platform_settings")
      .select("key, value")
      .in("key", ["resend_api_key", "from_email"])
    const map: Record<string, string> = {}
    if (data) for (const row of data) map[row.key] = String(row.value ?? "")
    return {
      apiKey: map.resend_api_key || envKey,
      fromEmail: map.from_email || envFrom || "onboarding@resend.dev",
    }
  } catch {
    return { apiKey: envKey, fromEmail: envFrom || "onboarding@resend.dev" }
  }
}

Deno.serve(async (req: Request) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "*",
    "Content-Type": "application/json",
  }

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers })
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers })
  }

  try {
    const respond = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers })

    const authHeader = req.headers.get("Authorization") ?? ""
    const sessionToken = authHeader.replace(/^Bearer\s+/i, "").trim()
    if (!sessionToken) return respond({ error: "Unauthorized" }, 401)

    const { data: adminId, error: authErr } = await supabase.rpc("require_admin_role", {
      p_token: sessionToken,
      p_min_role: "support",
    })
    if (authErr) return respond({ error: "Forbidden" }, 403)
    const approvedBy = typeof adminId === "string" && adminId ? adminId : null

    const body = await req.json()
    const waitlistId = body.waitlist_id as string | undefined
    const adminName = body.admin_name as string | undefined

    if (!waitlistId) return respond({ error: "waitlist_id is required" }, 400)

    const { data: entry, error: fetchErr } = await supabase
      .from("waitlist_entries")
      .select("id, name, email, status")
      .eq("id", waitlistId)
      .single()

    if (fetchErr || !entry) return respond({ error: "Waitlist entry not found" }, 404)
    if (entry.status === "invited" || entry.status === "accepted") {
      return respond({ error: "Already approved" }, 409)
    }

    const inviteCode = generateCode()
    const now = new Date().toISOString()
    // www host is canonical — the apex (noska.me) only 308-redirects to it.
    const appUrl = Deno.env.get("PUBLIC_SITE_URL") ?? "https://www.noska.me"
    const inviteUrl = `${appUrl}/invite/${inviteCode}`
    const redirectUrl = `${appUrl}/sso-callback`

    let clerkInvitationId: string | null = null
    let clerkInvitationUrl: string | null = null

    const clerkRes = await clerkApi("/invitations", "POST", {
      email_address: entry.email,
      redirect_url: redirectUrl,
    })
    if (clerkRes && clerkRes.ok) {
      const clerkData = await clerkRes.json()
      clerkInvitationId = clerkData.id ?? null
      clerkInvitationUrl = clerkData.url ?? null
    } else {
      if (clerkRes) {
        console.error("Clerk invitation failed:", clerkRes.status, await clerkRes.text().catch(() => ""))
      }
    }

    const { error: updateErr } = await supabase
      .from("waitlist_entries")
      .update({
        status: "invited",
        invite_sent: true,
        invite_code: inviteCode,
        approved_at: now,
        approved_by: approvedBy,
        email_status: "pending",
        email_queued_at: now,
        ...(clerkInvitationId ? { clerk_entry_id: clerkInvitationId } : {}),
      })
      .eq("id", waitlistId)

    if (updateErr) return respond({ error: "Failed to update entry" }, 500)

    await supabase
      .from("approved_emails")
      .upsert({
        email: entry.email,
        waitlist_entry_id: waitlistId,
        invite_sent: true,
        status: "invited",
      }, { onConflict: "email" })

    const config = await getResendConfig()
    let emailSent = false
    let emailError: string | null = null

    if (!config.apiKey) {
      emailError = "No email provider configured — set RESEND_API_KEY as a function secret or add resend_api_key in Admin → Settings → Email. The invite link below can be shared manually."
      console.error("[approve-waitlist] email skipped:", emailError)
    } else {
      const targetUrl = clerkInvitationUrl ?? inviteUrl
      const html = renderEmailShell({
        preview: "You're in — your Noska invite code is ready.",
        eyebrow: "Waitlist",
        headline: "You're in",
        bodyHtml: `<p style="margin:0 0 14px 0;">Hi ${escEmail(entry.name || "there")}, your waitlist request has been approved. Use the invite code below to create your account.</p>
          ${renderTicketStrip("Invite code", inviteCode)}
          ${renderDataRows([
            { label: "Status", value: "Approved" },
            { label: "Workspace", value: "Ready to claim" },
            { label: "Code entry", value: `${appUrl}/code` },
          ])}`,
        ctaLabel: "Open Noska",
        ctaUrl: targetUrl,
        ctaNote: `Or enter ${inviteCode} at ${appUrl}/code`,
        footerReason: "If you didn't request access to Noska, ignore this email.",
      })
      const text = `Hi ${entry.name || "there"},\n\nYou're in. Your Noska waitlist request has been approved.\n\nInvite code: ${inviteCode}\nOpen Noska: ${targetUrl}\nOr enter the code at ${appUrl}/code\n\n— Noska`

      try {
        const emailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: config.fromEmail,
            to: entry.email,
            subject: "You're approved for Noska",
            html,
            text,
            click_tracking: true,
            open_tracking: true,
          }),
        })

        if (emailRes.ok) {
          emailSent = true
        } else {
          const errBody = await emailRes.text().catch(() => "")
          console.error("[approve-waitlist] Resend error:", emailRes.status, errBody)
          let reason = `Resend returned ${emailRes.status}`
          try {
            const parsed = JSON.parse(errBody) as { message?: string; name?: string }
            if (parsed?.message) reason = parsed.message
          } catch { /* keep status-line reason */ }
          if (config.fromEmail.endsWith("@resend.dev") && emailRes.status === 403) {
            reason += " — resend.dev senders can only email your own account address. Verify a domain in Resend and set from_email in Admin → Settings → Email."
          }
          emailError = reason
        }
      } catch (err) {
        emailError = err instanceof Error ? err.message : "Unknown error contacting Resend"
        console.error("[approve-waitlist] Resend request threw:", err)
      }
    }

    // Reflect the real delivery attempt on the row so the admin table stops
    // showing a permanent "Queued" for mail that never went out.
    const finalEmailStatus = emailSent ? "sent" : config.apiKey ? "failed" : "pending"
    await supabase
      .from("waitlist_entries")
      .update({
        email_status: finalEmailStatus,
        ...(emailSent ? { email_sent_at: new Date().toISOString() } : {}),
      })
      .eq("id", waitlistId)

    // Best-effort: persist the failure reason when the email_error column
    // exists (see migration 20260907000001). Never blocks approval.
    if (emailError) {
      const { error: emailErrWriteError } = await supabase
        .from("waitlist_entries")
        .update({ email_error: emailError })
        .eq("id", waitlistId)
      if (emailErrWriteError) console.warn("[approve-waitlist] email_error column not present; reason only returned to admin UI")
    }

    return respond({
      success: true,
      invite_code: inviteCode,
      invite_url: inviteUrl,
      email_sent: emailSent,
      email_error: emailError,
      clerk_invitation_id: clerkInvitationId,
      clerk_invitation_url: clerkInvitationUrl,
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Internal error" }), {
      status: 500,
      headers,
    })
  }
})
