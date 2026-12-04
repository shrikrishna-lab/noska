import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  Link2,
  ListChecks,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Users,
  Video,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";

export interface MeetingSchedulerDetails {
  startDate: Date | null;
  endDate: Date | null;
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  meetingTitle?: string;
  description?: string;
  locationType?: "google_meet" | "zoom" | "in_person" | "noska_room" | string;
  meetingUrl?: string;
  attendees?: string[];
  agenda?: string[];
  timezone?: string;
  aiNotes: boolean;
  sendInvites?: boolean;
  syncGoogleCalendar?: boolean;
}

export interface MeetingSchedulerProps {
  title?: string;
  description?: string;
  hostName?: string;
  scheduleButtonText?: string;
  cancelButtonText?: string;
  initialStartDate?: Date;
  initialEndDate?: Date;
  isGoogleCalendarConnected?: boolean;
  existingMeetings?: Array<{
    id: string;
    title: string;
    startTime: string;
    durationMinutes?: number;
  }>;
  onSchedule: (details: MeetingSchedulerDetails) => void | Promise<void>;
  onCancel: () => void;
}

const TIME_SLOTS = [
  "8:00 AM", "8:30 AM",
  "9:00 AM", "9:30 AM",
  "10:00 AM", "10:30 AM",
  "11:00 AM", "11:30 AM",
  "12:00 PM", "12:30 PM",
  "1:00 PM", "1:30 PM",
  "2:00 PM", "2:30 PM",
  "3:00 PM", "3:30 PM",
  "4:00 PM", "4:30 PM",
  "5:00 PM", "5:30 PM",
  "6:00 PM", "6:30 PM",
];

const DURATION_OPTIONS = [15, 30, 45, 60, 90] as const;

const PLATFORM_OPTIONS = [
  { id: "google_meet", label: "Google Meet", icon: Video },
  { id: "zoom", label: "Zoom", icon: Video },
  { id: "noska_room", label: "Noska Room", icon: Video },
  { id: "in_person", label: "In Person", icon: MapPin },
] as const;

const COMMON_TIMEZONES = [
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Australia/Sydney",
  "UTC",
];

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isBeforeDay(a: Date, b: Date): boolean {
  const da = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const db = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return da < db;
}

function parseTime12hToMinutes(label: string): number {
  const match = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return 9 * 60;
  let hours = Number(match[1]);
  const mins = Number(match[2]);
  const period = match[3].toUpperCase();
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + mins;
}

