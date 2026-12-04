import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { verifyClerkJwtDetailed } from "../_shared/core/clerk_jwt.ts";
import { renderEmailShell, renderDataRows, escEmail } from "../_shared/email/system.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: CORS });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const resendKey = Deno.env.get("RESEND_API_KEY") ?? "";
  const fromEmail = Deno.env.get("FROM_EMAIL") || "Noska <notifications@noska.ai>";
  const appOrigin = (Deno.env.get("APP_ORIGIN") ?? "https://app.noska.ai").replace(/\/+$/, "");

  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!jwt) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: CORS });
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let callerEmailFallback: string | null = null;
  const clerk = await verifyClerkJwtDetailed(jwt);
  if (clerk.isClerk) {
    if (!clerk.sub) {
      return Response.json(
        { error: clerk.reason === "expired" ? "Session expired" : "Invalid session" },
        { status: 401, headers: CORS },
      );
    }
  } else {
    const { data: userRes, error: userErr } = await db.auth.getUser(jwt);
    if (userErr || !userRes?.user) {
      return Response.json({ error: "Invalid session" }, { status: 401, headers: CORS });
    }
    callerEmailFallback = userRes.user.email ?? null;
  }

  if (!resendKey) {
    return Response.json({ sent: false, reason: "RESEND_NOT_CONFIGURED" }, { status: 200, headers: CORS });
  }

  const body = await req.json().catch(() => ({})) as {
    kind?: "page" | "org";
    invite_token?: string;
    recipient_email?: string;
    inviter_name?: string;
    target_name?: string;
    role?: string;
  };

  const kind = body.kind === "org" ? "org" : "page";
  const token = String(body.invite_token ?? "").trim();
  const recipient = String(body.recipient_email ?? "").trim().toLowerCase();
  if (!token || !recipient) {
    return Response.json({ error: "Missing invite_token or recipient_email" }, { status: 400, headers: CORS });
  }

  const inviterName = String(body.inviter_name ?? callerEmailFallback ?? "A teammate").trim();
  const targetName = String(body.target_name ?? (kind === "org" ? "a workspace" : "a page")).trim();
  const role = String(body.role ?? "editor").trim();
  const acceptUrl = `${appOrigin}/accept-invite?token=${encodeURIComponent(token)}&kind=${kind}`;

  const subject = `${inviterName} invited you to ${targetName} on Noska`;
  const text = `${inviterName} invited you (${role}) to "${targetName}" on Noska.\n\nAccept invite: ${acceptUrl}\n\nThis invitation expires in 7 days.`;
  const html = renderEmailShell({
    preview: `${inviterName} invited you to ${targetName}`,
    eyebrow: kind === "org" ? "Workspace invitation" : "Page invitation",
    headline: `${inviterName} invited you to ${targetName}`,
    bodyHtml: `<p style="margin:0 0 14px 0;">${escEmail(inviterName)} invited you to collaborate on ${escEmail(targetName)} in Noska.</p>
      ${renderDataRows([
        { label: "Invited by", value: inviterName },
        { label: kind === "org" ? "Workspace" : "Page", value: targetName },
        { label: "Role", value: role },
        { label: "Expires", value: "In 7 days" },
      ])}`,
    ctaLabel: "Accept invite",
    ctaUrl: acceptUrl,
    ctaNote: "You'll join once you accept. Nothing is shared until you do.",
    footerReason: "If you weren't expecting this invitation, ignore this email — no account is created.",
  });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [recipient],
      subject,
      text,
      html,
    }),
  });

  if (!res.ok) {
    return Response.json({ sent: false, status: res.status }, { status: 200, headers: CORS });
  }
  return Response.json({ sent: true }, { status: 200, headers: CORS });
});
