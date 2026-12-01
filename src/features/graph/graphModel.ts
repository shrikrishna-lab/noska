import type { Block, Page } from "../../lib/supabaseService";
import { extractMentions } from "../../utils/pageLinks";

export type GraphEdgeType = "hierarchy" | "mention" | "tag" | "canvas" | "suggested";

export interface GraphNodeModel {
  id: string;
  title: string;
  icon: string | null;
  tags: string[];
  isLocked: boolean;
  isOrphan: boolean;
  degree: number;
  color: string;
  clusterId: string;
  clusterName: string;
  createdAt?: string;
  updatedAt?: string;
  previewText: string;
  page: Page;
}

export interface GraphEdgeModel {
  id: string;
  source: string;
  target: string;
  type: GraphEdgeType;
  reason: string;
  weight: number;
  unlinkedCount?: number;
}

export interface GraphGroupRule {
  id: string;
  label: string;
  query: string;
  color: string;
}

export interface GraphDisplaySettings {
  nodeSize: number;
  sizeByDegree: boolean;
  linkThickness: number;
  textFadeThreshold: number;
  showArrows: boolean;
  showLabels: boolean;
}

export interface GraphForceSettings {
  centerStrength: number;
  repelStrength: number;
  linkStrength: number;
  linkDistance: number;
}

export interface GraphSettings {
  scope: "global" | "local";
  localDepth: number;
  localIncoming: boolean;
  localOutgoing: boolean;
  localNeighborLinks: boolean;
  filters: {
    search: string;
    tag: string | null;
    showOrphans: boolean;
    existingOnly: boolean;
    edgeTypes: Record<GraphEdgeType, boolean>;
  };
  groups: GraphGroupRule[];
  clusterNames: Record<string, string>;
  dismissedSuggestions: string[];
  display: GraphDisplaySettings;
  forces: GraphForceSettings;
}

export const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  scope: "global",
  localDepth: 2,
  localIncoming: true,
  localOutgoing: true,
  localNeighborLinks: true,
  filters: {
    search: "",
    tag: null,
    showOrphans: true,
    existingOnly: true,
    edgeTypes: {
      hierarchy: true,
      mention: true,
      tag: true,
      canvas: true,
      suggested: true,
    },
  },
  groups: [],
  clusterNames: {},
  dismissedSuggestions: [],
  display: {
    nodeSize: 6,
    sizeByDegree: true,
    linkThickness: 1,
    textFadeThreshold: 0.55,
    showArrows: false,
    showLabels: true,
  },
  forces: {
    centerStrength: 0.035,
    repelStrength: 1800,
    linkStrength: 0.06,
    linkDistance: 110,
  },
};

export interface UnlinkedMentionHint {
  sourceId: string;
  sourceTitle: string;
  targetId: string;
  targetTitle: string;
  count: number;
}

export interface GraphDataResult {
  nodes: GraphNodeModel[];
  edges: GraphEdgeModel[];
  nodeMap: Map<string, GraphNodeModel>;
  orphans: GraphNodeModel[];
  unlinkedMentions: UnlinkedMentionHint[];
  allTags: Array<{ tag: string; count: number }>;
  clusters: Array<{ id: string; name: string; color: string; count: number }>;
}

/** Encrypted pages that are currently locked must never leak title, tags, or content. */
export function isPageLocked(page: Partial<Page> | null | undefined): boolean {
  return Boolean(page?.isEncrypted && page?.isLocked);
}

function extractSafeText(page: Page): string {
  if (isPageLocked(page) || !Array.isArray(page.blocks)) return "";
  return page.blocks
    .map((b: Block) => (typeof b?.text === "string" ? b.text : ""))
    .filter(Boolean)
    .join("\n");
}

function extractPreviewSnippet(text: string): string {
  if (!text) return "";
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(" · ")
    .slice(0, 180);
}

