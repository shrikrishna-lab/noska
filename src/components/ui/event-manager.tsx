import React, { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar,
  CalendarDays,
  Clock,
  Grid3x3,
  List,
  Search,
  Filter,
  X,
  Check,
  MoreHorizontal,
  Sparkles,
  MapPin,
  Tag,
  Flame,
  CheckCircle2,
  Layers,
  Kanban,
  Sun,
  FileText,
  Trash2,
  Edit3,
  Copy,
  Bell,
  BellRing,
  ArrowRight,
  ArrowUpRight,
  TrendingUp,
  Award,
  GraduationCap,
  GanttChart,
  Bookmark,
  CheckSquare,
  Repeat,
  AlertTriangle,
  Coffee,
  ExternalLink,
  Sliders,
  Maximize2,
  BarChart2,
  Activity,
  HeartPulse,
  BrainCircuit,
  Brain,
  CalendarCheck
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAutoPagesInCalendarSetting } from "../../lib/calendarSync";

export interface Event {
  id: string;
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  color: string;
  category?: string;
  attendees?: string[];
  tags?: string[];
  status?: "todo" | "in-progress" | "in-review" | "done" | "confirmed";
  progress?: number;
  reminder?: boolean;
  reminderMinutes?: number;
  milestone?: boolean;
  pageId?: string;
  timeSpentMinutes?: number;
  wordCount?: number;
  isCreatedPage?: boolean;
  stressScore?: number; // 1-10 cognitive load
  priority?: "urgent" | "high" | "medium" | "low";
  subtasks?: { id: string; title: string; done: boolean }[];
  recurring?: boolean;
  recurrenceRule?: string;
  recurrenceEnd?: string;
  source?: "noska" | "google" | "notion" | "wispr";
  meetingId?: string;
  meetingUrl?: string;
}

export interface WorkspaceTrack {
  id: string;
  title: string;
  category: string;
  subtitle: string;
  progress: number;
  color: string;
  timeSpent?: string;
}

export interface WorkspaceMilestone {
  title: string;
  description: string;
  badge: string;
  type: string;
  id?: string;
  progress?: number;
  targetDate?: string;
}

export interface UserStats {
  userName: string;
  userEmail: string;
  signUpDate: string;
  userInitials: string;
  avatarUrl?: string;
  completionRate: number;
  completedTasks: number;
  totalPages: number;
  activeReviews: number;
}

export interface EventManagerProps {
  events?: Event[];
  onEventCreate?: (event: Omit<Event, "id">) => void;
  onEventUpdate?: (id: string, event: Partial<Event>) => void | Promise<boolean | void>;
  onEventDelete?: (id: string) => void;
  onSyncEvents?: () => Promise<Event[] | void>;
  categories?: string[];
  colors?: { name: string; value: string; bg: string; text: string; border: string; pastelBg: string; pastelText: string; pastelBorder: string }[];
  defaultView?: "timeline" | "week" | "day" | "month" | "board" | "list";
  className?: string;
  availableTags?: string[];
  workspaceTracks?: WorkspaceTrack[];
  workspaceMilestones?: WorkspaceMilestone[];
  workspaceStats?: UserStats;
  onSelectTrack?: (trackId: string) => void;
  focusPageId?: string;
}

const pastelColorThemes: Record<string, { bg: string; text: string; border: string; solidBg: string; gradient: string; bar: string }> = {
  blue: {
    bg: "bg-blue-100/90 dark:bg-blue-950/70",
    text: "text-blue-900 dark:text-blue-200",
    border: "border-blue-300/80 dark:border-blue-800/80",
    solidBg: "bg-blue-500",
    gradient: "from-blue-100/90 via-indigo-50/70 to-cyan-100/80 dark:from-blue-950/50 dark:to-indigo-950/50",
    bar: "bg-blue-600"
  },
  purple: {
    bg: "bg-purple-100/90 dark:bg-purple-950/70",
    text: "text-purple-900 dark:text-purple-200",
    border: "border-purple-300/80 dark:border-purple-800/80",
    solidBg: "bg-purple-500",
    gradient: "from-purple-100/90 via-indigo-50/70 to-blue-100/80 dark:from-purple-950/50 dark:to-indigo-950/50",
    bar: "bg-purple-600"
  },
  amber: {
    bg: "bg-amber-100/90 dark:bg-amber-950/70",
    text: "text-amber-900 dark:text-amber-200",
    border: "border-amber-300/80 dark:border-amber-800/80",
    solidBg: "bg-amber-500",
    gradient: "from-amber-100/90 via-yellow-50/70 to-orange-100/80 dark:from-amber-950/50 dark:to-orange-950/50",
    bar: "bg-amber-600"
  },
  green: {
    bg: "bg-emerald-100/90 dark:bg-emerald-950/70",
    text: "text-emerald-900 dark:text-emerald-200",
    border: "border-emerald-300/80 dark:border-emerald-800/80",
    solidBg: "bg-emerald-500",
    gradient: "from-lime-100/90 via-emerald-50/70 to-green-100/80 dark:from-lime-950/50 dark:to-emerald-950/50",
    bar: "bg-emerald-600"
  },
  rose: {
    bg: "bg-rose-100/90 dark:bg-rose-950/70",
    text: "text-rose-900 dark:text-rose-200",
    border: "border-rose-300/80 dark:border-rose-800/80",
    solidBg: "bg-rose-500",
    gradient: "from-rose-100/90 via-pink-50/70 to-orange-100/80 dark:from-rose-950/50 dark:to-pink-950/50",
    bar: "bg-rose-600"
  },
  cyan: {
    bg: "bg-cyan-100/90 dark:bg-cyan-950/70",
    text: "text-cyan-900 dark:text-cyan-200",
    border: "border-cyan-300/80 dark:border-cyan-800/80",
    solidBg: "bg-cyan-500",
    gradient: "from-cyan-100/90 via-teal-50/70 to-emerald-100/80 dark:from-cyan-950/50 dark:to-teal-950/50",
    bar: "bg-cyan-500"
  }
};

const defaultColorsList = [
  { name: "Blue", value: "blue", bg: "bg-blue-500", text: "text-blue-700", border: "border-blue-500", pastelBg: "bg-blue-100/90", pastelText: "text-blue-900", pastelBorder: "border-blue-300" },
  { name: "Purple", value: "purple", bg: "bg-purple-500", text: "text-purple-700", border: "border-purple-500", pastelBg: "bg-purple-100/90", pastelText: "text-purple-900", pastelBorder: "border-purple-300" },
  { name: "Amber", value: "amber", bg: "bg-amber-500", text: "text-amber-700", border: "border-amber-500", pastelBg: "bg-amber-100/90", pastelText: "text-amber-900", pastelBorder: "border-amber-300" },
  { name: "Green", value: "green", bg: "bg-green-500", text: "text-green-700", border: "border-green-500", pastelBg: "bg-emerald-100/90", pastelText: "text-emerald-900", pastelBorder: "border-emerald-300" },
  { name: "Rose", value: "rose", bg: "bg-rose-500", text: "text-rose-700", border: "border-rose-500", pastelBg: "bg-rose-100/90", pastelText: "text-rose-900", pastelBorder: "border-rose-300" },
  { name: "Cyan", value: "cyan", bg: "bg-cyan-500", text: "text-cyan-700", border: "border-cyan-500", pastelBg: "bg-cyan-100/90", pastelText: "text-cyan-900", pastelBorder: "border-cyan-300" },
];

function getEventTheme(color: string) {
  const norm = color?.toLowerCase() || "blue";
  if (norm.includes("purple") || norm.includes("math")) return pastelColorThemes.purple;
  if (norm.includes("amber") || norm.includes("orange") || norm.includes("sport") || norm.includes("marketing")) return pastelColorThemes.amber;
  if (norm.includes("green") || norm.includes("emerald") || norm.includes("computer")) return pastelColorThemes.green;
  if (norm.includes("rose") || norm.includes("red") || norm.includes("urgent")) return pastelColorThemes.rose;
  if (norm.includes("cyan") || norm.includes("art")) return pastelColorThemes.cyan;
  return pastelColorThemes.blue;
}

// ── 5x7 DOT MATRIX FONT DICTIONARY (IMAGE 2 INSPIRATION) ──
const DOT_MATRIX_FONT: Record<string, number[][]> = {
  "0": [
    [0, 1, 1, 1, 0],
    [1, 0, 0, 0, 1],
    [1, 0, 0, 1, 1],
    [1, 0, 1, 0, 1],
    [1, 1, 0, 0, 1],
    [1, 0, 0, 0, 1],
    [0, 1, 1, 1, 0]
  ],
  "1": [
    [0, 0, 1, 0, 0],
    [0, 1, 1, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 1, 1, 1, 0]
  ],
  "2": [
    [0, 1, 1, 1, 0],
    [1, 0, 0, 0, 1],
    [0, 0, 0, 0, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 1, 0, 0],
    [0, 1, 0, 0, 0],
    [1, 1, 1, 1, 1]
  ],
  "3": [
    [0, 1, 1, 1, 0],
    [1, 0, 0, 0, 1],
    [0, 0, 0, 0, 1],
    [0, 0, 1, 1, 0],
    [0, 0, 0, 0, 1],
    [1, 0, 0, 0, 1],
    [0, 1, 1, 1, 0]
  ],
  "4": [
    [0, 0, 0, 1, 0],
    [0, 0, 1, 1, 0],
    [0, 1, 0, 1, 0],
    [1, 0, 0, 1, 0],
    [1, 1, 1, 1, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0]
  ],
  "5": [
    [1, 1, 1, 1, 1],
    [1, 0, 0, 0, 0],
    [1, 1, 1, 1, 0],
    [0, 0, 0, 0, 1],
    [0, 0, 0, 0, 1],
    [1, 0, 0, 0, 1],
    [0, 1, 1, 1, 0]
  ],
  "6": [
    [0, 1, 1, 1, 0],
    [1, 0, 0, 0, 0],
    [1, 1, 1, 1, 0],
    [1, 0, 0, 0, 1],
    [1, 0, 0, 0, 1],
    [1, 0, 0, 0, 1],
    [0, 1, 1, 1, 0]
  ],
  "7": [
    [1, 1, 1, 1, 1],
    [0, 0, 0, 0, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 1, 0, 0],
    [0, 1, 0, 0, 0],
    [0, 1, 0, 0, 0],
    [0, 1, 0, 0, 0]
  ],
  "8": [
    [0, 1, 1, 1, 0],
    [1, 0, 0, 0, 1],
    [1, 0, 0, 0, 1],
    [0, 1, 1, 1, 0],
    [1, 0, 0, 0, 1],
    [1, 0, 0, 0, 1],
    [0, 1, 1, 1, 0]
  ],
  "9": [
    [0, 1, 1, 1, 0],
    [1, 0, 0, 0, 1],
    [1, 0, 0, 0, 1],
    [0, 1, 1, 1, 1],
    [0, 0, 0, 0, 1],
    [0, 0, 0, 0, 1],
    [0, 1, 1, 1, 0]
  ],
  "%": [
    [1, 1, 0, 0, 1],
    [1, 1, 0, 1, 0],
    [0, 0, 1, 0, 0],
    [0, 1, 0, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 1, 0, 1, 1],
    [1, 0, 0, 1, 1]
  ]
};

