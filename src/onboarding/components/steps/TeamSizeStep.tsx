import React from "react";
import { motion } from "framer-motion";
import { Check, ChevronRight } from "lucide-react";
import { C } from "../../theme";
import { useOnboarding } from "../../hooks/useOnboarding";
import { PrimaryBtn, SecondaryBtn } from "../Buttons";

const TEAM_SIZES = [
  { id: "1", label: "Just me", icon: "🙋" },
  { id: "2-5", label: "2–5 people", icon: "👥" },
  { id: "6-20", label: "6–20 people", icon: "🏢" },
  { id: "21-100", label: "21–100", icon: "🏛️" },
  { id: "100+", label: "100+ crew", icon: "🌐" },
];

const GOALS = [
  { id: "notes", label: "Personal notes & docs" },
  { id: "knowledge", label: "Team knowledge base" },
  { id: "projects", label: "Project management" },
  { id: "wiki", label: "Internal wiki" },
  { id: "docs", label: "Product docs" },
  { id: "productivity", label: "Daily focus & tasks" },
];

export default function TeamSizeStep() {
  const { form, setFormField, next, back } = useOnboarding();

  const toggleGoal = (id: string) => {
    const current = form.goals || [];
    setFormField("goals", current.includes(id) ? current.filter((g) => g !== id) : [...current, id]);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[24px] font-bold tracking-[-0.5px]" style={{ color: C.text }}>
          Who&apos;s building with you?
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: C.muted }}>
          Pick your squad size and what you want to ship first.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-[11px] font-mono font-semibold uppercase tracking-widest" style={{ color: C.muted }}>
          Team size
        </label>
        <div className="grid grid-cols-3 gap-2">
          {TEAM_SIZES.map((s, idx) => {
            const on = form.teamSize === s.id;
            return (
              <motion.button
                key={s.id}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04, type: "spring", stiffness: 420, damping: 28 }}
                onClick={() => setFormField("teamSize", s.id)}
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                className="relative flex flex-col items-center gap-1.5 px-3 py-3 text-sm rounded-2xl cursor-pointer select-none"
                style={{
                  background: on ? C.beige : "#FFFFFF",
                  border: on ? `1.5px solid ${C.beigeDark}` : `1.5px solid ${C.border}`,
                }}
              >
                {on && (
                  <span
                    className="absolute top-2 right-2 w-2 h-2 rounded-full"
                    style={{ background: C.accent }}
                  />
                )}
                <span className="text-xl">{s.icon}</span>
                <span className="text-xs font-semibold" style={{ color: C.text }}>{s.label}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-[11px] font-mono font-semibold uppercase tracking-widest" style={{ color: C.muted }}>
          Main goals <span className="normal-case font-normal">· pick any</span>
        </label>
        <div className="grid grid-cols-2 gap-2">
          {GOALS.map((g) => {
            const on = (form.goals || []).includes(g.id);
            return (
              <motion.button
                key={g.id}
                type="button"
                onClick={() => toggleGoal(g.id)}
                whileHover={{ y: -1, scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: "spring", stiffness: 450, damping: 28 }}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium rounded-xl text-left cursor-pointer select-none"
                style={{
                  background: on ? "#181714" : "#FFFFFF",
                  border: on ? "1.5px solid #181714" : `1.5px solid ${C.border}`,
                  color: on ? "#FAF8F4" : C.text,
                }}
              >
                <span>{g.label}</span>
                {on && <Check size={12} strokeWidth={3} />}
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <SecondaryBtn onClick={back}>Back</SecondaryBtn>
        <PrimaryBtn onClick={next}>
          Continue <ChevronRight size={15} />
        </PrimaryBtn>
      </div>
    </div>
  );
}
