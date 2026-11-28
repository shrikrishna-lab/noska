import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, FileText, Database, Workflow, Plus, ArrowUpDown, Zap } from 'lucide-react';

const TABS = [
  { id: 'ai', icon: Sparkles, label: 'AI Assistant' },
  { id: 'docs', icon: FileText, label: 'Docs' },
  { id: 'databases', icon: Database, label: 'Databases' },
  { id: 'automation', icon: Workflow, label: 'Automation' },
] as const;

type TabId = (typeof TABS)[number]['id'];

const COPY: Record<TabId, { title: string; desc: string }> = {
  ai: {
    title: 'Ask Noska anything about your workspace.',
    desc: 'Bring your own key or use the built-in assistant to draft, summarize, and answer questions grounded in your docs — with MCP servers extending it to external tools.',
  },
  docs: {
    title: 'Write like it’s just text.',
    desc: 'A block-based editor with slash commands for tables, code, embeds, and callouts — nothing gets in the way of getting the thought down.',
  },
  databases: {
    title: 'One dataset, every view.',
    desc: 'Table, board, and calendar views all read from the same rows — reorganize your data without ever duplicating it.',
  },
  automation: {
    title: 'Let the busywork run itself.',
    desc: 'Trigger status changes, reminders, and MCP webhook actions automatically as your workspace changes.',
  },
};

const DOC_BLOCKS = [
  { id: 'b1', label: 'Heading 1', content: 'Q4 Launch Checklist' },
  { id: 'b2', label: 'Callout', content: 'All 31 MCP connectors verified for Early Access.' },
  { id: 'b3', label: 'Code', content: 'npx noska mcp connect linear' },
];

const DB_ROWS = [
  { name: 'MCP OAuth Vault', priority: 'P0', status: 'Shipped' },
  { name: 'Flow Voice Engine', priority: 'P0', status: 'Live' },
  { name: 'Mobile Share Sheet', priority: 'P1', status: 'In Review' },
];

export function AiShowcase() {
  const [active, setActive] = useState<TabId>('ai');
  const [aiText, setAiText] = useState('');
  const [typing, setTyping] = useState(false);
  const [insertedCount, setInsertedCount] = useState(2);
  const [sortAsc, setSortAsc] = useState(true);
  const [ruleActive, setRuleActive] = useState(true);

  const runDemo = () => {
    if (typing) return;
    setTyping(true);
    setAiText('');
    const full =
      'Summary: Noska brings docs, 8 database views, Flow voice notes, and 31+ MCP connectors into one workspace — claim your handle on the waitlist below.';
    let i = 0;
    const interval = setInterval(() => {
      if (i < full.length) {
        setAiText((prev) => prev + full.charAt(i));
        i++;
      } else {
        clearInterval(interval);
        setTyping(false);
      }
    }, 16);
  };

  const current = COPY[active];
  const sortedRows = sortAsc ? DB_ROWS : [...DB_ROWS].reverse();

  return (
    <section id="ai" className="nl-features" style={{ paddingTop: 24 }}>
      <div className="nl-container">
        <div className="nl-section-header">
          <h2>Intelligence woven through the whole workspace.</h2>
        </div>

        <div className="nl-showcase-tabs">
          {TABS.map(({ id, icon: Icon, label }) => {
            const isSelected = active === id;
            return (
              <button
                key={id}
                onClick={() => setActive(id)}
                className={`nl-showcase-tab ${isSelected ? 'is-active' : ''}`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="aiShowcaseTab"
                    className="nl-showcase-tab-pill"
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="nl-showcase-tab-inner">
                  <Icon size={15} strokeWidth={1.8} /> {label}
                </span>
              </button>
            );
          })}
        </div>

        <motion.div
          key={active}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="nl-showcase-panel"
        >
          <div>
            <h3 style={{ fontSize: 26, marginBottom: 12, lineHeight: 1.25 }}>{current.title}</h3>
            <p style={{ fontSize: 15, color: 'var(--nl-text-secondary)', lineHeight: 1.65 }}>{current.desc}</p>
          </div>

          <div>
            {active === 'ai' && (
              <div className="nl-showcase-card">
                <div className="nl-showcase-card-head">
                  <Sparkles size={15} /> Ask Noska AI
                </div>
                <div className="nl-showcase-prompt">
                  &ldquo;Summarize what ships in Noska Early Access.&rdquo;
                </div>
                <div className="nl-showcase-output">
                  {aiText || 'Click "Run AI Prompt" to stream a grounded workspace summary.'}
                  {typing && <span className="nl-cursor">|</span>}
                </div>
                <button className="nl-btn nl-btn-primary nl-btn-sm" style={{ marginTop: 14 }} onClick={runDemo} disabled={typing}>
                  <Sparkles size={13} /> {typing ? 'Streaming…' : aiText ? 'Run again' : 'Run AI Prompt'}
                </button>
              </div>
            )}

            {active === 'docs' && (
              <div className="nl-showcase-card">
                <div className="nl-showcase-card-head" style={{ justifyContent: 'space-between' }}>
                  <span>Block Editor</span>
                  <button
                    type="button"
                    className="nl-bento-chip is-active"
                    onClick={() => setInsertedCount((c) => (c >= DOC_BLOCKS.length ? 1 : c + 1))}
                  >
                    <Plus size={12} /> Insert /block
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <AnimatePresence>
                    {DOC_BLOCKS.slice(0, insertedCount).map((blk) => (
                      <motion.div
                        key={blk.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="nl-showcase-prompt"
                        style={{ marginBottom: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                      >
                        <span>{blk.content}</span>
                        <span className="nl-stage-task-tag">{blk.label}</span>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            )}

            {active === 'databases' && (
              <div className="nl-showcase-card">
                <div className="nl-showcase-card-head" style={{ justifyContent: 'space-between' }}>
                  <span>Roadmap DB</span>
                  <button type="button" className="nl-bento-chip" onClick={() => setSortAsc((s) => !s)}>
                    <ArrowUpDown size={12} /> Flip Order
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {sortedRows.map((row) => (
                    <motion.div
                      layout
                      key={row.name}
                      className="nl-showcase-prompt"
                      style={{ marginBottom: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <span style={{ fontWeight: 600 }}>{row.name}</span>
                      <span className="nl-stage-task-tag">{row.priority} · {row.status}</span>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}

            {active === 'automation' && (
              <div className="nl-showcase-card">
                <div className="nl-showcase-card-head" style={{ justifyContent: 'space-between' }}>
                  <span>Workflow Rule</span>
                  <button
                    type="button"
                    className={`nl-bento-chip ${ruleActive ? 'is-active' : ''}`}
                    onClick={() => setRuleActive((v) => !v)}
                  >
                    <Zap size={12} /> {ruleActive ? 'Active' : 'Paused'}
                  </button>
                </div>
                <div className="nl-showcase-prompt" style={{ marginBottom: 8 }}>
                  <strong>WHEN</strong> Linear issue moves to <code>Done</code>
                </div>
                <div className="nl-showcase-output" style={{ minHeight: 'auto' }}>
                  <strong>THEN</strong> Update linked Noska page &amp; notify <code>#ship-log</code> in Slack.
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
