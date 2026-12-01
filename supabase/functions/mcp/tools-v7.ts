/* ============================================================================
 * Noska MCP 2.0 (v7) — Widgets, Schedules, and Agent Status/Configuration.
 *
 * All tools enforce explicit user/owner scoping (user_id / owner_id = key.user_id),
 * read_only + scope checks via _shared/mcp/policy.ts, and audit logging.
 * ========================================================================== */
import type { ToolDef } from "./tools.ts";
import { McpError, db, type KeyRow } from "./shared.ts";

const ALLOWED_SOURCES = new Set(["pages", "tasks", "databases", "focus", "streaks", "calendar"]);
const ALLOWED_VISUALIZATIONS = new Set(["metric", "ring", "chart", "list", "countdown"]);
const ALLOWED_SIZES = new Set(["small", "medium", "large", "wide"]);

function sanitizeCustomConfig(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const clean: Record<string, unknown> = {};
  if (typeof obj.accentColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.accentColor.trim())) {
    clean.accentColor = obj.accentColor.trim();
  }
  if (obj.filterStatus === "all" || obj.filterStatus === "open" || obj.filterStatus === "done") {
    clean.filterStatus = obj.filterStatus;
  }
  if (typeof obj.limit === "number" && Number.isFinite(obj.limit)) {
    clean.limit = Math.min(20, Math.max(1, Math.floor(obj.limit)));
  }
  if (typeof obj.targetDate === "string" && obj.targetDate.trim().length <= 32) {
    clean.targetDate = obj.targetDate.trim();
  }
  if (typeof obj.label === "string" && obj.label.trim().length <= 80) {
    clean.label = obj.label.trim();
  }
  if (typeof obj.goal === "number" && Number.isFinite(obj.goal) && obj.goal > 0) {
    clean.goal = Math.min(10000, Math.floor(obj.goal));
  }
  return clean;
}

