import React, { useMemo, useState } from "react";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import { FloatingPortal } from "./ui/FloatingPortal";
import {
  ArrowUpRight,
  BookOpen,
  Bug,
  CheckCircle2,
  Compass,
  FilePlus2,
  Globe,
  Keyboard,
  Layers,
  Lightbulb,
  MessageSquare,
  Mic,
  Network,
  Rocket,
  Scissors,
  Search,
  Sparkles,
  Wrench,
  X,
  Zap,
} from "lucide-react";

interface HelpCenterModalProps {
  isOpen?: boolean;
  onClose: () => void;
}

type HelpTabId = "start" | "editor" | "shortcuts" | "ai" | "canvas" | "release" | "ticket";

const TABS: Array<{ id: HelpTabId; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: "start", label: "Getting Started", icon: Rocket },
  { id: "editor", label: "Editor & Resize", icon: Layers },
  { id: "shortcuts", label: "Shortcuts", icon: Keyboard },
  { id: "ai", label: "AI Guide", icon: Sparkles },
  { id: "canvas", label: "Canvas & Graph", icon: Network },
  { id: "release", label: "What's New", icon: Zap },
  { id: "ticket", label: "Report / Request", icon: MessageSquare },
];

const GETTING_STARTED_STEPS = [
  {
    step: "01",
    title: "Create your first page",
    desc: "Click + in the sidebar or press Ctrl+N to start a clean document.",
    kbd: "Ctrl+N",
  },
  {
    step: "02",
    title: "Use slash commands",
    desc: "Type / in any block for headings, to-dos, code, databases, and embeds.",
    kbd: "/",
  },
  {
    step: "03",
    title: "Configure Noska AI",
    desc: "Open Settings → Noska AI to connect your API key or use ai-proxy.",
    kbd: "AI",
  },
  {
    step: "04",
    title: "Explore stacked columns",
    desc: "Alt+Click any page in the sidebar to open documents side-by-side.",
    kbd: "Alt+Click",
  },
  {
    step: "05",
    title: "Pin Noska Spaces widgets",
    desc: "Keep floating Tasks, Notes, Calendar, Focus, and AI widgets on your desktop.",
    kbd: "Spaces",
  },
  {
    step: "06",
    title: "Command Palette",
    desc: "Press Ctrl+K anytime to jump to pages, run actions, or switch workspaces.",
    kbd: "Ctrl+K",
  },
];

const SHORTCUT_GROUPS = [
  {
    category: "Navigation",
    items: [
      { keys: "Ctrl+K", desc: "Open Command Palette & Search" },
      { keys: "Ctrl+N", desc: "Create new page" },
      { keys: "Ctrl+\\", desc: "Toggle sidebar" },
      { keys: "Ctrl+Shift+L", desc: "Toggle light / dark theme" },
      { keys: "Alt+Click", desc: "Open page in stacked column" },
    ],
  },
  {
    category: "Editing",
    items: [
      { keys: "/", desc: "Open slash command menu" },
      { keys: "Enter", desc: "Insert new block below" },
      { keys: "Tab", desc: "Indent list item" },
      { keys: "Shift+Tab", desc: "Outdent list item" },
      { keys: "Ctrl+D", desc: "Duplicate current block" },
      { keys: "Ctrl+Z", desc: "Undo last edit" },
    ],
  },
  {
    category: "AI & Capture",
    items: [
      { keys: "Ctrl+Shift+V", desc: "Voice Capture dictation" },
      { keys: "Ctrl+Shift+C", desc: "Open Web Clipper" },
      { keys: "Ctrl+Shift+E", desc: "Export current page" },
      { keys: "Ctrl+Shift+R", desc: "Rename current page" },
      { keys: "Ctrl+Shift+P", desc: "Move page to workspace" },
    ],
  },
];

const EDITOR_CAPABILITIES = [
  {
    title: "5-Directional Free Resizing",
    badge: "Fluid",
    desc: "Hover over embeds, code, tables, or databases to reveal left/right bars, bottom pill, and corner handles. Double-click to reset.",
  },
  {
    title: "Symmetric Margin Breakout",
    badge: "Layout",
    desc: "Drag wider than the reading column to expand smoothly into both margins with 1:1 cursor tracking.",
  },
  {
    title: "Interactive Sandboxed Blocks",
    badge: "New",
    desc: "Type /interactive to embed live KPI cards, charts, timers, and forms directly inside a document.",
  },
  {
    title: "33+ Ecosystem Embeds",
    badge: "Connected",
    desc: "Paste Figma, Miro, Excalidraw, Loom, YouTube, CodePen, or PDF links with responsive auto-sizing.",
  },
];

