import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth, useUser } from "@clerk/react";
import { CheckCircle2, AlertCircle, Clock, ShieldAlert, Loader2, ArrowRight } from "lucide-react";
import {
  acceptInviteByToken,
  getInvitePreview,
  type InvitePreview,
} from "../lib/supabaseService";

export default function AcceptInvitePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();

  const token = params.get("token")?.trim() ?? "";
  const kind = params.get("kind") === "org" ? "org" : "page";

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState("");
  const [acceptedTarget, setAcceptedTarget] = useState<{ kind: "page" | "org"; id: string } | null>(null);

  useEffect(() => {
    let active = true;
    if (!token) {
      setPreview({ valid: false, status: "not_found" });
      setLoading(false);
      return;
    }
    void getInvitePreview(token, kind)
      .then((res) => {
        if (active) setPreview(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, kind]);

  const userEmail = user?.primaryEmailAddress?.emailAddress?.toLowerCase() ?? null;
  const inviteEmail = preview?.email?.toLowerCase() ?? null;
  const wrongAccount = Boolean(isSignedIn && inviteEmail && userEmail && inviteEmail !== userEmail);

  const handleAccept = async () => {
    if (!token || accepting) return;
    setAccepting(true);
    setError("");
    try {
      const res = await acceptInviteByToken(token, kind);
      setAcceptedTarget({ kind: res.kind, id: res.target_id });
      setTimeout(() => {
        if (res.kind === "page" && res.target_id) {
          navigate(`/app/page/${res.target_id}`, { replace: true });
        } else {
          navigate("/dashboard", { replace: true });
        }
      }, 650);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not accept invitation.";
      if (msg.includes("WRONG_ACCOUNT")) setError("You are signed in with a different email than this invite was sent to.");
      else if (msg.includes("INVITE_EXPIRED")) setError("This invitation has expired.");
      else if (msg.includes("INVITE_NOT_PENDING")) setError("This invitation has already been used or revoked.");
      else setError(msg);
    } finally {
      setAccepting(false);
    }
  };

  const handleGoToSignIn = () => {
    const returnTo = `/accept-invite?token=${encodeURIComponent(token)}&kind=${kind}`;
    const emailHint = inviteEmail ? `&email=${encodeURIComponent(inviteEmail)}` : "";
    navigate(`/login?redirect_url=${encodeURIComponent(returnTo)}${emailHint}`);
  };

  if (loading || !isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--text)]">
        <Loader2 className="animate-spin text-neutral-400" size={24} />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-6 text-[var(--text)] font-sans">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6 shadow-xl space-y-5">
        {!preview?.valid ? (
          <div className="space-y-3 text-center">
            <AlertCircle size={28} className="mx-auto text-rose-500" />
            <h1 className="text-lg font-semibold">Invitation not found</h1>
            <p className="text-xs text-[var(--muted)]">
              This invite link is invalid or no longer exists.
            </p>
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="mt-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Go to Workspace
            </button>
          </div>
        ) : preview.status === "revoked" ? (
          <div className="space-y-3 text-center">
            <ShieldAlert size={28} className="mx-auto text-rose-500" />
            <h1 className="text-lg font-semibold">Invitation revoked</h1>
            <p className="text-xs text-[var(--muted)]">
              The sender cancelled this invitation to {preview.target_name}.
            </p>
          </div>
        ) : preview.status === "accepted" || acceptedTarget ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 size={28} className="mx-auto text-emerald-500" />
            <h1 className="text-lg font-semibold">Invitation accepted</h1>
            <p className="text-xs text-[var(--muted)]">
              Opening {preview.target_name}…
            </p>
            <button
              type="button"
              onClick={() =>
                navigate(
                  kind === "page" && preview.target_id
                    ? `/app/page/${preview.target_id}`
                    : "/dashboard",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Open now <ArrowRight size={13} />
            </button>
          </div>
        ) : preview.expired ? (
          <div className="space-y-3 text-center">
            <Clock size={28} className="mx-auto text-amber-500" />
            <h1 className="text-lg font-semibold">Invitation expired</h1>
            <p className="text-xs text-[var(--muted)]">
              Ask {preview.inviter_name || "the owner"} to resend your invitation to {preview.target_name}.
            </p>
          </div>
        ) : wrongAccount ? (
          <div className="space-y-3 text-center">
            <ShieldAlert size={28} className="mx-auto text-amber-500" />
            <h1 className="text-lg font-semibold">Wrong account signed in</h1>
            <p className="text-xs text-[var(--muted)]">
              This invite was sent to <strong>{inviteEmail}</strong>, but you are signed in as{" "}
              <strong>{userEmail}</strong>. Sign in with the invited email to accept.
            </p>
            <button
              type="button"
              onClick={handleGoToSignIn}
              className="rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Switch account
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Noska Invitation
              </p>
              <h1 className="mt-1 text-lg font-semibold">
                Join {preview.target_name}
              </h1>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {preview.inviter_name || "A teammate"} invited you as{" "}
                <span className="font-semibold text-[var(--text)] capitalize">{preview.role}</span>.
              </p>
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {error}
              </p>
            )}

            {!isSignedIn ? (
              <button
                type="button"
                onClick={handleGoToSignIn}
                className="w-full rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 py-2.5 text-xs font-semibold cursor-pointer"
              >
                Sign in or create account to accept
              </button>
            ) : (
              <button
                type="button"
                disabled={accepting}
                onClick={handleAccept}
                className="w-full rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 py-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {accepting ? "Accepting…" : `Accept & Open ${kind === "page" ? "Page" : "Workspace"}`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
