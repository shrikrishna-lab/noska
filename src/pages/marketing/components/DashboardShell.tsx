import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Sparkles, Calendar, Bell, Star, ChevronDown,
  Folder, MessageSquare, LayoutGrid, Plus, Lock,
  Link2, Bookmark, Undo2, Redo2, Sun, Check, GitBranch,
  BookOpen, CheckSquare, Building2, Inbox, Pin, Users, Ticket, Store,
} from 'lucide-react';
import './DashboardShell.css';

interface DashboardShellProps {
  mode?: string;
  onModeChange?: (mode: string) => void;
  instanceId?: string;
  className?: string;
}

export function DashboardShell({
  mode = 'doc',
  onModeChange,
  instanceId = 'a',
  className = '',
}: DashboardShellProps) {
  return (
    <div className={`dash-shell dash-v2 ${className}`}>
      <DashSidebar />
      <div className="dash-main">
        <DashTabStrip mode={mode} />
        <DashTopbar mode={mode} onModeChange={onModeChange} instanceId={instanceId} />
        <div className="dash-content">
          <AnimatePresence mode="wait">
            {mode === 'doc' && <DashDoc key="doc" />}
            {mode === 'canvas' && <DashBoard key="canvas" />}
            {mode === 'graph' && <DashGraph key="graph" />}
            {mode === 'ai' && <DashAI key="ai" />}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

const fadeProps = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const },
};

const WORKSPACE_ITEMS = [
  { icon: BookOpen, label: 'Daily Journal' },
  { icon: CheckSquare, label: 'My Tasks' },
  { icon: Calendar, label: 'Calendar' },
];

const DOC_TREE = [
  { icon: '📄', title: 'Product principles', depth: 0, active: true },
  { icon: '📄', title: 'Weekly planning', depth: 0 },
  { icon: '📄', title: 'Reading notes', depth: 1 },
];

const WORKSPACE_TABS = [
  { icon: Pin, label: 'commandCenter', pinned: true },
  { icon: Users, label: 'Teamspace' },
  { icon: Inbox, label: 'Inbox' },
  { emoji: '📝', label: 'Product principles', active: true },
  { icon: Ticket, label: 'Support Tickets', hideSm: true },
  { icon: Store, label: 'Marketplace', hideSm: true },
];

function DashSidebar() {
  return (
    <aside className="dash-sidebar dash-sidebar-floating">
      <div className="dash-sidebar-header">
        <button className="dash-ws-btn" type="button" tabIndex={-1}>
          <span className="dash-logo-box dark"><img src="/logo-256.webp" alt="" /></span>
          <span className="dash-ws-info">
            <span className="dash-ws-name">My Workspace</span>
            <span className="dash-ws-sub">Alex&apos;s Workspace</span>
          </span>
          <ChevronDown size={10} />
        </button>
      </div>

      {/* 5-icon quick action bar */}
      <div className="dash-quick-bar">
        {[Folder, MessageSquare, Calendar, LayoutGrid, Bell].map((Icon, i) => (
          <span className={`dash-quick-icon ${i === 0 ? 'active' : ''}`} key={i}>
            <Icon size={11} strokeWidth={1.8} />
          </span>
        ))}
      </div>

      <div className="dash-search">
        <Search size={11} />
        <span>Search work...</span>
        <kbd>CTRL+K</kbd>
      </div>

      <div className="dash-scroll">
        <DashSection title="Workspace">
          {WORKSPACE_ITEMS.map(({ icon: Icon, label }) => (
            <div className="dash-nav-item" key={label}>
              <Icon size={11} strokeWidth={1.8} /><span>{label}</span>
            </div>
          ))}
        </DashSection>

        <DashSection title="Company">
          <div className="dash-company-card">
            <span className="dash-company-icon"><Building2 size={11} /></span>
            <span className="dash-company-text">
              <span className="dash-company-name">Noska HQ</span>
              <span className="dash-company-role">Organization Owner</span>
            </span>
            <ChevronDown size={9} />
          </div>
        </DashSection>

        <DashSection title="Favorites">
          <div className="dash-nav-item compact">
            <Star size={10} className="dash-star" /><span>Product principles</span>
          </div>
        </DashSection>

        <DashSection title="Private Documents">
          {DOC_TREE.map((d) => (
            <div
              key={d.title}
              className={`dash-tree-item ${d.active ? 'active' : ''}`}
              style={{ paddingLeft: 8 + d.depth * 10 }}
            >
              <span>{d.icon}</span><span className="truncate">{d.title}</span>
            </div>
          ))}
        </DashSection>
      </div>

      <div className="dash-sidebar-footer">
        <button className="dash-new-btn" type="button" tabIndex={-1}>
          <Plus size={11} /><span>New Creation</span><kbd>CTRL+P</kbd>
        </button>
      </div>
    </aside>
  );
}

function DashSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="dash-section">
      <div className="dash-section-title">{title}</div>
      <div className="dash-section-body">{children}</div>
    </div>
  );
}

function DashTabStrip({ mode }: { mode: string }) {
  return (
    <div className="dash-tab-strip">
      {WORKSPACE_TABS.map((t) => {
        const Icon = t.icon;
        return (
          <div
            key={t.label}
            className={`dash-browser-tab ${t.active ? 'active' : ''} ${t.hideSm ? 'hide-sm' : ''}`}
          >
            {t.emoji ? (
              <span className="dash-tab-emoji">{t.emoji}</span>
            ) : Icon ? (
              <Icon size={10} className={t.pinned ? 'dash-tab-pin' : ''} />
            ) : null}
            <span className="truncate">{t.label}</span>
          </div>
        );
      })}
      <span className="dash-tab-mode-tag">{mode.toUpperCase()}</span>
    </div>
  );
}

const MODES = [
  { id: 'doc', label: 'Document' },
  { id: 'canvas', label: 'Canvas' },
  { id: 'graph', label: 'Graph' },
];

function DashTopbar({
  mode,
  onModeChange,
  instanceId,
}: {
  mode: string;
  onModeChange?: (m: string) => void;
  instanceId: string;
}) {
  const pillId = `dash-mode-pill-${instanceId}`;
  const activeTab = mode === 'ai' ? 'doc' : mode;

  return (
    <div className="dash-topbar">
      <div className="dash-topbar-title">
        <span>📝</span>
        <span className="dash-topbar-page-title">Product principles</span>
        <span className="dash-private-badge"><Lock size={8} /> Private</span>
      </div>

      <div className="dash-mode-switch">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onModeChange?.(m.id)}
            className={`dash-mode-btn ${activeTab === m.id ? 'active' : ''}`}
            style={{ cursor: onModeChange ? 'pointer' : 'default' }}
            tabIndex={-1}
          >
            {activeTab === m.id && (
              <motion.div
                layoutId={pillId}
                className="dash-mode-pill"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="dash-mode-label">{m.label}</span>
          </button>
        ))}
      </div>

      <span className="dash-save-state"><Check size={10} /> Saved</span>
      <button className="dash-share-btn" type="button" tabIndex={-1}><Lock size={10} /> Share <ChevronDown size={9} /></button>
      <span className="dash-icon-btn hide-sm"><Link2 size={11} /></span>
      <span className="dash-icon-btn hide-sm"><Bookmark size={11} /></span>
      <button
        type="button"
        onClick={() => onModeChange?.(mode === 'ai' ? 'doc' : 'ai')}
        className={`dash-ai-btn ${mode === 'ai' ? 'active' : ''}`}
        style={{ cursor: onModeChange ? 'pointer' : 'default' }}
        tabIndex={-1}
      >
        <Sparkles size={11} /> AI
      </button>
      <span className="dash-icon-btn hide-sm"><Undo2 size={11} /></span>
      <span className="dash-icon-btn hide-sm"><Redo2 size={11} /></span>
      <span className="dash-icon-btn hide-sm"><Sun size={11} /></span>
    </div>
  );
}

function DashDoc() {
  const [checkedSecond, setCheckedSecond] = useState(false);

  return (
    <motion.div className="dash-doc dash-doc-v2" {...fadeProps}>
      <motion.div
        className="dash-doc-emoji"
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.05, type: 'spring', stiffness: 320, damping: 20 }}
      >
        📝
      </motion.div>
      <h4>Product principles</h4>
      <p className="dash-doc-copy">
        Clarity before density. Every document, task, and graph node lives in one calm workspace.
      </p>

      <motion.div
        className="dash-doc-todo"
        initial={{ opacity: 0, x: -6 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.14 }}
      >
        <span className="dash-check"><Check size={9} /></span>
        <span>Draft the onboarding flow</span>
      </motion.div>

      <motion.button
        type="button"
        onClick={() => setCheckedSecond((v) => !v)}
        className={`dash-doc-todo interactive ${checkedSecond ? '' : 'muted'}`}
        initial={{ opacity: 0, x: -6 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.22 }}
      >
        <span className={`dash-check ${checkedSecond ? '' : 'empty'}`}>
          {checkedSecond && <Check size={9} />}
        </span>
        <span style={{ textDecoration: checkedSecond ? 'line-through' : 'none' }}>
          Share with the team
        </span>
      </motion.button>

      <motion.div
        className="dash-slash-hint"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0.5, 0.9, 0.5] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        Press &apos;space&apos; for AI or &apos;/&apos; for commands
      </motion.div>
    </motion.div>
  );
}

