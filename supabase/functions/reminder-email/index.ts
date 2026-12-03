import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js";
import { renderEmailShell, escEmail } from "../_shared/email/system.ts";
import { verifyClerkJwt } from "../_shared/core/clerk_jwt.ts";
import {
  MAX_REMINDER_EMAILS_PER_DAY,
  MAX_REMINDER_EMAILS_PER_HOUR,
  validateReminderSendRequest,
  type ReminderRowLike,
} from "./security.ts";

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
  const bearerToken = authHeader.replace(/^Bearer\s+/i, "").trim();

  if (!supabaseUrl || !serviceKey) {
    return Response.json({ error: "Server not configured" }, { status: 500, headers: corsHeaders });
  }
  if (!bearerToken) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
  }

  const serviceClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Resolve caller identity via Supabase Auth JWT or verified Clerk RS256 JWT
  let callerUserId: string | null = null;
  let callerEmail: string | null = null;

  const userClient = createClient(supabaseUrl, anonKey || serviceKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData } = await userClient.auth.getUser().catch(() => ({ data: { user: null } }));
  if (userData?.user?.id) {
    callerUserId = userData.user.id;
    callerEmail = userData.user.email ?? null;
  } else {
    const clerkPayload = await verifyClerkJwt(bearerToken);
    if (clerkPayload?.sub) {
      const { data: resolvedUuid } = await serviceClient.rpc("resolve_user" as any, { p_sub: clerkPayload.sub }).catch(() => ({ data: null }));
      callerUserId = typeof resolvedUuid === "string" ? resolvedUuid : clerkPayload.sub;
    }
  }

  if (!callerUserId) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
  }

  const body = await req.json().catch(() => ({})) as {
    reminderId?: string;
    recipientEmail?: string;
  };

  const reminderId = (body.reminderId || "").trim();
  if (!reminderId) {
    return Response.json({ error: "reminderId is required" }, { status: 400, headers: corsHeaders });
  }

  if (!callerEmail) {
    const { data: adminUser } = await serviceClient.auth.admin.getUserById(callerUserId).catch(() => ({ data: { user: null } }));
    callerEmail = adminUser?.user?.email ?? null;
  }

  const { data: reminderRow, error: remError } = await serviceClient
    .from("reminders")
    .select("id, user_id, title, body, remind_at, status, email_notify, delivered_at")
    .eq("id", reminderId)
    .maybeSingle();

  if (remError) {
    return Response.json({ error: "Failed to load reminder" }, { status: 500, headers: corsHeaders });
  }

  const now = Date.now();
  const oneHourAgo = new Date(now - 60 * 60_000).toISOString();
  const oneDayAgo = new Date(now - 24 * 60 * 60_000).toISOString();

  const [{ count: hourCount }, { count: dayCount }] = await Promise.all([
    serviceClient
      .from("reminder_email_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id", callerUserId)
      .gte("sent_at", oneHourAgo),
    serviceClient
      .from("reminder_email_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id", callerUserId)
      .gte("sent_at", oneDayAgo),
  ]);

  const check = validateReminderSendRequest({
    callerUserId,
    ownerEmail: callerEmail,
    requestedRecipient: body.recipientEmail,
    reminder: (reminderRow as ReminderRowLike | null) ?? null,
    recentHourCount: hourCount ?? 0,
    recentDayCount: dayCount ?? 0,
  });

  if (!check.ok) {
    return Response.json(
      {
        error: check.error,
        limits: { perHour: MAX_REMINDER_EMAILS_PER_HOUR, perDay: MAX_REMINDER_EMAILS_PER_DAY },
      },
      { status: check.status, headers: corsHeaders }
    );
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

  // Shared server-side claim/deduplication so concurrent clients cannot double-send
  const claimToken = crypto.randomUUID();
  const { data: claimedRows, error: claimError } = await serviceClient.rpc("claim_reminder_email", {
    p_reminder_id: reminderId,
    p_user_id: callerUserId,
    p_claim_token: claimToken,
  });

  const claimed = Array.isArray(claimedRows) ? claimedRows[0] : claimedRows;
  if (claimError || !claimed) {
    return Response.json(
      { error: "Reminder email already claimed, sent, or cancelled" },
      { status: 409, headers: corsHeaders }
    );
  }

  const dueFormatted = claimed.remind_at ? new Date(claimed.remind_at).toLocaleString() : "Scheduled now";
  const safeTitle = escEmail(claimed.title);
  const safeDue = escEmail(dueFormatted);
  const safeBody = claimed.body ? escEmail(claimed.body) : "";

  const html = renderEmailShell({
    subject: `Reminder: ${claimed.title}`,
    preheader: `${claimed.title} (${dueFormatted})`,
    heading: "Noska Reminder",
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;color:#111827;font-weight:600;">${safeTitle}</p>
      <p style="margin:0 0 8px;font-size:13px;color:#4b5563;">Scheduled for: <strong>${safeDue}</strong></p>
      ${safeBody ? `<p style="margin:0 0 12px;font-size:13px;color:#4b5563;">${safeBody}</p>` : ""}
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
      to: [check.to],
      subject: `Reminder: ${claimed.title}`,
      html,
    }),
  });

  const resendJson = await resendRes.json().catch(() => ({}));
  if (!resendRes.ok) {
    // Release claim so failed sends can be retried
    await serviceClient
      .from("reminders")
      .update({ email_claim_token: null, email_claimed_at: null, updated_at: new Date().toISOString() })
      .eq("id", reminderId)
      .eq("email_claim_token", claimToken);
    return Response.json(
      { error: resendJson?.message || "Failed to send reminder email" },
      { status: 502, headers: corsHeaders }
    );
  }

  const deliveredAt = new Date().toISOString();
  await Promise.all([
    serviceClient
      .from("reminders")
      .update({
        status: "sent",
        delivered_at: deliveredAt,
        updated_at: deliveredAt,
      })
      .eq("id", reminderId)
      .eq("email_claim_token", claimToken),
    serviceClient.from("reminder_email_log").insert({
      user_id: callerUserId,
      reminder_id: reminderId,
      sent_at: deliveredAt,
    }),
  ]);

  return Response.json({ ok: true, id: resendJson?.id || null, to: check.to, deliveredAt }, { headers: corsHeaders });
});
