import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plug,
  RefreshCw,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  Search,
  X,
  Sparkles,
  Check,
  Zap,
  SlidersHorizontal,
  Lock,
  ArrowUpRight,
  Layers,
  Info,
  ChevronLeft,
  ChevronRight,
  Globe,
  Sliders,
  CheckSquare,
  Eye,
  EyeOff,
  Tag,
} from "lucide-react";
import { BrandIcon, hasBrandIcon, normalizeBrandKey } from "../../components/BrandIcon";
import { IntegrationRegistry } from "../../lib/connections/registry";
import { computeMoreIntegrationsExtras } from "../../lib/connections/catalogMerge";
import { openExternal } from "../../lib/desktop/links";
import { ecosystemManager } from "../../lib/connections/ecosystemManager";
import { connectorGateway } from "../../lib/connectorGateway";
import { InlineAction } from "../ui/inline-action";
import {
  ECOSYSTEM_REGISTRY,
  getEcosystemConnector,
  getAllEcosystemConnectors,
} from "../../lib/connections/ecosystemRegistry";
import type {
  EcosystemCategory,
  EcosystemConnectorDefinition,
  EcosystemConnection,
  ConnectionResourceItem,
  ConnectionAuthMode,
} from "../../lib/connections/types";
import {
  refreshIntegrationTools,
  getIntegrationToolDefinitions,
  getIntegrationSummary,
  subscribeIntegrationTools,
} from "../../ai/integrationTools";

// ── Categories List ─────────────────────────────────────────────
const CATEGORIES: EcosystemCategory[] = [
  "All",
  "Recommended",
  "Connected",
  "Workspace",
  "Communication",
  "Development",
  "Project Management",
  "Design",
  "Files",
  "Data",
  "Automation",
];

// ── Authentic Brand Logo Container ──────────────────────────────
function EcosystemLogo({ id, name, size = "md" }: { id: string; name?: string; size?: "sm" | "md" | "lg" }) {
  const brandKey = normalizeBrandKey(id, name);
  const sizeClasses =
    size === "sm"
      ? "h-8 w-8 rounded-xl text-xs"
      : size === "lg"
        ? "h-12 w-12 rounded-2xl text-base"
        : "h-11 w-11 rounded-2xl text-sm";
  const iconSizeClass = size === "sm" ? "h-4.5 w-4.5" : size === "lg" ? "h-7 w-7" : "h-6 w-6";

  if (!hasBrandIcon(id, name)) {
    return (
      <div
        className={`grid ${sizeClasses} shrink-0 place-items-center bg-[var(--surface-2)] text-[var(--text)] shadow-2xs border border-[var(--border)]`}
      >
        <Plug className={iconSizeClass} />
      </div>
    );
  }

  const tileStyle = brandKey.includes("github")
    ? "bg-[var(--text)] text-[var(--bg)] ring-1 ring-black/10"
    : brandKey.includes("vercel")
      ? "bg-black text-white ring-1 ring-black/10"
      : brandKey.includes("mcp") || brandKey.includes("custom")
        ? "bg-[var(--text)] text-[var(--bg)] ring-1 ring-black/10"
        : "bg-[var(--surface-1)] border border-[var(--border)] text-[var(--text)] shadow-2xs";

  return (
    <div className={`grid ${sizeClasses} shrink-0 place-items-center ${tileStyle}`}>
      <BrandIcon id={id} name={name} className={iconSizeClass} />
    </div>
  );
}

function isSafeSvgIconUrl(raw?: string | null): boolean {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && parsed.pathname.toLowerCase().endsWith(".svg");
  } catch {
    return false;
  }
}

