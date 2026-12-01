import React, { useState } from "react";
import { motion } from "framer-motion";
import { Check, ArrowRight, Loader2 } from "lucide-react";
import { C } from "../../theme";
import { useOnboarding } from "../../hooks/useOnboarding";
import { OnboardingIcon } from "../OnboardingIcon";

const QUICK_ACTIONS = [
  { icon: "notebook", label: "Write a page" },
  { icon: "kanban", label: "Build a view" },
  { icon: "zap", label: "Connect MCP" },
];

export default function DoneStep() {
  const { form, complete } = useOnboarding();
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const workspaceName = form.workspaceName?.trim() || "Your workspace";

  const handleLaunch = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await complete();
    } catch (err: any) {
      setSubmitError(err?.message || "Could not finish workspace setup. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col items-center text-center gap-7">
      <div className="flex flex-col items-center gap-5">
        <motion.div
          className="relative"
          initial={{ scale: 0.75, rotate: -8, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 360, damping: 20 }}
        >
          <div
            className="w-[78px] h-[78px] rounded-2xl flex items-center justify-center text-[#181714]"
            style={{ background: C.beige, border: `2px solid ${C.beigeDark}`, boxShadow: "0 14px 34px rgba(24,23,20,0.12)" }}
          >
            <OnboardingIcon name={form.workspaceIcon} size={34} />
          </div>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.25, type: "spring", stiffness: 450, damping: 20 }}
            className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full flex items-center justify-center border-2 border-white"
            style={{ background: "#168053" }}
          >
            <Check size={12} strokeWidth={3} className="text-white" />
          </motion.div>
        </motion.div>

        <div className="flex flex-col gap-2">
          <h2 className="text-[26px] font-bold tracking-[-0.5px]" style={{ color: C.text }}>
            {workspaceName} is live
          </h2>
          <p className="text-sm leading-relaxed max-w-[320px]" style={{ color: C.muted }}>
            Your handle, starter pages, and workspace preferences are locked in.
          </p>
        </div>

        {/* Summary pills */}
        <div className="flex flex-wrap justify-center gap-1.5">
          {form.username && (
            <span className="px-2.5 py-1 rounded-full text-xs font-mono font-semibold" style={{ background: "#fff", border: `1px solid ${C.border}`, color: C.text }}>
              @{form.username}
            </span>
          )}
          {form.teamSize && (
            <span className="px-2.5 py-1 rounded-full text-xs font-medium" style={{ background: "#fff", border: `1px solid ${C.border}`, color: C.muted }}>
              {form.teamSize}
            </span>
          )}
          {form.template && (
            <span className="px-2.5 py-1 rounded-full text-xs font-medium" style={{ background: C.purpleLight, color: C.text }}>
              {form.template}
            </span>
          )}
        </div>
      </div>

      <div className="w-full flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          {QUICK_ACTIONS.map(({ icon, label }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.06 }}
              whileHover={{ y: -2 }}
              className="flex flex-col items-center gap-2 px-3 py-3.5 rounded-2xl"
              style={{ background: "#fff", border: `1px solid ${C.border}` }}
            >
              <span className="flex items-center justify-center text-[#181714]"><OnboardingIcon name={icon} size={18} /></span>
              <span className="text-xs font-medium leading-tight" style={{ color: C.text }}>{label}</span>
            </motion.div>
          ))}
        </div>

        {submitError && (
          <p className="text-xs font-medium" style={{ color: "#dc2626" }}>
            {submitError}
          </p>
        )}

        <motion.button
          type="button"
          onClick={handleLaunch}
          disabled={submitting}
          whileHover={submitting ? undefined : { y: -1, scale: 1.01 }}
          whileTap={submitting ? undefined : { scale: 0.98 }}
          transition={{ type: "spring", stiffness: 450, damping: 28 }}
          className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60"
          style={{ background: "#181714", color: "#FAF8F4" }}
        >
          {submitting ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              Registering @{form.username || "account"} &amp; creating workspace…
            </>
          ) : (
            <>
              Open {workspaceName} <ArrowRight size={15} />
            </>
          )}
        </motion.button>
      </div>
    </div>
  );
}
