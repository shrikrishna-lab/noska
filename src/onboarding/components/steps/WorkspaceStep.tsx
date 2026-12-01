import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, ChevronRight } from "lucide-react";
import { C } from "../../theme";
import { WORKSPACE_ICONS } from "../../data";
import { useOnboarding } from "../../hooks/useOnboarding";
import { PrimaryBtn, SecondaryBtn } from "../Buttons";
import FieldInput from "../FieldInput";
import { OnboardingIcon } from "../OnboardingIcon";

export default function WorkspaceStep() {
  const { form, setFormField, next, back } = useOnboarding();
  const [showPicker, setShowPicker] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setShowPicker(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[24px] font-bold tracking-[-0.5px]" style={{ color: C.text }}>
          Name your workspace
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: C.muted }}>
          Pick an icon and name — watch the live sidebar on the left update as you type.
        </p>
      </div>

      {/* Live Workspace Card Preview */}
      <div
        className="flex items-center gap-3.5 px-4 py-3.5 rounded-2xl"
        style={{ background: "#FFFFFF", border: `1px solid ${C.border}`, boxShadow: "0 4px 16px rgba(24,23,20,0.04)" }}
      >
        <motion.button
          type="button"
          whileHover={{ scale: 1.08, rotate: -4 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => setShowPicker((v) => !v)}
          className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer text-[#181714]"
          style={{ background: C.beige, border: `1.5px solid ${C.beigeDark}` }}
          title="Change workspace icon"
        >
          <OnboardingIcon name={form.workspaceIcon} size={22} />
        </motion.button>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-mono uppercase tracking-wider" style={{ color: C.accent }}>
            Workspace Preview
          </p>
          <p className="text-base font-bold truncate" style={{ color: C.text }}>
            {form.workspaceName.trim() || "Acme Studio"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPicker((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
          style={{ background: C.gray, color: C.text }}
        >
          Icon <ChevronDown size={12} className={`transition-transform ${showPicker ? "rotate-180" : ""}`} />
        </button>
      </div>

      <div className="flex flex-col gap-4" ref={ref}>
        <AnimatePresence>
          {showPicker && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 400, damping: 28 }}
              className="p-3 bg-white rounded-2xl flex flex-wrap gap-1.5 shadow-lg"
              style={{ border: `1px solid ${C.border}` }}
            >
              {WORKSPACE_ICONS.map((icon) => (
                <motion.button
                  key={icon}
                  type="button"
                  whileHover={{ scale: 1.15 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => { setFormField("workspaceIcon", icon); setShowPicker(false); }}
                  className="w-10 h-10 flex items-center justify-center rounded-xl cursor-pointer text-[#181714]"
                  style={{
                    background: form.workspaceIcon === icon ? C.beige : C.gray,
                    border: form.workspaceIcon === icon ? `1.5px solid ${C.beigeDark}` : "1.5px solid transparent",
                  }}
                >
                  <OnboardingIcon name={icon} size={18} />
                </motion.button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <FieldInput
          label="Workspace name"
          value={form.workspaceName}
          onChange={(v) => setFormField("workspaceName", v)}
          placeholder="Acme Studio"
          hint="You can always rename this later in workspace settings."
          autoFocus
          onKeyDown={(e) => { if (e.key === "Enter" && form.workspaceName.trim()) next(); }}
        />
      </div>

      <div className="flex items-center justify-between pt-1">
        <SecondaryBtn onClick={back}>Back</SecondaryBtn>
        <PrimaryBtn onClick={next} disabled={!form.workspaceName.trim()}>
          Continue <ChevronRight size={15} />
        </PrimaryBtn>
      </div>
    </div>
  );
}
