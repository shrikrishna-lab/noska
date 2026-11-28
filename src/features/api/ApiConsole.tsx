import React, { useState, useEffect, useMemo, useCallback } from "react";
import { isEmojiIcon } from "@/components/PageIcon";
import { motion, AnimatePresence } from "framer-motion";
import { SPRING_PRESETS } from "../motion/MotionSystem";
import { FloatingPortal } from "../../components/ui/FloatingPortal";
import {
  Terminal,
  Play,
  Key,
  Copy,
  Check,
  X,
  Search,
  BookOpen,
  FlaskConical,
  Loader2,
  ShieldCheck,
  Gauge,
  Braces,
  ExternalLink,
  ArrowUpRight,
  ChevronRight,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import ApiKeysManager from "./ApiKeysManager";
import {
  apiBase,
  buildOpenApiSpec,
  buildCurl,
  buildJavaScript,
  buildPython,
  buildTypeScript,
  ENDPOINTS,
  SCOPES,
  type EndpointDoc,
} from "./apiContract";
import { resolvePublicSupabaseUrl } from "./mcpConnect";

const SUPABASE_URL = resolvePublicSupabaseUrl(import.meta.env.VITE_SUPABASE_URL, import.meta.env.PROD);

const METHOD_COLORS: Record<string, string> = {
  GET: "bg-emerald-500/10 text-emerald-500 border-emerald-500/25",
  POST: "bg-sky-500/10 text-sky-500 border-sky-500/25",
  PATCH: "bg-amber-500/10 text-amber-500 border-amber-500/25",
  DELETE: "bg-rose-500/10 text-rose-500 border-rose-500/25",
};

interface RequestLog {
  requestUrl: string;
  method: string;
  requestBody?: string;
  responseHeaders: Array<[string, string]>;
  responseStatus: number;
  statusText: string;
  responseBody: string;
  isJson: boolean;
  byteLength: number;
  latencyMs: number;
}

function groupEndpoints(list: EndpointDoc[]): Array<{ group: string; items: EndpointDoc[] }> {
  const map = new Map<string, EndpointDoc[]>();
  for (const ep of list) {
    const seg = ep.path.split("/").filter(Boolean)[0] ?? "general";
    const label = seg.charAt(0).toUpperCase() + seg.slice(1);
    const arr = map.get(label);
    if (arr) arr.push(ep);
    else map.set(label, [ep]);
  }
  return Array.from(map.entries()).map(([group, items]) => ({ group, items }));
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function ApiConsole({
  pages,
  activePageId,
  currentUserId,
  onClose,
  onToast,
}: {
  pages?: Array<{ id: string; title?: string; icon?: string }>;
  activePageId?: string | null;
  currentUserId?: string | null;
  onClose: () => void;
  onToast?: (message: string) => void;
}) {
  const [tab, setTab] = useState<"playground" | "docs" | "keys">("playground");
  const [selectedEndpointId, setSelectedEndpointId] = useState(ENDPOINTS[0].id);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const openInPlayground = useCallback((id: string) => {
    setSelectedEndpointId(id);
    setTab("playground");
  }, []);

  const base = apiBase(SUPABASE_URL);

  return (
    <FloatingPortal onClose={onClose}>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[9999] pointer-events-auto flex items-center justify-center bg-black/50 p-4 backdrop-blur-[8px] saturate-[120%] sm:p-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 10 }}
        transition={SPRING_PRESETS.soft}
        className="flex h-[min(calc(100vh-40px),780px)] w-[1080px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-3xl border border-[#e8e4db] bg-white text-[#1c1b18] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex shrink-0 items-center gap-3 border-b border-[#e8e4db] bg-[#f8f6f0] px-5 py-3.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#1c1b18] text-white">
            <Terminal size={15} />
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <h2 className="truncate font-serif text-xl font-normal tracking-tight text-[#1c1b18]">Developer Platform</h2>
            <span className="rounded-lg border border-[#e8e4db] bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-[#706c64]">
              v1
            </span>
          </div>

          <nav className="flex items-center gap-1 rounded-xl bg-[#ede8df] p-1">
            {([
              ["playground", "Playground", FlaskConical],
              ["docs", "Docs", BookOpen],
              ["keys", "API Keys", Key],
            ] as const).map(([id, label, Icon]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-white text-[#1c1b18] shadow-xs"
                      : "text-[#706c64] hover:text-[#1c1b18]"
                  }`}
                >
                  <Icon size={12} />
                  {label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Developer Platform"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#ede8df] text-[#706c64] transition hover:bg-[#e4ded3] hover:text-[#1c1b18] cursor-pointer"
          >
            <X size={16} />
          </button>
        </header>

        {tab === "playground" && (
          <Playground
            base={base}
            endpointId={selectedEndpointId}
            setEndpointId={setSelectedEndpointId}
            apiKeyInput={apiKeyInput}
            setApiKeyInput={setApiKeyInput}
            showKey={showKey}
            setShowKey={setShowKey}
            pages={pages ?? []}
            activePageId={activePageId}
            onOpenKeys={() => setTab("keys")}
            onToast={onToast}
          />
        )}

        {tab === "docs" && (
          <DocsPanel base={base} onTryEndpoint={openInPlayground} onToast={onToast} />
        )}

        {tab === "keys" && (
          <div className="flex-1 overflow-y-auto p-5">
            <ApiKeysManager userId={currentUserId} onToast={onToast} />
          </div>
        )}
      </motion.div>
    </motion.div>
    </FloatingPortal>
  );
}

/* ═══ Playground ═══ */

function Playground({
  base,
  endpointId,
  setEndpointId,
  apiKeyInput,
  setApiKeyInput,
  showKey,
  setShowKey,
  pages,
  activePageId,
  onOpenKeys,
  onToast,
}: {
  base: string;
  endpointId: string;
  setEndpointId: (id: string) => void;
  apiKeyInput: string;
  setApiKeyInput: (v: string) => void;
  showKey: boolean;
  setShowKey: (v: boolean) => void;
  pages: Array<{ id: string; title?: string; icon?: string }>;
  activePageId?: string | null;
  onOpenKeys: () => void;
  onToast?: (m: string) => void;
}) {
  const [endpointSearch, setEndpointSearch] = useState("");
  const endpoint = useMemo(
    () => ENDPOINTS.find((e) => e.id === endpointId) ?? ENDPOINTS[0],
    [endpointId],
  );

  const groupedEndpoints = useMemo(() => {
    const q = endpointSearch.trim().toLowerCase();
    const list = q
      ? ENDPOINTS.filter(
          (e) =>
            e.path.toLowerCase().includes(q) ||
            e.method.toLowerCase().includes(q) ||
            e.summary.toLowerCase().includes(q),
        )
      : ENDPOINTS;
    return groupEndpoints(list);
  }, [endpointSearch]);

  const nonBodyParams = useMemo(
    () => (endpoint.params ?? []).filter((p) => p.in !== "body"),
    [endpoint],
  );
  const hasBody = useMemo(
    () => (endpoint.params ?? []).some((p) => p.in === "body") || Boolean(endpoint.sampleBody),
    [endpoint],
  );

  const [params, setParams] = useState<Record<string, string>>({});
  const [bodyText, setBodyText] = useState(endpoint.sampleBody ?? "");
  const [reqTab, setReqTab] = useState<"params" | "body" | "code">("params");
  const [codeLang, setCodeLang] = useState<"curl" | "js" | "python" | "ts">("curl");
  const [resTab, setResTab] = useState<"body" | "headers">("body");
  const [sending, setSending] = useState(false);
  const [log, setLog] = useState<RequestLog | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setBodyText(endpoint.sampleBody ?? "");
    const defaults: Record<string, string> = {};
    for (const p of endpoint.params ?? []) {
      if (p.in === "path" && p.name === "id") defaults[p.name] = activePageId || pages[0]?.id || "";
      if (p.in === "query" && p.name === "page_id") defaults[p.name] = activePageId || pages[0]?.id || "";
    }
    setParams(defaults);
    setLog(null);
    setResTab("body");
    if ((endpoint.params ?? []).some((p) => p.in !== "body")) {
      setReqTab("params");
    } else if (endpoint.sampleBody) {
      setReqTab("body");
    } else {
      setReqTab("code");
    }
  }, [endpointId]); // eslint-disable-line react-hooks/exhaustive-deps

  const resolvedPath = endpoint.path.replace(
    /:(\w+)/g,
    (_, name) => params[name]?.trim() || `{${name}}`,
  );
  const queryPairs = (endpoint.params ?? []).filter(
    (p) => p.in === "query" && (params[p.name] ?? "") !== "",
  );
  const fullUrl = `${base}${resolvedPath}${
    queryPairs.length
      ? "?" + queryPairs.map((p) => `${p.name}=${encodeURIComponent(params[p.name])}`).join("&")
      : ""
  }`;

  const copyText = async (id: string, text: string, label: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
    onToast?.(`${label} copied`);
  };

  const send = useCallback(async () => {
    if (sending) return;
    if (!apiKeyInput.trim()) {
      onToast?.("Paste an API key first — or create one in API Keys.");
      return;
    }
    for (const p of endpoint.params ?? []) {
      if (p.in === "path" && p.required && !params[p.name]?.trim()) {
        onToast?.(`Fill in :${p.name}`);
        setReqTab("params");
        return;
      }
    }
    let parsedBody: string | undefined;
    if (bodyText.trim() && endpoint.method !== "GET") {
      try {
        parsedBody = JSON.stringify(JSON.parse(bodyText));
      } catch {
        onToast?.("Request body is not valid JSON.");
        setReqTab("body");
        return;
      }
    }

    setSending(true);
    setLog(null);
    const started = performance.now();
    try {
      const res = await fetch(fullUrl, {
        method: endpoint.method,
        headers: {
          Authorization: `Bearer ${apiKeyInput.trim()}`,
          ...(parsedBody ? { "Content-Type": "application/json" } : {}),
        },
        body: parsedBody,
      });
      const latencyMs = Math.round(performance.now() - started);
      const headers: Array<[string, string]> = [];
      res.headers.forEach((value, name) => {
        headers.push([name, value]);
      });
      headers.sort((a, b) => a[0].localeCompare(b[0]));
      const text = await res.text();
      const byteLength = new Blob([text]).size;
      let pretty = text;
      let isJson = false;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
        isJson = true;
      } catch {
        // plain text response
      }
      setLog({
        requestUrl: fullUrl,
        method: endpoint.method,
        requestBody: parsedBody ? JSON.stringify(JSON.parse(parsedBody), null, 2) : undefined,
        responseHeaders: headers,
        responseStatus: res.status,
        statusText: res.statusText || String(res.status),
        responseBody: pretty || "(empty)",
        isJson,
        byteLength,
        latencyMs,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "The request could not be completed.";
      setLog({
        requestUrl: fullUrl,
        method: endpoint.method,
        requestBody: parsedBody,
        responseHeaders: [],
        responseStatus: 0,
        statusText: "Network error",
        responseBody: msg,
        isJson: false,
        byteLength: msg.length,
        latencyMs: Math.round(performance.now() - started),
      });
    } finally {
      setSending(false);
    }
  }, [sending, apiKeyInput, endpoint, params, bodyText, fullUrl, onToast]);

  // Cmd/Ctrl + Enter sends the request
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        send();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [send]);

  const codeSnippet = useMemo(() => {
    const body = bodyText.trim() && endpoint.method !== "GET" ? bodyText : undefined;
    if (codeLang === "curl") return buildCurl(base, endpoint, params, "<your-api-key>", body);
    if (codeLang === "js") return buildJavaScript(base, endpoint, params, "<your-api-key>", body);
    if (codeLang === "python") return buildPython(base, endpoint, params, "<your-api-key>", body);
    return buildTypeScript(base, endpoint, params, "${process.env.NOSKA_API_KEY}", body);
  }, [codeLang, base, endpoint, params, bodyText]);

  const formatBodyJson = () => {
    if (!bodyText.trim()) return;
    try {
      setBodyText(JSON.stringify(JSON.parse(bodyText), null, 2));
    } catch {
      onToast?.("Invalid JSON — fix syntax before formatting.");
    }
  };

  return (
    <div className="flex min-h-0 flex-1 bg-white text-[#1c1b18]">
      {/* Left Sidebar: Grouped Endpoints */}
      <aside className="hidden w-[256px] shrink-0 flex-col border-r border-[#e8e4db] bg-[#f8f6f0] md:flex select-none">
        <div className="border-b border-[#e8e4db] p-3">
          <div className="relative">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8c887f]" />
            <input
              value={endpointSearch}
              onChange={(e) => setEndpointSearch(e.target.value)}
              placeholder="Filter endpoints..."
              className="w-full rounded-xl border border-[#e8e4db] bg-white py-1.5 pl-8 pr-7 text-xs text-[#1c1b18] placeholder:text-[#8c887f] focus:border-[#1c1b18]/40 focus:outline-none"
            />
            {endpointSearch && (
              <button
                type="button"
                onClick={() => setEndpointSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8c887f] hover:text-[#1c1b18]"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3 scrollbar-none">
          {groupedEndpoints.length === 0 ? (
            <div className="px-2 py-6 text-center text-xs text-[#8c887f]">
              No matching endpoints
            </div>
          ) : (
            groupedEndpoints.map(({ group, items }) => (
              <div key={group}>
                <div className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-[#8c887f]">
                  {group}
                </div>
                <div className="space-y-0.5">
                  {items.map((e) => {
                    const active = e.id === endpointId;
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => setEndpointId(e.id)}
                        className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                          active
                            ? "bg-[#ede8df] text-[#1c1b18]"
                            : "text-[#706c64] hover:bg-[#ede8df]/60 hover:text-[#1c1b18]"
                        }`}
                      >
                        <span
                          className={`w-11 shrink-0 rounded-md border px-1 py-0.5 text-center font-mono text-[9px] font-bold ${METHOD_COLORS[e.method]}`}
                        >
                          {e.method}
                        </span>
                        <span className={`truncate font-mono text-[11px] ${active ? "font-semibold" : ""}`}>
                          {e.path.replace(/:(\w+)/g, "{$1}")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col bg-white">
        {/* Top URL Bar + Auth Strip */}
        <div className="shrink-0 space-y-2.5 border-b border-[#e8e4db] bg-[#f8f6f0]/60 p-4">
          {/* Mobile selector */}
          <div className="md:hidden">
            <select
              value={endpointId}
              onChange={(e) => setEndpointId(e.target.value)}
              className="w-full rounded-xl border border-[#e8e4db] bg-white px-3 py-2 font-mono text-xs text-[#1c1b18]"
            >
              {ENDPOINTS.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.method} {e.path.replace(/:(\w+)/g, "{$1}")}
                </option>
              ))}
            </select>
          </div>

          {/* Method + URL + Send */}
          <div className="flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#e8e4db] bg-white px-3 py-1.5 focus-within:border-[#1c1b18]/40">
              <span
                className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${METHOD_COLORS[endpoint.method]}`}
              >
                {endpoint.method}
              </span>
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-[#1c1b18]" title={fullUrl}>
                {fullUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText("url", fullUrl, "URL")}
                title="Copy full URL"
                className="shrink-0 rounded-lg p-1 text-[#8c887f] hover:bg-[#ede8df] hover:text-[#1c1b18] cursor-pointer"
              >
                {copiedId === "url" ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              </button>
            </div>

            <button
              type="button"
              onClick={send}
              disabled={sending}
              className="flex shrink-0 items-center gap-2 rounded-xl bg-[#1c1b18] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#33312c] disabled:opacity-50 cursor-pointer"
            >
              {sending ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              <span>Send</span>
              <kbd className="hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[9px] font-normal sm:inline">
                ⌘↵
              </kbd>
            </button>
          </div>

          {/* Compact Auth Strip */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex min-w-[220px] flex-1 items-center">
              <Key size={12} className="pointer-events-none absolute left-2.5 text-[#8c887f]" />
              <input
                type={showKey ? "text" : "password"}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="Bearer token (nsk_…)"
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-xl border border-[#e8e4db] bg-white py-1.5 pl-7 pr-14 font-mono text-[11px] text-[#1c1b18] placeholder:text-[#8c887f] focus:border-[#1c1b18]/40 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-1.5 rounded-lg px-1.5 py-0.5 text-[10px] font-medium text-[#706c64] hover:bg-[#ede8df] hover:text-[#1c1b18] cursor-pointer"
              >
                {showKey ? "Hide" : "Show"}
              </button>
            </div>

            {apiKeyInput.trim() ? (
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/20 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-700">
                <ShieldCheck size={11} /> Ready
              </span>
            ) : (
              <span className="text-[10px] text-[#8c887f]">In-memory only</span>
            )}

            <button
              type="button"
              onClick={onOpenKeys}
              className="flex items-center gap-1 rounded-xl border border-[#e8e4db] bg-white px-2.5 py-1 text-[11px] font-medium text-[#706c64] hover:bg-[#ede8df] hover:text-[#1c1b18] cursor-pointer"
            >
              <Key size={11} /> Manage keys
            </button>
          </div>
        </div>

        {/* Scrollable Request + Response Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 scrollbar-thin">
          {/* Endpoint summary + scope */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#706c64]">{endpoint.description}</p>
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#e8e4db] bg-[#f8f6f0] px-2.5 py-0.5 font-mono text-[10px] text-[#706c64]">
              scope: <strong className="text-[#1c1b18]">{endpoint.scope}</strong>
            </span>
          </div>

          {/* Request Configuration Tabs */}
          <div className="overflow-hidden rounded-2xl border border-[#e8e4db] bg-[#f8f6f0]">
            <div className="flex items-center justify-between border-b border-[#e8e4db] bg-[#f8f6f0] px-3.5 py-2">
              <div className="flex items-center gap-1 rounded-xl bg-[#ede8df] p-0.5">
                {nonBodyParams.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setReqTab("params")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      reqTab === "params"
                        ? "bg-white text-[#1c1b18] shadow-xs"
                        : "text-[#706c64] hover:text-[#1c1b18]"
                    }`}
                  >
                    Params{" "}
                    <span className="ml-0.5 font-mono text-[10px] text-[#8c887f]">
                      ({nonBodyParams.length})
                    </span>
                  </button>
                )}
                {hasBody && (
                  <button
                    type="button"
                    onClick={() => setReqTab("body")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      reqTab === "body"
                        ? "bg-white text-[#1c1b18] shadow-xs"
                        : "text-[#706c64] hover:text-[#1c1b18]"
                    }`}
                  >
                    Body
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReqTab("code")}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    reqTab === "code"
                      ? "bg-white text-[#1c1b18] shadow-xs"
                      : "text-[#706c64] hover:text-[#1c1b18]"
                  }`}
                >
                  Code
                </button>
              </div>

              {reqTab === "body" && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={formatBodyJson}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium text-[#706c64] hover:bg-[#ede8df] hover:text-[#1c1b18] cursor-pointer"
                  >
                    <Sparkles size={10} /> Format
                  </button>
                  {endpoint.sampleBody && (
                    <button
                      type="button"
                      onClick={() => setBodyText(endpoint.sampleBody ?? "")}
                      className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium text-[#706c64] hover:bg-[#ede8df] hover:text-[#1c1b18] cursor-pointer"
                    >
                      <RotateCcw size={10} /> Reset
                    </button>
                  )}
                </div>
              )}

              {reqTab === "code" && (
                <div className="flex items-center gap-1">
                  {([
                    ["curl", "cURL"],
                    ["js", "JS"],
                    ["python", "Python"],
                    ["ts", "TS"],
                  ] as const).map(([lang, label]) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setCodeLang(lang)}
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                        codeLang === lang
                          ? "bg-[#1c1b18] text-white"
                          : "text-[#706c64] hover:bg-[#ede8df]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => copyText("snippet", codeSnippet, codeLang.toUpperCase())}
                    className="ml-1 flex items-center gap-1 rounded-lg border border-[#e8e4db] bg-white px-2 py-0.5 text-[10px] font-medium text-[#706c64] hover:text-[#1c1b18] cursor-pointer"
                  >
                    {copiedId === "snippet" ? <Check size={10} className="text-emerald-600" /> : <Copy size={10} />}
                    Copy
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white p-4">
              {reqTab === "params" && nonBodyParams.length > 0 && (
                <div className="divide-y divide-[#e8e4db]">
                  {nonBodyParams.map((p) => (
                    <div key={p.name} className="grid grid-cols-1 gap-2 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[150px_1fr] sm:items-start">
                      <div className="pt-1">
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono text-xs font-semibold text-[#1c1b18]">
                            {p.in === "path" ? `:${p.name}` : p.name}
                          </code>
                          {p.required && <span className="text-[10px] font-bold text-rose-600">*</span>}
                        </div>
                        <span className="font-mono text-[10px] text-[#8c887f]">
                          {p.in} · {p.type}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex gap-2">
                          {p.type === "boolean" ? (
                            <select
                              value={params[p.name] ?? ""}
                              onChange={(e) => setParams((prev) => ({ ...prev, [p.name]: e.target.value }))}
                              className="w-full rounded-xl border border-[#e8e4db] bg-[#f8f6f0] px-2.5 py-1.5 font-mono text-xs text-[#1c1b18] focus:border-[#1c1b18]/40 focus:outline-none"
                            >
                              <option value="">(unset)</option>
                              <option value="true">true</option>
                              <option value="false">false</option>
                            </select>
                          ) : (
                            <input
                              value={params[p.name] ?? ""}
                              onChange={(e) => setParams((prev) => ({ ...prev, [p.name]: e.target.value }))}
                              placeholder={`Enter ${p.name}…`}
                              className="w-full rounded-xl border border-[#e8e4db] bg-[#f8f6f0] px-2.5 py-1.5 font-mono text-xs text-[#1c1b18] placeholder:text-[#8c887f] focus:border-[#1c1b18]/40 focus:outline-none"
                            />
                          )}

                          {["id", "page_id"].includes(p.name) && pages.length > 0 && (
                            <select
                              value={params[p.name] ?? ""}
                              onChange={(e) => setParams((prev) => ({ ...prev, [p.name]: e.target.value }))}
                              className="max-w-[160px] shrink-0 rounded-xl border border-[#e8e4db] bg-[#f8f6f0] px-2 py-1.5 text-[11px] text-[#706c64] focus:outline-none"
                            >
                              <option value="">Pick page…</option>
                              {pages.slice(0, 50).map((pg) => (
                                <option key={pg.id} value={pg.id}>
                                  {isEmojiIcon(pg.icon) ? pg.icon : "📄"} {pg.title || "(Untitled)"}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <p className="text-[11px] leading-snug text-[#706c64]">{p.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {reqTab === "body" && hasBody && (
                <textarea
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  rows={6}
                  spellCheck={false}
                  className="w-full resize-y rounded-xl border border-[#e8e4db] bg-[#f8f6f0] p-3 font-mono text-xs leading-relaxed text-[#1c1b18] focus:border-[#1c1b18]/40 focus:outline-none"
                />
              )}

              {reqTab === "code" && (
                <pre className="overflow-x-auto rounded-xl border border-[#e8e4db] bg-[#f8f6f0] p-3 font-mono text-[11px] leading-relaxed text-[#1c1b18]">
                  {codeSnippet}
                </pre>
              )}
            </div>
          </div>

          {/* Response Viewer */}
          <div className="overflow-hidden rounded-2xl border border-[#e8e4db] bg-[#f8f6f0]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8e4db] bg-[#f8f6f0] px-3.5 py-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#8c887f]">
                  Response
                </span>
                {log && (
                  <div className="flex items-center gap-1 rounded-lg bg-[#ede8df] p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setResTab("body")}
                      className={`rounded-md px-2 py-0.5 font-medium cursor-pointer ${
                        resTab === "body" ? "bg-white text-[#1c1b18] shadow-xs" : "text-[#706c64]"
                      }`}
                    >
                      Body
                    </button>
                    <button
                      type="button"
                      onClick={() => setResTab("headers")}
                      className={`rounded-md px-2 py-0.5 font-medium cursor-pointer ${
                        resTab === "headers" ? "bg-white text-[#1c1b18] shadow-xs" : "text-[#706c64]"
                      }`}
                    >
                      Headers ({log.responseHeaders.length})
                    </button>
                  </div>
                )}
              </div>

              {log && (
                <div className="flex items-center gap-2 font-mono text-[10px]">
                  <span
                    className={`rounded-md border px-2 py-0.5 font-bold ${
                      log.responseStatus >= 200 && log.responseStatus < 300
                        ? "border-emerald-600/20 bg-emerald-500/10 text-emerald-700"
                        : "border-rose-600/20 bg-rose-500/10 text-rose-700"
                    }`}
                  >
                    {log.responseStatus === 0 ? "ERR" : log.responseStatus} · {log.statusText}
                  </span>
                  <span className="text-[#8c887f]">{log.latencyMs} ms</span>
                  <span className="text-[#8c887f]">{formatBytes(log.byteLength)}</span>
                  <button
                    type="button"
                    onClick={() => copyText("res", log.responseBody, "Response")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#e8e4db] bg-white px-2 py-0.5 font-sans text-[10px] font-medium text-[#706c64] hover:text-[#1c1b18] cursor-pointer"
                  >
                    {copiedId === "res" ? <Check size={10} className="text-emerald-600" /> : <Copy size={10} />}
                    Copy
                  </button>
                </div>
              )}
            </div>

            <div className="max-h-[300px] min-h-[150px] overflow-auto bg-white p-4 font-mono text-xs">
              {sending ? (
                <div className="flex h-[120px] items-center justify-center gap-2 text-[#8c887f]">
                  <Loader2 size={14} className="animate-spin" />
                  Sending request…
                </div>
              ) : log ? (
                resTab === "headers" ? (
                  log.responseHeaders.length === 0 ? (
                    <div className="py-8 text-center text-[#8c887f]">No response headers exposed.</div>
                  ) : (
                    <div className="space-y-1 text-[11px]">
                      {log.responseHeaders.map(([k, v]) => (
                        <div key={k} className="flex gap-3 border-b border-[#e8e4db]/70 py-1 last:border-0">
                          <span className="w-48 shrink-0 font-semibold text-[#1c1b18]">{k}</span>
                          <span className="break-all text-[#706c64]">{v}</span>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <>
                    {log.responseStatus === 0 && (
                      <div className="mb-3 rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 font-sans text-[11px] text-rose-700">
                        Network or CORS preflight failed. Verify your connection and that{" "}
                        <code className="font-mono">api-v1</code> is reachable from this origin.
                      </div>
                    )}
                    {log.isJson ? (
                      <JsonHighlight text={log.responseBody} />
                    ) : (
                      <pre className="whitespace-pre-wrap leading-relaxed text-[#1c1b18]">{log.responseBody}</pre>
                    )}
                  </>
                )
              ) : (
                <div className="flex h-[120px] flex-col items-center justify-center gap-1 text-center font-sans text-xs text-[#8c887f]">
                  <span>
                    Click <strong className="text-[#1c1b18]">Send</strong> or press{" "}
                    <kbd className="rounded-md border border-[#e8e4db] bg-[#f8f6f0] px-1.5 py-0.5 font-mono text-[10px] text-[#1c1b18]">
                      ⌘↵
                    </kbd>{" "}
                    to run <code className="font-mono text-[#1c1b18]">{endpoint.method} {endpoint.path}</code>
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══ Lightweight JSON Syntax Highlighter ═══ */

function JsonHighlight({ text }: { text: string }) {
  const tokens = useMemo(() => {
    const regex = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;
    const parts: Array<{ text: string; cls?: string }> = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ text: text.slice(lastIndex, match.index) });
      }
      const val = match[0];
      let cls = "text-amber-700"; // number
      if (val.startsWith('"')) {
        cls = match[2] ? "text-sky-700" : "text-emerald-700";
      } else if (val === "true" || val === "false") {
        cls = "text-violet-700";
      } else if (val === "null") {
        cls = "text-[#8c887f]";
      }
      parts.push({ text: val, cls });
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < text.length) {
      parts.push({ text: text.slice(lastIndex) });
    }
    return parts;
  }, [text]);

  return (
    <pre className="whitespace-pre-wrap leading-relaxed text-[var(--text)]">
      {tokens.map((t, i) =>
        t.cls ? (
          <span key={i} className={t.cls}>
            {t.text}
          </span>
        ) : (
          <React.Fragment key={i}>{t.text}</React.Fragment>
        ),
      )}
    </pre>
  );
}

/* ═══ Docs ═══ */

function DocsPanel({
  base,
  onTryEndpoint,
  onToast,
}: {
  base: string;
  onTryEndpoint: (id: string) => void;
  onToast?: (m: string) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(ENDPOINTS[0].id);
  const grouped = useMemo(() => groupEndpoints(ENDPOINTS), []);

  const copy = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    onToast?.(`${label} copied`);
  };

  const mcpSnippet = `{
  "mcpServers": {
    "noska": {
      "url": "${base.replace("/api-v1", "")}/mcp",
      "headers": { "Authorization": "Bearer nsk_…" }
    }
  }
}`;

  return (
    <div className="flex-1 overflow-y-auto bg-white p-6 text-[#1c1b18] scrollbar-thin">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Top grid: Auth + MCP */}
        <div className="grid gap-4 md:grid-cols-2">
          <Section icon={<ShieldCheck size={14} />} title="Authentication & Base URL">
            <CopyableCode label="Base URL" code={base} onCopy={() => copy(base, "Base URL")} />
            <CopyableCode
              label="Header"
              code="Authorization: Bearer nsk_yourkeyhere"
              onCopy={() => copy("Authorization: Bearer nsk_yourkeyhere", "Auth header")}
            />
            <p className="mt-2.5 text-[11px] leading-relaxed text-[#706c64]">
              Keys are scoped to your workspace and permissions (<code className="font-mono text-[#1c1b18]">pages:read</code>,{" "}
              <code className="font-mono text-[#1c1b18]">tasks:write</code>) and take effect immediately on revoke or expiry.
            </p>
          </Section>

          <Section icon={<ExternalLink size={14} />} title="MCP Client Setup">
            <p className="text-[11px] leading-relaxed text-[#706c64]">
              Connect Claude Desktop, Cursor, or any MCP client using your API key:
            </p>
            <CopyableCode label="mcpServers" code={mcpSnippet} onCopy={() => copy(mcpSnippet, "MCP config")} />
          </Section>
        </div>

        {/* Rate limits & Errors */}
        <div className="grid gap-4 md:grid-cols-2">
          <Section icon={<Gauge size={14} />} title="Rate Limits & Pagination">
            <ul className="space-y-1.5 text-xs text-[#706c64]">
              <li>
                <strong className="text-[#1c1b18]">60 req/min</strong> per key · headers:{" "}
                <code className="font-mono text-[11px] text-[#1c1b18]">X-RateLimit-Remaining</code>,{" "}
                <code className="font-mono text-[11px] text-[#1c1b18]">Retry-After</code>
              </li>
              <li>
                Pagination: <code className="font-mono text-[11px] text-[#1c1b18]">limit</code> (1–100) &{" "}
                <code className="font-mono text-[11px] text-[#1c1b18]">offset</code> →{" "}
                <code className="font-mono text-[11px] text-[#1c1b18]">{`{ data, meta: { has_more } }`}</code>
              </li>
              <li>
                Idempotency: <code className="font-mono text-[11px] text-[#1c1b18]">Idempotency-Key</code> header on{" "}
                <code className="font-mono text-[11px] text-[#1c1b18]">POST</code> (24h replay cache)
              </li>
            </ul>
          </Section>

          <Section icon={<Braces size={14} />} title="Error Codes">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              {[
                ["400", "invalid_request"],
                ["401", "unauthorized / invalid_key"],
                ["403", "insufficient_scope"],
                ["404", "not_found"],
                ["429", "rate_limited"],
              ].map(([status, code]) => (
                <div key={code} className="flex items-center gap-2">
                  <span className="rounded-md border border-[#e8e4db] bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#1c1b18]">
                    {status}
                  </span>
                  <span className="truncate font-mono text-[#706c64]">{code}</span>
                </div>
              ))}
            </div>
          </Section>
        </div>

        {/* Endpoints grouped */}
        <Section icon={<Terminal size={14} />} title={`Endpoints (${ENDPOINTS.length})`}>
          <div className="space-y-4">
            {grouped.map(({ group, items }) => (
              <div key={group}>
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8c887f]">
                  {group}
                </div>
                <div className="space-y-1.5">
                  {items.map((ep) => (
                    <EndpointDocRow
                      key={ep.id}
                      ep={ep}
                      open={openId === ep.id}
                      onToggle={() => setOpenId(openId === ep.id ? null : ep.id)}
                      onTry={() => onTryEndpoint(ep.id)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* OpenAPI & Scopes */}
        <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
          <Section icon={<ExternalLink size={14} />} title="OpenAPI 3.1">
            <p className="text-xs leading-relaxed text-[#706c64]">
              Export the machine-readable schema for Postman, Insomnia, or SDK generation.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(buildOpenApiSpec(base), null, 2)], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "noska-openapi.json";
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="rounded-xl bg-[#1c1b18] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#33312c] cursor-pointer"
              >
                Download JSON
              </button>
              <button
                type="button"
                onClick={() => copy(JSON.stringify(buildOpenApiSpec(base), null, 2), "OpenAPI spec")}
                className="rounded-xl border border-[#e8e4db] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1c1b18] hover:bg-[#ede8df] cursor-pointer"
              >
                Copy JSON
              </button>
            </div>
          </Section>

          <Section icon={<Key size={14} />} title="Scopes">
            <div className="grid max-h-[220px] gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {SCOPES.map((s) => (
                <div key={s.id} className="flex items-baseline gap-2 text-[11px]">
                  <code
                    className={`shrink-0 rounded-md border border-[#e8e4db] bg-white px-1.5 py-0.5 font-mono text-[10px] ${
                      s.id.endsWith("write") || s.id.endsWith("run")
                        ? "text-amber-700"
                        : "text-emerald-700"
                    }`}
                  >
                    {s.id}
                  </code>
                  <span className="truncate text-[#706c64]" title={s.description}>
                    {s.description}
                  </span>
                </div>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] p-4">
      <h3 className="mb-2.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#1c1b18]">
        <span className="text-[#706c64]">{icon}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function CopyableCode({ label, code, onCopy }: { label: string; code: string; onCopy: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="group relative mt-2 overflow-hidden rounded-xl border border-[#e8e4db] bg-white">
      <div className="flex items-center justify-between border-b border-[#e8e4db] bg-[#f8f6f0]/60 px-3 py-1 text-[10px] text-[#8c887f]">
        <span className="font-mono">{label}</span>
        <button
          type="button"
          onClick={() => {
            onCopy();
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="flex items-center gap-1 text-[10px] text-[#706c64] hover:text-[#1c1b18] cursor-pointer"
        >
          {copied ? <Check size={10} className="text-emerald-600" /> : <Copy size={10} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-[#1c1b18]">{code}</pre>
    </div>
  );
}

function EndpointDocRow({
  ep,
  open,
  onToggle,
  onTry,
}: {
  ep: EndpointDoc;
  open: boolean;
  onToggle: () => void;
  onTry: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#e8e4db] bg-white">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-[#f8f6f0] cursor-pointer"
      >
        <ChevronRight
          size={12}
          className={`shrink-0 text-[#8c887f] transition-transform ${open ? "rotate-90" : ""}`}
        />
        <span className={`w-12 shrink-0 rounded-md border px-1.5 py-0.5 text-center font-mono text-[9px] font-bold ${METHOD_COLORS[ep.method]}`}>
          {ep.method}
        </span>
        <code className="font-mono text-xs font-semibold text-[#1c1b18]">
          {ep.path.replace(/:(\w+)/g, "{$1}")}
        </code>
        <span className="ml-auto hidden truncate text-[11px] text-[#8c887f] sm:block">{ep.summary}</span>
        <code className="ml-2 hidden shrink-0 rounded-md bg-[#f8f6f0] px-1.5 py-0.5 font-mono text-[9px] text-[#706c64] sm:block">
          {ep.scope}
        </code>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <div className="border-t border-[#e8e4db] bg-white px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs leading-relaxed text-[#706c64]">{ep.description}</p>
                <button
                  type="button"
                  onClick={onTry}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#1c1b18] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#33312c] cursor-pointer"
                >
                  Try in Playground <ArrowUpRight size={11} />
                </button>
              </div>
              {(ep.params ?? []).length > 0 && (
                <table className="mt-2.5 w-full text-left text-[11px]">
                  <thead>
                    <tr className="text-[9px] uppercase tracking-wider text-[#8c887f]">
                      <th className="py-1 pr-3 font-semibold">Param</th>
                      <th className="py-1 pr-3 font-semibold">In</th>
                      <th className="py-1 pr-3 font-semibold">Type</th>
                      <th className="py-1 font-semibold">Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(ep.params ?? []).map((p) => (
                      <tr key={`${p.in}-${p.name}`} className="border-t border-[#e8e4db]/70 align-top">
                        <td className="py-1.5 pr-3 font-mono font-semibold text-[#1c1b18]">
                          {p.name}
                          {p.required ? "*" : ""}
                        </td>
                        <td className="py-1.5 pr-3 text-[#706c64]">{p.in}</td>
                        <td className="py-1.5 pr-3 font-mono text-[#706c64]">{p.type}</td>
                        <td className="py-1.5 text-[#706c64]">{p.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {ep.sampleBody && (
                <pre className="mt-2.5 overflow-x-auto rounded-xl border border-[#e8e4db] bg-[#f8f6f0] p-3 font-mono text-[11px] leading-relaxed text-[#1c1b18]">
                  {ep.sampleBody}
                </pre>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
