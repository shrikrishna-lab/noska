import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderPlus,
  GanttChart,
  Layers,
  Maximize2,
  Minimize2,
  Plus,
  Share2,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import {
  createDefaultProject,
  deleteTimelineProjectFromDb,
  exportTimelineMarkdown,
  exportTimelineProjectJson,
  fetchTimelineProjectsFromDb,
  loadTimelineProjects,
  parseImportedTimelineProject,
  saveTimelineProjects,
  upsertTimelineProjectToDb,
  type TimelineItem,
  type TimelineItemStatus,
  type TimelineProject,
} from "../lib/timelineProjects";

interface TimelineWorkspaceProps {
  onToast?: (msg: string) => void;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIsoDate(str: string): Date {
  const [y, m, d] = str.split("-").map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

export default function TimelineWorkspace({ onToast }: TimelineWorkspaceProps) {
  const [projects, setProjects] = useState<TimelineProject[]>(() => loadTimelineProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => projects[0]?.id ?? "");
  const [viewMode, setViewMode] = useState<"month" | "gantt">("month");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [cursorDate, setCursorDate] = useState(() => new Date());

  useEffect(() => {
    setPortalTarget(document.getElementById("calendar-route-actions"));
  }, [isFullscreen]);

  useEffect(() => {
    let active = true;
    void fetchTimelineProjectsFromDb().then((merged) => {
      if (!active || merged.length === 0) return;
      setProjects(merged);
      setActiveProjectId((curr) => (merged.some((p) => p.id === curr) ? curr : merged[0].id));
    });
    return () => {
      active = false;
    };
  }, []);

  // Modals
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjName, setNewProjName] = useState("");
  const [newProjKind, setNewProjKind] = useState<TimelineProject["kind"]>("Product");
  const [newProjLanes, setNewProjLanes] = useState("Planning, Design, Production, Launch");

  const [editingItem, setEditingItem] = useState<TimelineItem | null>(null);
  const [showItemModal, setShowItemModal] = useState(false);
  const [itemTitle, setItemTitle] = useState("");
  const [itemLane, setItemLane] = useState("");
  const [itemStart, setItemStart] = useState(toIsoDate(new Date()));
  const [itemEnd, setItemEnd] = useState(toIsoDate(new Date()));
  const [itemStatus, setItemStatus] = useState<TimelineItemStatus>("in-progress");
  const [itemProgress, setItemProgress] = useState(40);
  const [itemAssignees, setItemAssignees] = useState<string[]>([]);
  const [itemAssigneeDraft, setItemAssigneeDraft] = useState("");
  const [itemIsMilestone, setItemIsMilestone] = useState(false);

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteInput, setInviteInput] = useState("");

  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState("");

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId],
  );

  const updateProjects = (updater: (prev: TimelineProject[]) => TimelineProject[]) => {
    setProjects((prev) => {
      const next = updater(prev);
      saveTimelineProjects(next);
      const prevMap = new Map(prev.map((p) => [p.id, p]));
      const nextIds = new Set(next.map((p) => p.id));
      for (const p of next) {
        const old = prevMap.get(p.id);
        if (!old || old.updatedAt !== p.updatedAt || old !== p) {
          void upsertTimelineProjectToDb(p);
        }
      }
      for (const p of prev) {
        if (!nextIds.has(p.id)) {
          void deleteTimelineProjectFromDb(p.id);
        }
      }
      return next;
    });
  };

  const patchActiveProject = (patch: Partial<TimelineProject>) => {
    if (!activeProject) return;
    updateProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p,
      ),
    );
  };

  const openNewItemModal = (prefillDate?: string, prefillLane?: string) => {
    const d = prefillDate || toIsoDate(new Date());
    setEditingItem(null);
    setItemTitle("");
    setItemLane(prefillLane || activeProject?.lanes[0] || "Planning");
    setItemStart(d);
    setItemEnd(d);
    setItemStatus("in-progress");
    setItemProgress(35);
    setItemAssignees([]);
    setItemAssigneeDraft("");
    setItemIsMilestone(false);
    setShowItemModal(true);
  };

  const openEditItemModal = (item: TimelineItem) => {
    setEditingItem(item);
    setItemTitle(item.title);
    setItemLane(item.lane);
    setItemStart(item.startDate);
    setItemEnd(item.endDate);
    setItemStatus(item.status);
    setItemProgress(item.progress);
    setItemAssignees(item.assignees);
    setItemAssigneeDraft("");
    setItemIsMilestone(Boolean(item.isMilestone));
    setShowItemModal(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !itemTitle.trim()) return;
    const start = itemStart;
    const end = itemEnd < itemStart ? itemStart : itemEnd;
    const pendingAssignee = itemAssigneeDraft.trim();
    const finalAssignees = pendingAssignee
      ? Array.from(new Set([...itemAssignees, pendingAssignee]))
      : itemAssignees;

    const nextItem: TimelineItem = {
      id: editingItem?.id ?? `tli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: itemTitle.trim(),
      lane: itemLane || activeProject.lanes[0] || "Planning",
      startDate: start,
      endDate: end,
      status: itemStatus,
      progress: itemStatus === "done" ? 100 : itemStatus === "todo" ? 0 : itemProgress,
      assignees: finalAssignees,
      isMilestone: itemIsMilestone,
    };

    const nextItems = editingItem
      ? activeProject.items.map((it) => (it.id === editingItem.id ? nextItem : it))
      : [...activeProject.items, nextItem];

    const nextMembers = Array.from(new Set([...activeProject.members, ...finalAssignees]));
    patchActiveProject({ items: nextItems, members: nextMembers });
    setShowItemModal(false);
    onToast?.(editingItem ? `Updated "${nextItem.title}"` : `Added "${nextItem.title}"`);
  };

  const handleCycleStatus = (item: TimelineItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!activeProject) return;
    const order: TimelineItemStatus[] = ["todo", "in-progress", "done"];
    const nextStatus = order[(order.indexOf(item.status) + 1) % order.length];
    const nextProgress = nextStatus === "done" ? 100 : nextStatus === "todo" ? 0 : 45;
    patchActiveProject({
      items: activeProject.items.map((it) =>
        it.id === item.id ? { ...it, status: nextStatus, progress: nextProgress } : it,
      ),
    });
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    const lanes = newProjLanes
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const proj = createDefaultProject(newProjName.trim(), newProjKind);
    if (lanes.length > 0) proj.lanes = lanes;
    updateProjects((prev) => [proj, ...prev]);
    setActiveProjectId(proj.id);
    setNewProjName("");
    setShowNewProject(false);
    onToast?.(`Created project "${proj.name}"`);
  };

  const handleInviteMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !inviteInput.trim()) return;
    const people = inviteInput
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (people.length === 0) return;
    patchActiveProject({
      members: Array.from(new Set([...activeProject.members, ...people])),
    });
    setInviteInput("");
    onToast?.(`Invited ${people.length} member${people.length === 1 ? "" : "s"}`);
  };

  const handleShare = async () => {
    if (!activeProject) return;
    try {
      await navigator.clipboard.writeText(exportTimelineMarkdown(activeProject));
      onToast?.(`Copied "${activeProject.name}" roadmap summary to clipboard`);
    } catch {
      onToast?.("Unable to copy to clipboard");
    }
  };

  const handleExportJson = () => {
    if (!activeProject) return;
    const json = exportTimelineProjectJson(activeProject);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.timeline.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.(`Exported "${activeProject.name}"`);
  };

  const handleImportJson = (e: React.FormEvent) => {
    e.preventDefault();
    const imported = parseImportedTimelineProject(importText);
    if (!imported) {
      onToast?.("Invalid timeline JSON");
      return;
    }
    updateProjects((prev) => [imported, ...prev]);
    setActiveProjectId(imported.id);
    setImportText("");
    setShowImportModal(false);
    onToast?.(`Imported "${imported.name}" (${imported.items.length} items)`);
  };

  // Build 7-column month grid weeks
  const monthWeeks = useMemo(() => {
    const y = cursorDate.getFullYear();
    const m = cursorDate.getMonth();
    const firstOfMonth = new Date(y, m, 1);
    const lastOfMonth = new Date(y, m + 1, 0);
    const gridStart = new Date(y, m, 1 - firstOfMonth.getDay());
    const gridEnd = new Date(y, m + 1, 6 - lastOfMonth.getDay());

    const weeks: Date[][] = [];
    const cur = new Date(gridStart);
    while (cur <= gridEnd) {
      const week: Date[] = [];
      for (let i = 0; i < 7; i++) {
        week.push(new Date(cur));
        cur.setDate(cur.getDate() + 1);
      }
      weeks.push(week);
    }
    return weeks;
  }, [cursorDate]);

  const todayIso = toIsoDate(new Date());

  const renderStatusRing = (item: TimelineItem) => {
    if (item.status === "done") {
      return (
        <span className="size-4 rounded-full border border-indigo-400/70 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
          <Check size={9.5} strokeWidth={2.5} />
        </span>
      );
    }
    if (item.status === "todo") {
      return <span className="size-4 rounded-full border border-dashed border-[var(--muted)] shrink-0" />;
    }
    const pct = Math.max(15, Math.min(95, item.progress || 40));
    return (
      <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-indigo-500">
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.25" />
        <path
          d={`M8 8 L8 1.75 A6.25 6.25 0 ${pct > 50 ? 1 : 0} 1 ${
            8 + 6.25 * Math.sin((2 * Math.PI * pct) / 100)
          } ${8 - 6.25 * Math.cos((2 * Math.PI * pct) / 100)} Z`}
          fill="currentColor"
          fillOpacity="0.7"
        />
      </svg>
    );
  };

  if (!activeProject) return null;

  const wrapperClass = isFullscreen
    ? "fixed inset-0 z-[100] bg-[var(--bg)] p-4 sm:p-6 overflow-auto flex flex-col gap-3"
    : "space-y-3";

  const toolbarNode = (
    <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {/* Project Switcher */}
          <select
            aria-label="Select timeline project"
            value={activeProject.id}
            onChange={(e) => setActiveProjectId(e.target.value)}
            className="h-8 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12.5px] font-medium text-[var(--text)] outline-none cursor-pointer"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.kind})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNewProject(true)}
            className="grid h-8 w-8 place-items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
            title="New Project"
            aria-label="New Project"
          >
            <FolderPlus size={13.5} />
          </button>

          {/* Month / Period Nav */}
          <div className="inline-flex h-8 items-center gap-0.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              onClick={() => setCursorDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft size={13.5} />
            </button>
            <button
              type="button"
              onClick={() => setCursorDate(new Date())}
              className="px-2 py-0.5 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--hover)] rounded-lg cursor-pointer tabular-nums"
            >
              {cursorDate.toLocaleDateString("en-US", { month: "short", year: "numeric" })}
            </button>
            <button
              type="button"
              onClick={() => setCursorDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)] cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight size={13.5} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Month Span Grid vs Gantt Lanes */}
          <div className="inline-flex h-8 items-center p-0.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={`inline-flex h-7 items-center gap-1 px-2.5 rounded-lg text-[11.5px] font-medium cursor-pointer ${
                viewMode === "month"
                  ? "bg-[var(--text)] text-[var(--surface)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              <Calendar size={11.5} />
              <span>Month Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("gantt")}
              className={`inline-flex h-7 items-center gap-1 px-2.5 rounded-lg text-[11.5px] font-medium cursor-pointer ${
                viewMode === "gantt"
                  ? "bg-[var(--text)] text-[var(--surface)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              <GanttChart size={11.5} />
              <span>Gantt Lanes</span>
            </button>
          </div>

          {/* Compact Action Strip */}
          <div className="inline-flex h-8 items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] divide-x divide-[var(--border)]/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              className="inline-flex h-full items-center gap-1 px-2.5 text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
              title="Invite & assign people"
              aria-label="Invite"
            >
              <UserPlus size={12.5} />
              {activeProject.members.length > 0 && (
                <span className="tabular-nums text-[10.5px] font-medium text-[var(--text)]">
                  {activeProject.members.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="grid h-full w-8 place-items-center text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
              title="Share roadmap summary"
              aria-label="Share"
            >
              <Share2 size={12.5} />
            </button>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="grid h-full w-8 place-items-center text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
              title="Import timeline JSON"
              aria-label="Import"
            >
              <Upload size={12.5} />
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="grid h-full w-8 place-items-center text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
              title="Export timeline JSON"
              aria-label="Export"
            >
              <Download size={12.5} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => openNewItemModal()}
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-[var(--text)] text-[var(--surface)] px-3 text-[12px] font-medium hover:opacity-90 cursor-pointer"
          >
            <Plus size={13} />
            <span>Add Work</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="grid h-8 w-8 place-items-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] cursor-pointer"
            title={isFullscreen ? "Exit full screen" : "Full screen"}
            aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
          >
            {isFullscreen ? <Minimize2 size={13.5} /> : <Maximize2 size={13.5} />}
          </button>
        </div>
      </div>
  );

  return (
    <div className={wrapperClass}>
      {!isFullscreen && portalTarget ? createPortal(toolbarNode, portalTarget) : toolbarNode}

      {/* ── VIEW A: FULL-BLEED 7-COLUMN MONTH TIMELINE GRID (Matches Reference) ── */}
      {viewMode === "month" && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xs flex-1 flex flex-col">
          {/* Weekday Header */}
          <div className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface)]">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-2 text-center text-[10.5px] font-medium tracking-wider text-[var(--muted)] border-r border-[var(--border)]/45 last:border-r-0"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Week Rows */}
          <div className="divide-y divide-[var(--border)]/60 flex-1 flex flex-col">
            {monthWeeks.map((week, wIdx) => {
              const weekStartIso = toIsoDate(week[0]);
              const weekEndIso = toIsoDate(week[6]);
              const spanningItems = activeProject.items
                .filter((it) => !it.isMilestone && it.endDate >= weekStartIso && it.startDate <= weekEndIso)
                .sort((a, b) => a.startDate.localeCompare(b.startDate));

              const rowHeight = Math.max(108, 38 + spanningItems.length * 36);

              return (
                <div key={wIdx} className="relative flex-1" style={{ minHeight: `${rowHeight}px` }}>
                  {/* 7 Day Background Cells */}
                  <div className="grid grid-cols-7 h-full min-h-full absolute inset-0">
                    {week.map((dayDate, dIdx) => {
                      const iso = toIsoDate(dayDate);
                      const isToday = iso === todayIso;
                      const isCurrentMonth = dayDate.getMonth() === cursorDate.getMonth();
                      const dayMilestones = activeProject.items.filter(
                        (it) => it.isMilestone && it.startDate === iso,
                      );

                      return (
                        <div
                          key={dIdx}
                          onClick={() => openNewItemModal(iso)}
                          className={`border-r border-[var(--border)]/45 last:border-r-0 p-1.5 flex flex-col justify-between transition-colors hover:bg-[var(--hover)]/25 cursor-pointer ${
                            isCurrentMonth ? "bg-[var(--surface)]" : "bg-[var(--surface-1)]/45"
                          }`}
                          title={`Click to add work starting ${iso}`}
                        >
                          <div className="flex items-center justify-end gap-1">
                            {dayMilestones.map((ms) => (
                              <button
                                key={ms.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditItemModal(ms);
                                }}
                                className="px-1.5 py-0.5 rounded-md bg-indigo-500 text-white text-[10px] font-medium truncate max-w-[90px] cursor-pointer"
                              >
                                {ms.title}
                              </button>
                            ))}
                            <span
                              className={`text-[11px] tabular-nums inline-flex items-center justify-center ${
                                isToday
                                  ? "size-5 rounded-full bg-[var(--text)] text-[var(--surface)] font-semibold"
                                  : isCurrentMonth
                                    ? "text-[var(--muted)] px-1"
                                    : "text-[var(--muted)]/50 px-1"
                              }`}
                            >
                              {dayDate.getDate()}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Spanning Capsule Bars */}
                  <div className="relative z-10 pt-8 pb-2 px-1 space-y-1.5 pointer-events-none">
                    {spanningItems.map((item) => {
                      const segStart = item.startDate < weekStartIso ? weekStartIso : item.startDate;
                      const segEnd = item.endDate > weekEndIso ? weekEndIso : item.endDate;
                      const startCol = Math.max(0, week.findIndex((d) => toIsoDate(d) === segStart));
                      const endCol = Math.max(startCol, week.findIndex((d) => toIsoDate(d) === segEnd));
                      const leftPct = (startCol / 7) * 100;
                      const widthPct = ((endCol - startCol + 1) / 7) * 100;

                      return (
                        <div key={item.id} className="relative h-8">
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditItemModal(item);
                            }}
                            style={{
                              left: `calc(${leftPct}% + 4px)`,
                              width: `calc(${widthPct}% - 8px)`,
                            }}
                            className="pointer-events-auto absolute inset-y-0 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text)]/45 px-2.5 flex items-center justify-between gap-2 shadow-[0_1px_3px_rgba(0,0,0,0.04)] cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={(e) => handleCycleStatus(item, e)}
                                className="cursor-pointer shrink-0 flex items-center"
                                title="Click to cycle status"
                              >
                                {renderStatusRing(item)}
                              </button>
                              <span
                                className={`text-[12px] font-medium truncate ${
                                  item.status === "done" ? "text-[var(--muted)] line-through" : "text-[var(--text)]"
                                }`}
                              >
                                {item.title}
                              </span>
                            </div>

                            {item.assignees.length > 0 && (
                              <div className="flex -space-x-1.5 shrink-0">
                                {item.assignees.slice(0, 3).map((person, idx) => (
                                  <span
                                    key={idx}
                                    className="size-5 rounded-full bg-[var(--panel)] border border-[var(--surface)] ring-1 ring-[var(--border)] text-[9.5px] font-medium text-[var(--text)] flex items-center justify-center"
                                    title={person}
                                  >
                                    {person.slice(0, 1).toUpperCase()}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── VIEW B: GANTT LANES VIEW ── */}
      {viewMode === "gantt" && (() => {
        const ganttStart = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
        const totalDays = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 0).getDate();
        const days = Array.from({ length: totalDays }, (_, i) => {
          const d = new Date(ganttStart);
          d.setDate(i + 1);
          return d;
        });
        const rangeStartIso = toIsoDate(days[0]);
        const rangeEndIso = toIsoDate(days[days.length - 1]);
        const todayIdx = days.findIndex((d) => toIsoDate(d) === todayIso);
        const todayPct = todayIdx >= 0 ? ((todayIdx + 0.5) / totalDays) * 100 : -1;

        return (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-x-auto shadow-xs flex-1">
            <div className="min-w-[1100px] relative">
              {/* Top Axis */}
              <div className="flex border-b border-[var(--border)] bg-[var(--surface)]">
                <div className="w-48 shrink-0 border-r border-[var(--border)] px-4 py-2.5 flex items-center gap-2 bg-[var(--surface)] sticky left-0 z-30 shadow-[4px_0_16px_rgba(0,0,0,0.03)]">
                  <span className="text-[12.5px] font-semibold text-[var(--text)] truncate">{activeProject.name}</span>
                </div>
                <div className="flex-1 grid relative" style={{ gridTemplateColumns: `repeat(${totalDays}, minmax(0, 1fr))` }}>
                  {days.map((d, i) => {
                    const isToday = toIsoDate(d) === todayIso;
                    return (
                      <div key={i} className="py-2 text-center border-r border-[var(--border)]/35 last:border-r-0">
                        <span
                          className={`inline-flex px-1.5 py-0.5 rounded-full text-[10.5px] tabular-nums ${
                            isToday ? "bg-[var(--text)] text-[var(--surface)] font-semibold" : "text-[var(--muted)]"
                          }`}
                        >
                          {d.toLocaleDateString("en-US", { weekday: "narrow" })} {d.getDate()}
                        </span>
                      </div>
                    );
                  })}
                  {todayPct >= 0 && (
                    <div
                      className="absolute bottom-0 left-0 h-[2px] bg-indigo-500/80 pointer-events-none"
                      style={{ width: `${todayPct}%` }}
                    />
                  )}
                </div>
              </div>

              {/* Lanes */}
              <div className="relative">
                {todayPct >= 0 && (
                  <div className="absolute top-0 bottom-0 left-48 right-0 pointer-events-none z-10">
                    <div className="absolute top-0 bottom-0 w-[1.5px] bg-[var(--text)]/65" style={{ left: `${todayPct}%` }} />
                  </div>
                )}
                {activeProject.lanes.map((lane) => {
                  const laneItems = activeProject.items.filter(
                    (it) => !it.isMilestone && it.lane === lane && it.endDate >= rangeStartIso && it.startDate <= rangeEndIso,
                  );
                  const laneHeight = Math.max(84, 24 + laneItems.length * 40);
                  return (
                    <div key={lane} className="flex relative">
                      <div className="w-48 shrink-0 border-r border-[var(--border)] px-4 py-4 bg-[var(--surface)] sticky left-0 z-30 shadow-[4px_0_16px_rgba(0,0,0,0.03)]">
                        <div className="text-[13px] font-medium text-[var(--text)]">{lane}</div>
                        <div className="text-[11px] text-[var(--muted)] mt-0.5 flex items-center gap-1 tabular-nums">
                          <Layers size={10.5} />
                          <span>{laneItems.length} {laneItems.length === 1 ? "item" : "items"}</span>
                        </div>
                      </div>

                      <div className="flex-1 relative" style={{ minHeight: `${laneHeight}px` }}>
                        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${totalDays}, minmax(0, 1fr))` }}>
                          {days.map((d, idx) => (
                            <div
                              key={idx}
                              onClick={() => openNewItemModal(toIsoDate(d), lane)}
                              className="border-r border-[var(--border)]/30 last:border-r-0 h-full hover:bg-[var(--hover)]/30 cursor-crosshair"
                            />
                          ))}
                        </div>

                        {laneItems.map((item, idx) => {
                          const sDate = parseIsoDate(item.startDate < rangeStartIso ? rangeStartIso : item.startDate);
                          const eDate = parseIsoDate(item.endDate > rangeEndIso ? rangeEndIso : item.endDate);
                          const startIdx = Math.max(0, sDate.getDate() - 1);
                          const endIdx = Math.max(startIdx, eDate.getDate() - 1);
                          const leftPct = (startIdx / totalDays) * 100;
                          const widthPct = Math.max(6, ((endIdx - startIdx + 1) / totalDays) * 100);

                          return (
                            <div
                              key={item.id}
                              onClick={() => openEditItemModal(item)}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%`, top: `${14 + idx * 40}px` }}
                              className="absolute z-20 h-8 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text)]/45 px-2.5 flex items-center justify-between gap-2 shadow-[0_1px_3px_rgba(0,0,0,0.04)] cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <button type="button" onClick={(e) => handleCycleStatus(item, e)} className="shrink-0 cursor-pointer">
                                  {renderStatusRing(item)}
                                </button>
                                <span className="text-[12px] font-medium text-[var(--text)] truncate">{item.title}</span>
                              </div>
                              {item.assignees.length > 0 && (
                                <div className="flex -space-x-1.5 shrink-0">
                                  {item.assignees.slice(0, 3).map((person, aIdx) => (
                                    <span
                                      key={aIdx}
                                      className="size-5 rounded-full bg-[var(--panel)] border border-[var(--surface)] ring-1 ring-[var(--border)] text-[9.5px] font-medium flex items-center justify-center"
                                    >
                                      {person.slice(0, 1).toUpperCase()}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MODAL: NEW PROJECT ── */}
      {showNewProject && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={() => setShowNewProject(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleCreateProject} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">Create Timeline Project</h3>
              <button type="button" onClick={() => setShowNewProject(false)} className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"><X size={14} /></button>
            </div>
            <input
              type="text"
              required
              autoFocus
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="Project name (e.g. Q1 Product Launch)"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            />
            <select
              value={newProjKind}
              onChange={(e) => setNewProjKind(e.target.value as TimelineProject["kind"])}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            >
              <option value="Product">Product</option>
              <option value="Work">Work</option>
              <option value="Marketing">Marketing</option>
              <option value="Engineering">Engineering</option>
              <option value="Personal">Personal</option>
            </select>
            <input
              type="text"
              value={newProjLanes}
              onChange={(e) => setNewProjLanes(e.target.value)}
              placeholder="Lanes (comma-separated)"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowNewProject(false)} className="px-3 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--text)] text-[var(--surface)] text-xs font-medium cursor-pointer">Create</button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: ADD / EDIT WORK ITEM ── */}
      {showItemModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={() => setShowItemModal(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleSaveItem} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">{editingItem ? "Edit Timeline Item" : "Add Timeline Work"}</h3>
              <button type="button" onClick={() => setShowItemModal(false)} className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"><X size={14} /></button>
            </div>
            <input
              type="text"
              required
              autoFocus
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="Work title (e.g. Design Sprint, Shoot Prep)..."
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs text-[var(--text)] outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10.5px] text-[var(--muted)] mb-1">Start date</label>
                <input type="date" value={itemStart} onChange={(e) => setItemStart(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none" />
              </div>
              <div>
                <label className="block text-[10.5px] text-[var(--muted)] mb-1">End date</label>
                <input type="date" value={itemEnd} onChange={(e) => setItemEnd(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={itemLane} onChange={(e) => setItemLane(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none">
                {activeProject.lanes.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
              <select value={itemStatus} onChange={(e) => setItemStatus(e.target.value as TimelineItemStatus)} className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none">
                <option value="todo">Todo</option>
                <option value="in-progress">In Progress</option>
                <option value="done">Done</option>
              </select>
            </div>
            {itemStatus === "in-progress" && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[11px] text-[var(--muted)]">Progress</span>
                <input type="range" min={10} max={95} value={itemProgress} onChange={(e) => setItemProgress(Number(e.target.value))} className="flex-1" />
                <span className="tabular-nums text-[11px]">{itemProgress}%</span>
              </div>
            )}
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input type="checkbox" checked={itemIsMilestone} onChange={(e) => setItemIsMilestone(e.target.checked)} />
              <span>Mark as milestone badge (e.g. V1 Due)</span>
            </label>
            <div className="space-y-1.5">
              <label className="block text-[11px] text-[var(--muted)]">Assign people</label>
              {activeProject.members.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {activeProject.members.map((m) => {
                    const active = itemAssignees.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setItemAssignees((prev) => active ? prev.filter((x) => x !== m) : [...prev, m])}
                        className={`px-2 py-0.5 rounded-md text-[11px] border cursor-pointer ${
                          active ? "bg-[var(--text)] text-[var(--surface)] border-transparent" : "bg-[var(--panel)] border-[var(--border)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              )}
              <input
                type="text"
                value={itemAssigneeDraft}
                onChange={(e) => setItemAssigneeDraft(e.target.value)}
                placeholder="Or type name/email to assign..."
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
              />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
              {editingItem ? (
                <button
                  type="button"
                  onClick={() => {
                    patchActiveProject({ items: activeProject.items.filter((i) => i.id !== editingItem.id) });
                    setShowItemModal(false);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-rose-600 cursor-pointer"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowItemModal(false)} className="px-3 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--text)] text-[var(--surface)] text-xs font-medium cursor-pointer">Save</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: INVITE PEOPLE ── */}
      {showInviteModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={() => setShowInviteModal(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleInviteMember} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">Invite People to {activeProject.name}</h3>
              <button type="button" onClick={() => setShowInviteModal(false)} className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"><X size={14} /></button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                autoFocus
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Emails or names (comma-separated)..."
                className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs text-[var(--text)] outline-none"
              />
              <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-[var(--text)] text-[var(--surface)] text-xs font-medium cursor-pointer">Invite</button>
            </div>
            {activeProject.members.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeProject.members.map((m) => (
                  <span key={m} className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--panel)] px-2 py-0.5 text-[11px] text-[var(--text)]">
                    <span>{m}</span>
                    <button
                      type="button"
                      onClick={() => patchActiveProject({ members: activeProject.members.filter((x) => x !== m) })}
                      className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* ── MODAL: IMPORT JSON ── */}
      {showImportModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={() => setShowImportModal(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={handleImportJson} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">Import Timeline Project</h3>
              <button type="button" onClick={() => setShowImportModal(false)} className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"><X size={14} /></button>
            </div>
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void file.text().then((txt) => setImportText(txt));
              }}
              className="text-xs text-[var(--text-secondary)]"
            />
            <textarea
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste exported timeline JSON..."
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] p-2.5 text-xs text-[var(--text)] outline-none font-mono"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowImportModal(false)} className="px-3 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--text)] text-[var(--surface)] text-xs font-medium cursor-pointer">Import</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
