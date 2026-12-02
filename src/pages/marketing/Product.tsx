import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles, FileText, Database, CheckSquare, LayoutGrid,
  Zap, ShieldCheck, Users, ArrowRight, Check, Download,
  Table2, Kanban, CalendarDays, GanttChartSquare, GalleryHorizontal, List, GitBranch, Network,
} from 'lucide-react';
import { FaqAccordion } from './components/FaqAccordion';

const PRODUCT_FAQS = [
  { q: 'Do all four views share the same data?', a: 'Docs, Wikis, Projects, and Canvas all read from the same underlying pages and blocks — switching views never duplicates or migrates data.' },
  { q: 'Is the AI assistant included on the free plan?', a: 'Yes — bring your own API key from any of 12 supported providers, including local options like Ollama for fully offline use.' },
  { q: 'Can I use Canvas and Graph on mobile?', a: 'Canvas and Graph are optimized for pointer + trackpad interactions primarily; on touch devices you can pan and tap nodes, with full zoom gesture support on tablets.' },
  { q: 'Does real-time collaboration require a paid plan?', a: 'No — live presence and cursors work on every plan. Comment threads and page history retention scale with your plan tier.' },
];

const DB_VIEWS = [
  { icon: Table2, label: 'Table' },
  { icon: Kanban, label: 'Board' },
  { icon: CalendarDays, label: 'Calendar' },
  { icon: GanttChartSquare, label: 'Timeline' },
  { icon: GalleryHorizontal, label: 'Gallery' },
  { icon: List, label: 'List' },
  { icon: GitBranch, label: 'Graph' },
  { icon: Network, label: 'Feed & Dashboard' },
];

const PILLARS = [
  {
    id: 'ai',
    label: 'Noska AI',
    icon: Sparkles,
    title: 'Noska AI: Your custom assistant.',
    subtitle: 'Write faster. Think bigger. Get answers instantly.',
    desc: 'Noska AI works directly inside your workspace to automate tasks, refine drafting, extract core insights, and answer cross-database queries with your own API keys.',
    points: [
      'Q&A: Ask questions and search across all workspace documents.',
      'Autofill: Fill database tables automatically using AI extractors.',
      'Writer: Summarize PDFs, rewrite drafts, edit tone, or translate.',
    ],
  },
  {
    id: 'docs',
    label: 'Docs',
    icon: FileText,
    title: 'Docs: Simple, expressive documents.',
    subtitle: 'Draft alone, then co-author together.',
    desc: 'Create structured documents with headings, tables, embedded files, code boxes, callouts, and interactive checklists.',
    points: [
      'Slash commands: Type "/" to insert lists, callouts, or code blocks.',
      'Real-time collab: Edit concurrently with live cursor markers.',
      'Export formats: Export pages cleanly to Markdown, HTML, plain text, or JSON.',
    ],
  },
  {
    id: 'wikis',
    label: 'Wikis',
    icon: Database,
    title: 'Wikis: Centralize your knowledge.',
    subtitle: 'Clear paths to every document.',
    desc: 'Turn nested folders into clean Wiki hubs, and use the Thought Graph to see how every idea connects instead of hunting through folders.',
    points: [
      'Page nesting: Organize articles in trees as deep as you need.',
      'Thought Graph: Force-directed map of every page and connection.',
      'Backlinks: Bidirectional context so nothing gets orphaned.',
    ],
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: CheckSquare,
    title: 'Projects: Connected roadmaps.',
    subtitle: 'Task management inside your notes.',
    desc: 'Track tasks, launch sprints, and monitor roadmaps. Connect project boards directly to document specs and meeting notes.',
    points: [
      'Custom views: Pivot between Kanban board, List, or Timeline.',
      'Properties: Tag assignees, due dates, state, or priority.',
      'Relations: Link tasks directly to meeting minutes or specs.',
    ],
  },
  {
    id: 'canvas',
    label: 'Canvas',
    icon: LayoutGrid,
    title: 'Spatial Canvas: Infinite 2D ideation.',
    subtitle: 'Brainstorm, connect concepts, and present seamlessly.',
    desc: 'Transform any page into an infinite zoomable whiteboard. Cluster cards with AI synthesis, draw magnetic connectors, or present in 1 click.',
    points: [
      'AI Spatial Assistant: Auto-cluster themes and synthesize summaries.',
      'Magnetic Connectors: Snap cards with smooth bezier flow lines.',
      'Multi-mode: Switch between Canvas, Board, or Presentation slides.',
    ],
  },
] as const;

