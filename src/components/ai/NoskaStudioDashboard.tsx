/* hallmark-v2 | editorial-craft | redesign: NoskaStudioDashboard | tokens-scoped | apple-spring-motion */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Layers,
  Play,
  RotateCcw,
  Search,
  CheckCircle2,
  Plus,
  Trash2,
  Upload,
  FolderPlus,
  Pencil,
  Cloud,
  Palette,
  Code2,
  Cpu,
  FileText,
  Microscope,
  FlaskConical,
  Film,
  Headphones,
  ShieldCheck,
  Database,
  Server,
  TrendingUp,
  Gamepad2,
  Scale,
  Megaphone,
  Compass,
  Bot,
  Sparkles,
} from "lucide-react";
import { useReducedMotion } from "@/features/motion/MotionSystem";
import {
  addCustomCategory,
  addCustomSkill,
  getCachedSessionRoute,
  invalidateStudioRegistryCache,
  loadCategoryOrder,
  loadStudioRegistry,
  loadStudioSettings,
  moveCategoryOrder,
  moveSkillOrder,
  moveSkillToCategory,
  parseUploadedSkillFile,
  removeCategory,
  removeCustomSkill,
  renameCategory,
  resetCachedSessionRoute,
  routeRequest,
  saveStudioSettings,
  type StudioRouteDecision,
  type StudioSettings,
} from "../../lib/noskaStudio";
import { hydrateStudioStateFromDb } from "../../lib/studioDbSync";
import { getAllProviders, supportsImageGeneration, supportsVision } from "../../ai/providers";
import { aiManager } from "../../ai/AIManager";
import {
  clearAllOrchestratorMemory,
  estimateMaxModeTokens,
  loadOrchestratorSettings,
  loadProjectMemory,
  loadUserStyleProfile,
  saveOrchestratorSettings,
  saveProjectMemory,
  saveUserStyleProfile,
  type OrchestratorSettings,
  type ProjectMemory,
  type QualityMode,
  type UserStyleProfile,
} from "../../lib/noskaOrchestrator";
import {
  isKeyStorageSessionOnly,
  loadModelRoles,
  migrateLegacyStoredKeys,
  saveModelRoles,
  setKeyStorageSessionOnly,
  testModelConnection,
  unlockKeysWithPassphrase,
  type ModelRoles,
} from "../../lib/byokProviderLayer";

interface NoskaStudioDashboardProps {
  open: boolean;
  onClose: () => void;
  onInsertCommand: (cmdPrefix: string) => void;
  onToast?: (msg: string) => void;
}

const APPLE_SPRING = { type: "spring" as const, stiffness: 320, damping: 30, mass: 0.85 };
const APPLE_GENTLE = { type: "spring" as const, stiffness: 240, damping: 26 };

const STUDIO_TOKENS_STYLE = `
[data-hallmark-studio="true"] {
  --hm-bg: #FAF7F0;
  --hm-surface: #FFFFFF;
  --hm-surface-alt: #F2EDE2;
  --hm-ink: #161815;
  --hm-muted: #575951;
  --hm-border: rgba(22, 24, 21, 0.12);
  --hm-forest: #0F5C43;
  --hm-forest-grid: rgba(250, 247, 240, 0.10);
  --hm-forest-ink: #FAF7F0;
  --hm-mint: #38D399;
  --hm-lavender: #D5C8F6;
  --hm-lime: #D4F996;
  --hm-butter: #FBE97A;
  --hm-blush: #F7B7DF;
  --hm-card-ink: #131613;
  --hm-focus: #0F5C43;
  --hm-font-display: Georgia, "Times New Roman", serif;
  --hm-font-sans: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
  --hm-font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.dark [data-hallmark-studio="true"] {
  --hm-bg: #131513;
  --hm-surface: #1B1E1B;
  --hm-surface-alt: #232723;
  --hm-ink: #F2EFE6;
  --hm-muted: #A7AAA0;
  --hm-border: rgba(242, 239, 230, 0.14);
  --hm-forest: #0D4B37;
  --hm-forest-grid: rgba(242, 239, 230, 0.08);
  --hm-forest-ink: #F2EFE6;
  --hm-mint: #2BB884;
  --hm-lavender: #B8A4EA;
  --hm-lime: #B7E46E;
  --hm-butter: #E7D262;
  --hm-blush: #DF98C4;
  --hm-card-ink: #111411;
  --hm-focus: #8CE8C5;
}
[data-hallmark-studio="true"] .hm-grid-bg {
  background-image:
    linear-gradient(to right, var(--hm-border) 1px, transparent 1px),
    linear-gradient(to bottom, var(--hm-border) 1px, transparent 1px);
  background-size: 40px 40px;
}
[data-hallmark-studio="true"] .hm-forest-grid {
  background-image:
    linear-gradient(to right, var(--hm-forest-grid) 1px, transparent 1px),
    linear-gradient(to bottom, var(--hm-forest-grid) 1px, transparent 1px);
  background-size: 56px 56px;
}
@media (prefers-reduced-motion: reduce) {
  [data-hallmark-studio="true"] * {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
`;

