import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronRight, Loader2, X, AtSign } from "lucide-react";
import { C } from "../../theme";
import { useOnboarding } from "../../hooks/useOnboarding";
import { PrimaryBtn } from "../Buttons";
import { checkUsernameAvailability, isValidUsernameFormat, normalizeUsername, suggestAvailableUsernames } from "../../../lib/supabaseService";

type CheckState = "idle" | "checking" | "available" | "owned" | "taken" | "invalid";

const DEBOUNCE_MS = 220;

export default function UsernameStep() {
  const { form, setFormField, next, currentUserId } = useOnboarding();
  const [state, setState] = useState<CheckState>(form.username ? "checking" : "idle");
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [starterHandles, setStarterHandles] = useState<string[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  // Load real DB-verified available handles on mount for 1-click claiming
  useEffect(() => {
    let cancelled = false;
    suggestAvailableUsernames(form.username || "noska", currentUserId, 4)
      .then((list) => {
        if (!cancelled) setStarterHandles(list);
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId]);

  useEffect(() => {
    const value = form.username.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!value) {
      setState("idle");
      setError(null);
      setSuggestions([]);
      return;
    }
    if (!isValidUsernameFormat(value)) {
      setState("invalid");
      setError("3-20 characters: lowercase letters, numbers, or underscores, starting with a letter.");
      return;
    }

    setState("checking");
    setError(null);
    setSuggestions([]);
    const requestId = ++requestIdRef.current;
    debounceRef.current = setTimeout(async () => {
      try {
        const status = await checkUsernameAvailability(value, currentUserId);
        if (requestIdRef.current !== requestId) return;
        setState(status);
        if (status === "taken") {
          setError("That handle is already claimed. Try one of these:");
          setSuggestions(await suggestAvailableUsernames(value, currentUserId));
        }
      } catch {
        if (requestIdRef.current !== requestId) return;
        setState("idle");
        setError("Couldn't check availability — check your connection and try again.");
        setSuggestions([]);
      }
    }, DEBOUNCE_MS);

    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.username, currentUserId]);

  const canContinue = state === "available" || state === "owned";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[24px] font-bold tracking-[-0.5px]" style={{ color: C.text }}>
          Claim your @handle
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: C.muted }}>
          Your permanent identity across Noska docs, mentions, and shared spaces.
        </p>
      </div>

      {/* Live ID Card Preview */}
      <motion.div
        layout
        className="flex items-center justify-between px-4 py-3 rounded-2xl"
        style={{ background: "#FFFFFF", border: `1px solid ${C.border}`, boxShadow: "0 4px 16px rgba(24,23,20,0.04)" }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: state === "available" ? "#181714" : C.beige, color: state === "available" ? "#FAF8F4" : C.text }}
          >
            <AtSign size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-mono truncate" style={{ color: C.muted }}>noska.me/</p>
            <p className="text-sm font-bold truncate" style={{ color: C.text }}>
              @{form.username || "your_handle"}
            </p>
          </div>
        </div>
        <AnimatePresence mode="wait">
          <motion.span
            key={state}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0"
            style={{
              background:
                state === "available" || state === "owned"
                  ? "rgba(22,128,83,0.12)"
                  : state === "taken" || state === "invalid"
                    ? "rgba(239,68,68,0.12)"
                    : C.gray,
              color:
                state === "available" || state === "owned"
                  ? "#168053"
                  : state === "taken" || state === "invalid"
                    ? "#dc2626"
                    : C.muted,
            }}
          >
            {state === "owned" ? "Your handle" : state === "available" ? "Available" : state === "checking" ? "Checking…" : state === "taken" ? "Taken" : state === "invalid" ? "Invalid" : "Preview"}
          </motion.span>
        </AnimatePresence>
      </motion.div>

      <div className="flex flex-col gap-1.5">
        <div className="relative">
          <span
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm pointer-events-none select-none font-mono"
            style={{ color: C.muted }}
          >
            @
          </span>
          <input
            autoFocus
            value={form.username}
            onChange={(e) => setFormField("username", normalizeUsername(e.target.value))}
            onKeyDown={(e) => { if (e.key === "Enter" && canContinue) next(); }}
            placeholder="alex_dev"
            className="w-full pl-8 pr-9 py-3 text-sm rounded-xl outline-none transition-all duration-200 font-medium"
            style={{
              background: "#fff",
              border: state === "taken" || state === "invalid"
                ? "1.5px solid #ef4444"
                : state === "available"
                  ? "1.5px solid #168053"
                  : `1.5px solid ${C.border}`,
              color: C.text,
            }}
            maxLength={20}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2">
            {state === "checking" && <Loader2 size={15} className="animate-spin" style={{ color: C.muted }} />}
            {(state === "available" || state === "owned") && <Check size={15} style={{ color: "#168053" }} />}
            {(state === "taken" || state === "invalid") && <X size={15} style={{ color: "#ef4444" }} />}
          </span>
        </div>

        {error ? (
          <div className="text-xs" style={{ color: "#dc2626" }}>
            <p>{error}</p>
            {suggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {suggestions.map((suggestion) => (
                  <motion.button
                    key={suggestion}
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setFormField("username", suggestion)}
                    className="rounded-full border px-3 py-1 font-mono text-xs font-semibold cursor-pointer"
                    style={{ borderColor: C.beigeDark, background: C.purpleLight, color: C.text }}
                  >
                    @{suggestion}
                  </motion.button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs" style={{ color: C.muted }}>
              {state === "owned"
                ? `@${form.username} is already linked to your account.`
                : state === "available"
                  ? `noska.me/@${form.username} is available and ready to claim.`
                  : "Lowercase letters, numbers, and underscores only."}
            </p>
            {state !== "available" && state !== "owned" && starterHandles.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono" style={{ color: C.muted }}>Available now:</span>
                {starterHandles.map((handle) => (
                  <motion.button
                    key={handle}
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setFormField("username", handle)}
                    className="rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold cursor-pointer"
                    style={{ borderColor: C.beigeDark, background: C.purpleLight, color: C.text }}
                  >
                    @{handle}
                  </motion.button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={async () => {
            if (!form.username) {
              const fallback = starterHandles[0] || (await suggestAvailableUsernames("noska", currentUserId, 1))[0] || `user_${Math.floor(1000 + Math.random() * 9000)}`;
              setFormField("username", fallback);
            }
            next();
          }}
          className="text-xs font-semibold hover:underline cursor-pointer"
          style={{ color: C.muted }}
        >
          Skip for now
        </button>
        <PrimaryBtn onClick={next} disabled={!canContinue}>
          Continue <ChevronRight size={15} />
        </PrimaryBtn>
      </div>
    </div>
  );
}