export default function Product() {
  const [selectedId, setSelectedId] = useState<(typeof PILLARS)[number]['id']>('ai');
  const active = PILLARS.find((p) => p.id === selectedId) ?? PILLARS[0];

  return (
    <div className="min-h-screen bg-[#faf9f6] text-[var(--text)] font-sans selection:bg-[#E3CFB3]">
      <div className="mx-auto max-w-6xl px-6 py-16 sm:py-24 space-y-20">
        {/* Hero */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="text-center space-y-6"
        >
          <h1 className="mx-auto max-w-3xl font-serif text-4xl sm:text-6xl font-normal tracking-tight text-[var(--text)] leading-[1.06]">
            One workspace, every surface.
          </h1>
          <p className="mx-auto max-w-xl text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Docs, wikis, projects, spatial canvas, and AI agents in one cloud-synced workspace.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/login"
              style={{ color: '#ffffff' }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--text)] hover:bg-black px-5 py-2.5 text-xs font-semibold text-white transition"
            >
              Get Started Free <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/download"
              style={{ color: '#1c1b18' }}
              className="inline-flex items-center gap-2 rounded-xl border border-[#dcd0bc] bg-white hover:bg-[var(--surface-2)] px-5 py-2.5 text-xs font-semibold text-[var(--text)] transition"
            >
              <Download className="h-3.5 w-3.5" /> Download Desktop
            </Link>
          </div>
        </motion.section>

        {/* Interactive 5-Pillar Explorer */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-6 sm:p-10 space-y-8">
          <div className="flex flex-wrap items-center gap-2">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              const isSelected = pillar.id === selectedId;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => setSelectedId(pillar.id)}
                  style={isSelected ? { color: '#ffffff' } : undefined}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--text)] text-[var(--bg)] shadow-xs'
                      : 'bg-white border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{pillar.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="grid gap-8 lg:grid-cols-2 lg:items-center"
            >
              <div className="space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {active.subtitle}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[var(--text)]">
                  {active.title}
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{active.desc}</p>
                <ul className="space-y-2.5 pt-2">
                  {active.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text)]">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E3CFB3]/70 text-[var(--text)]">
                        <Check className="h-3 w-3" />
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-white p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#dcd0bc]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#E3CFB3]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--text)]" />
                  </div>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">noska/{active.id}</span>
                </div>
                <div className="space-y-3">
                  <div className="rounded-xl bg-[#faf9f6] border border-[var(--border)] p-4">
                    <p className="text-xs font-semibold text-[var(--text)]">{active.label} Workspace</p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{active.subtitle}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[var(--surface-1)] p-3">
                      <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Sync</p>
                      <p className="mt-0.5 font-serif text-lg text-[var(--text)]">Local-First</p>
                    </div>
                    <div className="rounded-xl bg-[var(--surface-1)] p-3">
                      <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Format</p>
                      <p className="mt-0.5 font-serif text-lg text-[var(--text)]">Unified Blocks</p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </section>

        {/* 8 Database Views */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-3xl font-normal text-[var(--text)]">Eight views, one source of truth</h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                Switch between Table, Board, Calendar, Timeline, Gallery, List, Feed, Dashboard, and Graph without duplicating data.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {DB_VIEWS.map((v) => {
              const Icon = v.icon;
              return (
                <div key={v.label} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-white p-4">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--surface-1)] border border-[var(--border)] text-[var(--text)]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-medium text-[var(--text)]">{v.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Architecture & Trust */}
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 space-y-2">
            <Zap className="h-5 w-5 text-[var(--text)]" />
            <h3 className="text-sm font-semibold text-[var(--text)]">Cloud-synced with offline read cache</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Changes sync straight to Supabase with an offline read cache so pages stay responsive.
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 space-y-2">
            <ShieldCheck className="h-5 w-5 text-[var(--text)]" />
            <h3 className="text-sm font-semibold text-[var(--text)]">BYOK AI & Encryption</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Bring your own keys across 8+ providers or run local Ollama models with end-to-end privacy.
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 space-y-2">
            <Users className="h-5 w-5 text-[var(--text)]" />
            <h3 className="text-sm font-semibold text-[var(--text)]">Multiplayer presence</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Collaborate with live cursors, comments, workspace roles, and granular page sharing.
            </p>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <h2 className="font-serif text-3xl font-normal text-[var(--text)]">Frequently asked questions</h2>
          <FaqAccordion items={PRODUCT_FAQS} />
        </section>
      </div>
    </div>
  );
}
