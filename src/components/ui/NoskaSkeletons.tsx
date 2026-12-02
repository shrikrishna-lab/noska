import React from "react";
import { Skeleton } from "./skeleton";
import { cn } from "@/lib/utils";

/**
 * Monochrome, layout-matched skeletons and inline spinners.
 * Zero gradients, zero colour accents, and static grey blocks under prefers-reduced-motion.
 */

export function InlineSpinner({
  size = 14,
  className,
  label = "Loading",
}: {
  size?: number;
  className?: string;
  label?: string;
}) {
  return (
    <span
      role="status"
      aria-label={label}
      style={{ width: size, height: size }}
      className={cn(
        "inline-block shrink-0 rounded-full border-2 border-neutral-300 border-t-neutral-800 dark:border-neutral-700 dark:border-t-neutral-100 animate-spin motion-reduce:animate-none",
        className,
      )}
    />
  );
}

/** Paper-white marketing route skeleton matching Navbar + Hero so `/` never flashes blank white or dark. */
export function MarketingPageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      data-testid="marketing-page-skeleton"
      className="min-h-screen w-full bg-white text-[#17161B]"
    >
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <div className="h-5 w-20 rounded-md bg-neutral-200/80 animate-pulse motion-reduce:animate-none" />
        <div className="hidden md:flex items-center gap-6">
          <div className="h-3.5 w-14 rounded bg-neutral-200/80 animate-pulse motion-reduce:animate-none" />
          <div className="h-3.5 w-14 rounded bg-neutral-200/80 animate-pulse motion-reduce:animate-none" />
          <div className="h-3.5 w-14 rounded bg-neutral-200/80 animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="h-8 w-24 rounded-full bg-neutral-200/80 animate-pulse motion-reduce:animate-none" />
      </header>
      <main className="mx-auto max-w-6xl px-6 pt-16 pb-12 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
        <div className="space-y-5">
          <div className="h-12 w-4/5 rounded-xl bg-neutral-200/80 animate-pulse motion-reduce:animate-none" />
          <div className="h-12 w-3/5 rounded-xl bg-neutral-200/80 animate-pulse motion-reduce:animate-none" />
          <div className="h-4 w-full max-w-md rounded bg-neutral-200/70 animate-pulse motion-reduce:animate-none" />
          <div className="h-4 w-2/3 max-w-sm rounded bg-neutral-200/70 animate-pulse motion-reduce:animate-none" />
          <div className="flex gap-3 pt-2">
            <div className="h-11 w-36 rounded-full bg-neutral-200/85 animate-pulse motion-reduce:animate-none" />
            <div className="h-11 w-32 rounded-full bg-neutral-100 animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
        <div className="h-80 w-full rounded-2xl bg-neutral-100 border border-neutral-200/70 animate-pulse motion-reduce:animate-none" />
      </main>
    </div>
  );
}

