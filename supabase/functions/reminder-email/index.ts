import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js";
import { renderEmailShell, escEmail } from "../_shared/email/system.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const authHeader = req.headers.get("Authorization") ?? "";

  if (!supabaseUrl || !serviceKey) {
    return Response.json({ error: "Server not configured" }, { status: 500, headers: corsHeaders });
  }

  // Verify the caller is an authenticated user via Supabase JWT
  const userClient = createClient(supabaseUrl, anonKey || serviceKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: authError } = await userClient.auth.getUser();
  if (authError || !userData?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
  }

  const body = await req.json().catch(() => ({})) as {
    title?: string;
    dueDate?: string;
    priority?: string;
    recipientEmail?: string;
    pageTitle?: string;
  };

  const title = (body.title || "").trim();
  if (!title) {
    return Response.json({ error: "Reminder title is required" }, { status: 400, headers: corsHeaders });
  }

  const targetEmail = (body.recipientEmail || userData.user.email || "").trim();
  if (!targetEmail || !targetEmail.includes("@")) {
    return Response.json({ error: "No valid recipient email available" }, { status: 400, headers: corsHeaders });
  }

  const resendKey = Deno.env.get("RESEND_API_KEY") ?? "";
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || Deno.env.get("FROM_EMAIL") || "Noska <notifications@noska.ai>";
  const appOrigin = (Deno.env.get("APP_ORIGIN") ?? "https://app.noska.ai").replace(/\/+$/, "");

  if (!resendKey) {
    return Response.json(
      { error: "Email delivery is not configured (RESEND_API_KEY missing)" },
      { status: 503, headers: corsHeaders }
    );
  }

  const dueFormatted = body.dueDate ? new Date(body.dueDate).toLocaleString() : "Scheduled now";
  const priorityLabel = (body.priority || "medium").toUpperCase();
  const safeTitle = escEmail(title);
  const safeDue = escEmail(dueFormatted);
  const safePage = body.pageTitle ? escEmail(body.pageTitle) : "";

  const html = renderEmailShell({
    subject: `Reminder: ${title}`,
    preheader: `${title} (${dueFormatted})`,
    heading: "Noska Reminder",
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;color:#111827;font-weight:600;">${safeTitle}</p>
      <p style="margin:0 0 8px;font-size:13px;color:#4b5563;">Scheduled for: <strong>${safeDue}</strong></p>
      <p style="margin:0 0 8px;font-size:13px;color:#4b5563;">Priority: <strong>${escEmail(priorityLabel)}</strong></p>
      ${safePage ? `<p style="margin:0 0 12px;font-size:13px;color:#4b5563;">Linked page: <strong>${safePage}</strong></p>` : ""}
      <p style="margin:16px 0 0;">
        <a href="${escEmail(appOrigin)}/inbox" style="display:inline-block;padding:10px 18px;background:#111827;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
          Open Noska Inbox
        </a>
      </p>
    `,
  });

  const resendRes = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [targetEmail],
      subject: `Reminder: ${title}`,
      html,
    }),
  });

  const resendJson = await resendRes.json().catch(() => ({}));
  if (!resendRes.ok) {
    return Response.json(
      { error: resendJson?.message || "Failed to send reminder email" },
      { status: 502, headers: corsHeaders }
    );
  }

  return Response.json({ ok: true, id: resendJson?.id || null, to: targetEmail }, { headers: corsHeaders });
});
