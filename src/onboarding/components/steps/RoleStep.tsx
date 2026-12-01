import React from "react";
import { motion } from "framer-motion";
import { Check, ChevronRight } from "lucide-react";
import { C } from "../../theme";
import { ROLES, USE_CASES } from "../../data";
import { useOnboarding } from "../../hooks/useOnboarding";
import { PrimaryBtn, SecondaryBtn } from "../Buttons";
import { OnboardingIcon } from "../OnboardingIcon";

export default function RoleStep() {
  const { form, setFormField, next, back } = useOnboarding();

  const toggleUseCase = (id: string) => {
    const current = form.useCase || [];
    setFormField("useCase", current.includes(id) ? current.filter((u) => u !== id) : [...current, id]);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[24px] font-bold tracking-[-0.5px]" style={{ color: C.text }}>
          How do you work?
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: C.muted }}>
          We&apos;ll tune your sidebar, views, and AI prompts to match.
        </p>
      </div>

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-mono font-semibold uppercase tracking-widest" style={{ color: C.muted }}>
            Your role
          </label>
          <div className="grid grid-cols-2 gap-2">
            {ROLES.map((r, i) => {
              const on = form.role === r.id;
              return (
                <motion.button
                  key={r.id}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03, type: "spring", stiffness: 450, damping: 28 }}
                  onClick={() => setFormField("role", r.id)}
                  whileHover={{ y: -1, scale: 1.015 }}
                  whileTap={{ scale: 0.97 }}
                  className="flex items-center justify-between px-3.5 py-2.5 text-sm rounded-xl text-left cursor-pointer select-none"
                  style={{
                    background: on ? C.beige : "#FFFFFF",
                    border: on ? `1.5px solid ${C.beigeDark}` : `1.5px solid ${C.border}`,
                    color: C.text,
                    fontWeight: on ? 600 : 500,
                  }}
                >
                  <span>{r.label}</span>
                  {on && <span className="w-2 h-2 rounded-full" style={{ background: C.accent }} />}
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-mono font-semibold uppercase tracking-widest" style={{ color: C.muted }}>
            Use cases <span className="normal-case font-normal">· pick any</span>
          </label>
          <div className="flex flex-col gap-1.5">
            {USE_CASES.map((uc) => {
              const on = (form.useCase || []).includes(uc.id);
              return (
                <motion.button
                  key={uc.id}
                  type="button"
                  onClick={() => toggleUseCase(uc.id)}
                  whileHover={{ x: 3 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ type: "spring", stiffness: 450, damping: 28 }}
                  className="flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-xl cursor-pointer select-none"
                  style={{
                    border: on ? `1.5px solid ${C.beigeDark}` : `1px solid ${C.border}`,
                    background: on ? C.purpleLight : "#FFFFFF",
                  }}
                >
                  <div
                    className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0 transition-transform duration-150"
                    style={{
                      background: on ? "#181714" : "#FFFFFF",
                      border: on ? "1.5px solid #181714" : `1.5px solid ${C.border}`,
                    }}
                  >
                    {on && <Check size={10} strokeWidth={3.5} className="text-white" />}
                  </div>
                  <span className="flex items-center justify-center text-[#5c564b]">
                    <OnboardingIcon name={uc.icon} size={16} />
                  </span>
                  <span style={{ color: C.text, fontWeight: on ? 600 : 400 }}>{uc.label}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <SecondaryBtn onClick={back}>Back</SecondaryBtn>
        <PrimaryBtn onClick={next} disabled={!form.role}>Continue <ChevronRight size={15} /></PrimaryBtn>
      </div>
    </div>
  );
}
