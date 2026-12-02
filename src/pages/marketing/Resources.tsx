import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence, useScroll, useTransform } from 'framer-motion';
import {
  Keyboard,
  Blocks,
  LayoutGrid,
  Mic,
  Plug,
  ShieldCheck,
  ArrowRight,
  Search,
  Check,
  Lock,
  Unlock,
  Terminal,
  FileText,
  Kanban,
  CalendarDays,
  GitBranch,
  ExternalLink,
  Copy,
  RotateCcw,
  Command,
  Play,
} from 'lucide-react';
import SEOHead from '../../components/SEOHead';
import { OnboardingWalkthrough } from './components/OnboardingWalkthrough';
import { useMarketingScrollContainer } from './components/useMarketingScrollContainer';
import './Resources.css';

type GuideTab = 'blocks' | 'views' | 'ai' | 'mcp' | 'security';

const GUIDE_TABS: Array<{ id: GuideTab; num: string; label: string; icon: typeof Blocks }> = [
  { id: 'blocks', num: '01', label: '90+ Blocks', icon: Blocks },
  { id: 'views', num: '02', label: '8 Views', icon: LayoutGrid },
  { id: 'ai', num: '03', label: 'AI & Flow', icon: Mic },
  { id: 'mcp', num: '04', label: '17+ Connectors', icon: Plug },
  { id: 'security', num: '05', label: 'Encryption', icon: ShieldCheck },
];

type CanvasBlock = {
  id: string;
  cmd: string;
  kind: 'todo' | 'callout' | 'code' | 'quote';
  text: string;
  done?: boolean;
};

const INITIAL_PLAYGROUND_BLOCKS: CanvasBlock[] = [
  { id: 'p1', cmd: '/todo', kind: 'todo', text: 'Press Ctrl+K to jump anywhere in Noska', done: true },
  { id: 'p2', cmd: '/callout', kind: 'callout', text: 'Tip: Click any "/" chip above to drop a new live block here.' },
];

const SLASH_PALETTE: Array<{ cmd: string; kind: CanvasBlock['kind']; text: string }> = [
  { cmd: '/todo', kind: 'todo', text: 'Ship v1.1 docs & invite teammates' },
  { cmd: '/callout', kind: 'callout', text: 'All MCP connectors share one permission gate.' },
  { cmd: '/code', kind: 'code', text: 'curl -X POST https://mcp.noska.me/mcp -H "Authorization: Bearer nsk_…"' },
  { cmd: '/quote', kind: 'quote', text: 'Write once. View as table, board, or graph.' },
];

const BLOCK_SAMPLES = [
  { cmd: '/text', name: 'Rich Text', snippet: 'Clean markdown-ready paragraphs with @page mentions and inline links.' },
  { cmd: '/table', name: 'Database Table', snippet: '| Spec | Owner | Status |\n| MCP Vault | @kai | Shipped |' },
  { cmd: '/code', name: 'Code Block', snippet: 'fetch("https://mcp.noska.me/mcp", { method: "POST", headers: { Authorization: "Bearer nsk_…" } });' },
  { cmd: '/callout', name: 'Callout', snippet: 'Heads up: Client-side AES-GCM runs locally before sync.' },
  { cmd: '/toggle', name: 'Toggle List', snippet: '▸ Open Q4 Launch Checklist (6 items nested inside)' },
  { cmd: '/canvas', name: 'Spatial Canvas', snippet: 'Infinite 2D whiteboard with magnetic page connectors.' },
];

const VIEW_SAMPLES = [
  { id: 'table', label: 'Table', icon: FileText, items: ['Q4 Launch Spec · In Review · @mira', 'MCP OAuth Vault · Done · @kai', 'Mobile Share Sheet · Todo · @dev'] },
  { id: 'board', label: 'Board', icon: Kanban, items: ['Todo (4 cards)', 'In Progress (3 cards)', 'Shipped (9 cards)'] },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays, items: ['Mon: Design Review', 'Wed: v1.1 Release Cut', 'Fri: Early Access Wave'] },
  { id: 'graph', label: 'Thought Graph', icon: GitBranch, items: ['Product Spec ↔ Q4 Roadmap ↔ MCP Gateway ↔ Launch Notes'] },
];

