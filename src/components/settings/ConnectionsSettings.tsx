/**
 * Notion-Style Connections Settings Page
 *
 * Implements a compact, searchable connections catalog with:
 * - Category filter chips
 * - Connected apps section with multi-account support
 * - Discover apps section with capability indicators
 * - App Details slide-over/modal with translated human-readable permissions
 * - Connect, Add another account, Reconnect, and Disconnect actions
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Search,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Plus,
  Trash2,
  RefreshCw,
  Loader2,
  Lock,
  ChevronRight,
  User,
  ShieldCheck,
  Globe,
  SlidersHorizontal,
  X,
  Layers,
  Sparkles,
  Link as LinkIcon,
  AtSign,
  Database,
  ArrowUpRight,
  Terminal,
} from "lucide-react";
import { IntegrationRegistry } from "../../lib/connections/registry";
import { ConnectionsService } from "../../lib/connections/connectionsService";
import type {
  IntegrationProviderDefinition,
  ConnectedAccountInfo,
  ProviderCategory,
} from "../../lib/connections/types";
import { BrandIcon, hasBrandIcon, normalizeBrandKey } from "../../components/BrandIcon";
import { openExternal } from "../../lib/desktop/links";
import { connectorGateway } from "../../lib/connectorGateway";
import {
  HIGGSFIELD_BILLING_LANES,
  getHiggsfieldMcpCreditBalance,
  type HiggsfieldMcpCreditBalance,
} from "../../lib/connections/higgsfieldMcp";

function ProviderIconBadge({ id, name }: { id: string; name: string; brandColor?: string }) {
  const brandKey = normalizeBrandKey(id, name);
  if (!hasBrandIcon(id, name)) {
    return (
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--surface-2)] text-[var(--text)] font-bold text-xs shadow-xs border border-[var(--border)]">
        {name ? name.slice(0, 2).toUpperCase() : "?"}
      </div>
    );
  }
  // Dark/brand tiles for white-mark logos; white tile for colored marks.
  const tile = brandKey.includes("github")
    ? "bg-[var(--text)] text-[var(--bg)]"
    : brandKey.includes("vercel")
      ? "bg-black text-white"
      : brandKey.includes("mcp") || brandKey.includes("custom")
        ? "bg-[var(--text)] text-[var(--bg)]"
        : "bg-[var(--surface-1)] border border-[var(--border)] text-[var(--text)]";
  return (
    <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl shadow-xs ${tile}`}>
      <BrandIcon id={id} name={name} className="h-5.5 w-5.5" />
    </div>
  );
}

export default function ConnectionsSettings({ onToast }: { onToast?: (m: string) => void }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [connectedAccounts, setConnectedAccounts] = useState<ConnectedAccountInfo[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState<IntegrationProviderDefinition | null>(null);
  const [connectingSlug, setConnectingSlug] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [tokenLabel, setTokenLabel] = useState("");
  const [showTokenModal, setShowTokenModal] = useState<IntegrationProviderDefinition | null>(null);
  const [hfCredits, setHfCredits] = useState<(HiggsfieldMcpCreditBalance & { loading?: boolean }) | null>(null);

  // Live gateway OAuth readiness by slug (lowercased). Only explicit
  // `false` gates anything — unknown slugs / offline / older server keep
  // working exactly as before.
  const [oauthBlockedSlugs, setOauthBlockedSlugs] = useState<Set<string>>(new Set());
  useEffect(() => {
    let cancelled = false;
    connectorGateway.listConnectors()
      .then((connectors) => {
        if (cancelled) return;
        setOauthBlockedSlugs(new Set(
          (connectors ?? []).filter((c) => c.oauth_configured === false).map((c) => String(c.slug || "").toLowerCase())
        ));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  /** True when this provider's OAuth button must render as coming-soon:
   *  gateway row exists but its credentials were never configured. */
  const isOAuthBlocked = useCallback((provider: IntegrationProviderDefinition) => {
    if (!provider.capabilities.oauth || oauthBlockedSlugs.size === 0) return false;
    const keys = [provider.slug, provider.id, ...(provider.aliases ?? [])].map((s) => String(s || "").toLowerCase());
    return keys.some((k) => k && oauthBlockedSlugs.has(k));
  }, [oauthBlockedSlugs]);

  const categories = useMemo(() => ["all", ...IntegrationRegistry.getCategories()], []);

  const loadConnections = useCallback(async () => {
    try {
      const accounts = await ConnectionsService.listConnectedAccounts();
      setConnectedAccounts(accounts);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load connected accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConnections();
    return ConnectionsService.subscribe(() => {
      void loadConnections();
    });
  }, [loadConnections]);

  const filteredProviders = useMemo(() => {
    return IntegrationRegistry.search(searchQuery, selectedCategory);
  }, [searchQuery, selectedCategory]);

  const connectedAccountsByProvider = useMemo(() => {
    const map = new Map<string, ConnectedAccountInfo[]>();
    for (const acc of connectedAccounts) {
      if (acc.status === "revoked") continue;
      const list = map.get(acc.providerId.toLowerCase()) || [];
      list.push(acc);
      map.set(acc.providerId.toLowerCase(), list);
    }
    return map;
  }, [connectedAccounts]);

  const connectedProviders = useMemo(() => {
    const slugs = new Set(connectedAccounts.filter((a) => a.status !== "revoked").map((a) => a.providerId.toLowerCase()));
    return IntegrationRegistry.getAll().filter((p) => slugs.has(p.id.toLowerCase()));
  }, [connectedAccounts]);

  const discoverProviders = useMemo(() => {
    const connectedSlugs = new Set(connectedAccounts.filter((a) => a.status !== "revoked").map((a) => a.providerId.toLowerCase()));
    return filteredProviders.filter((p) => !connectedSlugs.has(p.id.toLowerCase()));
  }, [filteredProviders, connectedAccounts]);

  const handleConnect = async (provider: IntegrationProviderDefinition) => {
    if (provider.status === "coming_soon" || isOAuthBlocked(provider)) {
      onToast?.(`${provider.name} connection is coming soon!`);
      return;
    }

    if (provider.capabilities.oauth) {
      setConnectingSlug(provider.id);
      try {
        await ConnectionsService.startOAuthConnect(provider.id);
        onToast?.(`Connecting to ${provider.name}... Complete authorization in your browser.`);
      } catch (err) {
        onToast?.(`Failed to start ${provider.name} OAuth: ${err instanceof Error ? err.message : "Error"}`);
      } finally {
        setConnectingSlug(null);
      }
    } else {
      setShowTokenModal(provider);
    }
  };

  const handleManualTokenSubmit = async () => {
    if (!showTokenModal || !tokenInput.trim()) return;
    const trimmed = tokenInput.trim();
    if (showTokenModal.id === "higgsfield" && !/^[^:\s]+:[^:\s]+$/.test(trimmed)) {
      onToast?.("Higgsfield credentials must be in KEY_ID:KEY_SECRET format.");
      return;
    }
    try {
      await ConnectionsService.connectManualToken({
        providerId: showTokenModal.id,
        token: trimmed,
        label: tokenLabel.trim() || undefined,
      });
      onToast?.(`Connected to ${showTokenModal.name}!`);
      setShowTokenModal(null);
      setTokenInput("");
      setTokenLabel("");
      await loadConnections();
    } catch (err) {
      onToast?.(`Connection failed: ${err instanceof Error ? err.message : "Error"}`);
    }
  };

  const handleDisconnect = async (connectionId: string, name: string) => {
    try {
      await ConnectionsService.disconnectAccount(connectionId);
      onToast?.(`Disconnected ${name}`);
      await loadConnections();
    } catch (err) {
      onToast?.(`Disconnect failed: ${err instanceof Error ? err.message : "Error"}`);
    }
  };

  return (
    <div className="space-y-6 font-sans text-xs max-w-2xl pb-12">
      {/* ── Search & Filter Controls ─────────────────────────── */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search connections by name, description, or capability..."
            className="w-full pl-9 pr-8 py-2.5 bg-[var(--surface-2)] bg-[var(--surface-2)] border border-[var(--border)] rounded-2xl text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-hover)]/40 dark:focus:border-white/25 focus:ring-2 focus:ring-black/5 dark:focus:ring-white/10 transition-all shadow-inner font-medium"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)]/40 dark:hover:text-white transition cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[11px]">
          {categories.map((cat) => {
            const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-xl capitalize transition cursor-pointer font-medium ${
                  isSelected
                    ? "bg-[var(--text)] text-[var(--bg)] shadow-xs dark:bg-[var(--surface-1)] dark:text-[var(--text)]"
                    : "bg-[var(--surface-1)] dark:bg-white/5 border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)] dark:hover:bg-white/10"
                }`}
              >
                {cat === "all" ? "All Categories" : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Connected Apps Section ──────────────────────────── */}
      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-900/20 dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Couldn't load your connections: {loadError}</span>
        </div>
      )}
      {connectedProviders.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider px-1">
            <span>Connected Apps ({connectedProviders.length})</span>
          </div>

          <div className="space-y-3">
            {connectedProviders.map((prov) => {
              const accounts = connectedAccountsByProvider.get(prov.id.toLowerCase()) || [];
              const hasExpired = accounts.some((a) => a.status === "expired");
              const primaryAcc = accounts[0];
              const hfLaneLabel =
                prov.id === "higgsfield" && primaryAcc
                  ? primaryAcc.authMode === "oauth"
                    ? HIGGSFIELD_BILLING_LANES.mcp.label
                    : HIGGSFIELD_BILLING_LANES.byok.label
                  : null;
              return (
                <div
                  key={prov.id}
                  className="rounded-2xl bg-[var(--surface-1)] border border-[var(--border)] p-4 shadow-sm flex items-center justify-between gap-4 transition hover:border-[var(--border-hover)]"
                >
                  <div
                    onClick={() => setSelectedApp(prov)}
                    className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                  >
                    <ProviderIconBadge id={prov.id} name={prov.name} brandColor={prov.brandColor} />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[var(--text)]">{prov.name}</span>
                        {hasExpired ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/30 text-amber-700 dark:text-amber-300">
                            Expired — reconnect
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                            Connected
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                        {hfLaneLabel ?? (accounts.length === 1
                          ? accounts[0].label || accounts[0].accountUsername
                          : `${accounts.length} accounts connected`)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleConnect(prov)}
                      className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--surface-1)] dark:bg-white/5 border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]/60 dark:hover:text-white hover:bg-[var(--surface-2)] dark:hover:bg-white/10 transition cursor-pointer shadow-xs"
                      title="Add another account"
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedApp(prov)}
                      className="px-3 py-1.5 rounded-xl bg-[var(--surface-1)] dark:bg-white/5 border border-[var(--border)] text-[var(--text)] text-xs font-semibold hover:bg-[var(--surface-2)] dark:hover:bg-white/10 transition cursor-pointer flex items-center gap-1 shadow-xs"
                    >
                      <span>Manage</span>
                      <ChevronRight size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Discover Apps Section ───────────────────────────── */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider px-1">
          <span>Discover Connections ({discoverProviders.length})</span>
        </div>

        {discoverProviders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center text-[var(--text-muted)]">
            No connections found matching your search.
          </div>
        ) : (
          <div className="space-y-3">
            {discoverProviders.map((prov) => {
              const isConnecting = connectingSlug === prov.id;
              return (
                <div
                  key={prov.id}
                  className="rounded-2xl bg-[var(--surface-1)] border border-[var(--border)] p-4 shadow-sm flex items-center justify-between gap-4 transition hover:border-[var(--border-hover)] group"
                >
                  <div
                    onClick={() => setSelectedApp(prov)}
                    className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                  >
                    <ProviderIconBadge id={prov.id} name={prov.name} brandColor={prov.brandColor} />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[var(--text)]">{prov.name}</span>
                        <span className="text-[10px] text-[var(--text-secondary)] px-2 py-0.5 rounded-md bg-[var(--surface-1)] dark:bg-white/5 border border-[var(--border)] font-medium">
                          {prov.category}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] line-clamp-1 mt-0.5 leading-relaxed">
                        {prov.description}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {prov.id === "higgsfield" && prov.authModes.includes("token") && prov.capabilities.oauth && (
                      <button
                        type="button"
                        onClick={() => setShowTokenModal(prov)}
                        className="px-3 py-2 rounded-xl bg-[var(--surface-1)] dark:bg-white/5 border border-[var(--border)] text-[var(--text)] text-xs font-semibold hover:bg-[var(--surface-2)] dark:hover:bg-white/10 transition cursor-pointer shadow-xs"
                      >
                        BYOK key
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isConnecting}
                      onClick={() => handleConnect(prov)}
                      className="px-4 py-2 rounded-xl bg-[var(--text)] text-[var(--bg)] text-xs font-semibold hover:bg-black dark:hover:bg-white/90 transition cursor-pointer shadow-xs active:scale-[0.98] flex items-center gap-1.5"
                    >
                      {isConnecting && <Loader2 size={12} className="animate-spin" />}
                      <span>{prov.status === "coming_soon" || isOAuthBlocked(prov) ? "Coming soon" : "Connect"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── App Details Slide-Over / Modal ─────────────────── */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-100">
          <div className="w-full max-w-lg rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] dark:border-white/10 p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-100 font-sans">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <ProviderIconBadge id={selectedApp.id} name={selectedApp.name} brandColor={selectedApp.brandColor} />
                <div>
                  <h3 className="font-bold text-base text-[var(--text)]">{selectedApp.name}</h3>
                  <div className="text-xs text-[var(--text-secondary)] font-medium">{selectedApp.category}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--surface-2)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] hover:text-[var(--text)] transition cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{selectedApp.description}</p>

            {/* Translated Permissions */}
            <div className="space-y-2 p-4 rounded-2xl bg-[var(--surface-1)] border border-[var(--border)]">
              <div className="font-bold text-xs text-[var(--text)] flex items-center gap-1.5">
                <ShieldCheck size={15} className="text-emerald-600 dark:text-emerald-400" />
                <span>What Noska can access:</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[var(--text-secondary)] list-disc list-inside">
                {selectedApp.permissions.map((perm, idx) => (
                  <li key={idx}>{perm}</li>
                ))}
              </ul>
            </div>

            {/* Connected Accounts List */}
            {connectedAccountsByProvider.has(selectedApp.id.toLowerCase()) && (
              <div className="space-y-2">
                <div className="font-bold text-xs text-[var(--text)]">Connected Accounts:</div>
                <div className="space-y-2">
                  {connectedAccountsByProvider.get(selectedApp.id.toLowerCase())?.map((acc) => (
                    <div
                      key={acc.id}
                      className="p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <User size={13} className="text-[var(--text-muted)] shrink-0" />
                          <span className="font-semibold text-[var(--text)] truncate">{acc.label}</span>
                          {selectedApp.id === "higgsfield" && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--surface-1)] dark:bg-white/5 border border-[var(--border)] text-[10px] text-[var(--text-secondary)]">
                              {acc.authMode === "oauth"
                                ? HIGGSFIELD_BILLING_LANES.mcp.shortLabel
                                : HIGGSFIELD_BILLING_LANES.byok.shortLabel}
                            </span>
                          )}
                          {acc.tokenHint && (
                            <span className="text-[10px] text-[var(--text-muted)] font-mono">····{acc.tokenHint}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {selectedApp.id === "higgsfield" && acc.authMode === "oauth" && acc.status === "connected" && (
                            <button
                              type="button"
                              disabled={hfCredits?.loading}
                              onClick={async () => {
                                setHfCredits({ available: false, billingLane: "mcp_plan_credits", loading: true });
                                try {
                                  const res = await getHiggsfieldMcpCreditBalance(acc.connectionId);
                                  setHfCredits(res);
                                } catch (err) {
                                  setHfCredits({
                                    available: false,
                                    billingLane: "mcp_plan_credits",
                                    message: err instanceof Error ? err.message : "Failed to check credits",
                                  });
                                }
                              }}
                              className="px-2 py-1 rounded-lg bg-[var(--surface-1)] dark:bg-white/5 border border-[var(--border)] text-[10px] font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] transition cursor-pointer"
                            >
                              {hfCredits?.loading ? "Checking…" : "Check credits"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDisconnect(acc.id, acc.label)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                            title="Disconnect account"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      {selectedApp.id === "higgsfield" && hfCredits && !hfCredits.loading && (
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {hfCredits.available && typeof hfCredits.credits === "number"
                            ? `Remaining plan credits: ${hfCredits.credits}${hfCredits.plan ? ` (${hfCredits.plan})` : ""}`
                            : hfCredits.message}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
              {selectedApp.websiteUrl ? (
                <button
                  type="button"
                  onClick={() => openExternal(selectedApp.websiteUrl!)}
                  className="flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)]/60 dark:hover:text-white transition cursor-pointer"
                >
                  <span>Provider website</span>
                  <ArrowUpRight size={12} />
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleConnect(selectedApp)}
                  className="px-4 py-2 rounded-xl bg-[var(--text)] text-[var(--bg)] text-xs font-semibold hover:bg-black dark:hover:bg-white/90 transition cursor-pointer shadow-xs active:scale-[0.98]"
                >
                  {connectedAccountsByProvider.has(selectedApp.id.toLowerCase())
                    ? "Connect Another Account"
                    : "Connect"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Manual Token Modal ─────────────────────────────── */}
      {showTokenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-100">
          <div className="w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] dark:border-white/10 p-6 shadow-2xl space-y-4 font-sans">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-[var(--text)]">Connect to {showTokenModal.name}</h3>
              <button
                type="button"
                onClick={() => setShowTokenModal(null)}
                className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--surface-2)] text-[var(--text-secondary)] hover:bg-[var(--surface-3)] transition"
              >
                <X size={14} />
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {showTokenModal.id === "higgsfield"
                ? "Enter your Higgsfield API credentials in KEY_ID:KEY_SECRET format (HF_CREDENTIALS). Stored encrypted server-side and never exposed to the browser."
                : "Paste your Personal Access Token (PAT) or API Key. Tokens are stored encrypted with AES-256 and never exposed."}
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">Account Label (Optional)</label>
                <input
                  type="text"
                  value={tokenLabel}
                  onChange={(e) => setTokenLabel(e.target.value)}
                  placeholder="e.g. Work GitHub / Personal"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-2 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-hover)] transition font-medium"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">
                  {showTokenModal.id === "higgsfield" ? "Higgsfield Credentials (KEY_ID:KEY_SECRET)" : "Token / API Key"}
                </label>
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder={showTokenModal.id === "higgsfield" ? "KEY_ID:KEY_SECRET" : "Paste token..."}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-2 text-xs font-mono text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-hover)] transition"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowTokenModal(null)}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text)]/60 dark:hover:text-white transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleManualTokenSubmit}
                disabled={!tokenInput.trim()}
                className="px-4 py-2 rounded-xl bg-[var(--text)] text-[var(--bg)] text-xs font-semibold hover:bg-black dark:hover:bg-white/90 disabled:opacity-50 transition shadow-xs cursor-pointer active:scale-[0.98]"
              >
                Save & Connect
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
