import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Plus, Loader2, Sparkles } from "lucide-react";
import { createWorkspaceRow } from "../../features/workspaces/service";

const ICONS = ["🚀", "⚡", "🏢", "🌿", "📐", "🎨", "🧠", "📓"];

const ASCII_GLYPHS = ["+", "·", "×", "◇", "○", "/", "\\", "—", "✦", "#"];

const ASCII_CLOUDS = [
  "      .---.          .-~~~-.          .---.      ",
  "   .-(     )-.    .-(       )-.    .-(     )-.   ",
  "  (   NOSKA   )  (      AI     )  (  WORKSPACE )  ",
  "   '-(_____)-'    '-(_______)-'    '-(_____)-'   ",
];

function buildAsciiBackdrop(tick: number): string[] {
  const rows = 18;
  const cols = 60;
  const lines: string[] = [];
  const cloudShift = tick % 18;
  for (let r = 0; r < rows; r++) {
    if (r >= 1 && r <= 4) {
      const cloudRow = ASCII_CLOUDS[r - 1];
      const pad = " ".repeat(cloudShift);
      lines.push((pad + cloudRow).slice(0, cols).padEnd(cols, " "));
      continue;
    }
    let line = "";
    for (let c = 0; c < cols; c++) {
      const wave = Math.sin((c + tick * 0.7) * 0.28) + Math.cos((r - tick * 0.4) * 0.45);
      if (wave > 1.25) {
        line += ASCII_GLYPHS[(r + c + tick) % ASCII_GLYPHS.length];
      } else if (wave > 0.75) {
        line += "·";
      } else {
        line += " ";
      }
    }
    lines.push(line);
  }
  return lines;
}

interface CreateFirstWorkspaceGateProps {
  onCreated: (row: { id: string; name: string; icon?: string | null }) => Promise<void> | void;
  onOpenGuidedSetup?: () => void;
}

export default function CreateFirstWorkspaceGate({
  onCreated,
  onOpenGuidedSetup,
}: CreateFirstWorkspaceGateProps) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("🚀");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asciiTick, setAsciiTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setAsciiTick((t) => (t + 1) % 1000), 180);
    return () => clearInterval(id);
  }, []);

  const asciiLines = buildAsciiBackdrop(asciiTick);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      const row = await createWorkspaceRow(trimmed, { icon });
      await onCreated(row);
    } catch (err: any) {
      setError(err?.message || "Could not create workspace. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-6 overflow-hidden"
      style={{
        background: "#FAF8F4",
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Create your first workspace"
    >
      {/* Animated ASCII Studio Backdrop */}
      <pre
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 flex flex-col items-center justify-center font-mono text-[15px] sm:text-[18px] leading-[1.7] tracking-[0.35em] overflow-hidden"
        style={{ color: "rgba(24, 23, 20, 0.14)" }}
      >
        {asciiLines.join("\n")}
      </pre>

      {/* Subtle corner ASCII clouds & AI terminal tags */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute top-6 left-7 font-mono text-[11px]"
        style={{ color: "rgba(24, 23, 20, 0.5)" }}
      >
        {`+--- NOSKA CLOUD // AI ENGINE ONLINE ---+`}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute top-6 right-7 font-mono text-[11px]"
        style={{ color: "rgba(24, 23, 20, 0.45)" }}
      >
        {`[ MCP: 31+ · AI: BYOK + FLOW ]`}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute bottom-6 left-7 font-mono text-[11px]"
        style={{ color: "rgba(24, 23, 20, 0.45)" }}
      >
        {`> ai.context.sync("cloud") :: standby`}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute bottom-6 right-7 font-mono text-[11px]"
        style={{ color: "rgba(24, 23, 20, 0.45)" }}
      >
        {`[ WORKSPACE INIT · ${String(asciiTick % 99).padStart(2, "0")} ]`}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        className="relative z-10 w-full max-w-[440px] rounded-3xl p-7 sm:p-8"
        style={{
          background: "#FFFFFF",
          border: "1px solid rgba(24,23,20,0.12)",
          boxShadow: "0 24px 64px rgba(24,23,20,0.12)",
        }}
      >
        <div className="mb-6">
          <span
            className="inline-block text-[11px] font-mono font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full mb-3"
            style={{ background: "#E3CFB3", color: "#181714" }}
          >
            0 of 1 workspaces
          </span>
          <h2 className="text-2xl font-bold tracking-tight" style={{ color: "#181714" }}>
            Create your first workspace
          </h2>
          <p className="text-sm mt-1.5" style={{ color: "#706C64" }}>
            You don&apos;t have an active workspace yet. Create one to start writing docs, tasks, and notes.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-mono font-semibold uppercase tracking-wider mb-2" style={{ color: "#706C64" }}>
              Icon
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setIcon(em)}
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-lg cursor-pointer transition-transform hover:scale-105"
                  style={{
                    background: icon === em ? "#E3CFB3" : "#F2EFE8",
                    border: icon === em ? "1.5px solid #c9b090" : "1.5px solid transparent",
                  }}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono font-semibold uppercase tracking-wider mb-1.5" style={{ color: "#706C64" }}>
              Workspace name
            </label>
            <input
              autoFocus
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme Studio"
              maxLength={80}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none"
              style={{
                background: "#FAF8F4",
                border: "1.5px solid rgba(24,23,20,0.12)",
                color: "#181714",
              }}
            />
          </div>

          {error && (
            <p className="text-xs font-medium" style={{ color: "#dc2626" }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={!name.trim() || busy}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-45"
            style={{ background: "#181714", color: "#FAF8F4" }}
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
            {busy ? "Creating workspace…" : "Create workspace"}
          </button>

          {onOpenGuidedSetup && (
            <button
              type="button"
              onClick={onOpenGuidedSetup}
              className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-semibold cursor-pointer"
              style={{ background: "#F2EFE8", color: "#181714" }}
            >
              <Sparkles size={13} /> Or launch full guided setup
            </button>
          )}
        </form>
      </motion.div>
    </div>
  );
}
