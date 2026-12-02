import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles, Search, Check, Copy, ThumbsUp, Tag, Sliders, Mic, Terminal, X,
} from 'lucide-react';
import SEOHead from '../../components/SEOHead';

interface ChangelogItem {
  id: string;
  version: string;
  releaseName: string;
  date: string;
  badge: string;
  badgeType: 'major' | 'feature' | 'patch';
  summary: string;
  interactiveType?: 'reasoning' | 'voice' | 'mcp';
  categories: ('ai' | 'voice' | 'canvas' | 'mcp' | 'security' | 'infra')[];
  changes: {
    type: 'new' | 'improved' | 'fixed';
    title: string;
    description: string;
    affectedFiles?: string[];
    codeSnippet?: string;
  }[];
  metricsSummary: { label: string; value: string }[];
  reactionsCount: number;
}

const CHANGELOG_DATA: ChangelogItem[] = [
  {
    id: 'v2-5-2',
    version: 'v2.5.2',
    releaseName: 'Hybrid Reasoning & 17-Language Editorial Experience',
    date: 'March 13, 2026',
    badge: 'LATEST RELEASE',
    badgeType: 'major',
    interactiveType: 'reasoning',
    summary: 'Dynamic thinking budget controls, automated model catalog discovery, and reactive 17-language internationalization across the web platform.',
    categories: ['ai', 'infra'],
    metricsSummary: [
      { label: 'Reasoning Budget', value: '1K – 64K Tokens' },
      { label: 'Catalog Sync', value: '<50ms' },
      { label: 'Locales', value: '17 Languages' },
    ],
    reactionsCount: 142,
    changes: [
      {
        type: 'new',
        title: 'Hybrid Reasoning Budget Control',
        description: 'Dial from zero-delay instant responses to deep step-by-step thinking graphs with visible reasoning blocks.',
        codeSnippet: `export const REASONING_MODELS = {\n  'anthropic/claude-3.7-sonnet:thinking': {\n    maxThinkingTokens: 32768,\n    supportsStreaming: true,\n  }\n};`,
      },
      {
        type: 'new',
        title: 'Reactive 17-Language Multilingual System',
        description: 'Client-side reactive i18n supporting 17 world languages with instant translation and RTL support.',
      },
      {
        type: 'improved',
        title: 'Warm Editorial Design System',
        description: 'Unified Sidebars, AI Analytics, Referrals, and Marketing pages under Noska’s warm paper-and-ink aesthetic.',
      },
    ],
  },
  {
    id: 'v2-5-0',
    version: 'v2.5.0',
    releaseName: 'Noska Flow: Continuous Voice Dictation & Cleanup',
    date: 'February 28, 2026',
    badge: 'FEATURE',
    badgeType: 'feature',
    interactiveType: 'voice',
    summary: 'Fluid voice-to-text dictation engine powered by WebAudio worklet streams, natural voice commands, and automatic filler removal.',
    categories: ['voice', 'ai'],
    metricsSummary: [
      { label: 'Stream Latency', value: '<220ms' },
      { label: 'Voice Commands', value: '45+' },
      { label: 'Accuracy', value: '99.4%' },
    ],
    reactionsCount: 98,
    changes: [
      {
        type: 'new',
        title: 'Low-Latency Streaming Audio Worklet',
        description: 'Streams voice input directly to acoustic transcription models with background noise filtering.',
        codeSnippet: `const controller = new VoiceController({\n  vadThreshold: 0.85,\n  sampleRate: 16000,\n  enableAutoPunctuation: true\n});`,
      },
      {
        type: 'new',
        title: 'Voice-Driven Markdown Formatting',
        description: 'Speak commands like "make heading two" or "add bullet" to format notes hands-free.',
      },
      {
        type: 'fixed',
        title: 'Background Tab Audio Buffer Sync',
        description: 'Resolved audio ring-buffer desync when tabs run in the background.',
      },
    ],
  },
  {
    id: 'v2-4-8',
    version: 'v2.4.8',
    releaseName: 'Spatial Canvas 2.0 & 120 FPS Rendering',
    date: 'February 14, 2026',
    badge: 'PERFORMANCE',
    badgeType: 'patch',
    summary: 'Architectural upgrade to the 2D infinite spatial canvas with quadtree viewport culling and smooth magnetic connectors.',
    categories: ['canvas'],
    metricsSummary: [
      { label: 'Frame Rate', value: '120 FPS' },
      { label: 'Capacity', value: '10,000+ Cards' },
      { label: 'Memory', value: '-42% RAM' },
    ],
    reactionsCount: 115,
    changes: [
      {
        type: 'new',
        title: 'Quadtree Spatial Partitioning Viewport',
        description: 'Only visible canvas nodes are rendered, keeping massive boards fast at 120 FPS.',
      },
      {
        type: 'improved',
        title: 'Thought Graph Bezier Routing',
        description: 'Interactive connection lines with smart collision avoidance and relationship tags.',
      },
    ],
  },
  {
    id: 'v2-4-4',
    version: 'v2.4.4',
    releaseName: 'Model Context Protocol (MCP) v5.1 Server',
    date: 'January 26, 2026',
    badge: 'DEVELOPER',
    badgeType: 'feature',
    interactiveType: 'mcp',
    summary: 'Standardized MCP server endpoints allowing Claude Desktop, Cursor, and custom agents to query and edit Noska workspaces safely.',
    categories: ['mcp', 'security'],
    metricsSummary: [
      { label: 'Protocol', value: 'MCP JSON-RPC 2.0' },
      { label: 'Tools', value: '91 Verified Tools' },
      { label: 'Security', value: 'Scoped SHA-256 Keys' },
    ],
    reactionsCount: 84,
    changes: [
      {
        type: 'new',
        title: 'Streamable HTTP MCP Endpoint',
        description: 'Exposes workspace search, markdown page CRUD, tasks, databases, and agents with confirmation gates.',
        codeSnippet: `{\n  "mcpServers": {\n    "noska": { "url": "https://<project>.supabase.co/functions/v1/mcp" }\n  }\n}`,
      },
    ],
  },
];

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'ai', label: 'AI' },
  { id: 'voice', label: 'Voice' },
  { id: 'canvas', label: 'Canvas' },
  { id: 'mcp', label: 'MCP' },
  { id: 'security', label: 'Security' },
  { id: 'infra', label: 'Infra' },
] as const;

