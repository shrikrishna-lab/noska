import React from "react";
import { motion } from "framer-motion";
import { ChevronRight, FileText, Database, Plug } from "lucide-react";
import { C } from "../../theme";
import { useOnboarding } from "../../hooks/useOnboarding";
import { PrimaryBtn } from "../Buttons";

const NoskaLogo = "/logo-256.webp";

const HIGHLIGHTS = [
  { icon: FileText, label: "33 Block Types" },
  { icon: Database, label: "8 Database Views" },
  { icon: Plug, label: "31+ Connectors" },
];

export default function WelcomeStep() {
  const { next } = useOnboarding();

  return (
    <div className="flex flex-col items-center text-center gap-8">
      <div className="flex flex-col items-center gap-5">
        <motion.div
          className="relative"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 24 }}
        >
          <div
            className="absolute -inset-4 rounded-3xl pointer-events-none"
            style={{ background: "radial-gradient(ellipse at center, rgba(227,207,179,0.55) 0%, transparent 70%)" }}
          />
          <img
            src={NoskaLogo}
            alt="Noska"
            className="w-[78px] h-[78px] rounded-2xl object-contain relative"
            style={{ boxShadow: "0 12px 32px rgba(24,23,20,0.12)" }}
          />
        </motion.div>

        <div className="flex flex-col gap-2.5">
          <h1 className="text-[30px] font-bold tracking-[-0.6px]" style={{ color: C.text }}>
            Welcome to Noska
          </h1>
          <p className="text-sm leading-relaxed max-w-[330px]" style={{ color: C.muted }}>
            The connected workspace for your docs, wikis, projects, and AI. Let&apos;s tailor yours in under a minute.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {HIGHLIGHTS.map(({ icon: Icon, label }, i) => (
            <motion.span
              key={label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 + i * 0.06, duration: 0.35 }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium"
              style={{ background: "#FFFFFF", border: `1px solid ${C.border}`, color: C.text }}
            >
              <Icon size={12} style={{ color: C.accent }} />
              {label}
            </motion.span>
          ))}
        </div>
      </div>

      <div className="w-full max-w-[320px] flex flex-col gap-3">
        <PrimaryBtn onClick={next} fullWidth>
          Get started <ChevronRight size={15} />
        </PrimaryBtn>
      </div>
    </div>
  );
}