/** Clean centered auth loader (never renders a fake workspace sidebar/topbar on /login). */
export function AuthRouteLoader({ hint }: { hint?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading sign-in"
      data-testid="auth-route-loader"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#FAF8F4] px-6 text-center text-[#17161B]"
    >
      <div className="flex items-center gap-2.5">
        <img
          src="/logo-256.webp?v=2"
          alt="Noska"
          className="h-7 w-7 rounded-lg object-contain"
        />
        <span className="text-sm font-semibold tracking-tight">Noska</span>
      </div>
      <div className="flex items-center gap-2 text-xs text-[#63605A]">
        <span
          className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#17161B]/20 border-t-[#17161B] motion-reduce:animate-none"
          aria-hidden="true"
        />
        <span>Preparing sign-in…</span>
      </div>
      {hint && (
        <p className="max-w-sm rounded-xl border border-[#E7E2D8] bg-white px-4 py-2.5 text-xs leading-relaxed text-[#63605A] shadow-xs">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Single full-app workspace boot skeleton (sidebar + topbar + editor area). */
export function WorkspaceShellSkeleton({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      role="status"
      aria-label="Loading workspace"
      data-testid="workspace-shell-skeleton"
      className={cn(
        "flex w-full bg-[var(--bg,#f8fafc)] text-[var(--text,#0f172a)]",
        fullScreen ? "fixed inset-0 z-50" : "flex-1 min-h-[420px]",
      )}
    >
      <aside className="hidden md:flex w-60 shrink-0 flex-col gap-3 border-r border-neutral-200/80 dark:border-neutral-800/80 p-4">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-7 w-7 rounded-lg shrink-0" />
          <Skeleton className="h-4 w-28" />
        </div>
        <Skeleton className="h-8 w-full rounded-lg mt-2" />
        <div className="mt-4 space-y-2">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-7 w-full rounded-md" />
          <Skeleton className="h-7 w-5/6 rounded-md" />
          <Skeleton className="h-7 w-4/5 rounded-md" />
          <Skeleton className="h-7 w-11/12 rounded-md" />
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-12 border-b border-neutral-200/80 dark:border-neutral-800/80 px-6 flex items-center justify-between">
          <Skeleton className="h-4 w-40" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-16 rounded-md" />
            <Skeleton className="h-7 w-7 rounded-full" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-3xl px-8 py-10 space-y-5">
          <Skeleton className="h-9 w-2/5 rounded-lg" />
          <div className="space-y-3 pt-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Home / Dashboard inner content skeleton (no duplicate sidebar). */
export function HomeDashboardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      data-testid="home-dashboard-skeleton"
      className="flex-1 w-full max-w-5xl mx-auto px-6 py-8 space-y-6"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-52 rounded-lg" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
        <Skeleton className="h-8 w-28 rounded-lg shrink-0" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-5 rounded-md" />
            </div>
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ))}
      </div>
      <div className="space-y-2.5 pt-2">
        <Skeleton className="h-3.5 w-28" />
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
            <Skeleton className="h-5 w-5 rounded shrink-0" />
            <Skeleton className="h-3.5 w-48" />
            <Skeleton className="h-3 w-16 ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Split-pane editor/view skeleton (no duplicate sidebar). */
export function SplitPaneContentSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading pane"
      data-testid="split-pane-skeleton"
      className="flex-1 w-full max-w-3xl mx-auto px-8 py-8 space-y-5"
    >
      <Skeleton className="h-8 w-1/2 rounded-lg" />
      <div className="space-y-2.5">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-3/4" />
      </div>
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}

/** 7-column month calendar skeleton. */
export function CalendarViewSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading calendar"
      data-testid="calendar-view-skeleton"
      className="flex-1 w-full max-w-6xl mx-auto px-6 py-6 space-y-4"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-7 w-40 rounded-lg" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-8 w-16 rounded-lg" />
          <Skeleton className="h-8 w-8 rounded-lg" />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={`hdr-${i}`} className="h-4 w-10 mx-auto" />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 35 }).map((_, i) => (
          <Skeleton key={`cell-${i}`} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

/** Daily / Journal view skeleton. */
export function DailyJournalSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading journal"
      data-testid="daily-journal-skeleton"
      className="flex-1 w-full max-w-3xl mx-auto px-6 py-8 space-y-6"
    >
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-56 rounded-lg" />
        </div>
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
      <Skeleton className="h-16 w-full rounded-2xl" />
      <div className="space-y-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-10/12" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-3/5" />
      </div>
    </div>
  );
}

/** Card-grid skeleton for Marketplace, Agents, Spaces, Creator views. */
export function CardsGridSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading grid"
      data-testid="cards-grid-skeleton"
      className="flex-1 w-full max-w-6xl mx-auto px-6 py-6 space-y-5"
    >
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-7 w-44 rounded-lg" />
        <Skeleton className="h-9 w-64 max-w-full rounded-xl" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/40 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
            <div className="flex items-center justify-between pt-1">
              <Skeleton className="h-5 w-16 rounded-md" />
              <Skeleton className="h-7 w-20 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NotificationsSettingsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading notification settings"
      data-testid="notifications-settings-skeleton"
      className="space-y-4"
    >
      {[0, 1, 2].map((card) => (
        <div
          key={card}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 px-4 py-3 space-y-3"
        >
          <Skeleton className="h-3 w-24" />
          {[0, 1].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 py-1.5">
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-3.5 w-36" />
                <Skeleton className="h-3 w-56 max-w-full" />
              </div>
              <Skeleton className="h-5 w-9 rounded-full shrink-0" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Modal-shaped skeleton matching SettingsModal (left nav + right settings panel). */
export function SettingsModalSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading settings"
      data-testid="settings-modal-skeleton"
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
    >
      <div className="flex h-[560px] max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface,#ffffff)] shadow-2xl">
        <div className="hidden sm:flex w-52 shrink-0 flex-col gap-2 border-r border-[var(--border)] p-4">
          <Skeleton className="h-4 w-20 mb-2" />
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full rounded-lg" />
          ))}
        </div>
        <div className="flex-1 p-6 overflow-hidden space-y-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-32 rounded-lg" />
            <Skeleton className="h-7 w-7 rounded-lg" />
          </div>
          <NotificationsSettingsSkeleton />
        </div>
      </div>
    </div>
  );
}

export function NotificationInboxSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading notifications"
      data-testid="notification-inbox-skeleton"
      className="space-y-2.5 py-2"
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/40 p-3.5"
        >
          <Skeleton className="h-8 w-8 rounded-full shrink-0" />
          <div className="flex-1 space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-3.5 w-44" />
              <Skeleton className="h-3 w-12" />
            </div>
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PagesListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading items"
      data-testid="pages-list-skeleton"
      className="space-y-2.5 py-2"
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]/40 px-4 py-3"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Skeleton className="h-7 w-7 rounded-lg shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-6 w-16 rounded-md shrink-0" />
        </div>
      ))}
    </div>
  );
}
