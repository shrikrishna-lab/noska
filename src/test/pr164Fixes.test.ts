import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("PR #164 security & store static checks", () => {
  it("uses getAuthUserId instead of supabase.auth.getUser in calendarStore.ts", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "src/lib/calendarStore.ts"), "utf8");
    expect(src).not.toMatch(/supabase\.auth\.getUser/);
    expect(src).toMatch(/getAuthUserId/);
    expect(src).toMatch(/meeting_id/);
    expect(src).toMatch(/metadata/);
  });
});