export default function NoskaStudioDashboard({
  open,
  onClose,
  onInsertCommand,
  onToast,
}: NoskaStudioDashboardProps) {
  const reducedMotion = useReducedMotion();
  const [refreshTick, setRefreshTick] = useState(0);
  const registry = useMemo(() => loadStudioRegistry(), [refreshTick]);
  const [settings, setSettings] = useState<StudioSettings>(() => loadStudioSettings());
  const [orchSettings, setOrchSettings] = useState<OrchestratorSettings>(() => loadOrchestratorSettings());
  const [roles, setRoles] = useState<ModelRoles>(() => loadModelRoles());
  const [projectMem, setProjectMem] = useState<ProjectMemory>(() => loadProjectMemory());
  const [styleProfile, setStyleProfile] = useState<UserStyleProfile>(() => loadUserStyleProfile());
  const [connStatus, setConnStatus] = useState<string>("");
  const [vaultPass, setVaultPass] = useState("");
  const [vaultMsg, setVaultMsg] = useState("");
  const [sessionOnly, setSessionOnly] = useState(() => isKeyStorageSessionOnly());
  const [workspaceAiOn, setWorkspaceAiOn] = useState(() => {
    try {
      return localStorage.getItem("noska_workspace_ai_enabled") !== "false";
    } catch {
      return true;
    }
  });
  const [activeTab, setActiveTab] = useState<"overview" | "router" | "catalog" | "controls">("overview");
  const [selectedStudioId, setSelectedStudioId] = useState<string>("design");
  const [search, setSearch] = useState("");
  const [dryInput, setDryInput] = useState("");
  const [dryResult, setDryResult] = useState<StudioRouteDecision | null>(null);
  const [showAddSkill, setShowAddSkill] = useState(false);
  const [newSkillName, setNewSkillName] = useState("");
  const [newSkillStudio, setNewSkillStudio] = useState("design");
  const [newSkillDesc, setNewSkillDesc] = useState("");
  const [newSkillBody, setNewSkillBody] = useState("");
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [inlineCategoryName, setInlineCategoryName] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState("");
  const [dryHistory, setDryHistory] = useState<Array<{ prompt: string; result: StudioRouteDecision }>>([]);
  const [newDecision, setNewDecision] = useState("");
  const [newCorrection, setNewCorrection] = useState("");
  const [dbSynced, setDbSynced] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void hydrateStudioStateFromDb().then((applied) => {
      if (!active) return;
      if (applied) {
        invalidateStudioRegistryCache();
        setSettings(loadStudioSettings());
        setOrchSettings(loadOrchestratorSettings());
        setProjectMem(loadProjectMemory());
        setStyleProfile(loadUserStyleProfile());
        setRefreshTick((t) => t + 1);
      }
      setDbSynced(true);
    });
    return () => {
      active = false;
    };
  }, [open]);

  const cachedRoute = getCachedSessionRoute();
  const studiosList = useMemo(() => {
    const order = loadCategoryOrder();
    return Array.from(registry.studios.values()).sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return b.fullCount - a.fullCount || a.id.localeCompare(b.id);
    });
  }, [registry]);
  const activeStudio = registry.studios.get(selectedStudioId) ?? studiosList[0];

  const filteredSkills = (activeStudio?.skills ?? []).filter(
    (s) =>
      !search.trim() ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.description.toLowerCase().includes(search.toLowerCase()),
  );

  const updateSettings = (next: StudioSettings) => {
    setSettings(next);
    saveStudioSettings(next);
  };

  const handleDryRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dryInput.trim()) return;
    const promptText = dryInput.trim();
    const res = await routeRequest(promptText, { bypassCache: true, settings });
    setDryResult(res);
    setDryHistory((prev) => [{ prompt: promptText, result: res }, ...prev.filter((h) => h.prompt !== promptText)].slice(0, 5));
  };

  const handleAddSkill = (e: React.FormEvent) => {
    e.preventDefault();
    const targetStudio = newSkillStudio === "__new__" ? inlineCategoryName : newSkillStudio;
    if (!newSkillName.trim() || !targetStudio.trim()) return;
    if (newSkillStudio === "__new__") {
      addCustomCategory(targetStudio);
    }
    const created = addCustomSkill({
      name: newSkillName,
      studio: targetStudio,
      description: newSkillDesc,
      body: newSkillBody,
    });
    setSelectedStudioId(created.studio);
    setNewSkillName("");
    setNewSkillDesc("");
    setNewSkillBody("");
    setInlineCategoryName("");
    setShowAddSkill(false);
    setRefreshTick((t) => t + 1);
    onToast?.(`Added skill '${created.name}' to ${created.studio}`);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    const cat = addCustomCategory(newCategoryName);
    setSelectedStudioId(cat);
    setNewSkillStudio(cat);
    setNewCategoryName("");
    setShowNewCategory(false);
    setRefreshTick((t) => t + 1);
    onToast?.(`Created category '${cat}'`);
  };

  const handleUploadSkills = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const fallbackStudio = activeStudio?.id ?? "design";
    let lastStudio = fallbackStudio;
    let count = 0;
    for (const file of Array.from(files)) {
      const text = await file.text();
      const parsed = parseUploadedSkillFile(file.name, text, fallbackStudio);
      if (!registry.studios.has(parsed.studio)) {
        addCustomCategory(parsed.studio);
      }
      const created = addCustomSkill(parsed);
      lastStudio = created.studio;
      count += 1;
    }
    if (count > 0) {
      setSelectedStudioId(lastStudio);
      setRefreshTick((t) => t + 1);
      onToast?.(`Uploaded ${count} skill${count > 1 ? "s" : ""} to ${lastStudio}`);
    }
  };

  const ACCENT_PALETTES = [
    { bg: "var(--hm-mint)", accent: "var(--hm-butter)" },
    { bg: "var(--hm-lavender)", accent: "var(--hm-lime)" },
    { bg: "var(--hm-lime)", accent: "var(--hm-lavender)" },
    { bg: "#ffd6ba", accent: "#fb7185" },
    { bg: "#bae6fd", accent: "#2563eb" },
    { bg: "#fbcfe8", accent: "#db2777" },
    { bg: "#fde68a", accent: "#d97706" },
    { bg: "#c7d2fe", accent: "#4f46e5" },
    { bg: "#a7f3d0", accent: "#059669" },
    { bg: "#fecdd3", accent: "#e11d48" },
    { bg: "#fed7aa", accent: "#ea580c" },
    { bg: "#ddd6fe", accent: "#7c3aed" },
    { bg: "#99f6e4", accent: "#0d9488" },
    { bg: "#fef08a", accent: "#65a30d" },
    { bg: "#e0e7ff", accent: "#1d4ed8" },
    { bg: "#f5d0fe", accent: "#a21caf" },
    { bg: "#d9f99d", accent: "#15803d" },
    { bg: "#bae6fd", accent: "#0284c7" },
    { bg: "#fde4cf", accent: "#c2410c" },
    { bg: "#e2e8f0", accent: "#334155" },
  ];

  const renderAccentShape = (variant: number, fill: string) => {
    switch (variant % 12) {
      case 0:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <path d="M60 10 C75 35, 105 35, 110 60 C90 70, 90 100, 60 110 C45 85, 15 85, 10 60 C35 50, 35 20, 60 10 Z" fill={fill} />
          </svg>
        );
      case 1:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <path d="M18 85 C35 25, 85 25, 102 85" fill="none" stroke={fill} strokeWidth="18" strokeLinecap="round" />
          </svg>
        );
      case 2:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <path d="M60 12 L68 48 L104 38 L76 62 L100 94 L64 76 L40 106 L48 68 L14 64 L48 48 Z" fill={fill} />
          </svg>
        );
      case 3:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <circle cx="62" cy="62" r="36" fill="none" stroke={fill} strokeWidth="18" />
          </svg>
        );
      case 4:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <rect x="24" y="24" width="72" height="72" rx="22" transform="rotate(14 60 60)" fill={fill} />
          </svg>
        );
      case 5:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <polygon points="60,12 104,38 104,86 60,112 16,86 16,38" fill={fill} />
          </svg>
        );
      case 6:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <path d="M16 40 Q40 16 64 40 T112 40 M16 74 Q40 50 64 74 T112 74" fill="none" stroke={fill} strokeWidth="14" strokeLinecap="round" />
          </svg>
        );
      case 7:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <path d="M84 22 A42 42 0 1 0 84 98 A30 30 0 1 1 84 22 Z" fill={fill} />
          </svg>
        );
      case 8:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <rect x="18" y="30" width="84" height="22" rx="11" fill={fill} />
            <rect x="34" y="64" width="68" height="22" rx="11" fill={fill} />
          </svg>
        );
      case 9:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <path d="M60 12 Q66 54 108 60 Q66 66 60 108 Q54 66 12 60 Q54 54 60 12 Z" fill={fill} />
          </svg>
        );
      case 10:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <path d="M26 96 A48 48 0 0 1 98 28" fill="none" stroke={fill} strokeWidth="14" strokeLinecap="round" />
            <path d="M52 96 A24 24 0 0 1 98 54" fill="none" stroke={fill} strokeWidth="14" strokeLinecap="round" />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 120 120" className="w-28 h-28 opacity-90 pointer-events-none" aria-hidden="true">
            <circle cx="44" cy="44" r="24" fill={fill} />
            <circle cx="78" cy="78" r="24" fill={fill} />
          </svg>
        );
    }
  };

  const KNOWN_CATEGORY_COPY: Record<string, { title: string; subtitle: string; paletteIdx: number; shapeIdx: number }> = {
    design: { title: "Visual Design", subtitle: "Theses, contrast tokens, and accessibility.", paletteIdx: 0, shapeIdx: 0 },
    coding: { title: "Code & Debug", subtitle: "Implementation, root-cause fixes, and tests.", paletteIdx: 1, shapeIdx: 1 },
    engineering: { title: "Architecture", subtitle: "Systems, scale math, APIs, and ADRs.", paletteIdx: 2, shapeIdx: 2 },
    architecture: { title: "Architecture", subtitle: "Systems, scale math, APIs, and ADRs.", paletteIdx: 16, shapeIdx: 5 },
    writing: { title: "Writing & Docs", subtitle: "Clear briefs, long-form copy, and specs.", paletteIdx: 3, shapeIdx: 3 },
    research: { title: "Research", subtitle: "Deep synthesis, sources, and tradeoffs.", paletteIdx: 4, shapeIdx: 4 },
    docs: { title: "Docs & Guides", subtitle: "Runbooks, API docs, and onboarding.", paletteIdx: 14, shapeIdx: 6 },
    product: { title: "Product", subtitle: "PRDs, specs, roadmaps, and scoping.", paletteIdx: 11, shapeIdx: 7 },
    data: { title: "Data & SQL", subtitle: "Schemas, pipelines, evals, and queries.", paletteIdx: 12, shapeIdx: 8 },
    security: { title: "Security", subtitle: "Threat models, auth guards, and audits.", paletteIdx: 9, shapeIdx: 9 },
    devops: { title: "DevOps & Cloud", subtitle: "CI/CD pipelines, containers, and deploys.", paletteIdx: 5, shapeIdx: 10 },
    finance: { title: "Finance & Ops", subtitle: "Unit economics, pricing, and budgets.", paletteIdx: 6, shapeIdx: 11 },
    game: { title: "Game Craft", subtitle: "Loops, shaders, physics, and feel.", paletteIdx: 7, shapeIdx: 2 },
    legal: { title: "Legal & Policy", subtitle: "Privacy, compliance, and risk reviews.", paletteIdx: 8, shapeIdx: 3 },
    marketing: { title: "Marketing", subtitle: "Positioning, launches, and campaigns.", paletteIdx: 10, shapeIdx: 0 },
    qa: { title: "QA & Testing", subtitle: "Edge cases, assertions, and verification.", paletteIdx: 13, shapeIdx: 5 },
    "research-eng": { title: "Research Eng", subtitle: "Experiments, evals, and benchmarks.", paletteIdx: 15, shapeIdx: 7 },
    video: { title: "Video & Motion", subtitle: "Storyboards, pacing, and visual cuts.", paletteIdx: 17, shapeIdx: 6 },
  };

  const getCategoryIcon = (categoryId: string) => {
    const lower = categoryId.toLowerCase();
    if (/test|qa|eval|spec|verify|check/.test(lower)) return FlaskConical;
    if (/video|motion|film|anim|clip/.test(lower)) return Film;
    if (/audio|voice|music|sound|pod/.test(lower)) return Headphones;
    if (/design|ui|ux|theme|visual|brand|art/.test(lower)) return Palette;
    if (/cod|dev|script|ts|js|react|front/.test(lower) && !/devops/.test(lower)) return Code2;
    if (/arch|eng|system|api|infra|backend/.test(lower)) return Cpu;
    if (/sec|auth|trust|guard|risk/.test(lower)) return ShieldCheck;
    if (/data|sql|db|analytics|table|metric/.test(lower)) return Database;
    if (/devops|cloud|deploy|ci|docker|k8s/.test(lower)) return Server;
    if (/fin|money|price|bill|budget|ops/.test(lower)) return TrendingUp;
    if (/game|3d|shader|play/.test(lower)) return Gamepad2;
    if (/legal|policy|law|complian/.test(lower)) return Scale;
    if (/market|growth|seo|social|sales|launch/.test(lower)) return Megaphone;
    if (/product|plan|road|strat/.test(lower)) return Compass;
    if (/research|study|find|source/.test(lower)) return Microscope;
    if (/writ|doc|note|blog|copy|guide/.test(lower)) return FileText;
    if (/ai|agent|ml|llm|bot/.test(lower)) return Bot;
    return Sparkles;
  };

  const getCategoryCardTheme = (categoryId: string, cardIndex: number) => {
    const Icon = getCategoryIcon(categoryId);
    const known = KNOWN_CATEGORY_COPY[categoryId];
    if (known) {
      const pal = ACCENT_PALETTES[known.paletteIdx % ACCENT_PALETTES.length];
      return {
        title: known.title,
        subtitle: known.subtitle,
        bg: pal.bg,
        Icon,
        accentShape: renderAccentShape(known.shapeIdx, pal.accent),
      };
    }
    let hash = 0;
    for (let i = 0; i < categoryId.length; i++) {
      hash = (hash * 31 + categoryId.charCodeAt(i)) >>> 0;
    }
    const lower = categoryId.toLowerCase();
    // Semantic palette hint based on category name + cardIndex offset to prevent duplicates
    const semanticBase = /test|qa|verify/.test(lower)
      ? 13
      : /video|motion|film/.test(lower)
        ? 17
        : /audio|voice|music/.test(lower)
          ? 15
          : /sec|auth/.test(lower)
            ? 9
            : /data|sql|db/.test(lower)
              ? 12
              : /market|growth|brand/.test(lower)
                ? 10
                : /fin|ops/.test(lower)
                  ? 6
                  : /ai|agent|bot/.test(lower)
                    ? 7
                    : hash;
    const paletteIdx = (semanticBase + cardIndex * 3) % ACCENT_PALETTES.length;
    const shapeIdx = (hash + cardIndex * 5) % 12;
    const pal = ACCENT_PALETTES[paletteIdx];
    const title = categoryId
      .split(/[-_]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    const subtitle = /test|qa|eval/.test(lower)
      ? "Test suites, assertions, and verification."
      : /video|motion|film/.test(lower)
        ? "Storyboards, motion curves, and visual cuts."
        : /audio|voice|music|sound/.test(lower)
          ? "Sound design, voice flows, and transcripts."
          : /growth|brand|seo|sales|social/.test(lower)
            ? "Positioning, campaigns, and conversion copy."
            : /data|sql|db|analytics|ml|ai/.test(lower)
              ? "Schemas, pipelines, evals, and structured data."
              : /sec|auth|trust/.test(lower)
                ? "Threat models, auth guards, and audits."
                : "Custom skills, rules, and tailored workflows.";
    return {
      title: title || categoryId,
      subtitle,
      bg: pal.bg,
      Icon,
      accentShape: renderAccentShape(shapeIdx, pal.accent),
    };
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="noska-studio-fullscreen"
          data-hallmark-studio="true"
          role="dialog"
          aria-label="Noska Studio Dashboard"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.985, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985, y: 8 }}
          transition={APPLE_SPRING}
          className="fixed inset-0 z-50 overflow-y-auto hm-grid-bg"
          style={{
            backgroundColor: "var(--hm-bg)",
            color: "var(--hm-ink)",
            fontFamily: "var(--hm-font-sans)",
          }}
        >
          <style>{STUDIO_TOKENS_STYLE}</style>

          {/* Animated flowing orbital vector ribbons & floating craft accents */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 900"
            preserveAspectRatio="xMidYMid slice"
            className="pointer-events-none fixed inset-0 w-full h-full opacity-65 z-0"
            fill="none"
          >
            {[
              { d: "M-80 180 C 320 20, 740 340, 1520 80", stroke: "var(--hm-lime)", w: 2.8, dur: 18, delay: 0 },
              { d: "M-60 280 C 420 420, 960 40, 1500 290", stroke: "var(--hm-lavender)", w: 2.4, dur: 22, delay: 0.2 },
              { d: "M-100 540 C 360 390, 880 720, 1520 470", stroke: "var(--hm-mint)", w: 2.2, dur: 25, delay: 0.35 },
              { d: "M-60 740 C 460 610, 980 860, 1520 670", stroke: "var(--hm-blush)", w: 2.2, dur: 20, delay: 0.5 },
              { d: "M180 -40 C 520 260, 260 620, 620 940", stroke: "var(--hm-butter)", w: 2.0, dur: 24, delay: 0.15 },
              { d: "M1180 -40 C 920 280, 1280 590, 960 940", stroke: "var(--hm-lavender)", w: 2.0, dur: 26, delay: 0.3 },
            ].map((line, i) => (
              <motion.path
                key={i}
                d={line.d}
                stroke={line.stroke}
                strokeWidth={line.w}
                strokeLinecap="round"
                strokeDasharray="14 10"
                initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0, strokeDashoffset: 0 }}
                animate={
                  reducedMotion
                    ? { pathLength: 1 }
                    : { pathLength: 1, strokeDashoffset: [0, -240] }
                }
                transition={
                  reducedMotion
                    ? undefined
                    : {
                        pathLength: { duration: 1.4, delay: line.delay, ease: [0.22, 1, 0.36, 1] },
                        strokeDashoffset: { duration: line.dur, repeat: Infinity, ease: "linear" },
                      }
                }
              />
            ))}

            {/* Soft floating geometric marks in the margins */}
            <motion.circle
              cx="110"
              cy="420"
              r="14"
              stroke="var(--hm-mint)"
              strokeWidth="2.5"
              animate={reducedMotion ? undefined : { y: [0, -12, 0], opacity: [0.55, 0.9, 0.55] }}
              transition={reducedMotion ? undefined : { duration: 7, repeat: Infinity, ease: "easeInOut" }}
            />
            <motion.circle
              cx="1340"
              cy="380"
              r="18"
              stroke="var(--hm-blush)"
              strokeWidth="2.5"
              animate={reducedMotion ? undefined : { y: [0, 14, 0], opacity: [0.5, 0.85, 0.5] }}
              transition={reducedMotion ? undefined : { duration: 8.5, repeat: Infinity, ease: "easeInOut" }}
            />
            <motion.rect
              x="1290"
              y="720"
              width="22"
              height="22"
              rx="6"
              stroke="var(--hm-lime)"
              strokeWidth="2.5"
              animate={reducedMotion ? undefined : { rotate: [0, 90, 0], y: [0, -10, 0] }}
              transition={reducedMotion ? undefined : { duration: 11, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "1301px 731px" }}
            />
          </svg>

          <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 py-6 space-y-8">
            {/* Top Pill Navigation with Apple Shared-Element Sliding Indicator */}
            <header className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-9 h-9 rounded-full flex items-center justify-center border"
                  style={{
                    backgroundColor: "var(--hm-surface)",
                    borderColor: "var(--hm-border)",
                  }}
                >
                  <Layers size={16} />
                </span>
                <span className="text-base font-semibold tracking-tight">Noska Studio</span>
              </div>

              <nav
                aria-label="Studio views"
                className="flex items-center gap-1 p-1 rounded-full border"
                style={{
                  backgroundColor: "var(--hm-surface)",
                  borderColor: "var(--hm-border)",
                }}
              >
                {(
                  [
                    { id: "overview", label: "Overview" },
                    { id: "router", label: "Router Lab" },
                    { id: "catalog", label: "All Studios" },
                    { id: "controls", label: "Modes & Memory" },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className="relative px-4 py-1.5 rounded-full text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                      style={{
                        color: active ? "var(--hm-bg)" : "var(--hm-ink)",
                        outlineColor: "var(--hm-focus)",
                      }}
                    >
                      {active && (
                        <motion.span
                          layoutId="studio-nav-pill"
                          transition={APPLE_SPRING}
                          className="absolute inset-0 rounded-full z-0"
                          style={{ backgroundColor: "var(--hm-ink)" }}
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  onClick={onClose}
                  whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                  transition={APPLE_SPRING}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium border focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                  style={{
                    backgroundColor: "var(--hm-surface)",
                    borderColor: "var(--hm-border)",
                    outlineColor: "var(--hm-focus)",
                  }}
                >
                  <ArrowLeft size={14} />
                  <span>Back to chat</span>
                </motion.button>
              </div>
            </header>

            {/* Tab Views with Smooth Apple Spring Transitions */}
            <AnimatePresence mode="wait">
              {activeTab === "overview" && (
                <motion.section
                  key="tab-overview"
                  initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={APPLE_GENTLE}
                  className="space-y-6"
                >
                  {/* Forest Hero Stage (Overview tab only) */}
                  <div
                    className="relative rounded-3xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center border hm-forest-grid overflow-hidden"
                    style={{
                      backgroundColor: "var(--hm-forest)",
                      color: "var(--hm-forest-ink)",
                      borderColor: "var(--hm-border)",
                    }}
                  >
              {/* Tactile rotated craft badges inspired by Reference 1 & 2 */}
              <motion.div
                aria-hidden="true"
                initial={reducedMotion ? undefined : { opacity: 0, rotate: -10, y: 10 }}
                animate={
                  reducedMotion
                    ? undefined
                    : { opacity: 1, rotate: -5, y: [0, -4, 0] }
                }
                transition={
                  reducedMotion
                    ? undefined
                    : {
                        opacity: { duration: 0.4, delay: 0.15 },
                        y: { duration: 5, repeat: Infinity, ease: "easeInOut" },
                      }
                }
                className="hidden xl:block absolute top-5 right-6 px-3 py-1.5 rounded-xl text-[11px] font-medium shadow-md pointer-events-none"
                style={{
                  backgroundColor: "var(--hm-butter)",
                  color: "var(--hm-card-ink)",
                  fontFamily: "var(--hm-font-mono)",
                }}
              >
                auto-routed
              </motion.div>

              <div className="lg:col-span-7 space-y-4 min-w-0 relative z-10">
                <h1
                  className="text-4xl sm:text-5xl leading-[1.06] tracking-tight font-normal"
                  style={{ fontFamily: "var(--hm-font-display)", overflowWrap: "break-word" }}
                >
                  Right studio, right skills, verified before delivery
                </h1>
                <p className="text-sm sm:text-base max-w-xl opacity-90">
                  Routes every prompt automatically, loads only selected skills, and checks contrast before shipping.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <motion.button
                    type="button"
                    whileHover={reducedMotion ? undefined : { scale: 1.03, y: -1 }}
                    whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                    transition={APPLE_SPRING}
                    onClick={() => setActiveTab("router")}
                    className="px-5 py-2.5 rounded-full text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                    style={{
                      backgroundColor: "var(--hm-surface)",
                      color: "var(--hm-card-ink)",
                      outlineColor: "var(--hm-lime)",
                    }}
                  >
                    Test a route
                  </motion.button>
                  {cachedRoute && !cachedRoute.skip && (
                    <motion.button
                      type="button"
                      whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                      transition={APPLE_SPRING}
                      onClick={() => {
                        resetCachedSessionRoute();
                        setRefreshTick((t) => t + 1);
                        onToast?.("Cleared cached studio route");
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium border focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                      style={{
                        borderColor: "rgba(255,255,255,0.28)",
                        color: "var(--hm-forest-ink)",
                        outlineColor: "var(--hm-lime)",
                      }}
                    >
                      <RotateCcw size={13} />
                      <span>Reset session route</span>
                    </motion.button>
                  )}
                </div>
              </div>

              <div
                className="lg:col-span-5 rounded-2xl p-5 space-y-4 relative z-10 shadow-lg"
                style={{
                  backgroundColor: "var(--hm-surface)",
                  color: "var(--hm-ink)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Session route &amp; limits</span>
                  <span
                    className="text-xs px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: "var(--hm-surface-alt)", color: "var(--hm-muted)" }}
                  >
                    {cachedRoute && !cachedRoute.skip ? cachedRoute.routing.primary : "Auto"}
                  </span>
                </div>

                {cachedRoute && !cachedRoute.skip ? (
                  <div className="flex flex-wrap gap-1.5">
                    {cachedRoute.routing.skills.map((s) => (
                      <span
                        key={s.skill}
                        className="px-2.5 py-1 rounded-full text-xs font-mono"
                        style={{ backgroundColor: "var(--hm-surface-alt)" }}
                      >
                        {s.skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs" style={{ color: "var(--hm-muted)" }}>
                    Waiting for your next prompt. Auto-routing picks the studio and skills automatically.
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <label className="space-y-1">
                    <span style={{ color: "var(--hm-muted)" }}>Default</span>
                    <select
                      value={settings.default}
                      onChange={(e) => updateSettings({ ...settings, default: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg border text-xs"
                      style={{
                        backgroundColor: "var(--hm-bg)",
                        borderColor: "var(--hm-border)",
                        color: "var(--hm-ink)",
                      }}
                    >
                      <option value="auto">auto</option>
                      {studiosList.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.id}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--hm-muted)" }}>Secondary</span>
                    <input
                      type="number"
                      min={0}
                      max={2}
                      value={settings.maxSecondary}
                      onChange={(e) =>
                        updateSettings({
                          ...settings,
                          maxSecondary: Math.max(0, Math.min(2, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg border text-xs"
                      style={{
                        backgroundColor: "var(--hm-bg)",
                        borderColor: "var(--hm-border)",
                        color: "var(--hm-ink)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--hm-muted)" }}>Max skills</span>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={settings.maxSkills}
                      onChange={(e) =>
                        updateSettings({
                          ...settings,
                          maxSkills: Math.max(1, Math.min(8, Number(e.target.value) || 4)),
                        })
                      }
                      className="w-full px-2 py-1.5 rounded-lg border text-xs"
                      style={{
                        backgroundColor: "var(--hm-bg)",
                        borderColor: "var(--hm-border)",
                        color: "var(--hm-ink)",
                      }}
                    />
                  </label>
                </div>
              </div>
                  </div>

                  {/* All Categories in Hallmark Card Style */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div>
                        <h2 className="text-xl font-normal" style={{ fontFamily: "var(--hm-font-display)" }}>
                          All categories ({studiosList.length})
                        </h2>
                        <p className="text-xs" style={{ color: "var(--hm-muted)" }}>
                          Every built-in and custom category — new categories automatically get a tailored card theme.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("catalog")}
                        className="px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
                        style={{ borderColor: "var(--hm-border)", backgroundColor: "var(--hm-surface)" }}
                      >
                        Manage categories
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {studiosList.map((st, idx) => {
                        const card = getCategoryCardTheme(st.id, idx);
                        return (
                          <motion.div
                            key={st.id}
                            initial={reducedMotion ? undefined : { opacity: 0, y: 20, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ ...APPLE_SPRING, delay: Math.min(idx, 9) * 0.035 }}
                            whileHover={reducedMotion ? undefined : { y: -6, scale: 1.018 }}
                            whileTap={reducedMotion ? undefined : { scale: 0.982 }}
                            onClick={() => {
                              setSelectedStudioId(st.id);
                              setActiveTab("catalog");
                            }}
                            className="group rounded-3xl p-6 flex flex-col justify-between min-h-[220px] relative overflow-hidden cursor-pointer shadow-xs hover:shadow-md transition-shadow duration-200"
                            style={{
                              backgroundColor: card.bg,
                              color: "var(--hm-card-ink)",
                            }}
                          >
                            <div className="flex items-start justify-between gap-2 relative z-10">
                              <span
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-transform duration-200 group-hover:scale-[1.03]"
                                style={{
                                  borderColor: "rgba(19, 22, 19, 0.25)",
                                  backgroundColor: "rgba(255, 255, 255, 0.42)",
                                }}
                              >
                                <card.Icon size={12} className="shrink-0 opacity-85 transition-transform duration-200 group-hover:scale-110" />
                                <span>{st.fullCount > 0 ? `${st.fullCount} full skills` : `${st.skills.length} skills`}</span>
                              </span>
                              <button
                                type="button"
                                aria-label={`Open ${card.title} studio`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedStudioId(st.id);
                                  setActiveTab("catalog");
                                }}
                                className="w-9 h-9 rounded-full border flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer transition-colors duration-200 group-hover:bg-white/35"
                                style={{
                                  borderColor: "rgba(19, 22, 19, 0.3)",
                                  outlineColor: "var(--hm-card-ink)",
                                }}
                              >
                                <ArrowUpRight size={16} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                              </button>
                            </div>

                            <div className="space-y-1.5 relative z-10 mt-6 transition-transform duration-200 group-hover:translate-x-0.5">
                              <h2
                                className="text-2xl font-normal leading-tight"
                                style={{ fontFamily: "var(--hm-font-display)" }}
                              >
                                {card.title}
                              </h2>
                              <p className="text-xs opacity-85 max-w-[24ch]">{card.subtitle}</p>
                            </div>

                            <div className="absolute -bottom-3 -right-3 z-0 transition-transform duration-300 ease-out group-hover:rotate-6 group-hover:scale-110">
                              {card.accentShape}
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                </motion.section>
              )}

              {activeTab === "router" && (
                <motion.section
                  key="tab-router"
                  initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={APPLE_GENTLE}
                  className="rounded-3xl p-6 border space-y-4"
                  style={{
                    backgroundColor: "var(--hm-surface)",
                    borderColor: "var(--hm-border)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1">
                      <h2 className="text-xl font-normal" style={{ fontFamily: "var(--hm-font-display)" }}>
                        Dry-run router
                      </h2>
                      <p className="text-xs" style={{ color: "var(--hm-muted)" }}>
                        Preview which studio and skills Noska picks, test overrides, and launch routes directly into chat.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-xs">
                      <span style={{ color: "var(--hm-muted)" }}>Pin studio:</span>
                      <select
                        value={settings.default}
                        onChange={(e) => updateSettings({ ...settings, default: e.target.value })}
                        className="px-3 py-1.5 rounded-full border text-xs"
                        style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)", color: "var(--hm-ink)" }}
                      >
                        <option value="auto">auto</option>
                        {studiosList.map((st) => (
                          <option key={st.id} value={st.id}>{st.id}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Make a dark theme for my React dashboard",
                      "Fix Supabase RLS policy error",
                      "Write Vitest unit tests for auth",
                      "Summarize workspace meeting notes",
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={async () => {
                          setDryInput(sample);
                          const res = await routeRequest(sample, { bypassCache: true, settings });
                          setDryResult(res);
                          setDryHistory((prev) => [{ prompt: sample, result: res }, ...prev.filter((h) => h.prompt !== sample)].slice(0, 5));
                        }}
                        className="px-3 py-1 rounded-full text-[11px] border cursor-pointer hover:opacity-80"
                        style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)", color: "var(--hm-muted)" }}
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleDryRun} className="flex flex-wrap gap-2.5">
                    <input
                      type="text"
                      value={dryInput}
                      onChange={(e) => setDryInput(e.target.value)}
                      placeholder='e.g. "Make a dark theme for my React dashboard and add a toggle"'
                      className="flex-1 min-w-[240px] px-4 py-2.5 rounded-full text-xs border focus-visible:outline-2 focus-visible:outline-offset-2"
                      style={{
                        backgroundColor: "var(--hm-bg)",
                        borderColor: "var(--hm-border)",
                        color: "var(--hm-ink)",
                        outlineColor: "var(--hm-focus)",
                      }}
                    />
                    <motion.button
                      type="submit"
                      whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                      transition={APPLE_SPRING}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                      style={{
                        backgroundColor: "var(--hm-ink)",
                        color: "var(--hm-bg)",
                        outlineColor: "var(--hm-focus)",
                      }}
                    >
                      <Play size={12} />
                      <span>Run route</span>
                    </motion.button>
                  </form>
                  {dryResult && (
                    <motion.div
                      initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={APPLE_SPRING}
                      className="rounded-2xl p-4 text-xs space-y-2.5"
                      style={{ backgroundColor: "var(--hm-surface-alt)" }}
                    >
                      {dryResult.skip ? (
                        <div>Skipped routing (trivial request)</div>
                      ) : dryResult.clarifyingQuestion ? (
                        <div>Clarifying question: {dryResult.clarifyingQuestion}</div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div style={{ fontFamily: "var(--hm-font-mono)" }}>
                              Primary: <strong>{dryResult.routing.primary}</strong>
                              {dryResult.routing.secondary.length > 0
                                ? ` | Secondary: ${dryResult.routing.secondary.join(", ")}`
                                : ""}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(JSON.stringify(dryResult, null, 2));
                                  onToast?.("Copied route JSON");
                                }}
                                className="px-3 py-1 rounded-full text-[11px] border cursor-pointer"
                                style={{ borderColor: "var(--hm-border)", backgroundColor: "var(--hm-bg)" }}
                              >
                                Copy JSON
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onInsertCommand(`/studio ${dryResult.routing.primary} ${dryInput}`.trim() + " ");
                                  onClose();
                                }}
                                className="px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer"
                                style={{ backgroundColor: "var(--hm-ink)", color: "var(--hm-bg)" }}
                              >
                                Run in chat
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                            <div className="px-3 py-2 rounded-xl border" style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}>
                              <span style={{ color: "var(--hm-muted)" }}>Mode: </span>
                              <span className="font-mono font-medium">{dryResult.requirement.mode}</span>
                            </div>
                            <div className="px-3 py-2 rounded-xl border" style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}>
                              <span style={{ color: "var(--hm-muted)" }}>Domain: </span>
                              <span className="font-mono font-medium">{dryResult.requirement.domain || "general"}</span>
                            </div>
                            <div className="px-3 py-2 rounded-xl border" style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}>
                              <span style={{ color: "var(--hm-muted)" }}>Est. tokens: </span>
                              <span className="font-mono font-medium">
                                {estimateMaxModeTokens(dryResult.routing.skills.length).min}–{estimateMaxModeTokens(dryResult.routing.skills.length).max}
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {dryResult.routing.skills.map((s) => (
                              <span
                                key={s.skill}
                                className="px-2.5 py-0.5 rounded-full text-[11px] font-mono border"
                                style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                              >
                                {s.studio}:{s.skill}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                  {dryHistory.length > 0 && (
                    <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--hm-border)" }}>
                      <div className="text-[11px] font-medium opacity-60">Recent dry runs (click to inspect)</div>
                      <div className="space-y-1.5">
                        {dryHistory.map((h) => (
                          <button
                            key={h.prompt}
                            type="button"
                            onClick={() => {
                              setDryInput(h.prompt);
                              setDryResult(h.result);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs text-left cursor-pointer hover:opacity-85"
                            style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                          >
                            <span className="truncate">{h.prompt}</span>
                            <span className="text-[11px] font-mono shrink-0" style={{ color: "var(--hm-muted)" }}>
                              {h.result.skip ? "skip" : `${h.result.routing.primary || "clarify"} (${h.result.routing.skills.length})`}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.section>
              )}

              {activeTab === "catalog" && (
                <motion.section
                  key="tab-catalog"
                  initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={APPLE_GENTLE}
                  className="rounded-3xl p-6 border grid grid-cols-1 md:grid-cols-12 gap-6"
                  style={{
                    backgroundColor: "var(--hm-surface)",
                    borderColor: "var(--hm-border)",
                  }}
                >
                  <div className="md:col-span-4 space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                    <div className="flex items-center justify-between px-1 pb-1">
                      <span className="text-[11px] font-medium uppercase tracking-wider opacity-60">Categories</span>
                      <button
                        type="button"
                        onClick={() => setShowNewCategory((v) => !v)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium border cursor-pointer"
                        style={{ borderColor: "var(--hm-border)" }}
                      >
                        <FolderPlus size={12} />
                        <span>New</span>
                      </button>
                    </div>
                    {showNewCategory && (
                      <form onSubmit={handleCreateCategory} className="flex items-center gap-1.5 pb-1.5">
                        <input
                          type="text"
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                          placeholder="Category name (e.g. research)"
                          className="flex-1 min-w-0 px-2.5 py-1 rounded-xl text-xs border focus-visible:outline-2 focus-visible:outline-offset-2"
                          style={{
                            backgroundColor: "var(--hm-bg)",
                            borderColor: "var(--hm-border)",
                            color: "var(--hm-ink)",
                            outlineColor: "var(--hm-focus)",
                          }}
                        />
                        <button
                          type="submit"
                          className="px-2.5 py-1 rounded-xl text-xs font-medium cursor-pointer"
                          style={{ backgroundColor: "var(--hm-ink)", color: "var(--hm-bg)" }}
                        >
                          Add
                        </button>
                      </form>
                    )}
                    {studiosList.map((st, catIdx) => {
                      const selected = st.id === activeStudio?.id;
                      const isEditing = editingCategoryId === st.id;
                      return (
                        <div
                          key={st.id}
                          className="group flex items-center gap-1 px-2 py-1 rounded-xl transition-colors"
                          style={{
                            backgroundColor: selected ? "var(--hm-ink)" : "transparent",
                            color: selected ? "var(--hm-bg)" : "var(--hm-ink)",
                          }}
                        >
                          {isEditing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const renamed = renameCategory(st.id, editingCategoryName);
                                setEditingCategoryId(null);
                                setSelectedStudioId(renamed);
                                setRefreshTick((t) => t + 1);
                                onToast?.(`Renamed category to '${renamed}'`);
                              }}
                              className="flex-1 flex items-center gap-1"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={editingCategoryName}
                                onChange={(e) => setEditingCategoryName(e.target.value)}
                                className="flex-1 min-w-0 px-2 py-0.5 rounded text-xs"
                                style={{ backgroundColor: "var(--hm-bg)", color: "var(--hm-ink)" }}
                              />
                              <button type="submit" className="text-[11px] font-semibold px-1.5 cursor-pointer">
                                Save
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setSelectedStudioId(st.id)}
                                className="flex-1 min-w-0 flex items-center justify-between px-1.5 py-1 text-xs text-left cursor-pointer"
                              >
                                <span className="font-medium truncate">{st.id}</span>
                                <span className="text-[11px] opacity-75 ml-1">{st.fullCount + st.stubCount}</span>
                              </button>
                              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                <button
                                  type="button"
                                  title="Move category up"
                                  disabled={catIdx === 0}
                                  onClick={() => {
                                    moveCategoryOrder(st.id, -1, studiosList.map((s) => s.id));
                                    setRefreshTick((t) => t + 1);
                                  }}
                                  className="p-1 rounded hover:opacity-80 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowUp size={11} />
                                </button>
                                <button
                                  type="button"
                                  title="Move category down"
                                  disabled={catIdx === studiosList.length - 1}
                                  onClick={() => {
                                    moveCategoryOrder(st.id, 1, studiosList.map((s) => s.id));
                                    setRefreshTick((t) => t + 1);
                                  }}
                                  className="p-1 rounded hover:opacity-80 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowDown size={11} />
                                </button>
                                <button
                                  type="button"
                                  title="Rename category"
                                  onClick={() => {
                                    setEditingCategoryId(st.id);
                                    setEditingCategoryName(st.id);
                                  }}
                                  className="p-1 rounded hover:opacity-80 cursor-pointer"
                                >
                                  <Pencil size={11} />
                                </button>
                                <button
                                  type="button"
                                  title="Remove category"
                                  onClick={() => {
                                    removeCategory(st.id);
                                    if (selectedStudioId === st.id) {
                                      setSelectedStudioId(studiosList.find((s) => s.id !== st.id)?.id ?? "design");
                                    }
                                    setRefreshTick((t) => t + 1);
                                    onToast?.(`Removed category '${st.id}'`);
                                  }}
                                  className="p-1 rounded hover:opacity-80 cursor-pointer"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="md:col-span-8 flex flex-col gap-3 max-h-[420px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search
                          size={13}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 opacity-60"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder={`Filter ${activeStudio?.id ?? ""} skills`}
                          className="w-full pl-9 pr-3 py-2 rounded-full text-xs border focus-visible:outline-2 focus-visible:outline-offset-2"
                          style={{
                            backgroundColor: "var(--hm-bg)",
                            borderColor: "var(--hm-border)",
                            color: "var(--hm-ink)",
                            outlineColor: "var(--hm-focus)",
                          }}
                        />
                      </div>
                      {activeStudio && (
                        <motion.button
                          type="button"
                          whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                          whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                          transition={APPLE_SPRING}
                          onClick={() => {
                            onInsertCommand(`/studio ${activeStudio.id} `);
                            onClose();
                          }}
                          className="px-4 py-2 rounded-full text-xs font-medium border focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                          style={{
                            borderColor: "var(--hm-border)",
                            outlineColor: "var(--hm-focus)",
                          }}
                        >
                          Use /studio {activeStudio.id}
                        </motion.button>
                      )}
                      <input
                        ref={uploadInputRef}
                        type="file"
                        accept=".md,.txt,.json,text/markdown,application/json"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadSkills(e.target.files);
                          e.target.value = "";
                        }}
                      />
                      <motion.button
                        type="button"
                        whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                        transition={APPLE_SPRING}
                        onClick={() => uploadInputRef.current?.click()}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-medium border focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                        style={{
                          borderColor: "var(--hm-border)",
                          outlineColor: "var(--hm-focus)",
                        }}
                      >
                        <Upload size={13} />
                        <span>Upload skill</span>
                      </motion.button>
                      <motion.button
                        type="button"
                        whileHover={reducedMotion ? undefined : { scale: 1.03 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                        transition={APPLE_SPRING}
                        onClick={() => {
                          setNewSkillStudio(activeStudio?.id ?? "design");
                          setShowAddSkill((v) => !v);
                        }}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-full text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                        style={{
                          backgroundColor: "var(--hm-ink)",
                          color: "var(--hm-bg)",
                          outlineColor: "var(--hm-focus)",
                        }}
                      >
                        <Plus size={13} />
                        <span>Add skill</span>
                      </motion.button>
                    </div>

                    {showAddSkill && (
                      <form
                        onSubmit={handleAddSkill}
                        className="rounded-2xl border p-3.5 space-y-2.5"
                        style={{
                          backgroundColor: "var(--hm-surface-alt)",
                          borderColor: "var(--hm-border)",
                        }}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            required
                            value={newSkillName}
                            onChange={(e) => setNewSkillName(e.target.value)}
                            placeholder="Skill ID (e.g. motion-polish)"
                            className="px-3 py-1.5 rounded-xl text-xs border focus-visible:outline-2 focus-visible:outline-offset-2"
                            style={{
                              backgroundColor: "var(--hm-bg)",
                              borderColor: "var(--hm-border)",
                              color: "var(--hm-ink)",
                              outlineColor: "var(--hm-focus)",
                            }}
                          />
                          <select
                            value={newSkillStudio}
                            onChange={(e) => setNewSkillStudio(e.target.value)}
                            aria-label="Skill category"
                            className="px-3 py-1.5 rounded-xl text-xs border focus-visible:outline-2 focus-visible:outline-offset-2"
                            style={{
                              backgroundColor: "var(--hm-bg)",
                              borderColor: "var(--hm-border)",
                              color: "var(--hm-ink)",
                              outlineColor: "var(--hm-focus)",
                            }}
                          >
                            {studiosList.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.id}
                              </option>
                            ))}
                            <option value="__new__">+ New category...</option>
                          </select>
                        </div>
                        {newSkillStudio === "__new__" && (
                          <input
                            type="text"
                            required
                            value={inlineCategoryName}
                            onChange={(e) => setInlineCategoryName(e.target.value)}
                            placeholder="New category slug (e.g. growth, research)"
                            className="w-full px-3 py-1.5 rounded-xl text-xs border focus-visible:outline-2 focus-visible:outline-offset-2"
                            style={{
                              backgroundColor: "var(--hm-bg)",
                              borderColor: "var(--hm-border)",
                              color: "var(--hm-ink)",
                              outlineColor: "var(--hm-focus)",
                            }}
                          />
                        )}
                        <input
                          type="text"
                          value={newSkillDesc}
                          onChange={(e) => setNewSkillDesc(e.target.value)}
                          placeholder="Short description of when to use this skill"
                          className="w-full px-3 py-1.5 rounded-xl text-xs border focus-visible:outline-2 focus-visible:outline-offset-2"
                          style={{
                            backgroundColor: "var(--hm-bg)",
                            borderColor: "var(--hm-border)",
                            color: "var(--hm-ink)",
                            outlineColor: "var(--hm-focus)",
                          }}
                        />
                        <textarea
                          rows={3}
                          value={newSkillBody}
                          onChange={(e) => setNewSkillBody(e.target.value)}
                          placeholder="Skill instructions (process, rules, Done when checklist)..."
                          className="w-full px-3 py-1.5 rounded-xl text-xs border focus-visible:outline-2 focus-visible:outline-offset-2"
                          style={{
                            backgroundColor: "var(--hm-bg)",
                            borderColor: "var(--hm-border)",
                            color: "var(--hm-ink)",
                            outlineColor: "var(--hm-focus)",
                          }}
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowAddSkill(false)}
                            className="px-3 py-1.5 rounded-full text-xs border cursor-pointer"
                            style={{ borderColor: "var(--hm-border)" }}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                            style={{ backgroundColor: "var(--hm-forest)", color: "var(--hm-forest-ink)" }}
                          >
                            Save skill
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                      {filteredSkills.map((sk) => (
                        <motion.div
                          key={sk.name}
                          whileHover={reducedMotion ? undefined : { x: 2 }}
                          transition={APPLE_SPRING}
                          className="flex items-center justify-between gap-3 p-3 rounded-2xl border"
                          style={{
                            backgroundColor: "var(--hm-bg)",
                            borderColor: "var(--hm-border)",
                          }}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold" style={{ fontFamily: "var(--hm-font-mono)" }}>
                                {sk.name}
                              </span>
                              {sk.stub ? (
                                <span
                                  className="text-[11px] px-2 py-0.5 rounded-full"
                                  style={{ backgroundColor: "var(--hm-surface-alt)", color: "var(--hm-muted)" }}
                                >
                                  stub
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full"
                                  style={{ backgroundColor: "var(--hm-lime)", color: "var(--hm-card-ink)" }}
                                >
                                  <CheckCircle2 size={10} />
                                  <span>Verified</span>
                                </span>
                              )}
                              <span
                                className="text-[10px] px-2 py-0.5 rounded-full"
                                style={{ backgroundColor: "var(--hm-surface-alt)", color: "var(--hm-muted)" }}
                              >
                                {sk.custom ? "Yours" : "Built-in"}
                              </span>
                            </div>
                            <p className="text-xs truncate mt-0.5" style={{ color: "var(--hm-muted)" }}>
                              {sk.description}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              title="Move skill up"
                              onClick={() => {
                                if (!activeStudio) return;
                                moveSkillOrder(activeStudio.id, sk.name, -1, activeStudio.skills.map((s) => s.name));
                                setRefreshTick((t) => t + 1);
                              }}
                              className="p-1.5 rounded-full border text-xs cursor-pointer"
                              style={{ borderColor: "var(--hm-border)" }}
                            >
                              <ArrowUp size={11} />
                            </button>
                            <button
                              type="button"
                              title="Move skill down"
                              onClick={() => {
                                if (!activeStudio) return;
                                moveSkillOrder(activeStudio.id, sk.name, 1, activeStudio.skills.map((s) => s.name));
                                setRefreshTick((t) => t + 1);
                              }}
                              className="p-1.5 rounded-full border text-xs cursor-pointer"
                              style={{ borderColor: "var(--hm-border)" }}
                            >
                              <ArrowDown size={11} />
                            </button>
                            <select
                              aria-label={`Move ${sk.name} to category`}
                              value={sk.studio}
                              onChange={(e) => {
                                const target = e.target.value;
                                if (!target || target === sk.studio) return;
                                moveSkillToCategory(sk.name, target);
                                setSelectedStudioId(target);
                                setRefreshTick((t) => t + 1);
                                onToast?.(`Moved '${sk.name}' to ${target}`);
                              }}
                              className="px-2 py-1 rounded-full text-[11px] border cursor-pointer max-w-[100px]"
                              style={{
                                backgroundColor: "var(--hm-surface)",
                                borderColor: "var(--hm-border)",
                                color: "var(--hm-ink)",
                              }}
                            >
                              {studiosList.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.id}
                                </option>
                              ))}
                            </select>
                            <motion.button
                              type="button"
                              whileHover={reducedMotion ? undefined : { scale: 1.04 }}
                              whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                              transition={APPLE_SPRING}
                              onClick={() => {
                                onInsertCommand(`/skill ${sk.name} `);
                                onClose();
                              }}
                              className="px-3 py-1.5 rounded-full text-xs font-medium border focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
                              style={{
                                borderColor: "var(--hm-border)",
                                outlineColor: "var(--hm-focus)",
                              }}
                            >
                              Run
                            </motion.button>
                            {sk.custom && (
                              <button
                                type="button"
                                aria-label={`Remove ${sk.name}`}
                                onClick={() => {
                                  removeCustomSkill(sk.name);
                                  setRefreshTick((t) => t + 1);
                                  onToast?.(`Removed skill '${sk.name}'`);
                                }}
                                className="p-1.5 rounded-full border text-xs cursor-pointer"
                                style={{ borderColor: "var(--hm-border)" }}
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </motion.section>
              )}

              {activeTab === "controls" && (
                <motion.section
                  key="tab-controls"
                  initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={APPLE_GENTLE}
                  className="grid grid-cols-1 lg:grid-cols-2 gap-5"
                >
                  {/* Quality Modes, Cost Cap & BYOK Roles */}
                  <div
                    className="rounded-3xl p-6 border space-y-4"
                    style={{ backgroundColor: "var(--hm-surface)", borderColor: "var(--hm-border)" }}
                  >
                    <h2 className="text-xl font-normal" style={{ fontFamily: "var(--hm-font-display)" }}>
                      Quality mode &amp; BYOK roles
                    </h2>
                    <div className="flex gap-2">
                      {(["fast", "balanced", "max"] as QualityMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            const next = { ...orchSettings, mode: m };
                            setOrchSettings(next);
                            saveOrchestratorSettings(next);
                          }}
                          className="flex-1 py-2 rounded-full text-xs font-semibold capitalize border cursor-pointer"
                          style={{
                            backgroundColor: orchSettings.mode === m ? "var(--hm-ink)" : "var(--hm-bg)",
                            color: orchSettings.mode === m ? "var(--hm-bg)" : "var(--hm-ink)",
                            borderColor: "var(--hm-border)",
                          }}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    {orchSettings.mode === "max" && (
                      <p className="text-xs px-3 py-2 rounded-xl" style={{ backgroundColor: "var(--hm-butter)", color: "var(--hm-card-ink)" }}>
                        Estimated Max mode usage: {estimateMaxModeTokens(3).min}–{estimateMaxModeTokens(3).max} tokens per request.
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1">
                        <span style={{ color: "var(--hm-muted)" }}>Token cap</span>
                        <input
                          type="number"
                          min={1024}
                          max={64000}
                          step={512}
                          value={orchSettings.tokenCap}
                          onChange={(e) => {
                            const next = { ...orchSettings, tokenCap: Number(e.target.value) || 16384 };
                            setOrchSettings(next);
                            saveOrchestratorSettings(next);
                          }}
                          className="w-full px-3 py-1.5 rounded-xl border"
                          style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                        />
                      </label>
                      <label className="space-y-1">
                        <span style={{ color: "var(--hm-muted)" }}>Max repairs (0-2)</span>
                        <input
                          type="number"
                          min={0}
                          max={2}
                          value={orchSettings.maxRepairs}
                          onChange={(e) => {
                            const next = { ...orchSettings, maxRepairs: Math.max(0, Math.min(2, Number(e.target.value) || 0)) };
                            setOrchSettings(next);
                            saveOrchestratorSettings(next);
                          }}
                          className="w-full px-3 py-1.5 rounded-xl border"
                          style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                        />
                      </label>
                    </div>

                    <div className="space-y-2.5 text-xs pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(["router", "worker", "critic"] as const).map((roleKey) => (
                          <label key={roleKey} className="block space-y-1">
                            <span className="capitalize" style={{ color: "var(--hm-muted)" }}>{roleKey} model</span>
                            <input
                              type="text"
                              value={roles[roleKey].modelId}
                              onChange={(e) => {
                                const next = {
                                  ...roles,
                                  [roleKey]: { ...roles[roleKey], modelId: e.target.value },
                                };
                                setRoles(next);
                                saveModelRoles(next);
                              }}
                              placeholder={`${roleKey} model ID`}
                              className="w-full px-2.5 py-1.5 rounded-xl border font-mono text-[11px]"
                              style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                            />
                          </label>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={async () => {
                            setConnStatus("Testing connection...");
                            const res = await testModelConnection(roles.worker.providerId, roles.worker.modelId);
                            setConnStatus(res.message);
                          }}
                          className="px-4 py-1.5 rounded-full border font-medium cursor-pointer"
                          style={{ borderColor: "var(--hm-border)" }}
                        >
                          Test BYOK connection
                        </button>
                        {connStatus && <span className="text-[11px] truncate" style={{ color: "var(--hm-muted)" }}>{connStatus}</span>}
                      </div>
                    </div>

                    <div className="pt-2 border-t space-y-2 text-xs" style={{ borderColor: "var(--hm-border)" }}>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Key Storage &amp; Workspace AI</span>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!workspaceAiOn}
                            onChange={(e) => {
                              const nextOn = !e.target.checked;
                              setWorkspaceAiOn(nextOn);
                              try {
                                localStorage.setItem("noska_workspace_ai_enabled", String(nextOn));
                              } catch {}
                            }}
                          />
                          <span>AI off</span>
                        </label>
                      </div>
                      <p className="text-[11px]" style={{ color: "var(--hm-muted)" }}>
                        Web uses WebCrypto PBKDF2 + AES-GCM (or session-only memory). Desktop OS keychain is not wired yet.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="password"
                          value={vaultPass}
                          onChange={(e) => setVaultPass(e.target.value)}
                          placeholder="Passphrase to lock/unlock keys"
                          className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl border text-xs"
                          style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const migrated = await migrateLegacyStoredKeys(vaultPass);
                            const res = await unlockKeysWithPassphrase(vaultPass);
                            setVaultMsg(res.ok ? `Unlocked (${res.count} key(s), migrated ${migrated}).` : res.error || "Failed");
                          }}
                          className="px-3 py-1.5 rounded-full border font-medium cursor-pointer"
                          style={{ borderColor: "var(--hm-border)" }}
                        >
                          Unlock / Migrate
                        </button>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sessionOnly}
                            onChange={(e) => {
                              setSessionOnly(e.target.checked);
                              setKeyStorageSessionOnly(e.target.checked);
                            }}
                          />
                          <span>Session-only</span>
                        </label>
                      </div>
                      {vaultMsg && <div className="text-[11px]" style={{ color: "var(--hm-muted)" }}>{vaultMsg}</div>}
                    </div>
                  </div>

                  {/* Project Memory & User Style Profile */}
                  <div
                    className="rounded-3xl p-6 border space-y-3"
                    style={{ backgroundColor: "var(--hm-surface)", borderColor: "var(--hm-border)" }}
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-normal" style={{ fontFamily: "var(--hm-font-display)" }}>
                        Project memory &amp; style
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          clearAllOrchestratorMemory();
                          setProjectMem({ stack: "", conventions: "", decisions: [] });
                          setStyleProfile({ corrections: [] });
                          onToast?.("Cleared all project memory and style rules");
                        }}
                        className="px-3 py-1 rounded-full text-xs border cursor-pointer"
                        style={{ borderColor: "var(--hm-border)" }}
                      >
                        Clear all
                      </button>
                    </div>
                    <label className="block space-y-1 text-xs">
                      <span style={{ color: "var(--hm-muted)" }}>Project stack</span>
                      <input
                        type="text"
                        value={projectMem.stack}
                        onChange={(e) => {
                          const next = { ...projectMem, stack: e.target.value };
                          setProjectMem(next);
                          saveProjectMemory(next);
                        }}
                        placeholder="e.g. React 19, TypeScript, Tailwind v4, Supabase"
                        className="w-full px-3 py-1.5 rounded-xl border"
                        style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span style={{ color: "var(--hm-muted)" }}>Conventions</span>
                      <input
                        type="text"
                        value={projectMem.conventions}
                        onChange={(e) => {
                          const next = { ...projectMem, conventions: e.target.value };
                          setProjectMem(next);
                          saveProjectMemory(next);
                        }}
                        placeholder="e.g. Use CSS tokens only, Vitest for tests"
                        className="w-full px-3 py-1.5 rounded-xl border"
                        style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                      />
                    </label>
                    <div className="space-y-1.5 text-xs">
                      <span style={{ color: "var(--hm-muted)" }}>Architecture decisions ({projectMem.decisions.length})</span>
                      <div className="flex flex-wrap gap-1.5">
                        {projectMem.decisions.map((d, i) => (
                          <span
                            key={`${d}-${i}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border"
                            style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                          >
                            <span>{d}</span>
                            <button
                              type="button"
                              aria-label="Remove decision"
                              onClick={() => {
                                const next = { ...projectMem, decisions: projectMem.decisions.filter((_, idx) => idx !== i) };
                                setProjectMem(next);
                                saveProjectMemory(next);
                              }}
                              className="opacity-60 hover:opacity-100 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!newDecision.trim()) return;
                          const next = { ...projectMem, decisions: [...projectMem.decisions, newDecision.trim()] };
                          setProjectMem(next);
                          saveProjectMemory(next);
                          setNewDecision("");
                        }}
                        className="flex gap-1.5"
                      >
                        <input
                          type="text"
                          value={newDecision}
                          onChange={(e) => setNewDecision(e.target.value)}
                          placeholder="Add project decision (e.g. Use RLS on all tables)"
                          className="flex-1 px-3 py-1.5 rounded-xl border"
                          style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
                          style={{ backgroundColor: "var(--hm-ink)", color: "var(--hm-bg)" }}
                        >
                          Add
                        </button>
                      </form>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <span style={{ color: "var(--hm-muted)" }}>User style corrections ({styleProfile.corrections.length})</span>
                      <div className="flex flex-wrap gap-1.5">
                        {styleProfile.corrections.map((c, i) => (
                          <span
                            key={`${c}-${i}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border"
                            style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                          >
                            <span>{c}</span>
                            <button
                              type="button"
                              aria-label="Remove style rule"
                              onClick={() => {
                                const next = { corrections: styleProfile.corrections.filter((_, idx) => idx !== i) };
                                setStyleProfile(next);
                                saveUserStyleProfile(next);
                              }}
                              className="opacity-60 hover:opacity-100 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!newCorrection.trim()) return;
                          const next = { corrections: [...styleProfile.corrections, newCorrection.trim()] };
                          setStyleProfile(next);
                          saveUserStyleProfile(next);
                          setNewCorrection("");
                        }}
                        className="flex gap-1.5"
                      >
                        <input
                          type="text"
                          value={newCorrection}
                          onChange={(e) => setNewCorrection(e.target.value)}
                          placeholder="Add style rule (e.g. no gradients, concise replies)"
                          className="flex-1 px-3 py-1.5 rounded-xl border"
                          style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
                          style={{ backgroundColor: "var(--hm-ink)", color: "var(--hm-bg)" }}
                        >
                          Add
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* Providers, Models & Capabilities Directory */}
                  <div
                    className="lg:col-span-2 rounded-3xl p-6 border space-y-4"
                    style={{ backgroundColor: "var(--hm-surface)", borderColor: "var(--hm-border)" }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-xl font-normal" style={{ fontFamily: "var(--hm-font-display)" }}>
                          Providers, models &amp; features
                        </h2>
                        <p className="text-xs" style={{ color: "var(--hm-muted)" }}>
                          Live BYOK provider status, default models, context limits, and supported capabilities.
                        </p>
                      </div>
                      <span className="text-xs px-3 py-1 rounded-full border" style={{ borderColor: "var(--hm-border)", color: "var(--hm-muted)" }}>
                        Active: {aiManager.getConfig().activeProvider} / {aiManager.getConfig().activeModel}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {getAllProviders().map((prov) => {
                        const cfg = aiManager.getConfig();
                        const provCfg = cfg.providers[prov.id];
                        const hasKey = !prov.requiresKey || Boolean(provCfg?.apiKey?.trim());
                        const activeModelId = cfg.activeProvider === prov.id ? cfg.activeModel : prov.defaultModel;
                        const activeModelMeta = prov.models.find((m) => m.id === activeModelId) ?? prov.models[0];
                        const hasVision = supportsVision(prov.id, activeModelId);
                        const hasImage = supportsImageGeneration(prov.id, activeModelId);
                        const hasStream = typeof prov.stream === "function";
                        return (
                          <div
                            key={prov.id}
                            className="rounded-2xl p-4 border flex flex-col justify-between gap-3"
                            style={{ backgroundColor: "var(--hm-bg)", borderColor: "var(--hm-border)" }}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">{prov.name}</span>
                                <span
                                  className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                                  style={{
                                    backgroundColor: hasKey ? "var(--hm-lime)" : "var(--hm-surface-alt)",
                                    color: hasKey ? "var(--hm-card-ink)" : "var(--hm-muted)",
                                  }}
                                >
                                  {hasKey ? "Ready" : "No key"}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono truncate" style={{ color: "var(--hm-muted)" }}>
                                {activeModelId || "custom"}
                              </div>
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {hasStream && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--hm-border)" }}>
                                    Stream
                                  </span>
                                )}
                                {hasVision && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--hm-border)" }}>
                                    Vision
                                  </span>
                                )}
                                {hasImage && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--hm-border)" }}>
                                    Image
                                  </span>
                                )}
                                {activeModelMeta?.context && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full border font-mono" style={{ borderColor: "var(--hm-border)", color: "var(--hm-muted)" }}>
                                    {Math.round(activeModelMeta.context / 1000)}k ctx
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = { ...roles, worker: { providerId: prov.id, modelId: activeModelId } };
                                  setRoles(next);
                                  saveModelRoles(next);
                                  onToast?.(`Worker set to ${prov.name} (${activeModelId})`);
                                }}
                                className="flex-1 py-1 rounded-full text-[11px] font-medium border cursor-pointer"
                                style={{ borderColor: "var(--hm-border)" }}
                              >
                                Use as Worker
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = { ...roles, router: { providerId: prov.id, modelId: activeModelId } };
                                  setRoles(next);
                                  saveModelRoles(next);
                                  onToast?.(`Router set to ${prov.name} (${activeModelId})`);
                                }}
                                className="flex-1 py-1 rounded-full text-[11px] font-medium border cursor-pointer"
                                style={{ borderColor: "var(--hm-border)" }}
                              >
                                Use as Router
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
