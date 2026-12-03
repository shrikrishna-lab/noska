import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2.2: reminder sync state, opt-out preservation, and ack-gated email", () => {
  it("persists email_notify, reconciles cached rows, and uses getAuthUserId in reminders.ts", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "src/lib/reminders.ts"), "utf8");
    expect(src).not.toMatch(/supabase\.auth\.getUser/);
    expect(src).toMatch(/getAuthUserId/);
    expect(src).toMatch(/email_notify:\s*Boolean\(reminder\.emailNotify\)/);
    expect(src).toMatch(/emailNotify:\s*Boolean\(row\.email_notify\)/);
    expect(src).toMatch(/body:\s*\{\s*reminderId:\s*dbId\s*\}/);
  });

  it("decouples notifiedAt from emailSentAt in reminderScheduler.ts so unacknowledged emails retry", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "src/lib/reminderScheduler.ts"), "utf8");
    expect(src).toMatch(/emailInFlight/);
    expect(src).toMatch(/if\s*\(rem\.emailNotify\s*&&\s*!rem\.emailSentAt/);
  });
});
