import React, { useState } from "react";
import {
  Search,
  ChevronRight,
  ChevronLeft,
  Plus,
  Trash2,
  RotateCcw,
  Sparkles,
  Unlink,
  Sliders,
} from "lucide-react";
import type {
  GraphEdgeType,
  GraphGroupRule,
  GraphNodeModel,
  GraphSettings,
  UnlinkedMentionHint,
} from "./graphModel";

interface GraphDiscoverySidebarProps {
  settings: GraphSettings;
  onSettingsChange: (next: GraphSettings) => void;
  allTags: Array<{ tag: string; count: number }>;
  orphans: GraphNodeModel[];
  unlinkedMentions: UnlinkedMentionHint[];
  nodeCount: number;
  edgeCount: number;
  onSelectNode: (id: string) => void;
  onResetLayout: () => void;
  onAcceptUnlinked: (hint: UnlinkedMentionHint) => void;
}

type SectionKey = "scope" | "filters" | "groups" | "display" | "forces" | "orphans";

const GROUP_COLORS = ["#8b5cf6", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#ef4444"];

export default function GraphDiscoverySidebar({
  settings,
  onSettingsChange,
  allTags,
  orphans,
  unlinkedMentions,
  nodeCount,
  edgeCount,
  onSelectNode,
  onResetLayout,
  onAcceptUnlinked,
}: GraphDiscoverySidebarProps) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<SectionKey>("filters");
  const [newGroupQuery, setNewGroupQuery] = useState("");
  const [newGroupColor, setNewGroupColor] = useState(GROUP_COLORS[0]);

  const update = (patch: Partial<GraphSettings>) => onSettingsChange({ ...settings, ...patch });

  const toggleEdgeType = (t: GraphEdgeType) => {
    update({
      filters: {
        ...settings.filters,
        edgeTypes: { ...settings.filters.edgeTypes, [t]: !settings.filters.edgeTypes[t] },
      },
    });
  };

  const addGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupQuery.trim()) return;
    const next: GraphGroupRule = {
      id: `grp-${Date.now()}`,
      label: newGroupQuery.trim(),
      query: newGroupQuery.trim(),
      color: newGroupColor,
    };
    update({ groups: [...settings.groups, next] });
    setNewGroupQuery("");
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="absolute top-16 right-4 z-30 flex items-center gap-1.5 h-8 px-3 rounded-full bg-background/90 backdrop-blur-xl border border-border/70 shadow-md text-xs font-medium text-foreground hover:bg-muted transition cursor-pointer"
        title="Open graph controls"
      >
        <Sliders size={12} />
        <span className="hidden sm:inline">Graph Controls</span>
        <ChevronLeft size={12} />
      </button>
    );
  }

  return (
    <aside className="absolute top-14 right-3 bottom-4 sm:bottom-32 z-30 w-[290px] max-w-[calc(100vw-24px)] flex flex-col rounded-2xl border border-border/80 bg-background/95 backdrop-blur-xl shadow-xl overflow-hidden text-xs">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-border/70 shrink-0">
        <div>
          <div className="font-semibold text-foreground">Graph Inspector</div>
          <div className="text-[10px] text-muted-foreground tabular-nums">
            {nodeCount} nodes · {edgeCount} links
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
          title="Collapse"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Section tabs */}
      <div className="grid grid-cols-3 gap-1 p-1.5 border-b border-border/60 bg-muted/30 shrink-0">
        {(
          [
            ["scope", "Scope"],
            ["filters", "Filters"],
            ["groups", "Groups"],
            ["display", "Display"],
            ["forces", "Forces"],
            ["orphans", `Orphans (${orphans.length})`],
          ] as Array<[SectionKey, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`rounded-lg py-1 px-1.5 text-[10.5px] font-medium truncate transition cursor-pointer ${
              section === key
                ? "bg-foreground text-background shadow-2xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {section === "scope" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted p-1">
              {(["global", "local"] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => update({ scope: sc })}
                  className={`rounded-lg py-1.5 text-xs font-medium capitalize transition cursor-pointer ${
                    settings.scope === sc ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                  }`}
                >
                  {sc}
                </button>
              ))}
            </div>

            {settings.scope === "local" && (
              <div className="space-y-2.5 pt-1">
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>Depth</span>
                    <span className="tabular-nums font-medium">{settings.localDepth}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={settings.localDepth}
                    onChange={(e) => update({ localDepth: Number(e.target.value) })}
                    className="w-full accent-foreground"
                  />
                </div>
                {(
                  [
                    ["localIncoming", "Incoming links"],
                    ["localOutgoing", "Outgoing links"],
                    ["localNeighborLinks", "Neighbor-to-neighbor links"],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="flex items-center justify-between cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={settings[field]}
                      onChange={() => update({ [field]: !settings[field] })}
                      className="accent-foreground"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {section === "filters" && (
          <div className="space-y-3">
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-2.5 text-muted-foreground" />
              <input
                value={settings.filters.search}
                onChange={(e) => update({ filters: { ...settings.filters, search: e.target.value } })}
                placeholder="Search title, tag:ai, orphan, -draft"
                className="w-full rounded-lg border border-border bg-muted/40 pl-7 pr-2.5 py-1.5 text-xs outline-none focus:border-foreground/40"
              />
            </div>

            <label className="flex items-center justify-between cursor-pointer">
              <span>Show orphans</span>
              <input
                type="checkbox"
                checked={settings.filters.showOrphans}
                onChange={() =>
                  update({ filters: { ...settings.filters, showOrphans: !settings.filters.showOrphans } })
                }
              />
            </label>

            <div className="space-y-1.5 pt-1 border-t border-border/60">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Edge Types
              </div>
              {(
                [
                  ["hierarchy", "Hierarchy (parent/child)"],
                  ["mention", "[[Mentions]]"],
                  ["tag", "Shared tags"],
                  ["canvas", "Canvas / embeds"],
                  ["suggested", "AI-suggested (dashed)"],
                ] as Array<[GraphEdgeType, string]>
              ).map(([t, label]) => (
                <label key={t} className="flex items-center justify-between cursor-pointer">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={settings.filters.edgeTypes[t]}
                    onChange={() => toggleEdgeType(t)}
                  />
                </label>
              ))}
            </div>

            {allTags.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-border/60">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Tags
                </div>
                <div className="flex flex-wrap gap-1">
                  {allTags.slice(0, 16).map(({ tag, count }) => {
                    const active = settings.filters.tag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          update({ filters: { ...settings.filters, tag: active ? null : tag } })
                        }
                        className={`rounded-full px-2 py-0.5 text-[10.5px] border transition cursor-pointer ${
                          active
                            ? "bg-foreground text-background border-foreground"
                            : "border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        #{tag} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {section === "groups" && (
          <div className="space-y-3">
            <p className="text-[11px] text-muted-foreground">
              Color rules apply in order (first match wins). Supports <code className="font-mono">tag:name</code>,{" "}
              <code className="font-mono">orphan</code>, or text.
            </p>
            <form onSubmit={addGroup} className="space-y-2">
              <div className="flex gap-1.5">
                <input
                  value={newGroupQuery}
                  onChange={(e) => setNewGroupQuery(e.target.value)}
                  placeholder="e.g. tag:ai"
                  className="flex-1 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-foreground text-background px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                  title="Add group"
                >
                  <Plus size={13} />
                </button>
              </div>
              <div className="flex gap-1.5">
                {GROUP_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewGroupColor(c)}
                    className={`h-5 w-5 rounded-full cursor-pointer ${
                      newGroupColor === c ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </form>

            <div className="space-y-1.5">
              {settings.groups.map((g) => (
                <div key={g.id} className="flex items-center justify-between rounded-lg border border-border px-2.5 py-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: g.color }} />
                    <span className="truncate font-mono text-[11px]">{g.query}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => update({ groups: settings.groups.filter((x) => x.id !== g.id) })}
                    className="text-muted-foreground hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              {settings.groups.length === 0 && (
                <div className="text-[11px] text-muted-foreground">No custom groups yet.</div>
              )}
            </div>
          </div>
        )}

        {section === "display" && (
          <div className="space-y-3">
            {(
              [
                ["nodeSize", "Node size", 3, 14, 0.5],
                ["linkThickness", "Link thickness", 0.5, 3, 0.25],
                ["textFadeThreshold", "Text fade threshold", 0.2, 1.5, 0.05],
              ] as const
            ).map(([field, label, min, max, step]) => (
              <div key={field}>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>{label}</span>
                  <span className="tabular-nums">{settings.display[field]}</span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={settings.display[field]}
                  onChange={(e) =>
                    update({ display: { ...settings.display, [field]: Number(e.target.value) } })
                  }
                  className="w-full accent-foreground"
                />
              </div>
            ))}

            {(
              [
                ["sizeByDegree", "Size by link count"],
                ["showLabels", "Show labels"],
                ["showArrows", "Show arrows"],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="flex items-center justify-between cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={settings.display[field]}
                  onChange={() =>
                    update({ display: { ...settings.display, [field]: !settings.display[field] } })
                  }
                />
              </label>
            ))}
          </div>
        )}

        {section === "forces" && (
          <div className="space-y-3">
            {(
              [
                ["centerStrength", "Center force", 0.005, 0.12, 0.005],
                ["repelStrength", "Repel force", 400, 5000, 100],
                ["linkStrength", "Link force", 0.01, 0.2, 0.01],
                ["linkDistance", "Link distance", 40, 260, 5],
              ] as const
            ).map(([field, label, min, max, step]) => (
              <div key={field}>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>{label}</span>
                  <span className="tabular-nums">{settings.forces[field]}</span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={settings.forces[field]}
                  onChange={(e) =>
                    update({ forces: { ...settings.forces, [field]: Number(e.target.value) } })
                  }
                  className="w-full accent-foreground"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={onResetLayout}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-border py-1.5 text-xs font-medium hover:bg-muted cursor-pointer"
            >
              <RotateCcw size={12} /> Reset Layout
            </button>
          </div>
        )}

        {section === "orphans" && (
          <div className="space-y-3">
            {unlinkedMentions.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <Sparkles size={10} /> Unlinked Mentions ({unlinkedMentions.length})
                </div>
                {unlinkedMentions.slice(0, 8).map((u) => (
                  <div key={`${u.sourceId}->${u.targetId}`} className="rounded-lg border border-border p-2 space-y-1">
                    <div className="truncate font-medium">
                      {u.sourceTitle} → {u.targetTitle}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                      <span>{u.count}× unlinked</span>
                      <button
                        type="button"
                        onClick={() => onAcceptUnlinked(u)}
                        className="rounded bg-foreground text-background px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                      >
                        Link [[ ]]
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <Unlink size={10} /> Orphan Pages ({orphans.length})
              </div>
              {orphans.length === 0 ? (
                <div className="text-[11px] text-muted-foreground">Every page is connected.</div>
              ) : (
                orphans.slice(0, 20).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => onSelectNode(o.id)}
                    className="w-full text-left rounded-lg px-2 py-1 hover:bg-muted truncate cursor-pointer"
                  >
                    {o.isLocked ? "🔒 Locked page" : o.title}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
