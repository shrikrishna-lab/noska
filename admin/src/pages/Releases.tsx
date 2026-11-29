import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Rocket, RefreshCw, ExternalLink, CheckCircle2, XCircle, Loader2, Clock,
  FileCode2, Tag, PackageOpen, AlertTriangle, ShieldCheck, Sparkles,
  Zap, Wrench, AlertOctagon, Lightbulb, Trash2, RotateCcw, Globe, Eye, X, CheckCircle2 as PassIcon, AlertTriangle as WarnIcon, XCircle as FailIcon, HelpCircle as UnknownIcon, ShieldCheck as PreIcon,
  GitBranch as GitBranchIcon,
  Smartphone, Copy, Link2, Search, ChevronDown, ChevronUp, Download, Monitor, Laptop, Terminal, Check, Plus, ArrowUp,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, CartesianGrid,
} from "recharts";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import { releaseApi } from "@/lib/monitoring/api";
import { MarkdownBody } from "@/components/ui/MarkdownLite";
import type { GitHubRun, GitHubRelease, WhatsNew, PreflightCheck } from "@/lib/monitoring/api";

const RUN_STATUS: Record<string, { label: string; badge: string; icon: typeof Clock }> = {
  queued: { label: "Queued", badge: "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300", icon: Clock },
  in_progress: { label: "Building", badge: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400", icon: Loader2 },
  completed: { label: "Done", badge: "", icon: CheckCircle2 },
};

const CONCLUSION: Record<string, { label: string; badge: string }> = {
  success: { label: "Success", badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400" },
  failure: { label: "Failed", badge: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" },
  cancelled: { label: "Cancelled", badge: "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300" },
  timed_out: { label: "Timed out", badge: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" },
};

function bumpVersion(v: string, part: "major" | "minor" | "patch"): string {
  const [ma, mi, pa] = v.split("-")[0].split(".").map(Number);
  if (part === "major") return `${(ma || 0) + 1}.0.0`;
  if (part === "minor") return `${ma || 0}.${(mi || 0) + 1}.0`;
  return `${ma || 0}.${mi || 0}.${(pa || 0) + 1}`;
}

// --- Release-note privacy sanitization -------------------------------------
// Notes can end up in the PUBLIC releases repo, so everything derived from
// commit messages is scrubbed: no emails, no token/key shapes, no env-var
// names, no repo paths, no private hostnames, no code URLs.

const REDACT_PATTERNS: RegExp[] = [
  /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g,                                  // emails
  /\b(?:ghp|gho|ghu|ghs|ghr|github_pat|sbp|sk|pk)[-_][A-Za-z0-9_]{8,}\b/g, // token shapes
  /\b[A-Z][A-Z0-9_]{3,}_(?:KEY|TOKEN|SECRET|PASSWORD|DSN)\b/g,      // ENV_SECRET names
  /\b(?:service_role|anon[\s-]?key|jwt|jwks|minisign|signing[\s-]?key)\b/gi,
  /\bhttps?:\/\/\S+/g,                                              // URLs
  /\b[\w.-]+(?:\/[\w.-]+)+\.(?:ts|tsx|js|jsx|json|toml|sql|ya?ml|py|md)\b/g, // repo paths
  /\bshrikrishna[\w-]*\b|\bnot-krrish\b|\bkrishnahandibag\w*\b/gi,  // private identities
  /\b(?:edge function|gateway|admin panel|admin api|oauth config)\b/gi, // internal plumbing terms
];

// A commit is excluded from public notes when it is about internals:
// secrets/credentials, the admin panel, release/build engineering, CI/CD,
// backend infrastructure, or vendor tooling. Users don't act on these and
// they leak how the product is operated.
const INTERNAL_COMMIT =
  /\b(?:secret|credential|password|api[\s-]?key|token|env var|environment variable|\.env|service role|signing|webhook secret|admin|tauri(?:-action)?|workflow|github actions?|pipeline|infra(?:structure)?|deploy(?:ment|ed|ing|s)?|edge function|gateway|backend|server-?side|monitoring|sentry|posthog|supabase|vercel|notariz\w*|draft release|staging|jwt)\b/i;
// Infra scopes (e.g. "fix(release):", "chore(ci):") are internal by definition.
const INTERNAL_SCOPE = /^\w+\((?:release|ci|cd|build|infra|deploy|ops|admin|internal)\)/i;

function sanitizeLine(text: string): string {
  let s = text;
  for (const p of REDACT_PATTERNS) s = s.replace(p, "…");
  return s
    .replace(/\s*[…,;:-]\s*(?=[…,;:-])/g, " ") // collapse repeated redactions
    .replace(/\s{2,}/g, " ")
    .replace(/[\s(]*(?:—|,|;)?[\s)*]*$/g, "")
    .trim();
}

// --- Note generation ---------------------------------------------------------

// Humanize a conventional-commit subject: "feat(desktop): add banner" ->
// { group: "Desktop", text: "Add banner" }. No invention — only the real
// subject text, de-prefixed and capitalized.
function humanizeCommit(message: string): { group: string; text: string } {
  const m = message.match(/^(feat|fix|chore|docs|refactor|perf|test|build|ci|style|revert)(\(([^)]*)\))?(!)?:\s*(.*)$/);
  if (!m) return { group: "General", text: message };
  const scope = m[3];
  const raw = m[5].trim();
  const text = raw.charAt(0).toUpperCase() + raw.slice(1);
  const ACRONYMS: Record<string, string> = { ai: "AI", ui: "UI", ci: "CI", api: "API" };
  if (!scope) return { group: "General", text };
  const base = scope.split(/[/|,]/)[0].replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return { group: ACRONYMS[base.toLowerCase()] ?? base, text };
}

// Compose professional, public-safe release notes from real commits.
function generateNotes(data: WhatsNew, version: string): string {
  // Public-safe bullets: internal-topic commits are dropped, the rest are
  // redacted (emails/tokens/paths/URLs/identities) before display.
  const safeCommits = data.commits
    .filter((c) => !INTERNAL_COMMIT.test(c.message) && !INTERNAL_SCOPE.test(c.message))
    .map((c) => ({ ...c, ...humanizeCommit(c.message) }))
    .map((c) => ({ ...c, text: sanitizeLine(c.text) }))
    .filter((c) => c.text.replace(/[^a-zA-Z0-9]/g, "").length >= 4);

  const feats = safeCommits.filter((c) => c.type === "feat");
  const fixes = safeCommits.filter((c) => c.type === "fix");
  const chores = safeCommits.filter((c) => c.type === "other");
  const breaking = safeCommits.filter((c) => c.breaking);

  const lines: string[] = [];
  lines.push(`# Noska Desktop v${version}`);
  lines.push("");
  if (data.counts.total > 0) {
    const summary = breaking.length > 0
      ? `A significant release with major changes, ${feats.length} new feature${feats.length === 1 ? "" : "s"} and ${fixes.length} improvement${fixes.length === 1 ? "" : "s"}.`
      : feats.length > 0
        ? `A feature release bringing ${feats.length} new capabilit${feats.length === 1 ? "y" : "ies"} and ${fixes.length} improvement${fixes.length === 1 ? "" : "s"}.`
        : `A maintenance release focused on ${fixes.length} fix${fixes.length === 1 ? "" : "es"} and stability.`;
    lines.push(`> ${summary} Existing installs update automatically.`);
    lines.push("");
  }

  const section = (title: string, emoji: string, items: typeof safeCommits) => {
    if (items.length === 0) return;
    lines.push(`## ${emoji} ${title}`);
    lines.push("");
    // Group by area, then merge each area's related commits into one story
    // bullet — several small commits for the same feature read better as a
    // single coherent line. Subjects stay verbatim; nothing is invented.
    const byGroup = new Map<string, typeof safeCommits>();
    for (const c of items) {
      const arr = byGroup.get(c.group) ?? [];
      arr.push(c);
      byGroup.set(c.group, arr);
    }
    const ordered = [...byGroup.entries()].sort((a, b) => b[1].length - a[1].length);
    for (const [group, itemsInGroup] of ordered) {
      const seen = new Set<string>();
      const parts: string[] = [];
      for (const item of itemsInGroup) {
        const normalized = item.text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (seen.has(normalized)) continue; // near-duplicate rewording
        seen.add(normalized);
        parts.push(item.text.charAt(0).toLowerCase() + item.text.slice(1));
      }
      const body = parts.slice(0, 4).join("; ");
      const extra = parts.length > 4 ? ` (+${parts.length - 4} more)` : "";
      lines.push(`- ${group === "General" ? "" : `**${group}** — `}${body}${extra}`);
    }
    lines.push("");
  };

  section("New", "✨", feats);
  section("Fixed", "🛠", fixes);
  section("Maintenance", "🧹", chores);

  if (breaking.length > 0) {
    lines.push(`## ⚠️ Breaking changes`);
    lines.push("");
    for (const c of breaking) lines.push(`- ${c.text}`);
    lines.push("");
  }

  lines.push(`## 📦 Install & Update`);
  lines.push("");
  lines.push("- **Already using Noska?** The app updates itself in the background — restart when prompted.");
  lines.push("- **Fresh install:** grab the latest installer from the [releases page](https://github.com/shrikrishna-lab/noska-desktop-releases/releases/latest) (Windows, macOS — Apple Silicon & Intel, Linux).");
  lines.push("");

  if (data.baseTag) {
    lines.push("---");
    const scope = data.truncated
      ? `${data.totalCommits} commits since \`${data.baseTag}\` (highlights from the ${data.counts.total} most recent)`
      : `${data.counts.total} commit${data.counts.total === 1 ? "" : "s"} since \`${data.baseTag}\``;
    lines.push(`_Full changelog: ${scope}._`);
  }
  return lines.join("\n").trim();
}

function NextReleaseCard({ data }: { data: WhatsNew }) {
  const groups = [
    { key: "feat", label: "Features", icon: Sparkles, color: "text-violet-500", commits: data.commits.filter((c) => c.type === "feat") },
    { key: "fix", label: "Fixes", icon: Zap, color: "text-emerald-500", commits: data.commits.filter((c) => c.type === "fix") },
    { key: "other", label: "Chores & Other", icon: Wrench, color: "text-muted-foreground", commits: data.commits.filter((c) => c.type === "other") },
  ];
  const breaking = data.commits.filter((c) => c.breaking);
  const KIND_BADGE: Record<string, string> = {
    major: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
    minor: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400",
    patch: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm font-medium">Next Release — What's in it</CardTitle>
        {data.suggested ? (
          <div className="flex items-center gap-2">
            <Badge className={KIND_BADGE[data.suggested.kind]}>{data.suggested.kind} bump</Badge>
            <span className="font-mono text-sm font-semibold">v{data.suggested.version}</span>
          </div>
        ) : (
          <Badge variant="secondary">nothing to release</Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          {data.baseTag
            ? `${data.truncated ? `${data.totalCommits} commits since ${data.baseTag} — showing the ${data.counts.total} most recent` : `${data.counts.total} commit${data.counts.total === 1 ? "" : "s"} since ${data.baseTag}`} (${data.counts.breaking} breaking · ${data.counts.feat} feat · ${data.counts.fix} fix · ${data.counts.other} other)${data.suggested ? ` — ${data.suggested.reason}` : ""}`
            : "No desktop tags yet — this will be the first tagged release."}
        </p>

        {breaking.length > 0 && (
          <div className="rounded-lg border border-border border-l-4 border-l-red-500 bg-red-500/5 px-3 py-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
              <AlertOctagon className="h-3.5 w-3.5" /> Breaking changes ({breaking.length})
            </p>
            {breaking.map((c) => (
              <div key={c.sha} className="mt-1 flex items-baseline gap-2 text-xs">
                <span className="shrink-0 font-mono text-muted-foreground">{c.sha}</span>
                <span className="min-w-0 flex-1 truncate text-foreground">{c.message}</span>
              </div>
            ))}
          </div>
        )}

        {data.counts.total === 0 ? (
          <p className="text-sm text-muted-foreground">Every commit is already part of {data.baseTag ?? "a tagged release"}.</p>
        ) : (
          <div className="space-y-3">
            {groups.map((g) => g.commits.length > 0 && (
              <div key={g.key}>
                <p className={`mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${g.color}`}>
                  <g.icon className="h-3 w-3" /> {g.label} ({g.commits.length})
                </p>
                <div className="space-y-1">
                  {g.commits.slice(0, 8).map((c) => (
                    <div key={c.sha} className="flex items-baseline gap-2 text-xs">
                      <a
                        href={`https://github.com/shrikrishna-lab/noska/commit/${c.sha}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 font-mono text-muted-foreground hover:text-foreground"
                      >
                        {c.sha}
                      </a>
                      <span className="min-w-0 flex-1 truncate">{c.message}</span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">{c.author}</span>
                    </div>
                  ))}
                  {g.commits.length > 8 && (
                    <p className="text-[10px] text-muted-foreground">+{g.commits.length - 8} more…</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {data.upcoming && data.upcoming.length > 0 && (
          <div className="space-y-1.5 border-t pt-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <GitBranchIcon className="h-3 w-3" /> Upcoming work — not in this release
            </p>
            {data.upcoming.map((b) => (
              <div key={b.name} className="flex items-start gap-2.5 rounded-lg border border-border border-l-4 border-l-blue-400/60 bg-muted/30 px-3 py-2">
                <GitBranchIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground">
                    {b.name}
                    <span className="ml-1.5 font-normal text-muted-foreground">{b.ahead} commit{b.ahead === 1 ? "" : "s"} ahead of {data.branch}</span>
                  </p>
                  {b.tip.message && (
                    <p className="truncate text-[11px] text-muted-foreground">
                      {b.tip.message} <span className="text-[10px]">· {b.tip.author}</span>
                    </p>
                  )}
                </div>
                <a
                  href={`https://github.com/shrikrishna-lab/noska/compare/${data.branch}...${encodeURIComponent(b.name)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-[11px] font-medium text-primary hover:underline"
                >
                  compare
                </a>
              </div>
            ))}
          </div>
        )}

        {data.suggestions.length > 0 && (
          <div className="space-y-1.5 border-t pt-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Lightbulb className="h-3 w-3" /> Suggestions
            </p>
            {data.suggestions.map((s, i) => (
              <div
                key={i}
                className={`flex items-start gap-2.5 rounded-lg border border-border px-3 py-2.5 ${
                  s.level === "warn"
                    ? "border-l-4 border-l-amber-500 bg-amber-500/5"
                    : "border-l-4 border-l-emerald-500 bg-muted/30"
                }`}
              >
                {s.level === "warn"
                  ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold leading-snug text-foreground">{s.title}</p>
                  {s.detail && (
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                      {s.detail}{" "}
                      {s.url && (
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 whitespace-nowrap font-medium text-primary hover:underline">
                          open <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const CHECK_STYLE: Record<string, { icon: typeof PassIcon; cls: string }> = {
  pass: { icon: PassIcon, cls: "text-emerald-500" },
  warn: { icon: WarnIcon, cls: "text-amber-500" },
  fail: { icon: FailIcon, cls: "text-red-500" },
  unknown: { icon: UnknownIcon, cls: "text-muted-foreground" },
};

// Character-by-character spring text (idle → cycling steps → results).
function AnimatedText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={`inline-flex ${className ?? ""}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={text} className="inline-flex will-change-transform">
          {text.split("").map((char, i) => (
            <motion.span
              key={`${text}-${i}`}
              initial={{ y: 8, opacity: 0, scale: 0.6, filter: "blur(2px)" }}
              animate={{ y: 0, opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ y: -8, opacity: 0, scale: 0.6, filter: "blur(2px)" }}
              transition={{ type: "spring", stiffness: 240, damping: 16, delay: i * 0.012 }}
              className={`inline-block ${char === " " ? "whitespace-pre" : ""}`}
            >
              {char}
            </motion.span>
          ))}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

const PREFLIGHT_STEPS = [
  { label: "Validating version files", icon: FileCode2 },
  { label: "Inspecting Tauri config", icon: PreIcon },
  { label: "Checking dependencies & lockfiles", icon: PackageOpen },
  { label: "Verifying icon assets", icon: Sparkles },
  { label: "Probing updater manifest", icon: RefreshCw },
  { label: "Scanning mobile platform", icon: Zap },
  { label: "Pinging web deployment", icon: Globe },
  { label: "Reading GitHub state", icon: GitBranchIcon },
  { label: "Deep-checking dependency versions", icon: PackageOpen },
  { label: "Verifying updater signatures", icon: PreIcon },
];

function PreflightCard({
  report, isLoading, isError, onRerun, rerunning,
}: {
  report?: PreflightReportLike;
  isLoading: boolean;
  isError: boolean;
  onRerun: () => void;
  rerunning: boolean;
}) {
  // Full running animation only for the initial load — background
  // auto-refresh keeps results on screen (spinner lives on the button).
  const running = isLoading || (!report && !isError && !rerunning) || (rerunning && !report);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => setStep((prev) => (prev + 1) % PREFLIGHT_STEPS.length), 1100);
    return () => clearInterval(interval);
  }, [running]);

  const summary = report?.summary;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <PreIcon className="h-4 w-4" />
          <AnimatedText text={running ? "Pre-flight running" : "Pre-flight checks"} />
        </CardTitle>
        <div className="flex items-center gap-2">
          {summary && !running && (
            <motion.div
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 20 }}
              className="flex items-center gap-1.5 text-[10px] font-semibold"
            >
              {summary.fail > 0 && <span className="flex items-center gap-1 rounded-full bg-red-500 px-2.5 py-1 font-bold text-white shadow-sm"><FailIcon className="h-3 w-3" /> {summary.fail} failing</span>}
              {summary.warn > 0 && <span className="flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 font-bold text-white shadow-sm"><WarnIcon className="h-3 w-3" /> {summary.warn} warnings</span>}
              {summary.unknown > 0 && <span className="flex items-center gap-1 rounded-full bg-zinc-500 px-2.5 py-1 font-semibold text-white shadow-sm"><UnknownIcon className="h-3 w-3" /> {summary.unknown}</span>}
              {summary.fail === 0 && summary.warn === 0 && (
                <span className="flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 font-bold text-white shadow-sm"><PassIcon className="h-3 w-3" /> all clear</span>
              )}
            </motion.div>
          )}
          <Button variant="ghost" size="sm" onClick={onRerun} disabled={running}>
            <RefreshCw className={`h-3.5 w-3.5 ${running ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <AnimatePresence mode="wait" initial={false}>
          {running || isError || !report ? (
            <motion.div
              key="running"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex items-center justify-between gap-3 rounded-xl border-2 border-dashed border-border px-4 py-3.5"
            >
              <div className="flex items-center gap-2.5 overflow-hidden">
                <AnimatePresence mode="popLayout">
                  <motion.div
                    key={step}
                    initial={{ opacity: 0, scale: 0, rotate: -30, filter: "blur(3px)" }}
                    animate={{ opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, scale: 0, rotate: 30, filter: "blur(3px)" }}
                    transition={{ type: "spring", stiffness: 260, damping: 20 }}
                  >
                    {React.createElement(PREFLIGHT_STEPS[step].icon, { className: "h-5 w-5 text-primary" })}
                  </motion.div>
                </AnimatePresence>
                <AnimatedText
                  text={isError ? "Pre-flight checks unavailable" : `${PREFLIGHT_STEPS[step].label}…`}
                  className="text-sm font-semibold text-foreground"
                />
              </div>
              <span className="shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground">
                {isError ? "error" : "live"}
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="results"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -6 }}
              className="space-y-2"
            >
              {report.checks.map((c, i) => {
                const meta = CHECK_STYLE[c.status] ?? CHECK_STYLE.unknown;
                return (
                  <motion.div
                    key={c.id}
                    initial={{ opacity: 0, x: -14, filter: "blur(2px)" }}
                    animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                    transition={{ type: "spring", stiffness: 240, damping: 22, delay: i * 0.045 }}
                    className="flex items-start gap-2.5"
                  >
                    <meta.icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.cls}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold leading-snug text-foreground">{c.label}</p>
                      <p className="text-[11px] leading-snug text-muted-foreground">{c.detail}</p>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}

type PreflightReportLike = {
  branch: string;
  checks: PreflightCheck[];
  summary: { pass: number; warn: number; fail: number; unknown: number };
};

type DesktopTargetPlatform = "windows" | "macos" | "linux";

const DESKTOP_PLATFORM_OPTIONS: Array<{
  id: DesktopTargetPlatform;
  label: string;
  short: string;
  hint: string;
  icon: typeof Monitor;
}> = [
  { id: "windows", label: "Windows", short: "Win", hint: ".exe / .msi", icon: Monitor },
  { id: "macos", label: "macOS", short: "macOS", hint: ".dmg / .app", icon: Laptop },
  { id: "linux", label: "Linux", short: "Linux", hint: ".AppImage / .deb", icon: Terminal },
];

function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const diffMs = Date.now() - new Date(iso).getTime();
  if (diffMs < 0) return "just now";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx >= 2 ? 1 : 0)} ${units[idx]}`;
}

function getReleasePlatforms(installers: GitHubRelease["assets"]): DesktopTargetPlatform[] {
  const found = new Set<DesktopTargetPlatform>();
  for (const a of installers) {
    const name = a.name.toLowerCase();
    if (name.includes("macos") || name.includes("dmg") || name.includes("darwin") || name.endsWith(".app.tar.gz")) {
      found.add("macos");
    } else if (name.includes("msi") || name.includes("nsis") || name.includes("windows") || name.endsWith(".exe")) {
      found.add("windows");
    } else if (name.includes("appimage") || name.includes("deb") || name.includes("rpm") || name.includes("linux")) {
      found.add("linux");
    }
  }
  return DESKTOP_PLATFORM_OPTIONS.map((p) => p.id).filter((id) => found.has(id));
}

function formatDuration(startIso: string, endIso: string): string {
  const diffSec = Math.max(0, Math.floor((new Date(endIso).getTime() - new Date(startIso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

interface BrainIssueInput {
  id: string;
  title: string;
  source: string;
  detail: string;
  url?: string;
  runId?: number;
}

type PromptMode = "root_cause" | "cicd_devops" | "quick_triage" | "pre_release";
type VerifyLevel = "strict" | "standard" | "minimal";

interface DevOpsPlaybook {
  id: string;
  label: string;
  match: RegExp;
  suspectFiles: string[];
  diagnosis: string;
  steps: string[];
}

const DEVOPS_KNOWLEDGE_BASE: DevOpsPlaybook[] = [
  {
    id: "macos-tauri-build",
    label: "macOS Universal Tauri / Rust Build",
    match: /macos|apple-darwin|spaces\.rs|transparent|E0599|notariz|codesign/i,
    suspectFiles: [
      "src-tauri/src/spaces.rs",
      "src-tauri/Cargo.toml",
      "src-tauri/tauri.conf.json",
      ".github/workflows/release-desktop.yml",
    ],
    diagnosis:
      "macOS universal builds compile both aarch64-apple-darwin and x86_64-apple-darwin. Tauri 2 APIs like WebviewWindowBuilder::transparent() require either #[cfg(not(target_os = \"macos\"))] gating or the macos-private-api feature.",
    steps: [
      "Check Rust compiler E0599/target_os errors in src-tauri/src/ and gate macOS-only or non-macOS window APIs cleanly.",
      "Verify src-tauri/Cargo.toml features and tauri.conf.json macOS bundle/minimumSystemVersion settings.",
      "Ensure APPLE_CERTIFICATE / APPLE_ID env vars are not injected as empty strings if signing secrets are unset.",
    ],
  },
  {
    id: "platform-matrix-filter",
    label: "GitHub Actions Platform Matrix Filtering",
    match: /platform|matrix|windows|ubuntu|prepare|set-matrix|all others/i,
    suspectFiles: [
      ".github/workflows/release-desktop.yml",
      "supabase/functions/admin-trigger-release/index.ts",
      "admin/src/pages/Releases.tsx",
    ],
    diagnosis:
      "Tag-triggered workflows read [platforms:...] from the annotated git tag message in the prepare job. If local git tag metadata is missing or regex matching fails, the matrix falls back to all 3 OSes.",
    steps: [
      "Verify admin-trigger-release passes [platforms:...] on its own clean line in the tag annotation.",
      "In .github/workflows/release-desktop.yml prepare/set-matrix, parse git for-each-ref / git tag -l AND fall back to gh api repos/{repo}/git/ref/tags/{tag}.",
      "Confirm publish-public preserves existing latest.json platform URLs on partial-OS releases.",
    ],
  },
  {
    id: "tauri-updater-nsis",
    label: "Tauri Updater, Signatures & NSIS Config",
    match: /latest\.json|\.sig|updater|pubkey|nsis|tauri-action|publish-public|draft/i,
    suspectFiles: [
      "src-tauri/tauri.conf.json",
      ".github/workflows/release-desktop.yml",
      "supabase/functions/admin-trigger-release/index.ts",
    ],
    diagnosis:
      "Auto-updates require matching version across package.json, tauri.conf.json, and Cargo.toml, a valid plugins.updater.pubkey, TAURI_SIGNING_PRIVATE_KEY, and .sig assets mirrored to noska-desktop-releases.",
    steps: [
      "Check NSIS keys (sidebarImage/headerImage, not legacy sidebar/header) and icon paths in src-tauri/tauri.conf.json.",
      "Verify RELEASES_REPO_TOKEN permissions and latest.json platform URL rewriting in publish-public.",
    ],
  },
  {
    id: "node-lockfile-ci",
    label: "Node.js / npm Lockfile & Actions Runtime",
    match: /npm ci|package-lock|node\.js 20|checkout@v4|setup-node|lockfile|vite|tsc/i,
    suspectFiles: [
      "package.json",
      "package-lock.json",
      "admin/package.json",
      ".github/workflows/release-desktop.yml",
    ],
    diagnosis:
      "CI uses `npm ci` which fails immediately on package.json / package-lock.json drift, missing peer dependencies, or TypeScript/Vite build errors.",
    steps: [
      "Compare package.json ranges against package-lock.json and regenerate lockfile if out of sync.",
      "Run `npx tsc --noEmit` and `npm run build` in both root and admin/ before re-tagging.",
    ],
  },
  {
    id: "rust-linux-deps",
    label: "Rust Cargo.lock & Linux WebKitGTK / ALSA",
    match: /cargo|webkit|alsa|cpal|ubuntu|linux|rust-cache/i,
    suspectFiles: [
      "src-tauri/Cargo.toml",
      "src-tauri/Cargo.lock",
      ".github/workflows/release-desktop.yml",
    ],
    diagnosis:
      "Linux Tauri builds require libwebkit2gtk-4.1-dev, libasound2-dev (for cpal), and synchronized src-tauri/Cargo.lock.",
    steps: [
      "Ensure every crate in src-tauri/Cargo.toml is locked in src-tauri/Cargo.lock.",
      "Verify apt-get system packages in .github/workflows/release-desktop.yml match native crate requirements.",
    ],
  },
  {
    id: "supabase-edge-functions",
    label: "Supabase Edge Functions & Release API",
    match: /supabase|edge function|admin-trigger-release|401|403|502|github_token|vercel_token/i,
    suspectFiles: [
      "supabase/functions/admin-trigger-release/index.ts",
      "supabase/functions/monitoring-utils/auth.ts",
      "admin/src/lib/monitoring/api.ts",
    ],
    diagnosis:
      "Release orchestration runs through admin-trigger-release (verify_jwt: false, custom admin session validation) and requires GITHUB_TOKEN, RELEASES_REPO_TOKEN, and VERCEL_TOKEN secrets.",
    steps: [
      "Inspect edge function action routing, role checks (support vs admin), and GitHub API status codes.",
      "Redeploy admin-trigger-release after edits and test status/preflight/run_jobs responses.",
    ],
  },
];

const PROMPT_MODE_META: Record<PromptMode, { label: string; summary: string }> = {
  root_cause: { label: "Root-Cause Fix", summary: "Inspect exact failing code/YAML, apply minimal surgical fix, and verify." },
  cicd_devops: { label: "CI/CD & DevOps", summary: "Audit workflow matrix, runners, secrets, caching, signing, and release pipeline." },
  quick_triage: { label: "Quick Triage", summary: "Diagnose blast radius, explain root cause, and propose immediate safe hotfix." },
  pre_release: { label: "Pre-Release Audit", summary: "Verify version sync, lockfiles, updater manifest, and multi-OS readiness." },
};

const AGENT_SKILLS_CATALOG: Array<{ id: string; label: string; path: string; note: string }> = [
  { id: "gravitas", label: "gravitas", path: "C:\\Users\\lenovo\\.gemini\\config\\skills\\gravitas\\SKILL.md", note: "Scoped recon, adaptive planning, and evidence-backed verification" },
  { id: "karpathy-coding-rules", label: "karpathy-coding-rules", path: "C:\\Users\\lenovo\\.gemini\\config\\skills\\karpathy-coding-rules\\SKILL.md", note: "Minimal diffs, surgical changes, goal-driven execution" },
  { id: "hallmark", label: "hallmark", path: "C:\\Users\\lenovo\\.gemini\\config\\skills\\hallmark\\SKILL.md", note: "App-screen craft, typography, and floor rules" },
  { id: "design-taste-frontend", label: "design-taste-frontend", path: "C:\\Users\\lenovo\\.gemini\\config\\skills\\design-taste-frontend\\SKILL.md", note: "Anti-slop UI polish and visual verification" },
  { id: "deployments-cicd", label: "deployments-cicd", path: "C:\\Users\\lenovo\\.gemini\\config\\plugins\\vercel-plugin\\skills\\deployments-cicd\\SKILL.md", note: "CI/CD pipelines, builds, and release rollbacks" },
  { id: "supabase", label: "supabase", path: "d:\\company stuff\\Noska V1.1\\.agents\\skills\\supabase\\SKILL.md", note: "Edge Functions, Postgres, RLS, and logs" },
  { id: "vercel-cli", label: "vercel-cli", path: "C:\\Users\\lenovo\\.gemini\\config\\plugins\\vercel-plugin\\skills\\vercel-cli\\SKILL.md", note: "Vercel logs, env vars, and deployment inspection" },
];

function RunRow({
  run,
  onCancel,
  cancelling,
  onAskAi,
}: {
  run: GitHubRun;
  onCancel?: (runId: number) => void;
  cancelling?: boolean;
  onAskAi?: (issue: BrainIssueInput) => void;
}) {
  const [showFailure, setShowFailure] = useState(false);
  const statusMeta = RUN_STATUS[run.status ?? "queued"];
  const conclusionMeta = run.conclusion ? CONCLUSION[run.conclusion] : null;
  const building = run.status === "in_progress";
  const active = run.status === "queued" || run.status === "in_progress";
  const failed = run.conclusion === "failure" || run.conclusion === "timed_out";
  const ok = run.conclusion === "success";
  const tag = run.head_branch ?? "";
  const duration = run.status === "completed" && run.updated_at ? formatDuration(run.created_at, run.updated_at) : null;

  const { data: jobsData, isLoading: jobsLoading, isError: jobsError } = useQuery({
    queryKey: ["admin", "releases", "run-jobs", run.id],
    queryFn: () => releaseApi.runJobs(run.id),
    enabled: failed && showFailure,
    staleTime: 60_000,
    retry: 1,
  });

  const failedJobs = (jobsData?.jobs ?? []).filter(
    (j) => j.conclusion === "failure" || j.conclusion === "timed_out" || j.conclusion === "cancelled",
  );
  const failedSummaryText = failedJobs.length > 0
    ? failedJobs.map((j) => {
        const badSteps = (j.steps ?? []).filter((s) => s.conclusion === "failure" || s.conclusion === "timed_out");
        const stepStr = badSteps.length > 0 ? ` -> Failed steps: ${badSteps.map((s) => `#${s.number} ${s.name}`).join(", ")}` : "";
        return `Job "${j.name}" (${j.conclusion ?? j.status})${stepStr}`;
      }).join(" | ")
    : `Workflow run #${run.id} (${tag || run.event}) ended with "${run.conclusion}".`;

  return (
    <div className="transition-colors hover:bg-muted/20">
      <div className="flex items-center gap-3 px-4 py-2.5">
        <a
          href={run.html_url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
              building
                ? "bg-blue-500/10 text-blue-500"
                : ok
                  ? "bg-emerald-500/10 text-emerald-500"
                  : failed
                    ? "bg-red-500/10 text-red-500"
                    : "bg-muted text-muted-foreground"
            }`}
          >
            {building ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : ok ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : failed ? (
              <XCircle className="h-3.5 w-3.5" />
            ) : (
              <Clock className="h-3.5 w-3.5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1 font-mono text-xs font-medium">
                <Tag className="h-3 w-3 text-muted-foreground" /> {tag || "manual run"}
              </span>
              {conclusionMeta && <Badge className={conclusionMeta.badge}>{conclusionMeta.label}</Badge>}
              {!conclusionMeta && run.status !== "completed" && (
                <Badge className={statusMeta.badge}>{statusMeta.label}</Badge>
              )}
              <span className="text-[11px] text-muted-foreground">{run.event}</span>
            </div>
            <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground" title={new Date(run.created_at).toLocaleString()}>
              {formatRelativeTime(run.created_at)}
              {duration ? ` · ${duration}` : ""}
            </p>
          </div>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </a>

        {failed && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowFailure((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-600 dark:text-red-400 transition-colors hover:bg-red-500/20"
            >
              <AlertOctagon className="h-3 w-3" />
              {showFailure ? "Hide error" : "Why failed"}
            </button>
            {onAskAi && (
              <button
                type="button"
                onClick={() => onAskAi({
                  id: `run-${run.id}`,
                  title: `Build failed: ${tag || `Run #${run.id}`}`,
                  source: `GitHub Actions (${run.event})`,
                  detail: failedSummaryText,
                  url: run.html_url,
                  runId: run.id,
                })}
                className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
              >
                <Sparkles className="h-3 w-3" />
                AI Prompt
              </button>
            )}
          </div>
        )}

        {active && onCancel && (
          <button
            type="button"
            title="Cancel this workflow run"
            disabled={cancelling}
            onClick={() => onCancel(run.id)}
            className="rounded-md border border-red-500/20 px-2 py-1 text-[11px] font-medium text-red-500 transition-colors hover:bg-red-500/10 disabled:opacity-40"
          >
            Cancel
          </button>
        )}
      </div>

      {failed && showFailure && (
        <div className="mx-4 mb-3 rounded-xl border border-red-500/25 bg-red-500/[0.04] p-3 text-xs space-y-2">
          {jobsLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Fetching failed job &amp; step details from GitHub Actions…</span>
            </div>
          ) : jobsError ? (
            <p className="text-red-600 dark:text-red-400">
              Could not load job steps (deploy updated <code className="font-mono">admin-trigger-release</code> edge function or inspect directly on GitHub).
            </p>
          ) : failedJobs.length === 0 ? (
            <p className="text-muted-foreground">
              Run ended with <strong className="text-foreground">{run.conclusion}</strong>. Open the GitHub Actions link to inspect raw runner logs.
            </p>
          ) : (
            <div className="space-y-2">
              {failedJobs.map((job) => {
                const badSteps = (job.steps ?? []).filter((s) => s.conclusion === "failure" || s.conclusion === "timed_out");
                return (
                  <div key={job.id} className="rounded-lg border border-red-500/20 bg-background/80 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{job.name}</span>
                      <a
                        href={job.html_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:underline"
                      >
                        Job logs <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    {badSteps.length > 0 ? (
                      <ul className="space-y-1">
                        {badSteps.map((st) => (
                          <li key={st.number} className="flex items-center gap-1.5 text-[11px] text-red-600 dark:text-red-400">
                            <XCircle className="h-3 w-3 shrink-0" />
                            <span>Step #{st.number}: <strong>{st.name}</strong> ({st.conclusion})</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">Job conclusion: {job.conclusion}</p>
                    )}
                  </div>
                );
              })}
              {onAskAi && (
                <Button
                  type="button"
                  size="sm"
                  className="h-7 rounded-full text-[11px]"
                  onClick={() => onAskAi({
                    id: `run-${run.id}`,
                    title: `Build failed: ${tag || `Run #${run.id}`}`,
                    source: `GitHub Actions (${run.event})`,
                    detail: failedSummaryText,
                    url: run.html_url,
                  })}
                >
                  <Sparkles className="mr-1 h-3 w-3" /> Send Failure Details to AI Brain
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ReleaseRow({
  release,
  onDeleteRelease,
  deleting,
  onRetry,
  retrying,
  onPublishDraft,
  publishingDraft,
}: {
  release: GitHubRelease;
  onDeleteRelease?: (tag: string) => void;
  deleting?: boolean;
  onRetry?: (tag: string, notes?: string) => void;
  retrying?: boolean;
  onPublishDraft?: (tag: string) => void;
  publishingDraft?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copiedAsset, setCopiedAsset] = useState<string | null>(null);
  const installers = release.assets.filter((a) => !a.name.endsWith(".json") && !a.name.endsWith(".sig"));
  const osList = getReleasePlatforms(installers);
  const dateIso = release.published_at ?? release.created_at;

  const copyUrl = (name: string, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedAsset(name);
    setTimeout(() => setCopiedAsset((prev) => (prev === name ? null : prev)), 1500);
  };

  return (
    <div className="transition-colors hover:bg-muted/20">
      <div className="flex items-center gap-3 px-4 py-3">
        <a
          href={release.html_url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
              release.draft
                ? "bg-amber-500/10 text-amber-500"
                : "bg-emerald-500/10 text-emerald-500"
            }`}
          >
            <PackageOpen className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-semibold">{release.name ?? release.tag_name}</span>
              {release.draft ? (
                <Badge className="bg-amber-500/15 text-amber-600 hover:bg-amber-500/20 dark:text-amber-400">Draft</Badge>
              ) : (
                <Badge className="bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400">Published</Badge>
              )}
              {release.prerelease && <Badge variant="secondary">Pre-release</Badge>}
              {osList.map((os) => (
                <Badge key={os} variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
                  {DESKTOP_PLATFORM_OPTIONS.find((p) => p.id === os)?.short ?? os}
                </Badge>
              ))}
            </div>
            <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground" title={dateIso ? new Date(dateIso).toLocaleString() : ""}>
              {formatRelativeTime(dateIso)}
              {dateIso ? ` · ${new Date(dateIso).toLocaleDateString()}` : ""}
              {" · "}
              {installers.length} installer{installers.length === 1 ? "" : "s"}
            </p>
          </div>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </a>
        <div className="flex shrink-0 items-center gap-1">
          {(release.assets.length > 0 || release.body) && (
            <button
              type="button"
              title={expanded ? "Hide details" : "Inspect assets and notes"}
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-border hover:bg-muted/50 hover:text-foreground"
            >
              Details
              {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          )}
          {release.draft && onPublishDraft && (
            <button
              type="button"
              title="Publish this draft release now"
              disabled={publishingDraft}
              onClick={() => onPublishDraft(release.tag_name)}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-600 transition-colors hover:bg-emerald-500/20 disabled:opacity-40 dark:text-emerald-400"
            >
              <Globe className="h-3 w-3" /> Publish
            </button>
          )}
          {onRetry && (
            <button
              type="button"
              title="Rebuild & re-release from current master"
              disabled={retrying}
              onClick={() => onRetry(release.tag_name, release.body ?? undefined)}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-blue-500/10 hover:text-blue-500 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          {onDeleteRelease && (
            <button
              type="button"
              title="Delete release & git tag"
              disabled={deleting}
              onClick={() => onDeleteRelease(release.tag_name)}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-500 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
      {expanded && (
        <div className="space-y-3 border-t bg-muted/20 px-4 py-3">
          {release.assets.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                Artifacts ({release.assets.length})
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {release.assets.map((asset) => (
                  <div
                    key={asset.name}
                    className="flex items-center justify-between gap-2 rounded-md border bg-background/80 px-2.5 py-1.5 text-[11px]"
                  >
                    <a
                      href={asset.browser_download_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-w-0 flex-1 items-center gap-1.5 truncate font-mono text-foreground hover:underline"
                    >
                      <Download className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <span className="truncate">{asset.name}</span>
                    </a>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="tabular-nums text-[10px] text-muted-foreground">{formatBytes(asset.size)}</span>
                      <button
                        type="button"
                        title="Copy download URL"
                        onClick={() => copyUrl(asset.name, asset.browser_download_url)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        {copiedAsset === asset.name ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {release.body && (
            <div>
              <p className="mb-1 text-[11px] font-medium text-muted-foreground">Release notes</p>
              <div className="max-h-40 overflow-y-auto rounded-md border bg-background/80 p-2.5 text-xs">
                <MarkdownBody body={release.body} className="space-y-1.5 text-xs leading-relaxed" />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ReleasesPage() {
  const qc = useQueryClient();
  const [platform, setPlatform] = useState<"desktop" | "mobile">("desktop");
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState("");
  const [generating, setGenerating] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [tableTab, setTableTab] = useState<"releases" | "runs">("releases");


  const [forceReRelease, setForceReRelease] = useState(false);
  const [targetPlatforms, setTargetPlatforms] = useState<DesktopTargetPlatform[]>(["windows", "macos", "linux"]);
  const [releaseFilter, setReleaseFilter] = useState<"all" | "published" | "draft">("all");
  const [releaseOsFilter, setReleaseOsFilter] = useState<"all" | DesktopTargetPlatform>("all");
  const [releaseSearch, setReleaseSearch] = useState("");
  const [runFilter, setRunFilter] = useState<"all" | "active" | "failed">("all");
  const [notesTab, setNotesTab] = useState<"write" | "preview">("write");
  const [brainIssue, setBrainIssue] = useState<BrainIssueInput | null>(null);
  const [customIssueText, setCustomIssueText] = useState("");
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const [promptMode, setPromptMode] = useState<PromptMode>("root_cause");
  const [verifyLevel, setVerifyLevel] = useState<VerifyLevel>("strict");
  const [includePlaybook, setIncludePlaybook] = useState(true);
  const [includeJobs, setIncludeJobs] = useState(true);
  const [includeContext, setIncludeContext] = useState(true);
  const [promptNonce, setPromptNonce] = useState(1);
  const [promptDraft, setPromptDraft] = useState("");
  const [promptEditedManually, setPromptEditedManually] = useState(false);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([
    "gravitas",
    "karpathy-coding-rules",
    "deployments-cicd",
    "supabase",
  ]);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const toggleTargetPlatform = (p: DesktopTargetPlatform) => {
    setTargetPlatforms((prev) => {
      if (prev.includes(p)) {
        // Keep at least one platform selected
        return prev.length === 1 ? prev : prev.filter((item) => item !== p);
      }
      return DESKTOP_PLATFORM_OPTIONS.map((opt) => opt.id).filter(
        (id) => id === p || prev.includes(id),
      );
    });
  };
  const isAllPlatforms = targetPlatforms.length === 3;
  const platformSummaryLabel = isAllPlatforms
    ? "All Platforms (Windows, macOS, Linux)"
    : targetPlatforms
        .map((id) => DESKTOP_PLATFORM_OPTIONS.find((p) => p.id === id)?.label ?? id)
        .join(", ");

  const { data: status, isLoading, refetch, isRefetching, isError, error } = useQuery({
    queryKey: ["admin", "releases", "status"],
    queryFn: releaseApi.status,
    refetchInterval: 30000,
    retry: 1,
  });

  const { data: runsData } = useQuery({
    queryKey: ["admin", "releases", "runs"],
    queryFn: releaseApi.runs,
    refetchInterval: (query) => {
      const list = query.state.data?.runs ?? [];
      const hasActive = list.some((r) => r.status === "queued" || r.status === "in_progress");
      return hasActive ? 8000 : 30000;
    },
    retry: 1,
  });

  const targetBrainRunId =
    brainIssue?.runId ??
    (runsData?.runs ?? status?.runs ?? []).find((r) => r.conclusion === "failure" || r.conclusion === "timed_out")?.id ??
    0;

  const { data: brainRunJobsData, isLoading: brainJobsLoading } = useQuery({
    queryKey: ["admin", "releases", "run-jobs", targetBrainRunId],
    queryFn: () => releaseApi.runJobs(targetBrainRunId),
    enabled: Boolean(targetBrainRunId && includeJobs),
    staleTime: 60_000,
    retry: 1,
  });

  const { data: whatsnew } = useQuery({
    queryKey: ["admin", "releases", "whatsnew"],
    queryFn: releaseApi.whatsnew,
    refetchInterval: 60000,
    retry: 1,
  });

  const {
    data: preflight,
    isLoading: preflightLoading,
    isError: preflightError,
    refetch: refetchPreflight,
    isRefetching: preflightRefetching,
  } = useQuery({
    queryKey: ["admin", "releases", "preflight"],
    queryFn: releaseApi.preflight,
    refetchInterval: 120000,
    retry: 1,
  });

  const trigger = useMutation({
    mutationFn: () => {
      // If auto-generated notes carry a version header that no longer matches
      // the version being shipped (user edited the version after generating),
      // correct the header so the published release is never mislabeled.
      let finalNotes = notes.trim();
      if (finalNotes && suggested) {
        finalNotes = finalNotes.replace(/# Noska Desktop v[^\s]+/, `# Noska Desktop v${suggested}`);
      }
      // Real generated notes beat the function's generic fallback.
      if (!finalNotes && whatsnew && whatsnew.counts.total > 0) {
        finalNotes = generateNotes(whatsnew, suggested);
      }
      return releaseApi.trigger(version.trim(), finalNotes, forceReRelease, targetPlatforms);
    },
    onSuccess: (result) => {
      toast.success(
        `Release ${result.tag} triggered (${platformSummaryLabel}) — build started${
          result.notesSource === "auto-generated" ? " · notes auto-generated from all commits since the last tag" : ""
        }`,
      );
      setConfirmOpen(false);
      setNotes("");
      qc.invalidateQueries({ queryKey: ["admin", "releases"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message.slice(0, 300) : "Release trigger failed");
    },
  });

  const publishDraft = useMutation({
    mutationFn: (tag: string) => releaseApi.publishDraft(tag),
    onSuccess: (result) => {
      toast.success(`Release ${result.tag} published`);
      qc.invalidateQueries({ queryKey: ["admin", "releases"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message.slice(0, 300) : "Publish failed");
    },
  });

  const cancelRun = useMutation({
    mutationFn: (runId: number) => releaseApi.cancelRun(runId),
    onSuccess: () => {
      toast.success("Workflow run cancellation requested");
      qc.invalidateQueries({ queryKey: ["admin", "releases", "runs"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message.slice(0, 300) : "Cancel failed");
    },
  });

  const retryRelease = useMutation({
    mutationFn: (input: { tag: string; notes?: string }) => releaseApi.retry(input.tag, input.notes),
    onSuccess: (r) => {
      toast.success(`${r.tag} rebuild started from ${r.headSha} (was ${r.previousSha}) — watch the run below`);
      qc.invalidateQueries({ queryKey: ["admin", "releases"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message.slice(0, 200) : "Rebuild failed to start"),
  });

  const deleteRelease = useMutation({
    mutationFn: (tag: string) => releaseApi.deleteRelease(tag, true),
    onSuccess: (_r, tag) => {
      toast.success(`Release ${tag} and git tag deleted`);
      qc.invalidateQueries({ queryKey: ["admin", "releases"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message.slice(0, 200) : "Delete failed"),
  });

  const currentVersion = status?.currentVersion ?? null;
  // Prefer the commit-derived suggestion (major/minor/patch from real commit
  // types); fall back to a plain patch bump of the current version.
  const recommended = whatsnew?.suggested?.version
    ?? (currentVersion ? bumpVersion(currentVersion, "patch") : "");
  const recommendedReason = whatsnew?.suggested?.reason ?? null;
  const suggested = version.trim() || recommended;
  // The exact notes that would ship right now — same logic as the trigger.
  const shipNotes = (() => {
    let n = notes.trim();
    if (n && suggested) n = n.replace(/# Noska Desktop v[^\s]+/, `# Noska Desktop v${suggested}`);
    if (!n && whatsnew && whatsnew.counts.total > 0) n = generateNotes(whatsnew, suggested);
    return n;
  })();

  if (isError) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    const notConfigured = msg.includes("SERVICE_NOT_CONFIGURED") || msg.includes("not configured") || msg.includes("503");
    return (
      <div className="p-6">
        <PageHeader title="Releases" description="Trigger and track Noska desktop releases" />
        <div className="rounded-xl border border-yellow-300 bg-yellow-50 p-6 text-center dark:border-yellow-700 dark:bg-yellow-900/20">
          <AlertTriangle className="mx-auto h-8 w-8 text-yellow-600" />
          <h3 className="mt-2 text-sm font-semibold">
            {notConfigured ? "GitHub integration not configured" : "Releases unavailable"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
            {notConfigured
              ? "Ask an operator to set the GITHUB_TOKEN secret on the Supabase project (fine-grained token with Contents read/write on shrikrishna-lab/noska)."
              : msg.slice(0, 200)}
          </p>
        </div>
      </div>
    );
  }

  if (isLoading || !status) {
    return (
      <div className="p-6">
        <PageHeader title="Releases" description="Trigger and track Noska desktop releases" />
        <LoadingState count={6} />
      </div>
    );
  }

  const runs = runsData?.runs ?? status.runs;
  const releases = status.releases ?? [];
  const activeRun = runs.find((r) => r.status === "in_progress" || r.status === "queued");
  const completedRuns = runs.filter((r) => r.status === "completed");
  const successRuns = completedRuns.filter((r) => r.conclusion === "success").length;
  const successRate = completedRuns.length > 0 ? Math.round((successRuns / completedRuns.length) * 100) : null;
  const liveRelease = releases.find((r) => !r.draft);
  const liveInstallers = liveRelease
    ? liveRelease.assets.filter((a) => !a.name.endsWith(".json") && !a.name.endsWith(".sig"))
    : [];
  const liveOsCoverage = liveRelease ? getReleasePlatforms(liveInstallers) : [];
  const latestManifestAsset = liveRelease?.assets.find((a) => a.name === "latest.json");
  const draftCount = releases.filter((r) => r.draft).length;
  const publishedCount = releases.length - draftCount;

  const draftReleases = releases.filter((r) => r.draft);
  const latestFailedRun = runs.find(
    (r) =>
      (r.conclusion === "failure" || r.conclusion === "timed_out") &&
      /^desktop-v\d+\.\d+\.\d+/.test(r.head_branch ?? ""),
  );
  const failedVersionCandidate = latestFailedRun
    ? (latestFailedRun.head_branch ?? "").replace(/^desktop-v/, "")
    : null;
  const latestFailedVersion =
    failedVersionCandidate &&
    !runs.some(
      (r) =>
        r.conclusion === "success" &&
        r.head_branch === `desktop-v${failedVersionCandidate}` &&
        new Date(r.created_at).getTime() > new Date(latestFailedRun!.created_at).getTime(),
    )
      ? failedVersionCandidate
      : null;
  const runChartData = [...runs]
    .slice(0, 10)
    .reverse()
    .map((r) => {
      const start = new Date(r.created_at).getTime();
      const end = r.updated_at ? new Date(r.updated_at).getTime() : Date.now();
      const mins = Math.max(0.25, Number(((end - start) / 60000).toFixed(1)));
      const label = (r.head_branch ?? "run").replace(/^desktop-v?/, "v");
      return {
        id: r.id,
        label,
        mins,
        status: r.status,
        conclusion: r.conclusion,
        event: r.event,
        durationLabel: formatDuration(r.created_at, r.updated_at || new Date().toISOString()),
        html_url: r.html_url,
      };
    });

  const exportReleasesJson = () => {
    const payload = releases.map((r) => ({
      tag: r.tag_name,
      name: r.name,
      draft: r.draft,
      prerelease: r.prerelease,
      published_at: r.published_at ?? r.created_at,
      platforms: getReleasePlatforms(r.assets.filter((a) => !a.name.endsWith(".json") && !a.name.endsWith(".sig"))),
      assets: r.assets.map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url })),
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `noska-releases-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported releases.json");
  };

  return (
    <div className="min-h-screen bg-muted/25 p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Releases</h1>
          <p className="text-xs text-muted-foreground">
            Noska desktop &amp; mobile distribution · branch <span className="font-mono">{status.branch}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Platform tabs */}
          <div className="inline-flex rounded-full border bg-card p-1 shadow-2xs" role="tablist" aria-label="Release platform">
            {([
              ["desktop", Rocket, "Desktop"],
              ["mobile", Smartphone, "Mobile"],
            ] as const).map(([key, Icon, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={platform === key}
                onClick={() => setPlatform(key)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                  platform === key
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>

          <span className="hidden items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-[11px] tabular-nums text-muted-foreground sm:inline-flex">
            <span className={`h-1.5 w-1.5 rounded-full ${activeRun ? "animate-pulse bg-blue-500" : "bg-emerald-500"}`} />
            {activeRun ? "Live · 8s" : "Synced · 30s"}
          </span>

          <Button variant="outline" size="sm" className="rounded-full bg-card" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          {platform === "desktop" && (
            <Button
              size="sm"
              className="rounded-full bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" /> New Release
            </Button>
          )}
        </div>
      </div>

      {platform === "mobile" ? (
        <MobileReleasesPanel />
      ) : (
      <>
      {activeRun && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-blue-500/30 bg-card px-5 py-3.5 shadow-2xs">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-500" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              Building <span className="font-mono">{activeRun.head_branch ?? "manual"}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Started {formatRelativeTime(activeRun.created_at)} · {activeRun.event} · polling every 8s
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-full border-red-500/30 text-red-500 hover:bg-red-500/10 hover:text-red-500"
              disabled={cancelRun.isPending}
              onClick={() => {
                if (window.confirm(`Cancel workflow run for ${activeRun.head_branch ?? "this build"}?`)) {
                  cancelRun.mutate(activeRun.id);
                }
              }}
            >
              <X className="mr-1 h-3.5 w-3.5" /> Cancel
            </Button>
            <a href={activeRun.html_url} target="_blank" rel="noopener noreferrer">
              <Button size="sm" variant="outline" className="rounded-full">
                View Logs <ExternalLink className="ml-1.5 h-3 w-3" />
              </Button>
            </a>
          </div>
        </div>
      )}

      {/* Top KPI Row — Hero dark card + 4 clean neutral cards */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col justify-between rounded-2xl bg-zinc-900 p-5 text-white shadow-sm dark:bg-zinc-100 dark:text-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400 dark:text-zinc-600">Latest Published</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 dark:bg-black/10">
              <Globe className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
              {liveRelease ? liveRelease.tag_name.replace(/^desktop-/, "") : currentVersion ? `v${currentVersion}` : "—"}
            </span>
            {latestManifestAsset && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(latestManifestAsset.browser_download_url);
                  toast.success("Copied latest.json URL");
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium transition-colors hover:bg-white/20 dark:bg-black/10 dark:hover:bg-black/20"
                title="Copy updater manifest URL"
              >
                <Copy className="h-2.5 w-2.5" /> latest.json
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-600">
            {liveOsCoverage.length > 0
              ? liveOsCoverage.map((os) => DESKTOP_PLATFORM_OPTIONS.find((p) => p.id === os)?.short ?? os).join(" · ")
              : "No public installers"}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border bg-card p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Published</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted">
              <PackageOpen className="h-3.5 w-3.5 text-foreground" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">{publishedCount}</div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {liveInstallers.length} installer{liveInstallers.length === 1 ? "" : "s"} on latest
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border bg-card p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Pending Drafts</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted">
              <Clock className="h-3.5 w-3.5 text-foreground" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">{draftCount}</div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {draftCount > 0 ? "Awaiting public release" : "All drafts published"}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border bg-card p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">CI Pass Rate</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted">
              <CheckCircle2 className="h-3.5 w-3.5 text-foreground" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">
            {successRate !== null ? `${successRate}%` : "—"}
          </div>
          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {completedRuns.length > 0 ? `${successRuns}/${completedRuns.length} runs passed` : "No completed runs"}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border bg-card p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Queued Commits</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted">
              <GitBranchIcon className="h-3.5 w-3.5 text-foreground" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">
            {whatsnew ? whatsnew.counts.total : "—"}
          </div>
          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {whatsnew ? `${whatsnew.counts.feat} feat · ${whatsnew.counts.fix} fix` : "Loading…"}
          </p>
        </div>
      </div>

      {/* Middle Row: Real CI Build Duration Chart + Pending Drafts & Preflight */}
      <div className="mb-5 grid gap-5 lg:grid-cols-12">
        <Card className="rounded-2xl shadow-2xs lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="text-base font-semibold">Build Duration</CardTitle>
              <p className="text-xs text-muted-foreground">Recent workflow run times (minutes)</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-zinc-900 dark:bg-zinc-100" /> Success
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-zinc-300 dark:bg-zinc-600" /> Failed / Other
              </span>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            {runChartData.length === 0 ? (
              <div className="flex h-56 items-center justify-center text-xs text-muted-foreground">
                No workflow runs recorded yet.
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={runChartData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="opacity-10" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      className="text-muted-foreground"
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}m`}
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      className="text-muted-foreground"
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(128,128,128,0.08)", radius: 8 }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload as (typeof runChartData)[number];
                        return (
                          <div className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-white shadow-md dark:bg-zinc-100 dark:text-zinc-900">
                            <p className="font-mono font-semibold">{d.label}</p>
                            <p className="mt-0.5 text-[11px] opacity-80">
                              {d.conclusion ?? d.status} · {d.durationLabel}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="mins" radius={[999, 999, 999, 999]} maxBarSize={26}>
                      {runChartData.map((entry) => (
                        <Cell
                          key={entry.id}
                          fill={
                            entry.status === "in_progress" || entry.status === "queued"
                              ? "#3b82f6"
                              : entry.conclusion === "success"
                                ? "#18181b"
                                : "#d4d4d8"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between rounded-2xl shadow-2xs lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base font-semibold">Pending Approvals</CardTitle>
              <p className="text-xs text-muted-foreground">Draft releases &amp; preflight readiness</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-7 rounded-full text-xs"
              disabled={preflightRefetching}
              onClick={() => refetchPreflight()}
            >
              <RefreshCw className={`mr-1 h-3 w-3 ${preflightRefetching ? "animate-spin" : ""}`} />
              Preflight
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {draftReleases.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-muted/20 px-4 py-4 text-center text-xs text-muted-foreground">
                No pending draft releases.
              </div>
            ) : (
              <div className="space-y-2">
                {draftReleases.slice(0, 3).map((d) => {
                  const osList = getReleasePlatforms(d.assets.filter((a) => !a.name.endsWith(".json") && !a.name.endsWith(".sig")));
                  return (
                    <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl border bg-muted/20 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-mono text-xs font-semibold">{d.tag_name}</span>
                          {osList.map((os) => (
                            <Badge key={os} variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
                              {DESKTOP_PLATFORM_OPTIONS.find((p) => p.id === os)?.short}
                            </Badge>
                          ))}
                        </div>
                        <p className="text-[11px] text-muted-foreground">{formatRelativeTime(d.created_at)}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-full text-xs"
                        disabled={publishDraft.isPending}
                        onClick={() => {
                          if (window.confirm(`Publish draft release ${d.tag_name}?`)) {
                            publishDraft.mutate(d.tag_name);
                          }
                        }}
                      >
                        Publish
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="rounded-xl border bg-muted/15 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">Preflight Checks</span>
                {preflightLoading ? (
                  <span className="text-muted-foreground">Running…</span>
                ) : preflightError || !preflight ? (
                  <span className="text-amber-500">Unavailable</span>
                ) : (
                  <span className="tabular-nums text-muted-foreground">
                    {preflight.summary.pass} pass · {preflight.summary.warn} warn · {preflight.summary.fail} fail
                  </span>
                )}
              </div>
              {preflight && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {preflight.checks.slice(0, 6).map((c) => (
                    <span
                      key={c.id}
                      title={c.detail}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        c.status === "pass"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : c.status === "warn"
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            : c.status === "fail"
                              ? "bg-red-500/10 text-red-600 dark:text-red-400"
                              : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {c.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Full-Width Table Card: Manage Releases / Workflow Runs */}
      <Card className="rounded-2xl shadow-2xs">
        <CardHeader className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-full border bg-muted/30 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTableTab("releases")}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  tableTab === "releases"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Manage Releases ({releases.length})
              </button>
              <button
                type="button"
                onClick={() => setTableTab("runs")}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  tableTab === "runs"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Workflow Runs ({runs.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tableTab === "releases" ? (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={releaseSearch}
                    onChange={(e) => setReleaseSearch(e.target.value)}
                    placeholder="Filter tag..."
                    className="h-8 w-36 rounded-full border bg-background pl-8 pr-3 text-xs outline-none focus:border-primary"
                  />
                </div>
                <div className="flex items-center rounded-full border bg-muted/30 p-0.5 text-[11px]">
                  {(["all", "windows", "macos", "linux"] as const).map((os) => (
                    <button
                      key={os}
                      type="button"
                      onClick={() => setReleaseOsFilter(os)}
                      className={`rounded-full px-2.5 py-0.5 transition-colors ${
                        releaseOsFilter === os
                          ? "bg-background font-medium text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {os === "all" ? "All OS" : DESKTOP_PLATFORM_OPTIONS.find((p) => p.id === os)?.short}
                    </button>
                  ))}
                </div>
                <div className="flex items-center rounded-full border bg-muted/30 p-0.5 text-[11px]">
                  {(["all", "published", "draft"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setReleaseFilter(tab)}
                      className={`rounded-full px-2.5 py-0.5 capitalize transition-colors ${
                        releaseFilter === tab
                          ? "bg-background font-medium text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <Button
                  size="sm"
                  className="h-8 rounded-full bg-zinc-900 px-3 text-xs text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                  onClick={exportReleasesJson}
                  disabled={releases.length === 0}
                >
                  <Download className="mr-1.5 h-3 w-3" /> Export
                </Button>
              </>
            ) : (
              <div className="flex items-center rounded-full border bg-muted/30 p-0.5 text-[11px]">
                {(["all", "active", "failed"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setRunFilter(tab)}
                    className={`rounded-full px-3 py-0.5 capitalize transition-colors ${
                      runFilter === tab
                        ? "bg-background font-medium text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {tableTab === "releases" ? (
            (() => {
              const q = releaseSearch.trim().toLowerCase();
              const filtered = releases.filter((r) => {
                if (releaseFilter === "published" && r.draft) return false;
                if (releaseFilter === "draft" && !r.draft) return false;
                if (releaseOsFilter !== "all") {
                  const installers = r.assets.filter((a) => !a.name.endsWith(".json") && !a.name.endsWith(".sig"));
                  if (!getReleasePlatforms(installers).includes(releaseOsFilter)) return false;
                }
                if (q && !r.tag_name.toLowerCase().includes(q) && !(r.name ?? "").toLowerCase().includes(q)) return false;
                return true;
              });
              if (filtered.length === 0) {
                return (
                  <div className="p-6">
                    <EmptyState
                      title={releases.length === 0 ? "No releases" : "No matching releases"}
                      description={releases.length === 0 ? "Published desktop releases will appear here." : "Try clearing your search or filters."}
                    />
                  </div>
                );
              }
              return (
                <div className="divide-y">
                  {filtered.slice(0, 12).map((release) => (
                    <ReleaseRow
                      key={release.id}
                      release={release}
                      deleting={deleteRelease.isPending}
                      retrying={retryRelease.isPending}
                      publishingDraft={publishDraft.isPending}
                      onPublishDraft={(tag) => {
                        if (window.confirm(`Publish draft release ${tag}? It will become publicly visible on GitHub.`)) {
                          publishDraft.mutate(tag);
                        }
                      }}
                      onRetry={(tag, notes) => {
                        const published = !release.draft;
                        if (window.confirm(
                          published
                            ? `Rebuild & re-release ${tag}? The tag moves to current master and the PUBLIC installers for this version are overwritten once the build completes.`
                            : `Rebuild ${tag}? The tag moves to current master and the build runs again.`,
                        )) {
                          retryRelease.mutate({ tag, notes });
                        }
                      }}
                      onDeleteRelease={(tag) => {
                        if (window.confirm(`Delete release ${tag}? This removes the release and its git tag from GitHub so the version can be released again.`)) {
                          deleteRelease.mutate(tag);
                        }
                      }}
                    />
                  ))}
                </div>
              );
            })()
          ) : (
            (() => {
              const filteredRuns = runs.filter((r) => {
                if (runFilter === "active") return r.status === "queued" || r.status === "in_progress";
                if (runFilter === "failed") return r.conclusion === "failure" || r.conclusion === "timed_out";
                return true;
              });
              if (filteredRuns.length === 0) {
                return (
                  <div className="p-6">
                    <EmptyState
                      title={runs.length === 0 ? "No runs yet" : `No ${runFilter} runs`}
                      description={runs.length === 0 ? "Trigger a release to see build runs here." : "Switch filter to view all workflow runs."}
                    />
                  </div>
                );
              }
              return (
                <div className="divide-y">
                  {filteredRuns.slice(0, 12).map((run) => (
                    <RunRow
                      key={run.id}
                      run={run}
                      cancelling={cancelRun.isPending}
                      onAskAi={(issue) => {
                        setBrainIssue(issue);
                        setPromptEditedManually(false);
                        document.getElementById("release-ai-brain")?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      onCancel={(runId) => {
                        if (window.confirm(`Cancel workflow run for ${run.head_branch ?? "this build"}?`)) {
                          cancelRun.mutate(runId);
                        }
                      }}
                    />
                  ))}
                </div>
              );
            })()
          )}
        </CardContent>
      </Card>

      {/* AI Release Brain: DevOps-Trained Failure & Issue-to-Agent Prompt Studio */}
      {(() => {
        const detectedIssues: BrainIssueInput[] = [
          ...runs
            .filter((r) => r.conclusion === "failure" || r.conclusion === "timed_out")
            .slice(0, 6)
            .map((r) => ({
              id: `run-${r.id}`,
              title: `Failed workflow: ${r.head_branch || `Run #${r.id}`}`,
              source: `GitHub Actions (${r.event})`,
              detail: `Workflow run #${r.id} on branch/tag "${r.head_branch || status.branch}" ended with "${r.conclusion}" (${formatRelativeTime(r.created_at)}).`,
              url: r.html_url,
              runId: r.id,
            })),
          ...(preflight?.checks ?? [])
            .filter((c) => c.status === "fail" || c.status === "warn")
            .map((c) => ({
              id: `preflight-${c.id}`,
              title: `Preflight ${c.status}: ${c.label}`,
              source: "Release Preflight",
              detail: c.detail,
            })),
          ...(whatsnew?.suggestions ?? []).map((s, idx) => ({
            id: `suggestion-${idx}`,
            title: s.title,
            source: "Release AI Suggestion",
            detail: s.detail,
            url: s.url,
          })),
        ];

        const activeIssue = brainIssue ?? detectedIssues[0] ?? null;

        const failedRunJobs = activeIssue?.runId === targetBrainRunId
          ? (brainRunJobsData?.jobs ?? []).filter(
              (j) => j.conclusion === "failure" || j.conclusion === "timed_out" || j.conclusion === "cancelled",
            )
          : [];
        const jobBreakdownLines = failedRunJobs.map((j) => {
          const badSteps = (j.steps ?? []).filter((s) => s.conclusion === "failure" || s.conclusion === "timed_out");
          const stepText = badSteps.length > 0
            ? badSteps.map((s) => `Step #${s.number}: ${s.name} (${s.conclusion})`).join("; ")
            : `Job status: ${j.conclusion ?? j.status}`;
          return `- ${j.name}: ${stepText}${j.html_url ? ` (${j.html_url})` : ""}`;
        });

        const matchCorpus = [
          activeIssue?.title ?? "",
          activeIssue?.detail ?? "",
          customIssueText,
          additionalInstructions,
          ...jobBreakdownLines,
        ].join("\n");

        const matchedPlaybooks = DEVOPS_KNOWLEDGE_BASE.filter((pb) => pb.match.test(matchCorpus));
        const activePlaybooks = matchedPlaybooks.length > 0
          ? matchedPlaybooks
          : [DEVOPS_KNOWLEDGE_BASE[0], DEVOPS_KNOWLEDGE_BASE[1]];

        const skillLines = AGENT_SKILLS_CATALOG
          .filter((sk) => selectedSkills.includes(sk.id))
          .map((sk) => `- ${sk.label} (${sk.path}): ${sk.note}`)
          .join("\n");

        const verifyCommandText =
          verifyLevel === "strict"
            ? "Run `Push-Location admin; npx tsc --noEmit; if ($?) { npm run build }; Pop-Location`, root `npx tsc --noEmit`, and `cargo check --manifest-path src-tauri/Cargo.toml` (when Rust files change)."
            : verifyLevel === "standard"
              ? "Run `Push-Location admin; npx tsc --noEmit; if ($?) { npm run build }; Pop-Location` and root `npx tsc --noEmit`."
              : "Run the targeted check for the modified files only and report exact output.";

        const buildPromptText = (nonce: number) => {
          const modeHeader = PROMPT_MODE_META[promptMode];
          const suspectFiles = [...new Set(activePlaybooks.flatMap((pb) => pb.suspectFiles))];
          const preflightFails = (preflight?.checks ?? []).filter((c) => c.status === "fail" || c.status === "warn");

          const taskVerb =
            promptMode === "root_cause"
              ? "Diagnose and fix the root cause of this Noska release issue"
              : promptMode === "cicd_devops"
                ? "Audit and harden the CI/CD pipeline, workflow matrix, and release automation for this issue"
                : promptMode === "quick_triage"
                  ? "Triage this release issue, identify the exact failing file and line range, and propose the minimal fix"
                  : "Run a thorough pre-release readiness audit across version sync, signing, workflows, and edge functions";

          const blocks: string[] = [
            `You are a senior release and DevOps engineer working in workspace "d:\\company stuff\\Noska V1.1" on branch "${status.branch}" (Revision #${nonce}).`,
            "",
            `${taskVerb}. Inspect the exact failing code or configuration before editing so the fix addresses the underlying cause rather than a symptom. Preserve all existing release, signing, and CI checks because production desktop updates and multi-platform builds depend on them.`,
            "",
            "<issue>",
            `Title: ${activeIssue ? activeIssue.title : "Custom release / CI-CD issue"}`,
            `Source: ${activeIssue ? activeIssue.source : "Admin Releases"}`,
            `Details: ${customIssueText.trim() || activeIssue?.detail || "Describe the error or paste build logs here."}`,
            ...(activeIssue?.url ? [`Reference URL: ${activeIssue.url}`] : []),
            "</issue>",
          ];

          if (includeJobs && jobBreakdownLines.length > 0) {
            blocks.push("", "<failed_jobs>", ...jobBreakdownLines, "</failed_jobs>");
          }

          if (includePlaybook && activePlaybooks.length > 0) {
            blocks.push(
              "",
              "<devops_playbook>",
              ...activePlaybooks.map((pb) => `- ${pb.label}: ${pb.diagnosis}`),
              `Suspect files: ${suspectFiles.join(", ")}`,
              "Suggested checks:",
              ...activePlaybooks.flatMap((pb) => pb.steps.map((s) => `  - ${s}`)),
              "</devops_playbook>",
            );
          }

          if (includeContext) {
            blocks.push(
              "",
              "<repo_context>",
              `Branch: ${status.branch} | Repo version: ${status.currentVersion ?? "unknown"} | Target platforms: ${targetPlatforms.join(", ")}`,
              preflightFails.length > 0
                ? `Active preflight alerts (${preflightFails.length}): ${preflightFails.slice(0, 4).map((c) => `${c.label} [${c.status}]`).join("; ")}`
                : "Preflight status: no blocking alerts loaded",
              "</repo_context>",
            );
          }

          if (additionalInstructions.trim()) {
            blocks.push("", "<additional_instructions>", additionalInstructions.trim(), "</additional_instructions>");
          }

          if (skillLines) {
            blocks.push(
              "",
              "<skills>",
              "Read and follow these workspace skill instructions before making changes:",
              skillLines,
              "</skills>",
            );
          }

          blocks.push(
            "",
            "<success_criteria>",
            `1. Scope: ${modeHeader.summary}`,
            "2. Read targeted line ranges in the suspect files before editing, and keep changes surgical so unrelated behavior stays intact.",
            `3. Verification (${verifyLevel}): ${verifyCommandText}`,
            "4. Confirm before running irreversible remote actions (such as pushing release tags or deleting published releases) unless explicitly requested.",
            "5. Output: Summarize the root cause, the exact files changed, and only the verification results directly observed after your final edit.",
            "</success_criteria>",
          );

          return blocks.join("\n");
        };

        const computedPrompt = buildPromptText(promptNonce);
        const displayedPrompt = promptEditedManually ? promptDraft : computedPrompt;

        const handleGeneratePrompt = (bumpNonce = false) => {
          const nextNonce = bumpNonce ? promptNonce + 1 : promptNonce;
          if (bumpNonce) setPromptNonce(nextNonce);
          const fresh = buildPromptText(nextNonce);
          setPromptDraft(fresh);
          setPromptEditedManually(false);
          toast.success(bumpNonce ? `Prompt regenerated (#${nextNonce})` : "Prompt generated from latest DevOps context");
        };

        const handleCopyPrompt = async () => {
          await navigator.clipboard.writeText(displayedPrompt);
          setCopiedPrompt(true);
          toast.success("Agent prompt copied to clipboard");
          setTimeout(() => setCopiedPrompt(false), 2000);
        };

        const handleDownloadPrompt = () => {
          const blob = new Blob([displayedPrompt], { type: "text/markdown;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `noska-agent-prompt-${promptMode}.md`;
          a.click();
          URL.revokeObjectURL(url);
          toast.success("Downloaded prompt as Markdown");
        };

        const handleResetBrain = () => {
          setBrainIssue(null);
          setCustomIssueText("");
          setAdditionalInstructions("");
          setPromptMode("root_cause");
          setVerifyLevel("strict");
          setIncludePlaybook(true);
          setIncludeJobs(true);
          setIncludeContext(true);
          setPromptEditedManually(false);
          setPromptDraft("");
          setPromptNonce(1);
          toast.success("AI Brain reset");
        };

        const toggleSkill = (id: string) => {
          setSelectedSkills((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
        };

        const koiMakingRoom = customIssueText.trim().length > 0;
        const koiSprites: Array<{
          id: string;
          pos: string;
          driftX: number;
          driftY: number;
          palette: string;
          rows: string[];
        }> = [
          {
            id: "koi-tl",
            pos: "left-4 top-3 sm:left-8 sm:top-4",
            driftX: -22,
            driftY: -12,
            palette: "text-zinc-600 dark:text-zinc-400",
            rows: [
              "  ░▒▓█▓▒░  ",
              "░▒▓█▒▒▓█▓▒░",
              "  ▒▓▓█▓▓▒  ",
              "   ░▒▓▒░   ",
            ],
          },
          {
            id: "koi-tr",
            pos: "right-6 top-2 sm:right-14 sm:top-3",
            driftX: 24,
            driftY: -14,
            palette: "text-orange-600/80 dark:text-orange-400/80",
            rows: [
              "    ░▒▓▓█▓▒░     ",
              "░▒▓██▓▓██▓█▓▒▒░  ",
              "  ░▒▓████▓▒░  ░▒ ",
              "    ░▒▓▓▒░       ",
            ],
          },
          {
            id: "koi-bl",
            pos: "left-8 bottom-2 sm:left-20 sm:bottom-3",
            driftX: -26,
            driftY: 14,
            palette: "text-red-500/75 dark:text-red-400/75",
            rows: [
              "     ░▒▓█▓▒░  ░  ",
              " ░▒▓███▓▓█▓▒░▒▓  ",
              "  ░▒▓▓█▓▓▒░      ",
            ],
          },
          {
            id: "koi-br",
            pos: "right-8 bottom-2 sm:right-20 sm:bottom-3",
            driftX: 22,
            driftY: 16,
            palette: "text-amber-600/80 dark:text-amber-400/80",
            rows: [
              "  ░▒▓█▓▒░  ",
              " ▒▓█████▓▒ ",
              " ░▒▓███▓▒░ ",
              "   ░▒▓▒░   ",
            ],
          },
        ];

        const pondQuickPrompts: Array<{ label: string; apply: () => void }> = [
          {
            label: "Diagnose latest failure",
            apply: () => {
              if (detectedIssues[0]) setBrainIssue(detectedIssues[0]);
              setPromptMode("root_cause");
              setPromptEditedManually(false);
              handleGeneratePrompt(true);
            },
          },
          {
            label: "Audit platform matrix",
            apply: () => {
              setCustomIssueText("Verify Windows-only release trigger does not spawn macOS or Linux jobs in release-desktop.yml");
              setPromptMode("cicd_devops");
              setPromptEditedManually(false);
              handleGeneratePrompt(true);
            },
          },
          {
            label: "Pre-release audit",
            apply: () => {
              setCustomIssueText("Run full pre-release audit across version sync, updater pubkey, cargo lock, and edge functions");
              setPromptMode("pre_release");
              setPromptEditedManually(false);
              handleGeneratePrompt(true);
            },
          },
        ];

        return (
          <Card id="release-ai-brain" className="rounded-2xl border-border/80 shadow-2xs overflow-hidden">
            {/* Ask-the-pond hero composer */}
            <div
              className="relative overflow-hidden border-b px-4 py-8 sm:px-8 sm:py-10"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(120,120,120,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(120,120,120,0.07) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
            >
              {/* Floating ASCII-matrix koi fish that part when typing */}
              <div className="pointer-events-none absolute inset-0 select-none overflow-hidden" aria-hidden="true">
                {koiSprites.map((koi, idx) => (
                  <motion.pre
                    key={koi.id}
                    animate={{
                      x: koiMakingRoom ? koi.driftX : [0, idx % 2 === 0 ? 6 : -6, 0],
                      y: koiMakingRoom ? koi.driftY : [0, idx % 2 === 0 ? -4 : 4, 0],
                      opacity: koiMakingRoom ? 0.35 : 0.78,
                    }}
                    transition={
                      koiMakingRoom
                        ? { duration: 0.35, ease: "easeOut" }
                        : { duration: 5 + idx * 1.1, repeat: Infinity, ease: "easeInOut" }
                    }
                    className={`absolute font-mono text-[9px] leading-[1.05] tracking-[0.12em] ${koi.pos} ${koi.palette}`}
                  >
                    {koi.rows.join("\n")}
                  </motion.pre>
                ))}
              </div>

              <div className="relative z-10 mx-auto max-w-2xl text-center">
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border bg-background/85 px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground backdrop-blur-xs">
                  <Sparkles className="h-3 w-3 text-amber-500" />
                  {matchedPlaybooks.length > 0
                    ? `${matchedPlaybooks.length} DevOps Playbook${matchedPlaybooks.length > 1 ? "s" : ""} Matched`
                    : "CI/CD Trained · DevOps Prompt Studio"}
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  Ask the Release Brain.
                </h2>

                {/* Elevated composer box */}
                <div className="mt-5 rounded-2xl border border-border/90 bg-background/95 p-3 text-left shadow-sm backdrop-blur-xs transition-shadow focus-within:border-foreground/40 focus-within:shadow-md">
                  <textarea
                    rows={2}
                    value={customIssueText}
                    onChange={(e) => {
                      setCustomIssueText(e.target.value);
                      setPromptEditedManually(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setCustomIssueText("");
                        setPromptEditedManually(false);
                      } else if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleGeneratePrompt(true);
                      }
                    }}
                    placeholder="Start typing — they'll make room... (paste compiler error, CI log, or describe an issue)"
                    className="w-full resize-none border-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground/80">
                      esc clear · ↵ generate
                    </span>
                    <button
                      type="button"
                      onClick={() => handleGeneratePrompt(true)}
                      title="Generate & refresh agent prompt"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-background transition-transform hover:scale-105 active:scale-95"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Quick-prompt pills */}
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                  {pondQuickPrompts.map((qp) => (
                    <button
                      key={qp.label}
                      type="button"
                      onClick={qp.apply}
                      className="rounded-full border border-border/80 bg-background/90 px-3 py-1 text-xs text-muted-foreground shadow-2xs transition-colors hover:border-foreground/40 hover:text-foreground"
                    >
                      {qp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Action toolbar */}
            <CardHeader className="flex flex-col gap-3 border-b bg-muted/15 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Wrench className="h-3.5 w-3.5 text-amber-500" />
                <span>
                  Active issue: <strong className="text-foreground">{activeIssue?.title ?? "Custom / Manual"}</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <div className="inline-flex items-center rounded-full border bg-background p-0.5 shadow-2xs">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 rounded-full px-2.5 text-xs"
                    onClick={() => handleGeneratePrompt(false)}
                  >
                    <Zap className="mr-1 h-3.5 w-3.5" />
                    Generate
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 rounded-full px-2.5 text-xs"
                    onClick={() => handleGeneratePrompt(true)}
                  >
                    <RefreshCw className="mr-1 h-3.5 w-3.5" />
                    Regenerate
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 rounded-full px-2.5 text-xs"
                    onClick={handleDownloadPrompt}
                  >
                    <Download className="mr-1 h-3.5 w-3.5" />
                    .md
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 rounded-full px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={handleResetBrain}
                    title="Reset AI Brain options"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 rounded-full bg-foreground px-4 text-xs font-medium text-background hover:bg-foreground/90"
                  onClick={handleCopyPrompt}
                >
                  {copiedPrompt ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
                  {copiedPrompt ? "Copied!" : "Copy Prompt"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-5 bg-muted/20 p-4 sm:p-5 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                {/* Detected Issues Card */}
                <div className="rounded-2xl border border-border/70 bg-background p-3.5 shadow-2xs">
                  <div className="mb-2.5 flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold tracking-tight text-foreground">Detected Issues</span>
                      <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                        {detectedIssues.length}
                      </span>
                    </div>
                    <span className="text-[11px] text-muted-foreground">Click to load</span>
                  </div>
                  {detectedIssues.length === 0 ? (
                    <div className="rounded-xl border border-dashed bg-muted/15 p-3.5 text-xs text-muted-foreground">
                      No failed runs or preflight warnings right now. Type any DevOps/release issue above.
                    </div>
                  ) : (
                    <div className="max-h-56 divide-y divide-border/50 overflow-y-auto rounded-xl border border-border/60">
                      {detectedIssues.map((iss) => {
                        const isSelected = activeIssue?.id === iss.id;
                        const isFailure = iss.title.toLowerCase().includes("failed");
                        return (
                          <button
                            key={iss.id}
                            type="button"
                            onClick={() => {
                              setBrainIssue(iss);
                              setCustomIssueText("");
                              setPromptEditedManually(false);
                            }}
                            className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors ${
                              isSelected ? "bg-muted/60" : "bg-background hover:bg-muted/25"
                            }`}
                          >
                            <span
                              className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                                isFailure ? "bg-red-500" : "bg-amber-500"
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-medium text-foreground">{iss.title}</span>
                                <span className="shrink-0 rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[10px] text-muted-foreground">
                                  {iss.source}
                                </span>
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                                {iss.detail}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* DevOps Diagnosis Card */}
                <div className="rounded-2xl border border-border/70 bg-background p-4 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                        <Wrench className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                          Playbook Diagnosis
                        </p>
                        <p className="truncate text-xs font-semibold text-foreground">
                          {activePlaybooks[0]?.label}
                        </p>
                      </div>
                    </div>
                    {brainJobsLoading && (
                      <span className="shrink-0 text-[10px] text-muted-foreground flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" /> Loading jobs
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {activePlaybooks[0]?.diagnosis}
                  </p>
                  {activePlaybooks[0]?.suspectFiles && activePlaybooks[0].suspectFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {activePlaybooks[0].suspectFiles.map((f) => (
                        <span
                          key={f}
                          className="rounded-md border border-border/70 bg-muted/35 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  )}
                  {failedRunJobs.length > 0 && (
                    <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                      {failedRunJobs.map((job) => {
                        const badSteps = (job.steps ?? []).filter(
                          (s) => s.conclusion === "failure" || s.conclusion === "timed_out",
                        );
                        return (
                          <div
                            key={job.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-red-500/20 bg-red-500/[0.04] px-2.5 py-1.5"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-mono text-[11px] font-medium text-red-600 dark:text-red-400">
                                {job.name}
                              </p>
                              <p className="truncate text-[10px] text-muted-foreground">
                                {badSteps.length > 0
                                  ? badSteps.map((s) => `Step #${s.number}: ${s.name}`).join(" · ")
                                  : `Status: ${job.conclusion ?? job.status}`}
                              </p>
                            </div>
                            {job.html_url && (
                              <a
                                href={job.html_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/70 bg-background px-2 py-0.5 text-[10px] font-medium text-foreground hover:bg-muted"
                              >
                                Logs <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Instructions & Skills Card */}
                <div className="rounded-2xl border border-border/70 bg-background p-4 shadow-2xs space-y-3.5">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-foreground">Additional Instructions</Label>
                    <Textarea
                      rows={2}
                      value={additionalInstructions}
                      onChange={(e) => { setAdditionalInstructions(e.target.value); setPromptEditedManually(false); }}
                      placeholder="e.g. Only touch Windows workflow, deploy edge function after fixing, do not bump version..."
                      className="rounded-xl border-border/70 bg-muted/20 text-xs focus-visible:bg-background"
                    />
                  </div>

                  <div className="space-y-2 border-t border-border/60 pt-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold text-foreground">Agent Skills</Label>
                      <span className="text-[11px] text-muted-foreground">{selectedSkills.length} active</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {AGENT_SKILLS_CATALOG.map((sk) => {
                        const active = selectedSkills.includes(sk.id);
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() => { toggleSkill(sk.id); setPromptEditedManually(false); }}
                            title={sk.note}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors border ${
                              active
                                ? "border-foreground/25 bg-muted text-foreground shadow-2xs"
                                : "border-border/70 bg-background text-muted-foreground hover:border-border hover:text-foreground"
                            }`}
                          >
                            {active && <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />}
                            {sk.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col lg:col-span-7">
                <div className="flex flex-1 flex-col rounded-2xl border border-border/70 bg-background shadow-2xs overflow-hidden">
                  {/* Segmented controls bar */}
                  <div className="border-b border-border/60 bg-muted/15 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex flex-wrap items-center gap-0.5 rounded-full border border-border/70 bg-background p-0.5">
                        {(Object.keys(PROMPT_MODE_META) as PromptMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => { setPromptMode(mode); setPromptEditedManually(false); }}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              promptMode === mode
                                ? "bg-foreground text-background shadow-2xs"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {PROMPT_MODE_META[mode].label}
                          </button>
                        ))}
                      </div>
                      <div className="inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-background p-0.5">
                        {(["strict", "standard", "minimal"] as VerifyLevel[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => { setVerifyLevel(lvl); setPromptEditedManually(false); }}
                            className={`rounded-full px-2.5 py-1 text-[10px] font-medium capitalize transition-colors ${
                              verifyLevel === lvl
                                ? "bg-muted text-foreground shadow-2xs"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-muted-foreground mr-1">Context:</span>
                      {([
                        ["DevOps Playbook", includePlaybook, setIncludePlaybook],
                        ["Failed Jobs & Steps", includeJobs, setIncludeJobs],
                        ["Repo & Preflight", includeContext, setIncludeContext],
                      ] as const).map(([label, checked, setter]) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => {
                            setter(!checked);
                            setPromptEditedManually(false);
                          }}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                            checked
                              ? "border-border bg-background text-foreground font-medium shadow-2xs"
                              : "border-transparent bg-transparent text-muted-foreground hover:bg-background/60"
                          }`}
                        >
                          <Check className={`h-3 w-3 ${checked ? "text-emerald-600 dark:text-emerald-400" : "opacity-30"}`} />
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Prompt editor paper */}
                  <div className="flex flex-1 flex-col p-3.5">
                    <Textarea
                      value={displayedPrompt}
                      onChange={(e) => {
                        setPromptDraft(e.target.value);
                        setPromptEditedManually(true);
                      }}
                      rows={20}
                      className="min-h-[420px] flex-1 resize-none border-0 bg-transparent p-1 font-mono text-xs leading-relaxed text-foreground focus-visible:ring-0"
                    />
                  </div>

                  {/* Quiet footer metadata */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-muted/10 px-4 py-2 text-[11px] text-muted-foreground">
                    <span>
                      Prompt Architect · {PROMPT_MODE_META[promptMode].label} · Verify: <span className="capitalize">{verifyLevel}</span>
                      {promptEditedManually && (
                        <span className="ml-2 font-medium text-amber-600 dark:text-amber-400">
                          · Manual edits active
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[10px]">
                      {displayedPrompt.length.toLocaleString()} chars
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {/* New Release Builder Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Rocket className="h-4 w-4" /> New Desktop Release
            </DialogTitle>
            <DialogDescription>
              Select target platforms, version, and release notes for <span className="font-mono">{status.branch}</span>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="release-version">Target Version</Label>
                {currentVersion && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setVersion(bumpVersion(currentVersion, "patch"))}
                      className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                    >
                      +Patch ({bumpVersion(currentVersion, "patch")})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVersion(bumpVersion(currentVersion, "minor"))}
                      className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                    >
                      +Minor
                    </button>
                    <button
                      type="button"
                      onClick={() => setVersion(bumpVersion(currentVersion, "major"))}
                      className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                    >
                      +Major
                    </button>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <Input
                  id="release-version"
                  placeholder={recommended || "x.y.z"}
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                />
                {recommended && (
                  <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setVersion(recommended)}>
                    {recommended}
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {recommendedReason
                  ? `Suggested: ${recommended} — ${recommendedReason}.`
                  : "Semver, must be greater than current version unless force re-releasing."}
              </p>
              {latestFailedVersion && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-red-500/25 bg-red-500/[0.05] px-3 py-2 text-xs">
                  <span className="text-muted-foreground">
                    Last failed build:{" "}
                    <span className="font-mono font-semibold text-red-600 dark:text-red-400">
                      v{latestFailedVersion}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setVersion(latestFailedVersion);
                      setForceReRelease(true);
                      toast.success(`Loaded failed v${latestFailedVersion} with Force re-release enabled`);
                    }}
                    className="shrink-0 rounded-full border border-red-500/30 bg-background px-2.5 py-0.5 text-[11px] font-medium text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
                  >
                    Use failed v{latestFailedVersion}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Target Platforms</Label>
                <button
                  type="button"
                  onClick={() => setTargetPlatforms(["windows", "macos", "linux"])}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    isAllPlatforms
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All Platforms (Combined)
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DESKTOP_PLATFORM_OPTIONS.map((opt) => {
                  const selected = targetPlatforms.includes(opt.id);
                  const OsIcon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleTargetPlatform(opt.id)}
                      className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all ${
                        selected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:bg-muted/50"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <OsIcon className="h-3.5 w-3.5" />
                        <span className={`h-1.5 w-1.5 rounded-full ${selected ? "bg-primary" : "bg-muted-foreground/30"}`} />
                      </div>
                      <span className="mt-1.5 text-xs font-semibold">{opt.label}</span>
                      <span className="text-[10px] opacity-75">{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
              {!isAllPlatforms && (
                <p className="text-[11px] text-muted-foreground">
                  Partial release: only {platformSummaryLabel} will be built. Existing{" "}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">latest.json</code> entries for other OSes are preserved.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 rounded-xl border bg-muted/20 px-3 py-2 text-xs">
              <input
                type="checkbox"
                id="force-re-release"
                checked={forceReRelease}
                onChange={(e) => setForceReRelease(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <label htmlFor="force-re-release" className="cursor-pointer select-none text-muted-foreground">
                <span className="font-medium text-foreground">Force re-release</span> (overwrites tag/release if already created)
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="release-notes">Release notes</Label>
                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-md border bg-muted/30 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setNotesTab("write")}
                      className={`rounded px-2 py-0.5 transition-colors ${
                        notesTab === "write" ? "bg-background font-medium text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Write
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotesTab("preview")}
                      className={`rounded px-2 py-0.5 transition-colors ${
                        notesTab === "preview" ? "bg-background font-medium text-foreground shadow-2xs" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Preview
                    </button>
                  </div>
                  <button
                    type="button"
                    className="flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-40"
                    disabled={generating || !whatsnew || whatsnew.counts.total === 0}
                    onClick={async () => {
                      setGenerating(true);
                      try {
                        const fresh = await qc.fetchQuery({
                          queryKey: ["admin", "releases", "whatsnew"],
                          queryFn: releaseApi.whatsnew,
                          staleTime: 0,
                        });
                        if (fresh.counts.total === 0) {
                          toast.error("No commits since the last tag — nothing to generate.");
                          return;
                        }
                        setNotes(generateNotes(fresh, suggested || ""));
                        toast.success(`Generated from ${fresh.counts.total} commits`);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message.slice(0, 200) : "Refresh failed");
                      } finally {
                        setGenerating(false);
                      }
                    }}
                  >
                    {generating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                    {generating ? "Fetching…" : "Auto-generate"}
                  </button>
                </div>
              </div>
              {notesTab === "write" ? (
                <Textarea
                  id="release-notes"
                  rows={6}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Write release notes or auto-generate from commits…"
                />
              ) : (
                <div className="min-h-[140px] max-h-[220px] overflow-y-auto rounded-md border bg-muted/10 p-3 text-sm">
                  {shipNotes
                    ? <MarkdownBody body={shipNotes} className="space-y-1.5 text-xs leading-relaxed" />
                    : <p className="text-xs text-muted-foreground">Nothing to preview yet.</p>}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            <Button
              variant="outline"
              disabled={!suggested || !shipNotes}
              onClick={() => setPreviewOpen(true)}
            >
              <Eye className="mr-2 h-4 w-4" />
              In-app dialog preview
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button
                disabled={!suggested || trigger.isPending}
                onClick={() => {
                  setCreateOpen(false);
                  setConfirmOpen(true);
                }}
              >
                <Rocket className="mr-2 h-4 w-4" />
                Build {suggested ? `desktop-v${suggested}` : ""}
                {!isAllPlatforms && ` (${targetPlatforms.map((id) => DESKTOP_PLATFORM_OPTIONS.find((p) => p.id === id)?.short).join(" + ")})`}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── User-view preview: the post-update What's New modal ── */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-500/30 bg-blue-500/5 px-3 py-2 text-xs text-muted-foreground">
            <Eye className="h-3.5 w-3.5 shrink-0 text-blue-500" />
            Preview — this exact modal appears once for every user after they update to desktop-v{suggested}. Dismissal is remembered per version.
          </div>
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Rocket className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold leading-tight">Noska Desktop v{suggested}</p>
                  <p className="text-[11px] text-muted-foreground">Release notes · v{suggested}</p>
                </div>
              </div>
              <X className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="max-h-[45vh] overflow-y-auto px-4 py-3 text-sm text-foreground">
              {shipNotes
                ? <MarkdownBody body={shipNotes} className="space-y-2 text-[13px] leading-relaxed" />
                : <p className="text-xs text-muted-foreground">No notes yet — generate or write them to see the preview.</p>}
            </div>
            <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                Full release on GitHub <ExternalLink className="h-3 w-3" />
              </span>
              <span className="flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground">
                <Sparkles className="h-3 w-3" /> Got it
              </span>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Release desktop-v{version.trim() || suggested}?</DialogTitle>
            <DialogDescription>
              This commits version bumps to <span className="font-mono">{status.branch}</span>, tags the
              repository and starts a {isAllPlatforms ? "full cross-platform" : platformSummaryLabel} build. Only admins can trigger releases.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            The build uploads a draft release first; publishing to the public distribution repo runs
            automatically after all platform jobs succeed.
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button onClick={() => trigger.mutate()} disabled={trigger.isPending}>
              {trigger.isPending ? "Triggering…" : "Confirm release"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>
      )}
    </div>
  );
}

/* ── Mobile (iOS/Android) builds panel ─────────────────────────────────── */

function MobileAssetRow({ asset }: { asset: { name: string; size: number; browser_download_url: string } }) {
  const mb = asset.size > 0 ? `${(asset.size / (1024 * 1024)).toFixed(1)} MB` : null;
  const kind = /\.apk$/i.test(asset.name)
    ? { label: "APK", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400" }
    : /\.aab$/i.test(asset.name)
      ? { label: "AAB", cls: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" }
      : /\.ipa$/i.test(asset.name)
        ? { label: "IPA", cls: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400" }
        : { label: "File", cls: "" };
  return (
    <a
      href={asset.browser_download_url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs transition-colors hover:bg-muted/50"
    >
      <Badge className={kind.cls}>{kind.label}</Badge>
      <span className="min-w-0 flex-1 truncate font-mono" title={asset.name}>{asset.name}</span>
      {mb && <span className="shrink-0 text-muted-foreground">{mb}</span>}
      <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
    </a>
  );
}

/** Build + QA utility: composes noska:// deep links and their web fallbacks. */
function DeepLinkBuilder() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [pageId, setPageId] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const deepLink = pageId.trim()
    ? `noska://workspace/${workspaceId.trim() || "WORKSPACE_ID"}/page/${pageId.trim()}`
    : workspaceId.trim()
      ? `noska://workspace/${workspaceId.trim()}`
      : "";
  const webFallback = pageId.trim()
    ? `https://www.noska.me/link/workspace/${workspaceId.trim() || "WORKSPACE_ID"}/page/${pageId.trim()}`
    : workspaceId.trim()
      ? `https://www.noska.me/link/workspace/${workspaceId.trim()}`
      : "";

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 1500);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Copy failed — select the text manually");
    }
  };

  const input = "w-full rounded-lg border bg-transparent px-3 py-2 font-mono text-xs outline-none focus:ring-1 focus:ring-primary";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Link2 className="h-4 w-4" /> Deep-link builder
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Compose <span className="font-mono">noska://</span> links for mobile QA — the installed app opens
          straight to the content; the web fallback works when it isn't installed.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            className={input}
            placeholder="workspace id (UUID)"
            value={workspaceId}
            onChange={(e) => setWorkspaceId(e.target.value)}
          />
          <Input
            className={input}
            placeholder="page id (optional)"
            value={pageId}
            onChange={(e) => setPageId(e.target.value)}
          />
        </div>
        {deepLink && (
          <div className="space-y-1.5">
            {[
              ["App link", deepLink],
              ["Web fallback", webFallback],
            ].map(([label, url]) => (
              <div key={label} className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2">
                <span className="w-20 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
                <code className="min-w-0 flex-1 truncate text-xs">{url}</code>
                <Button variant="ghost" size="sm" className="h-7 shrink-0 px-2" onClick={() => void copy(label, url)}>
                  {copied === label ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MobileReleasesPanel() {
  const qc = useQueryClient();
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState("");
  const [forceReRelease, setForceReRelease] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: mobile, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ["admin", "releases", "mobile-status"],
    queryFn: releaseApi.mobileStatus,
    refetchInterval: 10000,
    retry: 1,
  });

  const trigger = useMutation({
    mutationFn: () => releaseApi.mobileTrigger(version.trim(), notes.trim() || undefined, forceReRelease),
    onSuccess: (result) => {
      toast.success(`Mobile build ${result.tag} triggered — iOS + Android builds started`);
      setConfirmOpen(false);
      setNotes("");
      qc.invalidateQueries({ queryKey: ["admin", "releases", "mobile-status"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message.slice(0, 300) : "Mobile build trigger failed");
    },
  });

  const deleteRelease = useMutation({
    mutationFn: (tag: string) => releaseApi.deleteRelease(tag, true),
    onSuccess: (_r, tag) => {
      toast.success(`Mobile release ${tag} and git tag deleted`);
      qc.invalidateQueries({ queryKey: ["admin", "releases", "mobile-status"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message.slice(0, 200) : "Delete failed"),
  });

  if (isError) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    return (
      <div className="rounded-xl border border-yellow-300 bg-yellow-50 p-6 text-center dark:border-yellow-700 dark:bg-yellow-900/20">
        <AlertTriangle className="mx-auto h-8 w-8 text-yellow-600" />
        <h3 className="mt-2 text-sm font-semibold">Mobile builds unavailable</h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">{msg.slice(0, 250)}</p>
      </div>
    );
  }

  if (isLoading || !mobile) {
    return <LoadingState count={5} />;
  }

  const activeRun = mobile.runs.find((r) => r.status === "in_progress" || r.status === "queued");
  const pipelineReady = mobile.workflowOnBranch && mobile.androidProject === "committed";
  const canTrigger = Boolean(mobile.currentVersion) && pipelineReady;
  const draftCount = mobile.releases.filter((r) => r.draft).length;

  return (
    <div className="space-y-6">
      {activeRun && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-blue-500/30 bg-blue-500/[0.06] px-4 py-3.5"
        >
          <Loader2 className="h-5 w-5 shrink-0 animate-spin text-blue-500" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Mobile build in progress — {activeRun.head_branch ?? "manual"}</p>
            <p className="text-xs text-muted-foreground">
              Started {new Date(activeRun.created_at).toLocaleString()} · Android (APK/AAB) + iOS build in one workflow
            </p>
          </div>
          <a href={activeRun.html_url} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm" className="rounded-full">
              Watch run <ExternalLink className="ml-1.5 h-3 w-3" />
            </Button>
          </a>
        </motion.div>
      )}

      {/* Mobile Overview Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
          <p className="text-[11px] font-medium text-muted-foreground">Target App Version</p>
          <p className="mt-1 font-mono text-lg font-semibold">v{mobile.currentVersion ?? "—"}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Branch: {mobile.branch}</p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
          <p className="text-[11px] font-medium text-muted-foreground">Pipeline Status</p>
          <div className="mt-1 flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${pipelineReady ? "bg-emerald-500" : "bg-amber-500"}`} />
            <p className="text-lg font-semibold">{pipelineReady ? "Ready" : "Setup Needed"}</p>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Android {mobile.androidProject === "committed" ? "✓" : "✗"} · iOS {mobile.iosProject === "committed" ? "✓" : "init on CI"}
          </p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
          <p className="text-[11px] font-medium text-muted-foreground">Recent Mobile Runs</p>
          <p className="mt-1 text-lg font-semibold">{mobile.runs.length}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {mobile.runs[0] ? `Latest: ${mobile.runs[0].conclusion ?? mobile.runs[0].status ?? "unknown"}` : "No runs yet"}
          </p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
          <p className="text-[11px] font-medium text-muted-foreground">Staged Releases</p>
          <p className="mt-1 text-lg font-semibold">{mobile.releases.length}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {draftCount > 0 ? `${draftCount} draft${draftCount > 1 ? "s" : ""} awaiting publish` : "All published"}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Trigger + pipeline status */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="rounded-2xl border-border/80 shadow-2xs">
            <CardHeader className="border-b bg-muted/15 pb-3.5">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-lime-300 dark:bg-zinc-100 dark:text-zinc-900">
                  <Smartphone className="h-3.5 w-3.5" />
                </span>
                Trigger a mobile build
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="space-y-1.5">
                <Label htmlFor="mobile-version" className="text-xs font-semibold">Version</Label>
                <div className="flex gap-2">
                  <Input
                    id="mobile-version"
                    placeholder={mobile.currentVersion ?? "x.y.z"}
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    className="rounded-xl font-mono text-sm"
                  />
                  {mobile.currentVersion && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 rounded-xl font-mono text-xs"
                      onClick={() => setVersion(mobile.currentVersion!)}
                    >
                      Use {mobile.currentVersion}
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Mobile builds ship the repo <span className="font-medium text-foreground">as-is</span> — version must match{" "}
                  <span className="font-mono">{mobile.currentVersion ?? "?"}</span>. Bump versions with a Desktop release first.
                </p>
              </div>

              <div className="flex items-center gap-2.5 rounded-xl border bg-muted/20 px-3 py-2.5 text-xs">
                <input
                  type="checkbox"
                  id="force-mobile-re-release"
                  checked={forceReRelease}
                  onChange={(e) => setForceReRelease(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                />
                <label htmlFor="force-mobile-re-release" className="cursor-pointer select-none text-muted-foreground">
                  <span className="font-medium text-foreground">Force re-build</span> (replaces mobile tag if exists)
                </label>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mobile-notes" className="text-xs font-semibold">Tag message (optional)</Label>
                <Textarea
                  id="mobile-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="What this mobile build is for…"
                  className="rounded-xl text-xs"
                />
              </div>

              <Button
                className="w-full rounded-full"
                disabled={!canTrigger || trigger.isPending}
                onClick={() => setConfirmOpen(true)}
              >
                {trigger.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Rocket className="mr-2 h-4 w-4" />}
                {trigger.isPending ? "Triggering…" : `Build mobile-v${version.trim() || mobile.currentVersion || "…"}`}
              </Button>
              {!pipelineReady && (
                <p className="flex items-start gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-2.5 text-xs text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {mobile.workflowOnBranch
                    ? "The native projects (src-tauri/gen) aren't committed to the branch yet — commit gen/android (and gen/apple once initialized) first."
                    : "build-mobile.yml isn't on the default branch yet."}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Tagging <span className="font-mono">mobile-v…</span> starts one workflow that builds Android
                (APK + AAB) and iOS, then stages a <span className="font-medium text-foreground">draft pre-release</span> with the
                artifacts — publish it after review.
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/80 shadow-2xs">
            <CardHeader className="border-b bg-muted/15 pb-3.5">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4" /> Mobile pipeline
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              {([
                ["Workflow on branch", mobile.workflowOnBranch ? "build-mobile.yml found" : "build-mobile.yml missing", mobile.workflowOnBranch],
                ["Android project", mobile.androidProject === "committed" ? "gen/android committed" : "gen/android not committed", mobile.androidProject === "committed"],
                ["iOS project", mobile.iosProject === "committed" ? "gen/apple committed" : "gen/apple not committed (builds generate it; commit after first macOS init)", mobile.iosProject === "committed"],
                ["noska:// scheme", mobile.schemeRegistered === null ? "manifest not found" : mobile.schemeRegistered ? "registered in AndroidManifest" : "missing — run mobile:patch", mobile.schemeRegistered === true],
              ] as const).map(([label, detail, ok]) => (
                <div key={label} className="flex items-start gap-2.5 rounded-xl border bg-muted/20 px-3 py-2.5">
                  {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold">{label}</p>
                    <p className="text-[11px] text-muted-foreground">{detail}</p>
                  </div>
                </div>
              ))}
              {(mobile.storeLinks.appStore || mobile.storeLinks.googlePlay) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {mobile.storeLinks.appStore && (
                    <a href={mobile.storeLinks.appStore} target="_blank" rel="noopener noreferrer">
                      <Button variant="outline" size="sm" className="rounded-full">
                        <Smartphone className="mr-1.5 h-3.5 w-3.5" /> App Store <ExternalLink className="ml-1.5 h-3 w-3" />
                      </Button>
                    </a>
                  )}
                  {mobile.storeLinks.googlePlay && (
                    <a href={mobile.storeLinks.googlePlay} target="_blank" rel="noopener noreferrer">
                      <Button variant="outline" size="sm" className="rounded-full">
                        Google Play <ExternalLink className="ml-1.5 h-3 w-3" />
                      </Button>
                    </a>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <DeepLinkBuilder />
        </div>

        {/* Runs + releases */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="rounded-2xl border-border/80 shadow-2xs overflow-hidden">
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b bg-muted/15 py-3.5">
              <CardTitle className="text-sm font-semibold">Mobile Workflow Runs (live)</CardTitle>
              <Button variant="ghost" size="sm" className="h-8 rounded-full" onClick={() => refetch()} disabled={isRefetching}>
                <RefreshCw className={`h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`} />
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {mobile.runs.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title={mobile.runsError ? "Runs unavailable" : "No mobile builds yet"}
                    description={mobile.runsError ?? "Trigger a mobile build to see runs here."}
                  />
                </div>
              ) : (
                <div className="divide-y">
                  {mobile.runs.slice(0, 8).map((run) => <RunRow key={run.id} run={run} />)}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/80 shadow-2xs overflow-hidden">
            <CardHeader className="border-b bg-muted/15 py-3.5">
              <CardTitle className="text-sm font-semibold">Mobile Releases</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {mobile.releases.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title="No mobile releases"
                    description="Draft mobile pre-releases (APK/AAB/IPA) appear here after a tagged build completes."
                  />
                </div>
              ) : (
                <div className="divide-y">
                  {mobile.releases.slice(0, 8).map((release) => (
                    <div key={release.id} className="px-4 py-3.5 transition-colors hover:bg-muted/25">
                      <div className="flex items-center gap-3">
                        <a
                          href={release.html_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-w-0 flex-1 items-center gap-3"
                        >
                          <PackageOpen className="h-5 w-5 shrink-0 text-muted-foreground" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold">{release.name ?? release.tag_name}</span>
                              {release.draft && <Badge variant="secondary" className="rounded-full text-[10px]">Draft</Badge>}
                              {release.prerelease && <Badge variant="outline" className="rounded-full text-[10px]">Pre-release</Badge>}
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {new Date(release.published_at ?? release.created_at).toLocaleString()}
                            </p>
                          </div>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        </a>
                        <button
                          type="button"
                          title="Delete this mobile release & remove its git tag"
                          disabled={deleteRelease.isPending}
                          onClick={() => {
                            if (window.confirm(`Delete mobile release ${release.tag_name}? This removes the release and its git tag.`)) {
                              deleteRelease.mutate(release.tag_name);
                            }
                          }}
                          className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-500 disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      {release.assets.length > 0 && (
                        <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                          {release.assets.map((a) => <MobileAssetRow key={a.name} asset={a} />)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Build mobile-v{version.trim() || mobile.currentVersion}?</DialogTitle>
            <DialogDescription>
              This tags <span className="font-mono">mobile-v{version.trim() || mobile.currentVersion}</span> on{" "}
              <span className="font-mono">{mobile.branch}</span> and starts the iOS + Android build workflow.
              Artifacts land in a draft pre-release for review.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            Desktop releases are unaffected — mobile builds share the app version but are shipped independently.
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button onClick={() => trigger.mutate()} disabled={trigger.isPending}>
              {trigger.isPending ? "Triggering…" : "Confirm mobile build"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default ReleasesPage;
