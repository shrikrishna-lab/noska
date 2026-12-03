export const MAX_REMINDER_EMAILS_PER_HOUR = 10;
export const MAX_REMINDER_EMAILS_PER_DAY = 30;

export interface ReminderRowLike {
  id: string;
  user_id: string;
  title: string;
  body?: string | null;
  remind_at: string;
  status: string;
  email_notify: boolean;
  delivered_at?: string | null;
}

export function validateReminderSendRequest(params: {
  callerUserId: string;
  ownerEmail: string | null | undefined;
  requestedRecipient?: string | null;
  reminder: ReminderRowLike | null;
  recentHourCount: number;
  recentDayCount: number;
}): { ok: true; to: string } | { ok: false; status: number; error: string } {
  const ownerEmail = (params.ownerEmail || "").trim().toLowerCase();
  if (!ownerEmail || !ownerEmail.includes("@")) {
    return { ok: false, status: 400, error: "Reminder owner has no verified email address" };
  }

  if (params.requestedRecipient && params.requestedRecipient.trim()) {
    const requested = params.requestedRecipient.trim().toLowerCase();
    if (requested !== ownerEmail) {
      return { ok: false, status: 403, error: "Forbidden: recipient must match reminder owner" };
    }
  }

  if (!params.reminder) {
    return { ok: false, status: 404, error: "Reminder not found" };
  }

  if (params.reminder.user_id !== params.callerUserId) {
    return { ok: false, status: 403, error: "Forbidden: reminder belongs to another account" };
  }

  if (params.reminder.status !== "pending" || params.reminder.delivered_at) {
    return { ok: false, status: 409, error: "Reminder is not in a sendable pending state" };
  }

  if (!params.reminder.email_notify) {
    return { ok: false, status: 409, error: "Email delivery is disabled for this reminder" };
  }

  if (params.recentHourCount >= MAX_REMINDER_EMAILS_PER_HOUR || params.recentDayCount >= MAX_REMINDER_EMAILS_PER_DAY) {
    return { ok: false, status: 429, error: "Per-account reminder email rate limit exceeded" };
  }

  return { ok: true, to: ownerEmail };
}
