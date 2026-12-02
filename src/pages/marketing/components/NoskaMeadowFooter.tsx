import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUpRight, Mic, Download, Sparkles } from "lucide-react";

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Noska Flow", to: "/flow", active: true },
      { label: "Noska AI & Docs", to: "/product" },
      { label: "Desktop App", to: "/download" },
      { label: "What's New", to: "/new-updated" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Documentation", to: "/docs" },
      { label: "MCP Reference", to: "/docs/mcp" },
      { label: "Referrals", to: "/referrals" },
      { label: "Pricing", to: "/pricing" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Support Ticket", to: "/ticket" },
      { label: "Roadmap", to: "/roadmap" },
      { label: "Privacy", to: "/privacy" },
      { label: "Terms", to: "/terms" },
    ],
  },
];

export default function NoskaMeadowFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-[var(--border)] bg-[var(--text)] text-[#faf9f6] font-sans">
      {/* Subtle warm editorial radial glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[720px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(circle, #E3CFB3 0%, transparent 70%)" }}
      />

      <div className="relative mx-auto max-w-6xl px-6 pt-16 pb-10 sm:pt-20">
        {/* Top Editorial CTA Band */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 pb-14 border-b border-white/10"
        >
          <div className="space-y-4 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E3CFB3]/30 bg-[#E3CFB3]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#E3CFB3]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#E3CFB3] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#E3CFB3]" />
              </span>
              Voice-First Intelligence
            </div>
            <h2 className="font-serif text-4xl sm:text-6xl font-normal tracking-tight text-white">
              Noska <span className="italic text-[#E3CFB3]">Flow</span>
            </h2>
            <p className="text-sm sm:text-base text-white/65 leading-relaxed">
              Speech-to-text intelligence across Noska and every app you write in — zero filler words, instant formatting, 4× faster than typing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/download"
              style={{ color: "#1c1b18" }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E3CFB3] hover:bg-[#eddcc4] px-5 py-3 text-xs font-semibold transition shadow-sm"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Desktop</span>
            </Link>
            <Link
              to="/login"
              style={{ color: "#faf9f6" }}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-5 py-3 text-xs font-semibold transition"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#E3CFB3]" />
              <span>Open Noska</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-70" />
            </Link>
          </div>
        </motion.div>

        {/* Links & Shortcut Grid */}
        <div className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E3CFB3] text-[var(--text)]">
                <Mic className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Noska Flow</p>
                <p className="text-[11px] text-white/50">Part of the Noska OS suite</p>
              </div>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white/70">
              <span>Quick trigger:</span>
              <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-[#E3CFB3]">
                Fn / Alt+Space
              </kbd>
            </div>
          </div>

          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title} className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
                {col.title}
              </p>
              <ul className="space-y-2.5">
                {col.links.map((item) => (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      style={{ color: item.active ? "#E3CFB3" : "rgba(250,249,246,0.72)" }}
                      className="text-xs font-medium hover:underline transition"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Legal Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-8 border-t border-white/10 text-[11.5px] text-white/45">
          <p>Noska Inc. © {new Date().getFullYear()} All rights reserved.</p>
          <div className="flex items-center gap-4">
            <a
              href="https://status.noska.me"
              target="_blank"
              rel="noreferrer"
              style={{ color: "rgba(250,249,246,0.65)" }}
              className="inline-flex items-center gap-1.5 hover:underline"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Status
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
