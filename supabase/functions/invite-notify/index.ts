import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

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

  const { data: userRes, error: userErr } = await db.auth.getUser(jwt);
  if (userErr || !userRes?.user) {
    return Response.json({ error: "Invalid session" }, { status: 401, headers: CORS });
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

  const inviterName = String(body.inviter_name ?? userRes.user.email ?? "A teammate").trim();
  const targetName = String(body.target_name ?? (kind === "org" ? "a workspace" : "a page")).trim();
  const role = String(body.role ?? "editor").trim();
  const acceptUrl = `${appOrigin}/accept-invite?token=${encodeURIComponent(token)}&kind=${kind}`;

  const subject = `${inviterName} invited you to ${targetName} on Noska`;
  const text = `${inviterName} invited you (${role}) to "${targetName}" on Noska.\n\nAccept invitation: ${acceptUrl}\n\nThis invitation expires in 7 days.`;
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111;background:#fff;">
  <p style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#737373;margin:0 0 12px;">Noska</p>
  <h2 style="font-size:18px;font-weight:600;margin:0 0 8px;">You're invited to ${escapeHtml(targetName)}</h2>
  <p style="font-size:14px;line-height:1.55;color:#404040;margin:0 0 20px;">
    <strong>${escapeHtml(inviterName)}</strong> invited you as <strong>${escapeHtml(role)}</strong>. Click below to accept and open it directly.
  </p>
  <a href="${escapeHtml(acceptUrl)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#111;color:#fff;text-decoration:none;font-size:13px;font-weight:500;">Accept Invitation</a>
  <p style="font-size:12px;color:#737373;margin:20px 0 0;">This link expires in 7 days.</p>
</div>`;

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
