import React from "react";
import AnimatedGridLayer from "./AnimatedGridLayer";

export default function GraphBackground({ pan, scale, animated = true }) {
  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden select-none pointer-events-none z-0 bg-[#f8fafc] dark:bg-[#0b0e14]">
      {/* Crisp Parallax Dot-Matrix Studio Grid */}
      <AnimatedGridLayer pan={pan} scale={scale} animated={animated} />
    </div>
  );
}
