import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  Kanban,
  Mic,
  Terminal,
  Check,
  Sparkles,
  Play,
  ArrowUpRight,
} from 'lucide-react';

type StageMode = 'docs' | 'board' | 'voice' | 'mcp';

const MODES: Array<{ id: StageMode; label: string; icon: typeof FileText }> = [
  { id: 'docs', label: 'Docs', icon: FileText },
  { id: 'board', label: 'Board', icon: Kanban },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'mcp', label: 'MCP', icon: Terminal },
];

const INITIAL_TASKS = [
  { id: 't1', text: 'Ship v1.1 MCP connector registry', done: true, tag: 'ENG' },
  { id: 't2', text: 'Record 60s Flow voice walkthrough', done: true, tag: 'VOICE' },
  { id: 't3', text: 'Invite first 500 waitlist founders', done: false, tag: 'GROWTH' },
  { id: 't4', text: 'Sync Linear sprint issues to Q4 doc', done: false, tag: 'OPS' },
];

const INITIAL_CARDS = [
  { id: 'c1', title: 'OAuth token vault', status: 'Done' as const, owner: '@kai' },
  { id: 'c2', title: 'Realtime cursor presence', status: 'In Progress' as const, owner: '@mira' },
  { id: 'c3', title: 'Mobile share extension', status: 'Todo' as const, owner: '@dev' },
];

const MCP_TOOLS = [
  {
    name: 'Linear',
    call: 'linear.issues.list({ team: "CORE", state: "started" })',
    result: '{ count: 4, synced: true, latencyMs: 38 }',
  },
  {
    name: 'GitHub',
    call: 'github.pulls.get({ repo: "noska/app", pr: 418 })',
    result: '{ status: "checks_passed", mergeable: true }',
  },
  {
    name: 'Slack',
    call: 'slack.post_message({ channel: "#ship-log", text: "v1.1 live" })',
    result: '{ ok: true, ts: "1732829104.001" }',
  },
  {
    name: 'Supabase',
    call: 'supabase.sql.read({ query: "SELECT count(*) FROM connectors" })',
    result: '{ rows: [{ count: 31 }], verified: true }',
  },
];

const WAVE_HEIGHTS = [28, 62, 44, 88, 52, 96, 68, 40, 82, 58, 92, 46, 74, 36, 64, 48];

