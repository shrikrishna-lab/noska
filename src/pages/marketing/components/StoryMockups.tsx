import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Star, Type, Heading1, Heading2, Heading3, List, CheckSquare, Image as ImageIcon,
  BookOpen, Table2, Sparkles, Globe, ChevronLeft, ChevronRight, Search as SearchIcon,
  Plus, ZoomIn, GitBranch, FileText, Edit3, MessageSquare,
} from 'lucide-react';
import { MacWindow } from './MacWindow';

/**
 * Four real-UI recreations, one per landing-page story section — each
 * matches a specific real screen in the app rather than an abstract
 * line-and-icon placeholder. Built as hand-recreated DOM/CSS (same
 * approach as DashboardShell) rather than embedded screenshots, so they
 * stay crisp at any size and need no external image asset.
 */

/* ---------------------------------------------------------------- */
/* 1. Capture — the slash-command menu                                */
/* ---------------------------------------------------------------- */
const SLASH_COMMANDS = [
  { icon: Type, title: 'Text', desc: 'Plain text block — the default block type', suggested: true },
  { icon: Heading1, title: 'Heading 1', desc: 'Large section heading', kbd: '#' },
  { icon: Heading2, title: 'Heading 2', desc: 'Medium section heading', kbd: '##' },
  { icon: List, title: 'Bulleted list', desc: 'Unordered list item', kbd: '-' },
  { icon: CheckSquare, title: 'To-do list', desc: 'Checkable task item', kbd: '[]' },
];

export function CaptureMockup() {
  return (
    <MacWindow title="Usecase" className="story-mock-window">
      <div className="story-slash-page">
        <div className="story-slash-page-title"><FileText size={13} /> Workspace</div>
        <div className="story-slash-input-row">
          <span className="story-slash-grip">⠿</span>
          <span className="story-slash-caret-icon">○</span>
          <span className="story-slash-char">/</span>
        </div>
        <div className="story-slash-menu">
          <div className="story-slash-search">
            <SearchIcon size={12} />
            <span>Search or type a command...</span>
          </div>
          <div className="story-slash-section-label"><Star size={9} /> SUGGESTED</div>
          {SLASH_COMMANDS.map(({ icon: Icon, title, desc, kbd, suggested }) => (
            <div key={title} className={`story-slash-item ${suggested ? 'active' : ''}`}>
              <span className="story-slash-item-icon"><Icon size={13} strokeWidth={1.7} /></span>
              <span className="story-slash-item-text">
                <span className="story-slash-item-title">{title}</span>
                <span className="story-slash-item-desc">{desc}</span>
              </span>
              {kbd && <kbd>{kbd}</kbd>}
            </div>
          ))}
        </div>
      </div>
    </MacWindow>
  );
}

