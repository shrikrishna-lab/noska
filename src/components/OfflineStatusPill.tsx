import React, { useEffect, useState } from "react";
import { WifiOff, RefreshCw, Check, X, HardDrive, ShieldAlert, CheckCircle2 } from "lucide-react";
import { offlineManager } from "../features/collab/offline";

export default function OfflineStatusPill() {
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [pending, setPending] = useState(() => offlineManager.getPendingCount());
  const [justSynced, setJustSynced] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const offStatus = offlineManager.onStatusChange((isOn) => {
      setOnline(isOn);
      if (isOn && offlineManager.getPendingCount() > 0) {
        setJustSynced(true);
      }
    });
    const offQueue = offlineManager.onSyncCountChange((count) => {
      setPending(count);
      if (count === 0 && navigator.onLine && justSynced) {
        setTimeout(() => setJustSynced(false), 3000);
      }
    });
    return () => {
      offStatus();
      offQueue();
    };
  }, [justSynced]);

  if (online && pending === 0 && !justSynced && !guideOpen) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setGuideOpen(true)}
        className={`fixed bottom-4 right-4 z-[95] flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition cursor-pointer ${
          !online
            ? "border-amber-500/35 bg-amber-50/95 dark:bg-amber-950/85 text-amber-800 dark:text-amber-200"
            : pending > 0
              ? "border-sky-500/35 bg-sky-50/95 dark:bg-sky-950/85 text-sky-800 dark:text-sky-200"
              : "border-emerald-500/35 bg-emerald-50/95 dark:bg-emerald-950/85 text-emerald-800 dark:text-emerald-200"
        }`}
      >
        {!online ? (
          <>
            <WifiOff size={13} />
            <span>You&apos;re Offline</span>
            {pending > 0 && (
              <span className="rounded-full bg-amber-600 text-white px-1.5 py-0.2 text-[10px] font-bold tabular-nums">
                {pending}
              </span>
            )}
          </>
        ) : pending > 0 ? (
          <>
            <RefreshCw size={13} className="animate-spin" />
            <span>Syncing {pending} change{pending === 1 ? "" : "s"}…</span>
          </>
        ) : (
          <>
            <Check size={13} />
            <span>All caught up</span>
          </>
        )}
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setGuideOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#1e1e1e] p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900 dark:text-white">
                <HardDrive size={16} />
                <span>Offline Mode Guide</span>
              </div>
              <button onClick={() => setGuideOpen(false)} className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer">
                <X size={14} />
              </button>
            </div>

            <div className="rounded-xl bg-neutral-50 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] p-3 flex items-center justify-between">
              <span className="text-neutral-600 dark:text-neutral-300">
                Status: <strong>{online ? "Online" : "Offline"}</strong>
              </span>
              <span className="font-mono text-[11px] text-neutral-500">
                Pending edits: {pending}
              </span>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-500" /> What works offline
              </div>
              <ul className="list-disc pl-5 space-y-1 text-neutral-600 dark:text-neutral-400">
                <li>Open and read pages, databases, and widgets you opened while online.</li>
                <li>Edit blocks, create new pages, and update tasks — saved locally in IndexedDB on this device.</li>
              </ul>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                <ShieldAlert size={13} className="text-amber-500" /> What needs a connection
              </div>
              <ul className="list-disc pl-5 space-y-1 text-neutral-600 dark:text-neutral-400">
                <li>Inviting collaborators, publishing to the web, and AI calls (BYOK providers require the internet).</li>
                <li>Pages never opened before on this device show an unavailable-offline state until opened once online.</li>
              </ul>
            </div>

            <p className="text-[11px] text-neutral-500 leading-relaxed">
              When you reconnect, your queued edits upload in order. If another device edited the same block, you&apos;ll see it in Sync Center rather than losing changes.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
