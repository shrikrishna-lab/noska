import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Code2,
  Database,
  Download,
  Palette,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Terminal,
  Users,
  X,
} from "lucide-react";
import {
  AsciiBlinkingCursor,
  AsciiHalftoneBackdrop,
  AsciiProgressBar,
  AsciiSpinner,
} from "./AsciiArt";
import {
  HUB_SYNC_CLIENTS,
  MARKETPLACE_SKILLS,
  OFFICIAL_BRANDS,
  SKILL_CATEGORIES,
  type MarketplaceSkillItem,
  type SkillCategoryId,
  type SkillCategoryMeta,
} from "./skillsData";

interface MarketplaceHubViewProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  installedIds: Set<string>;
  onInstallSkill: (skill: MarketplaceSkillItem) => void;
  onOpenIntegrations: () => void;
  onBrowseTemplates: () => void;
  onBrowseAgents: () => void;
  onToast?: (message: string) => void;
}

function CategoryIcon({ name }: { name: SkillCategoryMeta["iconName"] }) {
  switch (name) {
    case "star":
      return <Star size={14} />;
    case "shield":
      return <ShieldCheck size={14} />;
    case "database":
      return <Database size={14} />;
    case "code":
      return <Code2 size={14} />;
    case "palette":
      return <Palette size={14} />;
    case "users":
      return <Users size={14} />;
    case "terminal":
      return <Terminal size={14} />;
    case "book":
      return <BookOpen size={14} />;
  }
}