export function InteractiveLaunchStage() {
  const [mode, setMode] = useState<StageMode>('docs');
  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const [aiDrafted, setAiDrafted] = useState(false);
  const [cards, setCards] = useState(INITIAL_CARDS);
  const [voiceCleaned, setVoiceCleaned] = useState(true);
  const [activeMcp, setActiveMcp] = useState(0);

  const toggleTask = (id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };

  const cycleCardStatus = (id: string) => {
    const order: Array<'Todo' | 'In Progress' | 'Done'> = ['Todo', 'In Progress', 'Done'];
    setCards((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const next = order[(order.indexOf(c.status) + 1) % order.length];
        return { ...c, status: next };
      })
    );
  };

  const doneCount = tasks.filter((t) => t.done).length;

  return (
    <motion.div
      id="sandbox"
      className="nl-stage-shell"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, delay: 0.32, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* Top chrome bar */}
      <div className="nl-stage-topbar">
        <div className="nl-stage-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>

        <div className="nl-stage-tabs" role="tablist" aria-label="Workspace mode switcher">
          {MODES.map(({ id, label, icon: Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                onClick={() => setMode(id)}
                className={`nl-stage-tab ${active ? 'is-active' : ''}`}
              >
                {active && (
                  <motion.span
                    layoutId="launchStagePill"
                    className="nl-stage-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="nl-stage-tab-inner">
                  <Icon size={13} />
                  {label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="nl-stage-meta">
          <span className="nl-stage-kbd">Cmd + K</span>
        </div>
      </div>

      {/* Interactive viewport */}
      <div className="nl-stage-body">
        <AnimatePresence mode="wait">
          {mode === 'docs' && (
            <motion.div
              key="docs"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="nl-stage-pane"
            >
              <div className="nl-stage-doc-head">
                <div>
                  <span className="nl-stage-mono-tag">Q4 LAUNCH SPEC</span>
                  <h3>Ship Noska v1.1 to Early Access</h3>
                </div>
                <div className="nl-stage-progress-pill">
                  {doneCount}/{tasks.length} complete
                </div>
              </div>

              <div className="nl-stage-task-list">
                {tasks.map((task) => (
                  <motion.button
                    key={task.id}
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    whileTap={{ scale: 0.99 }}
                    className={`nl-stage-task ${task.done ? 'is-done' : ''}`}
                  >
                    <span className={`nl-stage-check ${task.done ? 'is-checked' : ''}`}>
                      {task.done && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span className="nl-stage-task-text">{task.text}</span>
                    <span className="nl-stage-task-tag">{task.tag}</span>
                  </motion.button>
                ))}
              </div>

              <div className="nl-stage-slash-bar">
                <button
                  type="button"
                  onClick={() => setAiDrafted((v) => !v)}
                  className="nl-stage-slash-btn"
                >
                  <Sparkles size={13} />
                  {aiDrafted ? 'Reset /summarize' : 'Run /summarize on tasks'}
                </button>
                <AnimatePresence>
                  {aiDrafted && (
                    <motion.p
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="nl-stage-ai-note"
                    >
                      Summary: {doneCount} of {tasks.length} launch items are shipped. Next blocker: syncing Linear Q4 sprint issues before opening invites.
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}

          {mode === 'board' && (
            <motion.div
              key="board"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="nl-stage-pane"
            >
              <div className="nl-stage-doc-head">
                <div>
                  <span className="nl-stage-mono-tag">CLICK STATUS TO CYCLE</span>
                  <h3>Sprint 14 — Core Engineering</h3>
                </div>
              </div>
              <div className="nl-stage-board-grid">
                {cards.map((card) => (
                  <motion.div
                    layout
                    key={card.id}
                    className="nl-stage-board-card"
                    whileHover={{ y: -2 }}
                  >
                    <div className="nl-stage-board-top">
                      <span className="nl-stage-owner">{card.owner}</span>
                      <button
                        type="button"
                        onClick={() => cycleCardStatus(card.id)}
                        className={`nl-stage-status status-${card.status.toLowerCase().replace(/\s+/g, '-')}`}
                      >
                        {card.status}
                      </button>
                    </div>
                    <p className="nl-stage-board-title">{card.title}</p>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {mode === 'voice' && (
            <motion.div
              key="voice"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="nl-stage-pane"
            >
              <div className="nl-stage-doc-head">
                <div>
                  <span className="nl-stage-mono-tag">NOSKA FLOW VOICE</span>
                  <h3>Speak messy. Ship clean notes.</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setVoiceCleaned((v) => !v)}
                  className="nl-stage-slash-btn"
                >
                  <Play size={12} />
                  {voiceCleaned ? 'Show Raw Transcript' : 'Clean with Flow'}
                </button>
              </div>

              <div className="nl-stage-wave" aria-hidden="true">
                {WAVE_HEIGHTS.map((h, idx) => (
                  <motion.span
                    key={idx}
                    className="nl-stage-wave-bar"
                    animate={{ scaleY: [0.45, h / 100, 0.5] }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.4 + (idx % 4) * 0.2,
                      delay: idx * 0.05,
                      ease: 'easeInOut',
                    }}
                  />
                ))}
              </div>

              <div className="nl-stage-voice-box">
                {voiceCleaned ? (
                  <p>
                    “Hey team — let&apos;s push the launch announcement to Monday morning once legal signs off on the updated terms. I&apos;ll sync the Linear board tonight.”
                  </p>
                ) : (
                  <p style={{ color: 'var(--nl-text-muted)' }}>
                    “uh so yeah basically let&apos;s push the launch announcement to like Monday morning once legal uh signs off on terms and I&apos;ll sync Linear tonight”
                  </p>
                )}
              </div>
            </motion.div>
          )}

          {mode === 'mcp' && (
            <motion.div
              key="mcp"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="nl-stage-pane"
            >
              <div className="nl-stage-doc-head">
                <div>
                  <span className="nl-stage-mono-tag">LIVE MCP GATEWAY</span>
                  <h3>Click a tool to inspect its call</h3>
                </div>
              </div>

              <div className="nl-stage-mcp-pills">
                {MCP_TOOLS.map((tool, i) => (
                  <button
                    key={tool.name}
                    type="button"
                    onClick={() => setActiveMcp(i)}
                    className={`nl-stage-mcp-pill ${activeMcp === i ? 'is-active' : ''}`}
                  >
                    {tool.name}
                    <ArrowUpRight size={12} />
                  </button>
                ))}
              </div>

              <div className="nl-stage-terminal">
                <div className="nl-stage-term-line">
                  <span className="nl-stage-term-prompt">$</span>
                  <code>{MCP_TOOLS[activeMcp].call}</code>
                </div>
                <div className="nl-stage-term-res">
                  <code>{MCP_TOOLS[activeMcp].result}</code>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
