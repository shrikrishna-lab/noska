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
  Info,
} from 'lucide-react';
import { C } from '../../../onboarding/theme';

const STEPS = [
  { id: 'welcome', label: 'Welcome', tip: 'Every new account starts here. Takes under 90 seconds.' },
  { id: 'username', label: 'Username', tip: 'Sets your permanent @handle across comments, edits, and shares.' },
  { id: 'workspace', label: 'Workspace', tip: 'Names your shared space and updates the sidebar live.' },
  { id: 'team', label: 'Team size', tip: 'Tunes collaboration defaults for solo or team use.' },
  { id: 'role', label: 'Your role', tip: 'Tailors starter templates and AI suggestions.' },
  { id: 'invite', label: 'Invite', tip: 'Optional — send invites now or later in Settings.' },
  { id: 'template', label: 'Template', tip: 'Creates real starter pages inside Private Documents.' },
  { id: 'import', label: 'Import', tip: 'Bring existing Notion, Markdown, or plain-text notes.' },
  { id: 'done', label: 'Ready', tip: 'Saves your workspace and drops you straight into the editor.' },
];

const TEMPLATE_PAGES: Record<string, string[]> = {
  'Engineering Hub': ['Architecture Specs', 'Sprint 14 Board', 'API & MCP Runbook'],
  'Product Roadmap': ['Q4 Launch Plan', 'Customer Feedback', 'Release Notes'],
  'Company Wiki': ['Team Handbook', 'Onboarding Guide', 'Meeting Notes'],
  'Personal Notes': ['Daily Scratchpad', 'Reading List', 'Weekly Goals'],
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

  const go = (nextStep: number) => {
    setDirection(nextStep > step ? 1 : -1);
    setStep(Math.max(0, Math.min(STEPS.length - 1, nextStep)));
  };

  const isFirstOrLast = step === 0 || step === STEPS.length - 1;
  const starterPages = TEMPLATE_PAGES[template] || TEMPLATE_PAGES['Engineering Hub'];
  const wsShort = (workspaceName.trim() || 'My Workspace').slice(0, 16);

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

      {/* Exact 1:1 Onboarding Shell */}
      <div
        className="rounded-2xl overflow-hidden shadow-lg flex flex-col lg:flex-row"
        style={{
          border: `1px solid ${C.border}`,
          background: C.bg,
          minHeight: 490,
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        {/* Left LivePreviewSidebar replica */}
        <aside
          className="hidden lg:flex flex-col w-[264px] shrink-0 p-4"
          style={{ background: C.sidebarBg, borderRight: `1px solid ${C.border}` }}
        >
          <div className="flex items-center gap-2.5 pb-3">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden shrink-0"
              style={{ background: '#181714', border: `1px solid ${C.border}` }}
            >
              <img src="/logo-256.webp" alt="Noska" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold truncate leading-tight" style={{ color: C.text }}>
                {wsShort}
              </p>
              <p className="text-[10px] leading-tight" style={{ color: C.muted }}>
                @{username || 'username'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-lg mb-4" style={{ background: C.gray }}>
            <Search size={13} style={{ color: C.muted }} />
            <span className="text-[12px] flex-1" style={{ color: C.muted }}>Search workspace...</span>
            <span
              className="text-[9px] font-medium px-1.5 py-0.5 rounded"
              style={{ background: '#fff', color: C.muted, border: `1px solid ${C.border}` }}
            >
              CTRL+K
            </span>
          </div>

          <p className="text-[10px] font-semibold uppercase tracking-wider px-2 mb-1.5" style={{ color: C.muted }}>
            Private Documents
          </p>
          <div className="flex flex-col gap-1 mb-4">
            {starterPages.map((title) => (
              <div
                key={title}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium"
                style={{ color: C.text, background: C.sidebarActive }}
              >
                <FileText size={12} style={{ color: C.purple }} />
                <span className="truncate">{title}</span>
              </div>
            ))}
            <div className="flex items-center gap-2 px-2.5 py-1.5 text-[12px]" style={{ color: C.muted }}>
              <Plus size={12} />
              <span>Add new document</span>
            </div>
          </div>

          <div className="mt-auto pt-3" style={{ borderTop: `1px solid ${C.border}` }}>
            <p className="text-[10px] font-semibold uppercase tracking-wider px-2 mb-2" style={{ color: C.muted }}>
              Setup progress
            </p>
            <div className="flex flex-col gap-1.5 px-2">
              {['Username', 'Workspace', 'Role', 'Template'].map((lbl, i) => {
                const done = step > i + 1;
                return (
                  <div key={lbl} className="flex items-center gap-2 text-[11.5px]" style={{ color: done ? C.text : C.muted }}>
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center"
                      style={{
                        background: done ? C.purple : C.gray,
                        color: done ? '#fff' : C.muted,
                      }}
                    >
                      {done && <Check size={10} />}
                    </span>
                    <span>{lbl}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Main Step Canvas */}
        <div className="flex-1 flex flex-col justify-between" style={{ background: C.bg }}>
          {/* Top Bar */}
          <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: `1px solid ${C.border}` }}>
            <div className="flex items-center gap-2 text-xs" style={{ color: C.text }}>
              <Info size={13} style={{ color: C.purple }} />
              <span>{STEPS[step].tip}</span>
            </div>
            {!isFirstOrLast && (
              <span className="text-xs font-medium shrink-0 ml-3" style={{ color: C.muted }}>
                Step {step} of {STEPS.length - 2}
              </span>
            )}
          </div>

          {/* Step Body */}
          <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
            <div className="w-full max-w-[440px]">
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={step}
                  custom={direction}
                  initial={{ opacity: 0, x: direction > 0 ? 22 : -22 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction < 0 ? 22 : -22 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                >
                  {step === 0 && (
                    <div className="flex flex-col items-center text-center gap-6">
                      <img
                        src="/logo-256.webp"
                        alt="Noska"
                        className="w-[72px] h-[72px] rounded-2xl object-contain"
                        style={{ boxShadow: '0 12px 30px rgba(24,23,20,0.12)' }}
                      />
                      <div>
                        <h3 className="text-[26px] font-bold tracking-[-0.5px] mb-2" style={{ color: C.text }}>
                          Welcome to Noska
                        </h3>
                        <p className="text-sm leading-relaxed max-w-[320px] mx-auto" style={{ color: C.muted }}>
                          The connected workspace where better, faster work happens. Let&apos;s get you set up in minutes.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => go(1)}
                        className="w-full max-w-[300px] py-2.5 px-5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 cursor-pointer border-0"
                        style={{ background: C.purple }}
                      >
                        Get started <ChevronRight size={15} />
                      </button>
                    </div>
                  )}

                  {step === 1 && (
                    <div className="flex flex-col gap-5">
                      <div>
                        <h3 className="text-[22px] font-bold mb-1" style={{ color: C.text }}>Pick your @username</h3>
                        <p className="text-sm" style={{ color: C.muted }}>Your unique identity across comments, mentions, and shared docs.</p>
                      </div>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: '#fff', border: `1px solid ${C.border}`, color: C.text }}
                      />
                    </div>
                  )}

                  {step === 2 && (
                    <div className="flex flex-col gap-5">
                      <div>
                        <h3 className="text-[22px] font-bold mb-1" style={{ color: C.text }}>Name your workspace</h3>
                        <p className="text-sm" style={{ color: C.muted }}>Watch the left sidebar preview update as you type.</p>
                      </div>
                      <input
                        type="text"
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: '#fff', border: `1px solid ${C.border}`, color: C.text }}
                      />
                    </div>
                  )}

                  {step === 3 && (
                    <div className="flex flex-col gap-4">
                      <h3 className="text-[22px] font-bold" style={{ color: C.text }}>How big is your team?</h3>
                      <div className="grid grid-cols-2 gap-2.5">
                        {['Just me', '2–10 people', '11–50 people', '50+ people'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setTeamSize(opt)}
                            className="px-3.5 py-3 rounded-xl text-sm font-medium text-left cursor-pointer"
                            style={{
                              background: teamSize === opt ? C.purpleLight : '#fff',
                              border: `1.5px solid ${teamSize === opt ? C.purple : C.border}`,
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
                      <h3 className="text-[22px] font-bold" style={{ color: C.text }}>What brings you to Noska?</h3>
                      <div className="grid grid-cols-2 gap-2.5">
                        {['Product & Engineering', 'Design & Brand', 'Founder & Ops', 'Personal Knowledge'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setRole(opt)}
                            className="px-3.5 py-3 rounded-xl text-sm font-medium text-left cursor-pointer"
                            style={{
                              background: role === opt ? C.purpleLight : '#fff',
                              border: `1.5px solid ${role === opt ? C.purple : C.border}`,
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
                        <Users size={18} style={{ color: C.purple }} />
                        <h3 className="text-[22px] font-bold" style={{ color: C.text }}>Invite teammates</h3>
                      </div>
                      <p className="text-sm" style={{ color: C.muted }}>Send workspace invites right away or skip for later.</p>
                      <input
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
                        style={{ background: '#fff', border: `1px solid ${C.border}`, color: C.text }}
                      />
                    </div>
                  )}

                  {step === 6 && (
                    <div className="flex flex-col gap-4">
                      <h3 className="text-[22px] font-bold" style={{ color: C.text }}>Pick your starter template</h3>
                      <p className="text-sm" style={{ color: C.muted }}>Updates your Private Documents list in the sidebar preview.</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(Object.keys(TEMPLATE_PAGES) as Array<keyof typeof TEMPLATE_PAGES>).map((tpl) => (
                          <button
                            key={tpl}
                            type="button"
                            onClick={() => setTemplate(tpl)}
                            className="px-3.5 py-3 rounded-xl text-sm font-medium text-left cursor-pointer"
                            style={{
                              background: template === tpl ? C.purpleLight : '#fff',
                              border: `1.5px solid ${template === tpl ? C.purple : C.border}`,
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
                        <Upload size={18} style={{ color: C.purple }} />
                        <h3 className="text-[22px] font-bold" style={{ color: C.text }}>Import existing notes</h3>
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
                              border: `1.5px solid ${importSource === src ? C.purple : C.border}`,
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
                    <div className="flex flex-col items-center text-center gap-5">
                      <div
                        className="w-14 h-14 rounded-2xl flex items-center justify-center"
                        style={{ background: C.purpleLight, color: C.purple }}
                      >
                        <Sparkles size={26} />
                      </div>
                      <div>
                        <h3 className="text-[24px] font-bold mb-1.5" style={{ color: C.text }}>
                          {wsShort} is ready!
                        </h3>
                        <p className="text-sm max-w-[340px]" style={{ color: C.muted }}>
                          Signed in as <strong>@{username || 'alex_dev'}</strong> with <strong>{template}</strong> starter pages and <strong>{importSource}</strong> ready.
                        </p>
                      </div>
                      <Link
                        to="/login"
                        className="py-2.5 px-6 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2"
                        style={{ background: C.purple }}
                      >
                        Start Real Onboarding <ArrowRight size={15} />
                      </Link>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Bottom Nav */}
          <div className="px-6 py-4 flex items-center justify-between" style={{ borderTop: `1px solid ${C.border}` }}>
            <button
              type="button"
              onClick={() => go(step - 1)}
              disabled={step === 0}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer border-0 disabled:opacity-40"
              style={{ background: '#fff', color: C.text, border: `1px solid ${C.border}` }}
            >
              <ChevronLeft size={14} /> Back
            </button>
            <div className="flex items-center gap-1.5">
              {STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to ${s.label}`}
                  onClick={() => go(idx)}
                  className="h-2 rounded-full border-0 cursor-pointer transition-all"
                  style={{
                    width: step === idx ? 18 : 7,
                    background: step === idx ? C.purple : C.border,
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => go(step + 1)}
              disabled={step === STEPS.length - 1}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer border-0 text-white disabled:opacity-40"
              style={{ background: C.purple }}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