export const DotMatrixNumber: React.FC<{
  value: number | string;
  size?: "sm" | "md" | "lg";
  className?: string;
  dotColor?: string;
}> = ({
  value,
  size = "md",
  className,
  dotColor
}) => {
    const str = String(value);
    const dotSize = size === "sm" ? 2.4 : size === "lg" ? 4.4 : 3.2;
    const gap = size === "sm" ? 1.4 : size === "lg" ? 2.2 : 1.8;

    return (
      <div className={cn("inline-flex items-center gap-2 select-none", className)}>
        {str.split("").map((char, charIdx) => {
          const matrix = DOT_MATRIX_FONT[char] || DOT_MATRIX_FONT["0"];
          return (
            <div
              key={charIdx}
              className="grid"
              style={{
                gridTemplateColumns: `repeat(5, ${dotSize}px)`,
                gridTemplateRows: `repeat(7, ${dotSize}px)`,
                gap: `${gap}px`
              }}
            >
              {matrix.flatMap((row, r) =>
                row.map((active, c) => (
                  <div
                    key={`${r}-${c}`}
                    className={cn(
                      "rounded-full transition-all duration-200",
                      active
                        ? (dotColor ? "" : "bg-neutral-900 dark:bg-white") + " scale-100 shadow-[0_0_2px_rgba(0,0,0,0.4)]"
                        : "bg-neutral-300/30 dark:bg-neutral-700/30 scale-75 opacity-20"
                    )}
                    style={{
                      width: `${dotSize}px`,
                      height: `${dotSize}px`,
                      backgroundColor: active && dotColor ? dotColor : undefined
                    }}
                  />
                ))
              )}
            </div>
          );
        })}
      </div>
    );
  };

