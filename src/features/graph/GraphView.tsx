import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ZoomIn, ZoomOut, Maximize, Clock, X, Check, Ban, Sparkles } from "lucide-react";
import { supabase } from "../../lib/supabase";
import type { Block, Page } from "../../lib/supabaseService";
import { realtimeCollab } from "../../lib/realtimeCollab";
import { CANVAS_VERSION, createBoard, makeElement, saveCanvasData, type CanvasData, type Connector } from "../canvas/canvasStore";
import GraphCanvas2D, { type PresenceDot } from "./GraphCanvas2D";
import GraphBreadcrumb from "./GraphBreadcrumb";
import GraphControls from "./GraphControls";
import GraphDiscoverySidebar from "./GraphDiscoverySidebar";
import GraphInfoPanel from "./GraphInfoPanel";
import GraphLegend from "./GraphLegend";
import GraphMiniMap from "./GraphMiniMap";
import {
  buildGraphData,
  buildSnapshotAtDate,
  DEFAULT_GRAPH_SETTINGS,
  extractLocalSubgraph,
  matchesSearchQuery,
  type GraphEdgeModel,
  type GraphNodeModel,
  type GraphSettings,
  type UnlinkedMentionHint,
} from "./graphModel";
import { SpatialForceSimulation } from "./graphPhysics";
import { loadSyncedGraphState, saveSyncedGraphState } from "./graphSync";

interface GraphViewProps {
  pages: Page[];
  activeId?: string | null;
  workspaceId?: string;
  onSelect?: (pageId: string) => void;
  onUpdatePage?: (pageId: string, patch: Partial<Page>) => void;
  onOpenCanvas?: () => void;
}

interface VersionRow {
  page_id: string;
  title?: string | null;
  blocks?: Block[] | null;
  created_at: string;
}

