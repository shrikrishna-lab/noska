import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FileText, Search, Plus, Check, Users, Sparkles, Lock } from "lucide-react";
import { C } from "../theme";
import { useOnboarding } from "../hooks/useOnboarding";
import { previewPagesFor } from "../services/onboardingService";
import { OnboardingIcon } from "./OnboardingIcon";

const NoskaLogo = "/logo-256.webp";

export default function LivePreviewSidebar({ step }: { step: number }) {
  const { form } = useOnboarding();
  const pages = previewPagesFor(form);
  const [selectedIdx, setSelectedIdx] = useState(0);

  const wsName = form.workspaceName?.trim() || "My Workspace";
  const handle = form.username?.trim() ? `@${form.username.trim()}` : "@you";
  const activePage = pages[selectedIdx] || pages[0];

  return (
    <aside
      className="hidden lg:flex flex-col justify-between w-[46%] max-w-[560px] shrink-0 h-full p-8 overflow-hidden relative"
      style={{
        background: "radial-gradient(circle at 25% 20%, #26241f 0%, #161512 100%)",
        color: "#FAF8F4",
      }}
    >
      {/* Subtle dot grid */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-25"
        style={{
          backgroundImage: "radial-gradient(rgba(227,207,179,0.28) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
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
          style={{ background: "rgba(255,255,255,0.08)", color: "#e5dfd4" }}
        >
          {handle}
        </span>
      </div>

      {/* Floating App Window */}
      <motion.div
        layout
        className="relative z-10 my-auto rounded-2xl overflow-hidden flex flex-col"
        style={{
          background: "#FAF8F4",
          color: C.text,
          border: "1px solid rgba(255,255,255,0.14)",
          boxShadow: "0 28px 70px rgba(0,0,0,0.45)",
          height: 410,
        }}
      >
        {/* Window Chrome */}
        <div
          className="flex items-center justify-between px-4 py-2.5 shrink-0"
          style={{ background: "#F2EFE8", borderBottom: `1px solid ${C.border}` }}
        >
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#e07a4b]/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#d4b483]/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#6ba386]/70" />
          </div>
          <span className="text-[11px] font-mono truncate max-w-[200px]" style={{ color: C.muted }}>
            noska.me/{form.username || "workspace"}
          </span>
          <Lock size={11} style={{ color: C.muted }} />
        </div>

        {/* Window Split Body */}
        <div className="flex-1 flex min-h-0">
          {/* Mini App Sidebar */}
          <div
            className="w-[185px] shrink-0 p-3 flex flex-col gap-3"
            style={{ background: "#FFFFFF", borderRight: `1px solid ${C.border}` }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center text-sm shrink-0 text-[#181714]"
                style={{ background: C.beige, border: `1px solid ${C.beigeDark}` }}
              >
                <OnboardingIcon name={form.workspaceIcon} size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold truncate" style={{ color: C.text }}>{wsName}</p>
                <p className="text-[10px] truncate" style={{ color: C.muted }}>{form.teamSize || "Personal"}</p>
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
              <span className="text-[9.5px] font-mono uppercase tracking-wider px-1 mb-0.5" style={{ color: C.muted }}>
                Pages ({pages.length})
              </span>
              <AnimatePresence initial={false}>
                {pages.map((p, i) => {
                  const active = i === selectedIdx;
                  return (
                    <motion.button
                      key={`${p.title}-${i}`}
                      type="button"
                      layout
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      onClick={() => setSelectedIdx(i)}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[11.5px] font-medium cursor-pointer transition-colors"
                      style={{
                        background: active ? C.sidebarActive : "transparent",
                        color: C.text,
                      }}
                    >
                      <span className="text-xs leading-none">{p.icon || <FileText size={11} />}</span>
                      <span className="truncate">{p.title}</span>
                    </motion.button>
                  );
                })}
              </AnimatePresence>
              <div className="flex items-center gap-1.5 px-2 py-1 text-[11px]" style={{ color: C.muted }}>
                <Plus size={11} /> New page
              </div>
            </div>
          </div>

          {/* Mini Live Page Canvas */}
          <div className="flex-1 p-5 flex flex-col gap-4 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider" style={{ color: C.accent }}>
                {form.template ? `${form.template} kit` : "Starter page"}
              </span>
              {form.role && (
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: C.beige, color: C.text }}
                >
                  {form.role}
                </span>
              )}
            </div>

            <div>
              <div className="text-2xl mb-1">{activePage?.icon || "📄"}</div>
              <h4 className="text-lg font-bold tracking-tight" style={{ color: C.text }}>
                {activePage?.title || "Getting Started"}
              </h4>
            </div>

            <div className="flex flex-col gap-2">
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
                style={{ background: "#FFFFFF", border: `1px solid ${C.border}` }}
              >
                <span
                  className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                  style={{ background: step >= 2 ? "#168053" : C.gray, color: "#fff" }}
                >
                  {step >= 2 && <Check size={10} strokeWidth={3} />}
                </span>
                <span>Owner: <strong>{handle}</strong></span>
              </div>

              {(form.goals || []).length > 0 && (
                <div
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
                  style={{ background: "#FFFFFF", border: `1px solid ${C.border}` }}
                >
                  <Sparkles size={12} style={{ color: C.accent }} />
                  <span className="truncate">Focus: {form.goals.slice(0, 2).join(", ")}</span>
                </div>
              )}

              {(form.teammates || []).length > 0 && (
                <div
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
                  style={{ background: "#FFFFFF", border: `1px solid ${C.border}` }}
                >
                  <Users size={12} style={{ color: C.text }} />
                  <span>{form.teammates.length} teammate{form.teammates.length === 1 ? "" : "s"} invited</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Bottom studio caption */}
      <div className="relative z-10 flex items-center justify-between text-xs" style={{ color: "#9e978b" }}>
        <span>Click any page inside the preview</span>
        <span className="font-mono">Step {step + 1} / 9</span>
      </div>
    </aside>
  );
}
