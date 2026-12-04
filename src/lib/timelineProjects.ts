import { getAuthUserId, isUuid, supabase } from "./supabase";

export type TimelineItemStatus = "todo" | "in-progress" | "done";

export interface TimelineItem {
  id: string;
  title: string;
  lane: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  status: TimelineItemStatus;
  progress: number;  // 0-100
  assignees: string[];
  isMilestone?: boolean;
  notes?: string;
}

export interface TimelineProject {
  id: string;
  name: string;
  kind: "Product" | "Work" | "Marketing" | "Engineering" | "Personal";
  lanes: string[];
  members: string[];
  items: TimelineItem[];
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = "noska_timeline_projects_v1";

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function createDefaultProject(name = "Product Roadmap", kind: TimelineProject["kind"] = "Product"): TimelineProject {
  const now = new Date().toISOString();
  return {
    id: `tlp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    kind,
    lanes: ["Planning", "Design", "Production", "Launch"],
    members: [],
    items: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function loadTimelineProjects(): TimelineProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch { /* ignore */ }
  const initial = createDefaultProject("Product Roadmap", "Product");
  saveTimelineProjects([initial]);
  return [initial];
}

export function saveTimelineProjects(projects: TimelineProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch { /* ignore */ }
}

export async function upsertTimelineProjectToDb(
  project: TimelineProject,
  workspaceId?: string | null,
): Promise<boolean> {
  const userId = await getAuthUserId();
  if (!userId) return false;
  try {
    const { error } = await (supabase.from("timeline_projects" as any) as any).upsert(
      {
        id: project.id,
        ...(isUuid(userId) ? { user_id: userId } : {}),
        workspace_id: workspaceId ?? null,
        name: project.name,
        kind: project.kind,
        lanes: project.lanes,
        members: project.members,
        items: project.items,
        created_at: project.createdAt,
        updated_at: project.updatedAt || new Date().toISOString(),
      },
      { onConflict: "id" },
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteTimelineProjectFromDb(id: string): Promise<boolean> {
  const userId = await getAuthUserId();
  if (!userId) return false;
  try {
    let q = (supabase.from("timeline_projects" as any) as any).delete().eq("id", id);
    if (isUuid(userId)) q = q.eq("user_id", userId);
    const { error } = await q;
    return !error;
  } catch {
    return false;
  }
}

export async function fetchTimelineProjectsFromDb(
  workspaceId?: string | null,
): Promise<TimelineProject[]> {
  const local = loadTimelineProjects();
  const userId = await getAuthUserId();
  if (!userId) return local;
  try {
    let query = (supabase.from("timeline_projects" as any) as any)
      .select("*")
      .order("updated_at", { ascending: false });
    if (isUuid(userId)) query = query.eq("user_id", userId);
    if (workspaceId) {
      query = query.eq("workspace_id", workspaceId);
    } else {
      query = query.is("workspace_id", null);
    }
    const { data, error } = await query;
    if (error || !Array.isArray(data)) return local;

    const byId = new Map<string, TimelineProject>();
    for (const row of data) {
      if (!row?.id || typeof row.name !== "string") continue;
      byId.set(row.id, {
        id: row.id,
        name: row.name,
        kind: ["Product", "Work", "Marketing", "Engineering", "Personal"].includes(row.kind)
          ? row.kind
          : "Product",
        lanes: Array.isArray(row.lanes) ? row.lanes.map(String) : ["Planning", "Design", "Production", "Launch"],
        members: Array.isArray(row.members) ? row.members.map(String) : [],
        items: Array.isArray(row.items) ? row.items : [],
        createdAt: row.created_at || new Date().toISOString(),
        updatedAt: row.updated_at || new Date().toISOString(),
      });
    }
    for (const lp of local) {
      const remote = byId.get(lp.id);
      if (!remote || Date.parse(lp.updatedAt || "") > Date.parse(remote.updatedAt || "")) {
        byId.set(lp.id, lp);
        void upsertTimelineProjectToDb(lp, workspaceId);
      }
    }
    const merged = Array.from(byId.values());
    if (merged.length > 0) {
      saveTimelineProjects(merged);
      return merged;
    }
    return local;
  } catch {
    return local;
  }
}

export function exportTimelineProjectJson(project: TimelineProject): string {
  return JSON.stringify(project, null, 2);
}

export function exportTimelineMarkdown(project: TimelineProject): string {
  const lines = [
    `# ${project.name} (${project.kind})`,
    project.members.length > 0 ? `Team: ${project.members.join(", ")}` : "",
    "",
  ].filter(Boolean);

  for (const lane of project.lanes) {
    const laneItems = project.items.filter((i) => i.lane === lane);
    lines.push(`## ${lane} (${laneItems.length})`);
    if (laneItems.length === 0) {
      lines.push("- No items");
    } else {
      for (const item of laneItems) {
        const who = item.assignees.length > 0 ? ` — ${item.assignees.join(", ")}` : "";
        lines.push(`- [${item.status === "done" ? "x" : " "}] ${item.title} (${item.startDate} → ${item.endDate})${who}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function parseImportedTimelineProject(rawJson: string): TimelineProject | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== "object" || typeof parsed.name !== "string") return null;
    const now = new Date().toISOString();
    const lanes = Array.isArray(parsed.lanes) && parsed.lanes.length > 0
      ? parsed.lanes.map(String)
      : ["Planning", "Design", "Production", "Launch"];
    const items: TimelineItem[] = Array.isArray(parsed.items)
      ? parsed.items
          .filter((i: any) => i && typeof i.title === "string")
          .map((i: any, idx: number) => ({
            id: typeof i.id === "string" ? i.id : `tli-${Date.now()}-${idx}`,
            title: i.title,
            lane: typeof i.lane === "string" ? i.lane : lanes[0],
            startDate: typeof i.startDate === "string" ? i.startDate : toDateStr(new Date()),
            endDate: typeof i.endDate === "string" ? i.endDate : toDateStr(new Date()),
            status: i.status === "done" || i.status === "in-progress" ? i.status : "todo",
            progress: typeof i.progress === "number" ? i.progress : i.status === "done" ? 100 : 0,
            assignees: Array.isArray(i.assignees) ? i.assignees.map(String) : [],
            isMilestone: Boolean(i.isMilestone),
            notes: typeof i.notes === "string" ? i.notes : undefined,
          }))
      : [];
    return {
      id: `tlp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: parsed.name.trim() || "Imported Timeline",
      kind: ["Product", "Work", "Marketing", "Engineering", "Personal"].includes(parsed.kind) ? parsed.kind : "Work",
      lanes,
      members: Array.isArray(parsed.members) ? parsed.members.map(String) : [],
      items,
      createdAt: now,
      updatedAt: now,
    };
  } catch {
    return null;
  }
}
