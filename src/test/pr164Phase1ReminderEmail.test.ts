import { describe, expect, it } from "vitest";
import {
  MAX_REMINDER_EMAILS_PER_DAY,
  MAX_REMINDER_EMAILS_PER_HOUR,
  validateReminderSendRequest,
  type ReminderRowLike,
} from "../../supabase/functions/reminder-email/security";

const baseReminder: ReminderRowLike = {
  id: "rem-1",
  user_id: "user-a",
  title: "Review PR",
  body: "Check security",
  remind_at: "2026-12-03T18:00:00.000Z",
  status: "pending",
  email_notify: true,
  delivered_at: null,
};

describe("Phase 1.2: reminder-email authorization, state, and rate limit", () => {
  it("rejects caller-selected non-owner recipient with 403", () => {
    const res = validateReminderSendRequest({
      callerUserId: "user-a",
      ownerEmail: "owner@noska.me",
      requestedRecipient: "victim@external.com",
      reminder: baseReminder,
      recentHourCount: 0,
      recentDayCount: 0,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(403);
  });

  it("rejects reminder owned by another account with 403", () => {
    const res = validateReminderSendRequest({
      callerUserId: "user-b",
      ownerEmail: "userb@noska.me",
      reminder: baseReminder,
      recentHourCount: 0,
      recentDayCount: 0,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(403);
  });

  it("refuses cancelled or already-sent reminders with 409", () => {
    const cancelled = validateReminderSendRequest({
      callerUserId: "user-a",
      ownerEmail: "owner@noska.me",
      reminder: { ...baseReminder, status: "cancelled" },
      recentHourCount: 0,
      recentDayCount: 0,
    });
    expect(cancelled.ok).toBe(false);
    if (!cancelled.ok) expect(cancelled.status).toBe(409);

    const sent = validateReminderSendRequest({
      callerUserId: "user-a",
      ownerEmail: "owner@noska.me",
      reminder: { ...baseReminder, status: "sent", delivered_at: "2026-12-03T17:00:00Z" },
      recentHourCount: 0,
      recentDayCount: 0,
    });
    expect(sent.ok).toBe(false);
    if (!sent.ok) expect(sent.status).toBe(409);
  });

  it("refuses reminders with email_notify=false with 409", () => {
    const optedOut = validateReminderSendRequest({
      callerUserId: "user-a",
      ownerEmail: "owner@noska.me",
      reminder: { ...baseReminder, email_notify: false },
      recentHourCount: 0,
      recentDayCount: 0,
    });
    expect(optedOut.ok).toBe(false);
    if (!optedOut.ok) expect(optedOut.status).toBe(409);
  });

  it("triggers 429 rate limit on burst sends", () => {
    const hourly = validateReminderSendRequest({
      callerUserId: "user-a",
      ownerEmail: "owner@noska.me",
      reminder: baseReminder,
      recentHourCount: MAX_REMINDER_EMAILS_PER_HOUR,
      recentDayCount: MAX_REMINDER_EMAILS_PER_HOUR,
    });
    expect(hourly.ok).toBe(false);
    if (!hourly.ok) expect(hourly.status).toBe(429);

    const daily = validateReminderSendRequest({
      callerUserId: "user-a",
      ownerEmail: "owner@noska.me",
      reminder: baseReminder,
      recentHourCount: 0,
      recentDayCount: MAX_REMINDER_EMAILS_PER_DAY,
    });
    expect(daily.ok).toBe(false);
    if (!daily.ok) expect(daily.status).toBe(429);
  });

  it("allows owned pending opted-in reminder and sends only to owner email", () => {
    const ok = validateReminderSendRequest({
      callerUserId: "user-a",
      ownerEmail: "Owner@Noska.me",
      reminder: baseReminder,
      recentHourCount: 1,
      recentDayCount: 1,
    });
    expect(ok).toEqual({ ok: true, to: "owner@noska.me" });
  });
});