export default function MarketplaceHubView({
  searchQuery,
  onSearchChange,
  installedIds,
  onInstallSkill,
  onOpenIntegrations,
  onBrowseTemplates,
  onBrowseAgents,
  onToast,
}: MarketplaceHubViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<SkillCategoryId>("all");
  const [selectedHubSkillIdx, setSelectedHubSkillIdx] = useState(0);
  const [syncingHub, setSyncingHub] = useState(false);
  const [syncProgress, setSyncProgress] = useState(100);
  const [selectedSkillDetail, setSelectedSkillDetail] = useState<MarketplaceSkillItem | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Press `/` anywhere (outside inputs) to focus marketplace search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MARKETPLACE_SKILLS.filter((skill) => {
      if (selectedCategory !== "all" && skill.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        skill.title.toLowerCase().includes(q) ||
        skill.description.toLowerCase().includes(q) ||
        skill.categoryLabel.toLowerCase().includes(q) ||
        skill.slug.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, selectedCategory]);

  const featuredSkills = filteredSkills.slice(0, 6);
  const latestSkills = [...filteredSkills].reverse().slice(0, 6);
  const topSkills = filteredSkills.slice(0, 5);
  const hubSkill = MARKETPLACE_SKILLS[selectedHubSkillIdx % MARKETPLACE_SKILLS.length];

  const handleSyncHub = () => {
    if (syncingHub) return;
    setSyncingHub(true);
    setSyncProgress(18);
    let step = 18;
    const timer = window.setInterval(() => {
      step = Math.min(100, step + 22);
      setSyncProgress(step);
      if (step >= 100) {
        window.clearInterval(timer);
        setSyncingHub(false);
        onInstallSkill(hubSkill);
        onToast?.(`Synced "${hubSkill.slug}" across Noska Desktop & MCP clients.`);
      }
    }, 120);
  };

  return (
    <div className="space-y-12">
      {/* ══ 1. HERO WITH ASCII HALFTONE BACKDROP ══ */}
      <section className="relative overflow-hidden rounded-3xl border border-[#e8e4db] bg-[#f8f6f0] px-6 py-12 sm:px-12 sm:py-14 text-center">
        <AsciiHalftoneBackdrop />

        <div className="relative z-10 mx-auto max-w-2xl space-y-5">
          {/* Live Status Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[#e8e4db] bg-white px-3.5 py-1 text-[10px] font-mono font-medium tracking-wider text-[#706c64] shadow-2xs">
            <AsciiSpinner className="text-[#1c1b18]" />
            <span>{MARKETPLACE_SKILLS.length} CURATED SKILLS</span>
            <span className="text-[#d5cfc3]">|</span>
            <span>{installedIds.size} INSTALLED</span>
            <span className="text-[#d5cfc3]">|</span>
            <span>UPDATED JUST NOW</span>
          </div>

          {/* Editorial Serif Title + Blinking Cursor */}
          <h2 className="text-3xl sm:text-5xl font-normal font-serif tracking-tight text-[#1c1b18] leading-[1.08]">
            Discover The Best
            <br />
            Agent Skills
            <AsciiBlinkingCursor />
          </h2>

          <p className="mx-auto max-w-lg text-xs sm:text-sm leading-relaxed text-[#706c64]">
            The Agent Skills &amp; MCP marketplace for Noska — discover, install, and sync reusable capabilities,
            templates, and AI workflows directly into your workspace.
          </p>

          {/* Centered Search Bar */}
          <div className="mx-auto max-w-md pt-1">
            <div className="flex items-center gap-2 rounded-2xl border border-[#e8e4db] bg-white px-3.5 py-2.5 shadow-xs focus-within:border-[#1c1b18] transition">
              <Search size={15} className="shrink-0 text-[#8c887f]" />
              <input
                ref={searchRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search skills, MCP tools, workflows..."
                aria-label="Search agent skills"
                className="w-full bg-transparent text-xs text-[#1c1b18] placeholder:text-[#8c887f] outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="rounded-md p-0.5 text-[#8c887f] hover:text-[#1c1b18] cursor-pointer"
                >
                  <X size={13} />
                </button>
              ) : (
                <kbd className="rounded border border-[#e8e4db] bg-[#f8f6f0] px-1.5 py-0.5 font-mono text-[10px] text-[#8c887f]">
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`rounded-full border px-3 py-1 font-mono text-[10px] font-medium tracking-wide transition cursor-pointer ${
                selectedCategory === "all"
                  ? "border-[#1c1b18] bg-[#1c1b18] text-white"
                  : "border-[#e8e4db] bg-white text-[#706c64] hover:border-[#d5cfc3] hover:text-[#1c1b18]"
              }`}
            >
              ALL
            </button>
            {SKILL_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(active ? "all" : cat.id)}
                  className={`rounded-full border px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-wide transition cursor-pointer ${
                    active
                      ? "border-[#1c1b18] bg-[#1c1b18] text-white"
                      : "border-[#e8e4db] bg-white text-[#706c64] hover:border-[#d5cfc3] hover:text-[#1c1b18]"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══ 2. OFFICIAL SKILLS BRAND STRIP ══ */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-normal font-serif text-[#1c1b18]">Official Skills</h3>
          <button
            type="button"
            onClick={onOpenIntegrations}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#706c64] hover:text-[#1c1b18] transition cursor-pointer"
          >
            Manage connections <ArrowRight size={12} />
          </button>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-thin">
          {OFFICIAL_BRANDS.map((brand) => {
            const active = selectedCategory === brand.category && searchQuery.toLowerCase() === brand.name.toLowerCase();
            return (
              <button
                key={brand.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(brand.category);
                  onToast?.(`${brand.name}: ${brand.description}`);
                }}
                className={`group flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                  active
                    ? "border-[#1c1b18] bg-[#ede8df] text-[#1c1b18]"
                    : "border-[#e8e4db] bg-white text-[#1c1b18] hover:bg-[#f8f6f0] hover:border-[#d5cfc3]"
                }`}
              >
                <span
                  className="grid h-5 w-5 place-items-center rounded-md text-[11px] font-mono font-bold text-white"
                  style={{ backgroundColor: brand.accent }}
                >
                  {brand.glyph}
                </span>
                <span>{brand.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ══ 3. FEATURED AGENT SKILLS (3-COL WITH DOTTED TOP ACCENT) ══ */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-normal font-serif text-[#1c1b18]">Featured Agent Skills</h3>
          <button
            type="button"
            onClick={onBrowseAgents}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e8e4db] bg-white px-3 py-1 text-xs font-medium text-[#706c64] hover:text-[#1c1b18] hover:border-[#d5cfc3] transition cursor-pointer"
          >
            View All Agents <ArrowRight size={12} />
          </button>
        </div>

        {featuredSkills.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#e8e4db] bg-[#f8f6f0] p-8 text-center text-xs text-[#706c64]">
            No skills match your current filter.{" "}
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                onSearchChange("");
              }}
              className="font-semibold text-[#1c1b18] underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {featuredSkills.map((skill) => {
              const installed = installedIds.has(skill.id);
              return (
                <div
                  key={skill.id}
                  onClick={() => setSelectedSkillDetail(skill)}
                  className="group relative flex flex-col justify-between rounded-2xl border border-[#e8e4db] bg-white p-5 transition hover:border-[#1c1b18]/30 hover:shadow-sm cursor-pointer"
                >
                  {/* Dotted top editorial accent rule */}
                  <div className="absolute inset-x-4 top-2 border-t border-dotted border-[#d5cfc3]/70" />

                  <div className="pt-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[#e8e4db] bg-[#f8f6f0] font-mono text-[11px] font-semibold text-[#1c1b18] group-hover:bg-[#E3CFB3]/50 transition">
                          {skill.asciiGlyph}
                        </span>
                        <h4 className="truncate text-sm font-semibold text-[#1c1b18]">{skill.title}</h4>
                      </div>
                      <ArrowUpRight
                        size={14}
                        className="shrink-0 text-[#8c887f] group-hover:text-[#1c1b18] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition"
                      />
                    </div>

                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#706c64]">
                      {skill.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-[#f0ece3]">
                    <span className="rounded-full bg-[#1c1b18] px-2.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-white">
                      {skill.badge ?? "SKILL"}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInstallSkill(skill);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                        installed
                          ? "border-emerald-600/30 bg-emerald-50 text-emerald-700"
                          : "border-[#e8e4db] bg-[#f8f6f0] text-[#1c1b18] hover:bg-[#1c1b18] hover:text-white"
                      }`}
                    >
                      {installed ? (
                        <>
                          <Check size={11} /> Installed
                        </>
                      ) : (
                        <>Install · {skill.priceLabel}</>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ══ 4. BROWSE BY CATEGORY (4-COL GRID) ══ */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-normal font-serif text-[#1c1b18]">Browse by Category</h3>
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e8e4db] bg-white px-3 py-1 text-xs font-medium text-[#706c64] hover:text-[#1c1b18] transition cursor-pointer"
          >
            All Categories <ArrowRight size={12} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {SKILL_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(active ? "all" : cat.id)}
                className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                  active
                    ? "border-[#1c1b18] bg-[#ede8df]"
                    : "border-[#e8e4db] bg-white hover:bg-[#f8f6f0] hover:border-[#d5cfc3]"
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1c1b18]">
                  <span className="text-[#706c64]">
                    <CategoryIcon name={cat.iconName} />
                  </span>
                  <span className="truncate">{cat.label}</span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-normal font-serif text-[#1c1b18]">{cat.count}</span>
                  <span className="text-[11px] text-[#8c887f]">skills</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ══ 5. TOP AGENT SKILLS (RANKED LEADERBOARD) ══ */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-normal font-serif text-[#1c1b18]">Top Agent Skills</h3>
          <button
            type="button"
            onClick={onBrowseTemplates}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e8e4db] bg-white px-3 py-1 text-xs font-medium text-[#706c64] hover:text-[#1c1b18] transition cursor-pointer"
          >
            Browse Templates <ArrowRight size={12} />
          </button>
        </div>

        <div className="divide-y divide-[#e8e4db] overflow-hidden rounded-2xl border border-[#e8e4db] bg-white">
          {topSkills.map((skill, idx) => {
            const installed = installedIds.has(skill.id);
            return (
              <div
                key={skill.id}
                onClick={() => setSelectedSkillDetail(skill)}
                className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#f8f6f0] transition cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-6 shrink-0 font-mono text-xs text-[#8c887f]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#e8e4db] bg-[#f8f6f0] font-mono text-[10px] font-bold text-[#1c1b18]">
                    {skill.asciiGlyph}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[#1c1b18]">{skill.title}</div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="hidden sm:inline-block rounded-full border border-[#e8e4db] bg-[#f8f6f0] px-2.5 py-0.5 font-mono text-[9px] font-medium text-[#706c64]">
                    {skill.categoryLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-[#706c64]">
                    <Star size={11} className="text-amber-600" />
                    {skill.stars}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onInstallSkill(skill);
                    }}
                    className="rounded-lg border border-[#e8e4db] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1c1b18] hover:bg-[#1c1b18] hover:text-white transition cursor-pointer"
                  >
                    {installed ? "Added ✓" : "Install"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ══ 6. LATEST AGENT SKILLS ══ */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-normal font-serif text-[#1c1b18]">Latest Agent Skills</h3>
          <span className="font-mono text-[10px] text-[#8c887f]">SYNCED WITH WORKSPACE</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {latestSkills.map((skill) => (
            <div
              key={`latest-${skill.id}`}
              onClick={() => setSelectedSkillDetail(skill)}
              className="group relative flex flex-col justify-between rounded-2xl border border-[#e8e4db] bg-white p-5 transition hover:border-[#1c1b18]/30 cursor-pointer"
            >
              <div className="absolute inset-x-4 top-2 border-t border-dotted border-[#d5cfc3]/70" />
              <div className="pt-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#e8e4db] bg-[#f8f6f0] font-mono text-[10px] text-[#1c1b18]">
                      {skill.asciiGlyph}
                    </span>
                    <h4 className="truncate text-sm font-semibold text-[#1c1b18]">{skill.title}</h4>
                  </div>
                  <ArrowUpRight size={13} className="shrink-0 text-[#8c887f] group-hover:text-[#1c1b18] transition" />
                </div>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#706c64]">{skill.description}</p>
              </div>

              <div className="mt-4 flex items-center justify-between pt-3 border-t border-[#f0ece3]">
                <span className="rounded-full border border-[#e8e4db] bg-[#f8f6f0] px-2.5 py-0.5 font-mono text-[9px] text-[#706c64]">
                  {skill.categoryLabel}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#706c64]">
                  <Star size={10} /> {skill.stars}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ══ 7. NOSKA MARKET HUB (LIVE ASCII SYNC CARD) ══ */}
      <section className="rounded-3xl border border-[#e8e4db] bg-[#f8f6f0] p-7 sm:p-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8c887f]">
              NOSKA MARKET HUB
            </span>
            <h3 className="text-3xl font-normal font-serif leading-tight text-[#1c1b18]">
              Manage All Your Skills in One Place
            </h3>
            <p className="max-w-md text-xs sm:text-sm leading-relaxed text-[#706c64]">
              Install, update, and sync Agent Skills across Noska Desktop, Claude, Cursor, and your local Docker MCP
              Gateway with a single click.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleSyncHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1c1b18] px-4 py-2 text-xs font-semibold text-white hover:bg-[#33312c] transition cursor-pointer"
              >
                <Sparkles size={13} /> {syncingHub ? "Syncing..." : "Sync Skill Now"}
              </button>
              <button
                type="button"
                onClick={onOpenIntegrations}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#e8e4db] bg-white px-4 py-2 text-xs font-medium text-[#1c1b18] hover:bg-[#ede8df] transition cursor-pointer"
              >
                Open Integrations
              </button>
            </div>
          </div>

          {/* Right Live Sync Terminal Card */}
          <div className="rounded-2xl border border-[#e8e4db] bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0ece3] pb-3.5">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg border border-[#e8e4db] bg-[#f8f6f0] font-mono text-[11px] font-bold text-[#1c1b18]">
                  {hubSkill.asciiGlyph}
                </span>
                <select
                  aria-label="Select skill to sync"
                  value={selectedHubSkillIdx}
                  onChange={(e) => setSelectedHubSkillIdx(Number(e.target.value))}
                  className="rounded-lg border border-[#e8e4db] bg-[#f8f6f0] px-2 py-1 font-mono text-xs font-semibold text-[#1c1b18] outline-none cursor-pointer"
                >
                  {MARKETPLACE_SKILLS.slice(0, 5).map((s, i) => (
                    <option key={s.id} value={i}>
                      {s.slug}
                    </option>
                  ))}
                </select>
                <span className="rounded border border-[#e8e4db] bg-[#f8f6f0] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#1c1b18]">
                  {syncingHub ? "SYNCING" : "SYNCED"}
                </span>
              </div>

              <button
                type="button"
                onClick={handleSyncHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1c1b18] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#33312c] transition cursor-pointer"
              >
                <Download size={12} /> Install
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8c887f]">
                SYNC WITH THE NOSKA MARKET HUB
              </span>
              <AsciiProgressBar percent={syncProgress} />
            </div>

            <div className="space-y-2">
              {HUB_SYNC_CLIENTS.map((client) => (
                <div
                  key={client.id}
                  className="flex items-center justify-between rounded-xl border border-[#e8e4db] bg-[#f8f6f0]/60 px-3.5 py-2"
                >
                  <div className="flex items-center gap-2.5 text-xs font-medium text-[#1c1b18]">
                    <span className="font-mono text-sm text-[#706c64]">{client.glyph}</span>
                    <span>{client.name}</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#706c64]">
                    {syncingHub ? (
                      <AsciiSpinner className="text-[#1c1b18]" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                    )}
                    <span>{syncingHub ? "Syncing" : client.status}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Quick Skill Detail Drawer/Modal */}
      {selectedSkillDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-xs"
          onClick={() => setSelectedSkillDetail(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-[#e8e4db] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] font-mono text-xs font-bold text-[#1c1b18]">
                  {selectedSkillDetail.asciiGlyph}
                </span>
                <div>
                  <h4 className="text-lg font-normal font-serif text-[#1c1b18]">{selectedSkillDetail.title}</h4>
                  <span className="font-mono text-[10px] text-[#8c887f]">{selectedSkillDetail.categoryLabel}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSkillDetail(null)}
                aria-label="Close skill details"
                className="rounded-lg p-1 text-[#8c887f] hover:bg-[#f8f6f0] hover:text-[#1c1b18] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[#706c64]">{selectedSkillDetail.description}</p>

            <div className="rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] p-4 space-y-2">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8c887f]">
                Capabilities
              </div>
              {selectedSkillDetail.capabilities.map((cap, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-[#1c1b18]">
                  <span className="font-mono text-[#706c64]">+</span>
                  <span>{cap}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedSkillDetail(null)}
                className="rounded-xl border border-[#e8e4db] bg-white px-4 py-2 text-xs font-medium text-[#706c64] hover:text-[#1c1b18] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onInstallSkill(selectedSkillDetail);
                  setSelectedSkillDetail(null);
                }}
                className="rounded-xl bg-[#1c1b18] px-4 py-2 text-xs font-semibold text-white hover:bg-[#33312c] cursor-pointer"
              >
                {installedIds.has(selectedSkillDetail.id) ? "Installed ✓" : "Install to Workspace"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
