import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Command,
  Copy,
  Check,
  Lock,
  ShieldCheck,
  Table2,
  Kanban,
  CalendarDays,
  Plug,
} from 'lucide-react';

const SLASH_COMMANDS = [
  { cmd: '/draft', output: 'Drafted 3-paragraph launch brief from your bullet points.' },
  { cmd: '/table', output: 'Inserted relational database with 8 switchable views.' },
  { cmd: '/sync', output: 'Pulled 6 open issues from Linear & GitHub into Tasks.' },
  { cmd: '/voice', output: 'Flow active — speak naturally, formatting automatically.' },
];

const CONNECTOR_GROUPS: Record<'All' | 'Dev' | 'Workspace' | 'Data', string[]> = {
  All: ['Google Workspace', 'Microsoft 365', 'GitHub', 'Linear', 'Slack', 'Figma', 'Notion', 'Supabase', 'Stripe', 'Zapier', 'Vercel', 'Cloudflare'],
  Dev: ['GitHub', 'GitLab', 'Bitbucket', 'Linear', 'Vercel', 'Supabase', 'Cloudflare', 'Sentry'],
  Workspace: ['Google Workspace', 'Microsoft 365', 'Notion', 'Slack', 'Figma', 'Zoom', 'ClickUp', 'Asana'],
  Data: ['Stripe', 'PostHog', 'Airtable', 'HubSpot', 'Salesforce', 'Shopify', 'Make', 'n8n'],
};

const VIEW_MODES = [
  { id: 'table', label: 'Table', icon: Table2, rows: ['Spec Review · Due Tue', 'MCP OAuth · Due Thu', 'Beta Invites · Fri'] },
  { id: 'board', label: 'Board', icon: Kanban, rows: ['Todo (4) → Doing (3) → Shipped (9)'] },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays, rows: ['Mon: Legal Signoff · Wed: v1.1 Cut · Fri: Open'] },
];

