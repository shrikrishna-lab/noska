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
    <div className="relative min-h-screen flex items-center justify-center bg-[#f4f5f7] px-6 select-none overflow-hidden">
      {/* Interactive ASCII brushfield background */}
      <AsciiBrushField
        className="pointer-events-none absolute inset-0 h-full w-full"
        ink="#475569"
        opacity={0.38}
        font={{ fontSize: "13px", letterSpacing: "0.04em", lineHeight: "1.15em" }}
        brush={{ radius: 56, strength: 0.55, fade: 0.42 }}
        idle={{ on: true, radius: 72, strength: 0.34, speed: 1 }}
      />

      {/* Architectural diagonal hairlines (inspired by clean geometric grid) */}
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
        preserveAspectRatio="none"
      >
        <line x1="18%" y1="0%" x2="36%" y2="100%" stroke="#cbd5e1" strokeWidth="1" />
        <line x1="68%" y1="0%" x2="86%" y2="100%" stroke="#cbd5e1" strokeWidth="1" />
        <line x1="0%" y1="54%" x2="100%" y2="54%" stroke="#cbd5e1" strokeWidth="1" />
      </svg>

      {/* Floating minimal architectural blocks */}
      <motion.div
        aria-hidden
        animate={{ y: [0, -8, 0], x: [0, 3, 0] }}
        transition={{ repeat: Infinity, duration: 6.5, ease: "easeInOut" }}
        className="pointer-events-none absolute top-[14%] left-[12%] hidden sm:flex flex-col gap-0.5"
      >
        <span className="h-3.5 w-3.5 rounded-[2px] bg-amber-400 shadow-sm" />
        <span className="ml-3.5 h-3.5 w-3.5 rounded-[2px] bg-orange-500 shadow-sm" />
      </motion.div>

      <motion.div
        aria-hidden
        animate={{ y: [0, 7, 0] }}
        transition={{ repeat: Infinity, duration: 7.2, ease: "easeInOut" }}
        className="pointer-events-none absolute bottom-[18%] left-[24%] hidden sm:grid grid-cols-2 gap-0.5"
      >
        <span className="h-3.5 w-3.5 rounded-[2px] bg-teal-400 shadow-sm" />
        <span className="h-3.5 w-3.5 rounded-[2px] bg-transparent" />
        <span className="h-3.5 w-3.5 rounded-[2px] bg-teal-500 shadow-sm" />
        <span className="h-3.5 w-3.5 rounded-[2px] bg-emerald-700 shadow-sm" />
      </motion.div>

      <motion.div
        aria-hidden
        animate={{ y: [0, -6, 0] }}
        transition={{ repeat: Infinity, duration: 5.8, ease: "easeInOut" }}
        className="pointer-events-none absolute top-[24%] right-[16%] hidden sm:flex flex-col items-end gap-0.5"
      >
        <span className="h-10 w-3 rounded-[2px] bg-slate-800 shadow-sm" />
        <span className="h-3.5 w-3.5 rounded-[2px] bg-teal-400 shadow-sm" />
      </motion.div>

      <motion.div
        aria-hidden
        animate={{ x: [0, -6, 0] }}
        transition={{ repeat: Infinity, duration: 6.8, ease: "easeInOut" }}
        className="pointer-events-none absolute bottom-[14%] right-[12%] hidden sm:flex items-center gap-0.5"
      >
        <span className="h-3.5 w-3.5 rounded-[2px] bg-violet-400 shadow-sm" />
        <span className="h-3.5 w-12 rounded-[2px] bg-violet-600 shadow-sm" />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 160, damping: 22 }}
        className="relative z-10 w-full max-w-[400px] flex flex-col items-center"
        data-testid="desktop-auth-idle"
      >
        {/* Architectural //noska/ ASCII header */}
        <div className="mb-6 flex flex-col items-center">
          <div className="relative flex items-center gap-1.5 font-mono text-2xl sm:text-3xl font-bold tracking-tight text-slate-400/90">
            <span className="text-slate-300 font-light">//</span>
            <span className="text-slate-700">noska</span>
            <span className="inline-block h-6 w-2 rounded-[2px] bg-violet-500/85 align-middle" />
            <span className="inline-block h-4 w-2 rounded-[2px] bg-teal-400/90 align-middle -ml-0.5" />
            <span className="text-slate-300 font-light">/</span>
          </div>
          <div className="mt-2 flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-slate-400 uppercase overflow-hidden">
            {asciiGlyphs.map((g, idx) => (
              <motion.span
                key={g}
                animate={{ opacity: [0.35, 0.9, 0.35] }}
                transition={{ repeat: Infinity, duration: 3.2, delay: idx * 0.35, ease: "easeInOut" }}
              >
                {g}
              </motion.span>
            ))}
          </div>
        </div>

        <div className="w-14 h-14 mb-5 bg-white border border-slate-200/80 flex items-center justify-center p-3 shrink-0 rounded-2xl shadow-md">
          <img
            src="/logo-256.webp"
            alt="Noska Logo"
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        </div>

        <h1 className="text-2xl font-bold text-slate-900 text-center">Welcome to Noska</h1>
        <p className="text-sm text-slate-500 mt-1.5 text-center">
          Sign in to continue to your workspace.
        </p>

        <button
          type="button"
          onClick={() => void startBrowserAuth("web")}
          disabled={(status as string) === "starting"}
          className="w-full max-w-[340px] h-11 mt-8 rounded-[8px] bg-slate-900 text-white font-semibold text-xs hover:bg-slate-800 active:scale-[0.99] transition-all duration-150 disabled:opacity-40 shadow-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-500/40 cursor-pointer"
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
