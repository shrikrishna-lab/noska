import React, { useState } from "react";
import { ChevronDown, ChevronRight, ShieldCheck } from "lucide-react";
import type { FlowTrace } from "../../lib/noskaOrchestrator";

function formatTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export default function FlowTracePanel({ trace }: { trace?: FlowTrace }) {
  const [open, setOpen] = useState(false);
  if (!trace) return null;

  const rows: Array<{ step: string; detail: string }> = [
    {
      step: "1 Guard",
      detail: `${trace.guard.status}${trace.guard.secretsMasked > 0 ? ` · Masked ${trace.guard.secretsMasked} secret(s)` : " · no secrets"} · ${trace.guard.flaggedInjections} flagged instructions${typeof trace.guard.pagesRead === "number" ? ` · read ${trace.guard.pagesRead} page(s), cut ${trace.guard.pagesCut ?? 0}` : ""}${trace.guard.trimmedNotice ? ` · ${trace.guard.trimmedNotice}` : ""}`,
    },
    {
      step: "2 Understand",
      detail: `Goal: ${trace.understand.goal} · mode: ${trace.understand.mode} · risk: ${trace.understand.risk}${
        trace.understand.cleanedBrief && trace.understand.cleanedBrief !== trace.originalInput
          ? ` | Brief: "${trace.understand.cleanedBrief}"`
          : ""
      }${trace.understand.assumptions.length ? ` | Assumptions: ${trace.understand.assumptions.join("; ")}` : ""}`,
    },
    {
      step: "3 Route",
      detail: trace.route.label,
    },
    {
      step: "4 Execute",
      detail: `worker: ${trace.execute.model} · ${trace.execute.calls} call(s)`,
    },
    {
      step: "5 Verify",
      detail: trace.verify.summary,
    },
    {
      step: "6 Repair",
      detail: trace.repair.summary,
    },
    {
      step: "7 Deliver",
      detail: `usage: ${formatTokens(trace.deliver.promptTokens)} in / ${formatTokens(trace.deliver.completionTokens)} out (${trace.deliver.mode} mode)`,
    },
  ];

  const ht = trace.harnessTrace;
  if (ht) {
    rows.push({
      step: "Run ID",
      detail: `${ht.runId} · tier=${ht.tier}${ht.configFallback ? " (fallback)" : ""} · effort=${ht.reasoningEffort} · models: router=${ht.modelsUsed.router}, worker=${ht.modelsUsed.worker}, critic=${ht.modelsUsed.critic}`,
    });
    rows.push({
      step: "Skills",
      detail: ht.skillsMounted.join(", ") || "none",
    });
    if (ht.checksRun.length > 0) {
      rows.push({
        step: "Checks",
        detail: ht.checksRun.join(" · "),
      });
    }
    if (ht.stages.length > 0) {
      rows.push({
        step: "Stages",
        detail: ht.stages.map((s) => `${s.name}(${s.durationMs}ms:${s.status})`).join(" → "),
      });
    }
    const callSummary = Object.entries(ht.stageCallCounts || {})
      .filter(([, count]) => count > 0)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ");
    const stageTokenSummary = Object.entries(ht.tokensPerStage || {})
      .map(([k, v]) => `${k}:${formatTokens(v.in)}/${formatTokens(v.out)}`)
      .join(" ");
    if (callSummary || stageTokenSummary || ht.costEstimateUsd > 0) {
      rows.push({
        step: "Budget",
        detail: `${callSummary ? `calls(${callSummary}) · ` : ""}${stageTokenSummary ? `tokens[${stageTokenSummary}] · ` : ""}est. cost $${ht.costEstimateUsd.toFixed(5)}`,
      });
    }
    if (ht.loopGuardTrips.length > 0) {
      rows.push({
        step: "Loop Guards",
        detail: ht.loopGuardTrips.join("; "),
      });
    }
    if (ht.fallbackEvents.length > 0) {
      rows.push({
        step: "Fallbacks",
        detail: ht.fallbackEvents.join("; "),
      });
    }
    if (ht.safetyInterventions.length > 0) {
      rows.push({
        step: "Safety",
        detail: ht.safetyInterventions.join("; "),
      });
    }
  }

  return (
    <div className="mt-2 rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-black/[0.02] dark:bg-white/[0.03] text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-1.5 text-left text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck size={12} className="text-emerald-600 dark:text-emerald-400" />
          <span>How Noska worked on this</span>
        </span>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>

      {open && (
        <div className="px-3 pb-2.5 pt-1 border-t border-black/[0.06] dark:border-white/[0.08] space-y-1 font-mono text-[11px]">
          {rows.map((r) => (
            <div key={r.step} className="flex gap-3">
              <span className="w-24 shrink-0 font-semibold text-foreground/80">{r.step}</span>
              <span className="text-muted-foreground break-words">{r.detail}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