/* ══════════════ WIDGETS (MCP 2.0) ══════════════ */
const widgetTools: ToolDef[] = [
  {
    name: "list-widget-catalog",
    group: "widgets",
    risk: "GREEN",
    scope: "widgets:read",
    description: "List enabled built-in widgets from the catalog plus your custom widgets.",
    inputSchema: { type: "object", properties: {} },
    async handler(_args, key: KeyRow) {
      const [catalogRes, customRes] = await Promise.all([
        db.from("widget_catalog")
          .select("id,name,description,category,status,default_size,allowed_sizes,platforms,required_integration,version")
          .neq("status", "disabled")
          .order("category"),
        db.from("user_widgets")
          .select("id,name,description,data_source,visualization,default_size,config,version,workspace_id,updated_at")
          .eq("user_id", key.user_id)
          .order("created_at", { ascending: false }),
      ]);
      if (catalogRes.error) throw new McpError(500, "INTERNAL", catalogRes.error.message);
      if (customRes.error) throw new McpError(500, "INTERNAL", customRes.error.message);
      return {
        builtin: catalogRes.data ?? [],
        custom: (customRes.data ?? []).map((w) => ({ ...w, widget_id: `custom:${w.id}` })),
      };
    },
  },
  {
    name: "list-custom-widgets",
    group: "widgets",
    risk: "GREEN",
    scope: "widgets:read",
    description: "List all declarative custom widgets owned by your account.",
    inputSchema: {
      type: "object",
      properties: { workspace_id: { type: "string" } },
    },
    async handler(args, key: KeyRow) {
      let query = db
        .from("user_widgets")
        .select("id,workspace_id,name,description,data_source,visualization,default_size,config,version,created_at,updated_at")
        .eq("user_id", key.user_id)
        .order("created_at", { ascending: false });
      if (typeof args.workspace_id === "string" && args.workspace_id.trim()) {
        query = query.eq("workspace_id", args.workspace_id.trim());
      }
      const { data, error } = await query;
      if (error) throw new McpError(500, "INTERNAL", error.message);
      return {
        widgets: (data ?? []).map((w) => ({ ...w, widget_id: `custom:${w.id}` })),
      };
    },
  },
  {
    name: "create-custom-widget",
    group: "widgets",
    risk: "YELLOW",
    scope: "widgets:write",
    description: "Create a declarative custom widget backed by real Noska workspace data.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        description: { type: "string" },
        data_source: { type: "string", enum: ["pages", "tasks", "databases", "focus", "streaks", "calendar"] },
        visualization: { type: "string", enum: ["metric", "ring", "chart", "list", "countdown"] },
        default_size: { type: "string", enum: ["small", "medium", "large", "wide"], default: "medium" },
        config: { type: "object" },
        workspace_id: { type: "string", default: "personal" },
      },
      required: ["name", "data_source", "visualization"],
    },
    async handler(args, key: KeyRow) {
      const name = String(args.name ?? "").trim();
      const source = String(args.data_source ?? "").trim();
      const viz = String(args.visualization ?? "").trim();
      const size = String(args.default_size ?? "medium").trim();
      if (!name || name.length > 80) throw McpError.validation("Widget name must be 1–80 characters.");
      if (!ALLOWED_SOURCES.has(source)) throw McpError.validation(`Unsupported data_source: ${source}`);
      if (!ALLOWED_VISUALIZATIONS.has(viz)) throw McpError.validation(`Unsupported visualization: ${viz}`);
      if (!ALLOWED_SIZES.has(size)) throw McpError.validation(`Unsupported default_size: ${size}`);

      const { count, error: countErr } = await db
        .from("user_widgets")
        .select("id", { count: "exact", head: true })
        .eq("user_id", key.user_id);
      if (countErr) throw new McpError(500, "INTERNAL", countErr.message);
      if ((count ?? 0) >= 30) throw new McpError(403, "LIMIT_REACHED", "Maximum of 30 custom widgets reached.");

      const cleanConfig = sanitizeCustomConfig(args.config);
      const workspaceId = typeof args.workspace_id === "string" && args.workspace_id.trim()
        ? args.workspace_id.trim()
        : "personal";

      const { data, error } = await db
        .from("user_widgets")
        .insert({
          user_id: key.user_id,
          workspace_id: workspaceId,
          name,
          description: String(args.description ?? "").trim().slice(0, 240),
          data_source: source,
          visualization: viz,
          default_size: size,
          config: cleanConfig,
        })
        .select("*")
        .single();
      if (error || !data) throw new McpError(500, "INTERNAL", error?.message ?? "Failed to create custom widget.");

      await db.from("widget_audit_log").insert({
        actor_id: key.user_id,
        widget_id: `custom:${data.id}`,
        action: "mcp_custom_widget_created",
        after_state: data,
      });

      return { widget: { ...data, widget_id: `custom:${data.id}` } };
    },
  },
  {
    name: "update-custom-widget",
    group: "widgets",
    risk: "YELLOW",
    scope: "widgets:write",
    description: "Update one of your existing custom widgets.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        data_source: { type: "string", enum: ["pages", "tasks", "databases", "focus", "streaks", "calendar"] },
        visualization: { type: "string", enum: ["metric", "ring", "chart", "list", "countdown"] },
        default_size: { type: "string", enum: ["small", "medium", "large", "wide"] },
        config: { type: "object" },
      },
      required: ["id"],
    },
    async handler(args, key: KeyRow) {
      const id = String(args.id ?? "").replace(/^custom:/, "").trim();
      if (!id) throw McpError.validation("Widget id is required.");

      const { data: before, error: loadErr } = await db
        .from("user_widgets")
        .select("*")
        .eq("id", id)
        .eq("user_id", key.user_id)
        .maybeSingle();
      if (loadErr) throw new McpError(500, "INTERNAL", loadErr.message);
      if (!before) throw new McpError(404, "NOT_FOUND", "Custom widget not found.");

      const patch: Record<string, unknown> = {
        version: Number(before.version ?? 1) + 1,
        updated_at: new Date().toISOString(),
      };
      if (typeof args.name === "string" && args.name.trim()) patch.name = args.name.trim().slice(0, 80);
      if (typeof args.description === "string") patch.description = args.description.trim().slice(0, 240);
      if (args.data_source !== undefined) {
        const s = String(args.data_source);
        if (!ALLOWED_SOURCES.has(s)) throw McpError.validation(`Unsupported data_source: ${s}`);
        patch.data_source = s;
      }
      if (args.visualization !== undefined) {
        const v = String(args.visualization);
        if (!ALLOWED_VISUALIZATIONS.has(v)) throw McpError.validation(`Unsupported visualization: ${v}`);
        patch.visualization = v;
      }
      if (args.default_size !== undefined) {
        const sz = String(args.default_size);
        if (!ALLOWED_SIZES.has(sz)) throw McpError.validation(`Unsupported default_size: ${sz}`);
        patch.default_size = sz;
      }
      if (args.config !== undefined) patch.config = sanitizeCustomConfig(args.config);

      const { data: after, error } = await db
        .from("user_widgets")
        .update(patch)
        .eq("id", id)
        .eq("user_id", key.user_id)
        .select("*")
        .single();
      if (error || !after) throw new McpError(500, "INTERNAL", error?.message ?? "Failed to update custom widget.");

      await db.from("widget_audit_log").insert({
        actor_id: key.user_id,
        widget_id: `custom:${id}`,
        action: "mcp_custom_widget_updated",
        before_state: before,
        after_state: after,
      });

      return { widget: { ...after, widget_id: `custom:${after.id}` } };
    },
  },
  {
    name: "delete-custom-widget",
    group: "widgets",
    risk: "RED",
    scope: "widgets:write",
    description: "Delete a custom widget owned by your account.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
    async handler(args, key: KeyRow) {
      const id = String(args.id ?? "").replace(/^custom:/, "").trim();
      if (!id) throw McpError.validation("Widget id is required.");
      const { data: before } = await db
        .from("user_widgets")
        .select("*")
        .eq("id", id)
        .eq("user_id", key.user_id)
        .maybeSingle();
      if (!before) throw new McpError(404, "NOT_FOUND", "Custom widget not found.");

      const { error } = await db.from("user_widgets").delete().eq("id", id).eq("user_id", key.user_id);
      if (error) throw new McpError(500, "INTERNAL", error.message);

      await db.from("widget_audit_log").insert({
        actor_id: key.user_id,
        widget_id: `custom:${id}`,
        action: "mcp_custom_widget_deleted",
        before_state: before,
      });
      return { deleted: true, id };
    },
  },
  {
    name: "get-widget-layout",
    group: "widgets",
    risk: "GREEN",
    scope: "widgets:read",
    description: "Get your saved dashboard widget layout for a workspace.",
    inputSchema: {
      type: "object",
      properties: { workspace_id: { type: "string", default: "personal" } },
    },
    async handler(args, key: KeyRow) {
      const ws = String(args.workspace_id ?? "personal").trim() || "personal";
      const { data, error } = await db
        .from("widget_layouts")
        .select("workspace_id,layout,updated_at")
        .eq("user_id", key.user_id)
        .eq("workspace_id", ws)
        .maybeSingle();
      if (error) throw new McpError(500, "INTERNAL", error.message);
      return { workspace_id: ws, layout: data?.layout ?? { version: 1, widgets: [] }, updated_at: data?.updated_at ?? null };
    },
  },
  {
    name: "set-widget-layout",
    group: "widgets",
    risk: "YELLOW",
    scope: "widgets:write",
    description: "Save your dashboard widget layout for a workspace.",
    inputSchema: {
      type: "object",
      properties: {
        workspace_id: { type: "string", default: "personal" },
        widgets: { type: "array", items: { type: "object" } },
      },
      required: ["widgets"],
    },
    async handler(args, key: KeyRow) {
      if (!Array.isArray(args.widgets)) throw McpError.validation("widgets must be an array.");
      const ws = String(args.workspace_id ?? "personal").trim() || "personal";
      const layout = { version: 1, widgets: args.widgets.slice(0, 40) };
      const { error } = await db
        .from("widget_layouts")
        .upsert(
          { user_id: key.user_id, workspace_id: ws, layout, updated_at: new Date().toISOString() },
          { onConflict: "user_id,workspace_id" },
        );
      if (error) throw new McpError(500, "INTERNAL", error.message);
      return { saved: true, workspace_id: ws, widget_count: layout.widgets.length };
    },
  },
];