const AI_PROVIDERS = [
  { name: 'OpenAI', mode: 'Cloud BYOK', note: 'GPT-4o & o-series models using your own key.' },
  { name: 'Anthropic', mode: 'Cloud BYOK', note: 'Claude Sonnet & Opus for long-doc synthesis.' },
  { name: 'Gemini', mode: 'Cloud BYOK', note: '1M+ token context across linked workspace pages.' },
  { name: 'Ollama / LM Studio', mode: '100% Offline', note: 'Run local models on your machine — zero network calls.' },
];

const LIVE_CONNECTORS = [
  { name: 'Google Workspace', cat: 'Workspace', scope: 'Gmail, Drive, Calendar, Docs, Sheets' },
  { name: 'Microsoft 365', cat: 'Workspace', scope: 'Outlook, OneDrive, SharePoint, Teams' },
  { name: 'GitHub', cat: 'Dev', scope: 'Repos, PRs, Issues, Actions' },
  { name: 'Linear', cat: 'Dev', scope: 'Issues, Cycles, Roadmaps' },
  { name: 'Slack', cat: 'Comms', scope: 'Channels, DMs, Canvases' },
  { name: 'Figma', cat: 'Design', scope: 'Frames, FigJam, Design Tokens' },
  { name: 'Supabase', cat: 'Dev', scope: 'Projects, Tables, Read-only SQL' },
  { name: 'Stripe', cat: 'Data', scope: 'Customers, Invoices, Subscriptions' },
  { name: 'Zapier', cat: 'Automation', scope: '8,000+ app workflows via MCP' },
];

const LEARNING_TRACK = [
  {
    step: '01',
    title: 'Capture thoughts in one second',
    desc: 'Open a page, type "/" for 90+ block types, or hit Ctrl+Shift+V to dictate clean notes with Noska Flow.',
    action: 'Try /text or Ctrl+Shift+V',
  },
  {
    step: '02',
    title: 'Switch views without duplicating data',
    desc: 'Turn any list into a Table, Kanban Board, Calendar, Timeline, or Obsidian-style Thought Graph with one click.',
    action: '8 views from 1 dataset',
  },
  {
    step: '03',
    title: 'Connect 31+ tools via MCP',
    desc: 'Link GitHub, Linear, Slack, Google Workspace, Figma, or any custom MCP server with explicit read/write scopes.',
    action: 'Audited permission gate',
  },
  {
    step: '04',
    title: 'Lock or export anytime',
    desc: 'Encrypt sensitive pages client-side with AES-GCM 256-bit or export your workspace cleanly to Markdown, HTML, or PDF.',
    action: 'Zero lock-in',
  },
];

type ShortcutItem = {
  id: string;
  keys: string[];
  combo: string;
  cat: 'Navigation' | 'Editing' | 'Voice & AI';
  desc: string;
};

const SHORTCUTS: ShortcutItem[] = [
  { id: 'cmdk', keys: ['Ctrl', 'K'], combo: 'ctrl+k', cat: 'Navigation', desc: 'Open the command palette' },
  { id: 'new', keys: ['Ctrl', 'N'], combo: 'ctrl+n', cat: 'Editing', desc: 'Create a new page' },
  { id: 'undo', keys: ['Ctrl', 'Z'], combo: 'ctrl+z', cat: 'Editing', desc: 'Undo last block edit' },
  { id: 'redo', keys: ['Ctrl', 'Shift', 'Z'], combo: 'ctrl+shift+z', cat: 'Editing', desc: 'Redo last edit' },
  { id: 'dup', keys: ['Ctrl', 'D'], combo: 'ctrl+d', cat: 'Editing', desc: 'Duplicate current page' },
  { id: 'side', keys: ['Ctrl', '\\'], combo: 'ctrl+\\', cat: 'Navigation', desc: 'Toggle workspace sidebar' },
  { id: 'exp', keys: ['Ctrl', 'Shift', 'E'], combo: 'ctrl+shift+e', cat: 'Editing', desc: 'Export page (MD / HTML / TXT / JSON)' },
  { id: 'clip', keys: ['Ctrl', 'Shift', 'C'], combo: 'ctrl+shift+c', cat: 'Voice & AI', desc: 'Open web clipper' },
  { id: 'voice', keys: ['Ctrl', 'Shift', 'V'], combo: 'ctrl+shift+v', cat: 'Voice & AI', desc: 'Start Noska Flow voice capture' },
  { id: 'help', keys: ['?'], combo: '?', cat: 'Navigation', desc: 'Open in-app shortcut sheet' },
];