export default function GraphView({
  pages,
  activeId,
  workspaceId = "default",
  onSelect,
  onUpdatePage,
  onOpenCanvas,
}: GraphViewProps) {
  const [settings, setSettings] = useState<GraphSettings>(DEFAULT_GRAPH_SETTINGS);
  const [savedPositions, setSavedPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [syncedReady, setSyncedReady] = useState(false);

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const [containerSize, setContainerSize] = useState({ width: 960, height: 640 });
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [hoveredNode, setHoveredNode] = useState<{ node: GraphNodeModel; pos: { x: number; y: number }; mod: boolean } | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<{ edge: GraphEdgeModel; pos: { x: number; y: number } } | null>(null);
  const [activeSuggestion, setActiveSuggestion] = useState<{ edge: GraphEdgeModel; pos: { x: number; y: number } } | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Time-travel state
  const [timeTravelActive, setTimeTravelActive] = useState(false);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [timeTravelIndex, setTimeTravelIndex] = useState(100);

  // Presence roster per page
  const [presenceByPageId, setPresenceByPageId] = useState<Map<string, PresenceDot[]>>(new Map());

  const [darkMode, setDarkMode] = useState(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : false
  );
  const reducedMotion = useMemo(() => {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }, []);

  const simulationRef = useRef<SpatialForceSimulation | null>(null);
  if (!simulationRef.current) {
    simulationRef.current = new SpatialForceSimulation(settings.forces, 0, 0);
  }
  const simulation = simulationRef.current;

  // Observe dark mode class changes & container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setContainerSize({ width: el.clientWidth || 960, height: el.clientHeight || 640 });
    });
    ro.observe(el);
    setContainerSize({ width: el.clientWidth || 960, height: el.clientHeight || 640 });

    const mo = new MutationObserver(() => {
      setDarkMode(document.documentElement.classList.contains("dark"));
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, []);

  // Center initial pan when container first mounts
  const initializedPanRef = useRef(false);
  useEffect(() => {
    if (!initializedPanRef.current && containerSize.width > 0) {
      initializedPanRef.current = true;
      setPan({ x: containerSize.width / 2, y: containerSize.height / 2 });
    }
  }, [containerSize]);

  // Load synced layout & settings
  useEffect(() => {
    let active = true;
    loadSyncedGraphState(workspaceId).then((st) => {
      if (!active) return;
      setSavedPositions(st.positions);
      setSettings(st.settings);
      simulation.setForces(st.settings.forces);
      setSyncedReady(true);
    });
    return () => {
      active = false;
    };
  }, [workspaceId, simulation]);

  // Debounced autosave to synced store
  const saveTimerRef = useRef<number | null>(null);
  const scheduleSave = useCallback(
    (nextSettings: GraphSettings, explicitPositions?: Record<string, { x: number; y: number }>) => {
      if (!syncedReady || timeTravelActive) return;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        const positions = explicitPositions ?? simulation.getPositions();
        setSavedPositions(positions);
        void saveSyncedGraphState(workspaceId, {
          positions,
          settings: nextSettings,
          updatedAt: new Date().toISOString(),
        });
      }, 650);
    },
    [syncedReady, timeTravelActive, simulation, workspaceId]
  );

  // Presence roster subscription (no cursor stream)
  useEffect(() => {
    const refreshPresence = () => {
      const next = new Map<string, PresenceDot[]>();
      for (const p of pages) {
        if (p.trashed) continue;
        const users = realtimeCollab.getPresenceUsers(p.id);
        if (users.length > 0) {
          next.set(
            p.id,
            users.map((u) => ({ userId: u.userId, name: u.userName, color: u.userColor || "#10b981" }))
          );
        }
      }
      setPresenceByPageId(next);
    };
    refreshPresence();
    const unsub = realtimeCollab.on("presence:sync", refreshPresence);
    return () => {
      unsub();
    };
  }, [pages]);

  // Load version snapshots when time-travel is toggled on
  useEffect(() => {
    if (!timeTravelActive || versions.length > 0 || !supabase) return;
    const ids = pages.filter((p) => !p.trashed).map((p) => p.id).slice(0, 200);
    if (ids.length === 0) return;
    (supabase as unknown as { from(t: string): any })
      .from("page_versions")
      .select("page_id, title, blocks, created_at")
      .in("page_id", ids)
      .order("created_at", { ascending: true })
      .limit(400)
      .then(({ data }: { data?: VersionRow[] }) => {
        if (Array.isArray(data)) setVersions(data);
      })
      .catch(() => {});
  }, [timeTravelActive, versions.length, pages]);

  const timeBounds = useMemo(() => {
    const times = pages
      .map((p) => (p.createdAt ? new Date(p.createdAt).getTime() : NaN))
      .filter((t) => Number.isFinite(t));
    const min = times.length > 0 ? Math.min(...times) : Date.now() - 30 * 86400000;
    const max = Date.now();
    return { min, max: Math.max(min + 1, max) };
  }, [pages]);

  const timeTravelIso = useMemo(() => {
    const t = timeBounds.min + ((timeBounds.max - timeBounds.min) * timeTravelIndex) / 100;
    return new Date(t).toISOString();
  }, [timeBounds, timeTravelIndex]);

  // Build graph data (live or time-travel snapshot)
  const rawGraph = useMemo(() => {
    if (timeTravelActive) {
      return buildSnapshotAtDate(pages, versions, timeTravelIso, settings);
    }
    return buildGraphData(pages, settings);
  }, [pages, versions, timeTravelActive, timeTravelIso, settings]);

  // Apply scope (global vs local) and live filters without rebuilding simulation from scratch
  const visibleGraph = useMemo(() => {
    let nodes = rawGraph.nodes;
    let edges = rawGraph.edges;

    if (settings.scope === "local") {
      const focusId = selectedNodeId || activeId || nodes[0]?.id || null;
      const sub = extractLocalSubgraph(nodes, edges, focusId, settings.localDepth, {
        incoming: settings.localIncoming,
        outgoing: settings.localOutgoing,
        neighborLinks: settings.localNeighborLinks,
      });
      nodes = sub.nodes;
      edges = sub.edges;
    }

    if (!settings.filters.showOrphans) {
      nodes = nodes.filter((n) => !n.isOrphan);
    }
    if (settings.filters.tag) {
      const tagNeedle = settings.filters.tag.toLowerCase();
      nodes = nodes.filter((n) => !n.isLocked && n.tags.some((t) => t.toLowerCase() === tagNeedle));
    }
    if (settings.filters.search.trim()) {
      nodes = nodes.filter((n) => matchesSearchQuery(n, settings.filters.search));
    }

    const keepIds = new Set(nodes.map((n) => n.id));
    edges = edges.filter((e) => keepIds.has(e.source) && keepIds.has(e.target));

    return { nodes, edges };
  }, [rawGraph, settings, selectedNodeId, activeId]);

  // Sync physics engine whenever visible nodes/edges or saved positions change
  useEffect(() => {
    simulation.syncGraph(visibleGraph.nodes, visibleGraph.edges, savedPositions);
  }, [visibleGraph.nodes, visibleGraph.edges, savedPositions, simulation]);

  const handleSettingsChange = (next: GraphSettings) => {
    const forcesChanged =
      next.forces.centerStrength !== settings.forces.centerStrength ||
      next.forces.repelStrength !== settings.forces.repelStrength ||
      next.forces.linkStrength !== settings.forces.linkStrength ||
      next.forces.linkDistance !== settings.forces.linkDistance;
    setSettings(next);
    if (forcesChanged) simulation.setForces(next.forces);
    scheduleSave(next);
  };

  const handleResetLayout = () => {
    simulation.resetPositions();
    setPan({ x: containerSize.width / 2, y: containerSize.height / 2 });
    setScale(1);
    scheduleSave(settings, {});
  };

  const handleFitGraph = () => {
    const nodes = visibleGraph.nodes;
    if (nodes.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of nodes) {
      const sim = simulation.getNode(n.id);
      if (!sim) continue;
      if (sim.x < minX) minX = sim.x;
      if (sim.y < minY) minY = sim.y;
      if (sim.x > maxX) maxX = sim.x;
      if (sim.y > maxY) maxY = sim.y;
    }
    if (!Number.isFinite(minX)) return;
    const pad = 90;
    const bw = Math.max(120, maxX - minX + pad * 2);
    const bh = Math.max(120, maxY - minY + pad * 2);
    const nextScale = Math.max(0.2, Math.min(1.6, Math.min(containerSize.width / bw, containerSize.height / bh)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setScale(nextScale);
    setPan({
      x: containerSize.width / 2 - cx * nextScale,
      y: containerSize.height / 2 - cy * nextScale,
    });
  };

  const centerOnNode = (id: string) => {
    const sim = simulation.getNode(id);
    setSelectedNodeId(id);
    if (!sim) return;
    const nextScale = Math.max(scale, 1.1);
    setScale(nextScale);
    setPan({
      x: containerSize.width / 2 - sim.x * nextScale,
      y: containerSize.height / 2 - sim.y * nextScale,
    });
  };

  const acceptSuggestedLink = (sourceId: string, targetId: string, suggestionId?: string) => {
    if (timeTravelActive || !onUpdatePage) return;
    const sourcePage = pages.find((p) => p.id === sourceId);
    const targetPage = pages.find((p) => p.id === targetId);
    if (!sourcePage || !targetPage || targetPage.isEncrypted && targetPage.isLocked) return;

    const targetTitle = targetPage.title || "Untitled";
    const newBlock: Block = {
      id: `lnk-${Date.now().toString(36)}`,
      type: "text",
      text: `Related: [[${targetTitle}]]`,
    };
    onUpdatePage(sourceId, { blocks: [...(sourcePage.blocks ?? []), newBlock] });
    if (suggestionId) {
      handleSettingsChange({
        ...settings,
        dismissedSuggestions: [...settings.dismissedSuggestions, suggestionId],
      });
    }
    setActiveSuggestion(null);
  };

  const dismissSuggestedLink = (suggestionId: string) => {
    handleSettingsChange({
      ...settings,
      dismissedSuggestions: [...settings.dismissedSuggestions, suggestionId],
    });
    setActiveSuggestion(null);
  };

  const handleSendToCanvas = () => {
    const chosenNodes =
      selectedIds.size > 0
        ? visibleGraph.nodes.filter((n) => selectedIds.has(n.id))
        : visibleGraph.nodes.slice(0, 30);
    if (chosenNodes.length === 0) return;

    const targetPageId = activeId || chosenNodes[0].id;
    const chosenSet = new Set(chosenNodes.map((n) => n.id));
    const board = createBoard(targetPageId, `Graph Export (${chosenNodes.length})`);
    const elements: Record<string, ReturnType<typeof makeElement>> = {};
    const pageToEl = new Map<string, string>();

    chosenNodes.forEach((n, idx) => {
      const sim = simulation.getNode(n.id);
      const x = sim ? Math.round(sim.x * 1.4 + 400) : 200 + (idx % 5) * 260;
      const y = sim ? Math.round(sim.y * 1.4 + 300) : 200 + Math.floor(idx / 5) * 160;
      const el = makeElement("sticky", x, y);
      el.text = n.isLocked
        ? "🔒 Locked Page"
        : n.previewText
          ? `${n.title}\n\n${n.previewText}`
          : n.title;
      elements[el.id] = el;
      pageToEl.set(n.id, el.id);
    });

    const connectors: Connector[] = [];
    for (const e of visibleGraph.edges) {
      if (e.type === "suggested") continue;
      if (!chosenSet.has(e.source) || !chosenSet.has(e.target)) continue;
      const fromId = pageToEl.get(e.source);
      const toId = pageToEl.get(e.target);
      if (fromId && toId) {
        connectors.push({
          id: `conn-${connectors.length}`,
          from: fromId,
          to: toId,
          type: "related_to",
          label: e.type,
        });
      }
    }

    const canvasData: CanvasData = {
      version: CANVAS_VERSION,
      elements,
      connectors,
      blockMeta: {},
    };
    saveCanvasData(targetPageId, canvasData, board.id);
    onOpenCanvas?.();
  };

  const selectedNode = selectedNodeId ? rawGraph.nodeMap.get(selectedNodeId) ?? null : null;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 overflow-hidden bg-[#f8fafc] dark:bg-[#0b0e14] border-t border-border select-none"
    >
      {/* Top unified bar */}
      <div className="absolute top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto">
          <GraphBreadcrumb
            activeNodeClusterName={selectedNode && !selectedNode.isLocked ? selectedNode.clusterName : undefined}
            totalNodesCount={visibleGraph.nodes.length}
          />
        </div>
        <div className="pointer-events-auto">
          <GraphControls
            scope={settings.scope}
            onToggleScope={(scope) => handleSettingsChange({ ...settings, scope })}
            timeTravelActive={timeTravelActive}
            onToggleTimeTravel={() => setTimeTravelActive((v) => !v)}
            selectedCount={selectedIds.size}
            onSendToCanvas={handleSendToCanvas}
            onResetLayout={handleResetLayout}
            onFitGraph={handleFitGraph}
          />
        </div>
      </div>

      {/* Time-travel banner */}
      {timeTravelActive && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-full border border-amber-500/40 bg-amber-500/10 backdrop-blur-md px-4 py-1.5 text-xs shadow-lg max-w-[92vw]">
          <Clock size={13} className="text-amber-600 dark:text-amber-300 shrink-0" />
          <span className="font-medium text-foreground whitespace-nowrap">
            Viewing {new Date(timeTravelIso).toLocaleDateString()} (read-only)
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={timeTravelIndex}
            onChange={(e) => setTimeTravelIndex(Number(e.target.value))}
            className="w-28 sm:w-44 accent-amber-500"
          />
          <button
            type="button"
            onClick={() => setTimeTravelActive(false)}
            className="rounded-full bg-foreground text-background px-2.5 py-0.5 text-[11px] font-medium cursor-pointer shrink-0"
          >
            Return to present
          </button>
        </div>
      )}

      {/* Empty / small workspace state */}
      {visibleGraph.nodes.length === 0 ? (
        <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-border bg-background/90 p-6 shadow-sm space-y-2">
            <Sparkles size={20} className="mx-auto text-violet-500" />
            <h3 className="text-sm font-semibold text-foreground">Your Thought Graph is empty</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Create pages and connect them with <code className="font-mono">[[Page Title]]</code> mentions,
              shared <code className="font-mono">#tags</code>, or sub-pages to grow your graph.
            </p>
          </div>
        </div>
      ) : (
        <GraphCanvas2D
          nodes={visibleGraph.nodes}
          edges={visibleGraph.edges}
          simulation={simulation}
          activeId={activeId}
          selectedIds={selectedIds}
          hoveredNodeId={hoveredNode?.node.id ?? null}
          hoveredEdgeId={hoveredEdge?.edge.id ?? null}
          presenceByPageId={presenceByPageId}
          display={settings.display}
          pan={pan}
          scale={scale}
          darkMode={darkMode}
          reducedMotion={reducedMotion}
          onPanChange={setPan}
          onScaleChange={setScale}
          onHoverNode={(node, pos, mod) => setHoveredNode(node && pos ? { node, pos, mod } : null)}
          onHoverEdge={(edge, pos) => setHoveredEdge(edge && pos ? { edge, pos } : null)}
          onClickNode={(node, shiftKey) => {
            if (shiftKey) {
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (next.has(node.id)) next.delete(node.id);
                else next.add(node.id);
                return next;
              });
              return;
            }
            setSelectedNodeId(node.id);
            onSelect?.(node.id);
          }}
          onClickSuggestedEdge={(edge, pos) => setActiveSuggestion({ edge, pos })}
          onDragEnd={() => scheduleSave(settings)}
          onLassoSelect={(ids) => setSelectedIds(new Set(ids))}
        />
      )}

      {/* Modifier-key hover page preview (blocked for locked pages) */}
      {hoveredNode && hoveredNode.mod && !hoveredNode.node.isLocked && (
        <div
          className="pointer-events-none absolute z-40 w-64 rounded-xl border border-border bg-background/95 backdrop-blur-md p-3 shadow-xl text-xs"
          style={{
            left: Math.min(containerSize.width - 270, hoveredNode.pos.x + 14),
            top: Math.min(containerSize.height - 140, hoveredNode.pos.y + 14),
          }}
        >
          <div className="font-semibold text-foreground truncate">{hoveredNode.node.title}</div>
          {hoveredNode.node.previewText ? (
            <p className="mt-1 text-[11px] text-muted-foreground line-clamp-3">{hoveredNode.node.previewText}</p>
          ) : (
            <p className="mt-1 text-[11px] text-muted-foreground italic">Empty page</p>
          )}
        </div>
      )}

      {/* Edge hover reason tooltip */}
      {hoveredEdge && !activeSuggestion && (
        <div
          className="pointer-events-none absolute z-40 rounded-lg border border-border bg-background/95 backdrop-blur-md px-2.5 py-1.5 text-[11px] shadow-md"
          style={{
            left: Math.min(containerSize.width - 220, hoveredEdge.pos.x + 10),
            top: Math.min(containerSize.height - 50, hoveredEdge.pos.y + 10),
          }}
        >
          <span className="font-medium text-foreground">{hoveredEdge.edge.reason}</span>
          {hoveredEdge.edge.type === "suggested" && (
            <span className="ml-1.5 text-amber-600 dark:text-amber-400">· Click to link</span>
          )}
        </div>
      )}

      {/* Suggested edge action popover */}
      {activeSuggestion && !timeTravelActive && (
        <div
          className="absolute z-40 w-60 rounded-xl border border-amber-500/40 bg-background/95 backdrop-blur-md p-3 shadow-xl text-xs space-y-2"
          style={{
            left: Math.min(containerSize.width - 250, activeSuggestion.pos.x + 10),
            top: Math.min(containerSize.height - 120, activeSuggestion.pos.y + 10),
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <Sparkles size={11} /> Suggested Link
            </span>
            <button onClick={() => setActiveSuggestion(null)} className="cursor-pointer text-muted-foreground">
              <X size={12} />
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">{activeSuggestion.edge.reason}</p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() =>
                acceptSuggestedLink(
                  activeSuggestion.edge.source,
                  activeSuggestion.edge.target,
                  activeSuggestion.edge.id
                )
              }
              className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-foreground text-background py-1 text-[11px] font-medium cursor-pointer"
            >
              <Check size={11} /> Accept [[ ]]
            </button>
            <button
              type="button"
              onClick={() => dismissSuggestedLink(activeSuggestion.edge.id)}
              className="flex items-center justify-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <Ban size={11} /> Dismiss
            </button>
          </div>
        </div>
      )}

      <GraphDiscoverySidebar
        settings={settings}
        onSettingsChange={handleSettingsChange}
        allTags={rawGraph.allTags}
        orphans={rawGraph.orphans}
        unlinkedMentions={rawGraph.unlinkedMentions}
        nodeCount={visibleGraph.nodes.length}
        edgeCount={visibleGraph.edges.length}
        onSelectNode={centerOnNode}
        onResetLayout={handleResetLayout}
        onAcceptUnlinked={(u: UnlinkedMentionHint) => acceptSuggestedLink(u.sourceId, u.targetId)}
      />

      <GraphLegend
        groups={settings.groups}
        clusters={rawGraph.clusters}
        onRenameCluster={(cid, name) =>
          handleSettingsChange({
            ...settings,
            clusterNames: { ...settings.clusterNames, [cid]: name },
          })
        }
      />

      {selectedNode && (
        <GraphInfoPanel
          node={selectedNode}
          edges={rawGraph.edges}
          nodeMap={rawGraph.nodeMap}
          readOnly={timeTravelActive}
          onClose={() => setSelectedNodeId(null)}
          onCenter={centerOnNode}
          onOpenPage={(id) => onSelect?.(id)}
          onAcceptSuggestion={(edge) => acceptSuggestedLink(edge.source, edge.target, edge.id)}
          onDismissSuggestion={(edge) => dismissSuggestedLink(edge.id)}
        />
      )}

      {/* Bottom-left zoom pill */}
      <div className="absolute bottom-4 left-4 z-30 flex items-center gap-0.5 h-9 px-1.5 rounded-full bg-background/90 backdrop-blur-xl border border-border/70 shadow-md">
        <button
          type="button"
          onClick={() => setScale((s) => Math.max(0.15, +(s - 0.15).toFixed(2)))}
          aria-label="Zoom out"
          className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
        >
          <ZoomOut size={13} />
        </button>
        <button
          type="button"
          onClick={() => {
            setPan({ x: containerSize.width / 2, y: containerSize.height / 2 });
            setScale(1);
          }}
          className="px-2 h-7 rounded-full text-[11px] font-medium tabular-nums text-foreground hover:bg-muted cursor-pointer"
          title="Reset zoom"
        >
          {Math.round(scale * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setScale((s) => Math.min(3.5, +(s + 0.15).toFixed(2)))}
          aria-label="Zoom in"
          className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
        >
          <ZoomIn size={13} />
        </button>
        <div className="w-px h-3.5 bg-border mx-0.5" />
        <button
          type="button"
          onClick={handleFitGraph}
          aria-label="Fit graph"
          className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
        >
          <Maximize size={13} />
        </button>
      </div>

      <GraphMiniMap
        nodes={visibleGraph.nodes}
        simulation={simulation}
        pan={pan}
        scale={scale}
        containerWidth={containerSize.width}
        containerHeight={containerSize.height}
        darkMode={darkMode}
        onPanChange={setPan}
      />
    </div>
  );
}
