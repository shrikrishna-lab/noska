import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Gift,
  Users,
  Trophy,
  Star,
  Zap,
  Copy,
  Share2,
  Check,
  ArrowRight,
  Lock,
  Sparkles,
  Award,
  Brain,
  Mail,
  CheckCircle2,
  Ticket,
  Terminal,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { supabase } from "../../lib/supabase";
import { useLanguage } from "../../contexts/LanguageContext";
import { getReferralsCopy } from "./referralsI18n";
import {
  fetchReferralSummary,
  applyReferralCode,
  type ReferralSummary,
  type ReferralTier,
} from "../../lib/billing/api";

type PublicReward = ReferralTier & {
  description: string | null;
  icon: string | null;
  color: string | null;
};

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Share your personal link",
    desc: "Send your unique invite link, code, or ASCII pass to teammates, friends, or creators.",
    icon: Share2,
  },
  {
    step: "02",
    title: "They join & start building",
    desc: "Your friend signs up and applies your referral code during onboarding or in Billing.",
    icon: Users,
  },
  {
    step: "03",
    title: "Unlock real rewards",
    desc: "As invited friends activate paid plans, you unlock Pro days, XP, and badges.",
    icon: Trophy,
  },
];

const FAQS = [
  {
    q: "How do I invite someone?",
    a: "Sign in to get your personal invite link and code. Share the link directly, or have your friend enter your code on this /referrals page (Apply an Invite Code).",
  },
  {
    q: "When do referral rewards unlock?",
    a: "Invites are tracked immediately when your friend links your code. Tier rewards unlock automatically as invited friends activate a paid plan.",
  },
  {
    q: "Is there a limit to how many friends I can invite?",
    a: "No — you can invite as many friends as you like and keep climbing reward tiers.",
  },
];

function buildAsciiArt(mode: "pass" | "network" | "trophy", code: string, link: string): string {
  const safeCode = (code || "NOSKA-PASS").slice(0, 14).padEnd(14, " ");
  if (mode === "network") {
    return [
      "      [ YOU: " + safeCode.trim() + " ]",
      "         /       |       \\",
      "        v        v        v",
      "   [Friend 1] [Friend 2] [Friend 3]",
      "       |          |          |",
      "   +7d Pro    +500 AI    +Founder XP",
      "  ──────────────────────────────────",
      "  Invite: " + (link || "https://www.noska.me/?ref=CODE"),
    ].join("\n");
  }
  if (mode === "trophy") {
    return [
      "           ___________",
      "          '._==_==_=_.'",
      "          .-\\:      /-.",
      "         | (|:.     |) |",
      "          '-|:.     |-'",
      "            \\::.    /",
      "             '::. .'",
      "               ) (",
      "             _.' '._",
      "            `\"\"\"\"\"\"\"`",
      "   NOSKA REFERRAL · " + safeCode.trim(),
    ].join("\n");
  }
  return [
    "┌──────────────────────────────────────────┐",
    "│  ✦ NOSKA · INVITE PASS                   │",
    "│                                          │",
    "│  CODE : " + safeCode + "                   │",
    "│  PERK : Pro Days + XP + Badges           │",
    "│                                          │",
    "│  JOIN : " + (link ? link.slice(0, 32).padEnd(32, " ") : "https://www.noska.me/?ref=CODE  ") + " │",
    "└──────────────────────────────────────────┘",
  ].join("\n");
}

