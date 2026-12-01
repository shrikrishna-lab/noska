import { supabase } from "./supabase";
import { applyTemplate } from "../modules/database/utils/templates";
import type { Block } from "../../types/blocks";
import type { Page } from "./supabaseService";

export interface StarterKitManifestPage {
  key: string;
  title: string;
  icon: string;
  parentKey?: string;
  blocks: Array<{ type: string; text: string; checked?: boolean }>;
}

export interface StarterKitManifestDb {
  key: string;
  title: string;
  icon: string;
  template: string;
  parentKey?: string;
}

export interface StarterKitManifest {
  pages: StarterKitManifestPage[];
  databases: StarterKitManifestDb[];
}

export interface StarterKitRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  what_you_get: string;
  category: string;
  icon: string;
  version: number;
  author_name: string;
  manifest: StarterKitManifest;
}

export async function fetchStarterKits(): Promise<StarterKitRecord[]> {
  const sb = supabase as unknown as { from(t: string): any };
  const { data, error } = await sb
    .from("starter_kits")
    .select("id,slug,name,description,what_you_get,category,icon,version,author_name,manifest")
    .eq("is_published", true)
    .order("name", { ascending: true });
  if (error) throw new Error(error.message || "Failed to load starter kits");
  return (data ?? []) as StarterKitRecord[];
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Materializes a declarative starter kit into REAL Supabase `pages` rows
 * (pages + blocks + databases + views). If any insert fails, rolls back all
 * pages created during this apply so no half-applied kit is ever left behind.
 */
export async function applyStarterKit(
  kit: StarterKitRecord,
  opts: {
    userId: string;
    workspaceId?: string | null;
    onProgress?: (done: number, total: number, title: string) => void;
  },
): Promise<Page[]> {
  const manifest = kit.manifest ?? { pages: [], databases: [] };
  const pagesSpec = manifest.pages ?? [];
  const dbsSpec = manifest.databases ?? [];
  const total = pagesSpec.length + dbsSpec.length;
  const keyToId = new Map<string, string>();
  const createdIds: string[] = [];
  const createdPages: Page[] = [];
  const nowIso = new Date().toISOString();

  for (const p of pagesSpec) keyToId.set(p.key, makeUuid());
  for (const d of dbsSpec) keyToId.set(d.key, makeUuid());

  let stepIndex = 0;

  try {
    // 1. Insert pages in declaration order (parents before children)
    for (const p of pagesSpec) {
      const id = keyToId.get(p.key)!;
      const parentId = p.parentKey ? keyToId.get(p.parentKey) ?? null : null;
      const blocks: Block[] = (p.blocks ?? []).map((b, idx) => ({
        id: `${id}-b${idx}`,
        type: (b.type as Block["type"]) || "text",
        text: b.text || "",
        ...(b.type === "todo" ? { checked: Boolean(b.checked) } : {}),
      }));

      const row = {
        id,
        owner_id: opts.userId,
        workspace_id: opts.workspaceId ?? null,
        parent_id: parentId,
        title: p.title,
        icon: p.icon || "📄",
        blocks,
        tags: [],
        visibility: "private",
        trashed: false,
        created_at: nowIso,
        updated_at: nowIso,
        lineage: [{ action: "kit_applied", kitId: kit.id, version: kit.version, timestamp: nowIso }],
      };

      const { error } = await supabase.from("pages").insert(row as never);
      if (error) throw new Error(`Failed creating "${p.title}": ${error.message}`);

      createdIds.push(id);
      createdPages.push({
        id,
        title: p.title,
        icon: p.icon || "📄",
        cover: null,
        parentId,
        favorite: false,
        trashed: false,
        tags: [],
        blocks,
        workspaceId: opts.workspaceId ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      } as Page);

      stepIndex++;
      opts.onProgress?.(stepIndex, total, p.title);
    }

    // 2. Insert database pages built from real database schema templates
    for (const d of dbsSpec) {
      const id = keyToId.get(d.key)!;
      const parentId = d.parentKey ? keyToId.get(d.parentKey) ?? null : null;
      const schema = applyTemplate(d.template) ?? { properties: [], views: [], rows: [], activeViewId: "table-view" };
      const dbBlock: Block = {
        id: `${id}-db`,
        type: "database",
        text: d.title,
        database: schema as unknown as Record<string, unknown>,
      };

      const row = {
        id,
        owner_id: opts.userId,
        workspace_id: opts.workspaceId ?? null,
        parent_id: parentId,
        title: d.title,
        icon: d.icon || "📊",
        blocks: [dbBlock],
        tags: [],
        visibility: "private",
        trashed: false,
        created_at: nowIso,
        updated_at: nowIso,
        lineage: [{ action: "kit_applied", kitId: kit.id, version: kit.version, timestamp: nowIso }],
      };

      const { error } = await supabase.from("pages").insert(row as never);
      if (error) throw new Error(`Failed creating database "${d.title}": ${error.message}`);

      createdIds.push(id);
      createdPages.push({
        id,
        title: d.title,
        icon: d.icon || "📊",
        cover: null,
        parentId,
        favorite: false,
        trashed: false,
        tags: [],
        blocks: [dbBlock],
        workspaceId: opts.workspaceId ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      } as Page);

      stepIndex++;
      opts.onProgress?.(stepIndex, total, d.title);
    }

    return createdPages;
  } catch (err) {
    // Rollback any pages created in this failed apply
    if (createdIds.length > 0) {
      await supabase.from("pages").delete().in("id", createdIds).then(() => {});
    }
    throw err instanceof Error ? err : new Error("Failed to apply starter kit");
  }
}
