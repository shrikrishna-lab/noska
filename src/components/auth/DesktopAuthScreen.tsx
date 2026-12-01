// Desktop sign-in screen — QuickLink ("Continue with Web").
//
// One button: opens the system browser at the existing Noska Web login
// (Google / Apple / GitHub / Microsoft). After the user signs in there,
// the browser hands back via noska://auth/callback and the app exchanges
// the one-time transaction for a real Supabase session. The legacy
// pairing-code flow was removed.

import { useEffect, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  browserAuthVersion,
  cancelBrowserAuth,
  discardBrowserAuth,
  getBrowserAuthState,
  resumeBrowserAuth,
  reopenBrowser,
  startBrowserAuth,
  subscribeBrowserAuth,
} from "../../lib/desktop/browserAuth";
import { devSignInLocal, isDevBypassAvailable } from "../../lib/devAuth";
import { openExternal } from "../../lib/desktop/links";
import AsciiBrushField from "./AsciiBrushField";

const TERMS_URL = "https://www.noska.me/terms";
const PRIVACY_URL = "https://www.noska.me/privacy";

function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-5 w-5 rounded-full border-2 border-slate-200 border-t-slate-700 animate-spin ${className}`}
      aria-hidden
    />
  );
}

export default function DesktopAuthScreen() {
  const navigate = useNavigate();
  useSyncExternalStore(subscribeBrowserAuth, browserAuthVersion);
  const { status, authUrl, error, pollError } = getBrowserAuthState();
  // Dev-only local sign-in — removed entirely from production builds.
  const devBypass = isDevBypassAvailable();
  const handleDevSignIn = () => devSignInLocal("Dev Tester");

  // On success the paired identity appears and the app bootstrap routes
  // into the workspace/onboarding. Brief success beat so the transition
  // reads as one continuous flow — never back to the login screen.
  useEffect(() => {
    if (status !== "success") return;
    const t = setTimeout(() => navigate("/dashboard", { replace: true }), 900);
    return () => clearTimeout(t);
  }, [status, navigate]);

  if (status === "success") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] px-6 select-none">
        <div className="text-center" data-testid="desktop-auth-success">
          <img src="/logo-256.webp" alt="Noska" className="h-14 mx-auto mb-6" />
          <h1 className="text-xl font-bold text-slate-900">Signed in successfully</h1>
          <div className="flex items-center justify-center gap-2 mt-4">
            <Spinner />
            <p className="text-sm text-slate-500">Loading Noska…</p>
          </div>
        </div>
      </div>
    );
  }

  if (status === "starting" || status === "waiting" || status === "exchanging") {
    const message =
      status === "starting"
        ? "Opening browser…"
        : status === "exchanging"
          ? "Finishing sign-in…"
          : "Waiting for authentication…";
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] px-6 select-none">
        <div className="w-full max-w-md text-center" data-testid="desktop-auth-waiting">
          <img src="/logo-256.webp" alt="Noska" className="h-14 mx-auto mb-8" />
          <h1 className="text-2xl font-bold text-slate-900">Continue in browser</h1>
          <p className="text-sm text-slate-500 mt-3 max-w-xs mx-auto">
            Your browser has been opened to securely sign in to Noska.
          </p>
          <div className="flex items-center justify-center mt-10 mb-2">
            <motion.span
              className="block h-9 w-9 rounded-full border-2 border-slate-200 border-t-slate-700"
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }}
              aria-hidden
            />
          </div>
          <p className="text-sm text-slate-600 h-5" aria-live="polite">
            {pollError ?? message}
          </p>
          <div className="flex items-center justify-center gap-3 mt-8">
            {status === "waiting" && (
              <button
                type="button"
                onClick={() => void reopenBrowser()}
                disabled={!authUrl}
                className="rounded-lg bg-slate-800 text-white text-xs font-semibold px-5 py-3 hover:bg-slate-700 transition disabled:opacity-40"
              >
                Reopen browser
              </button>
            )}
            <button
              type="button"
              onClick={() => cancelBrowserAuth()}
              className="rounded-lg border border-slate-300 text-slate-600 text-xs font-semibold px-4 py-3 hover:border-slate-400 hover:text-slate-800 transition"
            >
              Cancel
            </button>
          </div>
          <p className="text-xs text-slate-400 mt-10">
            Finish signing in in your browser — Noska will open automatically.
          </p>
        </div>
      </div>
    );
  }

  if (status === "resumable") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] px-6 select-none">
        <div className="w-full max-w-md text-center" data-testid="desktop-auth-resumable">
          <img src="/logo-256.webp" alt="Noska" className="h-14 mx-auto mb-8" />
          <h1 className="text-2xl font-bold text-slate-900">Continue signing in?</h1>
          <p className="text-sm text-slate-500 mt-3">
            You started signing in to Noska in your browser but it didn't finish.
          </p>
          <div className="flex items-center justify-center gap-3 mt-8">
            <button
              type="button"
              onClick={() => {
                void resumeBrowserAuth();
                void reopenBrowser();
              }}
              className="rounded-lg bg-slate-800 text-white text-xs font-semibold px-5 py-3 hover:bg-slate-700 transition"
            >
              Continue signing in
            </button>
            <button
              type="button"
              onClick={() => discardBrowserAuth()}
              className="rounded-lg border border-slate-300 text-slate-600 text-xs font-semibold px-4 py-3 hover:border-slate-400 hover:text-slate-800 transition"
            >
              Start over
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (status === "expired" || status === "failed" || status === "error") {
    const title =
      status === "expired"
        ? "Your sign-in session expired."
        : status === "error"
          ? "Couldn't connect to Noska."
          : "We couldn't return to Noska automatically.";
    const detail =
      status === "error"
        ? error ?? "Check your internet connection and try again."
        : status === "expired"
          ? "Sign-in attempts are valid for 10 minutes."
          : error ?? "Check your internet connection and try again.";
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] px-6 select-none">
        <div className="w-full max-w-md text-center" data-testid="desktop-auth-error">
          <img src="/logo-256.webp" alt="Noska" className="h-14 mx-auto mb-8" />
          <h1 className="text-xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500 mt-3">{detail}</p>
          <div className="flex items-center justify-center gap-3 mt-8">
            <button
              type="button"
              onClick={() => discardBrowserAuth()}
              className="rounded-lg bg-slate-800 text-white text-xs font-semibold px-5 py-3 hover:bg-slate-700 transition"
            >
              {status === "expired" ? "Sign In Again" : "Try Again"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Idle — QuickLink single entry point with architectural //noska/ ASCII visual.
  const asciiGlyphs = ["//noska/", "[::]", "<workspace>", "{sync}", "[+]", "///", "0xN0"];

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-[#f7f6f2] px-6 select-none overflow-hidden">
      {/* Interactive ASCIIbrushfield full-bleed background */}
      <AsciiBrushField
        className="pointer-events-none absolute inset-0 h-full w-full"
        ink="#1e293b"
        opacity={0.55}
        font={{ fontSize: "14px", letterSpacing: "0.06em", lineHeight: "1.15em" }}
        brush={{ radius: 72, strength: 0.85, fade: 0.32 }}
        idle={{ on: true, radius: 92, strength: 0.5, speed: 1.05 }}
      />

      {/* Subtle architectural center hairline */}
      <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="h-px w-full bg-gradient-to-r from-transparent via-slate-300/60 to-transparent" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 170, damping: 24 }}
        className="relative z-10 w-full max-w-[380px] rounded-3xl border border-black/[0.07] bg-white/85 backdrop-blur-xl px-8 py-9 shadow-[0_20px_60px_-20px_rgba(15,23,42,0.12)] flex flex-col items-center"
        data-testid="desktop-auth-idle"
      >
        {/* Minimal //noska/ wordmark */}
        <div className="mb-5 flex flex-col items-center">
          <div className="flex items-center gap-1.5 font-mono text-xl font-semibold tracking-tight text-slate-800">
            <span className="text-slate-400 font-light">//</span>
            <span>noska</span>
            <span className="text-slate-400 font-light">/</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-slate-400 uppercase">
            {asciiGlyphs.slice(0, 4).map((g, idx) => (
              <motion.span
                key={g}
                animate={{ opacity: [0.4, 0.95, 0.4] }}
                transition={{ repeat: Infinity, duration: 3, delay: idx * 0.35, ease: "easeInOut" }}
              >
                {g}
              </motion.span>
            ))}
          </div>
        </div>

        <div className="w-12 h-12 mb-4 bg-white border border-slate-200/80 flex items-center justify-center p-2.5 shrink-0 rounded-2xl shadow-sm">
          <img
            src="/logo-256.webp"
            alt="Noska Logo"
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-center">Welcome to Noska</h1>
        <p className="text-sm text-slate-500 mt-1.5 text-center">
          Sign in to continue to your workspace.
        </p>

        <button
          type="button"
          onClick={() => void startBrowserAuth("web")}
          disabled={(status as string) === "starting"}
          className="w-full h-11 mt-7 rounded-full bg-[#111110] text-white font-semibold text-xs hover:bg-black active:scale-[0.99] transition-all duration-150 disabled:opacity-40 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 cursor-pointer"
        >
          {(status as string) === "starting" ? "Opening browser…" : "Continue with Web"}
        </button>

        {devBypass && (
        <button
          type="button"
          onClick={handleDevSignIn}
          className="w-full h-11 mt-3 rounded-[8px] border border-dashed border-slate-300 text-slate-500 font-semibold text-xs hover:border-slate-400 hover:text-slate-700 transition-all duration-150 focus:outline-none"
        >
          Dev sign-in (local, no account)
        </button>
        )}

        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-xs text-red-500 text-center mt-4"
              role="alert"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-4 mt-9">
          <a
            href={TERMS_URL}
            onClick={(e) => {
              e.preventDefault();
              openExternal(TERMS_URL).catch((err) => {
                console.error("Failed to open link:", err);
                window.open(TERMS_URL, "_blank");
              });
            }}
            className="text-xs text-slate-400 hover:text-slate-600 transition"
          >
            Terms
          </a>
          <span className="text-slate-300 text-xs">·</span>
          <a
            href={PRIVACY_URL}
            onClick={(e) => {
              e.preventDefault();
              openExternal(PRIVACY_URL).catch((err) => {
                console.error("Failed to open link:", err);
                window.open(PRIVACY_URL, "_blank");
              });
            }}
            className="text-xs text-slate-400 hover:text-slate-600 transition"
          >
            Privacy
          </a>
        </div>
      </motion.div>
    </div>
  );
}