function InteractivePassCard({
  code,
  tierName,
  activeReferrals,
  isSignedIn,
}: {
  code: string;
  tierName: string;
  activeReferrals: number;
  isSignedIn: boolean;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });
  const [flipped, setFlipped] = useState(false);

  const onMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({ x: -(py - 0.5) * 14, y: (px - 0.5) * 14 });
    setGlare({ x: px * 100, y: py * 100, opacity: 1 });
  }, []);

  const onLeave = useCallback(() => {
    setTilt({ x: 0, y: 0 });
    setGlare((g) => ({ ...g, opacity: 0 }));
  }, []);

  return (
    <div className="mx-auto max-w-md [perspective:1000px]">
      <motion.div
        ref={cardRef}
        onMouseMove={onMove}
        onMouseLeave={onLeave}
        onClick={() => setFlipped((f) => !f)}
        animate={{ rotateX: tilt.x, rotateY: tilt.y + (flipped ? 180 : 0) }}
        transition={{ type: "spring", stiffness: 220, damping: 24 }}
        className="relative h-56 w-full cursor-pointer select-none rounded-3xl border border-[#dcd0bc] bg-[var(--text)] p-6 text-white shadow-[0_24px_60px_rgba(28,27,24,0.16)] [transform-style:preserve-3d]"
        title="Click to flip pass"
      >
        {/* Dynamic warm foil glare */}
        <div
          className="pointer-events-none absolute inset-0 rounded-3xl transition-opacity duration-200"
          style={{
            opacity: glare.opacity,
            background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, rgba(227,207,179,0.28), transparent 60%)`,
          }}
        />

        {/* Front Face */}
        <div className="relative flex h-full flex-col justify-between [backface-visibility:hidden]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E3CFB3] text-xs font-bold text-[var(--text)]">
                ✦
              </span>
              <span className="font-serif text-base tracking-tight text-white">Noska Pass</span>
            </div>
            <span className="rounded-full border border-[#E3CFB3]/40 bg-[#E3CFB3]/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#E3CFB3]">
              {tierName}
            </span>
          </div>

          <div className="space-y-1 text-left">
            <p className="text-[11px] uppercase tracking-widest text-[#a09c94]">Personal Referral Code</p>
            <p className="font-mono text-2xl font-bold tracking-wider text-[#E3CFB3]">
              {code || "SIGN-IN-TO-UNLOCK"}
            </p>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#a09c94]">
            <span>{isSignedIn ? `${activeReferrals} active invites` : "Click card to flip"}</span>
            <span className="font-mono text-[#E3CFB3]">↻ Flip</span>
          </div>
        </div>

        {/* Back Face */}
        <div className="absolute inset-0 flex h-full flex-col justify-between rounded-3xl bg-[#262420] p-6 text-left [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-widest text-[#E3CFB3]">
              Reward Protocol
            </span>
            <span className="font-mono text-[11px] text-[#a09c94]">v1.1</span>
          </div>
          <pre className="overflow-hidden font-mono text-[10.5px] leading-relaxed text-[#E3CFB3]/90">
{`+------------------------------------+
| 01  Share link or code             |
| 02  Friend activates a paid plan   |
| 03  Unlock Pro days + XP + badges    |
+------------------------------------+`}
          </pre>
          <div className="flex items-center justify-between text-[11px] text-[#a09c94]">
            <span>Verified server-side</span>
            <span className="font-mono text-[#E3CFB3]">↻ Flip back</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export default function Referrals() {
  const navigate = useNavigate();
  const { isSignedIn } = useAuth();
  const { language } = useLanguage();
  const copy = useMemo(() => getReferralsCopy(language), [language]);
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [publicRewards, setPublicRewards] = useState<PublicReward[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedAscii, setCopiedAscii] = useState(false);
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [applying, setApplying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [asciiMode, setAsciiMode] = useState<"pass" | "network" | "trophy">("pass");
  const [simInvites, setSimInvites] = useState(3);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get("ref");
      if (ref) setInviteCodeInput(ref.trim().toUpperCase());
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    if (isSignedIn) {
      fetchReferralSummary()
        .then((res) => {
          if (!cancelled) {
            setSummary(res);
            setPublicRewards(res.rewards ?? []);
          }
        })
        .catch(() => {
          void loadPublicRewards(cancelled);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      void loadPublicRewards(cancelled).finally(() => {
        if (!cancelled) setLoading(false);
      });
    }

    async function loadPublicRewards(isCancelled: boolean) {
      try {
        const { data } = await supabase
          .from("referral_rewards")
          .select("id,name,description,type,value,min_referrals,icon,color")
          .eq("active", true)
          .order("min_referrals", { ascending: true });
        if (!isCancelled && Array.isArray(data)) {
          setPublicRewards(data as PublicReward[]);
        }
      } catch {
        // ignore
      }
    }

    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  const origin = typeof window !== "undefined" ? window.location.origin : "https://www.noska.me";
  const referralLink = summary?.code ? `${origin}/?ref=${summary.code}` : "";

  const rewardsList = useMemo(() => {
    return (summary?.rewards?.length ? summary.rewards : publicRewards)
      .slice()
      .sort((a, b) => (a.min_referrals ?? 0) - (b.min_referrals ?? 0));
  }, [summary, publicRewards]);

  const activeReferrals = summary?.stats.active_referrals ?? 0;
  const totalReferrals = summary?.stats.total_referrals ?? 0;
  const nextTarget = summary?.next_tier?.min_referrals ?? rewardsList[0]?.min_referrals ?? 1;
  const progressPct = Math.min(100, Math.round((activeReferrals / Math.max(nextTarget, 1)) * 100));

  const simUnlocked = useMemo(
    () => rewardsList.filter((r) => (r.min_referrals ?? 1) <= simInvites),
    [rewardsList, simInvites]
  );

  const asciiArt = useMemo(
    () => buildAsciiArt(asciiMode, summary?.code || "NOSKA-PASS", referralLink),
    [asciiMode, summary?.code, referralLink]
  );

  const copyText = (text: string, which: "link" | "code" | "ascii") => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    if (which === "link") {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } else if (which === "code") {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } else {
      setCopiedAscii(true);
      setTimeout(() => setCopiedAscii(false), 2000);
    }
  };

  const handleApplyCode = async () => {
    const clean = inviteCodeInput.trim().toUpperCase();
    if (!clean || applying) return;
    setApplying(true);
    setStatusMsg(null);
    try {
      await applyReferralCode(clean);
      setStatusMsg({ type: "ok", text: `Referral code ${clean} linked to your account!` });
      setInviteCodeInput("");
      const updated = await fetchReferralSummary();
      setSummary(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not apply referral code.";
      setStatusMsg({ type: "err", text: msg });
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf9f6] text-[var(--text)] font-sans selection:bg-[#E3CFB3]">
      <div className="mx-auto max-w-5xl px-6 py-16 sm:py-24 space-y-16">
        {/* Hero + Interactive 3D Pass */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="text-center space-y-8"
        >
          <div className="space-y-4">
            <h1 className="font-serif text-4xl sm:text-6xl font-normal tracking-tight text-[var(--text)]">
              {copy.heroPre} {copy.heroItalic}
            </h1>
            <p className="mx-auto max-w-xl text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              {copy.heroSub}
            </p>
          </div>

          <InteractivePassCard
            code={summary?.code || (isSignedIn ? "LOADING..." : "NOSKA-INVITE")}
            tierName={summary?.current_tier?.name || "Explorer Tier"}
            activeReferrals={activeReferrals}
            isSignedIn={Boolean(isSignedIn)}
          />
        </motion.section>

        {/* Personal Invite Hub */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.45 }}
          className="rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-6 sm:p-8 shadow-sm space-y-6"
        >
          {!isSignedIn ? (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-serif text-2xl font-normal text-[var(--text)]">{copy.signInTitle}</h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  {copy.signInSub}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/login")}
                style={{ color: "#ffffff" }}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--text)] hover:bg-black px-5 py-2.5 text-xs font-semibold text-white transition cursor-pointer shrink-0 shadow-xs"
              >
                <span>{copy.signInCta}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : loading && !summary ? (
            <div className="py-8 text-center text-xs text-[var(--text-secondary)]">Loading your referral profile…</div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif text-2xl font-normal text-[var(--text)]">{copy.yourLinkTitle}</h2>
                    {summary?.current_tier && (
                      <span className="rounded-full bg-[#E3CFB3]/60 border border-[#dcd0bc] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text)]">
                        {summary.current_tier.name}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {copy.yourLinkSub} <span className="font-mono font-semibold text-[var(--text)]">{summary?.code}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(summary?.code ?? "", "code")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#dcd0bc] bg-white hover:bg-[var(--surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition cursor-pointer"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedCode ? copy.codeCopied : `${copy.copyCode}: ${summary?.code ?? "—"}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(referralLink, "link")}
                    style={{ color: "#ffffff" }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] hover:bg-black px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedLink ? copy.linkCopied : copy.copyLink}
                  </button>
                </div>
              </div>

              {/* Share URL Bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-2xl border border-[var(--border)] bg-white p-2">
                <input
                  readOnly
                  value={referralLink}
                  className="flex-1 bg-transparent px-3 py-1.5 text-xs font-mono text-[var(--text)] outline-none"
                />
                <div className="flex items-center gap-1.5 px-1">
                  <a
                    href={`mailto:?subject=${encodeURIComponent("Join me on Noska")}&body=${encodeURIComponent(`I'm using Noska for notes, workspaces, and AI agents. Join with my invite link: ${referralLink}`)}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[#faf9f6] hover:bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition"
                  >
                    <Mail className="h-3.5 w-3.5" /> Email
                  </a>
                  <a
                    href={`https://twitter.com/intent/tweet?text=${encodeURIComponent("Building my workspace with Noska — join via my invite link:")}&url=${encodeURIComponent(referralLink)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[#faf9f6] hover:bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition"
                  >
                    <Share2 className="h-3.5 w-3.5" /> Share on X
                  </a>
                </div>
              </div>

              {/* Real Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <motion.div whileHover={{ y: -2 }} className="rounded-2xl border border-[var(--border)] bg-white p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">{copy.totalInvites}</p>
                  <p className="mt-1 font-serif text-3xl text-[var(--text)] tabular-nums">{totalReferrals}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{activeReferrals} {copy.active}</p>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} className="rounded-2xl border border-[var(--border)] bg-white p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">{copy.rewardsEarned}</p>
                  <p className="mt-1 font-serif text-3xl text-[var(--text)] tabular-nums">{summary?.stats.rewards_earned ?? 0}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{copy.unlockedTiers}</p>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} className="rounded-2xl border border-[var(--border)] bg-white p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">XP</p>
                  <p className="mt-1 font-serif text-3xl text-[var(--text)] tabular-nums">{(summary?.stats.xp ?? 0).toLocaleString()}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">Bonus XP</p>
                </motion.div>
                <motion.div whileHover={{ y: -2 }} className="rounded-2xl border border-[var(--border)] bg-white p-4">
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">{copy.levelXp}</p>
                  <p className="mt-1 font-serif text-3xl text-[var(--text)] tabular-nums">Lv.{summary?.stats.level ?? 1}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{(summary?.stats.xp ?? 0).toLocaleString()} XP</p>
                </motion.div>
              </div>

              {/* Next Tier Progress */}
              <div className="rounded-2xl border border-[var(--border)] bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text)]">
                    {summary?.next_tier
                      ? `Progress to ${summary.next_tier.name}`
                      : "All current reward tiers unlocked"}
                  </span>
                  <span className="font-mono text-[var(--text-secondary)]">
                    {activeReferrals} / {nextTarget} active invites
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPct}%` }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className="h-full rounded-full bg-[var(--text)]"
                  />
                </div>
              </div>

              {/* Apply an Invite Code */}
              {!summary?.referred ? (
                <div className="rounded-2xl border border-[var(--border)] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                      <Ticket className="h-3.5 w-3.5" /> Were you invited by a friend?
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Enter their referral code to link your accounts.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={inviteCodeInput}
                      onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                      placeholder="ENTER CODE"
                      className="w-40 rounded-xl border border-[#dcd0bc] bg-[#faf9f6] px-3 py-1.5 text-xs font-mono uppercase text-[var(--text)] outline-none focus:border-[#1c1b18]"
                    />
                    <button
                      type="button"
                      disabled={!inviteCodeInput.trim() || applying}
                      onClick={() => void handleApplyCode()}
                      style={{ color: "#ffffff" }}
                      className="rounded-xl bg-[var(--text)] hover:bg-black disabled:opacity-40 text-white px-4 py-1.5 text-xs font-semibold transition cursor-pointer"
                    >
                      {applying ? "Linking…" : "Apply"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 flex items-center gap-2 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    You joined via a referral invite (status: <strong className="capitalize">{summary.referred.status}</strong>).
                  </span>
                </div>
              )}

              {statusMsg && (
                <p className={`text-xs font-medium ${statusMsg.type === "ok" ? "text-emerald-700" : "text-rose-600"}`}>
                  {statusMsg.text}
                </p>
              )}
            </div>
          )}
        </motion.section>

        {/* Interactive ASCII Invite Studio & Reward Simulator */}
        <section className="grid gap-6 lg:grid-cols-2">
          {/* Interactive ASCII Banner Generator */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--text)] p-6 text-white shadow-sm flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[#E3CFB3]" />
                <span className="text-xs font-semibold tracking-wide text-[#E3CFB3]">
                  ASCII Invite Card
                </span>
              </div>
              <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1">
                {(["pass", "network", "trophy"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAsciiMode(m)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium capitalize transition cursor-pointer ${
                      asciiMode === m ? "bg-[#E3CFB3] text-[var(--text)]" : "text-white/70 hover:text-white"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <motion.pre
              key={asciiMode}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-x-auto rounded-2xl bg-black/35 p-4 font-mono text-[11px] leading-relaxed text-[#E3CFB3]"
            >
              {asciiArt}
            </motion.pre>

            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>Paste in Discord, Slack, or GitHub README</span>
              <button
                type="button"
                onClick={() => copyText(asciiArt, "ascii")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
              >
                {copiedAscii ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedAscii ? "Copied ASCII" : "Copy ASCII"}
              </button>
            </div>
          </div>

          {/* Interactive Reward Simulator */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                  <SlidersHorizontal className="h-3.5 w-3.5" /> Reward Simulator
                </span>
                <span className="rounded-full bg-[#E3CFB3]/60 px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--text)]">
                  {simInvites} {simInvites === 1 ? "friend" : "friends"}
                </span>
              </div>
              <h3 className="font-serif text-2xl font-normal text-[var(--text)]">
                See what you unlock at {simInvites} invites
              </h3>
            </div>

            <div className="space-y-2">
              <input
                type="range"
                min={1}
                max={25}
                value={simInvites}
                onChange={(e) => setSimInvites(Number(e.target.value))}
                className="w-full accent-[#1c1b18] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-[var(--text-muted)]">
                <span>1 invite</span>
                <span>5</span>
                <span>10</span>
                <span>15</span>
                <span>25+</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-white p-4 space-y-2 min-h-[96px]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Unlocked at {simInvites} invites ({simUnlocked.length})
              </p>
              {simUnlocked.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {simUnlocked.map((r) => (
                    <motion.span
                      key={r.id}
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#dcd0bc] bg-[#E3CFB3]/40 px-2.5 py-1 text-xs font-medium text-[var(--text)]"
                    >
                      <Check className="h-3 w-3 text-emerald-700" />
                      {r.name}
                    </motion.span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">
                  Slide right to preview unlocked tiers from the rewards catalog.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Reward Tiers from DB */}
        <section className="space-y-5">
          <div>
            <h2 className="font-serif text-3xl font-normal text-[var(--text)]">{copy.tiersTitle}</h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
              {copy.tiersSub}
            </p>
          </div>

          {rewardsList.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rewardsList.map((reward, idx) => {
                const req = reward.min_referrals ?? 1;
                const unlocked = isSignedIn && activeReferrals >= req;
                return (
                  <motion.div
                    key={reward.id}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: idx * 0.05 }}
                    whileHover={{ y: -3 }}
                    className={`rounded-2xl border p-5 transition ${
                      unlocked
                        ? "border-[#1c1b18] bg-[#E3CFB3]/30"
                        : "border-[var(--border)] bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-9 w-9 rounded-xl bg-[var(--surface-2)] flex items-center justify-center text-[var(--text)]">
                        {reward.type === "ai_credits" ? (
                          <Brain className="h-4 w-4" />
                        ) : reward.type === "pro_days" ? (
                          <Zap className="h-4 w-4" />
                        ) : reward.type === "badge" || reward.type === "founder_badge" ? (
                          <Award className="h-4 w-4" />
                        ) : (
                          <Gift className="h-4 w-4" />
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                          unlocked
                            ? "bg-[var(--text)] text-[var(--bg)]"
                            : "bg-[#f4f2ec] text-[var(--text-secondary)]"
                        }`}
                      >
                        {unlocked ? <Check className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                        {unlocked ? "Unlocked" : `${req} ${req === 1 ? "invite" : "invites"}`}
                      </span>
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-[var(--text)]">{reward.name}</h3>
                    {reward.description && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">{reward.description}</p>
                    )}
                    <div className="mt-3 flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                      <Star className="h-3 w-3" />
                      <span>
                        {reward.type.replace(/_/g, " ")} · {reward.value}
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border)] bg-white p-8 text-center text-xs text-[var(--text-secondary)]">
              Reward tiers will appear here once configured in the Admin Panel.
            </div>
          )}
        </section>

        {/* How It Works */}
        <section className="space-y-5">
          <h2 className="font-serif text-3xl font-normal text-[var(--text)]">{copy.howTitle}</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {HOW_IT_WORKS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.08 }}
                  whileHover={{ y: -3 }}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-[var(--text-muted)]">{item.step}</span>
                    <div className="h-8 w-8 rounded-xl bg-white border border-[var(--border)] flex items-center justify-center text-[var(--text)]">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">{item.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Interactive FAQ Accordion */}
        <section className="space-y-4">
          <h2 className="font-serif text-3xl font-normal text-[var(--text)]">{copy.faqTitle}</h2>
          <div className="divide-y divide-[#e8e4db] rounded-2xl border border-[var(--border)] bg-white overflow-hidden">
            {FAQS.map((f, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={f.q} className="p-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <h3 className="text-sm font-semibold text-[var(--text)]">{f.q}</h3>
                    <ChevronDown
                      className={`h-4 w-4 text-[var(--text-secondary)] transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.p
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden pt-2 text-xs text-[var(--text-secondary)] leading-relaxed"
                      >
                        {f.a}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