/* ══════════════ SCHEDULES (MCP 2.0) ══════════════ */
const scheduleTools: ToolDef[] = [
  {
    name: "list-schedules",
    group: "schedules",
    risk: "GREEN",
    scope: "schedules:read",
    description: "List scheduled automations and pending reminders owned by your account.",
    inputSchema: { type: "object", properties: {} },
    async handler(_args, key: KeyRow) {
      const [autoRes, remRes] = await Promise.all([
        db.from("automations")
          .select("id,name,status,trigger_config,timezone,last_run_at,missed_policy,created_at")
          .eq("owner_id", key.user_id)
          .neq("status", "archived")
          .order("created_at", { ascending: false }),
        db.from("reminders")
          .select("id,title,remind_at,status,page_id,created_at")
          .eq("user_id", key.user_id)
          .eq("status", "pending")
          .order("remind_at", { ascending: true })
          .limit(50),
      ]);
      if (autoRes.error) throw new McpError(500, "INTERNAL", autoRes.error.message);
      const scheduledAutomations = (autoRes.data ?? []).filter(
        (a) => (a.trigger_config as { type?: string } | null)?.type === "schedule",
      );
      return {
        schedules: scheduledAutomations,
        reminders: remRes.error ? [] : (remRes.data ?? []),
      };
    },
  },
  {
    name: "create-schedule",
    group: "schedules",
    risk: "YELLOW",
    scope: "schedules:write",
    description: "Create a scheduled automation (cron or interval) owned by your account.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        cron: { type: "string", description: "5-field cron expression, e.g. '0 9 * * 1-5'" },
        timezone: { type: "string", default: "UTC" },
        agent_id: { type: "string" },
        instruction: { type: "string" },
      },
      required: ["name", "cron"],
    },
    async handler(args, key: KeyRow) {
      const name = String(args.name ?? "").trim();
      const cron = String(args.cron ?? "").trim();
      if (!name || !cron) throw McpError.validation("name and cron are required.");
      const { data, error } = await db
        .from("automations")
        .insert({
          owner_id: key.user_id,
          name: name.slice(0, 120),
          status: "active",
          timezone: String(args.timezone ?? "UTC").trim() || "UTC",
          trigger_config: {
            type: "schedule",
            schedule: { kind: "cron", expr: cron },
          },
          action_config: {
            agent_id: args.agent_id ? String(args.agent_id) : null,
            instruction: args.instruction ? String(args.instruction).slice(0, 2000) : name,
          },
        })
        .select("id,name,status,trigger_config,timezone,created_at")
        .single();
      if (error || !data) throw new McpError(500, "INTERNAL", error?.message ?? "Failed to create schedule.");
      return { schedule: data };
    },
  },
  {
    name: "update-schedule",
    group: "schedules",
    risk: "YELLOW",
    scope: "schedules:write",
    description: "Update a scheduled automation's name, cron expression, timezone, or status (active/paused).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        cron: { type: "string" },
        timezone: { type: "string" },
        status: { type: "string", enum: ["active", "paused"] },
      },
      required: ["id"],
    },
    async handler(args, key: KeyRow) {
      const id = String(args.id ?? "").trim();
      const { data: existing } = await db
        .from("automations")
        .select("id,trigger_config")
        .eq("id", id)
        .eq("owner_id", key.user_id)
        .maybeSingle();
      if (!existing) throw new McpError(404, "NOT_FOUND", "Schedule not found.");

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof args.name === "string" && args.name.trim()) patch.name = args.name.trim().slice(0, 120);
      if (typeof args.timezone === "string" && args.timezone.trim()) patch.timezone = args.timezone.trim();
      if (args.status === "active" || args.status === "paused") patch.status = args.status;
      if (typeof args.cron === "string" && args.cron.trim()) {
        patch.trigger_config = {
          ...(existing.trigger_config as Record<string, unknown> | null),
          type: "schedule",
          schedule: { kind: "cron", expr: args.cron.trim() },
        };
      }
      const { data, error } = await db
        .from("automations")
        .update(patch)
        .eq("id", id)
        .eq("owner_id", key.user_id)
        .select("id,name,status,trigger_config,timezone,updated_at")
        .single();
      if (error || !data) throw new McpError(500, "INTERNAL", error?.message ?? "Failed to update schedule.");
      return { schedule: data };
    },
  },
  {
    name: "delete-schedule",
    group: "schedules",
    risk: "RED",
    scope: "schedules:write",
    description: "Archive (disable) a scheduled automation owned by your account.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
    async handler(args, key: KeyRow) {
      const id = String(args.id ?? "").trim();
      const { data, error } = await db
        .from("automations")
        .update({ status: "archived", updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("owner_id", key.user_id)
        .select("id,status")
        .maybeSingle();
      if (error) throw new McpError(500, "INTERNAL", error.message);
      if (!data) throw new McpError(404, "NOT_FOUND", "Schedule not found.");
      return { archived: true, id };
    },
  },
];

/* ══════════════ AGENTS EXTRAS (MCP 2.0) ══════════════ */
const agentExtraTools: ToolDef[] = [
  {
    name: "get-agent-status",
    group: "agents",
    risk: "GREEN",
    scope: "agents:read",
    description: "Get an agent's configuration and its most recent execution run status.",
    inputSchema: {
      type: "object",
      properties: { agent_id: { type: "string" } },
      required: ["agent_id"],
    },
    async handler(args, key: KeyRow) {
      const agentId = String(args.agent_id ?? "").trim();
      const [agentRes, runsRes] = await Promise.all([
        db.from("agents")
          .select("id,name,status,model,description,updated_at")
          .eq("id", agentId)
          .eq("owner_id", key.user_id)
          .maybeSingle(),
        db.from("agent_runs")
          .select("id,status,created_at,completed_at,error_message")
          .eq("source_id", agentId)
          .eq("user_id", key.user_id)
          .order("created_at", { ascending: false })
          .limit(5),
      ]);
      if (agentRes.error) throw new McpError(500, "INTERNAL", agentRes.error.message);
      if (!agentRes.data) throw new McpError(404, "NOT_FOUND", "Agent not found.");
      return { agent: agentRes.data, recent_runs: runsRes.data ?? [] };
    },
  },
  {
    name: "configure-agent",
    group: "agents",
    risk: "YELLOW",
    scope: "agents:write",
    description: "Configure an agent's name, instructions, model, or active/paused status.",
    inputSchema: {
      type: "object",
      properties: {
        agent_id: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        instructions: { type: "string" },
        model: { type: "string" },
        status: { type: "string", enum: ["active", "paused"] },
      },
      required: ["agent_id"],
    },
    async handler(args, key: KeyRow) {
      const agentId = String(args.agent_id ?? "").trim();
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof args.name === "string" && args.name.trim()) patch.name = args.name.trim().slice(0, 120);
      if (typeof args.description === "string") patch.description = args.description.trim().slice(0, 400);
      if (typeof args.instructions === "string") patch.instructions = args.instructions.slice(0, 8000);
      if (typeof args.model === "string" && args.model.trim()) patch.model = args.model.trim();
      if (args.status === "active" || args.status === "paused") patch.status = args.status;

      const { data, error } = await db
        .from("agents")
        .update(patch)
        .eq("id", agentId)
        .eq("owner_id", key.user_id)
        .select("id,name,status,model,description,updated_at")
        .maybeSingle();
      if (error) throw new McpError(500, "INTERNAL", error.message);
      if (!data) throw new McpError(404, "NOT_FOUND", "Agent not found.");
      return { agent: data };
    },
  },
];

export const TOOLS_V7: ToolDef[] = [
  ...widgetTools,
  ...scheduleTools,
  ...agentExtraTools,
];
