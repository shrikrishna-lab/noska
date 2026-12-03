/**
 * Integration Provider Registry
 *
 * Central registry of all external connection providers. Defines capabilities,
 * permission scopes translated to readable descriptions, categories, and icons.
 */

import type { IntegrationProviderDefinition, ProviderCategory } from "./types";

// status guide: "live" = connectable through the connector-gateway catalog
// (the `connectors` table must have a row with working OAuth/token config);
// "coming_soon" = defined here but not yet seeded in the gateway catalog, so
// Connect would fail server-side.
const PROVIDERS: IntegrationProviderDefinition[] = [
  {
    id: "github",
    slug: "github",
    name: "GitHub",
    description: "Link pull requests, issues, commits, releases, and browse repositories directly within Noska pages.",
    category: "Engineering",
    icon: "github",
    brandColor: "#24292e",
    aliases: ["git", "code", "repo", "pr", "pull request", "issue", "commit", "copilot"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: true,
      webhooks: true,
      syncedDatabase: true,
      connectedProperties: true,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "Repository metadata and contents",
      "Pull requests, review comments, and statuses",
      "Issues, labels, and milestones",
      "Commit logs and branch references",
      "Release tags and changelogs",
    ],
    detailedScopes: [
      { key: "repo", label: "Repositories", description: "Read access to public and private code repositories", category: "read" },
      { key: "read:org", label: "Organizations", description: "Read organization team membership and profile data", category: "read" },
    ],
    status: "live",
    websiteUrl: "https://github.com",
    docsUrl: "https://docs.github.com/en/rest",
  },
  {
    id: "jira",
    slug: "jira",
    name: "Jira",
    description: "Embed Jira issues, track sprint progress, and mention tickets seamlessly across your workspace.",
    category: "Project Management",
    icon: "jira",
    brandColor: "#0052CC",
    aliases: ["atlassian", "ticket", "issue", "sprint", "epic", "story", "board"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: true,
      webhooks: true,
      syncedDatabase: true,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "Projects, boards, and sprint schedules",
      "Issues, epics, stories, and task states",
      "Issue comments and worklog updates",
    ],
    // Live: official Atlassian Rovo MCP (https://mcp.atlassian.com/v2/mcp),
    // OAuth login via dynamic client registration — no setup needed.
    status: "live",
    websiteUrl: "https://www.atlassian.com/software/jira",
  },
  {
    id: "gitlab",
    slug: "gitlab",
    name: "GitLab",
    description: "Preview merge requests, issues, pipelines, and repository files from GitLab.com and self-hosted instances.",
    category: "Engineering",
    icon: "gitlab",
    brandColor: "#FC6D26",
    aliases: ["git", "mr", "merge request", "pipeline", "ci", "code"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: false,
      webhooks: true,
      syncedDatabase: false,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "Projects and repository contents",
      "Merge requests and pipeline statuses",
      "Issues and milestone trackers",
    ],
    // Live: official GitLab MCP (https://gitlab.com/api/v4/mcp),
    // OAuth login via dynamic client registration — no setup needed.
    status: "live",
    websiteUrl: "https://gitlab.com",
  },
  {
    id: "slack",
    slug: "slack",
    name: "Slack",
    description: "Mention channels, preview message threads, and send notifications directly from Noska.",
    category: "Communication",
    icon: "slack",
    brandColor: "#4A154B",
    aliases: ["chat", "channel", "message", "thread", "dm", "workspace"],
    capabilities: {
      oauth: true,
      token: false,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: true,
      webhooks: true,
      syncedDatabase: false,
    },
    authModes: ["oauth"],
    permissions: [
      "Channel and message read access",
      "Send messages to selected channels",
      "User profile information",
    ],
    status: "live",
    websiteUrl: "https://slack.com",
  },
  {
    id: "linear",
    slug: "linear",
    name: "Linear",
    description: "Sync issues, cycles, projects, and roadmap milestones with high-speed interactive previews.",
    category: "Project Management",
    icon: "linear",
    brandColor: "#5E6AD2",
    aliases: ["issue", "cycle", "project", "roadmap", "ticket", "triage"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: true,
      webhooks: true,
      syncedDatabase: true,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "Issues, comments, and triage states",
      "Projects, cycles, and initiatives",
      "Team rosters and workflow states",
    ],
    // Live: gateway catalog row `linear` serves the official hosted MCP
    // server (https://mcp.linear.app/mcp) with token + OAuth DCR login.
    status: "live",
    websiteUrl: "https://linear.app",
  },
  {
    id: "figma",
    slug: "figma",
    name: "Figma",
    description: "Embed live interactive design files, specific frames, and FigJam boards in your documentation.",
    category: "Design",
    icon: "figma",
    brandColor: "#F24E1E",
    aliases: ["design", "frame", "mockup", "ui", "ux", "figjam", "vector", "prototype"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: false,
      webhooks: true,
      syncedDatabase: false,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "File metadata and frame previews",
      "Comments and design team libraries",
    ],
    // Live: official Figma remote MCP (https://mcp.figma.com/mcp),
    // OAuth login via dynamic client registration — no setup needed.
    status: "live",
    websiteUrl: "https://figma.com",
  },
  {
    id: "google-drive",
    slug: "google-drive",
    name: "Google Drive",
    description: "Browse, preview, and embed Google Docs, Sheets, Slides, and Drive folder items.",
    category: "File Management",
    icon: "google-drive",
    brandColor: "#4285F4",
    aliases: ["google", "docs", "sheets", "slides", "drive", "files", "folder", "gdrive"],
    capabilities: {
      oauth: true,
      token: false,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: true,
      webhooks: false,
      syncedDatabase: false,
    },
    authModes: ["oauth"],
    permissions: [
      "View metadata and content of Google Drive files",
      "Read Google Docs, Sheets, and Slides",
    ],
    status: "live",
    websiteUrl: "https://drive.google.com",
  },
  {
    id: "google-sheets",
    slug: "google-sheets",
    name: "Google Sheets",
    description: "Read, write, and append rows in Google Sheets spreadsheets without leaving Noska.",
    category: "File Management",
    icon: "google-sheets",
    brandColor: "#0F9D58",
    aliases: ["google", "sheets", "spreadsheet", "cells", "rows", "tabs", "gsheets"],
    capabilities: {
      oauth: true,
      token: false,
      multiAccount: true,
      linkPreview: true,
      linkMention: false,
      search: true,
      actions: true,
      webhooks: false,
      syncedDatabase: false,
    },
    authModes: ["oauth"],
    permissions: [
      "View and edit spreadsheet contents",
      "Spreadsheet metadata and sheet structure",
    ],
    // Live: official Sheets MCP (https://sheetsmcp.googleapis.com/mcp/v1),
    // same "Noska Auth" GCP OAuth client as Gmail/Calendar/Drive.
    status: "live",
    websiteUrl: "https://www.google.com/sheets/about/",
  },
  {
    id: "asana",
    slug: "asana",
    name: "Asana",
    description: "Keep tasks, projects, portfolios, and due dates synced directly inside your workspace notes.",
    category: "Project Management",
    icon: "asana",
    brandColor: "#F06A6A",
    aliases: ["task", "project", "portfolio", "due date", "workflow"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: true,
      webhooks: true,
      syncedDatabase: true,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "Projects, tasks, and subtasks",
      "Assignees and due date milestones",
    ],
    status: "coming_soon",
    comingSoonReason: "Asana OAuth app credentials not yet configured — coming soon",
    websiteUrl: "https://asana.com",
  },
  {
    id: "discord",
    slug: "discord",
    name: "Discord",
    description: "Link server channels, voice lounges, and stream live community updates to your documentation.",
    category: "Communication",
    icon: "discord",
    brandColor: "#5865F2",
    aliases: ["server", "community", "bot", "channel", "voice"],
    capabilities: {
      oauth: true,
      token: false,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: false,
      actions: true,
      webhooks: true,
      syncedDatabase: false,
    },
    authModes: ["oauth"],
    permissions: [
      "Server channel list and permissions",
      "Send messages and bot integrations",
    ],
    status: "coming_soon",
    comingSoonReason: "Discord MCP/bot integration & OAuth credentials not yet configured — coming soon",
    websiteUrl: "https://discord.com",
  },
  {
    id: "trello",
    slug: "trello",
    name: "Trello",
    description: "Embed interactive Kanban cards, boards, and checklists with instant status updates.",
    category: "Project Management",
    icon: "trello",
    brandColor: "#0079BF",
    aliases: ["board", "card", "kanban", "list", "checklist"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: true,
      webhooks: true,
      syncedDatabase: false,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "Boards, lists, and cards",
      "Card members and checklists",
    ],
    status: "coming_soon",
    comingSoonReason: "Needs Trello OAuth 1.0a support — coming soon",
    websiteUrl: "https://trello.com",
  },
  {
    id: "dropbox",
    slug: "dropbox",
    name: "Dropbox",
    description: "Link and preview cloud assets, paper documents, and team shared folders.",
    category: "File Management",
    icon: "dropbox",
    brandColor: "#0061FF",
    aliases: ["files", "storage", "cloud", "paper", "sync"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: false,
      webhooks: false,
      syncedDatabase: false,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "Read file metadata and previews",
      "Account team folder references",
    ],
    status: "coming_soon",
    comingSoonReason: "Dropbox OAuth app credentials not yet configured — coming soon",
    websiteUrl: "https://dropbox.com",
  },
  {
    id: "zendesk",
    slug: "zendesk",
    name: "Zendesk",
    description: "Reference support tickets, customer satisfaction ratings, and knowledge base articles.",
    category: "Productivity",
    icon: "zendesk",
    brandColor: "#03363D",
    aliases: ["support", "ticket", "helpdesk", "customer", "kb", "article"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: true,
      webhooks: true,
      syncedDatabase: false,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "Tickets, comments, and priority metrics",
      "Requester and agent assignments",
    ],
    status: "coming_soon",
    comingSoonReason: "Per-subdomain Zendesk OAuth app not yet configured — coming soon",
    websiteUrl: "https://zendesk.com",
  },
  {
    id: "confluence",
    slug: "confluence",
    name: "Confluence",
    description: "Search spaces, read pages, and reference Confluence Cloud docs directly in your notes.",
    category: "Productivity",
    icon: "confluence",
    brandColor: "#172B4D",
    aliases: ["wiki", "docs", "documentation", "page", "space", "atlassian", "knowledge", "confluence"],
    capabilities: {
      oauth: true,
      token: false,
      multiAccount: true,
      linkPreview: true,
      linkMention: true,
      search: true,
      actions: true,
      webhooks: false,
      syncedDatabase: false,
    },
    authModes: ["oauth"],
    permissions: [
      "Space and page read access",
      "Page content and comments",
      "Search across your Confluence site",
    ],
    // Live: official Atlassian Rovo MCP (https://mcp.atlassian.com/v2/mcp),
    // OAuth login via dynamic client registration — no setup needed.
    status: "live",
    websiteUrl: "https://www.atlassian.com/software/confluence",
  },
  {
    id: "vercel",
    slug: "vercel",
    name: "Vercel",
    description: "Inspect Vercel projects, deployments, and settings without leaving Noska.",
    category: "Engineering",
    icon: "vercel",
    brandColor: "#000000",
    aliases: ["deploy", "deployment", "hosting", "preview", "project", "domain", "vercel"],
    capabilities: {
      oauth: true,
      token: false,
      multiAccount: true,
      linkPreview: true,
      linkMention: false,
      search: true,
      actions: true,
      webhooks: false,
      syncedDatabase: false,
    },
    authModes: ["oauth"],
    permissions: [
      "Project and deployment metadata",
      "Deployment status and logs",
    ],
    // Live: official Vercel MCP (https://mcp.vercel.com),
    // OAuth login via dynamic client registration — no setup needed.
    status: "live",
    websiteUrl: "https://vercel.com",
  },
  {
    id: "sentry",
    slug: "sentry",
    name: "Sentry",
    description: "Search Sentry errors, triage issues, and link stack traces from your workspace.",
    category: "Engineering",
    icon: "sentry",
    brandColor: "#362D59",
    aliases: ["error", "exception", "bug", "crash", "monitoring", "issue", "stacktrace", "performance", "sentry"],
    capabilities: {
      oauth: true,
      token: false,
      multiAccount: true,
      linkPreview: true,
      linkMention: false,
      search: true,
      actions: false,
      webhooks: false,
      syncedDatabase: false,
    },
    authModes: ["oauth"],
    permissions: [
      "Organization, project, and issue read access",
      "Error events and stack traces",
    ],
    // Live: official Sentry MCP (https://mcp.sentry.dev/mcp),
    // OAuth login via dynamic client registration — no setup needed.
    status: "live",
    websiteUrl: "https://sentry.io",
  },
  {
    id: "higgsfield",
    slug: "higgsfield",
    name: "Higgsfield",
    description: "AI image & video generation, Soul characters, and status polling via Higgsfield's official MCP server (plan credits) or BYOK REST API (prepaid USD).",
    category: "Design",
    icon: "higgsfield",
    brandColor: "#111110",
    aliases: ["video", "image", "ai video", "kling", "seedance", "ltx", "soul", "veo", "flux", "storyboard", "higgsfield", "byok"],
    capabilities: {
      oauth: true,
      token: true,
      multiAccount: false,
      linkPreview: false,
      linkMention: false,
      search: false,
      actions: true,
      webhooks: false,
      syncedDatabase: false,
    },
    authModes: ["oauth", "token"],
    permissions: [
      "Generate images, videos, and Soul characters via Higgsfield MCP (billed to your Higgsfield plan credits)",
      "Submit, poll, finalize, and cancel BYOK REST video jobs using your own API key (billed to prepaid USD balance)",
      "Store generated MP4/MOV previews and finalized clips in your Noska media storage",
    ],
    status: "live",
    websiteUrl: "https://higgsfield.ai",
  },
  {
    id: "wispr-flow",
    slug: "wispr-flow",
    name: "Wispr Flow",
    description: "Read Wispr Notetaker meetings, transcripts, summaries, tasks, Scratchpad notes, and calendar events via Wispr's official MCP server (included in Wispr Free; requires Notetaker and SSO sign-in).",
    category: "Productivity",
    icon: "wispr",
    brandColor: "#111110",
    aliases: ["wispr", "wispr flow", "notetaker", "meeting notes", "transcript", "voice", "scratchpad"],
    capabilities: {
      oauth: true,
      token: false,
      multiAccount: false,
      linkPreview: false,
      linkMention: false,
      search: true,
      actions: true,
      webhooks: false,
      syncedDatabase: false,
    },
    authModes: ["oauth"],
    permissions: [
      "Read Wispr Notetaker meetings, summaries, attendees, and bounded transcripts",
      "Read upcoming calendar events, pre-reads, and recurring meeting series",
      "Read Scratchpad notes and Notetaker tasks",
    ],
    status: "live",
    websiteUrl: "https://wisprflow.ai",
  },
];

