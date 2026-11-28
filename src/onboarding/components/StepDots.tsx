import React from "react";
import { motion } from "framer-motion";
import { C } from "../theme";

interface StepDotsProps {
  current: number;
  total: number;
  onSelect?: (index: number) => void;
}

export default function StepDots({ current, total, onSelect }: StepDotsProps) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: total }).map((_, i) => (
        <motion.button
          key={i}
          type="button"
          onClick={onSelect ? () => onSelect(i) : undefined}
          disabled={!onSelect || i > current}
          aria-label={`Step ${i + 1}`}
          animate={{
            width: i === current ? 24 : 7,
            backgroundColor: i === current ? C.accent : i < current ? C.text : "#ddd6c8",
            opacity: i < current ? 0.55 : 1,
          }}
          transition={{ type: "spring", stiffness: 420, damping: 30 }}
          className={`h-1.5 rounded-full border-0 p-0 ${onSelect && i <= current ? "cursor-pointer" : "cursor-default"}`}
        />
      ))}
    </div>
  );
}