function formatMinutesTo12h(totalMinutes: number): string {
  const normalized = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${period}`;
}

function formatSlotLabel(label12h: string, use24h: boolean): string {
  if (!use24h) return label12h.toLowerCase().replace(" ", "");
  const total = parseTime12hToMinutes(label12h);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export const MeetingScheduler: React.FC<MeetingSchedulerProps> = ({
  hostName = "Noska Workspace",
  scheduleButtonText = "Confirm",
  cancelButtonText = "Cancel",
  initialStartDate,
  isGoogleCalendarConnected = false,
  existingMeetings = [],
  onSchedule,
  onCancel,
}) => {
  const today = useMemo(() => new Date(), []);
  const detectedTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
    } catch {
      return "America/New_York";
    }
  }, []);

  const timezoneOptions = useMemo(() => {
    return COMMON_TIMEZONES.includes(detectedTz)
      ? COMMON_TIMEZONES
      : [detectedTz, ...COMMON_TIMEZONES];
  }, [detectedTz]);

  const [currentMonth, setCurrentMonth] = useState(
    startOfMonth(initialStartDate || today)
  );
  const [selectedDate, setSelectedDate] = useState<Date>(initialStartDate || today);
  const [startTime, setStartTime] = useState("9:00 AM");
  const [customTimeInput, setCustomTimeInput] = useState("09:00");
  const [showCustomTime, setShowCustomTime] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [use24h, setUse24h] = useState(false);

  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingDescription, setMeetingDescription] = useState("");
  const [locationType, setLocationType] =
    useState<(typeof PLATFORM_OPTIONS)[number]["id"]>("google_meet");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [showMeetingUrlInput, setShowMeetingUrlInput] = useState(false);
  const [timezone, setTimezone] = useState(detectedTz);

  // Guests & Invite management
  const [showGuestInput, setShowGuestInput] = useState(false);
  const [attendeeDraft, setAttendeeDraft] = useState("");
  const [attendeeError, setAttendeeError] = useState<string | null>(null);
  const [attendees, setAttendees] = useState<string[]>([]);
  const [sendInvites, setSendInvites] = useState(true);

  // Agenda items
  const [showAgendaInput, setShowAgendaInput] = useState(false);
  const [agendaDraft, setAgendaDraft] = useState("");
  const [agenda, setAgenda] = useState<string[]>([]);

  // AI & Calendar sync
  const [aiNotes, setAiNotes] = useState(true);
  const [syncGoogleCalendar, setSyncGoogleCalendar] = useState(isGoogleCalendarConnected);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Custom popover state (replaces native OS <select>)
  const [openMenu, setOpenMenu] = useState<"duration" | "platform" | "timezone" | null>(null);
  const leftColRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSyncGoogleCalendar(isGoogleCalendarConnected);
  }, [isGoogleCalendarConnected]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (leftColRef.current && !leftColRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const calendarCells = useMemo(() => {
    const first = startOfMonth(currentMonth);
    const last = endOfMonth(currentMonth);
    const leadingBlanks = first.getDay();
    const cells: Array<Date | null> = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push(null);
    for (let day = 1; day <= last.getDate(); day++) {
      cells.push(new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day));
    }
    return cells;
  }, [currentMonth]);

  const endTime = useMemo(() => {
    const startMins = parseTime12hToMinutes(startTime);
    return formatMinutesTo12h(startMins + durationMinutes);
  }, [startTime, durationMinutes]);

  const meetingsByDayKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of existingMeetings) {
      const d = new Date(m.startTime);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [existingMeetings]);

  const selectedDayBookedSlots = useMemo(() => {
    const booked = new Set<string>();
    for (const m of existingMeetings) {
      const d = new Date(m.startTime);
      if (Number.isNaN(d.getTime()) || !isSameDay(d, selectedDate)) continue;
      const label = formatMinutesTo12h(d.getHours() * 60 + d.getMinutes());
      booked.add(label);
    }
    return booked;
  }, [existingMeetings, selectedDate]);

  const handleAddAttendee = () => {
    const trimmed = attendeeDraft.trim().toLowerCase();
    if (!trimmed) return;
    if (!isValidEmail(trimmed)) {
      setAttendeeError("Enter a valid email address");
      return;
    }
    if (attendees.includes(trimmed)) {
      setAttendeeError("Guest already added");
      return;
    }
    setAttendeeError(null);
    setAttendees((prev) => [...prev, trimmed]);
    setAttendeeDraft("");
  };

  const handleAddAgendaItem = () => {
    const trimmed = agendaDraft.trim();
    if (!trimmed) return;
    setAgenda((prev) => [...prev, trimmed]);
    setAgendaDraft("");
  };

  const applyCustomTime = () => {
    const [hStr, mStr] = customTimeInput.split(":");
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return;
    setStartTime(formatMinutesTo12h(h * 60 + m));
    setShowCustomTime(false);
  };

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      const startMins = parseTime12hToMinutes(startTime);
      const start = new Date(selectedDate);
      start.setHours(Math.floor(startMins / 60), startMins % 60, 0, 0);
      const end = new Date(start.getTime() + durationMinutes * 60_000);

      await onSchedule({
        startDate: start,
        endDate: end,
        startTime,
        endTime,
        durationMinutes,
        meetingTitle: meetingTitle.trim() || "Design Workshop",
        description: meetingDescription.trim(),
        locationType,
        meetingUrl: meetingUrl.trim(),
        attendees,
        agenda,
        timezone,
        aiNotes,
        sendInvites: attendees.length > 0 && sendInvites,
        syncGoogleCalendar: isGoogleCalendarConnected && syncGoogleCalendar,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const monthName = currentMonth.toLocaleDateString(undefined, { month: "short" });
  const yearNum = currentMonth.getFullYear();
  const selectedDayLabel = selectedDate.toLocaleDateString(undefined, {
    weekday: "short",
    day: "2-digit",
  });

  const activePlatform =
    PLATFORM_OPTIONS.find((p) => p.id === locationType) || PLATFORM_OPTIONS[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="w-full rounded-2xl border border-[var(--border)] bg-[var(--panel)]/35 overflow-visible"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr_256px] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]">
        {/* Left Sidebar: Cal.com Minimal Metadata + Custom Popovers + Plus Actions */}
        <div ref={leftColRef} className="p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            {/* Host */}
            <div className="flex items-center gap-2.5">
              <div className="h-6 w-6 rounded-lg bg-[var(--text)] text-[var(--bg)] text-[10px] font-semibold flex items-center justify-center shrink-0">
                {hostName.slice(0, 2).toUpperCase()}
              </div>
              <span className="text-xs font-medium text-[var(--secondary)] truncate">
                {hostName}
              </span>
            </div>

            {/* Editable Title & Description */}
            <div className="space-y-1.5">
              <div className="group flex items-center gap-1.5 rounded-xl border border-transparent hover:border-[var(--border)] focus-within:border-[var(--text)] focus-within:bg-[var(--surface)] px-2 -mx-2 py-1 transition-colors">
                <input
                  type="text"
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  placeholder="Design Workshop"
                  className="w-full bg-transparent text-base font-semibold tracking-tight text-[var(--text)] placeholder:text-[var(--muted)] outline-none"
                />
                <Pencil className="w-3 h-3 text-[var(--muted)] opacity-0 group-hover:opacity-70 group-focus-within:opacity-100 transition-opacity shrink-0" />
              </div>
              <textarea
                rows={2}
                value={meetingDescription}
                onChange={(e) => setMeetingDescription(e.target.value)}
                placeholder="Add a short description or context..."
                className="w-full resize-none bg-transparent text-xs leading-relaxed text-[var(--secondary)] placeholder:text-[var(--muted)]/80 outline-none rounded-xl border border-transparent focus:border-[var(--border)] focus:bg-[var(--surface)] px-2 -mx-2 py-1.5 transition-colors"
              />
            </div>

            {/* Custom Popover Metadata Rows */}
            <div className="space-y-1 pt-1">
              {/* Duration Custom Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === "duration" ? null : "duration")}
                  className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 -mx-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Clock className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                    <span className="tabular-nums">{durationMinutes} mins</span>
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)]" />
                </button>
                <AnimatePresence>
                  {openMenu === "duration" && (
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.14 }}
                      className="absolute left-0 top-full mt-1 z-50 w-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg p-1"
                    >
                      {DURATION_OPTIONS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setDurationMinutes(m);
                            setOpenMenu(null);
                          }}
                          className={cn(
                            "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                            durationMinutes === m
                              ? "bg-[var(--panel)] text-[var(--text)] font-semibold"
                              : "text-[var(--secondary)] hover:bg-[var(--panel)]/60 hover:text-[var(--text)]"
                          )}
                        >
                          <span className="tabular-nums">{m} mins</span>
                          {durationMinutes === m && <Check className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Platform Custom Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === "platform" ? null : "platform")}
                  className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 -mx-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="h-4 w-4 rounded-md bg-[var(--text)] text-[var(--bg)] flex items-center justify-center shrink-0">
                      <activePlatform.icon className="w-2.5 h-2.5" />
                    </span>
                    <span>{activePlatform.label}</span>
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)]" />
                </button>
                <AnimatePresence>
                  {openMenu === "platform" && (
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.14 }}
                      className="absolute left-0 top-full mt-1 z-50 w-48 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg p-1"
                    >
                      {PLATFORM_OPTIONS.map((p) => {
                        const Icon = p.icon;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setLocationType(p.id);
                              setOpenMenu(null);
                            }}
                            className={cn(
                              "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                              locationType === p.id
                                ? "bg-[var(--panel)] text-[var(--text)] font-semibold"
                                : "text-[var(--secondary)] hover:bg-[var(--panel)]/60 hover:text-[var(--text)]"
                            )}
                          >
                            <span className="flex items-center gap-2">
                              <Icon className="w-3.5 h-3.5 text-[var(--muted)]" />
                              <span>{p.label}</span>
                            </span>
                            {locationType === p.id && <Check className="w-3.5 h-3.5" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Timezone Custom Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === "timezone" ? null : "timezone")}
                  className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 -mx-2.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Globe className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                    <span className="truncate">{timezone}</span>
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                </button>
                <AnimatePresence>
                  {openMenu === "timezone" && (
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.14 }}
                      className="absolute left-0 top-full mt-1 z-50 w-56 max-h-52 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg p-1"
                    >
                      {timezoneOptions.map((tz) => (
                        <button
                          key={tz}
                          type="button"
                          onClick={() => {
                            setTimezone(tz);
                            setOpenMenu(null);
                          }}
                          className={cn(
                            "w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                            timezone === tz
                              ? "bg-[var(--panel)] text-[var(--text)] font-semibold"
                              : "text-[var(--secondary)] hover:bg-[var(--panel)]/60 hover:text-[var(--text)]"
                          )}
                        >
                          <span className="truncate">{tz}</span>
                          {timezone === tz && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Plus (+) Action Buttons: Guests, Agenda, Meeting Link */}
            <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowGuestInput((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    showGuestInput || attendees.length > 0
                      ? "border-[var(--text)]/40 bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                      : "border-[var(--border)] bg-[var(--surface)]/70 text-[var(--secondary)] hover:text-[var(--text)]"
                  )}
                >
                  <Plus className="w-3 h-3" />
                  <span>Guest{attendees.length > 0 ? ` (${attendees.length})` : ""}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAgendaInput((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    showAgendaInput || agenda.length > 0
                      ? "border-[var(--text)]/40 bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                      : "border-[var(--border)] bg-[var(--surface)]/70 text-[var(--secondary)] hover:text-[var(--text)]"
                  )}
                >
                  <Plus className="w-3 h-3" />
                  <span>Agenda{agenda.length > 0 ? ` (${agenda.length})` : ""}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMeetingUrlInput((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    showMeetingUrlInput || meetingUrl
                      ? "border-[var(--text)]/40 bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                      : "border-[var(--border)] bg-[var(--surface)]/70 text-[var(--secondary)] hover:text-[var(--text)]"
                  )}
                >
                  <Plus className="w-3 h-3" />
                  <span>Link</span>
                </button>
              </div>

              {/* Guest Email Invite Manager */}
              {(showGuestInput || attendees.length > 0) && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/40 p-2.5 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                    <input
                      type="email"
                      value={attendeeDraft}
                      onChange={(e) => {
                        setAttendeeDraft(e.target.value);
                        if (attendeeError) setAttendeeError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddAttendee();
                        }
                      }}
                      placeholder="guest@company.com"
                      className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddAttendee}
                      className="h-6 w-6 rounded-md bg-[var(--text)] text-[var(--bg)] flex items-center justify-center hover:opacity-90 cursor-pointer shrink-0"
                      title="Add guest"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {attendeeError && (
                    <p className="text-[10.5px] text-[var(--danger)]">{attendeeError}</p>
                  )}
                  {attendees.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1">
                        {attendees.map((att) => (
                          <span
                            key={att}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[11px] text-[var(--text)]"
                          >
                            <span className="truncate max-w-[140px]">{att}</span>
                            <button
                              type="button"
                              onClick={() => setAttendees((prev) => prev.filter((a) => a !== att))}
                              className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                      <label className="flex items-center justify-between text-[11px] text-[var(--secondary)] pt-1 border-t border-[var(--border)]/60 cursor-pointer">
                        <span className="flex items-center gap-1.5">
                          <Mail className="w-3 h-3 text-[var(--muted)]" />
                          <span>Send email invites</span>
                        </span>
                        <Switch checked={sendInvites} onCheckedChange={setSendInvites} />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Agenda Builder */}
              {(showAgendaInput || agenda.length > 0) && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/40 p-2.5 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <ListChecks className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                    <input
                      type="text"
                      value={agendaDraft}
                      onChange={(e) => setAgendaDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddAgendaItem();
                        }
                      }}
                      placeholder="Add talking point..."
                      className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddAgendaItem}
                      className="h-6 w-6 rounded-md bg-[var(--text)] text-[var(--bg)] flex items-center justify-center hover:opacity-90 cursor-pointer shrink-0"
                      title="Add agenda item"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {agenda.length > 0 && (
                    <ul className="space-y-1">
                      {agenda.map((item, i) => (
                        <li
                          key={`${item}-${i}`}
                          className="flex items-center justify-between gap-2 text-[11px] text-[var(--text)] bg-[var(--bg)] border border-[var(--border)] rounded-lg px-2 py-1"
                        >
                          <span className="truncate">{item}</span>
                          <button
                            type="button"
                            onClick={() => setAgenda((prev) => prev.filter((_, idx) => idx !== i))}
                            className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Meeting Link Input */}
              {(showMeetingUrlInput || meetingUrl) && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/40 px-2.5 py-1.5 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                  <input
                    type="url"
                    value={meetingUrl}
                    onChange={(e) => setMeetingUrl(e.target.value)}
                    placeholder="https://meet.google.com/..."
                    className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none"
                  />
                  {meetingUrl && (
                    <button
                      type="button"
                      onClick={() => setMeetingUrl("")}
                      className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Toggles: AI Note Taker & Google Calendar Push */}
          <div className="space-y-2.5 pt-3 border-t border-[var(--border)]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[12px] font-medium text-[var(--secondary)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>AI Note Taker (Wispr Flow)</span>
              </span>
              <Switch checked={aiNotes} onCheckedChange={setAiNotes} />
            </div>
            {isGoogleCalendarConnected && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[12px] font-medium text-[var(--secondary)]">
                  <Calendar className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Push to Google Calendar</span>
                </span>
                <Switch checked={syncGoogleCalendar} onCheckedChange={setSyncGoogleCalendar} />
              </div>
            )}
          </div>
        </div>

        {/* Center Column: Cal.com Clean Month Grid */}
        <div className="p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5 px-1">
            <h3 className="text-sm tracking-tight">
              <span className="font-semibold text-[var(--text)]">{monthName}</span>{" "}
              <span className="font-normal text-[var(--muted)] tabular-nums">{yearNum}</span>
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))
                }
                className="h-7 w-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))
                }
                className="h-7 w-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 mb-2">
            {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
              <div
                key={d}
                className="text-center text-[10.5px] font-semibold tracking-wider text-[var(--muted)] py-1"
              >
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarCells.map((day, idx) => {
              if (!day) {
                return <div key={`blank-${idx}`} className="h-11" />;
              }
              const selected = isSameDay(day, selectedDate);
              const isToday = isSameDay(day, today);
              const isPast = isBeforeDay(day, today);
              const dayKey = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`;
              const hasEvents = (meetingsByDayKey.get(dayKey) || 0) > 0;

              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => setSelectedDate(day)}
                  className={cn(
                    "relative h-11 rounded-xl flex flex-col items-center justify-center text-xs font-medium tabular-nums transition-colors cursor-pointer",
                    selected
                      ? "bg-[var(--text)] text-[var(--bg)] font-semibold shadow-2xs"
                      : isPast
                        ? "bg-transparent text-[var(--muted)]/50 hover:bg-[var(--surface)]/60"
                        : "bg-[var(--surface)]/80 border border-[var(--border)]/60 text-[var(--text)] hover:bg-[var(--surface)] hover:border-[var(--border)]"
                  )}
                >
                  <span>{day.getDate()}</span>
                  {(isToday || hasEvents) && (
                    <span
                      className={cn(
                        "mt-0.5 h-1 w-1 rounded-full",
                        selected
                          ? "bg-[var(--bg)]"
                          : isToday
                            ? "bg-[var(--text)]"
                            : "bg-[var(--accent)]"
                      )}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Clean Time Slots + Custom Time (+) + Confirm */}
        <div className="p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text)]">
                {selectedDayLabel}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowCustomTime((v) => !v)}
                  className="h-7 w-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                  title="Custom start time"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <div className="inline-flex h-7 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setUse24h(false)}
                    className={cn(
                      "px-2 py-0.5 rounded-lg transition-colors cursor-pointer",
                      !use24h
                        ? "bg-[var(--panel)] text-[var(--text)] font-semibold"
                        : "text-[var(--muted)]"
                    )}
                  >
                    12h
                  </button>
                  <button
                    type="button"
                    onClick={() => setUse24h(true)}
                    className={cn(
                      "px-2 py-0.5 rounded-lg transition-colors cursor-pointer",
                      use24h
                        ? "bg-[var(--panel)] text-[var(--text)] font-semibold"
                        : "text-[var(--muted)]"
                    )}
                  >
                    24h
                  </button>
                </div>
              </div>
            </div>

            {showCustomTime && (
              <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5">
                <input
                  type="time"
                  value={customTimeInput}
                  onChange={(e) => setCustomTimeInput(e.target.value)}
                  className="flex-1 bg-transparent text-xs text-[var(--text)] outline-none"
                />
                <button
                  type="button"
                  onClick={applyCustomTime}
                  className="px-2.5 py-1 rounded-lg bg-[var(--text)] text-[var(--bg)] text-[11px] font-semibold cursor-pointer"
                >
                  Set
                </button>
              </div>
            )}

            <div className="space-y-1.5 max-h-[290px] overflow-y-auto pr-1 [scrollbar-width:thin]">
              {TIME_SLOTS.map((slot) => {
                const active = startTime === slot;
                const isBooked = selectedDayBookedSlots.has(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setStartTime(slot)}
                    className={cn(
                      "w-full py-2 px-3 rounded-xl border text-xs font-medium tabular-nums transition-colors cursor-pointer flex items-center justify-center gap-2",
                      active
                        ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold shadow-2xs"
                        : "bg-[var(--surface)] text-[var(--text)] border-[var(--border)] hover:border-[var(--text)]/40",
                      isBooked && !active && "opacity-60"
                    )}
                    title={isBooked ? "Existing meeting scheduled at this time" : undefined}
                  >
                    {isBooked && (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full shrink-0",
                          active ? "bg-[var(--bg)]" : "bg-amber-500"
                        )}
                      />
                    )}
                    <span>{formatSlotLabel(slot, use24h)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[var(--border)]">
            <p className="text-[11px] text-[var(--muted)] text-center tabular-nums">
              {selectedDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ·{" "}
              {formatSlotLabel(startTime, use24h)} – {formatSlotLabel(endTime, use24h)}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onCancel}
                disabled={isSubmitting}
                className="py-2 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--secondary)] hover:text-[var(--text)] transition-colors cursor-pointer disabled:opacity-50"
              >
                {cancelButtonText}
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isSubmitting}
                className="py-2 px-3 rounded-xl bg-[var(--text)] text-[var(--bg)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? "Saving..." : scheduleButtonText}
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
