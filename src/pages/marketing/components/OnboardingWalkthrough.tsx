import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronRight,
  ChevronLeft,
  Check,
  Search,
  Plus,
  FileText,
  Sparkles,
  Users,
  Upload,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { C } from '../../../onboarding/theme';

const STEPS = [
  { id: 'welcome', label: 'Welcome' },
  { id: 'username', label: 'Username' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'team', label: 'Team size' },
  { id: 'role', label: 'Your role' },
  { id: 'invite', label: 'Invite' },
  { id: 'template', label: 'Template' },
  { id: 'import', label: 'Import' },
  { id: 'done', label: 'Ready' },
];

const STEP_PILLS = ['Handle', 'Space', 'Team', 'Role', 'Crew', 'Kit', 'Import'];

const TEMPLATE_PAGES: Record<string, Array<{ title: string; icon: string }>> = {
  'Engineering Hub': [
    { title: 'Architecture Specs', icon: '📐' },
    { title: 'Sprint 14 Board', icon: '⚡' },
    { title: 'API & MCP Runbook', icon: '🔌' },
  ],
  'Product Roadmap': [
    { title: 'Q4 Launch Plan', icon: '🚀' },
    { title: 'Customer Feedback', icon: '💬' },
    { title: 'Release Notes', icon: '📝' },
  ],
  'Company Wiki': [
    { title: 'Team Handbook', icon: '📘' },
    { title: 'Onboarding Guide', icon: '✨' },
    { title: 'Meeting Notes', icon: '🗓️' },
  ],
  'Personal Notes': [
    { title: 'Daily Scratchpad', icon: '📓' },
    { title: 'Reading List', icon: '📚' },
    { title: 'Weekly Goals', icon: '🎯' },
  ],
};