/* ---------------------------------------------------------------- */
/* 2. Organize — table view morphing into a calendar view             */
/* ---------------------------------------------------------------- */
const TABLE_COLS = ['Day 1', 'Day 2', 'Day 3'];
const TABLE_ROW = ['Change UI', 'Add New Features', 'Test Changes'];
const CAL_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export function OrganizeMockup() {
  return (
    <div className="story-organize-stack">
      <motion.div
        className="story-mini-table"
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-60px' }}
        transition={{ duration: 0.5 }}
      >
        <div className="story-mini-table-row header">
          {TABLE_COLS.map((c) => <span key={c}>{c}</span>)}
        </div>
        <div className="story-mini-table-row">
          {TABLE_ROW.map((c) => <span key={c}>{c}</span>)}
        </div>
        <div className="story-mini-table-actions">
          <span>Add row</span><span>Add column</span>
        </div>
      </motion.div>

      <motion.div
        className="story-mini-calendar"
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-60px' }}
        transition={{ duration: 0.5, delay: 0.15 }}
      >
        <div className="story-mini-cal-toolbar">
          <Table2 size={12} /> <span>Calendar</span>
          <span className="story-mini-cal-toolbar-search"><SearchIcon size={10} /></span>
        </div>
        <div className="story-mini-cal-nav">
          <ChevronLeft size={12} />
          <span>July 2026</span>
          <ChevronRight size={12} />
          <span className="story-mini-cal-today">Today</span>
        </div>
        <div className="story-mini-cal-grid">
          {CAL_DAYS.map((d) => <span key={d} className="story-mini-cal-dow">{d}</span>)}
          {Array.from({ length: 14 }).map((_, i) => (
            <span key={i} className={`story-mini-cal-cell ${i === 4 ? 'today' : ''}`}>{i > 2 ? i - 2 : ''}</span>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* 3. Connect — the Thought Graph mind-map canvas                     */
/* ---------------------------------------------------------------- */
type ObsidianNode = {
  id: string;
  label: string;
  x: number;
  y: number;
  r: number;
  color: string;
  links: string[];
};

const OBSIDIAN_NODES: ObsidianNode[] = [
  { id: 'spec', label: 'Product Spec', x: 50, y: 52, r: 8.5, color: '#c27042', links: ['roadmap', 'tokens', 'mcp', 'launch', 'api'] },
  { id: 'roadmap', label: 'Q4 Roadmap', x: 26, y: 34, r: 6.5, color: '#8a6d46', links: ['spec', 'launch', 'sprint', 'metrics'] },
  { id: 'tokens', label: 'Design System', x: 74, y: 32, r: 6, color: '#2f7d5b', links: ['spec', 'ui', 'launch'] },
  { id: 'mcp', label: 'MCP Gateway', x: 26, y: 72, r: 6.5, color: '#3b6fd8', links: ['spec', 'api', 'oauth'] },
  { id: 'launch', label: 'Launch Notes', x: 73, y: 70, r: 6.5, color: '#c27042', links: ['spec', 'roadmap', 'tokens', 'press'] },
  { id: 'api', label: 'Open API', x: 48, y: 80, r: 5, color: '#3b6fd8', links: ['spec', 'mcp'] },
  { id: 'sprint', label: 'Sprint 14', x: 14, y: 50, r: 4.2, color: '#706c64', links: ['roadmap'] },
  { id: 'metrics', label: 'Retention', x: 35, y: 20, r: 4.2, color: '#706c64', links: ['roadmap'] },
  { id: 'ui', label: 'Components', x: 86, y: 48, r: 4.2, color: '#2f7d5b', links: ['tokens'] },
  { id: 'oauth', label: 'Auth Vault', x: 16, y: 84, r: 4.2, color: '#706c64', links: ['mcp'] },
  { id: 'press', label: 'Changelog', x: 84, y: 84, r: 4.2, color: '#706c64', links: ['launch'] },
];

const OBSIDIAN_EDGES: Array<[string, string]> = [
  ['spec', 'roadmap'],
  ['spec', 'tokens'],
  ['spec', 'mcp'],
  ['spec', 'launch'],
  ['spec', 'api'],
  ['roadmap', 'launch'],
  ['roadmap', 'sprint'],
  ['roadmap', 'metrics'],
  ['tokens', 'ui'],
  ['tokens', 'launch'],
  ['mcp', 'api'],
  ['mcp', 'oauth'],
  ['launch', 'press'],
];

export function ConnectMockup() {
  const [activeId, setActiveId] = useState<string>('spec');
  const [zoomed, setZoomed] = useState(false);
  const activeNode = OBSIDIAN_NODES.find((n) => n.id === activeId) || OBSIDIAN_NODES[0];
  const nodeMap = new Map(OBSIDIAN_NODES.map((n) => [n.id, n]));
  const linkCount = activeNode.links.length;

  return (
    <div
      className="story-graph-canvas"
      style={{
        background: 'radial-gradient(circle at 50% 52%, #ffffff 0%, #f4f1ea 100%)',
        borderColor: '#e4ded2',
      }}
    >
      <div className="story-graph-toolbar">
        <span className="story-graph-toolbar-label">
          {activeNode.label}{' '}
          <span>
            {linkCount} {linkCount === 1 ? 'link' : 'links'}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setZoomed((z) => !z)}
          className="story-graph-toolbar-actions"
          title="Toggle graph zoom"
          style={{ cursor: 'pointer' }}
        >
          <SearchIcon size={11} />
          <ZoomIn size={11} />
        </button>
      </div>

      <motion.svg
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid meet"
        style={{ width: '100%', height: '100%', display: 'block' }}
        animate={{ scale: zoomed ? 1.12 : 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      >
        {/* Subtle dot grid */}
        <defs>
          <pattern id="obsidian-grid" width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="4" cy="4" r="0.28" fill="rgba(28, 27, 24, 0.1)" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="100" height="100" fill="url(#obsidian-grid)" />

        {/* Edges */}
        {OBSIDIAN_EDGES.map(([fromId, toId]) => {
          const from = nodeMap.get(fromId);
          const to = nodeMap.get(toId);
          if (!from || !to) return null;
          const isLinked = fromId === activeId || toId === activeId;
          return (
            <line
              key={`${fromId}-${toId}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={isLinked ? '#c27042' : '#cfc8ba'}
              strokeWidth={isLinked ? 0.55 : 0.32}
              strokeOpacity={isLinked ? 0.95 : 0.65}
              style={{ transition: 'stroke 0.2s ease, stroke-opacity 0.2s ease' }}
            />
          );
        })}

        {/* Nodes + Labels */}
        {OBSIDIAN_NODES.map((node) => {
          const isSelected = node.id === activeId;
          const isNeighbor = activeNode.links.includes(node.id);
          const dimmed = !isSelected && !isNeighbor;
          return (
            <g
              key={node.id}
              onClick={() => setActiveId(node.id)}
              onMouseEnter={() => setActiveId(node.id)}
              style={{
                cursor: 'pointer',
                opacity: dimmed ? 0.38 : 1,
                transition: 'opacity 0.2s ease',
              }}
            >
              {isSelected && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r * 0.42 + 1.8}
                  fill="none"
                  stroke={node.color}
                  strokeWidth={0.45}
                  strokeOpacity={0.75}
                />
              )}
              <circle
                cx={node.x}
                cy={node.y}
                r={isSelected ? node.r * 0.42 : node.r * 0.34}
                fill={node.color}
              />
              <text
                x={node.x}
                y={node.y + node.r * 0.42 + 3.8}
                textAnchor="middle"
                fill={isSelected ? '#1c1b18' : '#57534a'}
                fontSize={isSelected ? 3.1 : 2.6}
                fontWeight={isSelected ? 600 : 500}
                fontFamily="Inter, system-ui, sans-serif"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </motion.svg>
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* 4. Remember — flashcard-style block cards with Edit/Comment        */
/* ---------------------------------------------------------------- */
const REMEMBER_CARDS = [
  { tag: 'H1', tagClass: 'h1', title: 'Getting Started', hash: '36b4' },
  { tag: 'TEXT', tagClass: 'text', title: 'Welcome to Noska! Here are a few tips to get moving fast.', hash: '72ae' },
  { tag: 'BULLET', tagClass: 'bullet', title: 'Type "/" anywhere to insert a block', hash: '7738' },
  { tag: 'BULLET', tagClass: 'bullet', title: 'Press "Ctrl+K" to open the command palette', hash: '9f52' },
];

export function RememberMockup() {
  return (
    <div className="story-remember-grid">
      {REMEMBER_CARDS.map((card, i) => (
        <motion.div
          key={card.hash}
          className="story-remember-card"
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.4, delay: i * 0.06 }}
        >
          <div className="story-remember-card-head">
            <span className="story-remember-grip">⠿</span>
            <span className={`story-remember-tag tag-${card.tagClass}`}>{card.tag}</span>
          </div>
          <p>{card.title}</p>
          <div className="story-remember-card-foot">
            <span className="story-remember-hash">{card.hash}</span>
            <span className="story-remember-actions">
              <Edit3 size={11} /> <MessageSquare size={11} />
            </span>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