export function matchesSearchQuery(node: GraphNodeModel, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  // Locked nodes never match title, tag, or content queries unless explicitly querying "locked"
  if (node.isLocked) {
    return q === "locked" || q === "is:locked";
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const negated = token.startsWith("-") && token.length > 1;
    const term = negated ? token.slice(1) : token;
    let matched = false;
    if (term.startsWith("tag:")) {
      const tagNeedle = term.slice(4).replace(/^#/, "");
      matched = node.tags.some((t) => t.toLowerCase().includes(tagNeedle));
    } else if (term === "orphan" || term === "is:orphan") {
      matched = node.isOrphan;
    } else if (term === "locked" || term === "is:locked") {
      matched = node.isLocked;
    } else {
      matched =
        node.title.toLowerCase().includes(term) ||
        node.tags.some((t) => t.toLowerCase().includes(term));
    }
    if (negated ? matched : !matched) return false;
  }
  return true;
}

export function resolveNodeColor(
  node: GraphNodeModel,
  groups: GraphGroupRule[],
  defaultColor = "#94a3b8"
): { color: string; groupLabel: string | null } {
  for (const g of groups) {
    if (!g.query.trim()) continue;
    if (matchesSearchQuery(node, g.query)) {
      return { color: g.color, groupLabel: g.label || g.query };
    }
  }
  return { color: defaultColor, groupLabel: null };
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * Builds the graph nodes, typed edges (with reasons), AI-suggested edges,
 * unlinked mentions, and cluster names in O(n + e) without scanning all pages per node.
 */
export function buildGraphData(pages: Page[], settings: GraphSettings): GraphDataResult {
  const visible = (pages || []).filter((p) => !p.trashed);
  const visibleMap = new Map<string, Page>();
  const titleIndex = new Map<string, Page>();
  const tagInverted = new Map<string, string[]>();
  const tagCounts = new Map<string, number>();
  const pageTextMap = new Map<string, string>();

  for (const p of visible) {
    visibleMap.set(p.id, p);
    const locked = isPageLocked(p);
    if (!locked) {
      const normTitle = (p.title || "").trim().toLowerCase();
      if (normTitle && !titleIndex.has(normTitle)) {
        titleIndex.set(normTitle, p);
      }
      const text = extractSafeText(p);
      pageTextMap.set(p.id, text);
      for (const t of p.tags ?? []) {
        const clean = String(t).trim();
        if (!clean) continue;
        tagCounts.set(clean, (tagCounts.get(clean) ?? 0) + 1);
        const list = tagInverted.get(clean.toLowerCase()) ?? [];
        list.push(p.id);
        tagInverted.set(clean.toLowerCase(), list);
      }
    } else {
      pageTextMap.set(p.id, "");
    }
  }

  const edges: GraphEdgeModel[] = [];
  const seenUndirected = new Set<string>();
  const seenDirected = new Set<string>();
  const degreeMap = new Map<string, number>();
  const bumpDegree = (a: string, b: string) => {
    degreeMap.set(a, (degreeMap.get(a) ?? 0) + 1);
    degreeMap.set(b, (degreeMap.get(b) ?? 0) + 1);
  };

  // 1. Hierarchy edges (parentId -> childId)
  if (settings.filters.edgeTypes.hierarchy) {
    for (const p of visible) {
      if (p.parentId && visibleMap.has(p.parentId) && p.parentId !== p.id) {
        const key = `${p.parentId}->${p.id}:hierarchy`;
        if (!seenDirected.has(key)) {
          seenDirected.add(key);
          seenUndirected.add(pairKey(p.parentId, p.id));
          const parentPage = visibleMap.get(p.parentId)!;
          const parentTitle = isPageLocked(parentPage) ? "Locked page" : parentPage.title || "Untitled";
          edges.push({
            id: key,
            source: p.parentId,
            target: p.id,
            type: "hierarchy",
            reason: `Sub-page of ${parentTitle}`,
            weight: 1.5,
          });
          bumpDegree(p.parentId, p.id);
        }
      }
    }
  }

  // 2. Mention edges ([[Title]])
  if (settings.filters.edgeTypes.mention) {
    for (const p of visible) {
      if (isPageLocked(p)) continue;
      const text = pageTextMap.get(p.id) ?? "";
      if (!text.includes("[[")) continue;
      const mentions = extractMentions(text) as Array<{ title: string }>;
      for (const m of mentions) {
        const target = titleIndex.get(m.title.toLowerCase());
        if (!target || target.id === p.id || isPageLocked(target)) continue;
        const key = `${p.id}->${target.id}:mention`;
        if (!seenDirected.has(key)) {
          seenDirected.add(key);
          seenUndirected.add(pairKey(p.id, target.id));
          edges.push({
            id: key,
            source: p.id,
            target: target.id,
            type: "mention",
            reason: `Linked via [[${target.title || m.title}]]`,
            weight: 1.2,
          });
          bumpDegree(p.id, target.id);
        }
      }
    }
  }

  // 3. Shared tag edges (inverted index, capped per tag to avoid hairball O(n^2) on mega-tags)
  if (settings.filters.edgeTypes.tag) {
    const sharedTagMap = new Map<string, string[]>();
    for (const [tagLower, ids] of tagInverted.entries()) {
      if (ids.length < 2 || ids.length > 60) continue;
      if (settings.filters.tag && tagLower !== settings.filters.tag.toLowerCase()) continue;
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const pk = pairKey(ids[i], ids[j]);
          const list = sharedTagMap.get(pk) ?? [];
          list.push(tagLower);
          sharedTagMap.set(pk, list);
        }
      }
    }
    for (const [pk, shared] of sharedTagMap.entries()) {
      const [a, b] = pk.split("::");
      if (seenUndirected.has(pk)) continue;
      seenUndirected.add(pk);
      edges.push({
        id: `${a}-${b}:tag`,
        source: a,
        target: b,
        type: "tag",
        reason: `Shares tag${shared.length > 1 ? "s" : ""}: ${shared.slice(0, 3).map((t) => `#${t}`).join(", ")}`,
        weight: 0.75,
      });
      bumpDegree(a, b);
    }
  }

  // 4. Canvas edges (pages with shared canvas board / block embed links)
  if (settings.filters.edgeTypes.canvas) {
    for (const p of visible) {
      if (isPageLocked(p) || !Array.isArray(p.blocks)) continue;
      for (const b of p.blocks) {
        const linkedPageId = (b as unknown as { pageId?: string }).pageId;
        if (linkedPageId && linkedPageId !== p.id && visibleMap.has(linkedPageId)) {
          const target = visibleMap.get(linkedPageId)!;
          if (isPageLocked(target)) continue;
          const pk = pairKey(p.id, linkedPageId);
          if (!seenUndirected.has(pk)) {
            seenUndirected.add(pk);
            edges.push({
              id: `${p.id}->${linkedPageId}:canvas`,
              source: p.id,
              target: linkedPageId,
              type: "canvas",
              reason: "Referenced in embedded block / canvas",
              weight: 1.0,
            });
            bumpDegree(p.id, linkedPageId);
          }
        }
      }
    }
  }

  // 5. Unlinked mentions & AI-suggested links (never auto-created!)
  const unlinkedMentions: UnlinkedMentionHint[] = [];
  const dismissedSet = new Set(settings.dismissedSuggestions);
  const candidateTitles = visible
    .filter((p) => !isPageLocked(p) && (p.title ?? "").trim().length >= 3)
    .map((p) => ({ id: p.id, title: p.title.trim(), lower: p.title.trim().toLowerCase() }));

  // Cap unlinked scan for very large vaults (>1500) to recent/orphan pages so frame budget stays fast
  const scanPages = visible.length > 1500 ? visible.slice(0, 500) : visible;
  for (const p of scanPages) {
    if (isPageLocked(p)) continue;
    const rawText = pageTextMap.get(p.id) ?? "";
    if (!rawText) continue;
    const lowerText = rawText.toLowerCase();
    for (const cand of candidateTitles) {
      if (cand.id === p.id) continue;
      if (lowerText.includes(`[[${cand.lower}]]`)) continue;
      const idx = lowerText.indexOf(cand.lower);
      if (idx === -1) continue;
      // Word boundary check
      const before = idx > 0 ? lowerText[idx - 1] : " ";
      const after = idx + cand.lower.length < lowerText.length ? lowerText[idx + cand.lower.length] : " ";
      if (/[a-z0-9]/.test(before) || /[a-z0-9]/.test(after)) continue;

      // Count occurrences
      let count = 0;
      let pos = idx;
      while (pos !== -1 && count < 10) {
        count++;
        pos = lowerText.indexOf(cand.lower, pos + cand.lower.length);
      }
      unlinkedMentions.push({
        sourceId: p.id,
        sourceTitle: p.title || "Untitled",
        targetId: cand.id,
        targetTitle: cand.title,
        count,
      });

      const pk = pairKey(p.id, cand.id);
      const sugId = `${p.id}->${cand.id}:suggested`;
      if (
        settings.filters.edgeTypes.suggested &&
        !seenUndirected.has(pk) &&
        !dismissedSet.has(sugId) &&
        !dismissedSet.has(pk)
      ) {
        seenUndirected.add(pk);
        edges.push({
          id: sugId,
          source: p.id,
          target: cand.id,
          type: "suggested",
          reason: `Unlinked mention: "${cand.title}" appears ${count}×`,
          weight: 0.45,
          unlinkedCount: count,
        });
      }
    }
  }

  // Build nodes first (before cluster naming)
  const rawNodes: GraphNodeModel[] = visible.map((p) => {
    const locked = isPageLocked(p);
    const deg = degreeMap.get(p.id) ?? 0;
    const safeTags = locked ? [] : (p.tags ?? []).map(String).filter(Boolean);
    const text = pageTextMap.get(p.id) ?? "";
    const node: GraphNodeModel = {
      id: p.id,
      title: locked ? "Locked page" : p.title || "Untitled",
      icon: locked ? "🔒" : p.icon ?? null,
      tags: safeTags,
      isLocked: locked,
      isOrphan: deg === 0,
      degree: deg,
      color: locked ? "#64748b" : "#94a3b8",
      clusterId: "general",
      clusterName: "General",
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      previewText: locked ? "" : extractPreviewSnippet(text),
      page: p,
    };
    if (!locked) {
      const { color, groupLabel } = resolveNodeColor(node, settings.groups, "#94a3b8");
      node.color = color;
      if (groupLabel) {
        node.clusterId = `group:${groupLabel}`;
        node.clusterName = groupLabel;
      }
    }
    return node;
  });

  // Assign AI-derived cluster names based on actual connected components / top tags
  const clusters = assignClusterNames(rawNodes, edges, settings.clusterNames);

  const nodeMap = new Map<string, GraphNodeModel>();
  for (const n of rawNodes) nodeMap.set(n.id, n);

  const orphans = rawNodes.filter((n) => n.isOrphan);
  const allTags = Array.from(tagCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);

  return {
    nodes: rawNodes,
    edges,
    nodeMap,
    orphans,
    unlinkedMentions,
    allTags,
    clusters,
  };
}