export function OnboardingWalkthrough() {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [username, setUsername] = useState('alex_dev');
  const [workspaceName, setWorkspaceName] = useState('Acme Studio');
  const [teamSize, setTeamSize] = useState('2–10 people');
  const [role, setRole] = useState('Product & Engineering');
  const [inviteEmail, setInviteEmail] = useState('teammate@acme.dev');
  const [template, setTemplate] = useState<keyof typeof TEMPLATE_PAGES>('Engineering Hub');
  const [importSource, setImportSource] = useState('Notion');
  const [selectedPageIdx, setSelectedPageIdx] = useState(0);

  const go = (nextStep: number) => {
    setDirection(nextStep > step ? 1 : -1);
    setStep(Math.max(0, Math.min(STEPS.length - 1, nextStep)));
  };

  const isFirstOrLast = step === 0 || step === STEPS.length - 1;
  const progressRatio = STEPS.length > 1 ? step / (STEPS.length - 1) : 0;
  const starterPages = TEMPLATE_PAGES[template] || TEMPLATE_PAGES['Engineering Hub'];
  const activePage = starterPages[selectedPageIdx] || starterPages[0];
  const wsShort = (workspaceName.trim() || 'My Workspace').slice(0, 18);
  const handle = username.trim() ? `@${username.trim()}` : '@you';

  return (
    <section id="res-onboarding" className="mkt-container" style={{ padding: '64px 24px' }}>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 32, letterSpacing: '-0.02em', marginBottom: 8 }}>
          Experience onboarding before you sign up
        </h2>
        <p style={{ fontSize: 15.5, color: 'var(--mkt-text-secondary)' }}>
          Walk through the exact 9-step Noska setup — click any step or type inside the preview.
        </p>
      </div>

      {/* Step selector bar */}
      <div className="flex flex-wrap gap-2 mb-4">
        {STEPS.map((s, idx) => {
          const active = step === idx;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => go(idx)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors"
              style={{
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                background: active ? '#1c1b18' : 'var(--mkt-bg-primary)',
                color: active ? '#faf8f4' : 'var(--mkt-text-primary)',
                border: `1px solid ${active ? '#1c1b18' : 'var(--mkt-border-color)'}`,
              }}
            >
              {String(idx + 1).padStart(2, '0')} {s.label}
            </button>
          );
        })}
      </div>

      {/* New Onboarding Studio Shell */}
      <div
        className="rounded-2xl overflow-hidden shadow-lg flex flex-col lg:flex-row"
        style={{
          border: `1px solid ${C.border}`,
          background: C.bg,
          minHeight: 540,
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        {/* Left: Interactive Studio Step Canvas */}
        <div className="flex-1 flex flex-col justify-between relative" style={{ background: C.bg }}>
          {/* Animated 3px progress bar */}
          <motion.div
            aria-hidden="true"
            className="h-[3px] w-full origin-left shrink-0"
            style={{ background: C.accent }}
            animate={{ scaleX: progressRatio }}
            transition={{ type: 'spring', stiffness: 260, damping: 30 }}
          />

          {/* Top Header */}
          <div
            className="flex items-center justify-between px-6 py-3.5 shrink-0"
            style={{ borderBottom: `1px solid ${C.border}` }}
          >
            <div className="flex items-center gap-2">
              <img src="/logo-256.webp" alt="Noska" className="w-6 h-6 rounded-md object-contain" />
              <span className="text-sm font-bold tracking-tight" style={{ color: C.text }}>
                Noska
              </span>
            </div>

            {!isFirstOrLast && (
              <div className="hidden sm:flex items-center gap-1">
                {STEP_PILLS.map((lbl, i) => {
                  const sIdx = i + 1;
                  const active = step === sIdx;
                  const done = step > sIdx;
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => go(sIdx)}
                      className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold transition-colors border-0 cursor-pointer"
                      style={{
                        background: active ? '#181714' : done ? C.beige : 'transparent',
                        color: active ? '#FAF8F4' : C.text,
                        opacity: sIdx > step ? 0.45 : 1,
                      }}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            )}

            <span className="text-[11px] font-mono" style={{ color: C.muted }}>
              {isFirstOrLast ? 'Setup' : `${step}/${STEPS.length - 2}`}
            </span>
          </div>

          {/* Centered Elevated Step Card */}
          <div className="flex-1 flex items-center justify-center p-5 sm:p-8">
            <div
              className="w-full max-w-[440px] rounded-3xl p-6 sm:p-7"
              style={{
                background: '#FFFFFF',
                border: `1px solid ${C.border}`,
                boxShadow: '0 14px 40px rgba(24,23,20,0.06)',
              }}
            >
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={step}
                  custom={direction}
                  initial={{ opacity: 0, x: direction > 0 ? 24 : -24, scale: 0.985 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: direction < 0 ? 24 : -24, scale: 0.985 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                >
                  {step === 0 && (
                    <div className="flex flex-col items-center text-center gap-5 py-2">
                      <img
                        src="/logo-256.webp"
                        alt="Noska"
                        className="w-16 h-16 rounded-2xl object-contain"
                        style={{ boxShadow: '0 12px 30px rgba(24,23,20,0.12)' }}
                      />
                      <div>
                        <h3 className="text-[24px] font-bold tracking-[-0.5px] mb-1.5" style={{ color: C.text }}>
                          Welcome to Noska
                        </h3>
                        <p className="text-sm leading-relaxed max-w-[310px] mx-auto" style={{ color: C.muted }}>
                          The connected workspace where better, faster work happens. Let&apos;s get you set up in minutes.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => go(1)}
                        className="w-full max-w-[260px] py-2.5 px-5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 cursor-pointer border-0"
                        style={{ background: '#181714' }}
                      >
                        Get started <ChevronRight size={15} />
                      </button>
                    </div>
                  )}

                  {step === 1 && (
                    <div className="flex flex-col gap-4">
                      <div>
                        <h3 className="text-[21px] font-bold mb-1" style={{ color: C.text }}>
                          Claim your @handle
                        </h3>
                        <p className="text-xs" style={{ color: C.muted }}>
                          Your permanent identity across Noska docs, mentions, and shared spaces.
                        </p>
                      </div>
                      <div
                        className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl"
                        style={{ background: C.bg, border: `1px solid ${C.border}` }}
                      >
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
                          style={{ background: C.beige, color: C.text }}
                        >
                          @
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-mono" style={{ color: C.muted }}>
                            noska.me/
                          </p>
                          <p className="text-sm font-bold truncate" style={{ color: C.text }}>
                            {handle}
                          </p>
                        </div>
                        <span
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                          style={{ background: '#e3f5ec', color: '#168053' }}
                        >
                          Available
                        </span>
                      </div>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: '#fff', border: `1px solid ${C.border}`, color: C.text }}
                        placeholder="alex_dev"
                      />
                    </div>
                  )}

                  {step === 2 && (
                    <div className="flex flex-col gap-4">
                      <div>
                        <h3 className="text-[21px] font-bold mb-1" style={{ color: C.text }}>
                          Name your workspace
                        </h3>
                        <p className="text-xs" style={{ color: C.muted }}>
                          Watch the live workspace preview update on the right as you type.
                        </p>
                      </div>
                      <input
                        type="text"
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: '#fff', border: `1px solid ${C.border}`, color: C.text }}
                        placeholder="Acme Studio"
                      />
                    </div>
                  )}

                  {step === 3 && (
                    <div className="flex flex-col gap-4">
                      <div>
                        <h3 className="text-[21px] font-bold mb-1" style={{ color: C.text }}>
                          How big is your team?
                        </h3>
                        <p className="text-xs" style={{ color: C.muted }}>
                          Tunes collaboration defaults for solo or team use.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        {['Just me', '2–10 people', '11–50 people', '50+ people'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setTeamSize(opt)}
                            className="px-3.5 py-3 rounded-xl text-sm font-medium text-left cursor-pointer"
                            style={{
                              background: teamSize === opt ? C.purpleLight : '#fff',
                              border: `1.5px solid ${teamSize === opt ? '#181714' : C.border}`,
                              color: C.text,
                            }}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {step === 4 && (
                    <div className="flex flex-col gap-4">
                      <div>
                        <h3 className="text-[21px] font-bold mb-1" style={{ color: C.text }}>
                          What brings you to Noska?
                        </h3>
                        <p className="text-xs" style={{ color: C.muted }}>
                          Tailors starter templates and AI suggestions.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        {['Product & Engineering', 'Design & Brand', 'Founder & Ops', 'Personal Knowledge'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setRole(opt)}
                            className="px-3.5 py-3 rounded-xl text-sm font-medium text-left cursor-pointer"
                            style={{
                              background: role === opt ? C.purpleLight : '#fff',
                              border: `1.5px solid ${role === opt ? '#181714' : C.border}`,
                              color: C.text,
                            }}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {step === 5 && (
                    <div className="flex flex-col gap-4">
                      <div className="flex items-center gap-2">
                        <Users size={18} style={{ color: C.accent }} />
                        <h3 className="text-[21px] font-bold" style={{ color: C.text }}>
                          Invite your crew
                        </h3>
                      </div>
                      <p className="text-xs" style={{ color: C.muted }}>
                        Send workspace invites right away or skip for later.
                      </p>
                      <input
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: '#fff', border: `1px solid ${C.border}`, color: C.text }}
                        placeholder="teammate@acme.dev"
                      />
                    </div>
                  )}

                  {step === 6 && (
                    <div className="flex flex-col gap-4">
                      <div>
                        <h3 className="text-[21px] font-bold mb-1" style={{ color: C.text }}>
                          Pick a starter kit
                        </h3>
                        <p className="text-xs" style={{ color: C.muted }}>
                          Creates real starter pages inside the live preview.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(Object.keys(TEMPLATE_PAGES) as Array<keyof typeof TEMPLATE_PAGES>).map((tpl) => (
                          <button
                            key={tpl}
                            type="button"
                            onClick={() => {
                              setTemplate(tpl);
                              setSelectedPageIdx(0);
                            }}
                            className="px-3.5 py-3 rounded-xl text-sm font-medium text-left cursor-pointer"
                            style={{
                              background: template === tpl ? C.purpleLight : '#fff',
                              border: `1.5px solid ${template === tpl ? '#181714' : C.border}`,
                              color: C.text,
                            }}
                          >
                            {tpl}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {step === 7 && (
                    <div className="flex flex-col gap-4">
                      <div className="flex items-center gap-2">
                        <Upload size={18} style={{ color: C.accent }} />
                        <h3 className="text-[21px] font-bold" style={{ color: C.text }}>
                          Import existing notes
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        {['Notion', 'Markdown (.md)', 'Plain Text', 'Start fresh'].map((src) => (
                          <button
                            key={src}
                            type="button"
                            onClick={() => setImportSource(src)}
                            className="px-3.5 py-3 rounded-xl text-sm font-medium text-left cursor-pointer"
                            style={{
                              background: importSource === src ? C.purpleLight : '#fff',
                              border: `1.5px solid ${importSource === src ? '#181714' : C.border}`,
                              color: C.text,
                            }}
                          >
                            {src}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {step === 8 && (
                    <div className="flex flex-col items-center text-center gap-4 py-2">
                      <div
                        className="w-14 h-14 rounded-2xl flex items-center justify-center"
                        style={{ background: C.purpleLight, color: C.accent }}
                      >
                        <Sparkles size={26} />
                      </div>
                      <div>
                        <h3 className="text-[22px] font-bold mb-1.5" style={{ color: C.text }}>
                          {wsShort} is ready!
                        </h3>
                        <p className="text-xs max-w-[320px] leading-relaxed" style={{ color: C.muted }}>
                          Signed in as <strong>{handle}</strong> with <strong>{template}</strong> starter pages and{' '}
                          <strong>{importSource}</strong> ready.
                        </p>
                      </div>
                      <Link
                        to="/login"
                        className="py-2.5 px-6 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2"
                        style={{ background: '#181714' }}
                      >
                        Start Real Onboarding <ArrowRight size={15} />
                      </Link>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              {!isFirstOrLast && (
                <div className="mt-6 pt-4 flex items-center justify-between" style={{ borderTop: `1px solid ${C.border}` }}>
                  <button
                    type="button"
                    onClick={() => go(step - 1)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ background: '#fff', color: C.text, border: `1px solid ${C.border}` }}
                  >
                    <ChevronLeft size={13} /> Back
                  </button>
                  <button
                    type="button"
                    onClick={() => go(step + 1)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border-0 text-white"
                    style={{ background: '#181714' }}
                  >
                    Continue <ChevronRight size={13} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div
            className="px-6 py-3.5 flex items-center justify-between shrink-0"
            style={{ borderTop: `1px solid ${C.border}` }}
          >
            <p className="text-[11px]" style={{ color: C.muted }}>
              © 2026 Noska Labs, Inc.
            </p>
            <div className="flex items-center gap-4">
              {['Privacy', 'Terms'].map((t) => (
                <span key={t} className="text-[11px]" style={{ color: C.muted }}>
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Dark Espresso Live Workspace Preview */}
        <aside
          className="hidden lg:flex flex-col justify-between w-[46%] max-w-[540px] shrink-0 p-7 overflow-hidden relative"
          style={{
            background: 'radial-gradient(circle at 25% 20%, #26241f 0%, #161512 100%)',
            color: '#FAF8F4',
          }}
        >
          {/* Subtle dot grid */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-25"
            style={{
              backgroundImage: 'radial-gradient(rgba(227,207,179,0.28) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          />

          {/* Top label */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full" style={{ background: C.accent }} />
              <span className="text-[11px] font-mono uppercase tracking-widest" style={{ color: C.beige }}>
                Live Workspace Preview
              </span>
            </div>
            <span
              className="text-[11px] font-mono px-2.5 py-1 rounded-full"
              style={{ background: 'rgba(255,255,255,0.08)', color: '#e5dfd4' }}
            >
              {handle}
            </span>
          </div>

          {/* Floating App Window */}
          <div
            className="relative z-10 my-5 rounded-2xl overflow-hidden flex flex-col"
            style={{
              background: '#FAF8F4',
              color: C.text,
              border: '1px solid rgba(255,255,255,0.14)',
              boxShadow: '0 28px 70px rgba(0,0,0,0.45)',
              height: 390,
            }}
          >
            {/* Window Chrome */}
            <div
              className="flex items-center justify-between px-4 py-2.5 shrink-0"
              style={{ background: '#F2EFE8', borderBottom: `1px solid ${C.border}` }}
            >
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#e07a4b]/70" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#d4b483]/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#6ba386]/70" />
              </div>
              <span className="text-[11px] font-mono truncate max-w-[200px]" style={{ color: C.muted }}>
                noska.me/{username.trim() || 'workspace'}
              </span>
              <Lock size={11} style={{ color: C.muted }} />
            </div>

            {/* Window Split Body */}
            <div className="flex-1 flex min-h-0">
              {/* Mini App Sidebar */}
              <div
                className="w-[180px] shrink-0 p-3 flex flex-col gap-3"
                style={{ background: '#FFFFFF', borderRight: `1px solid ${C.border}` }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 overflow-hidden"
                    style={{ background: C.beige, border: `1px solid ${C.beigeDark}` }}
                  >
                    <img src="/logo-256.webp" alt="Noska" className="w-4 h-4 object-contain" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate" style={{ color: C.text }}>
                      {wsShort}
                    </p>
                    <p className="text-[10px] truncate" style={{ color: C.muted }}>
                      {teamSize}
                    </p>
                  </div>
                </div>

                <div
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px]"
                  style={{ background: C.gray, color: C.muted }}
                >
                  <Search size={11} />
                  <span>Quick jump</span>
                  <span className="ml-auto text-[9px] font-mono">⌘K</span>
                </div>

                <div className="flex-1 overflow-y-auto flex flex-col gap-1">
                  <span
                    className="text-[9.5px] font-mono uppercase tracking-wider px-1 mb-0.5"
                    style={{ color: C.muted }}
                  >
                    Pages ({starterPages.length})
                  </span>
                  {starterPages.map((p, i) => {
                    const active = i === selectedPageIdx;
                    return (
                      <button
                        key={p.title}
                        type="button"
                        onClick={() => setSelectedPageIdx(i)}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[11.5px] font-medium cursor-pointer transition-colors border-0"
                        style={{
                          background: active ? C.sidebarActive : 'transparent',
                          color: C.text,
                        }}
                      >
                        <span className="text-xs leading-none">{p.icon || <FileText size={11} />}</span>
                        <span className="truncate">{p.title}</span>
                      </button>
                    );
                  })}
                  <div className="flex items-center gap-1.5 px-2 py-1 text-[11px]" style={{ color: C.muted }}>
                    <Plus size={11} /> New page
                  </div>
                </div>
              </div>

              {/* Mini Live Page Canvas */}
              <div className="flex-1 p-5 flex flex-col gap-4 overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider" style={{ color: C.accent }}>
                    {template} kit
                  </span>
                  <span
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full truncate"
                    style={{ background: C.beige, color: C.text }}
                  >
                    {role}
                  </span>
                </div>

                <div>
                  <div className="text-2xl mb-1">{activePage?.icon || '📄'}</div>
                  <h4 className="text-lg font-bold tracking-tight" style={{ color: C.text }}>
                    {activePage?.title || 'Getting Started'}
                  </h4>
                </div>

                <div className="flex flex-col gap-2">
                  <div
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
                    style={{ background: '#FFFFFF', border: `1px solid ${C.border}` }}
                  >
                    <span
                      className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                      style={{ background: step >= 2 ? '#168053' : C.gray, color: '#fff' }}
                    >
                      {step >= 2 && <Check size={10} strokeWidth={3} />}
                    </span>
                    <span>
                      Owner: <strong>{handle}</strong>
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
                    style={{ background: '#FFFFFF', border: `1px solid ${C.border}` }}
                  >
                    <Sparkles size={12} style={{ color: C.accent }} />
                    <span className="truncate">Focus: {role}</span>
                  </div>

                  {inviteEmail.trim() && (
                    <div
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
                      style={{ background: '#FFFFFF', border: `1px solid ${C.border}` }}
                    >
                      <Users size={12} style={{ color: C.text }} />
                      <span className="truncate">Invite ready: {inviteEmail.trim()}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom studio caption */}
          <div className="relative z-10 flex items-center justify-between text-xs" style={{ color: '#9e978b' }}>
            <span>Click any page inside the preview</span>
            <span className="font-mono">Step {step + 1} / 9</span>
          </div>
        </aside>
      </div>
    </section>
  );
}
