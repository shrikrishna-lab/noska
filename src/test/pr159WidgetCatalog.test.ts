import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("PR #159 widget catalog & default layout fixes", () => {
  it("preserves existing status, rollout_percent, and default_enabled on conflict", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "supabase/migrations/20261203000000_widget_catalog_apple_and_core.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    const conflictSection = sql.slice(sql.indexOf("on conflict (id) do update set"));
    expect(conflictSection).not.toMatch(/\bstatus\s*=\s*excluded\.status/);
    expect(conflictSection).not.toMatch(/\brollout_percent\s*=\s*excluded\.rollout_percent/);
    expect(conflictSection).not.toMatch(/\bdefault_enabled\s*=\s*excluded\.default_enabled/);
  });

  it("applies default_enabled widgets only when no saved layout exists", () => {
    const enginePath = path.resolve(process.cwd(), "src/platform/widgets/engine.tsx");
    const src = fs.readFileSync(enginePath, "utf8");
    expect(src).toMatch(/const savedLayout = serverLayout \?\? readLocalLayout\(\);/);
    expect(src).toMatch(/if\s*\(!savedLayout\)\s*\{\s*normalized\s*=\s*withDefaults\(normalized,\s*catalogEntries\);/);
  });
});