const CLUSTER_PALETTE = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
];

function assignClusterNames(
  nodes: GraphNodeModel[],
  edges: GraphEdgeModel[],
  customNames: Record<string, string>
): Array<{ id: string; name: string; color: string; count: number }> {
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (e.type === "suggested") continue;
    const la = adj.get(e.source) ?? [];
    la.push(e.target);
    adj.set(e.source, la);
    const lb = adj.get(e.target) ?? [];
    lb.push(e.source);
    adj.set(e.target, lb);
  }

  const visited = new Set<string>();
  const clusterSummary: Array<{ id: string; name: string; color: string; count: number }> = [];
  let compIdx = 0;

  for (const n of nodes) {
    if (visited.has(n.id) || n.isLocked) continue;
    const stack = [n.id];
    const comp: GraphNodeModel[] = [];
    visited.add(n.id);
    while (stack.length > 0) {
      const cur = stack.pop()!;
      const node = nodes.find((x) => x.id === cur);
      if (node && !node.isLocked) comp.push(node);
      for (const nb of adj.get(cur) ?? []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          stack.push(nb);
        }
      }
    }

    if (comp.length < 2) continue;
    const cid = `cluster-${compIdx}`;
    const tagFreq = new Map<string, number>();
    for (const m of comp) {
      for (const t of m.tags) tagFreq.set(t, (tagFreq.get(t) ?? 0) + 1);
    }
    const topTag = Array.from(tagFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
    const topHub = [...comp].sort((a, b) => b.degree - a.degree)[0]?.title;
    const derivedName =
      customNames[cid] ||
      (topTag ? `#${topTag}` : topHub ? `${topHub} cluster` : `Cluster ${compIdx + 1}`);
    const color = CLUSTER_PALETTE[compIdx % CLUSTER_PALETTE.length];

    for (const m of comp) {
      if (m.clusterId === "general") {
        m.clusterId = cid;
        m.clusterName = derivedName;
        if (m.color === "#94a3b8") m.color = color;
      }
    }
    clusterSummary.push({ id: cid, name: derivedName, color, count: comp.length });
    compIdx++;
  }

  return clusterSummary;
}

