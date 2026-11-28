import {
  Activity,
  AlertTriangle,
  Ban,
  BarChart,
  BarChart3,
  BarChart4,
  Bell,
  BellRing,
  Bot,
  Building2,
  Clock,
  CreditCard,
  Database,
  FileText,
  Flag,
  Gauge,
  Gift,
  HardDrive,
  History,
  Home,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  LifeBuoy,
  Link2,
  ListChecks,
  Mail,
  Megaphone,
  MessageSquare,
  MousePointerClick,
  Palette,
  PanelTop,
  Plug,
  Puzzle,
  Radio,
  Rocket,
  RotateCcw,
  ScrollText,
  Search,
  Send,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Table2,
  Tag,
  Terminal,
  Trash2,
  UserCog,
  UserPlus,
  Users,
  UsersRound,
  Workflow,
  Zap,
} from "lucide-react";
import type { ComponentType } from "react";
import type { AdminCapability } from "@/lib/rbac";

export type NavGroupId =
  | "overview"
  | "people"
  | "content"
  | "growth"
  | "marketing"
  | "billing"
  | "database"
  | "devtools"
  | "security"
  | "agents"
  | "operations";

export interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  group: NavGroupId;
  badge?: string | number;
  capability: AdminCapability;
}

export type NavigationRole = "super_admin" | "admin" | "developer" | "marketing";