const BOARD_COLUMNS = [
  {
    key: 'todo', label: 'Not started', dot: '#9CA3AF', cards: [
      { icon: '📄', title: 'Update onboarding copy', tag: 'Docs' },
      { icon: '🗂️', title: 'Review campaign assets', tag: 'Design' },
    ],
  },
  {
    key: 'progress', label: 'In progress', dot: '#5B7FA6', cards: [
      { icon: '✨', title: 'Ship graph view physics', tag: 'Engineering' },
      { icon: '📊', title: 'Weekly status report', tag: 'Ops' },
    ],
  },
  {
    key: 'done', label: 'Done', dot: '#6E8A6C', cards: [
      { icon: '✅', title: 'Spaced repetition queue', tag: 'Shipped' },
    ],
  },
];

function DashBoard() {
  return (
    <motion.div className="dash-board" {...fadeProps}>
      {BOARD_COLUMNS.map((col, colIdx) => (
        <div className="dash-board-col" key={col.key}>
          <div className="dash-board-col-header">
            <span className="dash-board-dot" style={{ background: col.dot }} />
            <span>{col.label}</span>
            <span className="dash-board-count">{col.cards.length}</span>
          </div>
          <div className="dash-board-cards">
            {col.cards.map((c, cardIdx) => (
              <motion.div
                className="dash-board-card"
                key={c.title}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: colIdx * 0.06 + cardIdx * 0.05, duration: 0.28 }}
                whileHover={{ y: -2 }}
              >
                <div className="dash-board-card-top"><span>{c.icon}</span><span>{c.title}</span></div>
                <span className="dash-board-card-tag">{c.tag}</span>
              </motion.div>
            ))}
          </div>
        </div>
      ))}
    </motion.div>
  );
}

const GRAPH_NODES = [
  { x: 130, y: 30 },
  { x: 62, y: 78 },
  { x: 148, y: 92 },
  { x: 200, y: 76 },
  { x: 96, y: 138 },
  { x: 168, y: 148 },
];
const GRAPH_EDGES = [[0, 1], [0, 2], [0, 3], [1, 4], [2, 5]];

function DashGraph() {
  return (
    <motion.div className="dash-graph" {...fadeProps}>
      <svg viewBox="0 0 260 170" className="dash-graph-svg">
        {GRAPH_EDGES.map(([a, b], i) => (
          <motion.line
            key={i}
            x1={GRAPH_NODES[a].x} y1={GRAPH_NODES[a].y}
            x2={GRAPH_NODES[b].x} y2={GRAPH_NODES[b].y}
            className="dash-graph-edge"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.55, delay: i * 0.06 }}
          />
        ))}
        {GRAPH_NODES.map((n, i) => (
          <motion.circle
            key={i}
            cx={n.x}
            r={i === 0 ? 9 : 6}
            className={`dash-graph-node ${i === 0 ? 'primary' : ''}`}
            animate={{ cy: [n.y, n.y - 5, n.y] }}
            transition={{ duration: 4 + i * 0.3, repeat: Infinity, ease: 'easeInOut' }}
            initial={{ cy: n.y }}
          />
        ))}
      </svg>
      <span className="dash-graph-caption"><GitBranch size={11} /> 6 connected pages</span>
    </motion.div>
  );
}

function DashAI() {
  return (
    <motion.div className="dash-ai" {...fadeProps}>
      <div className="dash-ai-header"><Sparkles size={12} /> Ask AI about this page</div>
      <motion.div
        className="dash-ai-prompt"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
      >
        <span className="dash-ai-label">You asked</span>
        <p>&quot;What&apos;s covered on this page?&quot;</p>
      </motion.div>
      <motion.div
        className="dash-ai-response"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.18 }}
      >
        <p>This page covers the product principles guiding Noska&apos;s editor — clarity first, structure that follows understanding, and calm defaults.</p>
      </motion.div>
    </motion.div>
  );
}
