import { uid, now, textToBlocks } from "../../utils/helpers";
import type { OnboardingFormData, OnboardingPagePreview } from "../types";

const STORAGE_KEY = "noska_onboarding";

// Persisted shape is whatever the reducer's state object looks like at
// save time (see OnboardingContext.tsx) — kept loose here since this
// service only round-trips it through localStorage/JSON without reading
// individual fields itself.
type PersistedOnboardingState = Record<string, unknown>;

export function saveOnboardingState(state: PersistedOnboardingState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn("onboardingService: failed to save state", e);
  }
}

export function loadOnboardingState(): PersistedOnboardingState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.warn("onboardingService: failed to load state", e);
    return null;
  }
}

export function clearOnboardingState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {}
}

interface BasePageFields {
  favorite: false;
  trashed: false;
  tags: never[];
  parentId: null;
  createdAt: string;
  updatedAt: string;
  lineage: { action: string; timestamp: string; detail: string }[];
}

function basePage(): BasePageFields {
  // Real bug, fixed: this never set createdAt/updatedAt, so every
  // onboarding starter page (including the "Getting Started" default)
  // had no real timestamp. timeAgo() (src/utils/helpers.ts) fell back to
  // the Unix epoch for a missing value, showing "~20640d ago" on a page
  // that was created seconds earlier — visible to every new user
  // immediately after onboarding finishes.
  const timestamp = now();
  return {
    favorite: false,
    trashed: false,
    tags: [],
    parentId: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    lineage: [{ action: "created", timestamp, detail: "Starter page from onboarding" }]
  };
}

// Starter content for each template offered in the "Start with a template"
// step. Ids match TEMPLATES in ../data.js.
const TEMPLATE_CONTENT = {
  "empty": { title: "Untitled", icon: "📄", blocks: "" },
  "getting-started": {
    title: "Getting Started",
    icon: "✦",
    blocks: `# Getting Started

Welcome to Noska! Here is your workspace quick-start guide.

- Type \`/\` anywhere to insert blocks, tables, callouts, or embeds
- Press \`Ctrl+K\` to open the command palette or jump to any page
- Link related notes with \`[[Page Title]]\` to grow your Thought Graph

## First Week Checklist

- [ ] Name your workspace and invite teammates
- [ ] Add your BYOK AI key in Settings → AI
- [ ] Switch any page to **Canvas** or **Graph** view
- [ ] Pin your favorite widgets to Home
`
  },
  "project": {
    title: "Project Tracker",
    icon: "📋",
    blocks: `# Project Tracker

## Overview
- **Owner:** @you
- **Status:** In Progress
- **Target Launch:** End of Sprint

## Goals & Deliverables
- [ ] Define core scope and success metrics
- [ ] Complete design review and technical spec
- [ ] Ship preview build and run QA checklist

## Milestones
1. **Discovery & Architecture** — Complete
2. **Core Implementation** — Active
3. **Preview & Launch** — Upcoming

## Risks & Blockers
- Track dependencies and owners here so nothing slips.
`
  },
  "notes": {
    title: "Meeting Notes",
    icon: "📝",
    blocks: `# Meeting Notes

## Context
- **Date:** Today
- **Attendees:** Team
- **Facilitator:** @you

## Agenda
1. Quick wins & blockers
2. Key decisions needed today
3. Next sprint priorities

## Decisions Made
- Record final agreements clearly with rationale.

## Action Items
- [ ] Follow up on open questions
- [ ] Share summary with stakeholders
`
  },
  "wiki": {
    title: "Team Wiki",
    icon: "📚",
    blocks: `# Team Wiki

Central source of truth for how our team works, ships, and communicates.

## Handbook & Rituals
- **Async Updates:** Post weekly progress every Friday
- **Decision Logs:** Document major technical & product calls
- **Onboarding:** New hires start with [[Getting Started]]

## Team Directory
- **Engineering:** Architecture, CI/CD, and release playbooks
- **Design:** Tokens, components, and critique cadence
- **Product:** Roadmap, customer feedback, and specs
`
  },
  "roadmap": {
    title: "Product Roadmap",
    icon: "🗺️",
    blocks: `# Product Roadmap

## Now (Current Quarter)
- [ ] Core reliability & speed improvements
- [ ] Customer-requested workflow polish

## Next (Upcoming)
- [ ] Deeper integrations & MCP automations
- [ ] Team collaboration & permissions

## Later (Exploring)
- [ ] Offline-first mobile & desktop parity
- [ ] Advanced analytics & reporting
`
  },
  "second-brain": {
    title: "Personal OS & Second Brain",
    icon: "🧠",
    blocks: `# Personal OS & Second Brain

Structured around **Projects, Areas, Resources, and Archive (PARA)**.

## Active Projects
- [ ] Current top priority this week
- [ ] Secondary focus

## Daily & Weekly Rituals
- [ ] Morning capture in Daily Journal
- [ ] Friday 15-minute inbox zero & review

## Reading & Ideas Inbox
- Capture articles, quotes, and atomic notes here, then link them with \`[[Topic]]\`.
`
  },
  "sprint-board": {
    title: "Sprint & Issue Tracker",
    icon: "🐛",
    blocks: `# Sprint & Issue Tracker

## Sprint Goal
Ship high-impact fixes with zero regressions.

## Triage & Backlog
- [ ] [P1] Investigate high-priority user report
- [ ] [P2] Improve test coverage on critical path

## In Progress
- [ ] Active feature branch in review

## Release Gate
- [ ] \`tsc --noEmit\` clean
- [ ] Preview channel QA verified
`
  },
  "research-vault": {
    title: "Reading & Research Vault",
    icon: "🎓",
    blocks: `# Reading & Research Vault

## Active Reading Queue
- [ ] Paper / Book 1 — Core thesis & notes
- [ ] Paper / Book 2 — Key takeaways

## Synthesis & Takeaways
- Summarize insights in your own words and link related concepts with \`[[Concept]]\`.

## Open Questions
- List hypotheses to test or follow up on.
`
  },
  "startup-os": {
    title: "Startup Operating System",
    icon: "💼",
    blocks: `# Startup Operating System

## Company OKRs (This Quarter)
- **Objective 1:** Nail core product retention
- **Objective 2:** Grow organic referrals & community

## Weekly Operating Metrics
- **Active Workspaces:** Track weekly growth
- **Activation Rate:** Onboarding completion %
- **Support Response Time:** < 24h

## Weekly All-Hands Agenda
1. Wins & customer stories
2. Metric review
3. Top 3 priorities for next week
`
  }
};