export const NAV_ITEMS: NavItem[] = [
  // 1. Overview
  { to: "/", label: "Dashboard", icon: Home, group: "overview", capability: "dashboard" },
  { to: "/analytics", label: "Analytics", icon: BarChart3, group: "overview", capability: "dashboard" },
  { to: "/user-funnel", label: "User Funnel", icon: BarChart4, group: "overview", capability: "dashboard" },

  // 2. People & Tenants
  { to: "/users", label: "Users", icon: Users, group: "people", capability: "users" },
  { to: "/workspaces", label: "Workspaces", icon: Building2, group: "people", capability: "users" },
  { to: "/teams", label: "Teams", icon: UserCog, group: "people", capability: "users" },
  { to: "/banned-users", label: "Banned Users", icon: Ban, group: "people", capability: "destructive_actions" },
  { to: "/trash", label: "Trash", icon: Trash2, group: "people", capability: "destructive_actions" },

  // 3. Content & Publishing
  { to: "/pages", label: "Pages", icon: FileText, group: "content", capability: "content" },
  { to: "/files", label: "Files", icon: HardDrive, group: "content", capability: "content" },
  { to: "/templates", label: "Templates", icon: LayoutTemplate, group: "content", capability: "content" },
  { to: "/blog", label: "Blog Posts", icon: FileText, group: "content", capability: "content" },
  { to: "/changelog", label: "Changelog", icon: ListChecks, group: "content", capability: "content" },
  { to: "/roadmap", label: "Roadmap", icon: LayoutGrid, group: "content", capability: "content" },
  { to: "/legal", label: "Legal Pages", icon: ShieldCheck, group: "content", capability: "content" },

  // 4. Growth
  { to: "/waitlist", label: "Waitlist", icon: ListChecks, group: "growth", capability: "waitlist" },
  { to: "/demo-requests", label: "Demo Requests", icon: MessageSquare, group: "growth", capability: "waitlist" },
  { to: "/referrals", label: "Referrals", icon: Gift, group: "growth", capability: "users" },

  // 5. Marketing
  { to: "/launch-control", label: "Launch Control", icon: Megaphone, group: "marketing", capability: "marketing" },
  { to: "/landing-page", label: "Landing Page", icon: PanelTop, group: "marketing", capability: "marketing" },
  { to: "/cta-buttons", label: "CTA Buttons", icon: MousePointerClick, group: "marketing", capability: "marketing" },
  { to: "/announcement-bar", label: "Announcement Bar", icon: Megaphone, group: "marketing", capability: "marketing" },
  { to: "/announcement-cards", label: "Announcement Cards", icon: BellRing, group: "marketing", capability: "marketing" },
  { to: "/info-cards", label: "Info Cards", icon: Sparkles, group: "marketing", capability: "marketing" },
  { to: "/waitlist-settings", label: "Waitlist Settings", icon: UsersRound, group: "marketing", capability: "marketing" },
  { to: "/seo-settings", label: "SEO", icon: Search, group: "marketing", capability: "marketing" },
  { to: "/social-links", label: "Social Links", icon: Link2, group: "marketing", capability: "marketing" },
  { to: "/email-dashboard", label: "Email Dashboard", icon: BarChart3, group: "marketing", capability: "marketing" },
  { to: "/email-campaigns", label: "Email Campaigns", icon: Send, group: "marketing", capability: "marketing" },
  { to: "/email-templates", label: "Email Templates", icon: LayoutTemplate, group: "marketing", capability: "marketing" },
  { to: "/transactional-emails", label: "Transactional Emails", icon: Mail, group: "marketing", capability: "marketing" },
  { to: "/scheduled-emails", label: "Scheduled Emails", icon: Clock, group: "marketing", capability: "marketing" },
  { to: "/audience-manager", label: "Audience Manager", icon: UserPlus, group: "marketing", capability: "marketing" },
  { to: "/subscribers", label: "Subscribers", icon: Users, group: "marketing", capability: "marketing" },
  { to: "/segments", label: "Segments", icon: Tag, group: "marketing", capability: "marketing" },
  { to: "/email-analytics", label: "Email Analytics", icon: BarChart, group: "marketing", capability: "marketing" },
  { to: "/brand-settings", label: "Brand Settings", icon: Palette, group: "marketing", capability: "marketing" },
  { to: "/email-history", label: "Email History", icon: History, group: "marketing", capability: "marketing" },

  // 5. Billing & Revenue
  { to: "/billing", label: "Billing Overview", icon: BarChart, group: "billing", capability: "billing_read" },
  { to: "/billing/plans", label: "Plans & Features", icon: Layers, group: "billing", capability: "billing_manage" },
  { to: "/billing/features", label: "Feature Catalog", icon: Flag, group: "billing", capability: "billing_manage" },
  { to: "/billing/subscriptions", label: "Billing Transactions", icon: CreditCard, group: "billing", capability: "billing_read" },
  { to: "/billing/failed", label: "Failed Payments", icon: AlertTriangle, group: "billing", capability: "billing_read" },
  { to: "/billing/customers", label: "Customers & Invoices", icon: Users, group: "billing", capability: "billing_read" },
  { to: "/billing/usage", label: "Usage & AI Credits", icon: Bot, group: "billing", capability: "billing_read" },
  { to: "/billing/topups", label: "AI Top-ups", icon: Zap, group: "billing", capability: "billing_manage" },
  { to: "/billing/coupons", label: "Coupons", icon: Tag, group: "billing", capability: "billing_manage" },
  { to: "/billing/overrides", label: "Overrides", icon: ShieldCheck, group: "billing", capability: "billing_support" },
  { to: "/billing/webhooks", label: "Billing Webhooks", icon: Radio, group: "billing", capability: "billing_read" },
  { to: "/billing/audit", label: "Billing Audit", icon: ScrollText, group: "billing", capability: "billing_manage" },
  { to: "/billing/config", label: "Billing Config", icon: Settings, group: "billing", capability: "billing_manage" },

  // 6. Database & Sync
  { to: "/database/overview", label: "DB Overview", icon: Database, group: "database", capability: "monitoring" },
  { to: "/database/inspector", label: "Table Inspector", icon: Table2, group: "database", capability: "monitoring" },
  { to: "/database/queries", label: "Query Explorer", icon: Search, group: "database", capability: "monitoring" },
  { to: "/database/rollback", label: "Rollback & Restore", icon: RotateCcw, group: "database", capability: "destructive_actions" },
  { to: "/database/backup", label: "Backup & Export", icon: HardDrive, group: "database", capability: "monitoring" },
  { to: "/database/logs", label: "Database Logs", icon: ScrollText, group: "database", capability: "monitoring" },
  { to: "/sync/overview", label: "Sync Center", icon: Activity, group: "database", capability: "monitoring" },

  // 7. MCP & Developer Platform
  { to: "/mcp/overview", label: "MCP Management", icon: Server, group: "devtools", capability: "monitoring" },
  { to: "/devtools/mcp-playground", label: "Developer Tools", icon: Terminal, group: "devtools", capability: "monitoring" },

  // 8. Auth & Security
  { to: "/security/oauth-apps", label: "Auth & Security", icon: ShieldCheck, group: "security", capability: "monitoring" },

  // 9. AI & Agents
  { to: "/agents/registered", label: "Agent Management", icon: Bot, group: "agents", capability: "monitoring" },
  { to: "/models", label: "Models", icon: Workflow, group: "agents", capability: "users" },
  { to: "/feature-flags", label: "Feature Flags", icon: Flag, group: "agents", capability: "monitoring" },
  { to: "/widgets", label: "Widgets", icon: LayoutGrid, group: "agents", capability: "monitoring" },

  // 10. Monitoring, Operations & Settings
  { to: "/monitoring/overview", label: "Monitoring Overview", icon: Gauge, group: "operations", capability: "monitoring" },
  { to: "/monitoring/errors", label: "Errors", icon: AlertTriangle, group: "operations", capability: "monitoring" },
  { to: "/monitoring/performance", label: "Performance", icon: Zap, group: "operations", capability: "monitoring" },
  { to: "/monitoring/sessions", label: "Sessions", icon: Radio, group: "operations", capability: "monitoring" },
  { to: "/monitoring/infrastructure", label: "Infrastructure", icon: Server, group: "operations", capability: "monitoring" },
  { to: "/monitoring/email-health", label: "Email Health", icon: Mail, group: "operations", capability: "monitoring" },
  { to: "/monitoring/deployments", label: "Deployments", icon: Rocket, group: "operations", capability: "monitoring" },
  { to: "/monitoring/logs", label: "System Logs", icon: ScrollText, group: "operations", capability: "monitoring" },
  { to: "/monitoring/integrations", label: "Integrations", icon: Puzzle, group: "operations", capability: "monitoring" },
  { to: "/support", label: "Support Tickets", icon: LifeBuoy, group: "operations", capability: "support" },
  { to: "/feedback", label: "Feedback", icon: MessageSquare, group: "operations", capability: "support" },
  { to: "/notifications", label: "Notifications", icon: Bell, group: "operations", capability: "support" },
  { to: "/broadcasts", label: "Broadcasts", icon: Send, group: "operations", capability: "marketing" },
  { to: "/user-notifications", label: "User Notifications", icon: BellRing, group: "operations", capability: "monitoring" },
  { to: "/audit-logs", label: "Audit Logs", icon: ShieldCheck, group: "operations", capability: "audit_logs" },
  { to: "/releases", label: "Releases", icon: Rocket, group: "operations", capability: "monitoring" },
  { to: "/settings", label: "Settings", icon: Settings, group: "operations", capability: "monitoring" },
  { to: "/admin-accounts", label: "Administrator Accounts", icon: Plug, group: "operations", capability: "manage_admins" },
];

