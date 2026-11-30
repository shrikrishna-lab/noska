import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronRight,
  FileText,
  Clock,
  Brain,
  BarChart3,
  Layers,
  RotateCcw,
  Plus,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { aiManager } from "../../ai/AIManager";
import { getCachedSessionRoute, resetCachedSessionRoute } from "../../lib/noskaStudio";
import {
  loadOrchestratorSettings,
  loadProjectMemory,
  loadUserStyleProfile,
  saveUserStyleProfile,
} from "../../lib/noskaOrchestrator";

interface CollapsibleSectionProps {
  icon: LucideIcon;
  label: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  badge?: string | number;
}

function CollapsibleSection({
  icon: Icon,
  label,
  defaultOpen = true,
  children,
  badge,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[#e8e4db] dark:border-white/[0.08] last:border-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2 px-3.5 py-2.5 text-[11px] font-semibold text-[#1c1b18] dark:text-white/90 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
      >
        <ChevronRight
          size={11}
          className={`text-muted-foreground transition-transform duration-150 ${open ? "rotate-90" : ""}`}
        />
        <Icon size={12} className="text-muted-foreground shrink-0" />
        <span className="flex-1 text-left tracking-tight">{label}</span>
        {badge !== undefined && (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-muted-foreground">
            {badge}
          </span>
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3.5 pb-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export interface ContextPanelProps {
  page?: any;
  auditEvents?: any[];
  messages?: Array<{ role: string; text?: string }>;
  attachmentsCount?: number;
  open: boolean;
  onToggle: () => void;
  onQuickPrompt?: (prompt: string) => void;
  onToast?: (msg: string) => void;
}

export default function ContextPanel({
  page,
  auditEvents = [],
  messages = [],
  attachmentsCount = 0,
  open,
  onToggle,
  onQuickPrompt,
  onToast,
}: ContextPanelProps) {
  const [tick, setTick] = useState(0);
  const [newRule, setNewRule] = useState("");

  const recentEvents = auditEvents?.slice(0, 6) || [];
  const cachedRoute = useMemo(() => getCachedSessionRoute(), [tick, messages.length]);
  const orchSettings = useMemo(() => loadOrchestratorSettings(), [tick, messages.length]);
  const projectMem = useMemo(() => loadProjectMemory(), [tick, messages.length]);
  const styleProfile = useMemo(() => loadUserStyleProfile(), [tick, messages.length]);
  const aiCfg = aiManager.getConfig();

  const pageStats = useMemo(() => {
    const blocks = Array.isArray(page?.blocks) ? page.blocks : [];
    const snippets: string[] = [];
    let words = 0;
    for (const b of blocks) {
      const txt = String(b?.content || b?.text || "").replace(/<[^>]+>/g, "").trim();
      if (txt) {
        words += txt.split(/\s+/).length;
        if (snippets.length < 3) snippets.push(txt.slice(0, 90));
      }
    }
    return { blockCount: blocks.length, words, snippets };
  }, [page]);

  const sessionStats = useMemo(() => {
    let chars = 0;
    let userMsgs = 0;
    let aiMsgs = 0;
    for (const m of messages) {
      chars += (m.text || "").length;
      if (m.role === "user") userMsgs += 1;
      else aiMsgs += 1;
    }
    return {
      totalMsgs: messages.length,
      userMsgs,
      aiMsgs,
      estTokens: Math.max(0, Math.round(chars / 4)),
    };
  }, [messages]);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 296, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="border-l border-[#e8e4db] dark:border-white/[0.08] bg-[#faf8f4]/95 dark:bg-[#141416]/95 backdrop-blur-xl overflow-hidden flex flex-col shrink-0"
          aria-label="Workspace Context Panel"
        >
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#e8e4db] dark:border-white/[0.08]">
            <span className="text-xs font-semibold tracking-tight text-[#1c1b18] dark:text-white">
              Workspace Context
            </span>
            <button
              type="button"
              onClick={onToggle}
              aria-label="Close context panel"
              className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <ChevronRight size={13} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-thin">
            {/* 1. Current Page */}
            <CollapsibleSection icon={FileText} label="Current page" badge={pageStats.blockCount}>
              {page ? (
                <div className="space-y-2.5">
                  <div className="rounded-xl p-2.5 border border-[#e5e1d8] dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.03] space-y-1.5">
                    <div className="text-xs font-semibold text-[#1c1b18] dark:text-white truncate">
                      {page.title || "Untitled"}
                    </div>
                    <div className="text-[10.5px] font-mono text-muted-foreground">
                      {pageStats.blockCount} blocks · {pageStats.words} words
                    </div>
                    {pageStats.snippets.length > 0 && (
                      <div className="pt-1 space-y-1 border-t border-black/[0.05] dark:border-white/[0.06]">
                        {pageStats.snippets.map((snip, idx) => (
                          <p key={idx} className="text-[10.5px] text-muted-foreground line-clamp-2 leading-snug">
                            {snip}
                          </p>
                        ))}
                      </div>
                    )}
                    {Array.isArray(page.tags) && page.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {page.tags.map((t: string) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-[10px] font-medium"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {onQuickPrompt && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onQuickPrompt(`Summarize "${page.title || "Untitled"}" with key takeaways and next steps.`)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-medium border border-[#e3dfd5] dark:border-white/10 bg-white/80 dark:bg-white/[0.04] hover:bg-[#ecfccb]/60 dark:hover:bg-[#a3e635]/15 transition-colors cursor-pointer"
                      >
                        <Sparkles size={11} />
                        <span>Summarize page</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-[11px] text-muted-foreground">No active page selected.</div>
              )}
            </CollapsibleSection>

            {/* 2. Studio Route & Mode */}
            <CollapsibleSection icon={Layers} label="Studio & route" badge={orchSettings.mode}>
              <div className="space-y-2 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Active route</span>
                  <span className="font-mono font-medium">
                    {cachedRoute && !cachedRoute.skip ? cachedRoute.routing.primary : "auto"}
                  </span>
                </div>
                {cachedRoute && !cachedRoute.skip && cachedRoute.routing.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {cachedRoute.routing.skills.map((s) => (
                      <span
                        key={s.skill}
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono border border-[#e3dfd5] dark:border-white/10 bg-white/80 dark:bg-white/[0.04]"
                      >
                        {s.skill}
                      </span>
                    ))}
                  </div>
                )}
                {cachedRoute && !cachedRoute.skip && (
                  <button
                    type="button"
                    onClick={() => {
                      resetCachedSessionRoute();
                      setTick((v) => v + 1);
                      onToast?.("Reset cached studio route");
                    }}
                    className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <RotateCcw size={10} />
                    <span>Reset session route</span>
                  </button>
                )}
              </div>
            </CollapsibleSection>

            {/* 3. Live AI Memory & Style */}
            <CollapsibleSection
              icon={Brain}
              label="Memory & style"
              badge={projectMem.decisions.length + styleProfile.corrections.length}
            >
              <div className="space-y-2 text-[11px]">
                {projectMem.stack && (
                  <div>
                    <span className="text-muted-foreground">Stack: </span>
                    <span className="font-medium">{projectMem.stack}</span>
                  </div>
                )}
                {styleProfile.corrections.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {styleProfile.corrections.slice(0, 6).map((c, i) => (
                      <span
                        key={`${c}-${i}`}
                        className="px-2 py-0.5 rounded-full text-[10px] border border-[#e3dfd5] dark:border-white/10 bg-white/80 dark:bg-white/[0.04]"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="text-muted-foreground">No style rules saved yet.</div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newRule.trim()) return;
                    const next = { corrections: [...styleProfile.corrections, newRule.trim()] };
                    saveUserStyleProfile(next);
                    setNewRule("");
                    setTick((v) => v + 1);
                    onToast?.("Saved style rule");
                  }}
                  className="flex gap-1 pt-0.5"
                >
                  <input
                    type="text"
                    value={newRule}
                    onChange={(e) => setNewRule(e.target.value)}
                    placeholder="Add style rule..."
                    className="flex-1 min-w-0 px-2.5 py-1 rounded-lg text-[11px] border border-[#e3dfd5] dark:border-white/10 bg-white/80 dark:bg-white/[0.04] outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Add style rule"
                    className="px-2 py-1 rounded-lg bg-[#1c1b18] text-[#faf8f4] dark:bg-white dark:text-[#141414] cursor-pointer"
                  >
                    <Plus size={11} />
                  </button>
                </form>
              </div>
            </CollapsibleSection>

            {/* 4. Session & Token Estimate */}
            <CollapsibleSection icon={BarChart3} label="Session usage" badge={sessionStats.totalMsgs}>
              <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                <div className="p-2 rounded-xl border border-[#e5e1d8] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.03]">
                  <div className="text-muted-foreground">Est. tokens</div>
                  <div className="font-mono font-semibold text-xs mt-0.5">{sessionStats.estTokens.toLocaleString()}</div>
                </div>
                <div className="p-2 rounded-xl border border-[#e5e1d8] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.03]">
                  <div className="text-muted-foreground">Attachments</div>
                  <div className="font-mono font-semibold text-xs mt-0.5">{attachmentsCount}</div>
                </div>
                <div className="col-span-2 p-2 rounded-xl border border-[#e5e1d8] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.03] flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Model</span>
                  <span className="font-mono truncate max-w-[155px]">{aiCfg.activeModel || aiCfg.activeProvider}</span>
                </div>
              </div>
            </CollapsibleSection>

            {/* 5. Recent Activity */}
            <CollapsibleSection icon={Clock} label="Recent activity" badge={recentEvents.length} defaultOpen={recentEvents.length > 0}>
              {recentEvents.length > 0 ? (
                <div className="space-y-1.5">
                  {recentEvents.map((e, i) => (
                    <div
                      key={e.id || i}
                      className="px-2.5 py-1.5 rounded-xl border border-[#e5e1d8] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.03]"
                    >
                      <div className="text-[10.5px] font-medium text-foreground truncate">
                        {e.user_name ? `${e.user_name} — ` : ""}
                        {e.action?.replace(/_/g, " ")}
                      </div>
                      {e.detail && (
                        <div className="text-[10px] text-muted-foreground truncate">{e.detail}</div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-muted-foreground">No recent workspace activity.</div>
              )}
            </CollapsibleSection>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
