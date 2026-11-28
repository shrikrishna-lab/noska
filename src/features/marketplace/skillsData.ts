/**
 * Structured catalog for the Noska Agent Skills & MCP Marketplace.
 * Maps Noska's built-in agents, templates, and integrations into the
 * MCP-Market editorial layout with categories, official brands, and hub sync targets.
 */

export type SkillCategoryId =
  | "all"
  | "productivity"
  | "security"
  | "data"
  | "developer"
  | "design"
  | "collaboration"
  | "api"
  | "learning";

export interface SkillCategoryMeta {
  id: SkillCategoryId;
  label: string;
  count: number;
  iconName: "star" | "shield" | "database" | "code" | "palette" | "users" | "terminal" | "book";
}

export interface OfficialSkillBrand {
  id: string;
  name: string;
  glyph: string;
  accent: string;
  category: SkillCategoryId;
  description: string;
}

export interface MarketplaceSkillItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: Exclude<SkillCategoryId, "all">;
  categoryLabel: string;
  badge?: "FEATURED" | "OFFICIAL" | "PREMIUM" | "NEW";
  priceLabel: string;
  stars: string;
  asciiGlyph: string;
  agentId?: string;
  templateId?: string;
  capabilities: string[];
}

export const SKILL_CATEGORIES: SkillCategoryMeta[] = [
  { id: "productivity", label: "Productivity & Workflow", count: 48, iconName: "star" },
  { id: "security", label: "Security & Testing", count: 24, iconName: "shield" },
  { id: "data", label: "Data Science & ML", count: 19, iconName: "database" },
  { id: "developer", label: "Developer Tools", count: 36, iconName: "code" },
  { id: "design", label: "Design Tools", count: 16, iconName: "palette" },
  { id: "collaboration", label: "Collaboration Tools", count: 22, iconName: "users" },
  { id: "api", label: "API Development", count: 18, iconName: "terminal" },
  { id: "learning", label: "Learning & Documentation", count: 27, iconName: "book" },
];

export const OFFICIAL_BRANDS: OfficialSkillBrand[] = [
  { id: "supabase", name: "Supabase", glyph: "⚡", accent: "#3ecf8e", category: "data", description: "Postgres, RLS audits & migrations" },
  { id: "github", name: "GitHub", glyph: "⌥", accent: "#1c1b18", category: "developer", description: "Issues, PR reviews & repo sync" },
  { id: "figma", name: "Figma", glyph: "◈", accent: "#a259ff", category: "design", description: "Design tokens & frame specs" },
  { id: "stripe", name: "Stripe", glyph: "◆", accent: "#635bff", category: "api", description: "Billing, checkout & webhooks" },
  { id: "slack", name: "Slack", glyph: "#", accent: "#e01e5a", category: "collaboration", description: "Channel summaries & action capture" },
  { id: "linear", name: "Linear", glyph: "◎", accent: "#5e6ad2", category: "productivity", description: "Sprint cycles & issue triage" },
  { id: "openai", name: "OpenAI", glyph: "✺", accent: "#10a37f", category: "data", description: "BYOK reasoning via ai-proxy" },
  { id: "anthropic", name: "Claude", glyph: "✳", accent: "#d97757", category: "productivity", description: "Long-context synthesis & writing" },
  { id: "posthog", name: "PostHog", glyph: "◔", accent: "#f54e00", category: "security", description: "Feature flags & funnel telemetry" },
];