export function starterPageForTemplate(templateId: string) {
  const t = TEMPLATE_CONTENT[templateId as keyof typeof TEMPLATE_CONTENT] || TEMPLATE_CONTENT["getting-started"];
  return { ...basePage(), id: uid(), title: t.title, icon: t.icon, blocks: textToBlocks(t.blocks) };
}

interface StarterPage {
  id: string;
  title: string;
  icon: string;
}

interface PageTreeNode {
  id: string;
  title?: string;
  icon?: string;
  children: PageTreeNode[];
}

export function createPageTree(starterPagesArray: StarterPage[]): PageTreeNode {
  const root: PageTreeNode = { id: "root", children: [] };
  for (const page of starterPagesArray) {
    root.children.push({ id: page.id, title: page.title, icon: page.icon, children: [] });
  }
  return root;
}

/**
 * Lightweight preview of what handleFinalize (src/App.jsx) will actually
 * create, so the live sidebar preview shown during onboarding never drifts
 * from the real result. Returns just { title, icon } pairs — cheap to
 * recompute on every keystroke/selection, no ids/blocks needed for display.
 */
export function previewPagesFor(form: OnboardingFormData): OnboardingPagePreview[] {
  const out: OnboardingPagePreview[] = [];
  if (form.template) {
    const t = TEMPLATE_CONTENT[form.template as keyof typeof TEMPLATE_CONTENT] || TEMPLATE_CONTENT["getting-started"];
    out.push({ title: t.title, icon: t.icon });
  } else {
    out.push({ title: "Getting Started", icon: "✦" });
  }
  // Pages staged in the "Bring your notes" import step show up live too.
  for (const p of form.importedPages || []) {
    if (p?.title) out.push({ title: p.title, icon: p.icon || "📝" });
  }
  return out;
}
