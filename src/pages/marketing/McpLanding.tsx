import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Copy, Check, Terminal, ArrowRight, ShieldAlert, Zap, Search, KeyRound, Plug, Play, ShieldCheck, Layers, Cpu,
} from 'lucide-react';
import { HoldToConfirm } from './components/HoldToConfirm';
import { resolvePublicSupabaseUrl, mcpEndpoint, oneLinkUrl, isValidKeyInput } from '../../features/api/mcpConnect';

const TOOL_GROUPS = [
  { g: 'content', n: 17, tools: ['search', 'fetch', 'create-pages', 'update-page', 'archive-page', 'restore-page', 'duplicate-page', 'move-page', 'list-pages', 'list-child-pages', 'get-parent-page', 'get-page-tree', 'append-blocks', 'get-block', 'update-block', 'delete-block', 'bulk-archive-pages'] },
  { g: 'commands', n: 4, tools: ['list-commands', 'search-commands', 'get-command', 'execute-command'] },
  { g: 'tasks', n: 7, tools: ['list-tasks', 'create-task', 'update-task', 'complete-task', 'reopen-task', 'bulk-update-tasks', 'update-task-metadata'] },
  { g: 'learning', n: 5, tools: ['list-reviews', 'add-study-card', 'reschedule-review', 'get-study-progress', 'create-study-plan'] },
  { g: 'databases', n: 6, tools: ['list-databases', 'get-database', 'query-database', 'create-row', 'update-row', 'create-view'] },
  { g: 'agents', n: 12, tools: ['list-agents', 'get-agent', 'create-agent', 'update-agent', 'archive-agent', 'run-agent', 'inspect-agent-run', 'cancel-agent-run', 'retry-agent-run', 'list-agent-runs', 'get-agent-status', 'configure-agent'] },
  { g: 'automations', n: 9, tools: ['list-automations', 'create-automation', 'update-automation', 'archive-automation', 'run-automation', 'inspect-automation-run', 'cancel-automation-run', 'retry-automation-run', 'list-automation-runs'] },
  { g: 'context', n: 2, tools: ['get-workspace-context', 'get-current-context'] },
  { g: 'system', n: 1, tools: ['verify'] },
  { g: 'workspace', n: 8, tools: ['list-workspaces', 'get-workspace', 'create-workspace', 'update-workspace', 'archive-workspace', 'switch-workspace', 'get-current-workspace', 'get-workspace-members'] },
  { g: 'templates', n: 6, tools: ['list-templates', 'get-template', 'create-template', 'create-from-template', 'update-template', 'archive-template'] },
  { g: 'dashboards', n: 5, tools: ['list-dashboards', 'get-dashboard', 'create-dashboard', 'update-dashboard', 'archive-dashboard'] },
  { g: 'webhooks', n: 7, tools: ['list-webhooks', 'create-webhook', 'update-webhook', 'delete-webhook', 'rotate-webhook-secret', 'test-webhook', 'list-webhook-deliveries'] },
  { g: 'events', n: 1, tools: ['list-events'] },
  { g: 'connections', n: 2, tools: ['list-connected-accounts', 'disconnect-connected-account'] },
  { g: 'intelligence', n: 3, tools: ['summarize-page', 'extract-tasks', 'ask-noska'] },
  { g: 'execution', n: 1, tools: ['noska_execute'] },
  { g: 'widgets', n: 7, tools: ['list-widget-catalog', 'list-custom-widgets', 'create-custom-widget', 'update-custom-widget', 'delete-custom-widget', 'get-widget-layout', 'set-widget-layout'] },
  { g: 'schedules', n: 4, tools: ['list-schedules', 'create-schedule', 'update-schedule', 'delete-schedule'] },
];
const TOTAL_TOOLS = TOOL_GROUPS.reduce((a, t) => a + t.n, 0);

const MCP_ENDPOINT = mcpEndpoint(resolvePublicSupabaseUrl(import.meta.env.VITE_SUPABASE_URL, import.meta.env.PROD));
const PROD_MCP_ENDPOINT = mcpEndpoint('https://yxgtmzksnyarlivgxujf.supabase.co');

const CLIENT_META = [
  { id: 'claude-desktop', name: 'Claude Desktop' },
  { id: 'claude-code', name: 'Claude Code' },
  { id: 'cursor', name: 'Cursor' },
  { id: 'vscode', name: 'VS Code' },
  { id: 'chatgpt', name: 'ChatGPT & agents' },
  { id: 'universal', name: 'Any client' },
] as const;