function formatTruncatedServerUrl(raw?: string | null): string {
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const full = `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
    return full.length > 42 ? `${full.slice(0, 39)}...` : full;
  } catch {
    return raw.length > 42 ? `${raw.slice(0, 39)}...` : raw;
  }
}

function CustomServerIcon({
  iconUrl,
  name,
  size = "sm",
}: {
  iconUrl?: string | null;
  name: string;
  size?: "sm" | "md";
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [iconUrl]);
  const safe = isSafeSvgIconUrl(iconUrl);
  if (safe && !failed && iconUrl) {
    const dim = size === "md" ? "h-9 w-9 rounded-xl" : "h-6 w-6 rounded-lg";
    const imgDim = size === "md" ? "h-5 w-5" : "h-3.5 w-3.5";
    return (
      <div className={`${dim} border border-[var(--border)] bg-[var(--surface-1)] flex items-center justify-center shrink-0 overflow-hidden`}>
        <img
          src={iconUrl}
          alt={name}
          className={`${imgDim} object-contain`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }
  return <EcosystemLogo id="custom-mcp" name={name} size={size} />;
}

export default function IntegrationsSettings({ onToast }: { onToast?: (m: string) => void }) {
  const [connectors, setConnectors] = useState<EcosystemConnectorDefinition[]>([]);
  const [connections, setConnections] = useState<EcosystemConnection[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<EcosystemCategory>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedConnectorForManage, setSelectedConnectorForManage] = useState<EcosystemConnectorDefinition | null>(null);

  // Category bar scroll controls
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkCategoryScroll = useCallback(() => {
    const el = categoryScrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6);
  }, []);

  useEffect(() => {
    const el = categoryScrollRef.current;
    if (!el) return;
    checkCategoryScroll();
    el.addEventListener("scroll", checkCategoryScroll, { passive: true });
    window.addEventListener("resize", checkCategoryScroll);
    return () => {
      el.removeEventListener("scroll", checkCategoryScroll);
      window.removeEventListener("resize", checkCategoryScroll);
    };
  }, [checkCategoryScroll]);

  const scrollCategoryTrack = (direction: "left" | "right") => {
    const el = categoryScrollRef.current;
    if (!el) return;
    const offset = direction === "left" ? -240 : 240;
    el.scrollBy({ left: offset, behavior: "smooth" });
  };

  // Manual token dialog state
  const [tokenModalConnector, setTokenModalConnector] = useState<EcosystemConnectorDefinition | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [tokenLabelInput, setTokenLabelInput] = useState("");
  const [serverUrlInput, setServerUrlInput] = useState("");
  const [showTokenSecret, setShowTokenSecret] = useState(false);
  const [isConnectingToken, setIsConnectingToken] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  // Modal active tab
  const [manageTab, setManageTab] = useState<"services" | "resources" | "permissions" | "danger">("services");
  const [resourceSearch, setResourceSearch] = useState("");
  const [isSyncingResources, setIsSyncingResources] = useState(false);
  const [togglingServiceId, setTogglingServiceId] = useState<string | null>(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionTestResult, setConnectionTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // Escape key closes top-most connector dialog without closing parent SettingsModal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (tokenModalConnector) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setTokenModalConnector(null);
        setTokenError(null);
      } else if (selectedConnectorForManage) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setSelectedConnectorForManage(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [tokenModalConnector, selectedConnectorForManage]);

  // Tool summary state
  const [toolCount, setToolCount] = useState(0);

  // Ecosystem ids whose connector has no live gateway catalog row yet
  const [unavailableIds, setUnavailableIds] = useState<string[]>([]);

  // Inline form state for pinned Custom MCP Server section
  const [customMcpUrl, setCustomMcpUrl] = useState("");
  const [customMcpToken, setCustomMcpToken] = useState("");
  const [customMcpLabel, setCustomMcpLabel] = useState("");
  const [customMcpIconUrl, setCustomMcpIconUrl] = useState("");
  const [customMcpBusy, setCustomMcpBusy] = useState(false);
  const [customMcpError, setCustomMcpError] = useState<string | null>(null);
  const [iconUrlInput, setIconUrlInput] = useState("");

  // Reload connections and connectors
  const reloadData = useCallback(async () => {
    try {
      const allDefs = ecosystemManager.getAllDefinitions();
      setConnectors(allDefs);
      await ecosystemManager.refreshCatalog();
      const conns = await ecosystemManager.refreshConnections();
      setConnections(conns);
      setUnavailableIds(allDefs.filter((d) => !ecosystemManager.isProviderConnectable(d.id)).map((d) => d.id));
      await refreshIntegrationTools(true);
      const summary = getIntegrationSummary();
      setToolCount(summary.toolCount);
    } catch (err) {
      console.warn("Error refreshing ecosystem connections:", err);
    }
  }, []);

  // The gateway's OAuth callback redirects back into the app with
  // ?connector=<slug>&status=connected|error[&message=…]. Surface the
  // result once and clean the URL so a refresh doesn't re-toast.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const status = params.get("status");
      const connector = params.get("connector");
      const message = params.get("message");
      if (!status) return;
      params.delete("status");
      params.delete("connector");
      params.delete("message");
      const qs = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
      if (status === "connected") {
        onToast?.(`${connector ? `${connector} ` : ""}connected — its tools are now available to AI agents.`);
      } else {
        onToast?.(`Connection failed${message ? `: ${message}` : "."}`);
      }
      void reloadData();
    } catch {
      // URL parsing must never break the settings surface
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setLoading(true);
    reloadData().finally(() => {
      setLoading(false);
      setTimeout(checkCategoryScroll, 100);
    });

    const unsubscribeEcosystem = ecosystemManager.subscribe(() => {
      setConnections(
        ecosystemManager.getAllDefinitions().map((d) => ecosystemManager.getConnection(d.id)).filter(Boolean) as EcosystemConnection[]
      );
    });

    const unsubscribeTools = subscribeIntegrationTools(() => {
      const summary = getIntegrationSummary();
      setToolCount(summary.toolCount);
    });

    return () => {
      unsubscribeEcosystem();
      unsubscribeTools();
    };
  }, [reloadData, checkCategoryScroll]);

  // Connect via OAuth
  const handleOAuthConnect = async (connector: EcosystemConnectorDefinition) => {
    // Fail fast with the same "coming soon" treatment as the card badge
    // when the gateway row exists but its credentials were never
    // configured — instead of a raw missing-credentials error.
    if (ecosystemManager.isOAuthConfiguredFor(connector) === false) {
      onToast?.(`${connector.name} connection is coming soon — admin setup is still pending.`);
      return;
    }
    try {
      await ecosystemManager.connectEcosystem(connector.id, "oauth");
      onToast?.(`Finish connecting ${connector.name} in the browser window that just opened.`);
    } catch (err: any) {
      onToast?.(`Could not start connect flow: ${err?.message || err}`);
    }
  };

  // Connect via Manual Token / API Key
  const handleTokenConnect = async () => {
    if (!tokenModalConnector) return;
    const isCustomMcp = tokenModalConnector.id === "custom-mcp";
    if (!tokenInput.trim() && !isCustomMcp) {
      setTokenError("Please enter a valid token or key.");
      return;
    }
    const existingCustomCount = isCustomMcp
      ? connections.filter((co) => co.providerId === "custom-mcp" && co.status === "connected").length
      : 0;
    if (isCustomMcp && existingCustomCount >= 1 && !tokenLabelInput.trim()) {
      setTokenError("Please enter a label to distinguish this server from existing ones.");
      return;
    }
    const trimmedIcon = iconUrlInput.trim();
    if (isCustomMcp && trimmedIcon && !isSafeSvgIconUrl(trimmedIcon)) {
      setTokenError("Icon URL must be a valid https:// URL ending in .svg.");
      return;
    }
    setIsConnectingToken(true);
    setTokenError(null);
    try {
      await ecosystemManager.connectEcosystem(tokenModalConnector.id, "token", {
        token: tokenInput.trim(),
        label: tokenLabelInput.trim() || undefined,
        serverUrl: serverUrlInput.trim() || undefined,
        iconUrl: isCustomMcp && trimmedIcon ? trimmedIcon : undefined,
      });
      onToast?.(`Connected to ${tokenLabelInput.trim() || tokenModalConnector.name}!`);
      setTokenModalConnector(null);
      setTokenInput("");
      setTokenLabelInput("");
      setServerUrlInput("");
      setIconUrlInput("");
      await reloadData();
    } catch (err: any) {
      setTokenError(err?.message || "Failed to authenticate with token.");
    } finally {
      setIsConnectingToken(false);
    }
  };

  // Disconnect single connection (used for multi-instance Custom MCP servers)
  const handleDisconnectConnection = async (connectionId: string, name: string) => {
    if (!window.confirm(`Disconnect ${name}? This will revoke access and remove its tools for AI agents.`)) {
      return;
    }
    try {
      await ecosystemManager.disconnectConnection(connectionId);
      await refreshIntegrationTools(true);
      onToast?.(`Disconnected ${name}`);
      await reloadData();
    } catch (err: any) {
      onToast?.(`Failed to disconnect: ${err?.message || err}`);
    }
  };

  // Disconnect
  const handleDisconnect = async (connectorId: string, name: string) => {
    if (!window.confirm(`Disconnect ${name}? This will revoke access and remove its tools for AI agents.`)) {
      return;
    }
    try {
      await ecosystemManager.disconnectEcosystem(connectorId);
      await refreshIntegrationTools(true);
      onToast?.(`Disconnected ${name}`);
      if (selectedConnectorForManage?.id === connectorId) {
        setSelectedConnectorForManage(null);
      }
      await reloadData();
    } catch (err: any) {
      onToast?.(`Failed to disconnect: ${err?.message || err}`);
    }
  };

  // Sync resources on-demand (zero interval polling)
  const handleSyncResources = async (providerId: string) => {
    setIsSyncingResources(true);
    try {
      const { discoveredCount } = await ecosystemManager.syncResources(providerId);
      onToast?.(
        discoveredCount > 0
          ? `Synced — ${discoveredCount} resource${discoveredCount === 1 ? "" : "s"} discovered.`
          : "Synced — connection healthy. This server doesn't expose MCP resources, so Services govern its tools."
      );
    } catch (err: any) {
      onToast?.(`Resource sync: ${err?.message || "Using cached items"}`);
    } finally {
      setIsSyncingResources(false);
    }
  };

  const openManageModal = useCallback((connector: EcosystemConnectorDefinition) => {
    setSelectedConnectorForManage(connector);
    setManageTab("services");
    setResourceSearch("");
    setConnectionTestResult(null);
  }, []);

  const handleTestConnection = useCallback(
    async (conn: EcosystemConnection | undefined, connectorName: string) => {
      if (!conn?.id) return;
      setIsTestingConnection(true);
      setConnectionTestResult(null);
      try {
        const res = await connectorGateway.testConnection(conn.id);
        const msg = res.ok
          ? `${connectorName} is healthy — ${res.tool_count} tool${res.tool_count === 1 ? "" : "s"} available.`
          : `${connectorName} check returned unhealthy status.`;
        setConnectionTestResult({ ok: res.ok, message: msg });
        if (res.ok) {
          await ecosystemManager.refreshConnections();
          await refreshIntegrationTools(true);
        }
      } catch (err: any) {
        setConnectionTestResult({
          ok: false,
          message: err?.message || `Failed to verify ${connectorName} connection.`,
        });
      } finally {
        setIsTestingConnection(false);
      }
    },
    [refreshIntegrationTools]
  );

  const handleToggleAllServices = useCallback(
    async (connector: EcosystemConnectorDefinition, enable: boolean) => {
      const conn = ecosystemManager.getConnection(connector.id);
      setTogglingServiceId("__all__");
      try {
        for (const service of connector.services) {
          const isEnabled = conn?.services[service.id]?.enabled ?? service.defaultEnabled;
          if (isEnabled !== enable) {
            await ecosystemManager.toggleService(connector.id, service.id, enable);
          }
        }
        await refreshIntegrationTools(true);
        onToast?.(`${enable ? "Enabled" : "Disabled"} all ${connector.name} services.`);
      } catch (err: any) {
        onToast?.(`Failed to update services: ${err?.message || err}`);
      } finally {
        setTogglingServiceId(null);
      }
    },
    [onToast, refreshIntegrationTools]
  );

  // Pinned connectors (e.g. Custom MCP Server) render in their own top section, never in the grid below.
  const pinnedConnectors = useMemo(() => connectors.filter((c) => c.isPinned), [connectors]);

  // Filter connectors
  const filteredConnectors = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return connectors.filter((c) => {
      if (c.isPinned) return false;
      // Category filter
      if (selectedCategory === "Recommended") {
        if (!c.isRecommended) return false;
      } else if (selectedCategory === "Connected") {
        const conn = connections.find((co) => co.providerId === c.id);
        if (!conn || conn.status !== "connected") return false;
      } else if (selectedCategory !== "All") {
        const matchesMain = c.category === selectedCategory;
        const matchesSecondary = c.secondaryCategories?.includes(selectedCategory);
        if (!matchesMain && !matchesSecondary) return false;
      }

      // Search query filter: check connector name, slug, description, and child services
      if (!query) return true;
      const matchesName = c.name.toLowerCase().includes(query);
      const matchesSlug = c.slug.toLowerCase().includes(query);
      const matchesDesc = c.description.toLowerCase().includes(query);
      const matchesTagline = c.tagline.toLowerCase().includes(query);
      const matchesService = c.services.some(
        (s) =>
          s.name.toLowerCase().includes(query) ||
          s.id.toLowerCase().includes(query) ||
          s.description.toLowerCase().includes(query)
      );

      return matchesName || matchesSlug || matchesDesc || matchesTagline || matchesService;
    });
  }, [connectors, connections, selectedCategory, searchQuery]);

  // Connected counts
  const connectedEcosystemsCount = useMemo(() => {
    return connections.filter((c) => c.status === "connected").length;
  }, [connections]);

  const activeServicesCount = useMemo(() => {
    let count = 0;
    for (const c of connections) {
      if (c.status !== "connected") continue;
      for (const s of Object.values(c.services)) {
        if (s.enabled && s.status === "active") count++;
      }
    }
    return count;
  }, [connections]);

  return (
    <div className="space-y-4 text-[var(--text)] font-sans">
      {/* ── Toolbar: Search & Live Stats ────────────────────────── */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Search input with sleek styling */}
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ecosystems or child services (Gmail, Jira, Drive, Outlook, Sheets)..."
            className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] py-2.5 pl-10 pr-9 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus:border-[var(--border-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--border-hover)] transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Live status badge & sync action */}
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[11px] font-medium text-[var(--text-secondary)]">
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span>
                <strong className="text-[var(--text)]">{connectedEcosystemsCount}</strong> Connected
              </span>
            </div>
            <div className="h-2.5 w-px bg-[var(--surface-3)]" />
            <div className="flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-amber-600" />
              <span>
                <strong className="text-[var(--text)]">{toolCount}</strong> Tools
              </span>
            </div>
          </div>

          <InlineAction
            size="sm"
            label="Ecosystems"
            icon={<RefreshCw size={13} className={isRefreshing ? "animate-spin text-purple-600" : ""} />}
            actionText="Sync"
            onAction={async () => {
              setIsRefreshing(true);
              await reloadData();
              setIsRefreshing(false);
              onToast?.("Refreshed connections and tool catalog.");
            }}
            className="px-0 w-auto shrink-0"
          />
        </div>
      </div>

      {/* ── Segmented Category Filter Track with Beside < and > Scroll Controls ─ */}
      <div className="flex items-center gap-2">
        {/* Left Arrow Button (<) Beside the bar */}
        <button
          type="button"
          onClick={() => scrollCategoryTrack("left")}
          disabled={!canScrollLeft}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] shadow-2xs transition-all duration-150 ${
            canScrollLeft
              ? "hover:bg-[var(--surface-2)] hover:border-[var(--border-hover)] active:scale-90 cursor-pointer text-[var(--text)]"
              : "opacity-40 cursor-not-allowed text-[var(--text-muted)] border-[var(--border)] bg-[var(--surface-1)]"
          }`}
          title="Scroll left"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {/* Center Category Track */}
        <div className="relative flex-1 overflow-hidden rounded-2xl bg-[var(--surface-2)] p-1 shadow-inner">
          <div
            ref={categoryScrollRef}
            className="flex items-center gap-1 overflow-x-auto scrollbar-none scroll-smooth px-0.5"
          >
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setTimeout(checkCategoryScroll, 100);
                  }}
                  className={`relative whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-medium transition-all duration-150 cursor-pointer ${
                    active ? "text-[var(--text)] font-semibold" : "text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-white/40"
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="activeCategoryPill"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-[var(--surface-1)] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Arrow Button (>) Beside the bar */}
        <button
          type="button"
          onClick={() => scrollCategoryTrack("right")}
          disabled={!canScrollRight}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] shadow-2xs transition-all duration-150 ${
            canScrollRight
              ? "hover:bg-[var(--surface-2)] hover:border-[var(--border-hover)] active:scale-90 cursor-pointer text-[var(--text)]"
              : "opacity-40 cursor-not-allowed text-[var(--text-muted)] border-[var(--border)] bg-[var(--surface-1)]"
          }`}
          title="Scroll right"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* ── Pinned Connector Section (Custom MCP Server at Top) ─── */}
      {pinnedConnectors.map((pinned) => {
        const pinnedConns = connections.filter((co) => co.providerId === pinned.id && co.status === "connected");
        const requiresLabel = pinnedConns.length >= 1;
        const handlePinnedConnect = async (e: React.FormEvent) => {
          e.preventDefault();
          const urlVal = customMcpUrl.trim();
          if (!/^https:\/\//i.test(urlVal)) {
            setCustomMcpError("Enter a valid https:// MCP server URL.");
            return;
          }
          if (requiresLabel && !customMcpLabel.trim()) {
            setCustomMcpError("Enter a label so you can tell this server apart from existing ones.");
            return;
          }
          const iconVal = customMcpIconUrl.trim();
          if (iconVal && !isSafeSvgIconUrl(iconVal)) {
            setCustomMcpError("Icon URL must be a valid https:// URL ending in .svg (or leave blank).");
            return;
          }
          setCustomMcpBusy(true);
          setCustomMcpError(null);
          try {
            await ecosystemManager.connectEcosystem(pinned.id, "token", {
              token: customMcpToken.trim(),
              label: customMcpLabel.trim() || undefined,
              serverUrl: urlVal,
              iconUrl: iconVal || undefined,
            });
            onToast?.(`Connected to ${customMcpLabel.trim() || pinned.name}!`);
            setCustomMcpUrl("");
            setCustomMcpToken("");
            setCustomMcpLabel("");
            setCustomMcpIconUrl("");
            await reloadData();
          } catch (err: any) {
            setCustomMcpError(err?.message || "Could not connect to MCP server.");
          } finally {
            setCustomMcpBusy(false);
          }
        };

        return (
          <section
            key={pinned.id}
            data-testid={`pinned-connector-${pinned.id}`}
            className="mb-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 shadow-2xs space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <EcosystemLogo id={pinned.id} name={pinned.name} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif text-base font-medium text-[var(--text)]">{pinned.name}</h2>
                    <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      Pinned
                    </span>
                    {pinnedConns.length > 0 && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200">
                        {pinnedConns.length} connected
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Connect any remote MCP server by HTTPS URL and optional bearer token. Its tools become available to Noska AI automatically.
                  </p>
                </div>
              </div>
              {pinnedConns.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTokenModalConnector(pinned);
                    setTokenError(null);
                  }}
                  className="shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] transition cursor-pointer"
                >
                  + Add another server
                </button>
              )}
            </div>

            <form onSubmit={handlePinnedConnect} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-end">
              <div className="sm:col-span-4">
                <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">Server URL</label>
                <input
                  type="url"
                  required
                  value={customMcpUrl}
                  onChange={(e) => setCustomMcpUrl(e.target.value)}
                  placeholder="https://your-mcp-server.example.com/mcp"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-hover)] transition"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">Bearer token (optional)</label>
                <input
                  type="password"
                  value={customMcpToken}
                  onChange={(e) => setCustomMcpToken(e.target.value)}
                  placeholder="Bearer token..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs font-mono text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-hover)] transition"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">
                  Label {requiresLabel ? <span className="text-rose-500">*</span> : "(optional)"}
                </label>
                <input
                  type="text"
                  required={requiresLabel}
                  value={customMcpLabel}
                  onChange={(e) => setCustomMcpLabel(e.target.value)}
                  placeholder="e.g. Wispr / Internal"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-hover)] transition"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">Icon SVG URL (optional)</label>
                <div className="flex items-center gap-1.5">
                  <CustomServerIcon iconUrl={customMcpIconUrl} name={customMcpLabel || pinned.name} size="sm" />
                  <input
                    type="url"
                    value={customMcpIconUrl}
                    onChange={(e) => setCustomMcpIconUrl(e.target.value)}
                    placeholder="https://.../icon.svg"
                    className="w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-hover)] transition"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={customMcpBusy || !customMcpUrl.trim()}
                  className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-[var(--text)] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                >
                  {customMcpBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plug className="h-3.5 w-3.5" />}
                  <span>{customMcpBusy ? "Connecting..." : requiresLabel ? "Add server" : "Connect"}</span>
                </button>
              </div>
            </form>

            {customMcpError && (
              <p className="text-xs text-red-600" role="alert">
                {customMcpError}
              </p>
            )}

            {pinnedConns.length > 0 && (
              <div className="space-y-2">
                {pinnedConns.map((connItem) => {
                  const serverLabel = connItem.displayName || connItem.accountUsername || "Connected MCP Server";
                  const truncatedUrl = formatTruncatedServerUrl(connItem.serverUrl);
                  return (
                    <div
                      key={connItem.id}
                      data-testid={`custom-mcp-connection-${connItem.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 text-xs text-[var(--text)]">
                        <CustomServerIcon iconUrl={connItem.iconUrl} name={serverLabel} size="sm" />
                        <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="font-semibold truncate">{serverLabel}</span>
                        {truncatedUrl && (
                          <span className="text-[11px] text-[var(--text-secondary)] truncate font-mono">
                            {truncatedUrl}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDisconnectConnection(connItem.id, serverLabel)}
                          className="rounded-lg border border-red-200 bg-[var(--surface-1)] px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 transition cursor-pointer"
                        >
                          Disconnect
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}

      {/* ── Modern Ecosystem Cards Grid (Responsive 3-Column) ───── */}
      {loading ? (
        <div className="flex h-56 flex-col items-center justify-center gap-2.5 text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--text)]" />
          <p className="text-xs">Loading ecosystem connectors...</p>
        </div>
      ) : filteredConnectors.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border)] bg-white/60 p-6 text-center">
          <Plug className="h-7 w-7 text-[var(--text-muted)] mb-2" />
          <h3 className="font-serif text-sm font-medium text-[var(--text)]">No ecosystems found</h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            No connectors matched &quot;{searchQuery}&quot; in &quot;{selectedCategory}&quot;.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("All");
            }}
            className="mt-3 rounded-xl bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-3)] transition-all cursor-pointer"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredConnectors.map((connector) => {
            const conn = connections.find((co) => co.providerId === connector.id);
            const isConnected = conn && conn.status === "connected";
            const isConnecting = conn && conn.status === "connecting";
            const isUnavailable = unavailableIds.includes(connector.id);
            const supportsToken = connector.authModes.includes("token") || connector.authModes.includes("api_key");
            const supportsOAuth = connector.authModes.includes("oauth");
            // Live server flag: the gateway row exists but its OAuth client
            // was never configured (no keys, no dynamic registration).
            // Rendered as "coming soon" instead of a Connect button that
            // would fail — but ONLY when known false; unknown (offline /
            // older server) keeps the button to stay backward compatible.
            // Token connect stays available regardless when supported.
            const oauthNeedsSetup = supportsOAuth && ecosystemManager.isOAuthConfiguredFor(connector) === false;
            const enabledServicesCount = conn
              ? Object.values(conn.services).filter((s) => s.enabled && s.status === "active").length
              : 0;

            const openTokenModal = () => {
              setTokenModalConnector(connector);
              setTokenInput("");
              setTokenLabelInput("");
              setServerUrlInput("");
              setTokenError(null);
            };

            return (
              <div
                key={connector.id}
                className={`group relative flex flex-col justify-between rounded-2xl border p-4.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(0,0,0,0.05)] ${
                  isConnected
                    ? "border-[var(--border-hover)] bg-[var(--surface-1)] shadow-xs ring-1 ring-[var(--border)]"
                    : "border-[var(--border)] bg-[var(--surface-1)] hover:border-[var(--border-hover)]"
                }`}
              >
                <div>
                  {/* Top Header: Logo + Title + Status */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <EcosystemLogo id={connector.id} name={connector.name} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-semibold text-[var(--text)] text-sm truncate">{connector.name}</h3>
                          {connector.isRecommended && (
                            <span className="rounded-full bg-amber-50 px-1.5 py-0.2 text-[9px] font-semibold text-amber-700 border border-amber-200/60 shrink-0">
                              Featured
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">{connector.tagline}</p>
                      </div>
                    </div>

                    {/* Connection status indicator */}
                    {isConnecting ? (
                      <div className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 border border-amber-200 shrink-0">
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                        <span>Connecting…</span>
                      </div>
                    ) : isConnected ? (
                      <div className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200 shrink-0">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        <span>Connected</span>
                      </div>
                    ) : null}
                  </div>

                  {/* Description */}
                  <p className="mt-2.5 text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                    {connector.description}
                  </p>

                  {/* Included Services Section */}
                  <div className="mt-3.5 pt-2.5 border-t border-[var(--border)]">
                    <div className="flex items-center justify-between text-[10px] font-medium text-[var(--text-secondary)] mb-1.5">
                      <span className="uppercase tracking-wider text-[9px] text-[var(--text-muted)] font-semibold">
                        {connector.category}
                      </span>
                      {isConnected ? (
                        <span className="text-emerald-700 font-semibold text-[10px]">
                          {enabledServicesCount}/{connector.services.length} active
                        </span>
                      ) : (
                        <span className="text-[10px] text-[var(--text-muted)]">{connector.services.length} services</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {connector.services.slice(0, 4).map((service) => {
                        const isServiceActive = isConnected && conn?.services[service.id]?.enabled;
                        return (
                          <span
                            key={service.id}
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                              isServiceActive
                                ? "bg-emerald-50 text-emerald-800 border border-emerald-200/60 font-semibold"
                                : "bg-[var(--surface-2)] text-[var(--text-secondary)]"
                            }`}
                          >
                            <BrandIcon id={service.icon || service.id || connector.id} name={service.name || connector.name} className="h-2.5 w-2.5 shrink-0" />
                            <span>{service.name}</span>
                          </span>
                        );
                      })}
                      {connector.services.length > 4 && (
                        <span className="rounded-md bg-[var(--surface-2)] px-1 py-0.5 text-[9px] font-medium text-[var(--text-secondary)]">
                          +{connector.services.length - 4}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Action Row */}
                <div className="mt-3.5 pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
                  {isConnected ? (
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="text-[10px] text-[var(--text-secondary)] truncate max-w-[130px]">
                        {conn?.accountEmail || conn?.accountUsername || "Connected"}
                      </div>
                      <button
                        type="button"
                        onClick={() => openManageModal(connector)}
                        className="flex items-center gap-1.5 rounded-xl bg-[var(--text)] px-3 py-1.5 text-xs font-medium text-[var(--surface-1)] shadow-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer"
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        <span>Manage</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex w-full items-center justify-between gap-2">
                      {connector.websiteUrl ? (
                        <button
                          type="button"
                          onClick={() => openExternal(connector.websiteUrl!)}
                          className="text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text)] flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <span>Docs</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </button>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-1.5">
                        {isUnavailable && !isConnected ? (
                          <div className="flex items-center gap-1.5">
                            <span
                              className="flex items-center gap-1.5 rounded-xl bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] cursor-not-allowed"
                              title="This connector isn't in your workspace's gateway catalog yet."
                            >
                              <Lock className="h-3 w-3" />
                              <span>Coming soon</span>
                            </span>
                          </div>
                        ) : supportsToken && !supportsOAuth ? (
                          <button
                            type="button"
                            onClick={openTokenModal}
                            className="flex items-center gap-1.5 rounded-xl bg-[var(--text)] px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer"
                          >
                            <KeyRound className="h-3 w-3" />
                            <span>Connect Key</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {oauthNeedsSetup ? (
                              <span
                                className="flex items-center gap-1.5 rounded-xl bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] cursor-not-allowed"
                                title="This connector isn't set up yet — coming soon."
                              >
                                <Lock className="h-3 w-3" />
                                <span>Coming soon</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOAuthConnect(connector)}
                                className="flex items-center gap-1.5 rounded-xl bg-[var(--text)] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer"
                              >
                                <Plug className="h-3 w-3" />
                                <span>Connect</span>
                              </button>
                            )}
                            {supportsToken && (
                              <button
                                type="button"
                                onClick={openTokenModal}
                                title="Connect with a personal access token or API key instead"
                                className="flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-1.5 text-[var(--text-secondary)] shadow-xs hover:bg-[var(--surface-2)] active:scale-95 transition-all cursor-pointer"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── More Integrations (registry: defined, connectable soon) ─ */}
      {(() => {
        // Everything the ecosystem list already covers — def slugs/ids plus
        // their service ids (jira/confluence live under "atlassian") and
        // gateway slugs (drive/sheets live under "google-workspace") — so a
        // covered provider never ALSO renders as a "coming soon" duplicate.
        const extras = computeMoreIntegrationsExtras(
          IntegrationRegistry.getAll(),
          connectors,
          (slug) => ecosystemManager.isGatewaySlugLive(slug),
        );
        if (extras.length === 0) return null;
        return (
          <div className="mt-8">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-serif text-lg font-medium text-[var(--text)]">More integrations</h2>
              <span className="text-[11px] text-[var(--text-secondary)]">Defined in Noska — gateway connection coming soon</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {extras.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-white/60 p-3.5 opacity-90"
                >
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)]">
                    <BrandIcon id={p.slug || p.id} name={p.name} className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-[var(--text)]">{p.name}</p>
                      <span className="shrink-0 rounded-full bg-[var(--surface-2)] px-1.5 py-0.5 text-[9px] font-medium text-[var(--text-secondary)]">
                        Soon
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-[var(--text-secondary)]">{p.comingSoonReason || p.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* ── Manage Drawer / Modal ────────────────────────────────── */}
      {selectedConnectorForManage &&
        createPortal(
          (() => {
            const manageConn = ecosystemManager.getConnection(selectedConnectorForManage.id);
            const connStatus = manageConn?.status ?? "connected";
            const isHealthyStatus = connStatus === "connected" || connStatus === "syncing";
            const statusLabel =
              connStatus === "connected"
                ? "Connected"
                : connStatus === "expired" || connStatus === "reauth_required"
                  ? "Needs Re-auth"
                  : connStatus === "error"
                    ? "Error"
                    : connStatus;
            const accountLabel =
              manageConn?.accountEmail || manageConn?.accountUsername || manageConn?.displayName;
            const activeServiceCount = selectedConnectorForManage.services.filter(
              (s) => manageConn?.services[s.id]?.enabled ?? s.defaultEnabled
            ).length;
            const allResources = manageConn?.resources || [];
            const selectedResourceCount = allResources.filter((r) => r.selected).length;
            const supportsOAuth = selectedConnectorForManage.authModes.includes("oauth");
            const supportsToken = selectedConnectorForManage.authModes.some(
              (m) => m === "token" || m === "api_key" || m === "custom_mcp"
            );

            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Manage ${selectedConnectorForManage.name}`}
                className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 animate-in fade-in duration-150"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setSelectedConnectorForManage(null);
                }}
              >
                <div
                  className="relative flex h-[84vh] max-h-[740px] w-full max-w-2xl flex-col rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Modal Header */}
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-1)] px-6 py-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <EcosystemLogo id={selectedConnectorForManage.id} name={selectedConnectorForManage.name} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-serif text-lg font-medium text-[var(--text)] truncate">
                            {selectedConnectorForManage.name}
                          </h2>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                              isHealthyStatus
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                                : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                            }`}
                          >
                            {statusLabel}
                          </span>
                          {manageConn?.authMode && (
                            <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] uppercase">
                              {manageConn.authMode === "oauth" ? "OAuth" : "Token"}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                          {accountLabel
                            ? `${accountLabel} · Configure services, resources, and permissions.`
                            : "Configure enabled services, selected resources, and scopes."}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {manageConn?.id && (
                        <button
                          type="button"
                          disabled={isTestingConnection}
                          onClick={() => handleTestConnection(manageConn, selectedConnectorForManage.name)}
                          className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-50 transition-colors cursor-pointer"
                          title="Verify live connection and refresh available tools"
                        >
                          {isTestingConnection ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Zap className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          )}
                          <span>{isTestingConnection ? "Testing..." : "Test"}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Close manage modal"
                        onClick={() => setSelectedConnectorForManage(null)}
                        className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Live Test Result Banner */}
                  {connectionTestResult && (
                    <div
                      className={`mx-6 mt-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                        connectionTestResult.ok
                          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                          : "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {connectionTestResult.ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">{connectionTestResult.message}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConnectionTestResult(null)}
                        className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}

                  {/* Modal Tabs */}
                  <div className="flex items-center gap-1 border-b border-[var(--border)] bg-[var(--surface-1)] px-6 pt-2">
                    {[
                      { id: "services", label: "Services", count: selectedConnectorForManage.services.length },
                      {
                        id: "resources",
                        label: "Resources",
                        count: allResources.length,
                      },
                      { id: "permissions", label: "Permissions" },
                      { id: "danger", label: "Settings" },
                    ].map((tab) => {
                      const active = manageTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setManageTab(tab.id as any)}
                          className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                            active
                              ? "border-[var(--text)] text-[var(--text)] font-semibold"
                              : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text)]"
                          }`}
                        >
                          <span>{tab.label}</span>
                          {tab.count !== undefined && (
                            <span className="rounded-full bg-[var(--surface-2)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)]">
                              {tab.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Modal Body */}
                  <div className="flex-1 overflow-y-auto p-6">
                    {/* ── TAB 1: Services Toggles ────────────────────────── */}
                    {manageTab === "services" && (
                      <div className="space-y-3">
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                          <Info className="h-4 w-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <strong className="font-semibold">Granular Service Control:</strong> Toggling a service off hides its capabilities from AI agents while keeping other services active.
                          </div>
                        </div>

                        {selectedConnectorForManage.services.length > 0 && (
                          <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] px-0.5">
                            <span>
                              {activeServiceCount} of {selectedConnectorForManage.services.length} service
                              {selectedConnectorForManage.services.length === 1 ? "" : "s"} active
                            </span>
                            {selectedConnectorForManage.services.length > 1 && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={togglingServiceId !== null || activeServiceCount === selectedConnectorForManage.services.length}
                                  onClick={() => handleToggleAllServices(selectedConnectorForManage, true)}
                                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-40 cursor-pointer"
                                >
                                  Enable All
                                </button>
                                <button
                                  type="button"
                                  disabled={togglingServiceId !== null || activeServiceCount === 0}
                                  onClick={() => handleToggleAllServices(selectedConnectorForManage, false)}
                                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-40 cursor-pointer"
                                >
                                  Disable All
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {selectedConnectorForManage.services.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-1)] p-6 text-center">
                            <Sparkles className="h-5 w-5 mx-auto text-[var(--text-muted)] mb-2" />
                            <p className="text-xs font-medium text-[var(--text)]">Tools are auto-discovered</p>
                            <p className="mt-1 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                              {selectedConnectorForManage.name} exposes its tools directly from the connected server. Use{" "}
                              <strong>Test</strong> above to verify live tools or <strong>Resources</strong> to filter accessible items.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {selectedConnectorForManage.services.map((service) => {
                              const isEnabled = manageConn?.services[service.id]?.enabled ?? service.defaultEnabled;
                              const isBusy = togglingServiceId === service.id || togglingServiceId === "__all__";

                              return (
                                <div
                                  key={service.id}
                                  className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-3.5 shadow-xs"
                                >
                                  <div className="flex items-start gap-3">
                                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--surface-2)] text-[var(--text)]">
                                      <BrandIcon id={service.icon || service.id || selectedConnectorForManage.id} name={service.name || selectedConnectorForManage.name} className="h-4 w-4" />
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <h4 className="text-xs font-semibold text-[var(--text)]">{service.name}</h4>
                                        {isEnabled && (
                                          <span className="rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                                            Active
                                          </span>
                                        )}
                                      </div>
                                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{service.description}</p>

                                      <div className="mt-2 flex flex-wrap gap-1">
                                        {service.toolNames.map((tn) => (
                                          <span
                                            key={tn}
                                            className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[9px] font-mono text-[var(--text-secondary)]"
                                          >
                                            {tn}
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Toggle switch */}
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={isEnabled}
                                    aria-label={`Toggle ${service.name}`}
                                    disabled={isBusy}
                                    onClick={async () => {
                                      setTogglingServiceId(service.id);
                                      try {
                                        await ecosystemManager.toggleService(
                                          selectedConnectorForManage.id,
                                          service.id,
                                          !isEnabled
                                        );
                                        await refreshIntegrationTools(true);
                                      } catch (err: any) {
                                        onToast?.(`Failed to toggle ${service.name}: ${err?.message || err}`);
                                      } finally {
                                        setTogglingServiceId(null);
                                      }
                                    }}
                                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
                                      isEnabled ? "bg-[var(--text)]" : "bg-[var(--surface-3)]"
                                    }`}
                                  >
                                    <span
                                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-[var(--surface-1)] shadow ring-0 transition duration-200 ease-in-out ${
                                        isEnabled ? "translate-x-4" : "translate-x-0"
                                      }`}
                                    />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* ── TAB 2: Resources Selection ────────────────────── */}
                    {manageTab === "resources" && (
                      <div className="space-y-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h4 className="text-xs font-semibold text-[var(--text)]">
                              Granular Resource Access
                              {allResources.length > 0 && (
                                <span className="ml-1.5 font-normal text-[var(--text-secondary)]">
                                  ({selectedResourceCount} of {allResources.length} selected)
                                </span>
                              )}
                            </h4>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              Select which repositories, drives, or calendars agents can inspect.
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={allResources.length === 0}
                              onClick={() =>
                                ecosystemManager.selectAllResources(selectedConnectorForManage.id, undefined, true)
                              }
                              className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-40 cursor-pointer"
                            >
                              Select All
                            </button>
                            <button
                              type="button"
                              disabled={allResources.length === 0}
                              onClick={() =>
                                ecosystemManager.selectAllResources(selectedConnectorForManage.id, undefined, false)
                              }
                              className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-40 cursor-pointer"
                            >
                              Deselect All
                            </button>
                            <InlineAction
                              size="sm"
                              label="Resources"
                              icon={<RefreshCw size={13} className={isSyncingResources ? "animate-spin text-purple-600" : ""} />}
                              actionText="Sync Now"
                              onAction={() => handleSyncResources(selectedConnectorForManage.id)}
                              className="px-0 w-auto shrink-0"
                            />
                          </div>
                        </div>

                        {/* Resource Search */}
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <input
                            type="text"
                            value={resourceSearch}
                            onChange={(e) => setResourceSearch(e.target.value)}
                            placeholder="Filter resources by name..."
                            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] py-1.5 pl-9 pr-3 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-hover)] focus:outline-none"
                          />
                        </div>

                        {/* Resource Items List */}
                        {(() => {
                          const filtered = allResources.filter(
                            (r) =>
                              r.name.toLowerCase().includes(resourceSearch.toLowerCase()) ||
                              r.serviceId.toLowerCase().includes(resourceSearch.toLowerCase()) ||
                              r.resourceType.toLowerCase().includes(resourceSearch.toLowerCase())
                          );

                          if (filtered.length === 0) {
                            return (
                              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-1)] p-6 text-center">
                                <Layers className="h-5 w-5 mx-auto text-[var(--text-muted)] mb-2" />
                                <p className="text-xs font-medium text-[var(--text)]">
                                  {allResources.length > 0 ? "No matching resources" : "No resources discovered yet"}
                                </p>
                                <p className="mt-1 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                                  {allResources.length > 0
                                    ? "Try clearing your search filter."
                                    : 'Use "Sync Now" to verify the connection and pull what it exposes. Until resources are listed here, everything the connected account can reach is governed by the Services toggles.'}
                                </p>
                              </div>
                            );
                          }

                          return (
                            <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] overflow-hidden">
                              {filtered.map((resource) => {
                                return (
                                  <label
                                    key={resource.id}
                                    className="flex items-center justify-between p-3 hover:bg-[var(--surface-2)]/60 cursor-pointer transition-colors"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={resource.selected}
                                        onChange={(e) =>
                                          ecosystemManager.updateResourceSelection(
                                            selectedConnectorForManage.id,
                                            resource.id,
                                            e.target.checked
                                          )
                                        }
                                        className="h-3.5 w-3.5 rounded border-[var(--border-hover)] text-[var(--text)] focus:ring-[var(--border-hover)] cursor-pointer shrink-0"
                                      />
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-medium text-[var(--text)] truncate">{resource.name}</span>
                                          <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)] shrink-0">
                                            {resource.resourceType}
                                          </span>
                                        </div>
                                        {resource.parentName && (
                                          <span className="text-[10px] text-[var(--text-muted)] truncate block">{resource.parentName}</span>
                                        )}
                                      </div>
                                    </div>

                                    <span className="text-[10px] text-[var(--text-muted)] shrink-0 ml-2">
                                      {resource.lastSyncedAt
                                        ? `Synced ${new Date(resource.lastSyncedAt).toLocaleDateString()}`
                                        : "Cached"}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {/* ── TAB 3: Permissions & Scopes ──────────────────── */}
                    {manageTab === "permissions" && (
                      <div className="space-y-3">
                        {manageConn?.grantedScopes && manageConn.grantedScopes.length > 0 && (
                          <div className="rounded-2xl bg-[var(--surface-1)] border border-[var(--border)] p-4">
                            <div className="text-xs font-semibold text-[var(--text)] mb-1.5">Granted Scopes</div>
                            <div className="flex flex-wrap gap-1.5">
                              {manageConn.grantedScopes.map((scope) => (
                                <span
                                  key={scope}
                                  className="rounded-md bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-mono text-[var(--text-secondary)]"
                                >
                                  {scope}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="rounded-2xl bg-[var(--surface-1)] border border-[var(--border)] p-4">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)] mb-2">
                            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            <span>Security & Permissions</span>
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed mb-3">
                            Tokens are encrypted at rest via AES-GCM. Noska strictly protects external access tokens.
                          </p>

                          {selectedConnectorForManage.services.length === 0 ? (
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Permissions are governed by the scopes granted during authorization.
                            </p>
                          ) : (
                            <div className="space-y-2.5">
                              {selectedConnectorForManage.services.map((s) => (
                                <div key={s.id} className="rounded-xl bg-[var(--surface-1)] p-3 border border-[var(--border)]">
                                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                                    <BrandIcon id={s.icon || s.id || selectedConnectorForManage.id} name={s.name || selectedConnectorForManage.name} className="h-3.5 w-3.5" />
                                    <span>{s.name}</span>
                                  </div>
                                  <div className="mt-2 space-y-1">
                                    {s.permissions.map((p) => (
                                      <div key={p.id} className="flex items-center justify-between text-[11px]">
                                        <span className="text-[var(--text-secondary)]">{p.label}</span>
                                        <span
                                          className={`rounded px-1.5 py-0.5 text-[9px] font-medium uppercase ${
                                            p.type === "admin"
                                              ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                              : p.type === "write"
                                                ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                                : "bg-blue-500/10 text-blue-700 dark:text-blue-300"
                                          }`}
                                        >
                                          {p.type}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* ── TAB 4: Connection & Danger Zone ───────────────── */}
                    {manageTab === "danger" && (
                      <div className="space-y-4">
                        {manageConn && (
                          <div className="rounded-2xl bg-[var(--surface-1)] border border-[var(--border)] p-4 space-y-2">
                            <h4 className="text-xs font-semibold text-[var(--text)]">Connection Details</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                              <div>
                                <span className="text-[var(--text-muted)]">Account: </span>
                                <span className="text-[var(--text)] font-medium">{accountLabel || "Connected account"}</span>
                              </div>
                              <div>
                                <span className="text-[var(--text-muted)]">Auth Mode: </span>
                                <span className="text-[var(--text)] font-medium uppercase">{manageConn.authMode}</span>
                              </div>
                              <div>
                                <span className="text-[var(--text-muted)]">Connected: </span>
                                <span className="text-[var(--text)]">
                                  {manageConn.connectedAt ? new Date(manageConn.connectedAt).toLocaleString() : "—"}
                                </span>
                              </div>
                              <div>
                                <span className="text-[var(--text-muted)]">Last Synced: </span>
                                <span className="text-[var(--text)]">
                                  {manageConn.lastSyncedAt ? new Date(manageConn.lastSyncedAt).toLocaleString() : "Not synced yet"}
                                </span>
                              </div>
                              {manageConn.serverUrl && (
                                <div className="sm:col-span-2 truncate">
                                  <span className="text-[var(--text-muted)]">Server URL: </span>
                                  <span className="font-mono text-[var(--text)]">{manageConn.serverUrl}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="rounded-2xl bg-[var(--surface-1)] border border-[var(--border)] p-4">
                          <h4 className="text-xs font-semibold text-[var(--text)] mb-1">
                            {supportsOAuth ? "Re-authenticate Ecosystem" : "Update Credentials"}
                          </h4>
                          <p className="text-[11px] text-[var(--text-secondary)] mb-3">
                            {supportsOAuth
                              ? "Refresh authorization tokens or request updated scopes."
                              : "Rotate or update the API token or server URL for this connector."}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            {supportsOAuth && (
                              <button
                                type="button"
                                onClick={() => handleOAuthConnect(selectedConnectorForManage)}
                                className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] transition-all cursor-pointer"
                              >
                                Re-authorize with {selectedConnectorForManage.name}
                              </button>
                            )}
                            {supportsToken && (
                              <button
                                type="button"
                                onClick={() => {
                                  const target = selectedConnectorForManage;
                                  setTokenModalConnector(target);
                                  setTokenInput("");
                                  setTokenLabelInput(manageConn?.displayName || `${target.name} Account`);
                                  setServerUrlInput(manageConn?.serverUrl || "");
                                  setTokenError(null);
                                }}
                                className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] transition-all cursor-pointer"
                              >
                                Update API Token
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-4">
                          <h4 className="text-xs font-semibold text-rose-800 dark:text-rose-200 mb-1">Disconnect Ecosystem</h4>
                          <p className="text-[11px] text-rose-700/90 dark:text-rose-300/90 mb-3">
                            Revokes access tokens and removes {selectedConnectorForManage.name} tools from AI agents.
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              handleDisconnect(selectedConnectorForManage.id, selectedConnectorForManage.name)
                            }
                            className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-rose-700 transition-all cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Disconnect {selectedConnectorForManage.name}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}

      {/* ── Manual Token Connect Dialog ─────────────────────────── */}
      {tokenModalConnector &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Connect ${tokenModalConnector.name}`}
            className="fixed inset-0 z-[10060] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 animate-in fade-in duration-150"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setTokenModalConnector(null);
                setTokenError(null);
              }
            }}
          >
            <div
              className="relative w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-5 sm:p-6 shadow-2xl animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[var(--border)]">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <EcosystemLogo id={tokenModalConnector.id} name={tokenModalConnector.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-serif text-base font-semibold text-[var(--text)] truncate">
                      Connect {tokenModalConnector.name}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {tokenModalConnector.id === "custom-mcp"
                        ? "Connect a remote Model Context Protocol server"
                        : "Provide a Personal Access Token or API Key"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTokenModalConnector(null);
                    setTokenError(null);
                  }}
                  className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Form - Fully fitted, zero scroll */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleTokenConnect();
                }}
                className="mt-4 space-y-3.5"
              >
                {tokenModalConnector.id === "custom-mcp" && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--text)] mb-1">
                      Server Endpoint URL <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <Globe className="absolute left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
                      <input
                        type="url"
                        required
                        autoFocus
                        value={serverUrlInput}
                        onChange={(e) => setServerUrlInput(e.target.value)}
                        placeholder="https://mcp.yourdomain.com/sse"
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] pl-9 pr-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-hover)] focus:bg-[var(--surface-1)] focus:ring-2 focus:ring-[var(--border-hover)] focus:outline-none transition-all"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      HTTPS endpoint exposing MCP tools via Server-Sent Events or Stream.
                    </p>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-[var(--text)]">
                      {tokenModalConnector.id === "custom-mcp" ? "Bearer Token (optional for open servers)" : "API Token / Key"}{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    {tokenModalConnector.docsUrl && (
                      <button
                        type="button"
                        onClick={() => openExternal(tokenModalConnector.docsUrl!)}
                        className="text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text)] flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>Docs</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <KeyRound className="absolute left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <input
                      type={showTokenSecret ? "text" : "password"}
                      required={tokenModalConnector.id !== "custom-mcp"}
                      autoFocus={tokenModalConnector.id !== "custom-mcp"}
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="Paste token or API key..."
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] pl-9 pr-10 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-hover)] focus:bg-[var(--surface-1)] focus:ring-2 focus:ring-[var(--border-hover)] focus:outline-none transition-all font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTokenSecret(!showTokenSecret)}
                      className="absolute right-2.5 p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer rounded-lg hover:bg-[var(--surface-2)]/60"
                      tabIndex={-1}
                    >
                      {showTokenSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text)] mb-1">
                    Account Label{" "}
                    {tokenModalConnector.id === "custom-mcp" &&
                    connections.some((co) => co.providerId === "custom-mcp" && co.status === "connected") ? (
                      <span className="text-rose-500">*</span>
                    ) : (
                      <span className="text-[var(--text-muted)] font-normal">(Optional)</span>
                    )}
                  </label>
                  <div className="relative flex items-center">
                    <Tag className="absolute left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      required={
                        tokenModalConnector.id === "custom-mcp" &&
                        connections.some((co) => co.providerId === "custom-mcp" && co.status === "connected")
                      }
                      value={tokenLabelInput}
                      onChange={(e) => setTokenLabelInput(e.target.value)}
                      placeholder="e.g., Personal / Work / Staging"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] pl-9 pr-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-hover)] focus:bg-[var(--surface-1)] focus:ring-2 focus:ring-[var(--border-hover)] focus:outline-none transition-all"
                    />
                  </div>
                </div>

                {tokenModalConnector.id === "custom-mcp" && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--text)] mb-1">
                      Icon (SVG URL) <span className="text-[var(--text-muted)] font-normal">(Optional)</span>
                    </label>
                    <div className="flex items-center gap-2.5">
                      <CustomServerIcon
                        iconUrl={iconUrlInput}
                        name={tokenLabelInput || tokenModalConnector.name}
                        size="md"
                      />
                      <input
                        type="url"
                        value={iconUrlInput}
                        onChange={(e) => setIconUrlInput(e.target.value)}
                        placeholder="https://example.com/icon.svg"
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-hover)] focus:bg-[var(--surface-1)] focus:ring-2 focus:ring-[var(--border-hover)] focus:outline-none transition-all"
                      />
                    </div>
                  </div>
                )}

                {tokenError && (
                  <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 border border-rose-200/80 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{tokenError}</span>
                  </div>
                )}

                {/* Footer Actions */}
                <div className="mt-5 flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => {
                      setTokenModalConnector(null);
                      setTokenError(null);
                    }}
                    className="rounded-xl px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isConnectingToken}
                    className="flex items-center gap-1.5 rounded-xl bg-[var(--text)] px-4 py-2 text-xs font-medium text-white shadow-xs hover:opacity-90 active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {isConnectingToken ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Connecting...</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Save Connection</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