const SPOTLIGHT_ITEMS = [
  { label: 'Open Thought Graph', group: 'View', hint: '11 linked notes' },
  { label: 'Start Flow Voice Note', group: 'Voice', hint: 'Ctrl+Shift+V' },
  { label: 'Connect Linear MCP', group: 'Connector', hint: 'Read & sync issues' },
  { label: 'Export Workspace as Markdown', group: 'Export', hint: 'Zero lock-in' },
];

const FIRST_FIVE_MINUTES = [
  'Drop a block in the live playground above',
  'Press Ctrl+K to test the keyboard listener',
  'Switch a database from Table to Thought Graph',
  'Inspect a live MCP connector scope',
  'Toggle client-side AES-GCM encryption preview',
];

const WAVE_BARS = [32, 68, 48, 90, 56, 84, 42, 74, 60, 88, 46, 70];

export default function Resources() {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const scrollContainer = useMarketingScrollContainer(wrapperRef);

  const { scrollYProgress: pageProgress } = useScroll({
    container: scrollContainer || undefined,
  });

  const { scrollYProgress: trackProgress } = useScroll({
    target: trackRef,
    container: scrollContainer || undefined,
    offset: ['start 0.75', 'end 0.45'],
  });
  const trackLineScale = useTransform(trackProgress, [0, 1], [0, 1]);

  // Hero interactive mini-canvas
  const [canvasBlocks, setCanvasBlocks] = useState<CanvasBlock[]>(INITIAL_PLAYGROUND_BLOCKS);

  // 5-Pillar Explorer state
  const [activeTab, setActiveTab] = useState<GuideTab>('blocks');
  const [selectedBlock, setSelectedBlock] = useState(0);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [selectedView, setSelectedView] = useState(0);
  const [selectedProvider, setSelectedProvider] = useState(0);
  const [flowCleaned, setFlowCleaned] = useState(true);
  const [connFilter, setConnFilter] = useState<'All' | 'Workspace' | 'Dev'>('All');
  const [encrypted, setEncrypted] = useState(true);
  const [passphrase, setPassphrase] = useState('noska-vault-2026');

  // Spotlight & Shortcuts
  const [spotQuery, setSpotQuery] = useState('');
  const [spotSelected, setSpotSelected] = useState(0);
  const [shortcutFilter, setShortcutFilter] = useState<'All' | 'Navigation' | 'Editing' | 'Voice & AI'>('All');
  const [shortcutQuery, setShortcutQuery] = useState('');
  const [activeShortcutId, setActiveShortcutId] = useState<string | null>('cmdk');

  const [checkedSteps, setCheckedSteps] = useState<number[]>([0]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) parts.push('ctrl');
      if (e.shiftKey) parts.push('shift');
      const key = e.key.toLowerCase();
      parts.push(key);
      const combo = parts.join('+');
      const match = SHORTCUTS.find((s) => s.combo === combo || (key === '?' && s.combo === '?'));
      if (match) {
        setActiveShortcutId(match.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const addCanvasBlock = (item: (typeof SLASH_PALETTE)[number]) => {
    setCanvasBlocks((prev) => [
      ...prev.slice(-4),
      { id: `${item.cmd}-${Date.now()}`, cmd: item.cmd, kind: item.kind, text: item.text, done: false },
    ]);
  };

  const toggleCanvasTodo = (id: string) => {
    setCanvasBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, done: !b.done } : b))
    );
  };

  const copySnippet = () => {
    navigator.clipboard?.writeText(BLOCK_SAMPLES[selectedBlock].snippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1400);
  };

  const filteredConnectors = useMemo(() => {
    if (connFilter === 'All') return LIVE_CONNECTORS;
    return LIVE_CONNECTORS.filter((c) => c.cat === connFilter);
  }, [connFilter]);

  const filteredSpotlight = useMemo(() => {
    const q = spotQuery.trim().toLowerCase();
    if (!q) return SPOTLIGHT_ITEMS;
    return SPOTLIGHT_ITEMS.filter(
      (i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)
    );
  }, [spotQuery]);

  const filteredShortcuts = useMemo(() => {
    const q = shortcutQuery.trim().toLowerCase();
    return SHORTCUTS.filter((s) => {
      const matchesCat = shortcutFilter === 'All' || s.cat === shortcutFilter;
      const matchesQ = !q || s.desc.toLowerCase().includes(q) || s.keys.join(' ').toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [shortcutFilter, shortcutQuery]);

  const toggleChecklist = (idx: number) => {
    setCheckedSteps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const completionPct = Math.round((checkedSteps.length / FIRST_FIVE_MINUTES.length) * 100);

  return (
    <div className="resources-wrapper" ref={wrapperRef}>
      <SEOHead path="/guide" />

      <motion.div
        className="res-progress-bar"
        style={{ scaleX: pageProgress }}
        aria-hidden="true"
      />

      {/* 1. Hero + Live Slash-Block Sandbox */}
      <section className="res-hero mkt-container">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        >
          <h1>The Noska Field Manual.</h1>
          <p>
            Learn every block, database view, Flow voice shortcut, MCP connector,
            and encryption tool — by clicking through them live.
          </p>

          <div className="res-jump-pills">
            <button type="button" onClick={() => scrollToSection('res-onboarding')}>01 Onboarding</button>
            <button type="button" onClick={() => scrollToSection('res-explorer')}>02 Interactive Guide</button>
            <button type="button" onClick={() => scrollToSection('res-spotlight')}>03 Command Lab</button>
            <button type="button" onClick={() => scrollToSection('res-shortcuts')}>04 Shortcuts</button>
          </div>
        </motion.div>

        {/* Tactile Mini-Page Sandbox */}
        <motion.div
          className="res-hero-sandbox"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="res-sandbox-bar">
            <span className="res-mono-label">LIVE PAGE SANDBOX · {canvasBlocks.length} BLOCKS</span>
            <div className="res-sandbox-actions">
              {SLASH_PALETTE.map((item) => (
                <button
                  key={item.cmd}
                  type="button"
                  onClick={() => addCanvasBlock(item)}
                  className="res-chip"
                >
                  + {item.cmd}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCanvasBlocks(INITIAL_PLAYGROUND_BLOCKS)}
                className="res-chip"
                title="Reset blocks"
              >
                <RotateCcw size={11} />
              </button>
            </div>
          </div>

          <div className="res-sandbox-canvas">
            <AnimatePresence initial={false}>
              {canvasBlocks.map((blk) => (
                <motion.div
                  key={blk.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2 }}
                  className={`res-sandbox-block kind-${blk.kind}`}
                >
                  {blk.kind === 'todo' ? (
                    <button
                      type="button"
                      onClick={() => toggleCanvasTodo(blk.id)}
                      className={`res-sandbox-todo ${blk.done ? 'is-done' : ''}`}
                    >
                      <span className={`res-check-box ${blk.done ? 'is-checked' : ''}`}>
                        {blk.done && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span>{blk.text}</span>
                    </button>
                  ) : blk.kind === 'code' ? (
                    <code>{blk.text}</code>
                  ) : (
                    <span>{blk.text}</span>
                  )}
                  <span className="res-sandbox-cmd">{blk.cmd}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </motion.div>
      </section>

      {/* 2. Interactive 1:1 Onboarding Walkthrough */}
      <OnboardingWalkthrough />

      {/* 3. Interactive 5-Pillar Explorer */}
      <section id="res-explorer" className="res-section mkt-container">
        <div className="res-section-head">
          <h2>Explore every layer of Noska</h2>
          <p>Switch tabs below to inspect and test each core capability.</p>
        </div>

        <div className="res-tabs" role="tablist" aria-label="Noska guide pillars">
          {GUIDE_TABS.map(({ id, num, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={`res-tab ${active ? 'is-active' : ''}`}
              >
                {active && (
                  <motion.span
                    layoutId="resExplorerPill"
                    className="res-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="res-tab-inner">
                  <span className="res-tab-num">{num}</span>
                  <Icon size={14} />
                  {label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="res-stage">
          <AnimatePresence mode="wait">
            {activeTab === 'blocks' && (
              <motion.div
                key="blocks"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="res-stage-grid"
              >
                <div className="res-stage-left">
                  <h3>90+ block types on every page</h3>
                  <p>Type <code>/</code> anywhere in the editor to drop structured blocks without leaving your keyboard.</p>
                  <div className="res-chip-list">
                    {BLOCK_SAMPLES.map((b, idx) => (
                      <button
                        key={b.cmd}
                        type="button"
                        onClick={() => setSelectedBlock(idx)}
                        className={`res-chip ${selectedBlock === idx ? 'is-active' : ''}`}
                      >
                        {b.cmd}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="res-stage-right">
                  <div className="res-preview-card">
                    <div className="res-preview-head">
                      <span className="res-mono-label">{BLOCK_SAMPLES[selectedBlock].cmd}</span>
                      <button type="button" onClick={copySnippet} className="res-chip">
                        {copiedSnippet ? <Check size={11} /> : <Copy size={11} />}
                        {copiedSnippet ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <h4>{BLOCK_SAMPLES[selectedBlock].name}</h4>
                    <pre className="res-snippet-pre">{BLOCK_SAMPLES[selectedBlock].snippet}</pre>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'views' && (
              <motion.div
                key="views"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="res-stage-grid"
              >
                <div className="res-stage-left">
                  <h3>One dataset, eight lenses</h3>
                  <p>Never copy-paste tasks between spreadsheets and boards. Switch views on the same underlying rows.</p>
                  <div className="res-chip-list">
                    {VIEW_SAMPLES.map((v, idx) => {
                      const Icon = v.icon;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedView(idx)}
                          className={`res-chip ${selectedView === idx ? 'is-active' : ''}`}
                        >
                          <Icon size={12} /> {v.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="res-stage-right">
                  <div className="res-preview-card">
                    <span className="res-mono-label">VIEW // {VIEW_SAMPLES[selectedView].label.toUpperCase()}</span>
                    <div className="res-mini-rows">
                      {VIEW_SAMPLES[selectedView].items.map((row) => (
                        <div key={row} className="res-mini-row">{row}</div>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'ai' && (
              <motion.div
                key="ai"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="res-stage-grid"
              >
                <div className="res-stage-left">
                  <h3>Noska Flow &amp; Bring-Your-Own-Key AI</h3>
                  <p>Dictate messy voice notes with Flow, or summarize and draft across pages with 12 supported AI providers.</p>
                  <div className="res-chip-list">
                    {AI_PROVIDERS.map((p, idx) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() => setSelectedProvider(idx)}
                        className={`res-chip ${selectedProvider === idx ? 'is-active' : ''}`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="res-stage-right">
                  <div className="res-preview-card">
                    <div className="res-preview-head">
                      <span className="res-mono-label">{AI_PROVIDERS[selectedProvider].mode}</span>
                      <button type="button" onClick={() => setFlowCleaned((v) => !v)} className="res-chip">
                        <Play size={11} /> {flowCleaned ? 'Raw Speech' : 'Flow Clean'}
                      </button>
                    </div>
                    <div className="res-wave-row" aria-hidden="true">
                      {WAVE_BARS.map((h, i) => (
                        <motion.span
                          key={i}
                          animate={{ scaleY: [0.4, h / 100, 0.45] }}
                          transition={{ repeat: Infinity, duration: 1.2 + (i % 3) * 0.2, delay: i * 0.05 }}
                        />
                      ))}
                    </div>
                    <p>
                      {flowCleaned
                        ? `"${AI_PROVIDERS[selectedProvider].name}: ${AI_PROVIDERS[selectedProvider].note}"`
                        : '"uh so basically connect my own key or local ollama and summarize my docs fast"'}
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'mcp' && (
              <motion.div
                key="mcp"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="res-stage-grid"
              >
                <div className="res-stage-left">
                  <h3>Live Connectors &amp; MCP</h3>
                  <p>Every connector runs through Noska&apos;s permission gate with explicit read/write scopes.</p>
                  <div className="res-chip-list" style={{ marginBottom: 14 }}>
                    {(['All', 'Workspace', 'Dev'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setConnFilter(cat)}
                        className={`res-chip ${connFilter === cat ? 'is-active' : ''}`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <Link to="/plugins" className="res-inline-link">
                    Browse all connectors <ExternalLink size={13} />
                  </Link>
                </div>
                <div className="res-stage-right">
                  <div className="res-conn-grid">
                    {filteredConnectors.map((c) => (
                      <div key={c.name} className="res-conn-tile">
                        <div className="res-conn-top">
                          <strong>{c.name}</strong>
                          <span>{c.cat}</span>
                        </div>
                        <p>{c.scope}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'security' && (
              <motion.div
                key="security"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="res-stage-grid"
              >
                <div className="res-stage-left">
                  <h3>Client-side AES-GCM 256-bit locks</h3>
                  <p>Lock any sensitive page with a passphrase. Encryption happens inside your browser via Web Crypto before saving.</p>
                  <div className="res-sec-controls">
                    <input
                      type="text"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      className="res-pass-input"
                      aria-label="Encryption passphrase"
                    />
                    <button
                      type="button"
                      onClick={() => setEncrypted((v) => !v)}
                      className={`res-chip ${encrypted ? 'is-active' : ''}`}
                    >
                      {encrypted ? <Lock size={12} /> : <Unlock size={12} />}
                      {encrypted ? 'Unlock Preview' : 'Lock Page'}
                    </button>
                  </div>
                </div>
                <div className="res-stage-right">
                  <div className="res-preview-card res-preview-dark">
                    <span className="res-mono-label">
                      {encrypted ? 'CIPHERTEXT // AES-GCM-256' : 'PLAINTEXT // DECRYPTED LOCALLY'}
                    </span>
                    <code className="res-cipher-code">
                      {encrypted
                        ? `${btoa(passphrase || 'noska').slice(0, 14)}9f4a8c12e7b031d4...a82c91ff04 (zero plaintext on server)`
                        : 'Q4 Compensation & Founder Equity Sheet — Unlocked in browser memory'}
                    </code>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* 3. Live Command-K Simulator */}
      <section id="res-spotlight" className="res-section mkt-container">
        <div className="res-spotlight-card">
          <div className="res-spotlight-left">
            <span className="res-mono-label">COMMAND LAB</span>
            <h2>One palette for the whole app</h2>
            <p>Search any view, voice action, or MCP connector below — just like pressing <code>Ctrl+K</code> inside Noska.</p>
          </div>
          <div className="res-spotlight-box">
            <div className="res-spotlight-input-row">
              <Command size={14} />
              <input
                type="text"
                value={spotQuery}
                onChange={(e) => {
                  setSpotQuery(e.target.value);
                  setSpotSelected(0);
                }}
                placeholder="Type graph, voice, linear, export..."
                aria-label="Command palette simulator"
              />
              <kbd>Ctrl+K</kbd>
            </div>
            <div className="res-spotlight-list">
              {filteredSpotlight.map((item, idx) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setSpotSelected(idx)}
                  className={`res-spotlight-row ${spotSelected === idx ? 'is-active' : ''}`}
                >
                  <span>{item.label}</span>
                  <span className="res-spotlight-meta">{item.group} · {item.hint}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Scroll-Linked Learning Track */}
      <section id="res-track" className="res-section mkt-container" ref={trackRef}>
        <div className="res-section-head">
          <h2>From blank page to full stack</h2>
          <p>Scroll through the four steps most teams follow on day one.</p>
        </div>

        <div className="res-track-wrap">
          <div className="res-track-rail" aria-hidden="true">
            <motion.div className="res-track-fill" style={{ scaleY: trackLineScale }} />
          </div>

          <div className="res-track-list">
            {LEARNING_TRACK.map((item, idx) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, x: -16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.45, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="res-track-card"
              >
                <div className="res-track-head">
                  <span className="res-mono-label">{item.step}</span>
                  <span className="res-track-badge">{item.action}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Interactive Keyboard Shortcut Playground */}
      <section id="res-shortcuts" className="res-shortcuts-band">
        <div className="mkt-container">
          <div className="res-shortcuts-top">
            <div>
              <h2><Keyboard size={24} /> Keyboard Shortcuts</h2>
              <p>Click any row or press a combo on your keyboard (like <code>Ctrl+K</code> or <code>?</code>) to test.</p>
            </div>
            <div className="res-search-box">
              <Search size={14} />
              <input
                type="text"
                value={shortcutQuery}
                onChange={(e) => setShortcutQuery(e.target.value)}
                placeholder="Filter shortcuts..."
                aria-label="Filter keyboard shortcuts"
              />
            </div>
          </div>

          <div className="res-filter-row">
            {(['All', 'Navigation', 'Editing', 'Voice & AI'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setShortcutFilter(cat)}
                className={`res-chip ${shortcutFilter === cat ? 'is-active' : ''}`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="res-shortcuts-grid">
            {filteredShortcuts.map((s) => {
              const isHit = activeShortcutId === s.id;
              return (
                <motion.button
                  key={s.id}
                  type="button"
                  layout
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setActiveShortcutId(s.id)}
                  className={`res-shortcut-card ${isHit ? 'is-hit' : ''}`}
                >
                  <div className="res-shortcut-keys">
                    {s.keys.map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </div>
                  <div className="res-shortcut-info">
                    <strong>{s.desc}</strong>
                    <span>{s.cat}</span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. First 5 Minutes Interactive Checklist + CTA */}
      <section id="res-checklist" className="res-section mkt-container">
        <div className="res-checklist-card">
          <div className="res-checklist-left">
            <span className="res-mono-label">DAY ONE CHECKLIST · {completionPct}%</span>
            <h2>Your first five minutes in Noska</h2>
            <p>Tick off each step as you explore, then jump straight into your live workspace.</p>
            <div className="res-checklist-bar">
              <motion.div
                className="res-checklist-bar-fill"
                animate={{ width: `${completionPct}%` }}
                transition={{ type: 'spring', stiffness: 280, damping: 28 }}
              />
            </div>
            <div className="res-cta-actions">
              <Link to="/login" className="btn btn-primary btn-lg">
                Open Workspace <ArrowRight size={16} />
              </Link>
              <Link to="/docs/mcp" className="btn btn-secondary btn-lg">
                <Terminal size={15} /> MCP Docs
              </Link>
            </div>
          </div>

          <div className="res-checklist-right">
            {FIRST_FIVE_MINUTES.map((step, idx) => {
              const done = checkedSteps.includes(idx);
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() => toggleChecklist(idx)}
                  className={`res-check-item ${done ? 'is-done' : ''}`}
                >
                  <span className={`res-check-box ${done ? 'is-checked' : ''}`}>
                    {done && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span>{step}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