const PLAYGROUND_PRESETS = [
  {
    name: 'search',
    risk: 'GREEN',
    req: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'search', arguments: { query: 'Q3 architecture' } } },
    res: { ok: true, count: 4, hits: [{ id: 'pg_91a', title: 'Q3 Architecture Spec', score: 0.96 }] },
  },
  {
    name: 'create-pages',
    risk: 'YELLOW',
    req: { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'create-pages', arguments: { title: 'Sprint 14 Plan', markdown: '## Goals\n- [ ] Ship MCP v6.0.0' } } },
    res: { ok: true, verified: true, id: 'pg_7c4b', url: 'https://www.noska.me/app/pg_7c4b' },
  },
  {
    name: 'execute-command',
    risk: 'YELLOW',
    req: { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'execute-command', arguments: { page_id: 'pg_7c4b', command: '/todo Review security' } } },
    res: { ok: true, verified: true, block_type: 'to_do', id: 'blk_3e9f' },
  },
  {
    name: 'run-agent',
    risk: 'RED',
    req: { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'run-agent', arguments: { agent_id: 'ag_research', input: 'Summarize open blockers', confirm: true } } },
    res: { runId: 'run_8f2a', status: 'completed', verified: true, durationMs: 412 },
  },
  {
    name: 'archive-page',
    risk: 'RED',
    req: { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'archive-page', arguments: { page_id: 'pg_old' } } },
    res: { status: 'awaiting_confirmation', code: 'CONFIRM_REQUIRED', message: 'Re-call with confirm: true to archive.' },
  },
] as const;