const AI_GUIDES = [
  { title: "AI Chat Panel", icon: MessageSquare, desc: "Converse with YoYo in the right rail to brainstorm, summarize pages, or draft structured docs." },
  { title: "Ghost Writer", icon: Sparkles, desc: "Inline completions as you type. Press Tab to accept or Escape to dismiss." },
  { title: "Selection Actions", icon: Compass, desc: "Highlight any text to Improve, Summarize, Explain, Translate, or Extract Tasks." },
  { title: "Voice Capture", icon: Mic, desc: "Press Ctrl+Shift+V or click the mic to transcribe speech directly into blocks." },
  { title: "Web Clipper", icon: Scissors, desc: "Use Ctrl+Shift+C to pull clean articles and references from any URL." },
  { title: "Meeting Notes", icon: FilePlus2, desc: "Generate structured agendas, decisions, and action items in one click." },
];

export function HelpCenterModal({ isOpen = true, onClose }: HelpCenterModalProps) {
  const [tab, setTab] = useState<HelpTabId>("start");
  const [helpQuery, setHelpQuery] = useState("");
  const [ticketType, setTicketType] = useState<"bug" | "feature" | "improvement">("bug");
  const [ticketTitle, setTicketTitle] = useState("");
  const [ticketBody, setTicketBody] = useState("");
  const [ticketSubmitted, setTicketSubmitted] = useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const normalizedQuery = helpQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    const hits: Array<{ tab: HelpTabId; section: string; title: string; detail: string; kbd?: string }> = [];
    for (const s of GETTING_STARTED_STEPS) {
      if (s.title.toLowerCase().includes(normalizedQuery) || s.desc.toLowerCase().includes(normalizedQuery)) {
        hits.push({ tab: "start", section: "Getting Started", title: s.title, detail: s.desc, kbd: s.kbd });
      }
    }
    for (const g of SHORTCUT_GROUPS) {
      for (const item of g.items) {
        if (item.desc.toLowerCase().includes(normalizedQuery) || item.keys.toLowerCase().includes(normalizedQuery)) {
          hits.push({ tab: "shortcuts", section: `Shortcuts · ${g.category}`, title: item.desc, detail: "", kbd: item.keys });
        }
      }
    }
    for (const a of AI_GUIDES) {
      if (a.title.toLowerCase().includes(normalizedQuery) || a.desc.toLowerCase().includes(normalizedQuery)) {
        hits.push({ tab: "ai", section: "AI Guide", title: a.title, detail: a.desc });
      }
    }
    for (const e of EDITOR_CAPABILITIES) {
      if (e.title.toLowerCase().includes(normalizedQuery) || e.desc.toLowerCase().includes(normalizedQuery)) {
        hits.push({ tab: "editor", section: "Editor & Resize", title: e.title, detail: e.desc });
      }
    }
    return hits;
  }, [normalizedQuery]);

  if (!isOpen) return null;

  return (
    <FloatingPortal open={isOpen} onClose={onClose}>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[9999] pointer-events-auto flex items-center justify-center bg-black/45 p-5 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
        className="relative flex h-[min(calc(100vh-40px),740px)] w-[960px] max-w-[calc(100vw-32px)] overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.28)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close help"
          className="absolute right-5 top-5 z-30 grid h-8 w-8 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
        >
          <X size={15} />
        </button>

        {/* Warm Editorial Sidebar */}
        <aside className="flex w-[240px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface-1)] p-4 select-none">
          <div className="mb-3 px-2 pt-1">
            <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
              Help Centre
            </div>
            <div className="mt-0.5 text-base font-normal font-serif text-[var(--text)]">
              Guides &amp; Shortcuts
            </div>
          </div>

          <div className="pb-3">
            <div className="relative">
              <Search
                size={13}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                value={helpQuery}
                onChange={(e) => setHelpQuery(e.target.value)}
                placeholder="Search all guides..."
                aria-label="Search help"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] py-1.5 pl-8 pr-7 text-xs text-[var(--text)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--border-hover)]"
              />
              {helpQuery && (
                <button
                  type="button"
                  onClick={() => setHelpQuery("")}
                  aria-label="Clear help search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto scrollbar-none">
            <LayoutGroup id="help-tab">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = !normalizedQuery && tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setHelpQuery("");
                      setTab(t.id);
                    }}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium outline-none transition cursor-pointer ${
                      active
                        ? "bg-[var(--surface-2)] text-[var(--text)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--surface-2)]/60 hover:text-[var(--text)]"
                    }`}
                  >
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)]">
                      <Icon size={13} />
                    </span>
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </LayoutGroup>
          </nav>

          <div className="mt-3 rounded-xl border border-[var(--border)] bg-white/80 p-3 text-[11px] text-[var(--text-secondary)]">
            <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Quick Tip
            </div>
            <p className="mt-1 leading-relaxed">
              Press <kbd className="rounded border border-[var(--border)] bg-[var(--surface-1)] px-1 font-mono text-[10px]">Ctrl+K</kbd>{" "}
              anywhere to search pages &amp; actions.
            </p>
          </div>
        </aside>

        {/* Main Content Canvas */}
        <main className="relative min-w-0 flex-1 overflow-y-auto scrollbar-thin bg-[var(--surface-1)] text-[var(--text)]">
          {normalizedQuery ? (
            <div className="p-8 pt-7 space-y-5 max-w-2xl">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                  Search Results
                </div>
                <h2 className="mt-1 text-2xl font-normal font-serif text-[var(--text)]">
                  {searchResults.length} {searchResults.length === 1 ? "match" : "matches"} for &ldquo;{helpQuery.trim()}&rdquo;
                </h2>
              </div>

              {searchResults.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-1)] p-8 text-center text-xs text-[var(--text-secondary)]">
                  No guides or shortcuts matched your search. Try &ldquo;Ctrl&rdquo;, &ldquo;AI&rdquo;, or &ldquo;resize&rdquo;.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)]">
                  {searchResults.map((hit, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setTab(hit.tab);
                        setHelpQuery("");
                      }}
                      className="flex w-full items-center justify-between gap-4 bg-[var(--surface-1)] px-4 py-3 text-left hover:bg-[var(--surface-1)] transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] text-[var(--text-muted)]">{hit.section}</div>
                        <div className="text-sm font-medium text-[var(--text)]">{hit.title}</div>
                        {hit.detail && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{hit.detail}</p>}
                      </div>
                      {hit.kbd && (
                        <kbd className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1 font-mono text-[11px] text-[var(--text)]">
                          {hit.kbd}
                        </kbd>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
                className="p-8 pt-7"
              >
                {tab === "start" && (
                  <div className="space-y-6 max-w-2xl">
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                        WELCOME TO NOSKA
                      </span>
                      <h2 className="mt-1 text-3xl font-normal font-serif tracking-tight text-[var(--text)]">
                        Your AI-powered thinking workspace
                      </h2>
                      <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
                        Write, organize databases, pin floating desktop widgets, and collaborate with AI agents — all in one calm workspace.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {GETTING_STARTED_STEPS.map((item) => (
                        <div
                          key={item.step}
                          className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 transition hover:border-[#d5cfc3]"
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#E3CFB3]/60 font-mono text-[11px] font-bold text-[var(--text)]">
                                {item.step}
                              </span>
                              <kbd className="rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                                {item.kbd}
                              </kbd>
                            </div>
                            <h3 className="mt-3 text-sm font-semibold text-[var(--text)]">{item.title}</h3>
                            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{item.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {tab === "editor" && (
                  <div className="space-y-6 max-w-2xl">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                        DOCUMENT ENGINE
                      </span>
                      <h2 className="mt-1 text-3xl font-normal font-serif text-[var(--text)]">
                        Editor &amp; Free Resize Guide
                      </h2>
                      <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)]">
                        Master freeform block resizing, breakout layouts, animated checklists, and interactive sandboxes.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      {EDITOR_CAPABILITIES.map((item) => (
                        <div
                          key={item.title}
                          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[var(--text)]">{item.title}</h3>
                            <span className="rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-[var(--text-secondary)]">
                              {item.badge}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{item.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {tab === "shortcuts" && (
                  <div className="space-y-6 max-w-2xl">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                        REFERENCE
                      </span>
                      <h2 className="mt-1 text-3xl font-normal font-serif text-[var(--text)]">
                        Keyboard Shortcuts
                      </h2>
                    </div>

                    <div className="space-y-5">
                      {SHORTCUT_GROUPS.map((group) => (
                        <div key={group.category} className="space-y-2">
                          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            {group.category}
                          </div>
                          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)]">
                            {group.items.map((item) => (
                              <div
                                key={item.keys}
                                className="flex items-center justify-between bg-[var(--surface-1)] px-4 py-2.5"
                              >
                                <span className="text-xs sm:text-sm text-[var(--text)]">{item.desc}</span>
                                <kbd className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--text)] shadow-2xs">
                                  {item.keys}
                                </kbd>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {tab === "ai" && (
                  <div className="space-y-6 max-w-2xl">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                        INTELLIGENCE
                      </span>
                      <h2 className="mt-1 text-3xl font-normal font-serif text-[var(--text)]">
                        AI Features Guide
                      </h2>
                      <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)]">
                        Built-in AI capabilities routed securely through Noska&apos;s ai-proxy.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      {AI_GUIDES.map((item) => {
                        const Icon = item.icon;
                        return (
                          <div
                            key={item.title}
                            className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 space-y-2"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)]">
                                <Icon size={14} />
                              </span>
                              <h3 className="text-sm font-semibold text-[var(--text)]">{item.title}</h3>
                            </div>
                            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{item.desc}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {tab === "canvas" && (
                  <div className="space-y-6 max-w-2xl">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                        VISUAL THINKING
                      </span>
                      <h2 className="mt-1 text-3xl font-normal font-serif text-[var(--text)]">
                        Canvas &amp; Knowledge Graph
                      </h2>
                    </div>

                    <div className="space-y-3">
                      {[
                        { title: "Canvas Mode", desc: "Switch any page to Canvas view for freeform visual boards, connected cards, and spatial diagrams." },
                        { title: "Knowledge Graph", desc: "Visualize links across your workspace based on shared tags, backlinks, and mentions." },
                        { title: "Inline Databases", desc: "Type /database to create structured tables, boards, and filtered views inside any page." },
                        { title: "Note DNA", desc: "Inspect revision timeline, block evolution, and metadata from the Note DNA drawer." },
                      ].map((item) => (
                        <div
                          key={item.title}
                          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4"
                        >
                          <div className="text-sm font-semibold text-[var(--text)]">{item.title}</div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{item.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {tab === "release" && (
                  <div className="space-y-6 max-w-2xl">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                        UPDATES
                      </span>
                      <h2 className="mt-1 text-3xl font-normal font-serif text-[var(--text)]">
                        What&apos;s New in Noska
                      </h2>
                    </div>

                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-base font-semibold text-[var(--text)]">Release Notes &amp; Desktop Updates</div>
                          <div className="text-xs text-[var(--text-secondary)]">Check for new versions or inspect the full changelog.</div>
                        </div>
                        <span className="rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text)]">
                          v1.2.500
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            window.dispatchEvent(new CustomEvent("noska:open-desktop-updater"));
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#33312c] transition cursor-pointer"
                        >
                          <Zap size={13} /> Check for Updates
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            window.dispatchEvent(new CustomEvent("noska:show-release-notes"));
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] transition cursor-pointer"
                        >
                          <BookOpen size={13} /> Open Release Notes
                        </button>
                        <a
                          href="https://noska.me/changelog"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] transition"
                        >
                          <Globe size={13} /> Web Changelog <ArrowUpRight size={12} />
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                {tab === "ticket" && (
                  <div className="space-y-5 max-w-xl">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                        FEEDBACK
                      </span>
                      <h2 className="mt-1 text-3xl font-normal font-serif text-[var(--text)]">
                        Report Bug / Request Feature
                      </h2>
                    </div>

                    {ticketSubmitted ? (
                      <div className="rounded-2xl border border-emerald-600/25 bg-emerald-500/5 p-6 text-center space-y-2">
                        <CheckCircle2 size={24} className="mx-auto text-emerald-700" />
                        <div className="text-sm font-semibold text-[var(--text)]">Ticket Submitted</div>
                        <p className="text-xs text-[var(--text-secondary)]">Thank you for the feedback — our team will review it shortly.</p>
                        <button
                          type="button"
                          onClick={() => {
                            setTicketSubmitted(false);
                            setTicketTitle("");
                            setTicketBody("");
                          }}
                          className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-1)] cursor-pointer"
                        >
                          Submit another
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5">
                        <div className="flex flex-wrap gap-2">
                          {[
                            { id: "bug" as const, label: "Bug Report", icon: Bug },
                            { id: "feature" as const, label: "Feature Request", icon: Lightbulb },
                            { id: "improvement" as const, label: "Improvement", icon: Wrench },
                          ].map((opt) => {
                            const Icon = opt.icon;
                            const active = ticketType === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setTicketType(opt.id)}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                                  active
                                    ? "border-[var(--text)] bg-[var(--text)] text-[var(--bg)]"
                                    : "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                                }`}
                              >
                                <Icon size={12} /> {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-semibold text-[var(--text)] mb-1">Title</label>
                            <input
                              value={ticketTitle}
                              onChange={(e) => setTicketTitle(e.target.value)}
                              placeholder={ticketType === "bug" ? "Brief summary of the issue..." : "What would you like to see?"}
                              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-hover)]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[var(--text)] mb-1">Details</label>
                            <textarea
                              value={ticketBody}
                              onChange={(e) => setTicketBody(e.target.value)}
                              placeholder="Steps to reproduce or use-case details..."
                              rows={4}
                              className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-hover)]"
                            />
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={!ticketTitle.trim()}
                              onClick={() => setTicketSubmitted(true)}
                              className="rounded-xl bg-[var(--text)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#33312c] disabled:opacity-40 transition cursor-pointer"
                            >
                              Submit Ticket
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </motion.div>
    </motion.div>
    </FloatingPortal>
  );
}

export const HelpModal = HelpCenterModal;
