import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 1.1: Team Daily RLS and workspace scoping", () => {
  it("enforces workspace membership in team_daily_checkins SELECT and WITH CHECK policies", () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/migrations/20261203220000_team_daily_checkins_rls.sql"),
      "utf8",
    );
    const activeSql = sql.replace(/--.*$/gm, "");
    expect(activeSql).toMatch(/DROP POLICY IF EXISTS team_daily_checkins_read_auth/);
    expect(activeSql).toMatch(/CREATE POLICY team_daily_checkins_select_member/);
    expect(activeSql).toMatch(/fn_is_workspace_member/);
    expect(activeSql).not.toMatch(/USING\s*\(\s*true\s*\)/i);
  });

  it("writes workspace_id and uses getAuthUserId in TeamDailyView", () => {
    const viewSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/daily/components/TeamDailyView.tsx"),
      "utf8",
    );
    expect(viewSrc).not.toMatch(/supabase\.auth\.getUser/);
    expect(viewSrc).toMatch(/getAuthUserId/);
    expect(viewSrc).toMatch(/workspace_id:\s*workspaceId\s*\?\?\s*null/);
  });
});