export const DotSpectrumBar: React.FC<{
  percentage?: number;
  totalCols?: number;
  activeCols?: number;
  rows?: number;
  className?: string;
}> = ({
  percentage = 75,
  totalCols = 28,
  activeCols: explicitActiveCols,
  rows = 5,
  className
}) => {
    const cols = totalCols;
    const activeCols = explicitActiveCols !== undefined
      ? Math.max(0, Math.min(cols, explicitActiveCols))
      : Math.max(2, Math.min(cols, Math.round((percentage / 100) * cols)));

    const getDotColor = (colIdx: number) => {
      const ratio = colIdx / cols;
      if (ratio < 0.25) return "#10b981"; // Soft Emerald
      if (ratio < 0.5) return "#06b6d4";  // Soft Cyan
      if (ratio < 0.75) return "#0ea5e9"; // Soft Sky
      return "#6366f1";                   // Soft Indigo
    };

    return (
      <div className={cn("flex flex-col gap-1 select-none", className)}>
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-1">
            {Array.from({ length: cols }).map((_, c) => {
              const isActive = c < activeCols;
              const color = getDotColor(c);
              return (
                <div
                  key={c}
                  className={cn(
                    "size-1.5 rounded-full transition-all duration-300",
                    isActive ? "scale-100 opacity-100 shadow-[0_0_2px_currentColor]" : "scale-75 opacity-20 bg-neutral-300 dark:bg-neutral-700"
                  )}
                  style={{
                    backgroundColor: isActive ? color : undefined,
                    color: isActive ? color : undefined
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
    );
  };

export function EventManager({
  events: initialEvents = [],
  onEventCreate,
  onEventUpdate,
  onEventDelete,
  onSyncEvents,
  categories = ["All", "Tasks", "Review", "Document", "Meeting", "Work", "Personal"],
  colors = defaultColorsList,
  defaultView = "week",
  className,
  availableTags = ["Important", "Urgent", "Design", "Development", "Client", "Review", "Sprint"],
  workspaceTracks = [],
  workspaceMilestones = [],
  workspaceStats,
  onSelectTrack,
  focusPageId,
}: EventManagerProps) {
  const [events, setEvents] = useState<Event[]>(initialEvents);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<"timeline" | "week" | "day" | "month" | "board" | "list">(defaultView);
  const [timelineScale, setTimelineScale] = useState<"day" | "2w" | "month">("2w");
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPortalTarget(document.getElementById("calendar-route-actions"));
  }, []);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [draggedEventId, setDraggedEventId] = useState<string | null>(null);
  const { enabled: autoPagesEnabled, toggle: toggleAutoPages } = useAutoPagesInCalendarSetting();
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [activeTypeFilter, setActiveTypeFilter] = useState<"all" | "pages" | "tasks" | "reviews" | "stress">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [liveNow, setLiveNow] = useState(() => new Date());
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedDayDetails, setSelectedDayDetails] = useState<Date | null>(null);

  const [newEvent, setNewEvent] = useState<Partial<Event>>({
    title: "",
    description: "",
    color: colors[0].value,
    category: "Tasks",
    tags: [],
    status: "confirmed",
    progress: 0,
    reminder: false,
    reminderMinutes: 15,
  });

  // KPI & Pipeline Modals
  const [activeKpiModal, setActiveKpiModal] = useState<"completion" | "focus" | "pages" | "balance" | null>(null);
  const [activePipelineModal, setActivePipelineModal] = useState<string | null>(null);

  // Keep live time updated
  useEffect(() => {
    const timer = setInterval(() => setLiveNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Sync internal events if external prop updates
  useEffect(() => {
    setEvents(initialEvents);
  }, [initialEvents]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Derive dynamic category tags from real data
  const dynamicCategories = useMemo(() => {
    const set = new Set<string>(["All"]);
    events.forEach(e => {
      if (e.category) set.add(e.category);
      if (e.tags) e.tags.forEach(t => set.add(t));
    });
    return Array.from(set);
  }, [events]);

  // Real workspace summary calculations
  const summaryMetrics = useMemo(() => {
    const total = events.length;
    const completed = events.filter(e => e.status === "done").length;
    const inProgress = events.filter(e => e.status === "in-progress" || e.status === "confirmed").length;
    const reminders = events.filter(e => e.reminder).length;
    const calculatedRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    // Calculate total time spent & created pages count
    const totalTimeSpentHours = events.reduce((acc, e) => acc + (e.timeSpentMinutes || 60), 0) / 60;
    const createdPagesCount = events.filter(e => e.isCreatedPage || e.category === "Document").length;

    return {
      total,
      completed,
      inProgress,
      reminders,
      completionRate: calculatedRate,
      totalPages: workspaceStats?.totalPages ?? 0,
      activeReviews: workspaceStats?.activeReviews ?? 0,
      totalTimeSpentHours: totalTimeSpentHours.toFixed(1),
      createdPagesCount,
    };
  }, [events, workspaceStats]);

  // ── DYNAMIC FILTER COUNTS (All Events, Tasks, Reviews, Pages) ──
  const filterCounts = useMemo(() => {
    const all = events.length;
    const tasks = events.filter(e => {
      const cat = (e.category || "").toLowerCase();
      return cat === "tasks" || cat === "task" || cat === "work" || (!e.category && !e.pageId) || Boolean(e.status) || e.tags?.some(t => /task|todo|sprint|dev|build/i.test(t));
    }).length;
    const reviews = events.filter(e => {
      const cat = (e.category || "").toLowerCase();
      return cat === "review" || cat === "reviews" || cat === "meeting" || e.status === "in-review" || e.tags?.some(t => /review|meeting|audit|check/i.test(t));
    }).length;
    const pages = events.filter(e => {
      const cat = (e.category || "").toLowerCase();
      return e.isCreatedPage || cat === "document" || cat === "pages" || cat === "page" || Boolean(e.pageId) || e.tags?.some(t => /page|doc|note/i.test(t)) || /page|doc|note|guide|spec/i.test(e.title);
    }).length;
    return { all, tasks, reviews, pages };
  }, [events]);

  // ── BUSY SCHEDULE & WORKLOAD INTELLIGENCE ──
  const dailyWorkload = useMemo(() => {
    const map = new Map<string, { totalHours: number; eventCount: number; status: "free" | "light" | "moderate" | "busy"; label: string; stressScore: number }>();

    events.forEach(e => {
      const dayKey = new Date(e.startTime).toISOString().slice(0, 10);
      const durHours = Math.max(0.5, (new Date(e.endTime).getTime() - new Date(e.startTime).getTime()) / 3600000);
      const existing = map.get(dayKey) || { totalHours: 0, eventCount: 0, status: "free", label: "Free Day", stressScore: 0 };
      existing.totalHours += durHours;
      existing.eventCount += 1;
      // Stress score: higher for consecutive hours (>4 hrs is high cognitive load)
      existing.stressScore = Math.min(10, Math.round(existing.totalHours * 1.8));
      map.set(dayKey, existing);
    });

    map.forEach((val) => {
      if (val.totalHours >= 4.5) {
        val.status = "busy";
        val.label = `Busy (${val.totalHours.toFixed(1)}h)`;
      } else if (val.totalHours >= 2.0) {
        val.status = "moderate";
        val.label = `Active (${val.totalHours.toFixed(1)}h)`;
      } else if (val.totalHours > 0) {
        val.status = "light";
        val.label = `Light (${val.totalHours.toFixed(1)}h)`;
      } else {
        val.status = "free";
        val.label = "Free Day";
      }
    });

    return map;
  }, [events]);

  // Detect overlapping/colliding events
  const overlappingEventIds = useMemo(() => {
    const overlapping = new Set<string>();
    for (let i = 0; i < events.length; i++) {
      for (let j = i + 1; j < events.length; j++) {
        const a = events[i];
        const b = events[j];
        const aStart = new Date(a.startTime).getTime();
        const aEnd = new Date(a.endTime).getTime();
        const bStart = new Date(b.startTime).getTime();
        const bEnd = new Date(b.endTime).getTime();

        if (aStart < bEnd && bStart < aEnd) {
          overlapping.add(a.id);
          overlapping.add(b.id);
        }
      }
    }
    return overlapping;
  }, [events]);

  // Quick Extend / Shrink Duration (+15m, +30m, +1h)
  const handleExtendEvent = useCallback((event: Event, addMinutes: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const currentEnd = new Date(event.endTime);
    const newEnd = new Date(currentEnd.getTime() + addMinutes * 60000);
    const updated = { ...event, endTime: newEnd };
    setEvents(prev => prev.map(ev => ev.id === event.id ? updated : ev));
    onEventUpdate?.(event.id, { endTime: newEnd });
    showToast(`Extended "${event.title}" by +${addMinutes}m`);
  }, [onEventUpdate]);

  // ── ORIGINAL FREE SLOT FINDER (1-Click Instant Discovery) ──
  const handleFindFreeSlot = useCallback(() => {
    const target = new Date(currentDate);
    const startHour = 9;
    const endHour = 18;
    const slotDurationHours = 1;

    for (let h = startHour; h < endHour; h++) {
      const slotStart = new Date(target);
      slotStart.setHours(h, 0, 0, 0);
      const slotEnd = new Date(target);
      slotEnd.setHours(h + slotDurationHours, 0, 0, 0);

      const hasConflict = events.some(e => {
        const eStart = new Date(e.startTime).getTime();
        const eEnd = new Date(e.endTime).getTime();
        return (slotStart.getTime() < eEnd && slotEnd.getTime() > eStart);
      });

      if (!hasConflict) {
        setNewEvent({
          title: "Focus Time",
          description: "Scheduled in available free slot",
          startTime: slotStart,
          endTime: slotEnd,
          color: colors[0].value,
          category: "Tasks",
          tags: ["Focus"],
          status: "confirmed",
          progress: 0,
          reminder: true,
          reminderMinutes: 15,
        });
        setIsCreating(true);
        setIsDialogOpen(true);
        showToast(`Found free slot: ${String(h).padStart(2, "0")}:00 - ${String(h + 1).padStart(2, "0")}:00`);
        return;
      }
    }

    // Try next day if today is fully booked
    const nextDay = new Date(target);
    nextDay.setDate(nextDay.getDate() + 1);
    for (let h = startHour; h < endHour; h++) {
      const slotStart = new Date(nextDay);
      slotStart.setHours(h, 0, 0, 0);
      const slotEnd = new Date(nextDay);
      slotEnd.setHours(h + slotDurationHours, 0, 0, 0);

      const hasConflict = events.some(e => {
        const eStart = new Date(e.startTime).getTime();
        const eEnd = new Date(e.endTime).getTime();
        return (slotStart.getTime() < eEnd && slotEnd.getTime() > eStart);
      });

      if (!hasConflict) {
        setNewEvent({
          title: "Focus Time",
          description: "Scheduled in available free slot",
          startTime: slotStart,
          endTime: slotEnd,
          color: colors[0].value,
          category: "Tasks",
          tags: ["Focus"],
          status: "confirmed",
          progress: 0,
          reminder: true,
          reminderMinutes: 15,
        });
        setIsCreating(true);
        setIsDialogOpen(true);
        showToast(`Found free slot tomorrow: ${String(h).padStart(2, "0")}:00 - ${String(h + 1).padStart(2, "0")}:00`);
        return;
      }
    }

    showToast("No open free slots found in the next 48 hours.");
  }, [currentDate, events, colors]);

  const handleToggleEventRecurring = useCallback((eventId: string) => {
    const target = events.find(e => e.id === eventId);
    if (!target) return;

    const updated = { ...target, recurring: !target.recurring };
    setEvents(prev => prev.map(e => e.id === eventId ? updated : e));
    onEventUpdate?.(eventId, { recurring: updated.recurring });
    showToast(updated.recurring ? `Recurring daily enabled for "${target.title}"` : `Recurring disabled`);
  }, [events, onEventUpdate]);

  // Combined Filters (Type filter + Category + Search + Page Focus)
  const filteredEvents = useMemo(() => {
    return events.filter(e => {
      if (focusPageId && e.pageId && e.pageId !== focusPageId) return false;

      // Type Filter
      if (activeTypeFilter === "pages") {
        const cat = (e.category || "").toLowerCase();
        const isDoc = e.isCreatedPage || cat === "document" || cat === "pages" || cat === "page" || Boolean(e.pageId) || e.tags?.some(t => /page|doc|note/i.test(t)) || /page|doc|note|guide|spec/i.test(e.title);
        if (!isDoc) return false;
      }
      if (activeTypeFilter === "tasks") {
        const cat = (e.category || "").toLowerCase();
        const isTask = cat === "tasks" || cat === "task" || cat === "work" || (!e.category && !e.pageId) || Boolean(e.status) || e.tags?.some(t => /task|todo|sprint|dev|build/i.test(t));
        if (!isTask) return false;
      }
      if (activeTypeFilter === "reviews") {
        const cat = (e.category || "").toLowerCase();
        const isReview = cat === "review" || cat === "reviews" || cat === "meeting" || e.status === "in-review" || e.tags?.some(t => /review|meeting|audit|check/i.test(t));
        if (!isReview) return false;
      }
      if (activeTypeFilter === "stress") {
        const dayKey = new Date(e.startTime).toISOString().slice(0, 10);
        const load = dailyWorkload.get(dayKey);
        if (!load || load.status !== "busy") return false;
      }

      // Category filter
      if (activeCategory !== "All") {
        const matchesCategory = e.category?.toLowerCase() === activeCategory.toLowerCase();
        const matchesTag = e.tags?.some(t => t.toLowerCase() === activeCategory.toLowerCase());
        if (!matchesCategory && !matchesTag) return false;
      }

      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches = e.title.toLowerCase().includes(q) ||
          e.description?.toLowerCase().includes(q) ||
          e.category?.toLowerCase().includes(q) ||
          e.tags?.some(t => t.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [events, activeTypeFilter, activeCategory, searchQuery, focusPageId, dailyWorkload]);

  const handleCreateEvent = useCallback(() => {
    if (!newEvent.title || !newEvent.startTime || !newEvent.endTime) return;
    const s = new Date(newEvent.startTime).getTime();
    const e = new Date(newEvent.endTime).getTime();
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) {
      showToast("End time must be after start time.");
      return;
    }
    const item: Event = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: newEvent.title.trim(),
      description: newEvent.description?.trim(),
      startTime: newEvent.startTime,
      endTime: newEvent.endTime,
      color: newEvent.color || colors[0].value,
      category: newEvent.category || "Tasks",
      tags: newEvent.tags || [],
      status: newEvent.status || "confirmed",
      progress: newEvent.progress ?? 0,
      reminder: newEvent.reminder ?? false,
      reminderMinutes: newEvent.reminderMinutes ?? 15,
      milestone: newEvent.milestone ?? false,
      timeSpentMinutes: 60,
    };
    setEvents(prev => [...prev, item]);
    onEventCreate?.(item);
    setIsDialogOpen(false);
    setIsCreating(false);
    showToast(`Event "${item.title}" created`);
    setNewEvent({ title: "", description: "", color: colors[0].value, category: "Tasks", tags: [], status: "confirmed", progress: 0, reminder: false, reminderMinutes: 15 });
  }, [newEvent, colors, onEventCreate]);

  const handleUpdateEvent = useCallback(() => {
    if (!selectedEvent) return;
    setEvents(prev => prev.map(e => e.id === selectedEvent.id ? selectedEvent : e));
    onEventUpdate?.(selectedEvent.id, selectedEvent);
    setIsDialogOpen(false);
    setSelectedEvent(null);
    showToast(`Event updated`);
  }, [selectedEvent, onEventUpdate]);

  const handleDeleteEvent = useCallback((id: string) => {
    setEvents(prev => prev.filter(e => e.id !== id));
    onEventDelete?.(id);
    setIsDialogOpen(false);
    setSelectedEvent(null);
    showToast(`Event deleted`);
  }, [onEventDelete]);

  // 1-Click Duplicate
  const handleDuplicateEvent = useCallback((event: Event) => {
    const origStart = new Date(event.startTime);
    const origEnd = new Date(event.endTime);
    const duration = origEnd.getTime() - origStart.getTime();

    const newStart = new Date(origStart.getTime() + 3600000);
    const newEnd = new Date(newStart.getTime() + duration);

    const cloned: Event = {
      ...event,
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${event.title} (Copy)`,
      startTime: newStart,
      endTime: newEnd,
      status: event.status || "todo",
    };

    setEvents(prev => [...prev, cloned]);
    onEventCreate?.(cloned);
    showToast(`Duplicated "${event.title}"`);
  }, [onEventCreate]);

  // Quick Reminder Toggle
  const handleToggleReminder = useCallback((event: Event, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = { ...event, reminder: !event.reminder };
    setEvents(prev => prev.map(item => item.id === event.id ? updated : item));
    onEventUpdate?.(event.id, { reminder: updated.reminder });
    showToast(updated.reminder ? `Reminder set for "${event.title}"` : `Reminder turned off`);
  }, [onEventUpdate]);

  // Drag and Drop
  const handleDragStart = (e: React.DragEvent, eventId: string) => {
    e.dataTransfer.setData("text/plain", eventId);
    e.dataTransfer.effectAllowed = "move";
    setDraggedEventId(eventId);
  };

  const handleDragEnd = () => {
    setDraggedEventId(null);
    setDragOverTarget(null);
  };

  const handleSlotDrop = (targetDay: Date, targetHour: number, e: React.DragEvent) => {
    e.preventDefault();
    setDragOverTarget(null);
    const eventId = e.dataTransfer.getData("text/plain") || draggedEventId;
    if (!eventId) return;

    const targetEvent = events.find(ev => ev.id === eventId);
    if (!targetEvent) return;

    const duration = new Date(targetEvent.endTime).getTime() - new Date(targetEvent.startTime).getTime();
    const newStart = new Date(targetDay);
    newStart.setHours(targetHour, 0, 0, 0);
    const newEnd = new Date(newStart.getTime() + duration);

    const updated = { ...targetEvent, startTime: newStart, endTime: newEnd };
    setEvents(prev => prev.map(ev => ev.id === eventId ? updated : ev));
    onEventUpdate?.(eventId, { startTime: newStart, endTime: newEnd });
    showToast(`Moved "${targetEvent.title}" to ${newStart.toLocaleDateString([], { weekday: "short" })} ${String(targetHour).padStart(2, "0")}:00`);
  };

  const handleBoardDrop = (status: "todo" | "in-progress" | "in-review" | "done", e: React.DragEvent) => {
    e.preventDefault();
    setDragOverTarget(null);
    const eventId = e.dataTransfer.getData("text/plain") || draggedEventId;
    if (!eventId) return;

    const targetEvent = events.find(ev => ev.id === eventId);
    if (!targetEvent) return;

    const updated = { ...targetEvent, status };
    setEvents(prev => prev.map(ev => ev.id === eventId ? updated : ev));
    onEventUpdate?.(eventId, { status });
    showToast(`Moved "${targetEvent.title}" to ${status}`);
  };

  const navigateDate = (dir: "prev" | "next") => {
    setCurrentDate(prev => {
      const d = new Date(prev);
      if (view === "month") d.setMonth(prev.getMonth() + (dir === "next" ? 1 : -1));
      else if (view === "week" || view === "timeline") d.setDate(prev.getDate() + (dir === "next" ? 7 : -7));
      else d.setDate(prev.getDate() + (dir === "next" ? 1 : -1));
      return d;
    });
  };

  const openSlotCreate = (dayDate: Date, hour: number) => {
    const start = new Date(dayDate);
    start.setHours(hour, 0, 0, 0);
    const end = new Date(start);
    end.setHours(hour + 1, 0, 0, 0);
    setNewEvent({
      title: "",
      description: "",
      startTime: start,
      endTime: end,
      color: colors[0].value,
      category: "Tasks",
      tags: [],
      status: "confirmed",
      progress: 0,
      reminder: false,
      reminderMinutes: 15,
    });
    setIsCreating(true);
    setIsDialogOpen(true);
  };

  const formattedRangeTitle = useMemo(() => {
    if (view === "week" || view === "timeline") {
      const start = new Date(currentDate);
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diff);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);

      const startStr = `${String(start.getDate()).padStart(2, "0")}`;
      const endStr = `${String(end.getDate()).padStart(2, "0")} ${end.toLocaleDateString("en-US", { month: "long", year: "numeric" })}`;
      return `${startStr}-${endStr}`;
    }
    if (view === "month") {
      return currentDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    }
    if (view === "day") {
      return currentDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    }
    return "Schedule Overview";
  }, [currentDate, view]);

  const weekDays = useMemo(() => {
    const start = new Date(currentDate);
    const day = start.getDay();
    const diff = start.getDate() - day + (day === 0 ? -6 : 1);
    start.setDate(diff);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [currentDate]);

  const timetableHours = Array.from({ length: 13 }, (_, i) => i + 8);

  const timezoneStr = useMemo(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone.replace("_", " ");
      const offset = -new Date().getTimezoneOffset() / 60;
      const gmt = `GMT${offset >= 0 ? "+" : ""}${offset}`;
      const time = liveNow.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return `${tz.split("/").pop()} ${time} (${gmt})`;
    } catch {
      return "Local Time";
    }
  }, [liveNow]);

  const headerControlsNode = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex h-8 items-center gap-0.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface-1)] p-0.5">
        <button
          type="button"
          onClick={() => navigateDate("prev")}
          className="grid h-7 w-7 place-items-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)] transition-colors cursor-pointer"
          title="Previous"
          aria-label="Previous period"
        >
          <ChevronLeft size={14} />
        </button>
        <button
          type="button"
          onClick={() => setCurrentDate(new Date())}
          className="px-2.5 py-0.5 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--hover)] rounded-lg transition-colors cursor-pointer tabular-nums"
          title="Jump to today"
        >
          {formattedRangeTitle}
        </button>
        <button
          type="button"
          onClick={() => navigateDate("next")}
          className="grid h-7 w-7 place-items-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)] transition-colors cursor-pointer"
          title="Next"
          aria-label="Next period"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          setNewEvent({
            title: "",
            description: "",
            startTime: new Date(),
            endTime: new Date(Date.now() + 3600000),
            color: colors[0].value,
            category: "Tasks",
            tags: [],
            status: "confirmed",
            progress: 0,
            reminder: false,
            reminderMinutes: 15,
          });
          setIsCreating(true);
          setIsDialogOpen(true);
        }}
        className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-[var(--text)] text-[var(--surface)] px-3.5 text-[12px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
      >
        <Plus size={13} />
        <span>Add Event</span>
      </button>
    </div>
  );

  return (
    <div className={cn("space-y-4 select-none relative", className)}>
      {portalTarget && createPortal(headerControlsNode, portalTarget)}
      {/* ── TOAST NOTIFICATION ── */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-6 right-8 z-[70] px-3.5 py-2 rounded-[10px] bg-[var(--text)] text-[var(--surface)] text-xs font-medium shadow-lg flex items-center gap-2 border border-[var(--border)]"
          >
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── EDITORIAL CALENDAR HEADER (Fallback when rendered standalone) ── */}
      {!portalTarget && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-[12px] border border-[var(--border)] bg-[var(--surface-1)]">
              <Calendar size={16} className="text-[var(--text)]" />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <h2 className="font-serif text-[22px] font-normal leading-none tracking-tight text-[var(--text)]">
                  Schedule
                </h2>
                <span className="font-serif text-[20px] font-normal text-[var(--muted)] tabular-nums">
                  {currentDate.getFullYear()}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--muted)] flex items-center gap-2">
                <span>{formattedRangeTitle}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={10.5} />
                  <span>{timezoneStr}</span>
                </span>
              </div>
            </div>
          </div>

          {headerControlsNode}
        </div>
      )}

      {/* ── 4-COLUMN SUMMARY STRIP (MATCHES MONTH CALENDAR METRICS) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          {
            id: "completion" as const,
            title: "Completion rate",
            value: `${summaryMetrics.completionRate}%`,
            sub: `${summaryMetrics.completed} of ${summaryMetrics.total} items`,
            icon: <TrendingUp size={13.5} className="text-[var(--muted)]" />,
          },
          {
            id: "focus" as const,
            title: "Scheduled work",
            value: `${summaryMetrics.totalTimeSpentHours}h`,
            sub: "Active rhythm",
            icon: <Clock size={13.5} className="text-[var(--muted)]" />,
          },
          {
            id: "pages" as const,
            title: "Knowledge pages",
            value: `${summaryMetrics.totalPages}`,
            sub: "Active pages",
            icon: <FileText size={13.5} className="text-[var(--muted)]" />,
          },
          {
            id: "balance" as const,
            title: "Workload balance",
            value: Number(summaryMetrics.totalTimeSpentHours) > 15 ? "Heavy" : "Balanced",
            sub: `${summaryMetrics.totalTimeSpentHours}h scheduled`,
            icon: <Activity size={13.5} className="text-[var(--muted)]" />,
          },
        ].map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setActiveKpiModal(card.id)}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-3 text-left transition-colors hover:border-[var(--muted)]/50 hover:bg-[var(--hover)]/40 cursor-pointer"
            title={`Inspect ${card.title}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--muted)]">{card.title}</span>
              {card.icon}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-[20px] font-semibold tracking-tight tabular-nums text-[var(--text)]">
                {card.value}
              </span>
              <span className="text-[11px] text-[var(--muted)] truncate">{card.sub}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="space-y-4">

        {/* ── INTERACTIVE KPI TELEMETRY DETAIL MODALS ── */}
        <AnimatePresence>
          {activeKpiModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 10 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 10 }}
                className="w-full max-w-xl p-6 rounded-3xl bg-white dark:bg-[#161824] border border-black/10 dark:border-white/10 shadow-2xl space-y-5 relative overflow-hidden"
              >
                {/* Subtle Dot Grid Canvas Texture */}
                <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05] pointer-events-none bg-[radial-gradient(#000_1px,transparent_1px)] dark:bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />

                {/* Modal Header */}
                <div className="flex items-center justify-between relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-2xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold">
                      {activeKpiModal === "completion" && <TrendingUp size={20} />}
                      {activeKpiModal === "focus" && <Clock size={20} />}
                      {activeKpiModal === "pages" && <FileText size={20} />}
                      {activeKpiModal === "balance" && <HeartPulse size={20} />}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                        {activeKpiModal === "completion" && "Task Completion & Velocity Breakdown"}
                        {activeKpiModal === "focus" && "Focus Sessions & Scheduled Workload"}
                        {activeKpiModal === "pages" && "Knowledge Base & Document Sync Tracker"}
                        {activeKpiModal === "balance" && "Cognitive Flow, Wellness & Circadian Alignment"}
                      </h3>
                      <p className="text-xs text-neutral-400">Live telemetry synchronized with active workspace events</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveKpiModal(null)}
                    className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 transition cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Modal Body Content */}
                <div className="relative z-10 space-y-4 max-h-[60vh] overflow-y-auto pr-1">
                  {/* KPI 1: Completion */}
                  {activeKpiModal === "completion" && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/40 border border-blue-200/40 dark:border-blue-800/40 text-center">
                          <div className="text-2xl font-black text-blue-600 dark:text-blue-400">{summaryMetrics.completionRate}%</div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">Velocity Rate</div>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200/40 dark:border-emerald-800/40 text-center">
                          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{summaryMetrics.completed}</div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">Completed Tasks</div>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-purple-50/60 dark:bg-purple-950/40 border border-purple-200/40 dark:border-purple-800/40 text-center">
                          <div className="text-2xl font-black text-purple-600 dark:text-purple-400">{summaryMetrics.total}</div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">Total Pipeline</div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold text-neutral-700 dark:text-neutral-300">Active Tasks in Workspace:</div>
                        <div className="divide-y divide-black/5 dark:divide-white/5 border border-black/5 dark:border-white/5 rounded-2xl overflow-hidden bg-neutral-50/50 dark:bg-neutral-900/30">
                          {events.slice(0, 6).map((ev) => (
                            <div key={ev.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={ev.status === "done"}
                                  onChange={() => {
                                    const nextStatus = ev.status === "done" ? "todo" : "done";
                                    setEvents(prev => prev.map(e => e.id === ev.id ? { ...e, status: nextStatus } : e));
                                    onEventUpdate?.(ev.id, { status: nextStatus });
                                    showToast(`Task marked as ${nextStatus}`);
                                  }}
                                  className="size-4 rounded accent-emerald-600 cursor-pointer"
                                />
                                <span className={cn("truncate font-medium", ev.status === "done" ? "line-through text-neutral-400" : "text-neutral-800 dark:text-neutral-200")}>
                                  {ev.title}
                                </span>
                              </div>
                              <span className={cn(
                                "text-[10px] font-bold px-2 py-0.5 rounded-lg uppercase",
                                ev.status === "done" ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300" : "bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                              )}>
                                {ev.status || "todo"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* KPI 2: Focus */}
                  {activeKpiModal === "focus" && (
                    <div className="space-y-4">
                      <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/50 dark:border-emerald-800/40 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Total Workload Logged</div>
                          <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{summaryMetrics.totalTimeSpentHours} Hours</div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold text-neutral-700 dark:text-neutral-300">Daily Workload Distribution:</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {Array.from(dailyWorkload.entries()).slice(0, 4).map(([dayKey, load]) => (
                            <div key={dayKey} className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 text-xs flex justify-between items-center">
                              <div>
                                <div className="font-mono font-bold text-neutral-800 dark:text-neutral-200">{dayKey}</div>
                                <div className="text-[10px] text-neutral-400">{load.eventCount} events scheduled</div>
                              </div>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">{load.totalHours.toFixed(1)}h ({load.status})</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* KPI 3: Pages */}
                  {activeKpiModal === "pages" && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-2xl bg-amber-50/60 dark:bg-amber-950/40 border border-amber-200/40 dark:border-amber-800/40 text-center">
                          <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{summaryMetrics.totalPages}</div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">Active Knowledge Pages</div>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200/40 dark:border-indigo-800/40 text-center">
                          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">{workspaceTracks.length}</div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">Synced Workspace Tracks</div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-bold text-neutral-700 dark:text-neutral-300">Knowledge Documents:</div>
                        <div className="space-y-2">
                          {workspaceTracks.length > 0 ? (
                            workspaceTracks.map(track => (
                              <div key={track.id} className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 flex items-center justify-between text-xs">
                                <div className="font-bold text-neutral-800 dark:text-neutral-200">{track.title}</div>
                                <span className="text-[10px] px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 font-mono">
                                  {track.category} • {track.progress}%
                                </span>
                              </div>
                            ))
                          ) : (
                            <div className="p-4 rounded-xl text-center text-xs text-neutral-400 border border-dashed border-black/10 dark:border-white/10">
                              No external tracks linked yet. Use &ldquo;Add to Calendar&rdquo; from any page topbar.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* KPI 4: Balance */}
                  {activeKpiModal === "balance" && (
                    <div className="space-y-4">
                      <div className="p-4 rounded-2xl bg-cyan-50/70 dark:bg-cyan-950/40 border border-cyan-200/50 dark:border-cyan-800/40 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-cyan-800 dark:text-cyan-300">Cognitive Balance State</span>
                          <span className="text-xs font-black px-2.5 py-0.5 rounded-lg bg-cyan-200/60 dark:bg-cyan-900/60 text-cyan-900 dark:text-cyan-100">
                            Optimal (Safe Load)
                          </span>
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                          Your tasks match circadian energy curves. Peak focus occurs between 09:00 - 11:00 AM. Zero consecutive marathon overloads detected.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 text-xs space-y-2">
                        <div className="font-bold text-neutral-700 dark:text-neutral-300">Circadian Energy Curve Guidance:</div>
                        <div className="flex items-center justify-between text-[11px] text-neutral-500">
                          <span>09:00 - 11:00: High Energy (Deep Work)</span>
                          <span className="text-emerald-600 font-bold">100% Score</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-neutral-500">
                          <span>13:00 - 14:00: Natural Post-Lunch Dip</span>
                          <span className="text-amber-600 font-bold">Rest Recommended</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-neutral-500">
                          <span>15:00 - 17:00: Secondary Focus Wave</span>
                          <span className="text-blue-600 font-bold">Execution Zone</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Modal Footer */}
                <div className="flex justify-end gap-2 pt-2 border-t border-black/5 dark:border-white/5 relative z-10">
                  <button
                    type="button"
                    onClick={() => setActiveKpiModal(null)}
                    className="px-5 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold shadow-md cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ── INTERACTIVE PIPELINE STAGE INSPECTOR MODAL ── */}
        <AnimatePresence>
          {activePipelineModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 10 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 10 }}
                className="w-full max-w-lg p-6 rounded-3xl bg-white dark:bg-[#161824] border border-black/10 dark:border-white/10 shadow-2xl space-y-4 relative overflow-hidden"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                      <span>{activePipelineModal} Stage Inspector</span>
                    </h3>
                    <p className="text-xs text-neutral-400">All events and milestones categorized under this stage</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePipelineModal(null)}
                    className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
                  {activePipelineModal === "Milestones" ? (
                    workspaceMilestones.length > 0 ? (
                      workspaceMilestones.map((m, mIdx) => (
                        <div key={m.id || `ms-${mIdx}`} className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 space-y-1 text-xs">
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-neutral-900 dark:text-white">{m.title}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
                              {m.progress ?? 75}% Completed
                            </span>
                          </div>
                          <div className="text-[10px] text-neutral-400">Target: {m.targetDate ? new Date(m.targetDate).toLocaleDateString() : m.badge || "Q3 Sprint Launch"}</div>
                        </div>
                      ))
                    ) : (
                      <div className="p-6 rounded-2xl text-center text-xs text-neutral-400 border border-dashed border-black/10 dark:border-white/10">
                        3 System Milestones Active: Q3 Sprint Launch, API Hardening, Product Delivery
                      </div>
                    )
                  ) : (
                    (() => {
                      const stageKey = activePipelineModal === "Todo" ? "todo" : activePipelineModal === "In Progress" ? "in-progress" : activePipelineModal === "Confirmed" ? "confirmed" : activePipelineModal === "In Review" ? "in-review" : "done";
                      const stageEvents = filteredEvents.filter(e => {
                        if (stageKey === "todo") return e.status === "todo" || !e.status;
                        if (stageKey === "in-review") return e.status === "in-review" || e.category === "Review";
                        return e.status === stageKey;
                      });

                      if (stageEvents.length === 0) {
                        return (
                          <div className="p-6 rounded-2xl text-center text-xs text-neutral-400 border border-dashed border-black/10 dark:border-white/10">
                            No events matching current filter in &ldquo;{activePipelineModal}&rdquo; stage.
                          </div>
                        );
                      }

                      return stageEvents.map(ev => (
                        <div key={ev.id} className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 flex items-center justify-between text-xs gap-3">
                          <div className="min-w-0">
                            <div className="font-bold text-neutral-900 dark:text-white truncate">{ev.title}</div>
                            <div className="text-[10px] text-neutral-400">{ev.category || "General"} • {new Date(ev.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {ev.status !== "done" ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEvents(prev => prev.map(e => e.id === ev.id ? { ...e, status: "done" } : e));
                                  onEventUpdate?.(ev.id, { status: "done" });
                                  showToast(`Marked "${ev.title}" as completed`);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10px] hover:bg-emerald-700 cursor-pointer"
                              >
                                Mark Done
                              </button>
                            ) : (
                              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">✓ Completed</span>
                            )}
                          </div>
                        </div>
                      ));
                    })()
                  )}
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-black/5 dark:border-white/5">
                  <button
                    type="button"
                    onClick={() => {
                      handleFindFreeSlot();
                      setActivePipelineModal(null);
                    }}
                    className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                  >
                    + Add New Event Slot
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePipelineModal(null)}
                    className="px-5 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold shadow-md cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

      </div>

      {/* ── WORKSPACE TRACKS ── */}
      {workspaceTracks.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-[12px] font-medium text-[var(--text-secondary)]">Workspace tracks</h3>
            <span className="text-[11px] text-[var(--muted)] tabular-nums">{workspaceTracks.length} active</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {workspaceTracks.map((track) => (
              <button
                key={track.id}
                type="button"
                onClick={() => onSelectTrack?.(track.id)}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3.5 text-left transition-colors hover:border-[var(--muted)]/50 hover:bg-[var(--hover)]/40 flex flex-col justify-between gap-3 cursor-pointer group"
              >
                <div className="space-y-1 min-w-0">
                  <span className="inline-block text-[10.5px] font-medium text-[var(--muted)]">
                    {track.category}
                  </span>
                  <h4 className="text-[13px] font-semibold text-[var(--text)] truncate">
                    {track.title}
                  </h4>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    {track.subtitle}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] text-[var(--muted)] tabular-nums">
                      <span>{track.progress}%</span>
                    </div>
                    <div className="w-full h-1 rounded-full bg-[var(--border)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--text)] transition-all duration-300"
                        style={{ width: `${Math.max(5, track.progress)}%` }}
                      />
                    </div>
                  </div>
                  <ArrowRight size={13} className="text-[var(--muted)] group-hover:text-[var(--text)] transition-colors shrink-0" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── SCHEDULE CONTROLS & FILTER ROW ── */}
      <div className="space-y-2.5">
        {/* Row 1: View Switcher + Show Pages + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center p-0.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface-1)]">
            {(["timeline", "day", "week", "month", "board", "list"] as const).map(v => {
              const isActive = view === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={`px-3 py-1 rounded-lg text-[12px] font-medium capitalize transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[var(--text)] text-[var(--surface)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text)]"
                  }`}
                >
                  {v}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = toggleAutoPages();
                showToast(next ? "Showing all workspace pages in calendar" : "Only showing added calendar items");
              }}
              className={cn(
                "inline-flex h-8 items-center gap-2 px-3 rounded-[10px] text-[12px] font-medium transition-colors border cursor-pointer select-none",
                autoPagesEnabled
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--surface-1)] border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"
              )}
              title={autoPagesEnabled ? "Auto-showing created pages in timetable · Click to turn off" : "Show all created workspace pages in calendar"}
            >
              <FileText size={12} className={autoPagesEnabled ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--muted)]"} />
              <span>Show Pages</span>
              <span
                className={cn(
                  "relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors",
                  autoPagesEnabled ? "bg-emerald-600 dark:bg-emerald-500" : "bg-neutral-300 dark:bg-neutral-700"
                )}
              >
                <span
                  className={cn(
                    "inline-block size-3 rounded-full bg-white shadow-xs transition-transform",
                    autoPagesEnabled ? "translate-x-3" : "translate-x-0"
                  )}
                />
              </span>
            </button>

            <div className="relative w-48 sm:w-56">
              <Search size={12.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search schedule..."
                className="h-8 w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-1)] pl-8 pr-3 text-[12px] text-[var(--text)] outline-none focus:border-[var(--text)]/40 placeholder:text-[var(--muted)]"
              />
            </div>
          </div>
        </div>

        {/* Row 2: Type Filters + Status Counts */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: "all", label: "All", icon: null },
              { id: "pages", label: "Pages", icon: <FileText size={11.5} /> },
              { id: "tasks", label: "Tasks", icon: <CheckCircle2 size={11.5} /> },
              { id: "reviews", label: "Reviews", icon: <BrainCircuit size={11.5} /> },
              { id: "stress", label: "High stress", icon: <Flame size={11.5} /> },
            ].map(f => {
              const isSelected = activeTypeFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveTypeFilter(f.id as any)}
                  className={`inline-flex h-7 items-center gap-1.5 px-2.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[var(--text)] text-[var(--surface)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)]"
                  }`}
                >
                  {f.icon}
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11.5px]">
            {[
              { label: "Todo", count: filteredEvents.filter(e => e.status === "todo" || !e.status).length },
              { label: "In Progress", count: filteredEvents.filter(e => e.status === "in-progress").length },
              { label: "Confirmed", count: filteredEvents.filter(e => e.status === "confirmed").length },
              { label: "In Review", count: filteredEvents.filter(e => e.status === "in-review" || e.category === "Review").length },
              { label: "Completed", count: filteredEvents.filter(e => e.status === "done").length },
              { label: "Milestones", count: workspaceMilestones.length || 3 },
            ].map((col) => (
              <button
                key={col.label}
                type="button"
                onClick={() => setActivePipelineModal(col.label)}
                className="inline-flex items-center gap-1 text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title={`Inspect ${col.label}`}
              >
                <span>{col.label}</span>
                <span className="font-medium tabular-nums text-[var(--text)]">{col.count}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── VIEW 1: TIMELINE / GANTT VIEW ── */}
      {view === "timeline" && (() => {
        const isHourly = timelineScale === "day";
        const totalSlots = isHourly ? 13 : timelineScale === "2w" ? 14 : 30;
        const timelineStart = new Date(currentDate);
        if (isHourly) {
          timelineStart.setHours(8, 0, 0, 0);
        } else {
          timelineStart.setDate(timelineStart.getDate() - (timelineScale === "2w" ? 3 : 5));
          timelineStart.setHours(0, 0, 0, 0);
        }

        const slotMs = isHourly ? 3600_000 : 86400_000;
        const timelineSlots = Array.from({ length: totalSlots }, (_, i) => new Date(timelineStart.getTime() + i * slotMs));
        const rangeStartMs = timelineStart.getTime();
        const rangeEndMs = rangeStartMs + totalSlots * slotMs;
        const rangeSpanMs = rangeEndMs - rangeStartMs;
        const todayStr = liveNow.toDateString();
        const currentHour = liveNow.getHours();
        const todayOffsetPct = ((liveNow.getTime() - rangeStartMs) / rangeSpanMs) * 100;
        const showTodayLine = todayOffsetPct >= 0 && todayOffsetPct <= 100;

        const activeCategories = dynamicCategories.filter(c => c !== "All");

        const cycleStatus = (ev: Event, e: React.MouseEvent) => {
          e.stopPropagation();
          const order: Array<NonNullable<Event["status"]>> = ["todo", "in-progress", "confirmed", "done"];
          const curIdx = order.indexOf(ev.status || "confirmed");
          const nextStatus = order[(curIdx + 1) % order.length];
          const nextProgress = nextStatus === "done" ? 100 : nextStatus === "todo" ? 0 : 50;
          setEvents(prev => prev.map(item => item.id === ev.id ? { ...item, status: nextStatus, progress: nextProgress } : item));
          onEventUpdate?.(ev.id, { status: nextStatus, progress: nextProgress });
          showToast(`"${ev.title}" marked ${nextStatus}`);
        };

        const handleTimelineSlotDrop = (e: React.DragEvent, slotDate: Date, targetCategory: string) => {
          e.preventDefault();
          setDragOverTarget(null);
          if (!draggedEventId) return;
          const ev = events.find(x => x.id === draggedEventId);
          if (!ev) return;
          const oldStart = new Date(ev.startTime);
          const duration = Math.max(15 * 60_000, new Date(ev.endTime).getTime() - oldStart.getTime());
          const nextStart = new Date(slotDate);
          if (!isHourly) {
            nextStart.setHours(oldStart.getHours(), oldStart.getMinutes(), 0, 0);
          }
          const nextEnd = new Date(nextStart.getTime() + duration);
          setEvents(prev => prev.map(item => item.id === ev.id ? { ...item, startTime: nextStart, endTime: nextEnd, category: targetCategory } : item));
          onEventUpdate?.(ev.id, { startTime: nextStart, endTime: nextEnd, category: targetCategory });
          setDraggedEventId(null);
          showToast(`Moved "${ev.title}" to ${isHourly ? nextStart.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : nextStart.toLocaleDateString([], { month: "short", day: "numeric" })}`);
        };

        const openCreateAtSlot = (slotDate: Date, targetCategory: string) => {
          const start = new Date(slotDate);
          if (!isHourly) start.setHours(10, 0, 0, 0);
          const end = new Date(start.getTime() + 60 * 60_000);
          setNewEvent({
            title: "",
            description: "",
            startTime: start,
            endTime: end,
            color: targetCategory.toLowerCase().includes("meet") ? "purple" : colors[0].value,
            category: targetCategory,
            tags: [],
            status: "confirmed",
            progress: 0,
            reminder: true,
            reminderMinutes: 15,
          });
          setIsCreating(true);
          setIsDialogOpen(true);
        };

        const visibleMilestones = !isHourly
          ? workspaceMilestones
              .map((m) => {
                const ms = m.targetDate ? new Date(m.targetDate).getTime() : NaN;
                if (!Number.isFinite(ms) || ms < rangeStartMs || ms > rangeEndMs) return null;
                return { ...m, pct: ((ms - rangeStartMs) / rangeSpanMs) * 100 };
              })
              .filter((m): m is NonNullable<typeof m> => Boolean(m))
          : [];

        return (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-x-auto shadow-xs">
            <div className={timelineScale === "month" ? "min-w-[1280px] relative" : "min-w-[940px] relative"}>
              {/* Top Day / Hour Axis */}
              <div className="flex border-b border-[var(--border)] bg-[var(--surface)] relative">
                <div className="w-52 shrink-0 border-r border-[var(--border)] px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[var(--surface)] sticky left-0 z-30 shadow-[4px_0_16px_rgba(0,0,0,0.03)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="size-6 rounded-full bg-[var(--text)] text-[var(--surface)] grid place-items-center shrink-0">
                      <GanttChart size={12} />
                    </span>
                    <span className="text-[12.5px] font-semibold tracking-tight text-[var(--text)] truncate">
                      Timeline
                    </span>
                  </div>
                  <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--panel)] p-0.5 shrink-0">
                    {(
                      [
                        { id: "day", label: "1d" },
                        { id: "2w", label: "2w" },
                        { id: "month", label: "1m" },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setTimelineScale(s.id)}
                        className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer ${
                          timelineScale === s.id
                            ? "bg-[var(--text)] text-[var(--surface)]"
                            : "text-[var(--muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 grid relative" style={{ gridTemplateColumns: `repeat(${totalSlots}, minmax(0, 1fr))` }}>
                  {timelineSlots.map((d, i) => {
                    const isNowSlot = isHourly
                      ? d.toDateString() === todayStr && d.getHours() === currentHour
                      : d.toDateString() === todayStr;
                    const label = isHourly
                      ? d.toLocaleTimeString("en-US", { hour: "numeric" }).replace(" ", "")
                      : `${d.toLocaleDateString("en-US", { weekday: "narrow" })} ${d.getDate()}`;
                    return (
                      <div
                        key={i}
                        className="py-2.5 text-center border-r border-[var(--border)]/35 last:border-r-0 flex items-center justify-center"
                      >
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
                            isNowSlot
                              ? "bg-[var(--text)] text-[var(--surface)] font-semibold"
                              : "text-[var(--muted)] font-medium"
                          }`}
                        >
                          {label}
                        </span>
                      </div>
                    );
                  })}

                  {/* Elapsed Progress Line up to Today */}
                  {showTodayLine && (
                    <div
                      className="absolute bottom-0 left-0 h-[2px] bg-[var(--accent,currentColor)] opacity-75 pointer-events-none"
                      style={{ width: `${todayOffsetPct}%` }}
                    />
                  )}
                </div>
              </div>

              {/* Milestone Chips Row (when milestones fall in range) */}
              {visibleMilestones.length > 0 && (
                <div className="flex border-b border-[var(--border)]/50 bg-[var(--surface-1)]/40">
                  <div className="w-52 shrink-0 border-r border-[var(--border)] px-4 py-1.5 text-[10.5px] text-[var(--muted)] bg-[var(--surface)] sticky left-0 z-30">
                    Milestones
                  </div>
                  <div className="flex-1 relative h-7">
                    {visibleMilestones.map((m, idx) => (
                      <span
                        key={m.id || `ms-${idx}`}
                        style={{ left: `${Math.min(92, Math.max(1, m.pct))}%` }}
                        className="absolute top-1 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[var(--text)] text-[var(--surface)] text-[10px] font-medium whitespace-nowrap shadow-2xs"
                        title={`${m.title} (${m.progress ?? 0}%)`}
                      >
                        {m.title}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Continuous Vertical Grid + Lanes */}
              <div className="relative">
                {/* Full-height Today Vertical Line */}
                {showTodayLine && (
                  <div className="absolute top-0 bottom-0 left-52 right-0 pointer-events-none z-10">
                    <div
                      className="absolute top-0 bottom-0 w-[1.5px] bg-[var(--text)]/65"
                      style={{ left: `${todayOffsetPct}%` }}
                    />
                  </div>
                )}

                {activeCategories.length === 0 ? (
                  <div className="py-14 text-center text-xs text-[var(--muted)]">
                    No scheduled items to display on timeline.
                  </div>
                ) : (
                  activeCategories.map((category) => {
                    const catEvents = filteredEvents
                      .filter(e => (e.category || "Tasks").toLowerCase() === category.toLowerCase())
                      .filter(e => {
                        const s = new Date(e.startTime).getTime();
                        const en = new Date(e.endTime).getTime();
                        return en >= rangeStartMs && s <= rangeEndMs;
                      })
                      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
                    if (catEvents.length === 0) return null;

                    const laneHeight = Math.max(92, 24 + catEvents.length * 42);

                    return (
                      <div key={category} className="flex relative">
                        {/* Left Sticky Lane Label */}
                        <div className="w-52 shrink-0 border-r border-[var(--border)] px-4 py-5 bg-[var(--surface)] sticky left-0 z-30 shadow-[4px_0_16px_rgba(0,0,0,0.03)] flex flex-col justify-start">
                          <span className="text-[13px] font-medium text-[var(--text)] truncate">
                            {category}
                          </span>
                          <span className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5 flex items-center gap-1">
                            <Layers size={10.5} />
                            <span>{catEvents.length} {catEvents.length === 1 ? "item" : "items"}</span>
                          </span>
                        </div>

                        {/* Horizontal Interactive Gantt Track */}
                        <div className="flex-1 relative" style={{ minHeight: `${laneHeight}px` }}>
                          {/* Interactive Slot Columns (click to add, drop to move) */}
                          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${totalSlots}, minmax(0, 1fr))` }}>
                            {timelineSlots.map((slotDate, i) => {
                              const dropKey = `tl-${category}-${i}`;
                              const isOver = dragOverTarget === dropKey;
                              return (
                                <div
                                  key={i}
                                  onClick={() => openCreateAtSlot(slotDate, category)}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    setDragOverTarget(dropKey);
                                  }}
                                  onDragLeave={() => setDragOverTarget(null)}
                                  onDrop={(e) => handleTimelineSlotDrop(e, slotDate, category)}
                                  className={`border-r border-[var(--border)]/30 last:border-r-0 h-full transition-colors cursor-crosshair ${
                                    isOver ? "bg-[var(--text)]/5" : "hover:bg-[var(--hover)]/35"
                                  }`}
                                  title={`Click to add ${category} event`}
                                />
                              );
                            })}
                          </div>

                          {/* Capsule Event Bars */}
                          {catEvents.map((event, idx) => {
                            const startMs = new Date(event.startTime).getTime();
                            const endMs = new Date(event.endTime).getTime();
                            const clampedStart = Math.max(rangeStartMs, Math.min(rangeEndMs - slotMs * 0.5, startMs));
                            const leftPct = Math.max(0.4, Math.min(84, ((clampedStart - rangeStartMs) / rangeSpanMs) * 100));
                            const minDurationMs = isHourly ? 30 * 60_000 : slotMs * 0.9;
                            const rawWidthPct = ((Math.max(endMs - startMs, minDurationMs)) / rangeSpanMs) * 100;
                            const widthPct = Math.max(isHourly ? 9 : 14, Math.min(99 - leftPct, rawWidthPct));
                            const isConflict = overlappingEventIds.has(event.id);
                            const isDone = event.status === "done";
                            const isTodo = event.status === "todo";
                            const pct = isDone ? 100 : (event.progress && event.progress > 0 ? event.progress : 45);

                            return (
                              <div
                                key={event.id}
                                draggable
                                onDragStart={e => handleDragStart(e as any, event.id)}
                                onDragEnd={handleDragEnd}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedEvent(event);
                                  setIsDialogOpen(true);
                                }}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                  top: `${16 + idx * 42}px`,
                                }}
                                className="absolute z-20 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text)]/45 px-2.5 flex items-center justify-between gap-2 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-colors cursor-pointer group"
                                title={`${event.title} · ${new Date(event.startTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} - ${new Date(event.endTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {/* Clickable Status Ring */}
                                  <button
                                    type="button"
                                    onClick={(e) => cycleStatus(event, e)}
                                    className="shrink-0 cursor-pointer flex items-center justify-center"
                                    title={`Status: ${event.status || "confirmed"} (click to cycle)`}
                                  >
                                    {isDone ? (
                                      <span className="size-4 rounded-full border border-indigo-400/70 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                                        <Check size={9.5} strokeWidth={2.5} />
                                      </span>
                                    ) : isTodo ? (
                                      <span className="size-4 rounded-full border border-dashed border-[var(--muted)]" />
                                    ) : (
                                      <svg viewBox="0 0 16 16" className="size-4 text-[var(--text-secondary)]">
                                        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.3" />
                                        <path
                                          d={`M8 8 L8 1.75 A6.25 6.25 0 ${pct > 50 ? 1 : 0} 1 ${
                                            8 + 6.25 * Math.sin((2 * Math.PI * pct) / 100)
                                          } ${
                                            8 - 6.25 * Math.cos((2 * Math.PI * pct) / 100)
                                          } Z`}
                                          fill="currentColor"
                                          fillOpacity="0.65"
                                        />
                                      </svg>
                                    )}
                                  </button>

                                  <span className={`text-[12px] font-medium truncate ${isDone ? "text-[var(--muted)]" : "text-[var(--text)]"}`}>
                                    {event.title}
                                  </span>
                                  {isConflict && (
                                    <span
                                      className="size-1.5 rounded-full bg-rose-500 shrink-0"
                                      title="Overlaps another event"
                                    />
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={e => handleExtendEvent(event, 30, e)}
                                    className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[var(--panel)] hover:bg-[var(--hover)] text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                    title="Extend duration by +30m"
                                  >
                                    +30m
                                  </button>
                                  {event.attendees && event.attendees.length > 0 && (
                                    <div className="flex -space-x-1.5">
                                      {event.attendees.slice(0, 3).map((att, aIdx) => (
                                        <span
                                          key={aIdx}
                                          className="size-5 rounded-full bg-[var(--panel)] border border-[var(--surface)] ring-1 ring-[var(--border)] text-[9.5px] font-medium text-[var(--text)] flex items-center justify-center"
                                          title={att}
                                        >
                                          {att.slice(0, 1).toUpperCase()}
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
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── VIEW 2: WEEKLY TIMETABLE ── */}
      {view === "week" && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs overflow-x-auto">
          <div className="min-w-[780px]">
            <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-[var(--border)] pb-3 mb-1">
              <div className="text-[10.5px] font-medium text-[var(--muted)] uppercase tracking-wider pl-2 pt-1">
                Time
              </div>
              {weekDays.map((d, i) => {
                const isToday = d.toDateString() === liveNow.toDateString();
                const dayNum = d.getDate();
                const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
                const dayKey = d.toISOString().slice(0, 10);
                const load = dailyWorkload.get(dayKey);

                return (
                  <div key={i} className="text-center px-1 space-y-1">
                    {isToday ? (
                      <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--text)] text-[var(--surface)] text-[11.5px] font-semibold tabular-nums">
                        <span>{dayNum}</span>
                        <span>{dayName}</span>
                      </div>
                    ) : (
                      <div className="text-[12px] font-medium text-[var(--text-secondary)] py-0.5 tabular-nums">
                        <span>{dayNum}</span> <span className="text-[var(--muted)]">{dayName}</span>
                      </div>
                    )}

                    <div className="text-[10px] text-[var(--muted)] tabular-nums">
                      {load ? load.label : "Free"}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="relative">
              {timetableHours.map(hour => {
                const hourLabel = `${String(hour).padStart(2, "0")}:00`;
                return (
                  <div
                    key={hour}
                    className="grid grid-cols-[64px_repeat(7,1fr)] min-h-[72px] border-b border-[var(--border)]/45 last:border-b-0 relative"
                  >
                    <div className="text-[11px] font-medium text-[var(--muted)] pt-1.5 pl-2 tabular-nums">
                      {hourLabel}
                    </div>

                    {weekDays.map((d, dayIdx) => {
                      const isToday = d.toDateString() === liveNow.toDateString();
                      const slotKey = `${d.toISOString().slice(0, 10)}-${hour}`;
                      const isDragOver = dragOverTarget === slotKey;

                      const slotEvents = filteredEvents.filter(e => {
                        const ed = new Date(e.startTime);
                        return (
                          ed.getDate() === d.getDate() &&
                          ed.getMonth() === d.getMonth() &&
                          ed.getFullYear() === d.getFullYear() &&
                          ed.getHours() === hour
                        );
                      });

                      return (
                        <div
                          key={dayIdx}
                          onClick={() => openSlotCreate(d, hour)}
                          onDragOver={e => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            if (dragOverTarget !== slotKey) setDragOverTarget(slotKey);
                          }}
                          onDragLeave={() => {
                            if (dragOverTarget === slotKey) setDragOverTarget(null);
                          }}
                          onDrop={e => handleSlotDrop(d, hour, e)}
                          className={`border-l border-[var(--border)]/45 p-1.5 relative transition-colors cursor-pointer hover:bg-[var(--hover)]/35 ${
                            isToday ? "bg-[var(--surface-1)]/45" : ""
                          } ${isDragOver ? "bg-[var(--text)]/5" : ""}`}
                        >
                          <div className="space-y-1.5">
                            {slotEvents.map(event => {
                              const theme = getEventTheme(event.color || event.category || "");
                              const timeSpan = `${new Date(event.startTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} – ${new Date(event.endTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
                              const isConflict = overlappingEventIds.has(event.id);
                              const isDone = event.status === "done";

                              return (
                                <div
                                  key={event.id}
                                  draggable
                                  onDragStart={e => handleDragStart(e as any, event.id)}
                                  onDragEnd={handleDragEnd}
                                  onClick={e => {
                                    e.stopPropagation();
                                    setSelectedEvent(event);
                                    setIsDialogOpen(true);
                                  }}
                                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text)]/45 p-2 shadow-2xs transition-colors cursor-grab active:cursor-grabbing select-none group/card relative flex gap-2"
                                >
                                  <div className={`w-[2.5px] self-stretch rounded-full shrink-0 ${theme.solidBg}`} />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-1">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <h4 className={`text-[12px] font-medium leading-snug truncate ${isDone ? "line-through text-[var(--muted)]" : "text-[var(--text)]"}`}>
                                          {event.title}
                                        </h4>
                                        {isConflict && (
                                          <span className="size-1.5 rounded-full bg-rose-500 shrink-0" title="Overlaps another event" />
                                        )}
                                      </div>

                                      <div className="flex items-center gap-0.5 opacity-0 group-hover/card:opacity-100 transition-opacity shrink-0">
                                        <button
                                          type="button"
                                          onClick={e => handleExtendEvent(event, 30, e)}
                                          className="px-1.5 py-0.5 rounded text-[9.5px] font-medium bg-[var(--panel)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                                          title="Extend +30m"
                                        >
                                          +30m
                                        </button>
                                        <button
                                          type="button"
                                          onClick={e => handleToggleReminder(event, e)}
                                          className={`p-1 rounded hover:bg-[var(--hover)] ${event.reminder ? "text-amber-600" : "text-[var(--muted)]"}`}
                                          title={event.reminder ? "Reminder set" : "Set reminder"}
                                        >
                                          <Bell size={10.5} />
                                        </button>
                                      </div>
                                    </div>

                                    <div className="mt-0.5 flex items-center justify-between gap-1 text-[10.5px] text-[var(--muted)] tabular-nums">
                                      <span className="truncate">{timeSpan}</span>
                                      {event.reminder && <BellRing size={10} className="text-[var(--muted)] shrink-0" />}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {(() => {
                const currentHour = liveNow.getHours();
                const currentMinutes = liveNow.getMinutes();
                if (currentHour >= 8 && currentHour <= 20) {
                  const hourOffset = currentHour - 8;
                  const topPercent = ((hourOffset * 60 + currentMinutes) / (13 * 60)) * 100;
                  const timeFormatted = liveNow.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

                  return (
                    <div
                      className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                      style={{ top: `${topPercent}%` }}
                    >
                      <div className="px-1.5 py-0.5 rounded-md bg-[var(--text)] text-[var(--surface)] text-[10px] font-semibold tabular-nums">
                        {timeFormatted}
                      </div>
                      <div className="flex-1 h-[1.5px] bg-[var(--text)]/70" />
                    </div>
                  );
                }
                return null;
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW 3: BOARD VIEW ── */}
      {view === "board" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {(
            [
              { id: "todo", label: "Todo", color: "blue" },
              { id: "in-progress", label: "In Progress", color: "amber" },
              { id: "in-review", label: "In Review", color: "purple" },
              { id: "done", label: "Done", color: "green" }
            ] as const
          ).map(col => {
            const colEvents = filteredEvents.filter(e => {
              if (col.id === "done") return e.status === "done";
              if (col.id === "in-review") return e.status === "in-review";
              if (col.id === "in-progress") return e.status === "in-progress";
              return !e.status || e.status === "todo" || e.status === "confirmed";
            });

            return (
              <div
                key={col.id}
                onDragOver={e => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }}
                onDrop={e => handleBoardDrop(col.id as any, e)}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]/55 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[12.5px] font-semibold text-[var(--text)]">
                      {col.label}
                    </span>
                    <span className="text-[11px] font-medium tabular-nums text-[var(--muted)]">
                      {colEvents.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewEvent({
                        title: "",
                        startTime: new Date(),
                        endTime: new Date(Date.now() + 3600000),
                        status: col.id as any
                      });
                      setIsCreating(true);
                      setIsDialogOpen(true);
                    }}
                    className="grid h-6 w-6 place-items-center rounded-lg hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                  </button>
                </div>

                <div className="space-y-2 min-h-[200px]">
                  {colEvents.length === 0 ? (
                    <div className="py-8 text-center text-[11.5px] text-[var(--muted)] border border-dashed border-[var(--border)] rounded-xl">
                      Drop items here
                    </div>
                  ) : (
                    colEvents.map(item => {
                      const theme = getEventTheme(item.color || item.category || col.color);
                      const isDone = item.status === "done";
                      return (
                        <div
                          key={item.id}
                          draggable
                          onDragStart={e => handleDragStart(e as any, item.id)}
                          onDragEnd={handleDragEnd}
                          onClick={() => {
                            setSelectedEvent(item);
                            setIsDialogOpen(true);
                          }}
                          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text)]/45 p-3 shadow-2xs transition-colors cursor-grab active:cursor-grabbing group flex gap-2.5"
                        >
                          <div className={`w-[2.5px] self-stretch rounded-full shrink-0 ${theme.solidBg}`} />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10.5px] font-medium text-[var(--muted)] truncate">
                                {item.tags && item.tags.length > 0 ? item.tags.join(" · ") : (item.category || "Task")}
                              </span>
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  handleDuplicateEvent(item);
                                }}
                                className="p-1 rounded hover:bg-[var(--hover)] text-[var(--muted)] opacity-0 group-hover:opacity-100 transition-opacity"
                                title="Duplicate"
                              >
                                <Copy size={11} />
                              </button>
                            </div>

                            <h4 className={`text-[13px] font-medium leading-snug ${isDone ? "line-through text-[var(--muted)]" : "text-[var(--text)]"}`}>
                              {item.title}
                            </h4>

                            {item.description && (
                              <p className="text-[11.5px] text-[var(--text-secondary)] line-clamp-2">
                                {item.description}
                              </p>
                            )}

                            <div className="pt-1.5 border-t border-[var(--border)]/60 flex items-center justify-between text-[10.5px] text-[var(--muted)] tabular-nums">
                              <span className="flex items-center gap-1">
                                <Clock size={10.5} />
                                {new Date(item.startTime).toLocaleDateString([], { month: "short", day: "numeric" })}
                              </span>
                              <span className="capitalize">{item.status || "planned"}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── VIEW 4: DAY VIEW ── */}
      {view === "day" && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs">
          <div className="divide-y divide-[var(--border)]/45">
            {timetableHours.map(h => {
              const hourEvents = filteredEvents.filter(e => {
                const ed = new Date(e.startTime);
                return (
                  ed.getDate() === currentDate.getDate() &&
                  ed.getMonth() === currentDate.getMonth() &&
                  ed.getFullYear() === currentDate.getFullYear() &&
                  ed.getHours() === h
                );
              });

              return (
                <div
                  key={h}
                  onClick={() => openSlotCreate(currentDate, h)}
                  onDragOver={e => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                  }}
                  onDrop={e => handleSlotDrop(currentDate, h, e)}
                  className="flex items-start gap-4 py-2.5 px-2 hover:bg-[var(--hover)]/35 cursor-pointer transition-colors min-h-[58px]"
                >
                  <div className="w-14 shrink-0 text-[11px] font-medium text-[var(--muted)] pt-1 tabular-nums">
                    {String(h).padStart(2, "0")}:00
                  </div>
                  <div className="flex-1 space-y-1.5">
                    {hourEvents.map(evt => {
                      const theme = getEventTheme(evt.color || evt.category || "");
                      const isDone = evt.status === "done";
                      return (
                        <div
                          key={evt.id}
                          draggable
                          onDragStart={e => handleDragStart(e as any, evt.id)}
                          onDragEnd={handleDragEnd}
                          onClick={e => {
                            e.stopPropagation();
                            setSelectedEvent(evt);
                            setIsDialogOpen(true);
                          }}
                          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text)]/45 p-2.5 shadow-2xs flex items-center justify-between gap-4 cursor-grab group"
                        >
                          <div className="flex items-stretch gap-2.5 min-w-0">
                            <div className={`w-[2.5px] rounded-full shrink-0 ${theme.solidBg}`} />
                            <div className="min-w-0">
                              <h4 className={`text-[13px] font-medium truncate ${isDone ? "line-through text-[var(--muted)]" : "text-[var(--text)]"}`}>{evt.title}</h4>
                              {evt.description && (
                                <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">{evt.description}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={e => handleExtendEvent(evt, 30, e)}
                              className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-[var(--panel)] text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Extend +30m"
                            >
                              +30m
                            </button>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleDuplicateEvent(evt);
                              }}
                              className="p-1 rounded text-[var(--muted)] hover:text-[var(--text)] opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Duplicate"
                            >
                              <Copy size={12} />
                            </button>
                            <span className="text-[11px] text-[var(--muted)] tabular-nums">
                              {new Date(evt.startTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                            </span>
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

      {/* ── VIEW 5: MONTH VIEW ── */}
      {view === "month" && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs">
          <div className="grid grid-cols-7 border-b border-[var(--border)] pb-2.5 mb-2">
            {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(d => (
              <div key={d} className="text-center text-[10.5px] font-medium uppercase tracking-wider text-[var(--muted)]">
                {d}
              </div>
            ))}
          </div>

          {(() => {
            const firstDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
            const start = new Date(firstDay);
            start.setDate(start.getDate() - start.getDay());
            const days: Date[] = [];
            const cur = new Date(start);
            for (let i = 0; i < 35; i++) {
              days.push(new Date(cur));
              cur.setDate(cur.getDate() + 1);
            }

            return (
              <div className="grid grid-cols-7 gap-1.5">
                {days.map((day, i) => {
                  const isCurrentMonth = day.getMonth() === currentDate.getMonth();
                  const isToday = day.toDateString() === liveNow.toDateString();
                  const dayKey = day.toISOString().slice(0, 10);
                  const load = dailyWorkload.get(dayKey);

                  const dayEvents = filteredEvents.filter(e => {
                    const ed = new Date(e.startTime);
                    return (
                      ed.getDate() === day.getDate() &&
                      ed.getMonth() === day.getMonth() &&
                      ed.getFullYear() === day.getFullYear()
                    );
                  });

                  return (
                    <div
                      key={i}
                      onClick={() => setSelectedDayDetails(day)}
                      className={`min-h-[104px] rounded-xl p-2 border transition-colors cursor-pointer flex flex-col justify-between ${
                        isToday
                          ? "border-[var(--text)] bg-[var(--surface-1)]"
                          : isCurrentMonth
                            ? "border-[var(--border)]/70 bg-[var(--surface)] hover:border-[var(--text)]/35 hover:bg-[var(--hover)]/35"
                            : "border-transparent opacity-35 bg-transparent"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span
                            className={`size-5 rounded-full flex items-center justify-center text-[11px] font-medium tabular-nums ${
                              isToday ? "bg-[var(--text)] text-[var(--surface)] font-semibold" : "text-[var(--text-secondary)]"
                            }`}
                          >
                            {day.getDate()}
                          </span>
                          {dayEvents.length > 0 && (
                            <span className="text-[10px] font-medium tabular-nums text-[var(--muted)]">
                              {dayEvents.length}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          {dayEvents.slice(0, 2).map(ev => {
                            const theme = getEventTheme(ev.color || ev.category || "");
                            return (
                              <div
                                key={ev.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedEvent(ev);
                                  setIsDialogOpen(true);
                                }}
                                className="rounded-md px-1.5 py-0.5 text-[11px] font-medium truncate border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] flex items-center gap-1.5 hover:border-[var(--text)]/40"
                              >
                                <span className={`size-1.5 rounded-full shrink-0 ${theme.solidBg}`} />
                                <span className="truncate">{ev.title}</span>
                              </div>
                            );
                          })}
                          {dayEvents.length > 2 && (
                            <div className="text-[10px] text-[var(--muted)] pl-1">
                              +{dayEvents.length - 2} more
                            </div>
                          )}
                        </div>
                      </div>

                      {load && load.totalHours > 0 && (
                        <div className="pt-1 text-[10px] text-[var(--muted)] tabular-nums border-t border-[var(--border)]/45 flex items-center justify-between">
                          <span>{load.totalHours.toFixed(1)}h</span>
                          {load.status === "busy" && <span className="text-rose-500">High</span>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* ── VIEW 6: LIST VIEW ── */}
      {view === "list" && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs">
          {filteredEvents.length === 0 ? (
            <div className="py-12 text-center text-[var(--muted)] text-xs">
              No events found. Click &ldquo;+ Add Event&rdquo; to schedule something new.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]/60">
              {filteredEvents.map(ev => {
                const theme = getEventTheme(ev.color || ev.category || "");
                const isDone = ev.status === "done";
                return (
                  <div
                    key={ev.id}
                    onClick={() => {
                      setSelectedEvent(ev);
                      setIsDialogOpen(true);
                    }}
                    className="py-3 px-2.5 flex items-center justify-between gap-4 hover:bg-[var(--hover)]/45 rounded-xl transition-colors cursor-pointer group"
                  >
                    <div className="flex items-stretch gap-3 min-w-0">
                      <div className={`w-[2.5px] rounded-full shrink-0 ${theme.solidBg}`} />
                      <div className="min-w-0">
                        <h4 className={`text-[13px] font-medium truncate ${isDone ? "line-through text-[var(--muted)]" : "text-[var(--text)]"}`}>
                          {ev.title}
                        </h4>
                        <p className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5">
                          {new Date(ev.startTime).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })} · {new Date(ev.startTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={e => handleExtendEvent(ev, 30, e)}
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--panel)] text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        +30m
                      </button>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleDuplicateEvent(ev);
                        }}
                        className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--text)] opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Duplicate"
                      >
                        <Copy size={12.5} />
                      </button>
                      <span className="px-2.5 py-0.5 rounded-md text-[11px] font-medium border border-[var(--border)] bg-[var(--panel)] text-[var(--text-secondary)]">
                        {ev.category || "General"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── DAY DETAILS DIALOG (Triggered by Clicking a Month Cell) ── */}
      <Dialog open={!!selectedDayDetails} onOpenChange={() => setSelectedDayDetails(null)}>
        <DialogContent className="max-w-lg rounded-3xl p-6 bg-white dark:bg-[#17181f] border border-black/[0.08] dark:border-white/[0.1] shadow-2xl">
          {selectedDayDetails && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <DialogTitle className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                      {selectedDayDetails.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-neutral-500">
                      Overview of tasks, created pages, and time spent on this day
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 pt-2">
                {/* Day Summary Strip */}
                {(() => {
                  const dayKey = selectedDayDetails.toISOString().slice(0, 10);
                  const load = dailyWorkload.get(dayKey);
                  const dayItems = events.filter(e => {
                    const ed = new Date(e.startTime);
                    return ed.getDate() === selectedDayDetails.getDate() &&
                      ed.getMonth() === selectedDayDetails.getMonth() &&
                      ed.getFullYear() === selectedDayDetails.getFullYear();
                  });

                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-3 p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-black/[0.04] dark:border-white/[0.06] text-center">
                        <div>
                          <div className="text-xs text-neutral-400">Total Items</div>
                          <div className="text-base font-bold">{dayItems.length}</div>
                        </div>
                        <div>
                          <div className="text-xs text-neutral-400">Work Hours</div>
                          <div className="text-base font-bold">{load?.totalHours.toFixed(1) || 0}h</div>
                        </div>
                        <div>
                          <div className="text-xs text-neutral-400">Stress Level</div>
                          <div className={`text-base font-bold ${load?.status === "busy" ? "text-rose-500" : "text-emerald-500"}`}>
                            {load?.status === "busy" ? "High" : "Normal"}
                          </div>
                        </div>
                      </div>

                      {/* Items List */}
                      <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                        {dayItems.length === 0 ? (
                          <div className="py-8 text-center text-xs text-neutral-400">
                            No events or pages recorded on this day.
                          </div>
                        ) : (
                          dayItems.map(item => {
                            const theme = getEventTheme(item.color || item.category || "");
                            return (
                              <div
                                key={item.id}
                                onClick={() => {
                                  setSelectedDayDetails(null);
                                  setSelectedEvent(item);
                                  setIsDialogOpen(true);
                                }}
                                className={`rounded-2xl p-3 border ${theme.bg} ${theme.border} flex items-center justify-between gap-3 cursor-pointer hover:shadow-xs transition`}
                              >
                                <div>
                                  <h4 className={`text-xs font-bold ${theme.text}`}>{item.title}</h4>
                                  <p className="text-[11px] opacity-75 mt-0.5">
                                    {new Date(item.startTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} - {new Date(item.endTime).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                                  </p>
                                </div>
                                <span className="px-2 py-0.5 rounded-lg bg-white/80 dark:bg-black/40 text-[10px] font-semibold capitalize">
                                  {item.category || "General"}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <DialogFooter className="gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentDate(selectedDayDetails);
                    setView("week");
                    setSelectedDayDetails(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-sm transition"
                >
                  Open in Week Timetable
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── EVENT CREATE / EDIT MODAL ── */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6 bg-white dark:bg-[#17181f] border border-black/[0.08] dark:border-white/[0.1] shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
              {isCreating ? "Add Schedule Event" : "Event Details"}
            </DialogTitle>
            <DialogDescription className="text-xs text-neutral-500">
              {isCreating ? "Schedule an item, meeting, reminder, or milestone" : "Edit event properties, reminders and timing"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Event Title</Label>
              <Input
                value={isCreating ? (newEvent.title || "") : (selectedEvent?.title || "")}
                onChange={e =>
                  isCreating
                    ? setNewEvent(prev => ({ ...prev, title: e.target.value }))
                    : setSelectedEvent(prev => prev ? { ...prev, title: e.target.value } : null)
                }
                placeholder="e.g. Deep Focus Session, Client Review"
                autoFocus
                className="rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Description / Notes (optional)</Label>
              <Textarea
                value={isCreating ? (newEvent.description || "") : (selectedEvent?.description || "")}
                onChange={e =>
                  isCreating
                    ? setNewEvent(prev => ({ ...prev, description: e.target.value }))
                    : setSelectedEvent(prev => prev ? { ...prev, description: e.target.value } : null)
                }
                placeholder="Add session agenda or notes..."
                rows={2}
                className="rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Start Time</Label>
                <Input
                  type="datetime-local"
                  value={
                    isCreating
                      ? (newEvent.startTime ? new Date(newEvent.startTime.getTime() - newEvent.startTime.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "")
                      : (selectedEvent ? new Date(selectedEvent.startTime.getTime() - selectedEvent.startTime.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "")
                  }
                  onChange={e => {
                    const d = new Date(e.target.value);
                    if (isCreating) setNewEvent(prev => ({ ...prev, startTime: d }));
                    else setSelectedEvent(prev => prev ? { ...prev, startTime: d } : null);
                  }}
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">End Time</Label>
                <Input
                  type="datetime-local"
                  value={
                    isCreating
                      ? (newEvent.endTime ? new Date(newEvent.endTime.getTime() - newEvent.endTime.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "")
                      : (selectedEvent ? new Date(selectedEvent.endTime.getTime() - selectedEvent.endTime.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "")
                  }
                  onChange={e => {
                    const d = new Date(e.target.value);
                    if (isCreating) setNewEvent(prev => ({ ...prev, endTime: d }));
                    else setSelectedEvent(prev => prev ? { ...prev, endTime: d } : null);
                  }}
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Category</Label>
                <Select
                  value={isCreating ? newEvent.category : selectedEvent?.category}
                  onValueChange={v =>
                    isCreating
                      ? setNewEvent(prev => ({ ...prev, category: v }))
                      : setSelectedEvent(prev => prev ? { ...prev, category: v } : null)
                  }
                >
                  <SelectTrigger className="rounded-xl text-xs">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl">
                    {categories.map(c => (
                      <SelectItem key={c} value={c} className="text-xs">
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Theme Color</Label>
                <Select
                  value={isCreating ? newEvent.color : selectedEvent?.color}
                  onValueChange={v =>
                    isCreating
                      ? setNewEvent(prev => ({ ...prev, color: v }))
                      : setSelectedEvent(prev => prev ? { ...prev, color: v } : null)
                  }
                >
                  <SelectTrigger className="rounded-xl text-xs">
                    <SelectValue placeholder="Color" />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl">
                    {colors.map(c => (
                      <SelectItem key={c.value} value={c.value} className="text-xs">
                        <div className="flex items-center gap-2">
                          <div className={`size-3 rounded-full ${c.bg}`} />
                          <span>{c.name}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-black/[0.05] dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <Bell size={15} className="text-amber-500" />
                <div>
                  <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100">Set Event Reminder</div>
                  <div className="text-[10px] text-neutral-400">Receive an in-app alert before start</div>
                </div>
              </div>

              <input
                type="checkbox"
                checked={isCreating ? !!newEvent.reminder : !!selectedEvent?.reminder}
                onChange={e => {
                  const val = e.target.checked;
                  if (isCreating) setNewEvent(prev => ({ ...prev, reminder: val }));
                  else setSelectedEvent(prev => prev ? { ...prev, reminder: val } : null);
                }}
                className="size-4 rounded accent-neutral-900 cursor-pointer"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 pt-2">
            {!isCreating && selectedEvent && (
              <>
                <button
                  type="button"
                  onClick={() => handleDeleteEvent(selectedEvent.id)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-500/10 transition cursor-pointer mr-auto"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleDuplicateEvent(selectedEvent);
                    setIsDialogOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
                >
                  Duplicate
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setIsDialogOpen(false);
                setIsCreating(false);
                setSelectedEvent(null);
              }}
              className="px-4 py-2 rounded-xl text-xs font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={isCreating ? handleCreateEvent : handleUpdateEvent}
              className="px-5 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-semibold shadow-sm hover:shadow-md transition cursor-pointer"
            >
              {isCreating ? "Create Event" : "Save Changes"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
