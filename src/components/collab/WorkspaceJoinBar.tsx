import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { realtimeCollab } from '../../lib/realtimeCollab';
import { fetchPageCollaborators } from '../../lib/share/access';
import { Lock, Users, ScrollText } from 'lucide-react';
import PageActivityLogModal from './PageActivityLogModal';

interface WorkspaceJoinBarProps {
  onOpenSettings?: () => void;
  /** Current page — presence count is scoped to it when provided. */
  pageId?: string | null;
  /** Set when the current page is shared TO this user (they're an invitee,
   * not the owner) — the pill then describes their access level. */
  sharedRole?: string | null;
  /** True when the current page has collaborators or is public — the
   * owner-side "this page is open for collab" signal. */
  isPageShared?: boolean;
  /** True when the page is strictly private (owner only, not public, no invited collaborators). */
  isPrivate?: boolean;
  onToast?: (msg: string) => void;
}

const ROLE_LABELS: Record<string, string> = {
  editor: "can edit",
  commenter: "can comment",
  viewer: "view only",
  admin: "can manage",
  owner: "owner",
};

const SPRING_PILL = {
  type: "spring" as const,
  stiffness: 460,
  damping: 30,
  mass: 0.8,
};

export default function WorkspaceJoinBar({
  onOpenSettings,
  pageId,
  sharedRole,
  isPageShared,
  isPrivate,
  onToast,
}: WorkspaceJoinBarProps) {
  const [joined, setJoined] = useState(realtimeCollab.isJoined());
  const [peersOnline, setPeersOnline] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [shockwaveKey, setShockwaveKey] = useState(0);
  // How many people hold an explicit grant on this page. Without this the pill
  // can only say "Collab", which reads as if nobody else can join.
  const [collaboratorCount, setCollaboratorCount] = useState<number | null>(null);

  useEffect(() => {
    if (!pageId) { setCollaboratorCount(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const people = await fetchPageCollaborators(pageId);
        if (!cancelled) setCollaboratorCount(people.length);
      } catch {
        if (!cancelled) setCollaboratorCount(null);
      }
    })();
    return () => { cancelled = true; };
  }, [pageId]);

  useEffect(() => {
    const unsub1 = realtimeCollab.on('workspace:join', () => setJoined(true));
    const unsub2 = realtimeCollab.on('workspace:leave', () => setJoined(false));

    setPeersOnline(0);
    const unsub3 = realtimeCollab.on('presence:sync', ({ pageId: pid, users }) => {
      if (pageId && pid !== pageId) return;
      if (users) setPeersOnline(users.length);
    });
    const unsub4 = realtimeCollab.on('presence:join', ({ pageId: pid }) => {
      if (pageId && pid !== pageId) return;
      setPeersOnline(prev => prev + 1);
    });
    const unsub5 = realtimeCollab.on('presence:leave', ({ pageId: pid }) => {
      if (pageId && pid !== pageId) return;
      setPeersOnline(prev => Math.max(0, prev - 1));
    });

    return () => {
      unsub1();
      unsub2();
      unsub3();
      unsub4();
      unsub5();
    };
  }, [pageId]);

  const handleToggle = () => {
    if (isPrivate) {
      setShakeKey(prev => prev + 1);
      console.warn(`[Collab] Realtime collaboration is disabled because page "${pageId || 'current'}" is Private.`);
      onToast?.("This page is Private. Change visibility to Public to collaborate with others.");
      return;
    }

    setShockwaveKey(prev => prev + 1);
    if (joined) {
      realtimeCollab.leaveWorkspace();
      setJoined(false);
    } else {
      realtimeCollab.joinWorkspace();
      setJoined(true);
    }
  };

  const isInvitee = !!sharedRole;
  // `ROLE_LABELS` entries already read as verb phrases ("can edit"), so the
  // invitee label must not prefix another "can" — doing so rendered
  // "you can can edit".
  const roleLabel = ROLE_LABELS[sharedRole || ''] || 'shared';
  const liveLabel = peersOnline > 0
    ? `${peersOnline} online`
    : isPageShared
      ? (isInvitee ? `you ${ROLE_LABELS[sharedRole || ''] || 'can view'}` : 'shared')
      : null;

  const tooltip = isPrivate
    ? "Only you can open this page. Share it from the Share button — people you approve become collaborators."
    : isInvitee
      ? `Shared with you — ${roleLabel}. ${joined ? 'You appear online to collaborators.' : 'Click to appear online.'}`
      : isPageShared
        ? `${peersOnline > 0 ? `${peersOnline} collaborator${peersOnline > 1 ? 's' : ''} on this page. ` : 'This page is shared — collaborators can join. '}Click to ${joined ? 'leave' : 'join'} realtime collaboration.`
        : joined
          ? "Collab Active · Click to disconnect"
          : "Click to connect live collaboration";

  const statusKey = isPrivate
    ? "private"
    : isInvitee
      ? `invitee-${joined}-${peersOnline}`
      : `owner-${joined}-${peersOnline}-${isPageShared}`;

  const [logOpen, setLogOpen] = useState(false);

  return (
    <div className="flex items-center gap-1.5">
      <motion.button
        type="button"
        layout
        transition={SPRING_PILL}
        onClick={handleToggle}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.96 }}
        animate={
          isPrivate && shakeKey > 0
            ? { x: [0, -5, 5, -4, 4, -2, 2, 0] }
            : { x: 0 }
        }
        className={`group relative overflow-hidden flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-[11.5px] select-none cursor-pointer transition-colors duration-150 ${
          isPrivate
            ? "border-black/[0.07] dark:border-white/[0.08] bg-neutral-100/80 dark:bg-white/[0.04] text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200"
            : isInvitee
              ? "bg-blue-500/[0.08] border-blue-500/20 text-blue-700 dark:text-blue-300 hover:bg-blue-500/[0.13]"
              : joined
                ? "bg-emerald-500/[0.08] border-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/[0.13]"
                : "border-black/[0.07] dark:border-white/[0.08] bg-neutral-100/80 dark:bg-white/[0.04] text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white"
        }`}
        title={tooltip}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
            isPrivate
              ? "bg-neutral-400"
              : isInvitee
                ? "bg-blue-500"
                : joined
                  ? "bg-emerald-500"
                  : "bg-neutral-400"
          }`}
        />
        {isPrivate ? (
          <Lock size={11} className="opacity-70 shrink-0" />
        ) : (
          <Users size={11} className="opacity-75 shrink-0" />
        )}
        <span className="font-medium tracking-tight whitespace-nowrap">
          {isPrivate
            ? "Only you"
            : isInvitee
              ? `Shared${liveLabel ? ` · ${liveLabel}` : ""}`
              : peersOnline > 0
                ? `Collab · ${peersOnline} online`
                : isPageShared
                  ? `Collab${joined ? " · live" : ""}${collaboratorCount ? ` · ${collaboratorCount}` : ""}`
                  : joined
                    ? "Collab · live"
                    : "Collab"}
        </span>
      </motion.button>

      {pageId && !isPrivate && (
        <button
          type="button"
          onClick={() => setLogOpen(true)}
          title="Activity & Access Log"
          aria-label="Open activity and access log"
          className="grid h-7 w-7 place-items-center rounded-lg border border-black/[0.07] dark:border-white/[0.08] bg-neutral-100/80 dark:bg-white/[0.04] text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-white/[0.08] transition cursor-pointer"
        >
          <ScrollText size={13} />
        </button>
      )}

      {logOpen && pageId && (
        <PageActivityLogModal
          pageId={pageId}
          isOwner={!sharedRole}
          onClose={() => setLogOpen(false)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
