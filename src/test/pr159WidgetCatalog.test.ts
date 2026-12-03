import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildDefaultLayout } from "../platform/widgets/layout";
import type { WidgetCatalogEntry } from "../platform/widgets/types";

describe("PR #159 widget catalog & default layout fixes", () => {
  it("preserves existing status, rollout_percent, and default_enabled on conflict and keeps clock default_enabled=false for old clients", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "supabase/migrations/20261203000000_widget_catalog_apple_and_core.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    const conflictSection = sql.slice(sql.indexOf("on conflict (id) do update set"));
    expect(conflictSection).not.toMatch(/\bstatus\s*=\s*excluded\.status/);
    expect(conflictSection).not.toMatch(/\brollout_percent\s*=\s*excluded\.rollout_percent/);
    expect(conflictSection).not.toMatch(/\bdefault_enabled\s*=\s*excluded\.default_enabled/);
    expect(sql).toMatch(/'apple-analog-clock'[\s\S]*?'enabled',\s*100,\s*false,/);
  });

  it("includes apple-analog-clock on fresh layouts in buildDefaultLayout when enabled", () => {
    const catalog: WidgetCatalogEntry[] = [
      {
        id: "apple-analog-clock",
        name: "Precision Analog Clock",
        description: "",
        category: "system",
        status: "enabled",
        available: true,
        default_enabled: false,
        default_size: "small",
        allowed_sizes: ["small", "medium"],
        platforms: ["web"],
        required_integration: null,
        min_app_version: null,
        default_config: null,
        version: "1.0.0",
      },
    ];
    const layout = buildDefaultLayout(catalog);
    expect(layout.widgets.some((w) => w.widgetId === "apple-analog-clock")).toBe(true);
  });

  it("keeps failed initialization retryable without persisting provisional empty mirror", () => {
    const enginePath = path.resolve(process.cwd(), "src/platform/widgets/engine.tsx");
    const src = fs.readFileSync(enginePath, "utf8");
    expect(src).toMatch(/if\s*\(savedLayout\s*\|\|\s*catalogEntries\.length\s*>\s*0\)\s*\{\s*writeMirror\(normalized\);/);
  });
});