export default function McpLanding() {
  const [client, setClient] = useState<(typeof CLIENT_META)[number]['id']>('claude-desktop');
  const [apiKey, setApiKey] = useState('');
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [copiedTool, setCopiedTool] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<string>('content');
  const [toolFilter, setToolFilter] = useState('');
  const [confirmedGate, setConfirmedGate] = useState(false);

  // Interactive Playground State
  const [presetIdx, setPresetIdx] = useState(0);
  const [runningCall, setRunningCall] = useState(false);
  const [lastRunPreset, setLastRunPreset] = useState(0);

  const preset = PLAYGROUND_PRESETS[presetIdx];
  const effectiveKey = isValidKeyInput(apiKey) ? apiKey.trim() : 'nsk_your_api_key_here';

  const configSnippet = useMemo(() => {
    if (client === 'chatgpt') return oneLinkUrl(PROD_MCP_ENDPOINT, effectiveKey);
    if (client === 'claude-code') {
      return `claude mcp add --transport http noska ${MCP_ENDPOINT} --header "Authorization: Bearer ${effectiveKey}"`;
    }
    return JSON.stringify(
      {
        mcpServers: {
          noska: {
            url: MCP_ENDPOINT,
            headers: { Authorization: `Bearer ${effectiveKey}` },
          },
        },
      },
      null,
      2
    );
  }, [client, effectiveKey]);

  const filteredGroups = useMemo(() => {
    const q = toolFilter.trim().toLowerCase();
    if (!q) return TOOL_GROUPS;
    return TOOL_GROUPS.map((grp) => ({
      ...grp,
      tools: grp.tools.filter((t) => t.toLowerCase().includes(q) || grp.g.toLowerCase().includes(q)),
    })).filter((grp) => grp.tools.length > 0);
  }, [toolFilter]);

  const currentGroup = filteredGroups.find((x) => x.g === activeGroup) ?? filteredGroups[0];

  const handleCopyConfig = () => {
    navigator.clipboard?.writeText(configSnippet);
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 2000);
  };

  const handleRunPlayground = (idx: number) => {
    setPresetIdx(idx);
    setRunningCall(true);
    setTimeout(() => {
      setRunningCall(false);
      setLastRunPreset(idx);
    }, 450);
  };

  return (
    <div className="min-h-screen bg-[#faf9f6] text-[var(--text)] font-sans selection:bg-[#E3CFB3]">
      <div className="mx-auto max-w-6xl px-6 py-16 sm:py-24 space-y-20">
        {/* Hero + Interactive JSON-RPC Playground */}
        <section className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-5 space-y-6"
          >
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-normal tracking-tight text-[var(--text)] leading-[1.06]">
              Your workspace, agent-native.
            </h1>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              Connect Claude Desktop, Cursor, or ChatGPT to Noska over streamable HTTP with {TOTAL_TOOLS} verified tools.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/docs/mcp"
                style={{ color: '#ffffff' }}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--text)] hover:bg-black active:scale-[0.98] px-5 py-2.5 text-xs font-semibold text-white transition"
              >
                Read MCP Docs <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/api-keys"
                style={{ color: '#1c1b18' }}
                className="inline-flex items-center gap-2 rounded-xl border border-[#dcd0bc] bg-white hover:bg-[var(--surface-2)] active:scale-[0.98] px-5 py-2.5 text-xs font-semibold text-[var(--text)] transition"
              >
                <KeyRound className="h-3.5 w-3.5" /> Get API Key
              </Link>
            </div>
          </motion.div>

          {/* Interactive App-Frame Playground */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-7 rounded-3xl border border-[var(--border)] bg-[var(--text)] p-5 sm:p-6 text-[#faf9f6] shadow-[0_24px_60px_rgba(28,27,24,0.16)] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[#E3CFB3]" />
                <span className="font-mono text-xs text-[#E3CFB3]">Interactive JSON-RPC Sandbox</span>
              </div>
              <button
                type="button"
                onClick={() => handleRunPlayground(presetIdx)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E3CFB3] hover:bg-[#eddcc4] active:scale-95 px-3 py-1 text-[11px] font-semibold text-[var(--text)] transition cursor-pointer"
              >
                <Play className="h-3 w-3" /> {runningCall ? 'Running...' : 'Run Tool Call'}
              </button>
            </div>

            {/* Tool Selector Pills */}
            <div className="flex flex-wrap gap-1.5">
              {PLAYGROUND_PRESETS.map((p, i) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => handleRunPlayground(i)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-[11px] transition cursor-pointer ${
                    presetIdx === i
                      ? 'bg-white/15 text-white border border-[#E3CFB3]/50'
                      : 'bg-white/5 text-white/60 hover:text-white border border-transparent'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      p.risk === 'GREEN' ? 'bg-emerald-400' : p.risk === 'YELLOW' ? 'bg-amber-400' : 'bg-rose-400'
                    }`}
                  />
                  {p.name}
                </button>
              ))}
            </div>

            {/* Request & Verified Response */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5 space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-white/45">→ Request</p>
                <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[#E3CFB3]">
                  {JSON.stringify(preset.req, null, 2)}
                </pre>
              </div>
              <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5 space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-white/45">← Response</p>
                <AnimatePresence mode="wait">
                  <motion.pre
                    key={`${lastRunPreset}-${runningCall}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-x-auto font-mono text-[11px] leading-relaxed text-emerald-300"
                  >
                    {runningCall ? '// dispatching over streamable HTTP…' : JSON.stringify(preset.res, null, 2)}
                  </motion.pre>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Animated Architecture Diagram (Hub → Processor → 3 Parallel Lanes) */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-6 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-serif text-3xl font-normal text-[var(--text)]">Verified execution pipeline</h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                Every request flows through key hashing, scope checks, and post-write database verification.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3 items-stretch">
            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-[var(--border)] bg-white p-5 space-y-2 transition"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] text-[var(--text-muted)]">01 INPUT</span>
                <KeyRound className="h-4 w-4 text-[var(--text)]" />
              </div>
              <h3 className="text-sm font-semibold text-[var(--text)]">AI Client + API Key</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Bearer <code className="font-mono">nsk_…</code> or OAuth token verified via SHA-256 hash & per-minute rate limiter.
              </p>
              <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                <motion.div
                  animate={{ x: ['-100%', '100%'] }}
                  transition={{ repeat: Infinity, duration: 2.2, ease: 'linear' }}
                  className="h-full w-1/3 rounded-full bg-[var(--text)]"
                />
              </div>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-[#dcd0bc] bg-[#E3CFB3]/30 p-5 space-y-2 transition"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] text-[var(--text)]">02 GATEWAY</span>
                <Cpu className="h-4 w-4 text-[var(--text)]" />
              </div>
              <h3 className="text-sm font-semibold text-[var(--text)]">Scope & Risk Router</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Routes GREEN reads, YELLOW verified writes, and RED destructive gates with idempotency replay.
              </p>
              <div className="h-1 w-full overflow-hidden rounded-full bg-[#dcd0bc]/50">
                <motion.div
                  animate={{ x: ['-100%', '100%'] }}
                  transition={{ repeat: Infinity, duration: 2.2, delay: 0.4, ease: 'linear' }}
                  className="h-full w-1/3 rounded-full bg-[var(--text)]"
                />
              </div>
            </motion.div>

            <motion.div
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-[var(--border)] bg-white p-5 space-y-2 transition"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] text-[var(--text-muted)]">03 LANES</span>
                <Layers className="h-4 w-4 text-[var(--text)]" />
              </div>
              <h3 className="text-sm font-semibold text-[var(--text)]">Sequential Verification Pipeline</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Pages & Knowledge, Tasks & Databases, and Agents & Webhooks — all re-read from DB before returning <code className="font-mono">verified: true</code>.
              </p>
              <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                <motion.div
                  animate={{ x: ['-100%', '100%'] }}
                  transition={{ repeat: Infinity, duration: 2.2, delay: 0.8, ease: 'linear' }}
                  className="h-full w-1/3 rounded-full bg-emerald-600"
                />
              </div>
            </motion.div>
          </div>
        </section>

        {/* Interactive Client Configurator */}
        <section className="rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-10 space-y-6 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-3xl font-normal text-[var(--text)]">Connect in 30 seconds</h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                Pick your AI client and optionally paste an <code className="font-mono">nsk_…</code> key to generate a ready-to-paste snippet.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[#dcd0bc] bg-[#faf9f6] px-3 py-2 md:w-72">
              <KeyRound className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Optional: paste nsk_... key"
                className="w-full bg-transparent font-mono text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CLIENT_META.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setClient(c.id)}
                style={client === c.id ? { color: '#ffffff' } : undefined}
                className={`relative rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  client === c.id
                    ? 'bg-[var(--text)] text-[var(--bg)]'
                    : 'bg-[var(--surface-1)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          <div className="relative rounded-2xl bg-[var(--text)] p-5 text-[#E3CFB3]">
            <button
              type="button"
              onClick={handleCopyConfig}
              className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
            >
              {copiedConfig ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedConfig ? 'Copied' : 'Copy'}
            </button>
            <pre className="overflow-x-auto pr-20 font-mono text-xs leading-relaxed">
              {configSnippet}
            </pre>
          </div>
        </section>

        {/* Interactive 13-Group Tool Explorer */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-3xl font-normal text-[var(--text)]">
                {TOTAL_TOOLS} tools across {TOOL_GROUPS.length} capability groups
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                Click any tool chip to copy its name, or filter across all {TOOL_GROUPS.length} groups.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-3 py-2 sm:w-64">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                value={toolFilter}
                onChange={(e) => setToolFilter(e.target.value)}
                placeholder="Search tools..."
                className="w-full bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none"
              />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="flex flex-wrap lg:flex-col gap-1.5">
              {filteredGroups.map((grp) => {
                const selected = currentGroup?.g === grp.g;
                return (
                  <button
                    key={grp.g}
                    type="button"
                    onClick={() => setActiveGroup(grp.g)}
                    style={selected ? { color: '#ffffff' } : undefined}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--text)] text-[var(--bg)]'
                        : 'bg-white border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-1)]'
                    }`}
                  >
                    <span className="capitalize">{grp.g}</span>
                    <span className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${selected ? 'bg-white/15 text-white' : 'bg-[var(--surface-1)] text-[var(--text-secondary)]'}`}>
                      {grp.tools.length}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-2 rounded-2xl border border-[var(--border)] bg-white p-6">
              {currentGroup ? (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentGroup.g}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                      <h3 className="font-serif text-xl capitalize text-[var(--text)]">{currentGroup.g} tools</h3>
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-secondary)]">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        {currentGroup.tools.length} verified
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {currentGroup.tools.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(t);
                            setCopiedTool(t);
                            setTimeout(() => setCopiedTool(null), 1400);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[#faf9f6] hover:bg-[#E3CFB3]/40 hover:border-[#dcd0bc] px-3 py-1.5 font-mono text-xs text-[var(--text)] transition cursor-pointer"
                          title="Click to copy tool name"
                        >
                          <span>{t}</span>
                          {copiedTool === t && <Check className="h-3 w-3 text-emerald-700" />}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">No tools match "{toolFilter}".</p>
              )}
            </div>
          </div>
        </section>

        {/* Safety & Confirmation Gate Demo */}
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-6 sm:p-10 grid gap-6 md:grid-cols-2 md:items-center">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 py-1 text-[11px] font-semibold text-amber-800">
              <ShieldAlert className="h-3.5 w-3.5" /> Confirmation Gate
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[var(--text)]">
              Destructive actions require human confirmation.
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              RED-tier operations like archiving pages or workspaces refuse without <code className="font-mono">confirm: true</code> — keeping autonomous agents safe by default.
            </p>
          </div>
          <div className="flex flex-col items-start md:items-end gap-3">
            <HoldToConfirm
              label={confirmedGate ? 'Confirmed ✓' : 'Hold to confirm destructive op'}
              onComplete={() => setConfirmedGate(true)}
            />
            {confirmedGate && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Zap className="h-3.5 w-3.5" /> Gate passed — write verified.
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