export function GenZBento() {
  const [activeCmd, setActiveCmd] = useState(0);
  const [connFilter, setConnFilter] = useState<'All' | 'Dev' | 'Workspace' | 'Data'>('All');
  const [viewMode, setViewMode] = useState<'table' | 'board' | 'calendar'>('table');
  const [handle, setHandle] = useState('alex');
  const [copiedPass, setCopiedPass] = useState(false);
  const [e2eeEnabled, setE2eeEnabled] = useState(true);

  const cleanHandle = (handle.replace(/[^a-zA-Z0-9_-]/g, '') || 'founder').toUpperCase().slice(0, 12);
  const asciiPass = [
    '+----------------------------------+',
    `|  NOSKA // EARLY ACCESS PASS      |`,
    `|  HANDLE : @${cleanHandle.padEnd(20, ' ')}  |`,
    '|  TIER   : FOUNDER CIRCLE         |',
    '+----------------------------------+',
  ].join('\n');

  const copyPass = () => {
    navigator.clipboard?.writeText(asciiPass);
    setCopiedPass(true);
    setTimeout(() => setCopiedPass(false), 1600);
  };

  const activeView = VIEW_MODES.find((v) => v.id === viewMode) || VIEW_MODES[0];

  return (
    <section id="features" className="nl-bento-section">
      <div className="nl-container">
        <div className="nl-section-header">
          <h2>Built for how your team actually ships.</h2>
          <p>Click through every tile — real workspace primitives, zero filler.</p>
        </div>

        <div className="nl-bento-grid">
          {/* Tile 1: Slash Commands (wide) */}
          <motion.div
            className="nl-bento-card nl-bento-span-2"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45 }}
          >
            <div className="nl-bento-head">
              <span className="nl-bento-num">01</span>
              <Command size={16} />
            </div>
            <h3>Slash commands that actually do things.</h3>
            <p>Type &ldquo;/&rdquo; anywhere to trigger AI drafts, databases, or live MCP syncs.</p>

            <div className="nl-bento-cmd-row">
              {SLASH_COMMANDS.map((item, idx) => (
                <button
                  key={item.cmd}
                  type="button"
                  onClick={() => setActiveCmd(idx)}
                  className={`nl-bento-chip ${activeCmd === idx ? 'is-active' : ''}`}
                >
                  {item.cmd}
                </button>
              ))}
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeCmd}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="nl-bento-console"
              >
                <code>{SLASH_COMMANDS[activeCmd].output}</code>
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {/* Tile 2: Real Stats */}
          <motion.div
            className="nl-bento-card nl-bento-dark"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, delay: 0.06 }}
          >
            <div className="nl-bento-head">
              <span className="nl-bento-num">02</span>
            </div>
            <div className="nl-bento-stat-stack">
              <div>
                <strong>33</strong>
                <span>Block types</span>
              </div>
              <div>
                <strong>8</strong>
                <span>Database views</span>
              </div>
              <div>
                <strong>31+</strong>
                <span>Live connectors</span>
              </div>
            </div>
          </motion.div>

          {/* Tile 3: View Switcher */}
          <motion.div
            className="nl-bento-card"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, delay: 0.1 }}
          >
            <div className="nl-bento-head">
              <span className="nl-bento-num">03</span>
            </div>
            <h3>One dataset. Eight lenses.</h3>
            <div className="nl-bento-seg">
              {VIEW_MODES.map(({ id, label, icon: Icon }) => {
                const active = viewMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setViewMode(id as 'table' | 'board' | 'calendar')}
                    className={`nl-bento-seg-btn ${active ? 'is-active' : ''}`}
                  >
                    {active && (
                      <motion.span
                        layoutId="bentoViewPill"
                        className="nl-bento-seg-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      />
                    )}
                    <span className="nl-bento-seg-label">
                      <Icon size={12} /> {label}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="nl-bento-view-preview">
              {activeView.rows.map((r) => (
                <div key={r} className="nl-bento-view-row">
                  {r}
                </div>
              ))}
            </div>
          </motion.div>

          {/* Tile 4: Live Connectors (wide) */}
          <motion.div
            className="nl-bento-card nl-bento-span-2"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, delay: 0.14 }}
          >
            <div className="nl-bento-head">
              <span className="nl-bento-num">04</span>
              <Plug size={16} />
            </div>
            <h3>17+ connectors &amp; MCP integrations.</h3>
            <div className="nl-bento-cmd-row">
              {(['All', 'Dev', 'Workspace', 'Data'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setConnFilter(tab)}
                  className={`nl-bento-chip ${connFilter === tab ? 'is-active' : ''}`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="nl-bento-conn-wrap">
              {CONNECTOR_GROUPS[connFilter].map((name) => (
                <span key={name} className="nl-bento-conn-badge">
                  {name}
                </span>
              ))}
            </div>
          </motion.div>

          {/* Tile 5: Tactile ASCII Founder Pass (wide) */}
          <motion.div
            className="nl-bento-card nl-bento-span-2 nl-bento-sand"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, delay: 0.18 }}
          >
            <div className="nl-bento-head">
              <span className="nl-bento-num">05</span>
              <button type="button" onClick={copyPass} className="nl-bento-copy-btn">
                {copiedPass ? <Check size={13} /> : <Copy size={13} />}
                {copiedPass ? 'Copied' : 'Copy ASCII'}
              </button>
            </div>
            <h3>Mint your ASCII invite preview.</h3>
            <div className="nl-bento-ascii-split">
              <div>
                <label className="nl-bento-input-label" htmlFor="nl-handle-input">
                  Your handle
                </label>
                <input
                  id="nl-handle-input"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="alex"
                  className="nl-bento-handle-input"
                />
              </div>
              <pre className="nl-bento-ascii-pre">{asciiPass}</pre>
            </div>
          </motion.div>

          {/* Tile 6: Security & Permissions */}
          <motion.div
            className="nl-bento-card"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, delay: 0.22 }}
          >
            <div className="nl-bento-head">
              <span className="nl-bento-num">06</span>
              {e2eeEnabled ? <Lock size={16} /> : <ShieldCheck size={16} />}
            </div>
            <h3>Zero silent access.</h3>
            <p>Every AI write &amp; connector scope requires explicit approval.</p>
            <button
              type="button"
              onClick={() => setE2eeEnabled((v) => !v)}
              className={`nl-bento-toggle ${e2eeEnabled ? 'is-on' : ''}`}
            >
              <span>{e2eeEnabled ? 'Permission Gate: Armed' : 'Permission Gate: Preview'}</span>
              <span className="nl-bento-toggle-knob" />
            </button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