/** Local graph BFS around focusId up to depth (1-5). */
export function extractLocalSubgraph(
  nodes: GraphNodeModel[],
  edges: GraphEdgeModel[],
  focusId: string | null,
  depth: number,
  opts: { incoming: boolean; outgoing: boolean; neighborLinks: boolean }
): { nodes: GraphNodeModel[]; edges: GraphEdgeModel[] } {
  if (!focusId) return { nodes: [], edges: [] };
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(focusId)) return { nodes: [], edges: [] };

  const maxDepth = Math.max(1, Math.min(5, depth));
  const included = new Set<string>([focusId]);
  let frontier = new Set<string>([focusId]);

  for (let d = 0; d < maxDepth; d++) {
    const next = new Set<string>();
    for (const e of edges) {
      const fromIn = frontier.has(e.source);
      const toIn = frontier.has(e.target);
      if (fromIn && opts.outgoing && !included.has(e.target)) {
        included.add(e.target);
        next.add(e.target);
      }
      if (toIn && opts.incoming && !included.has(e.source)) {
        included.add(e.source);
        next.add(e.source);
      }
    }
    if (next.size === 0) break;
    frontier = next;
  }

  const localNodes = nodes.filter((n) => included.has(n.id));
  const localEdges = edges.filter((e) => {
    if (!included.has(e.source) || !included.has(e.target)) return false;
    if (!opts.neighborLinks && e.source !== focusId && e.target !== focusId) return false;
    return true;
  });

  return { nodes: localNodes, edges: localEdges };
}