export const CATEGORIES: ProviderCategory[] = [
  "Engineering",
  "Project Management",
  "Communication",
  "Design",
  "Productivity",
  "File Management",
  "Analytics",
  "Security",
  "Collaboration",
];

export class IntegrationRegistry {
  private static providersMap = new Map<string, IntegrationProviderDefinition>(
    PROVIDERS.map((p) => [p.id, p])
  );

  static getAll(): IntegrationProviderDefinition[] {
    return [...PROVIDERS];
  }

  static get(id: string): IntegrationProviderDefinition | undefined {
    return this.providersMap.get(id.toLowerCase());
  }

  static getCategories(): ProviderCategory[] {
    return [...CATEGORIES];
  }

  static search(query: string, category?: string | null): IntegrationProviderDefinition[] {
    const q = query.trim().toLowerCase();
    return PROVIDERS.filter((p) => {
      if (category && category !== "all" && p.category.toLowerCase() !== category.toLowerCase()) {
        return false;
      }
      if (!q) return true;

      const nameMatch = p.name.toLowerCase().includes(q);
      const descMatch = p.description.toLowerCase().includes(q);
      const catMatch = p.category.toLowerCase().includes(q);
      const aliasMatch = p.aliases.some((a) => a.toLowerCase().includes(q));

      // Capability matching, e.g. searching "preview" or "oauth" or "sync"
      const capabilityMatch =
        (q.includes("preview") && p.capabilities.linkPreview) ||
        (q.includes("mention") && p.capabilities.linkMention) ||
        (q.includes("search") && p.capabilities.search) ||
        (q.includes("webhook") && p.capabilities.webhooks) ||
        (q.includes("oauth") && p.capabilities.oauth) ||
        (q.includes("database") && p.capabilities.syncedDatabase);

      return nameMatch || descMatch || catMatch || aliasMatch || capabilityMatch;
    });
  }
}
