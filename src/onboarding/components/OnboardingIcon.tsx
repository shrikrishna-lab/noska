import React from "react";
import {
  Building2,
  Rocket,
  Zap,
  Target,
  Lightbulb,
  Leaf,
  Sparkles,
  Compass,
  Mountain,
  Waves,
  Palette,
  Layers,
  FileText,
  NotebookPen,
  Kanban,
  BookOpen,
  Users,
  Map as MapIcon,
  Square,
  Brain,
  Bug,
  GraduationCap,
  Briefcase,
} from "lucide-react";

const ICON_MAP: Record<string, React.FC<{ size?: number; className?: string; strokeWidth?: number }>> = {
  building: Building2,
  rocket: Rocket,
  zap: Zap,
  target: Target,
  lightbulb: Lightbulb,
  leaf: Leaf,
  sparkles: Sparkles,
  compass: Compass,
  mountain: Mountain,
  waves: Waves,
  palette: Palette,
  layers: Layers,
  "file-text": FileText,
  notebook: NotebookPen,
  kanban: Kanban,
  "book-open": BookOpen,
  users: Users,
  map: MapIcon,
  square: Square,
  brain: Brain,
  bug: Bug,
  research: GraduationCap,
  briefcase: Briefcase,
};

export function OnboardingIcon({
  name,
  size = 18,
  className = "",
  strokeWidth = 1.85,
}: {
  name?: string | null;
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  const key = (name || "building").trim().toLowerCase();
  const Comp = ICON_MAP[key];
  if (Comp) {
    return <Comp size={size} strokeWidth={strokeWidth} className={className} />;
  }
  return <span className={className}>{name || "◆"}</span>;
}