export const MARKETPLACE_SKILLS: MarketplaceSkillItem[] = [
  {
    id: "skill-parallel-worker",
    slug: "parallel-task-worker",
    title: "Parallel Task Worker",
    description: "Breaks complex workspace goals into dependency-aware sub-tasks and tracks completion automatically.",
    category: "productivity",
    categoryLabel: "PRODUCTIVITY & WORKFLOW",
    badge: "FEATURED",
    priceLabel: "Free",
    stars: "4.2k",
    asciiGlyph: "[>=]",
    agentId: "a1",
    capabilities: ["Decompose projects into milestones", "Auto-assign priorities & due dates", "Sync live progress to Spaces"],
  },
  {
    id: "skill-codebase-inquirer",
    slug: "codebase-inquirer",
    title: "Codebase Inquirer",
    description: "Answers architecture and dependency questions by cross-referencing your docs, specs, and repo notes.",
    category: "learning",
    categoryLabel: "LEARNING & DOCUMENTATION",
    badge: "FEATURED",
    priceLabel: "Free",
    stars: "3.8k",
    asciiGlyph: "{?}",
    capabilities: ["Trace module relationships", "Cite exact file paths & symbols", "Generate onboarding briefs"],
  },
  {
    id: "skill-web-verifier",
    slug: "web-research-verification",
    title: "Automated Web Research",
    description: "Investigates technical topics, verifies sources, and compiles structured markdown briefs in Noska.",
    category: "developer",
    categoryLabel: "DEVELOPER TOOLS",
    badge: "OFFICIAL",
    priceLabel: "Free",
    stars: "3.5k",
    asciiGlyph: "<//>",
    capabilities: ["Synthesize cited briefs", "Extract structured comparison tables", "Flag stale or conflicting sources"],
  },
  {
    id: "skill-rls-auditor",
    slug: "postgres-rls-auditor",
    title: "Postgres RLS Auditor",
    description: "Audits Supabase tables for missing RLS policies, Clerk sub() enforcement, and least-privilege grants.",
    category: "security",
    categoryLabel: "SECURITY & TESTING",
    badge: "OFFICIAL",
    priceLabel: "Free",
    stars: "2.9k",
    asciiGlyph: "[##]",
    capabilities: ["Verify fn_current_sub() policies", "Check anon/PUBLIC revocations", "Generate UP + DOWN migration SQL"],
  },
  {
    id: "skill-advisory-council",
    slug: "advisory-council",
    title: "Advisory Council",
    description: "Convenes a panel of distinct expert personas to debate product decisions and return a crisp decision memo.",
    category: "collaboration",
    categoryLabel: "COLLABORATION TOOLS",
    badge: "FEATURED",
    priceLabel: "Free",
    stars: "2.7k",
    asciiGlyph: "(::)",
    capabilities: ["Multi-perspective trade-off analysis", "Risk & rollback checklist", "Exportable decision log"],
  },
  {
    id: "skill-market-research",
    slug: "market-research-report",
    title: "Market Research Report",
    description: "Turns a topic or competitor list into a structured sizing report with explicit assumptions and citations.",
    category: "data",
    categoryLabel: "DATA SCIENCE & ML",
    badge: "NEW",
    priceLabel: "Free",
    stars: "2.4k",
    asciiGlyph: "/\\/",
    capabilities: ["TAM/SAM/SOM breakdown", "Competitor feature matrix", "Executive 1-page summary"],
  },
  {
    id: "skill-pr-review",
    slug: "pr-review",
    title: "PR Review & Spec Check",
    description: "Reviews pull requests against your workspace specs, flags regressions, and posts structured checklists.",
    category: "developer",
    categoryLabel: "DEVELOPER TOOLS",
    badge: "OFFICIAL",
    priceLabel: "Free",
    stars: "3.1k",
    asciiGlyph: "+/-",
    capabilities: ["Diff-level risk scoring", "Test coverage gap check", "One-click task creation"],
  },
  {
    id: "skill-design-tokens",
    slug: "design-token-sync",
    title: "Design Token Sync",
    description: "Extracts Figma color, spacing, and typography tokens into clean Tailwind v4 & CSS variables.",
    category: "design",
    categoryLabel: "DESIGN TOOLS",
    badge: "NEW",
    priceLabel: "Free",
    stars: "1.9k",
    asciiGlyph: "[<>]",
    capabilities: ["Light/dark parity check", "WCAG contrast verification", "Zero-runtime CSS export"],
  },
  {
    id: "skill-api-contract",
    slug: "api-contract-tester",
    title: "API Contract Tester",
    description: "Validates REST & Edge Function endpoints against OpenAPI schemas with idempotent replay checks.",
    category: "api",
    categoryLabel: "API DEVELOPMENT",
    badge: "OFFICIAL",
    priceLabel: "Free",
    stars: "2.2k",
    asciiGlyph: "{->}",
    capabilities: ["Schema drift detection", "Auth & rate-limit assertions", "Generate curl & TS snippets"],
  },
  {
    id: "skill-fast-capture",
    slug: "fast-idea-capture",
    title: "Fast Idea Capture",
    description: "Turns raw voice notes, bugs, and scattered thoughts into clean categorized tasks without friction.",
    category: "productivity",
    categoryLabel: "PRODUCTIVITY & WORKFLOW",
    badge: "NEW",
    priceLabel: "Free",
    stars: "2.6k",
    asciiGlyph: ">>>",
    capabilities: ["Voice-to-task extraction", "Auto-tag by project", "Sync to Noska Spaces"],
  },
];

export const HUB_SYNC_CLIENTS = [
  { id: "noska-desktop", name: "Noska Desktop", status: "Synced", glyph: "◈" },
  { id: "claude", name: "Claude", status: "Synced", glyph: "✳" },
  { id: "cursor", name: "Cursor", status: "Synced", glyph: "▸" },
  { id: "mcp-gateway", name: "Docker MCP Gateway", status: "Ready", glyph: "⬡" },
];