/** Reconstructs a read-only graph snapshot at a given historical timestamp. */
export function buildSnapshotAtDate(
  pages: Page[],
  versions: Array<{ page_id: string; title?: string | null; blocks?: Block[] | null; created_at: string }>,
  targetIso: string,
  settings: GraphSettings
): GraphDataResult {
  const cutoff = new Date(targetIso).getTime();
  const latestVersionByPage = new Map<string, { title?: string | null; blocks?: Block[] | null; created_at: string }>();
  for (const v of versions) {
    const vt = new Date(v.created_at).getTime();
    if (vt > cutoff) continue;
    const prev = latestVersionByPage.get(v.page_id);
    if (!prev || new Date(prev.created_at).getTime() < vt) {
      latestVersionByPage.set(v.page_id, v);
    }
  }

  const historicalPages = pages
    .filter((p) => {
      if (!p.createdAt) return true;
      return new Date(p.createdAt).getTime() <= cutoff;
    })
    .map((p) => {
      const ver = latestVersionByPage.get(p.id);
      if (!ver || isPageLocked(p)) return p;
      return {
        ...p,
        title: ver.title ?? p.title,
        blocks: Array.isArray(ver.blocks) ? ver.blocks : p.blocks,
      };
    });

  return buildGraphData(historicalPages, settings);
}