export default function NewUpdated() {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]['id']>('all');
  const [query, setQuery] = useState('');
  const [upvoted, setUpvoted] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reasoningTokens, setReasoningTokens] = useState(16384);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHANGELOG_DATA.filter((item) => {
      if (category !== 'all' && !item.categories.includes(category)) return false;
      if (!q) return true;
      return (
        item.releaseName.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.version.toLowerCase().includes(q) ||
        item.changes.some((c) => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  const copySnippet = (id: string, code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="min-h-screen bg-[#faf9f6] text-[var(--text)] font-sans selection:bg-[#E3CFB3]">
      <SEOHead path="/new-updated" title="What's New — Noska" description="Latest releases, features, and improvements in Noska." />

      <div className="mx-auto max-w-4xl px-6 py-16 sm:py-24 space-y-12">
        {/* Header */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-4"
        >
          <h1 className="font-serif text-4xl sm:text-6xl font-normal tracking-tight text-[var(--text)] leading-[1.06]">
            What’s new in Noska.
          </h1>
          <p className="mx-auto max-w-xl text-sm sm:text-base text-[var(--text-secondary)]">
            Product releases, performance milestones, and developer updates.
          </p>
        </motion.section>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-y border-[var(--border)] py-4">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                style={category === c.id ? { color: '#ffffff' } : undefined}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  category === c.id
                    ? 'bg-[var(--text)] text-[var(--bg)]'
                    : 'bg-[var(--surface-1)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-3 py-2 sm:w-56">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter releases..."
              className="w-full bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Releases Timeline */}
        <div className="space-y-8">
          {filtered.map((item) => {
            const liked = Boolean(upvoted[item.id]);
            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8 shadow-xs space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg bg-[var(--text)] px-2.5 py-1 font-mono text-xs font-semibold text-[#E3CFB3]">
                      {item.version}
                    </span>
                    <span className="rounded-full bg-[#E3CFB3]/50 border border-[#dcd0bc] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--text)]">
                      {item.badge}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">{item.date}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUpvoted((u) => ({ ...u, [item.id]: !u[item.id] }))}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                      liked
                        ? 'border-[#1c1b18] bg-[#E3CFB3]/45 text-[var(--text)]'
                        : 'border-[var(--border)] bg-[#faf9f6] text-[var(--text-secondary)] hover:text-[var(--text)]'
                    }`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span>{item.reactionsCount + (liked ? 1 : 0)}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[var(--text)]">
                    {item.releaseName}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">{item.summary}</p>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-3 gap-3">
                  {item.metricsSummary.map((m) => (
                    <div key={m.label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-3.5">
                      <p className="text-[10.5px] text-[var(--text-muted)]">{m.label}</p>
                      <p className="mt-0.5 font-serif text-lg text-[var(--text)]">{m.value}</p>
                    </div>
                  ))}
                </div>

                {/* Interactive Mini-Demo */}
                {item.interactiveType === 'reasoning' && (
                  <div className="rounded-2xl border border-[var(--border)] bg-[#faf9f6] p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                        <Sliders className="h-3.5 w-3.5" /> Interactive Reasoning Budget
                      </span>
                      <span className="font-mono text-[var(--text-secondary)]">{reasoningTokens.toLocaleString()} tokens</span>
                    </div>
                    <input
                      type="range"
                      min={1024}
                      max={65536}
                      step={1024}
                      value={reasoningTokens}
                      onChange={(e) => setReasoningTokens(Number(e.target.value))}
                      className="w-full accent-[#1c1b18] cursor-pointer"
                    />
                  </div>
                )}

                {item.interactiveType === 'voice' && (
                  <div className="rounded-2xl border border-[var(--border)] bg-[#faf9f6] p-4 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-[var(--text)]">
                      <Mic className="h-4 w-4" />
                      <span>“uhh make heading two quarterly roadmap” → <strong>## Quarterly Roadmap</strong></span>
                    </div>
                  </div>
                )}

                {item.interactiveType === 'mcp' && (
                  <div className="rounded-2xl border border-[var(--border)] bg-[#faf9f6] p-4 flex items-center gap-2 text-xs text-[var(--text)]">
                    <Terminal className="h-4 w-4" />
                    <span className="font-mono">tools/call → execute-command("/todo Ship v2.4.4") ✓ verified</span>
                  </div>
                )}

                {/* Changes */}
                <div className="space-y-3 pt-2 border-t border-[var(--border)]">
                  {item.changes.map((chg) => (
                    <div key={chg.title} className="space-y-2">
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                            chg.type === 'new'
                              ? 'bg-emerald-500/15 text-emerald-800'
                              : chg.type === 'improved'
                              ? 'bg-[#E3CFB3]/60 text-[var(--text)]'
                              : 'bg-amber-500/15 text-amber-800'
                          }`}
                        >
                          {chg.type}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[var(--text)]">{chg.title}</h3>
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed mt-0.5">{chg.description}</p>
                        </div>
                      </div>
                      {chg.codeSnippet && (
                        <div className="relative rounded-xl bg-[var(--text)] p-4 text-[#E3CFB3]">
                          <button
                            type="button"
                            onClick={() => copySnippet(`${item.id}-${chg.title}`, chg.codeSnippet!)}
                            className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] text-white cursor-pointer"
                          >
                            {copiedId === `${item.id}-${chg.title}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                            {copiedId === `${item.id}-${chg.title}` ? 'Copied' : 'Copy'}
                          </button>
                          <pre className="overflow-x-auto pr-16 font-mono text-[11.5px] leading-relaxed">{chg.codeSnippet}</pre>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </motion.article>
            );
          })}
          {filtered.length === 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-10 text-center text-xs text-[var(--text-secondary)]">
              <Tag className="mx-auto mb-2 h-5 w-5" />
              No releases match your filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
