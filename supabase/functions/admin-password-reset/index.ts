import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js"
import { renderEmailShell, renderDataRows, escEmail } from "../_shared/email/system.ts"

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? ""
const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
const supabase = createClient(supabaseUrl, supabaseKey)

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? ""
const FROM_EMAIL = Deno.env.get("FROM_EMAIL") ?? "onboarding@resend.dev"
const APP_URL = Deno.env.get("APP_URL") ?? "http://127.0.0.1:5174"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, apikey, x-client-info, baggage, traceparent, sentry-trace",
}

async function sendResetEmail(to: string, token: string, adminName: string) {
  if (!RESEND_API_KEY) {
    console.error("Resend not configured")
    return { error: "Resend not configured" }
  }

  const resetLink = `${APP_URL}/control/reset-password?token=${token}`

  const html = renderEmailShell({
    preview: "Reset your Noska admin password",
    eyebrow: "Admin security",
    headline: "Reset your admin password",
    bodyHtml: `<p style="margin:0 0 14px 0;">Hi ${escEmail(adminName)}, a password reset was requested for your Noska Admin account.</p>
      ${renderDataRows([
        { label: "Account", value: adminName },
        { label: "Expires in", value: "1 hour" },
      ])}`,
    ctaLabel: "Reset password",
    ctaUrl: resetLink,
    ctaNote: `If the button doesn't open, copy this link: ${resetLink}`,
    footerReason: "If you didn't request this admin password reset, ignore this email.",
  })
  const text = `Hi ${adminName},\n\nReset your Noska admin password (link expires in 1 hour):\n${resetLink}\n\nIf you didn't request this, ignore this email.\n\n— Noska Admin`

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [to],
        subject: "Reset your Noska admin password",
        html,
        text,
      }),
    })

    if (!res.ok) {
      const err = await res.text()
      console.error("Resend error:", res.status, err)
      return { error: `Resend API error: ${res.status}` }
    }

    return { success: true }
  } catch (err) {
    console.error("Failed to send reset email:", err)
    return { error: err instanceof Error ? err.message : "Unknown error" }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    })
  }

  let body: { action?: string; email?: string; token?: string; password?: string }
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    })
  }

  const { action, email, token, password } = body

  if (!action) {
    return new Response(JSON.stringify({ error: "Missing action" }), {
      status: 400,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    })
  }

  // ── ACTION: request ──
  if (action === "request") {
    if (!email) {
      return new Response(JSON.stringify({ error: "Email is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      })
    }

    // Call the RPC to generate/store the token
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      "request_admin_password_reset",
      { p_email: email }
    )

    if (rpcError || !rpcData || !(rpcData as any).success) {
      const msg = (rpcData as any)?.error || rpcError?.message || "Failed to request reset"
      return new Response(JSON.stringify({ success: false, error: msg }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      })
    }

    const resetToken = (rpcData as any).token

    // Get admin name for the email
    const { data: adminData } = await supabase
      .from("admin_users")
      .select("name")
      .eq("email", email.toLowerCase())
      .maybeSingle()

    const adminName = (adminData as any)?.name || "Admin"

    // Send the reset email
    const emailResult = await sendResetEmail(email, resetToken, adminName)

    if (emailResult.error) {
      return new Response(
        JSON.stringify({ success: false, error: `Token created but email failed: ${emailResult.error}` }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      )
    }

    return new Response(
      JSON.stringify({ success: true, message: "Reset link sent to your email" }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    )
  }

  // ── ACTION: reset ──
  if (action === "reset") {
    if (!token || !password) {
      return new Response(JSON.stringify({ error: "Token and password are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      })
    }

    const { data: rpcData, error: rpcError } = await supabase.rpc(
      "reset_admin_password_with_token",
      { p_token: token, p_password: password }
    )

    if (rpcError || !rpcData || !(rpcData as any).success) {
      const msg = (rpcData as any)?.error || rpcError?.message || "Failed to reset password"
      return new Response(JSON.stringify({ success: false, error: msg }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      })
    }

    return new Response(
      JSON.stringify({ success: true, message: "Password reset successfully" }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    )
  }

  return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), {
    status: 400,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  })
})
