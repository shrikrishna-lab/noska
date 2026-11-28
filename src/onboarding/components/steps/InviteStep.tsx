import React, { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronRight, Copy, X, UserPlus } from "lucide-react";
import { C } from "../../theme";
import { useOnboarding } from "../../hooks/useOnboarding";
import { PrimaryBtn, SecondaryBtn } from "../Buttons";
import { supabase } from "../../../lib/supabase";
import { uid } from "../../../utils/helpers";
import { canonicalWebOrigin } from "../../../lib/share/origin";

export default function InviteStep() {
  const { form, setFormField, next, back } = useOnboarding();
  const [email, setEmail] = useState("");
  const [copied, setCopied] = useState(false);
  const teammates = form.teammates || [];

  const inviteCode = useRef<string | null>(null);
  if (!inviteCode.current) {
    inviteCode.current = (form.inviteCode || uid().replace(/-/g, "").slice(0, 12).toUpperCase());
    if (!form.inviteCode) {
      queueMicrotask(() => setFormField("inviteCode", inviteCode.current!));
    }
  }

  const persistInviteCode = useCallback(async () => {
    const code = inviteCode.current;
    if (!code) return;
    try {
      const user = (window as any).realtimeCollab as any;
      const userId = user?.getUser?.()?.userId || localStorage.getItem("noska_user_id");
      const userName = user?.getUser?.()?.userName || "New User";
      if (!userId) return;
      await supabase.rpc("create_user_invite_code" as never, {
        p_code: code,
        p_user_id: userId,
        p_user_name: userName,
      } as never);
    } catch {
      // Non-critical — code is still valid client-side
    }
  }, []);

  useEffect(() => { persistInviteCode(); }, [persistInviteCode]);

  const add = () => {
    const t = email.trim();
    if (!t || !t.includes("@") || teammates.some((m) => m.email === t)) return;
    setFormField("teammates", [...teammates, { id: uid(), email: t }]);
    setEmail("");
  };

  const remove = (id: string) => setFormField("teammates", teammates.filter((m) => m.id !== id));

  const codeStr = inviteCode.current || "";

  const copyLink = () => {
    const link = `${canonicalWebOrigin()}/invite/${codeStr}`;
    navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true);
    persistInviteCode();
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[24px] font-bold tracking-[-0.5px]" style={{ color: C.text }}>
          Bring your crew
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: C.muted }}>
          Add teammates by email or copy your instant workspace invite link.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
            placeholder="teammate@studio.dev"
            className="flex-1 px-3.5 py-2.5 text-sm rounded-xl outline-none transition-colors duration-150"
            style={{ background: "#fff", border: `1.5px solid ${C.border}`, color: C.text }}
          />
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={add}
            disabled={!email.trim() || !email.includes("@")}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-xl cursor-pointer disabled:opacity-40"
            style={{ background: C.beige, border: `1.5px solid ${C.beigeDark}`, color: C.text }}
          >
            <UserPlus size={14} /> Add
          </motion.button>
        </div>

        <AnimatePresence>
          {teammates.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="flex flex-col gap-1 p-2 rounded-2xl bg-white"
              style={{ border: `1px solid ${C.border}` }}
            >
              {teammates.map((t) => (
                <motion.div
                  key={t.id}
                  layout
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  className="flex items-center justify-between px-2.5 py-2 rounded-xl group hover:bg-black/[0.03]"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold"
                      style={{ background: "#181714" }}
                    >
                      {t.email[0].toUpperCase()}
                    </div>
                    <span className="text-sm font-medium" style={{ color: C.text }}>{t.email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(t.id)}
                    className="p-1 rounded-md hover:bg-black/5 cursor-pointer"
                    aria-label="Remove teammate"
                  >
                    <X size={13} style={{ color: C.muted }} />
                  </button>
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col gap-1.5 pt-1">
          <p className="text-xs font-mono" style={{ color: C.muted }}>INSTANT INVITE LINK</p>
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white" style={{ border: `1px solid ${C.border}` }}>
            <span className="text-xs flex-1 truncate font-mono" style={{ color: C.text }}>
              {window.location.host}/invite/{codeStr}
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={copyLink}
              className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg cursor-pointer"
              style={{
                background: copied ? "rgba(22,128,83,0.12)" : C.gray,
                color: copied ? "#168053" : C.text,
              }}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? "Copied!" : "Copy"}
            </motion.button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <SecondaryBtn onClick={back}>Back</SecondaryBtn>
        <div className="flex items-center gap-2">
          <SecondaryBtn onClick={next}>Skip</SecondaryBtn>
          <PrimaryBtn onClick={next}>Continue <ChevronRight size={15} /></PrimaryBtn>
        </div>
      </div>
    </div>
  );
}
