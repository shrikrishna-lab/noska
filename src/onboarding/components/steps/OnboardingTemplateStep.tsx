import React from "react";
import { motion } from "framer-motion";
import { Check, ChevronRight } from "lucide-react";
import { C } from "../../theme";
import { TEMPLATES } from "../../data";
import { useOnboarding } from "../../hooks/useOnboarding";
import { PrimaryBtn, SecondaryBtn } from "../Buttons";

export default function OnboardingTemplateStep() {
  const { form, setFormField, next, back } = useOnboarding();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[24px] font-bold tracking-[-0.5px]" style={{ color: C.text }}>
          Pick your starter kit
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: C.muted }}>
          Click a template to preview its pages in the sidebar on the left.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {TEMPLATES.map((tpl, idx) => {
          const on = form.template === tpl.id;
          return (
            <motion.button
              key={tpl.id}
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04, type: "spring", stiffness: 420, damping: 28 }}
              onClick={() => setFormField("template", tpl.id)}
              whileHover={{ y: -2, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className="flex flex-col gap-2.5 p-4 rounded-2xl text-left cursor-pointer select-none"
              style={{
                background: on ? C.beige : "#FFFFFF",
                border: on ? `1.5px solid ${C.beigeDark}` : `1.5px solid ${C.border}`,
              }}
            >
              <div className="flex items-start justify-between">
                <span
                  className={tpl.emoji ? "text-xl leading-none" : "text-base font-mono leading-none"}
                  style={!tpl.emoji ? { color: C.muted } : {}}
                >
                  {tpl.icon}
                </span>
                <div
                  className="w-4 h-4 rounded-full flex items-center justify-center transition-transform duration-200"
                  style={{
                    background: on ? "#181714" : "#FFFFFF",
                    border: on ? "1.5px solid #181714" : `1.5px solid ${C.border}`,
                  }}
                >
                  {on && <Check size={9} strokeWidth={3.5} className="text-white" />}
                </div>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold" style={{ color: C.text }}>{tpl.label}</span>
                <span className="text-xs leading-relaxed" style={{ color: on ? "#4a4338" : C.muted }}>{tpl.desc}</span>
              </div>
            </motion.button>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-1">
        <SecondaryBtn onClick={back}>Back</SecondaryBtn>
        <PrimaryBtn onClick={next} disabled={!form.template}>Continue <ChevronRight size={15} /></PrimaryBtn>
      </div>
    </div>
  );
}