export const NAV_GROUPS: Array<{ id: NavGroupId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "people", label: "People & Tenants" },
  { id: "content", label: "Content & Publishing" },
  { id: "growth", label: "Growth" },
  { id: "marketing", label: "Marketing" },
  { id: "billing", label: "Billing & Revenue" },
  { id: "database", label: "Database & Sync" },
  { id: "devtools", label: "MCP & Developer Platform" },
  { id: "security", label: "Auth & Security" },
  { id: "agents", label: "AI & Agents" },
  { id: "operations", label: "Monitoring & Operations" },
];

export const COMMAND_ACTIONS: Array<{
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  perform: "navigate" | "modal";
  payload?: string;
  keywords?: string[];
  requiresRole?: NavigationRole;
}> = [
  { id: "go-users", label: "Go to Users", group: "Navigation", perform: "navigate", payload: "/users", keywords: ["people", "accounts"] },
  { id: "go-waitlist", label: "Open Waitlist", group: "Navigation", perform: "navigate", payload: "/waitlist", keywords: ["leads"] },
  { id: "go-analytics", label: "Go to Analytics", group: "Navigation", perform: "navigate", payload: "/analytics" },
  { id: "go-flag", label: "Create Feature Flag", group: "Actions", perform: "navigate", payload: "/feature-flags", keywords: ["toggle"], requiresRole: "admin" },
  { id: "go-invite", label: "Invite User", group: "Actions", perform: "navigate", payload: "/admin-accounts", keywords: ["admin"], requiresRole: "super_admin" },
  { id: "go-search", label: "Search Workspace", group: "Navigation", perform: "navigate", payload: "/workspaces" },
  { id: "go-logs", label: "Open Logs", group: "Navigation", perform: "navigate", payload: "/audit-logs", requiresRole: "developer" },
  { id: "maintenance", label: "Enable Maintenance Mode", group: "System", perform: "navigate", payload: "/feature-flags", requiresRole: "admin" },
  { id: "send-email", label: "Send Email Campaign", group: "Actions", perform: "navigate", payload: "/email-campaigns", requiresRole: "marketing" },
  { id: "go-status", label: "System Monitoring", group: "Navigation", perform: "navigate", payload: "/monitoring/overview" },
];

/** Resolve the capability required for a URL, including nested editor/detail routes. */
export function requiredCapabilityForPath(pathname: string): AdminCapability | undefined {
  const path = pathname.replace(/^\/control/, "") || "/";
  const exact = NAV_ITEMS.find((item) => item.to === path);
  if (exact?.capability) return exact.capability;
  if (path.startsWith("/email-templates/")) return "marketing";
  if (path.startsWith("/database/")) return "monitoring";
  if (path.startsWith("/mcp/") || path.startsWith("/security/") || path.startsWith("/sync/") || path.startsWith("/devtools/") || path.startsWith("/agents/")) return "monitoring";
  if (path.startsWith("/users/")) return "users";
  return undefined;
}
