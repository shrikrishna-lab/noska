import React, { useEffect, useMemo, useRef, useState, useCallback, lazy, Suspense, useSyncExternalStore } from "react";
import { resolveAppVersion } from "./lib/appVersion";

export const APP_CURRENT_VERSION = resolveAppVersion(import.meta.env.VITE_APP_VERSION);
import { useNavigate, useLocation, useParams } from "react-router-dom";
import { isDesktop } from "./lib/desktop/platform";
import { isMobile, isNativeApp } from "./platform";
import MobileWorkspaceApp from "./platform/mobile/MobileWorkspaceApp";
import MobileAuthScreen from "./platform/mobile/MobileAuthScreen";
import { MobileControllerContext, type MobileAppController } from "./platform/mobile/MobileAppController";
import { devSignInLocal, isDevBypassAvailable } from "./lib/devAuth";
import { VOICE_SETTINGS_EVENT } from "./lib/desktop/DesktopBridge";
import { globalVoiceController } from "./lib/voice/voice-controller";
import { parseVoiceAgentCommand, scorePageName } from "./lib/voice/agent-commands";
import { viewLabel } from "./lib/viewTargets";
import { blankAgent, saveAgent } from "./features/agents/agentStore";
import { blankAutomation, saveAutomation } from "./features/automations/automationStore";
import { refreshDefinitions } from "./intelligence/triggerService";
import { collectLocalDiagnostics, queueLocalBugReport } from "./lib/diagnostics/localDiagnostics";
import { getDesktopIdentity, subscribePairing, pairingVersion, desktopSignOut, saveSession, toIdentity } from "./lib/desktop/pairing";
import { clearJournalCaches } from "./features/daily/journalDb";
import { clearMeetingCaches } from "./lib/meetingStore";
import { clearCalendarCaches } from "./lib/calendarStore";
import { clearBrowserAuthState } from "./lib/desktop/browserAuth";
import { handleShortcutEvent, useShortcuts } from "./lib/shortcuts";
import { ThemeProvider, useTheme } from "./contexts/ThemeContext";
import { UIProvider, useUI } from "./contexts/UIContext";
import { useEntitlements } from "./hooks/billing/useEntitlements";
import { isWorkspaceLockedByIndex, lockedWorkspaceMessage } from "./features/workspaces/lock";
import { filterPagesByWorkspace, filterByWorkspace } from "./features/workspaces/filter";
import { WorkspaceProvider, useWorkspace } from "./contexts/WorkspaceContext";
import { AIProvider, useAI } from "./contexts/AIContext";
import { TabProvider, useTabs } from "./contexts/TabContext";
import { WorkspaceTabBar } from "./components/tabs/WorkspaceTabBar";
import { Confetti, Toast, VoiceFloatingIndicator } from "./components/ui";
import OfflineStatusPill from "./components/OfflineStatusPill";
import { installReloadDiagnostics } from "./lib/reloadDiagnostics";
import { idbCachePages, idbGetAllCachedPages } from "./lib/offlineDb";
import { fetchStarterKits, applyStarterKit } from "./lib/starterKits";
import { InfoCardBanner } from "./components/InfoCardBanner";
import { ReleaseNotesModal } from "./components/ReleaseNotesModal";
import { useReleaseNotes } from "./hooks/useReleaseNotes";
import Sidebar from "./components/Sidebar";
import { LineNavigationRail } from "./features/navigation/line-nav";
import Topbar from "./components/Topbar";
import Editor from "./components/Editor";
import LoadingScreen from "./components/auth/LoadingScreen";
import { AuthRouteLoader, HomeDashboardSkeleton, WorkspaceShellSkeleton } from "./components/ui/NoskaSkeletons";
import { SettingsModal } from "./components/Modals";
import RingLoader from "./components/auth/RingLoader";
import DesktopSetupAnimation from "./components/desktop/DesktopSetupAnimation";
import AuthPage from "./components/auth/AuthPage";
import ClaimUsernameModal from "./components/auth/ClaimUsernameModal";
import { shouldShowUsernameClaimModal } from "./components/auth/usernameClaimGate";
import OnboardingPage from "./onboarding/pages/OnboardingPage";
import OnboardingTransitionOverlay from "./onboarding/components/OnboardingTransitionOverlay";
import CreateFirstWorkspaceGate from "./components/workspaces/CreateFirstWorkspaceGate";
import { createWorkspaceRow } from "./features/workspaces/service";
import { starterPageForTemplate } from "./onboarding/services/onboardingService";
import CommandPalette from "./components/CommandPalette";
import { TeamProvider } from "./lib/TeamContext";
import { CompanyProvider } from "./contexts/CompanyContext";
import StackedColumn from "./features/stacking/StackedColumn";
import SplitWorkspaceRenderer from "./features/split/SplitWorkspaceRenderer";
import { motion, AnimatePresence } from "framer-motion";
import { FileText } from "lucide-react";
import { encryptData, decryptData } from "./features/encryption/Encryption";
import { aiManager } from "./ai/AIManager";
import { initializeMemory } from "./ai/memory";
import { publishWorkspaceEvent } from "./ai/runtime";
import { startTriggerService } from "./intelligence/triggerService";
import { startReminderScheduler } from "./lib/reminderScheduler";
import { realtimeCollab } from "./lib/realtimeCollab";
(window as any).realtimeCollab = realtimeCollab;
import { auditEngine } from "./lib/auditEngine";

/** Marker the shared agent runtime stamps onto patches it makes, used for
 * automation loop prevention (see src/ai/runtime/AgentRuntime.ts). */
const PROVENANCE_KEY = "__noskaExec";

const AIPanel = lazy(() => import("./components/AIPanel"));
const AIRightPanel = lazy(() => import("./components/AIRightPanel"));
const CanvasView = lazy(() => import("./features/canvas/CanvasView"));
const GraphView = lazy(() => import("./features/graph/GraphView"));
const ExportPanel = lazy(() => import("./features/export/ExportPanel"));
const WebClipper = lazy(() => import("./features/clipper/WebClipper"));
const NoskaVoiceHub = lazy(() => import("./features/voice/NoskaVoiceHub"));
const VoiceAgentPrompt = lazy(() => import("./features/voice/VoiceAgentPrompt"));
const SpacedRepetition = lazy(() => import("./features/spaced/SpacedRepetition"));
const NoteLineage = lazy(() => import("./features/lineage/NoteLineage"));
const CoThinking = lazy(() => import("./features/collab/CoThinking"));
const LockPageModal = lazy(() => import("./features/encryption/Encryption").then(m => ({ default: m.LockPageModal })));
const ApiConsole = lazy(() => import("./features/api/ApiConsole"));
const VoiceCommandHUD = lazy(() => import("./features/voice/VoiceCommandHUD"));

import { setAppActionBridge } from "./core/actions/registerAppActions";
import { setScreenContext } from "./core/actions/focusStack";
import { isVoiceControlV2Enabled } from "./core/actions/featureFlag";
import { handleVoiceUtterance } from "./lib/voice/voice-orchestrator";

// Surfaces below the first workspace paint. The default product landing is a
// page (the editor), so the dashboard views, settings sheet, trash/share/help
// modals and reading surfaces are all interaction-deferred. Splitting them out
// of the App chunk cuts roughly a megabyte of minified JS from startup; each is
// warmed during idle (below) so the first open still feels instant.
const WorkspaceView = lazy(() => import("./components/WorkspaceViews").then(m => ({ default: m.WorkspaceView })));
const NewPageOverlay = lazy(() => import("./components/WorkspaceViews").then(m => ({ default: m.NewPageOverlay })));
const TrashModal = lazy(() => import("./components/Modals").then(m => ({ default: m.TrashModal })));
const ShareModal = lazy(() => import("./components/Modals").then(m => ({ default: m.ShareModal })));
const HelpModal = lazy(() => import("./components/Modals").then(m => ({ default: m.HelpModal })));
const CustomDialog = lazy(() => import("./components/Modals").then(m => ({ default: m.CustomDialog })));
const ProfileModal = lazy(() => import("./components/ProfileModal"));
const FocusZoom = lazy(() => import("./features/focus/FocusZoom"));
const ReadingMode = lazy(() => import("./features/reading/ReadingMode"));

// Warm the deferred chunks once the browser is idle. The 6s timeout keeps the
// work from being starved forever on busy pages, and `requestIdleCallback`
// guarantees it never competes with first paint or first input.
const warmDeferredSurfaces = () => {
  void import("./components/WorkspaceViews").catch(() => {});
  void import("./components/Modals").catch(() => {});
  void import("./components/ProfileModal").catch(() => {});
  void import("./features/focus/FocusZoom").catch(() => {});
  void import("./features/reading/ReadingMode").catch(() => {});
};
if (typeof requestIdleCallback !== "undefined") {
  requestIdleCallback(warmDeferredSurfaces, { timeout: 6000 });
} else {
  setTimeout(warmDeferredSurfaces, 3500);
}

import { useAuth, useUser, useClerk, useSession } from "@clerk/react";
import { supabase, setClerkSessionToken, setClerkEdgeToken, currentAccessToken } from "./lib/supabase";
import { NotificationPlatformProvider, NotificationNavigationBridge } from "./features/notifications/Provider";
import SpacesHubBridge from "./features/spaces/SpacesHubBridge";
import LoginGate from "./components/auth/LoginGate";
import DesktopAuthScreen from "./components/auth/DesktopAuthScreen";
import { WaitlistGate } from "./components/auth/WaitlistGate";
import { useLaunchSettings } from "./hooks/useLaunchSettings";
import { TEST_MODE } from "./lib/envGuard";
import { capture, identifyUser, resetIdentity } from "./lib/posthog";
import { setSentryUser, captureException } from "./lib/sentry";


import {
  uid,
  now,
  covers,
  emojis,
  timeAgo,
  plainText,
  blockFor,
  textToBlocks,
  makeEmptyDatabase,
  migrateLegacyIds,
  slugifyWorkspaceName
} from "./utils/helpers";
import { storageApi, initStorageSyncBaseline, flushStorageSyncVerified, discardPendingSyncWrites, purgePageFromSyncState, isRecentlyDeletedPage, hasPendingPageSync, subscribeSavedPageMeta } from "./utils/storage";
import { subscribeToPages, subscribeToPagePermissions, subscribeToWorkspaces } from "./lib/pagesRealtime";
import {
  fetchPagesDeltaOrFull,
  isOwnEchoOp,
  loadSyncQueue,
  removeSyncOp,
  subscribeSyncStatus,
} from "./lib/syncEngine";
import {
  normalizePages,
  getPageSubtreeIds,
  ensurePageEntity
} from "./utils/pageTreeOps";
import {
  fetchPages, fetchPageById, fetchSettings, fetchAIChats, savePage, deletePage, saveSetting, fetchUserProfile, fetchUserProfileWithStatus, setOnboardingComplete,
  fetchPageInvites, acceptPageInvite, declinePageInvite, fetchSharedPages, updateSharedPage as updateSharedPageRemote, autoAcceptPendingInvites
} from "./lib/supabaseService";
import type { Page, AIChat } from "./lib/supabaseService";
import { buildPageLink } from "./lib/share/origin";
import { hasLocalTestCredentials, signInAsLocalTestUser } from "./lib/devLocalAuth";
import type { LinkAccess as PageLinkAccess } from "./lib/share/access";
import { getPageAccessInfo, forkPage, type PageAccessInfo } from "./lib/share/access";
import PageAccessGate from "./components/PageAccessGate";
import type { Block, LineageEntry } from "../types/blocks";
import type { OnboardingFormData, OnboardingPagePreview } from "./onboarding/types";

const TRASH_PURGE_DAYS = 30;
const TRASH_PURGE_MS = TRASH_PURGE_DAYS * 24 * 60 * 60 * 1000;

function purgeExpiredTrash(sourcePages: Page[], referenceTime: number = Date.now()): Page[] {
  const byId = new Map(sourcePages.map((page) => [page.id, page]));
  const purgeIds = new Set<string>();

  const markSubtree = (id: string) => {
    if (!byId.has(id) || purgeIds.has(id)) return;
    purgeIds.add(id);
    sourcePages.forEach((candidate) => {
      if (candidate.parentId === id) markSubtree(candidate.id);
    });
    (byId.get(id)?.content || []).forEach(markSubtree);
  };

  sourcePages.forEach((page) => {
    if (!page.trashed) return;
    const purgeAt = page.purgeAfter || page.deleteAfter;
    if (purgeAt && new Date(purgeAt).getTime() <= referenceTime) {
      markSubtree(page.id);
    }
  });

  return purgeIds.size ? sourcePages.filter((page) => !purgeIds.has(page.id)) : sourcePages;
}

/**
 * DB-first page restore, step 2: merge localStorage into rows already fetched
 * from Supabase. Callers MUST await fetchPages() before invoking this so the
 * DB read is never raced by the local read. Merge rule: for a page present in
 * both, the newer updatedAt wins (covers offline edits not yet flushed);
 * local-only pages (created offline / flush unverified at logout) are
 * appended so they re-sync under the signed-in user.
 */
function readLocalPagesCache(userId?: string | null): Page[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(`noska_cached_pages_${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Page[]) : [];
  } catch {
    return [];
  }
}

function writeLocalPagesCache(userId: string | null | undefined, pages: Page[]): void {
  if (!userId) return;
  try {
    localStorage.setItem(`noska_cached_pages_${userId}`, JSON.stringify(pages.slice(0, 200)));
  } catch {
    // quota exceeded — IndexedDB still holds the full cache
  }
}

async function mergeLocalStoragePages(remotePages: Page[], userId?: string | null): Promise<Page[]> {
  if (!userId) return remotePages;
  try {
    const pendingOps = loadSyncQueue(userId).filter((op) => op.entityType === "page" && op.status === "pending");
    if (pendingOps.length === 0) return remotePages;
    const remoteMap = new Map(remotePages.map((p) => [p.id, p]));
    const result = [...remotePages];
    for (const op of pendingOps) {
      const localPage = op.payload as unknown as Page;
      if (!localPage?.id) continue;
      const existing = remoteMap.get(localPage.id);
      if (!existing) {
        // Only keep local-only pages that have an un-synced pending op (never resurrect deleted server pages)
        result.push(localPage);
      } else if (typeof op.baseVersion === "number" && typeof existing.version === "number" && existing.version <= op.baseVersion) {
        const idx = result.findIndex((p) => p.id === localPage.id);
        if (idx >= 0) result[idx] = localPage;
      }
    }
    return result;
  } catch (e) {
    console.warn("App: pending queue merge failed", e);
    return remotePages;
  }
}

function App() {
  return (
    <ThemeProvider>
      <UIProvider>
        <WorkspaceProvider>
          <TabProvider>
            <AIProvider>
              <AppContent />
            </AIProvider>
          </TabProvider>
        </WorkspaceProvider>
      </UIProvider>
    </ThemeProvider>
  );
}

function AppContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const routeParams = useParams();
  // Share links the signed-in user cannot open yet. Declared up here because
  // the URL-sync effect below must know about them before it rewrites the path.
  const routePageId = routeParams.pageId || null;
  // Read by the bootstrap effect below *after* its awaits, by which point the
  // router has matched the route. Reading `routeParams.pageId` directly there
  // captured the pre-match value (undefined), so a deep link looked like "no
  // page in the URL" and the restored last-open page won instead.
  const routePageIdRef = useRef<string | null>(null);
  routePageIdRef.current = routePageId;
  const [pendingSharedPageId, setPendingSharedPageId] = useState<string | null>(null);
  // Page ids the gate has already resolved (forked, or handed over) so the
  // overlay does not immediately re-open behind the editor.
  const gateDismissedRef = useRef<Set<string>>(new Set());
  const [forkBusy, setForkBusy] = useState(false);
  // Mirrors of `activeId` / `pages` for the realtime callbacks above, which
  // must not re-subscribe every time the active page changes.
  const activeIdRef = useRef<string | null>(null);
  const pagesRef = useRef<Page[]>([]);
  const [appFlowState, setAppFlowState] = useState<"loading" | "auth" | "onboarding" | "workspace">("loading");
  const [onboardingTransition, setOnboardingTransition] = useState<{ workspaceName: string; username?: string | null } | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const { notes: releaseNotes, dismiss: dismissReleaseNotes } = useReleaseNotes();
  const [currentUsername, setCurrentUsername] = useState<string | null>(null);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const [currentUserAvatar, setCurrentUserAvatar] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [bootstrapError, setBootstrapError] = useState(false);
  const offlineBootstrapRef = useRef(false);
  const [bootstrapRetry, setBootstrapRetry] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [voiceSettingsRequested, setVoiceSettingsRequested] = useState(false);
  const [voiceAgentPrompt, setVoiceAgentPrompt] = useState<{ providerId: string; providerName: string } | null>(null);
  /** Spoken voice-agent command handed to the AI panel's agentic pipeline. */
  const [aiSeedPrompt, setAiSeedPrompt] = useState<string | null>(null);
  const [showDesktopSetup, setShowDesktopSetup] = useState(() => {
    if (typeof window === "undefined") return false;
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("setup") === "1") return true;
    if (isDesktop()) {
      const seenVer = localStorage.getItem("noska_setup_seen_version");
      return !localStorage.getItem("noska_setup_completed") || (Boolean(APP_CURRENT_VERSION) && seenVer !== APP_CURRENT_VERSION);
    }
    return false;
  });

  const handleDesktopSetupComplete = useCallback(() => {
    try {
      localStorage.setItem("noska_setup_completed", "1");
      if (APP_CURRENT_VERSION) localStorage.setItem("noska_setup_seen_version", APP_CURRENT_VERSION);
    } catch {}
    setShowDesktopSetup(false);
  }, []);

  useEffect(() => {
    const handleTriggerSetup = () => setShowDesktopSetup(true);
    window.addEventListener("noska:trigger-setup", handleTriggerSetup);
    return () => window.removeEventListener("noska:trigger-setup", handleTriggerSetup);
  }, []);

  const [
    { pages, sharedPages, activeId, workspaceName, workspaceRows, activeWorkspaceId, visiblePages, pendingInvites, collapsedPages,
      renameFocusId, appView, pageMode, stackedPageIds, readingPage, focusedBlock,
      decryptionKeys, saveState, query, needsUsernameClaim, onboardingOpen, history, future },
    { setPages, setSharedPages, setActiveId, setWorkspaceName, setActiveWorkspaceId, refreshWorkspaceRows, setPendingInvites,
      setCollapsedPages, setRenameFocusId, setAppView, setPageMode, setStackedPageIds,
      setReadingPage, setFocusedBlock, setDecryptionKeys, setSaveState, setQuery,
      setNeedsUsernameClaim, setOnboardingOpen, commitPages, togglePageCollapse, undo, redo }
  ] = useWorkspace();

  useEffect(() => {
    return subscribeSyncStatus((s) => {
      if (s.kind === "syncing") setSaveState("Syncing...");
      else if (s.kind === "offline") setSaveState("Offline");
      else if (s.kind === "pending") setSaveState(`Pending (${s.pendingCount})`);
      else if (s.kind === "conflict") setSaveState("Conflict merged");
      else if (s.kind === "failed") setSaveState("Sync failed");
      else setSaveState("Saved");
    });
  }, [setSaveState]);

  useEffect(() => {
    installReloadDiagnostics();
  }, []);

  useEffect(() => {
    if (pages.length > 0) {
      void idbCachePages(pages);
      if (currentUserId) writeLocalPagesCache(currentUserId, pages);
    }
  }, [pages, currentUserId]);

  // A share link can point at a page this user cannot open. Resolved here —
  // immediately after useWorkspace() and therefore before the URL-sync effect
  // further down — so the sync knows to leave the path alone and the gate can
  // take it over instead of the visitor being dropped into their own workspace.
  const routePageIsMine = useMemo(
    () => !!routePageId && pages.some((p) => p.id === routePageId),
    [routePageId, pages],
  );
  const routePageIsShared = useMemo(
    () => !!routePageId && sharedPages.some((p) => p.id === routePageId),
    [routePageId, sharedPages],
  );
  const gatePageId = routePageId
    && !routePageIsMine
    && !routePageIsShared
    && !gateDismissedRef.current.has(routePageId)
    // Wait for the first load to settle, not for a non-empty page list:
    // somebody following a share link may have zero pages of their own.
    && !loading
    ? routePageId
    : null;

  const [
    { sidebarOpen, paletteOpen, settingsOpen, settingsInitialTab, templateOpen,
      newPageOpen, newPageDraft, trashOpen, shareOpen, helpOpen, exportOpen,
      clipperOpen, voiceOpen, reviewOpen, lineageOpen, collabOpen, encryptOpen,
      apiConsoleOpen, confetti, toast, dialogState },
    { setSidebarOpen, setPaletteOpen, setSettingsOpen, setSettingsInitialTab,
      setTemplateOpen, setNewPageOpen, setNewPageDraft, setTrashOpen,
      setShareOpen, setHelpOpen, setExportOpen, setClipperOpen, setVoiceOpen,
      setReviewOpen, setLineageOpen, setCollabOpen, setEncryptOpen,
      setApiConsoleOpen, setConfetti, setToast, setDialogState, showToast }
  ] = useUI();

  const [{ theme, themeFx }, { setTheme, setThemeFx }] = useTheme();

  const { openTab, splitPage, panes: tabPanes } = useTabs();

  // Split-pane awareness (#36): pages currently open in any pane/tab, so the
  // AI can reason about "the page in the other pane" and agents can target
  // exactly what the user is looking at.
  const openPanePages = useMemo(() => {
    const ids = new Set<string>();
    for (const pane of Object.values(tabPanes || {})) {
      for (const t of pane?.tabs || []) {
        if (t.type === "page" && t.targetId) ids.add(t.targetId);
      }
    }
    ids.delete(activeId || "");
    return [...ids]
      .map((id) => pages.find((p) => p.id === id && !p.trashed))
      .filter((p): p is Page => Boolean(p));
  }, [tabPanes, activeId, pages]);

  const [
    { aiOpen, aiRightOpen, apiKey, aiProvider, nvidiaKey, aiChats, activeChatId, ghostWriterEnabled },
    { setAiOpen, setAiRightOpen, setApiKey, setAiProvider, setNvidiaKey,
      setAiChats, setActiveChatId, setGhostWriterEnabled }
  ] = useAI();

  useEffect(() => {
    const handleWorkspaceDeleted = (e: Event) => {
      const deletedId = (e as CustomEvent<{ workspaceId?: string }>).detail?.workspaceId;
      if (!deletedId) return;
      setPages((prev) => prev.filter((p) => p.workspaceId !== deletedId));
      setAiChats((prev) => prev.filter((c) => c.workspaceId !== deletedId));
    };
    window.addEventListener("noska:workspace-deleted", handleWorkspaceDeleted);
    return () => window.removeEventListener("noska:workspace-deleted", handleWorkspaceDeleted);
  }, [setPages, setAiChats]);

  // Clerk auth hooks — replaces Supabase auth session management
  const { isLoaded: clerkLoadedRaw, isSignedIn: clerkSignedIn } = useAuth();
  const { user: clerkUserRaw } = useUser();
  // Desktop browser-pairing identity (phase-2 auth): when the installed app
  // has been linked via noska.me/connect-desktop, it is treated exactly like
  // a Clerk user so every downstream gate works unchanged.
  const desktopAuthVersion = useSyncExternalStore(subscribePairing, pairingVersion);
  const desktopIdentity = useMemo(
    () => (isDesktop() ? getDesktopIdentity() : null),
    [desktopAuthVersion]
  );
  const clerkLoaded = clerkLoadedRaw || isDesktop() || isMobile();
  const isSignedIn = clerkSignedIn || !!desktopIdentity;
  const clerkUser = desktopIdentity ?? clerkUserRaw;
  const { session } = useSession();
  const clerk = useClerk();

  // Boot watchdog: Clerk's production publishable key only accepts
  // https://*.noska.me origins (server-side 400 otherwise). On localhost
  // or plain-http origins the Clerk client never finishes loading, and
  // without this the app would sit on the spinner below forever with the
  // failure visible only in the devtools console — surface it in-app.
  const [clerkStallSecs, setClerkStallSecs] = useState(0);
  useEffect(() => {
    if (clerkLoadedRaw || isDesktop() || isMobile() || !loading) return;
    const t = setInterval(() => setClerkStallSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [clerkLoadedRaw, loading]);

  // Direct-access magic link: the admin panel generates a URL like
  // `/<route>?ticket=<sign_in_token>` (see admin-api users.ts sign_in_token).
  // Consume the ticket client-side so the link works regardless of the
  // Clerk Account Portal / Cloudflare redirect behaviour.
  const ticketConsumed = useRef(false);
  const [ticketPending, setTicketPending] = useState(false);
  useEffect(() => {
    if (!clerkLoaded) return;
    const params = new URLSearchParams(window.location.search);
    const ticket = params.get("ticket");
    if (!ticket) return;
    // If we're already signed in the ticket is redundant — just drop it.
    if (isSignedIn) {
      params.delete("ticket");
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}${window.location.hash}`;
      window.history.replaceState({}, "", next);
      return;
    }
    if (ticketConsumed.current) return;
    ticketConsumed.current = true;
    setTicketPending(true);
    (async () => {
      let signedIn = false;
      try {
        const signInAttempt = await clerk.client.signIn.create({ strategy: "ticket", ticket });
        if (signInAttempt.createdSessionId) {
          await clerk.setActive({ session: signInAttempt.createdSessionId });
          signedIn = true;
        }
      } catch (e) {
        console.warn("App: ticket sign-in failed", e);
      } finally {
        // Always drop the ticket from the URL — it's single-use. If the
        // sign-in failed, send the user to the auth screen.
        params.delete("ticket");
        const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}${window.location.hash}`;
        window.history.replaceState({}, "", next);
        setTicketPending(false);
        if (!signedIn) setAppFlowState("auth");
      }
    })();
  }, [clerkLoaded, isSignedIn, clerk]);

  // Launch settings — used to decide whether the waitlist gate should apply.
  const { settings: launchSettings, loading: launchSettingsLoading } = useLaunchSettings();
  // Desktop + mobile show only the core surfaces (login/onboarding/workspace) —
  // waitlist and launch-mode gates are web-only marketing funnels.
  const waitlistActive = !isDesktop() && !isMobile() && !launchSettingsLoading
    && (launchSettings.launch_mode === "waitlist" || launchSettings.login_mode === "waitlist");

  useEffect(() => {
    window.noskaPrompt = (title: string, defaultValue = "", placeholder = "") => {
      return new Promise<string | null>((resolve) => {
        setDialogState({
          open: true,
          type: "prompt",
          title,
          placeholder,
          defaultValue,
          resolve: resolve as (value: string | boolean | null) => void
        });
      });
    };

    window.noskaConfirm = (title: string) => {
      return new Promise<boolean>((resolve) => {
        setDialogState({
          open: true,
          type: "confirm",
          title,
          placeholder: "",
          defaultValue: "",
          resolve: resolve as (value: string | boolean | null) => void
        });
      });
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("noska_ghost_writer_enabled", JSON.stringify(ghostWriterEnabled));
  }, [ghostWriterEnabled]);

  const hydrated = useRef(false);
  const identityGeneration = useRef(0);
  // Set when logout could NOT verify its page flush reached Supabase: the
  // "pages" localStorage key is then deliberately preserved for recovery on
  // the next login, and the autosave effect must not overwrite it with the
  // post-logout empty state. Cleared once a login restore re-establishes state.
  const preserveLocalPages = useRef(false);
  // Latest committed pages state — handleLogout force-writes this to storage
  // before flushing so edits made inside the autosave debounce window
  // (< 500ms before logout) still reach the dirty queue.
  const pagesSnapshotRef = useRef<Page[]>([]);
  const persistedPagesRef = useRef<Page[] | null>(null);
  const persistedDecryptionKeysRef = useRef<typeof decryptionKeys | null>(null);
  pagesSnapshotRef.current = pages;
  // A deep-link page is an initial navigation request, not a permanent
  // selection lock. This ref prevents the route-sync effect from reapplying
  // the URL page every time pages change (for example when a recent/favorite
  // page is edited or a new page is created).
  const appliedRoutePageRef = useRef<string | null>(null);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  // Real bug, fixed: this used to match `activeId` against ANY page
  // regardless of trashed status, so trashing the active page (with no
  // sibling to fall back to — trashPageSubtree only reassigns activeId
  // when it finds a non-trashed replacement) left activeId pointed at a
  // now-trashed page. The topbar/editor kept showing it as if nothing
  // happened, and reloading "restored" it — really it was never
  // deactivated, just still sitting in `pages` with `trashed: true`.
  // Every fallback here must exclude trashed pages — including the last
  // one, which used to be a bare `pages[0]` that could itself be trashed
  // if every page in the workspace was. When no non-trashed page exists
  // at all, activePage is correctly undefined, which renders the
  // (now-fixed, recoverable) empty-pages screen instead of a trashed page.
  // Checked in order: (1) an owned, non-trashed page matching activeId,
  // (2) a page shared TO this user matching activeId — this is what makes
  // a shared page's deep link / Inbox "open page" actually resolve, (3)
  // only if NEITHER matches, fall back to the first owned non-trashed
  // page (the original empty-active-id / trashed-active-page recovery
  // behavior, unchanged). `isSharedActivePage` lets the block-patch/
  // updatePage call sites below route edits through updateSharedPage()
  // instead of the normal commitPages() pipeline, which would otherwise
  // silently reassign ownership (see sharedPages' declaration comment).
  // A shared page's own `permission` field (getPagePermission/Editor.tsx's
  // existing "View only" badge/edit-gating) is derived from its grant role
  // here rather than mutated at the source — `permission` is otherwise a
  // distinct, purely client-side "read-only toggle" concept (see its own
  // doc comment in supabaseService.ts) that this shouldn't conflate with.
  // `viewer`/`commenter` grants render read-only; only `editor` allows edits.
  // Factored into a helper (real bug fix, found during live UI QA): the
  // stacked-column `colPage` lookup below used to read straight from
  // `sharedPages` without this mapping, so a viewer/commenter opening a
  // shared page via the stacked column (e.g. Ctrl-click from Inbox/Library)
  // got full edit affordances in the actual Editor.tsx rendering path even
  // though `activePage` correctly showed read-only.
  const withSharedPermission = (p: Page): Page =>
    ({ ...p, permission: p.sharedRole === "editor" ? "edit" as const : "view" as const });

  const activeOwnedMatch = useMemo(() => pages.find((p) => p.id === activeId && !p.trashed), [pages, activeId]);
  const activeSharedMatch = useMemo(() => !activeOwnedMatch ? sharedPages.find((p) => p.id === activeId) : undefined, [activeOwnedMatch, sharedPages, activeId]);
  const isSharedActivePage = !activeOwnedMatch && !!activeSharedMatch;
  const activePage = useMemo(() =>
    activeOwnedMatch
    || (activeSharedMatch ? withSharedPermission(activeSharedMatch) : undefined)
    || visiblePages[0]
    || (workspaceRows.length === 0 ? undefined : pages.find((p) => !p.trashed)),
    [activeOwnedMatch, activeSharedMatch, visiblePages, pages, workspaceRows.length]
  );
  const trashPages = useMemo(() => pages.filter((p) => p.trashed), [pages]);
  // Trash is per-workspace: each workspace sees only its own deleted pages,
  // so restoring never drops a page into a different workspace.
  const visibleTrashPages = useMemo(
    () => filterPagesByWorkspace(trashPages, activeWorkspaceId, workspaceRows),
    [trashPages, activeWorkspaceId, workspaceRows],
  );
  // AI chats are per-workspace too; legacy chats without a workspace attach
  // to the oldest one, mirroring the page rule.
  const visibleAiChats = useMemo(
    () => filterByWorkspace(aiChats, activeWorkspaceId, workspaceRows),
    [aiChats, activeWorkspaceId, workspaceRows],
  );
  const pageText = activePage ? plainText(activePage) : "";

  // Locked workspaces (past the plan's workspace allowance) are fully
  // read-only: every mutation below goes through guardLocked, while import
  // and export keep working. Reads, search, and navigation are unaffected.
  const { limit: getEntLimit } = useEntitlements();
  const wsEntLimit = getEntLimit("max_workspaces");
  const activeWorkspaceLocked = useMemo(
    () => isWorkspaceLockedByIndex(workspaceRows, activeWorkspaceId, wsEntLimit),
    [workspaceRows, activeWorkspaceId, wsEntLimit],
  );
  const activeWorkspaceName = useMemo(
    () => workspaceRows.length === 0
      ? "No Workspace"
      : (workspaceRows.find((w) => w.id === activeWorkspaceId)?.name ?? workspaceName),
    [workspaceRows, activeWorkspaceId, workspaceName],
  );
  const guardLocked = useCallback(() => {
    if (!activeWorkspaceLocked) return false;
    showToast(lockedWorkspaceMessage(activeWorkspaceName));
    return true;
  }, [activeWorkspaceLocked, activeWorkspaceName, showToast]);

  // Switching workspaces hides the open page: fall back to the first page
  // of the newly visible workspace instead of a hidden one.
  useEffect(() => {
    if (activeId
      && !visiblePages.some((p) => p.id === activeId)
      && !sharedPages.some((p) => p.id === activeId)) {
      setActiveId(null);
    }
  }, [visiblePages, sharedPages, activeId, setActiveId]);
  useEffect(() => {
    if (activeChatId && !visibleAiChats.some((c) => c.id === activeChatId)) {
      setActiveChatId(null);
    }
  }, [visibleAiChats, activeChatId, setActiveChatId]);
  // Panels receive the visible slice for display, but their updates must
  // merge back into the full account list so hidden workspaces' chats
  // are never dropped from state. Updater functions already operate by id
  // and apply cleanly to the full list.
  const mergeAiChats = useCallback((prev: AIChat[], next: AIChat[] | ((prev: AIChat[]) => AIChat[])) => {
    if (typeof next === "function") return (next as (prev: AIChat[]) => AIChat[])(prev);
    const ids = new Set(next.map((c) => c.id));
    return [...next, ...prev.filter((c) => !ids.has(c.id))];
  }, []);

  const toolContext = useMemo(() => ({
    currentPage: activePage,
    pages: visiblePages,
    aiChats: visibleAiChats,
    activeChatId,
    actions: {
      createPage: (title: string, icon?: string, content?: string, tags?: string) => {
        const id = uid();
        const blocks = content ? textToBlocks(content) : [{ id: uid(), type: "text", text: "" }];
        const page = {
          id, title, icon: icon || "FileText", cover: null,
          parentId: null, favorite: false, trashed: false,
          tags: tags ? tags.split(',').map(t => t.trim()).filter(Boolean) : [],
          updatedAt: now(), blocks,
          workspaceId: activeWorkspaceId || workspaceRows[0]?.id || null,
          lineage: [{ action: "ai-created" as const, timestamp: now(), detail: `Created by AI: "${title}"` }]
        } as unknown as Page;
        commitPages([page, ...pages]);
        setActiveId(id);
        setAppView("page");
        setRenameFocusId(id);
        return id;
      },
      // Agent navigation (open_view / open_page tools + AI-panel fast path).
      // Routed through a ref because the navigation handlers are declared
      // later in this component; calls always happen post-render.
      openView: (view: string) => navigationRef.current.openView(view),
      openPage: (pageId: string) => navigationRef.current.openPage(pageId),
      renamePage: (title: string) => updatePage(activePage.id, { title }),
      appendBlocks: (blocks: Block[]) => {
        auditEngine.log({ pageId: activePage.id, userId: realtimeCollab.getUser()?.userId || 'ai', userName: 'AI', action: 'ai_generated', aiProvider: aiManager.getActiveProviderName(), aiModel: aiManager.getActiveModelName(), contentBefore: { blockCount: activePage.blocks.length }, contentAfter: { blockCount: activePage.blocks.length + blocks.length }, detail: `AI appended ${blocks.length} blocks` });
        updatePage(activePage.id, { blocks: [...activePage.blocks, ...blocks] });
      },
      setPageTags: (tags: unknown[]) => updatePage(activePage.id, { tags }),
      updateAnyPage: (id: string, patch: Partial<Page>) => updatePage(id, patch),
      replaceBlocks: (blocks: Block[]) => {
        auditEngine.log({ pageId: activePage.id, userId: realtimeCollab.getUser()?.userId || 'ai', userName: 'AI', action: 'ai_edit', contentBefore: { blocks: activePage.blocks }, contentAfter: { blocks }, detail: 'AI replaced all blocks' });
        updateBlocks(blocks);
      },
      insertBlock: (index: number, block: Block) => {
        auditEngine.log({ pageId: activePage.id, userId: realtimeCollab.getUser()?.userId || 'ai', userName: 'AI', action: 'ai_edit', blockId: block.id, contentAfter: block, detail: `AI inserted ${block.type} block at position ${index}` });
        const blocks = [...(activePage?.blocks || [])];
        blocks.splice(index, 0, block);
        updateBlocks(blocks);
      },
      deleteBlock: (blockId: string) => {
        const target = (activePage?.blocks || []).find(b => b.id === blockId);
        if (!target) return;
        auditEngine.log({ pageId: activePage.id, userId: realtimeCollab?.getUser?.()?.userId || 'ai', userName: 'AI', action: 'delete', blockId, contentBefore: target, detail: 'AI deleted block' });
        updateBlocks((activePage?.blocks || []).filter(b => b.id !== blockId));
      },
      updateBlockById: (blockId: string, patch: Record<string, unknown>) => {
        const target = (activePage?.blocks || []).find(b => b.id === blockId);
        if (!target) return;
        auditEngine.log({ pageId: activePage.id, userId: realtimeCollab?.getUser?.()?.userId || 'ai', userName: 'AI', action: 'edit', blockId, contentBefore: target, contentAfter: { ...target, ...patch }, detail: 'AI updated block' });
        updateBlock(blockId, patch);
      },
      undo: () => undo(),
      redo: () => redo(),
      updateChats: (next: AIChat[]) => setAiChats((prev) => mergeAiChats(prev, next)),
      setActiveChat: (id: string | null) => setActiveChatId(id),
    }
  }), [activePage, visiblePages, visibleAiChats, activeChatId, pages, activeWorkspaceId, setAiChats, setActiveChatId]);

  const dark = theme === "dark" || (theme === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);

  // ── Intelligence platform wiring: expose the live tool context so agents
  // and automations can execute through the same actions as interactive AI,
  // and start the trigger service (workspace events + schedules) once
  // authenticated. The service is idempotent.
  useEffect(() => {
    (window as unknown as { __noskaToolContext?: () => unknown }).__noskaToolContext = () => ({
      currentPage: toolContext.currentPage,
      pages: toolContext.pages,
      actions: toolContext.actions,
    });
  }, [toolContext]);

  useEffect(() => {
    if (!isSignedIn) return;
    return startTriggerService({
      getContext: () => {
        const get = (window as unknown as { __noskaToolContext?: () => unknown }).__noskaToolContext;
        return (get ? get() : { pages: [], actions: {} }) as never;
      },
      onNotify: showToast,
    });
  }, [isSignedIn, clerkUser?.id]);

  useEffect(() => {
    return startReminderScheduler((reminder) => {
      showToast(`Reminder: ${reminder.text}`);
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.classList.toggle("light", !dark);
  }, [dark]);

  useEffect(() => {
    if (isSignedIn && clerkUser) {
      identifyUser(clerkUser.id, {
        email: clerkUser.emailAddresses?.[0]?.emailAddress,
        name: `${clerkUser.firstName ?? ""} ${clerkUser.lastName ?? ""}`.trim() || clerkUser.username || undefined,
        created_at: clerkUser.createdAt,
      });
      setSentryUser({
        id: clerkUser.id,
        email: clerkUser.emailAddresses?.[0]?.emailAddress,
        name: `${clerkUser.firstName ?? ""} ${clerkUser.lastName ?? ""}`.trim() || clerkUser.username || undefined,
      });
    } else {
      setSentryUser(null);
    }
  }, [isSignedIn, clerkUser]);

  useEffect(() => {
    if (session) {
      // Supabase verifies the Clerk JWT template named `supabase` (issuer,
      // audience, and claims configured for the database/RLS policies).
      // Fall back to default Clerk token if template is not configured.
      setClerkSessionToken(async (opts?: { skipCache?: boolean }) => {
        const skipCache = opts?.skipCache === true;
        try {
          const token = await session.getToken({ template: "supabase", ...(skipCache ? { skipCache: true } : {}) });
          if (token) return token;
        } catch {}
        try {
          return await session.getToken(skipCache ? { skipCache: true } : undefined);
        } catch {
          return null;
        }
      });
      setClerkEdgeToken(async (opts?: { skipCache?: boolean }) => {
        try {
          return await session.getToken(opts?.skipCache ? { skipCache: true } : undefined);
        } catch {
          return null;
        }
      });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("noska:billing-changed"));
      }
      // Realtime authorizes its connection once, at join time. Channels created
      // before this effect ran joined anonymously, and because RLS applies to
      // `postgres_changes`, every event for a private row was filtered out —
      // subscriptions looked healthy ("SUBSCRIBED") but delivered nothing.
      // Pushing the token onto the realtime client re-authorizes existing
      // channels so live updates actually arrive after sign-in.
      const pushRealtimeAuth = async () => {
        try {
          const token = (await session.getToken({ template: "supabase" }).catch(() => null)) || (await session.getToken());
          if (token) await supabase.realtime.setAuth(token);
        } catch (e) {
          console.warn("App: realtime auth refresh failed", e);
        }
      };

      void pushRealtimeAuth();
      const refreshTimer = setInterval(() => {
        void pushRealtimeAuth();
      }, 45_000);
      const onVisible = () => {
        if (document.visibilityState === "visible") void pushRealtimeAuth();
      };
      document.addEventListener("visibilitychange", onVisible);
      return () => {
        clearInterval(refreshTimer);
        document.removeEventListener("visibilitychange", onVisible);
      };
    } else {
      setClerkSessionToken(() => Promise.resolve(null));
      setClerkEdgeToken(() => Promise.resolve(null));
    }
  }, [session]);

  useEffect(() => {
    hydrated.current = false;
    setBootstrapError(false);
    const generation = ++identityGeneration.current;
    let mounted = true;
    const isCurrent = () => mounted && identityGeneration.current === generation;
    const initialPages = pagesSnapshotRef.current;
    // Dev-only local identity (TEST_MODE + explicit credentials). Established
    // here so the single hydration path below serves it too, rather than
    // duplicating the fetch/apply sequence in a parallel branch.
    const localIdentityPromise = TEST_MODE && hasLocalTestCredentials()
      ? signInAsLocalTestUser().catch((err) => {
        console.error("App: local test sign-in failed", err);
        return null;
      })
      : Promise.resolve(null);
    const userId = isSignedIn && clerkUser ? clerkUser.id : null;
    const previousUserId = currentUserId || (() => { try { return localStorage.getItem("noska_user_id"); } catch { return null; } })();
    const restoreLocal = !userId || !previousUserId || previousUserId === userId;
    // Switch-identity teardown applies to Clerk sessions only. Under TEST_MODE
    // the identity comes from local credentials and `userId` stays null, so
    // comparing against it would tear the session down on every re-run.
    if (!TEST_MODE && currentUserId && currentUserId !== userId) {
      setCurrentUserId(null);
      setCurrentUsername(null);
      setCurrentUserAvatar(null);
      setCurrentUserEmail(null);
      setSharedPages([]);
      setPendingInvites([]);
      setAppFlowState(userId ? "loading" : "auth");
    }
    const applyLoadedPages = (next: Page[]) => setPages((prev) => {
      if (!isCurrent()) return prev;
      if (!restoreLocal) return next;
      const initialById = new Map(initialPages.map(p => [p.id, p]));
      const currentById = new Map(prev.map(p => [p.id, p]));
      const merged = next.filter(p => !initialById.has(p.id) || currentById.has(p.id))
        .map(p => {
          const current = currentById.get(p.id);
          return current && (current !== initialById.get(p.id) || new Date(current.updatedAt || 0) > new Date(p.updatedAt || 0)) ? current : p;
        });
      for (const p of prev) {
        if (p !== initialById.get(p.id) && !merged.some(candidate => candidate.id === p.id)) merged.push(p);
      }
      return merged;
    });
    (async () => {
      const store = storageApi();
      let loadedPages: Page[] = [];
      let loadedSettings: Record<string, unknown> = {};
      let loadedChats: AIChat[] = [];

      // ⚠️ TEST MODE: localStorage-only harness. Used when no explicit local
      // credentials are configured; with them the normal authenticated path
      // below runs instead so real rows and real RLS are exercised.
      // TEST_MODE is forced off against the production project (see envGuard.js).
      if (TEST_MODE && !hasLocalTestCredentials()) {
        const pairs = await Promise.all(
          ["pages", "activeId", "workspaceName", "theme", "sidebarOpen", "apiKey",
           "themeFx", "aiProvider", "nvidiaKey", "appView", "aiChats", "activeChatId",
           "stackedPageIds"].map((k) => store.get(k))
        );
        if (!isCurrent()) return;

        if (pairs[0].value) {
          try { loadedPages = JSON.parse(pairs[0].value); } catch (e) { console.warn("App: failed to parse pages from storage", e); }
        }
        if (pairs[10].value) {
          try { loadedChats = JSON.parse(pairs[10].value); } catch (e) { console.warn("App: failed to parse chats from storage", e); }
        }

        const { idMap } = migrateLegacyIds(loadedPages, loadedChats);
        if (idMap && Object.keys(idMap).length > 0) {
          if (pairs[1].value) {
            const savedId = JSON.parse(pairs[1].value);
            if (idMap[savedId]) pairs[1].value = JSON.stringify(idMap[savedId]);
          }
          if (pairs[12]?.value) {
            const stack = JSON.parse(pairs[12].value);
            pairs[12].value = JSON.stringify(stack.map((s) => idMap[s] || s));
          }
        }

        loadedPages = purgeExpiredTrash(
          normalizePages(loadedPages.map(p => ({ ...p, content: p.content || [] })))
        );
        applyLoadedPages(loadedPages);
        setAiChats(loadedChats);

        const firstId = loadedPages[0]?.id;
        // A URL that names a page wins over the restored "last page you had
        // open". Without this, deep-linking to a shared page — which is not in
        // `loadedPages` because it is not owned — got overwritten by the saved
        // id, and the URL-sync effect had already marked the route as applied,
        // so the user landed on an unrelated page while the address bar still
        // showed the shared one. The route-sync effect below resolves the
        // deep-linked page instead.
        const routeWins = !!routePageIdRef.current;
        if (routeWins) {
          // Intentionally leave activeId alone; the route-sync effect sets it.
        } else if (pairs[1].value) {
          const savedId = JSON.parse(pairs[1].value);
          if (loadedPages.some((p) => p.id === savedId)) {
            setActiveId(savedId);
            setStackedPageIds([savedId]);
          } else if (firstId) {
            setActiveId(firstId);
            setStackedPageIds([firstId]);
          }
        } else if (firstId) {
          setActiveId(firstId);
          setStackedPageIds([firstId]);
        }

        if (pairs[2].value) {
          try {
            const savedName = JSON.parse(pairs[2].value);
            if (savedName !== "Noska") setWorkspaceName(savedName);
          } catch {}
        }
        if (pairs[4].value) setSidebarOpen(JSON.parse(pairs[4].value));
        if (pairs[5].value) setApiKey(JSON.parse(pairs[5].value));
        if (pairs[6].value) setThemeFx(JSON.parse(pairs[6].value));
        if (pairs[7].value) setAiProvider(JSON.parse(pairs[7].value));
        if (pairs[8].value) setNvidiaKey(JSON.parse(pairs[8].value));
        if (pairs[9].value) setAppView(JSON.parse(pairs[9].value));
        if (pairs[11].value) setActiveChatId(JSON.parse(pairs[11].value));

        realtimeCollab.initUser(
          localStorage.getItem("noska_user_id") || uid(),
          "Test Workspace",
          "👤"
        );

        hydrated.current = true;
        setLoading(false);
        initializeMemory().catch(() => {});
        setAppFlowState("workspace");
        return;
      }

      // 1. Check session FIRST — determines user isolation (Clerk replaces Supabase auth)
      // Dev-only local identity: establish it and use it as this session's
      // user so the reads below are owner-scoped and RLS-backed, exactly like a
      // Clerk session. There is no Clerk user in this mode.
      const localIdentity = await localIdentityPromise;
      if (!isCurrent()) return;
      if (!localIdentity && !clerkLoaded) return;
      // Clerk may report isSignedIn before useSession has produced the token
      // Supabase needs for RLS. Wait for the session before the first read.
      // Desktop pairing supplies its own Supabase session — no Clerk session.
      if (!localIdentity && isSignedIn && (!clerkUser || (!session && !desktopIdentity))) return;
      if (!isCurrent()) return;

      const effectiveUserId = localIdentity?.userId ?? userId;

      if (session && !localIdentity) {
        setClerkSessionToken(async (opts?: { skipCache?: boolean }) => {
          const skipCache = opts?.skipCache === true;
          const withTimeout = <T,>(p: Promise<T>, ms = 3000): Promise<T | null> =>
            Promise.race([p, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
          try {
            const token = await withTimeout(
              session.getToken({ template: "supabase", ...(skipCache ? { skipCache: true } : {}) }),
              3000,
            );
            if (token) return token;
          } catch {}
          try {
            return await withTimeout(session.getToken(skipCache ? { skipCache: true } : undefined), 2500);
          } catch {
            return null;
          }
        });
        setClerkEdgeToken(async (opts?: { skipCache?: boolean }) => {
          const withTimeout = <T,>(p: Promise<T>, ms = 3000): Promise<T | null> =>
            Promise.race([p, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
          try {
            return await withTimeout(session.getToken(opts?.skipCache ? { skipCache: true } : undefined), 2500);
          } catch {
            return null;
          }
        });
      }

      // Cache-first paint (stale-while-revalidate): if we have locally cached
      // pages (IndexedDB + localStorage) for this user, render the workspace
      // immediately while remote Supabase pages/settings/profile refresh.
      const loadOfflineCachedPages = async (): Promise<Page[]> => {
        const [idbPages, lsPages] = await Promise.all([
          idbGetAllCachedPages(),
          Promise.resolve(readLocalPagesCache(effectiveUserId)),
        ]);
        const byId = new Map<string, Page>();
        for (const p of lsPages) if (p?.id) byId.set(p.id, p);
        for (const p of idbPages) if (p?.id) byId.set(p.id, p);
        return mergeLocalStoragePages([...byId.values()], effectiveUserId);
      };

      if (effectiveUserId && restoreLocal) {
        try {
          const cachedFirst = await loadOfflineCachedPages();
          if (isCurrent() && cachedFirst.length > 0) {
            setPages(cachedFirst);
            setLoading(false);
            setAppFlowState("workspace");
          }
        } catch {}
      }

      const isOfflineNow = typeof navigator !== "undefined" && navigator.onLine === false;

      // Same reason as the effect above: realtime authorizes at join time, so a
      // channel that joined before the JWT existed silently receives nothing
      // for RLS-protected rows. Re-authorizing here covers the local/dev sign-in
      // path, which does not go through Clerk's session effect.
      if (!isOfflineNow) {
        currentAccessToken()
          .then((token) => (token ? supabase.realtime.setAuth(token) : null))
          .catch((e) => console.warn("App: realtime auth failed", e));
      }

      // 2. Fetch data from Supabase (filtered by user_id if logged in)
      let prefetchedProfileResult: Awaited<ReturnType<typeof fetchUserProfileWithStatus>> | null = null;
      if (isOfflineNow && effectiveUserId) {
        offlineBootstrapRef.current = true;
        loadedPages = await loadOfflineCachedPages();
        try {
          const localSavedChats = restoreLocal ? localStorage.getItem("noska_ai_chats") : null;
          if (localSavedChats) {
            const parsed = JSON.parse(localSavedChats);
            if (Array.isArray(parsed) && parsed.length > 0) loadedChats = parsed;
          }
        } catch {}
      } else {
        try {
          const [remotePages, remoteSettings, remoteProfileResult] = await Promise.all([
            effectiveUserId ? fetchPages(effectiveUserId) : Promise.resolve([]),
            effectiveUserId ? fetchSettings().catch(() => ({})) : Promise.resolve({}),
            effectiveUserId ? fetchUserProfileWithStatus(effectiveUserId) : Promise.resolve(null),
          ]);
          if (!isCurrent()) return;
          loadedPages = remotePages;
          loadedSettings = remoteSettings;
          prefetchedProfileResult = remoteProfileResult;
          offlineBootstrapRef.current = false;
          if (effectiveUserId && remotePages.length > 0) {
            writeLocalPagesCache(effectiveUserId, remotePages);
          }

          // AI chats are stored 100% locally in browser localStorage / cache (private, instant, offline-first)
          try {
            const localSavedChats = restoreLocal ? localStorage.getItem("noska_ai_chats") : null;
            if (localSavedChats) {
              const parsed = JSON.parse(localSavedChats);
              if (Array.isArray(parsed) && parsed.length > 0) {
                loadedChats = parsed;
              }
            }
          } catch {}
        } catch (e) {
          if (!isCurrent()) return;
          console.warn("Supabase load failed", e);
          const offlineFallback =
            effectiveUserId && ((typeof navigator !== "undefined" && navigator.onLine === false) || isDesktop())
              ? await loadOfflineCachedPages()
              : [];
          if (effectiveUserId && (isDesktop() || (typeof navigator !== "undefined" && navigator.onLine === false) || offlineFallback.length > 0)) {
            offlineBootstrapRef.current = true;
            loadedPages = offlineFallback;
            try {
              const localSavedChats = restoreLocal ? localStorage.getItem("noska_ai_chats") : null;
              if (localSavedChats) {
                const parsed = JSON.parse(localSavedChats);
                if (Array.isArray(parsed) && parsed.length > 0) loadedChats = parsed;
              }
            } catch {}
          } else if (effectiveUserId) {
            setBootstrapError(true);
            return;
          }
        }
      }

      // 3. Merge localStorage AFTER the awaited Supabase read above — DB-first:
      // remote rows are the base, local edits/pages layer on top (covers
      // offline changes and writes not yet flushed at last logout).
      if (!isCurrent()) return;
      if (restoreLocal) loadedPages = await mergeLocalStoragePages(loadedPages, effectiveUserId);
      if (!isCurrent()) return;

      // 4. Final normalization
      if (!effectiveUserId) {
        const pairs = await Promise.all(
          ["pages", "activeId", "workspaceName", "theme", "sidebarOpen", "apiKey",
           "themeFx", "aiProvider", "nvidiaKey", "appView", "aiChats", "activeChatId",
           "stackedPageIds"].map((k) => store.get(k))
        );
        if (!isCurrent()) return;

        if (loadedPages.length === 0 && pairs[0].value) {
          try { loadedPages = JSON.parse(pairs[0].value); } catch (e) { console.warn("App: failed to parse pages from storage", e); }
        }

        if (loadedChats.length === 0 && pairs[10].value) {
          try { loadedChats = JSON.parse(pairs[10].value); } catch (e) { console.warn("App: failed to parse chats from storage", e); }
        }

        const { idMap } = migrateLegacyIds(loadedPages, loadedChats);

        if (idMap && Object.keys(idMap).length > 0) {
          if (pairs[1].value) {
            const savedId = JSON.parse(pairs[1].value);
            if (idMap[savedId]) pairs[1].value = JSON.stringify(idMap[savedId]);
          }
          if (pairs[12]?.value) {
            const stack = JSON.parse(pairs[12].value);
            pairs[12].value = JSON.stringify(stack.map((s) => idMap[s] || s));
          }
        }

        loadedPages = purgeExpiredTrash(
          normalizePages(loadedPages.map(p => ({ ...p, content: p.content || [] })))
        );
        initStorageSyncBaseline(loadedPages, loadedChats);
        applyLoadedPages(loadedPages);
        setAiChats(loadedChats);

        const firstId = loadedPages[0]?.id;

        // Same deep-link precedence as the DB-first path above: a URL naming a
        // page outranks the restored last-open page.
        if (routePageIdRef.current) {
          // Left to the route-sync effect.
        } else if (pairs[1].value) {
          const savedId = JSON.parse(pairs[1].value);
          if (loadedPages.some((p) => p.id === savedId)) {
            setActiveId(savedId);
            setStackedPageIds([savedId]);
          } else if (firstId) {
            setActiveId(firstId);
            setStackedPageIds([firstId]);
          }
        } else if (firstId) {
          setActiveId(firstId);
          setStackedPageIds([firstId]);
        }

        if (loadedSettings.workspaceName && loadedSettings.workspaceName !== "Noska") {
          setWorkspaceName(loadedSettings.workspaceName as string);
        } else if (pairs[2].value) {
          try {
            const savedName = JSON.parse(pairs[2].value);
            if (savedName !== "Noska") setWorkspaceName(savedName);
          } catch {}
        }

        if (loadedSettings.theme) {
          setTheme(String(loadedSettings.theme));
        } else if (pairs[3].value) {
          const savedTheme = JSON.parse(pairs[3].value);
          setTheme(String(savedTheme));
        }

        if (pairs[4].value) setSidebarOpen(JSON.parse(pairs[4].value));
        if (pairs[5].value) setApiKey(JSON.parse(pairs[5].value));
        if (pairs[6].value) setThemeFx(JSON.parse(pairs[6].value));
        if (pairs[7].value) setAiProvider(JSON.parse(pairs[7].value));
        if (pairs[8].value) setNvidiaKey(JSON.parse(pairs[8].value));
        if (pairs[9].value) setAppView(JSON.parse(pairs[9].value));
        if (pairs[11].value) setActiveChatId(JSON.parse(pairs[11].value));

        realtimeCollab.initUser(
          localStorage.getItem("noska_user_id") || uid(),
          workspaceName || 'My Workspace',
          "👤"
        );

        hydrated.current = true;
        setLoading(false);

        const legacyApiKey = pairs[5].value ? JSON.parse(pairs[5].value) : "";
        const legacyProvider = pairs[7].value ? JSON.parse(pairs[7].value) : "nvidia";
        const legacyNvidiaKey = pairs[8].value ? JSON.parse(pairs[8].value) : "";
        initializeMemory().catch(() => {});

        aiManager.migrateFromLegacy({
          apiKey: legacyApiKey,
          aiProvider: legacyProvider,
          nvidiaKey: legacyNvidiaKey
        });

        if (routeParams.pageId && loadedPages.some((p) => p.id === routeParams.pageId)) {
          setActiveId(routeParams.pageId);
          setStackedPageIds((prev) => prev.includes(routeParams.pageId) ? prev : [routeParams.pageId]);
        }

        // ⚠️ TEST MODE BYPASS — NEVER enable in production builds.
        // When TEST_MODE is on, skip the auth/onboarding flow and jump
        // directly into the workspace so automated end-to-end tests can
        // interact with the editor without Supabase authentication.
        // TEST_MODE is forced off against production by envGuard.js.
        if (TEST_MODE) {
          setAppFlowState("workspace");
        }
        return;
      }

      // 4. Authenticated user: use fetched data (already filtered by user_id)
      // Dev-only local identity takes the same path, minus Clerk.
      if (localIdentity) {
        const localProfile = await fetchUserProfile(localIdentity.userId).catch(() => null);
        if (!isCurrent()) return;
        const localName = localProfile?.user_name || localIdentity.email.split("@")[0] || "Workspace User";
        setCurrentUserId(localIdentity.userId);
        setCurrentUsername(localProfile?.username ?? localIdentity.email.split("@")[0]);
        setCurrentUserAvatar(localProfile?.avatar_url ?? "👤");
        setCurrentUserEmail(localIdentity.email);
        try { localStorage.setItem("noska_user_id", localIdentity.userId); } catch {}
        if (localProfile?.workspace_name) setWorkspaceName(localProfile.workspace_name);
        realtimeCollab.initUser(localIdentity.userId, localName, localProfile?.avatar_url ?? "👤");
        loadCollabData(localIdentity.userId, isCurrent);

        // Apply the fetched rows the same way the authenticated path does —
        // otherwise the session is live but the workspace stays empty.
        const localNormalized = purgeExpiredTrash(
          normalizePages(loadedPages.map((p) => ({ ...p, content: p.content || [] }))),
        );
        initStorageSyncBaseline(localNormalized, loadedChats);
        preserveLocalPages.current = false;
        if (localNormalized.length > 0) {
          applyLoadedPages(localNormalized);
          setAiChats(loadedChats);
          // A deep link outranks the fallback. `localNormalized` only holds owned
          // pages, so a shared page in the URL is never in it. In that case
          // `activeId` is deliberately left unset: setting a provisional page
          // here made the URL-sync effect rewrite the address bar to it as soon
          // as the shared page resolved, destroying the deep link and landing
          // the user on an unrelated page. The route-sync effect sets it once
          // the page turns up in `pages`/`sharedPages`; if it never does,
          // `gatePageId` raises the access gate instead of a blank editor.
          const deepLink = routePageIdRef.current;
          const deepLinkIsOwned = !!deepLink && localNormalized.some((p) => p.id === deepLink);
          if (deepLinkIsOwned) {
            setActiveId(deepLink!);
            setStackedPageIds([deepLink!]);
          } else if (!deepLink) {
            setActiveId(localNormalized[0].id);
            setStackedPageIds([localNormalized[0].id]);
          }
        }
        hydrated.current = true;
        setLoading(false);
        setAppFlowState("workspace");
        return;
      }

      const u = clerkUser;
      if (!u) { setLoading(false); setAppFlowState("auth"); return; }
      const uname = u.fullName || u.primaryEmailAddress?.emailAddress?.split('@')[0] || 'Workspace User';
      realtimeCollab.initUser(u.id, uname, u.imageUrl || '👤');
      setWorkspaceName(prev => prev === 'My Workspace' ? `${uname}'s Workspace` : prev);
      setCurrentUserId(u.id);
      try { localStorage.setItem("noska_user_id", u.id); } catch {}
      setCurrentUserEmail(u.primaryEmailAddress?.emailAddress || null);
      loadCollabData(u.id, isCurrent);

      try {
        const profileResult = prefetchedProfileResult ?? await fetchUserProfileWithStatus(u.id);
        if (!isCurrent()) return;
        if (profileResult.status === "error") {
          console.warn("[App] fetchUserProfile failed for user", u.id, profileResult.error);
        }
        const profile = profileResult.status === "loaded" ? profileResult.profile : null;
        setCurrentUsername(profile?.username ?? null);
        setCurrentUserAvatar(profile?.avatar_url || null);
        const actualAvatar = profile?.avatar_url || u.imageUrl || '👤';
        realtimeCollab.initUser(u.id, profile?.user_name || uname, actualAvatar);
        if (profile?.workspace_name && profile.workspace_name.trim() && profile.workspace_name !== "Noska") {
          setWorkspaceName(profile.workspace_name);
        }
        
        const hasExistingData = Boolean(
          profile?.onboarding_complete || (loadedPages && loadedPages.length > 0)
        );

        if (hasExistingData) {
          // Returning user with no username yet (pre-existing account from
          // before this feature) — gate them with ClaimUsernameModal once
          // they land in the workspace, instead of forcing them back
          // through the full onboarding wizard.
          if (!profile?.onboarding_complete && u.id) {
            setOnboardingComplete(u.id, profile?.use_case || null, profile?.workspace_name || `${uname}'s Workspace`, profile?.username).catch((err) => {
              console.warn("[App] setOnboardingComplete failed for user", u.id, err);
            });
          }
          setNeedsUsernameClaim(
            shouldShowUsernameClaimModal({
              profileLoaded: profileResult.status === "loaded",
              profileError: profileResult.status === "error",
              profile,
              isMobile: isMobile(),
            }),
          );
          // Returning user: set their data
          const normalized = normalizePages(loadedPages.map(p => ({ ...p, content: p.content || [] })));
          // Register the DB/local merged state as the sync baseline so the
          // dirty-tracker doesn't re-upsert everything we just fetched.
          initStorageSyncBaseline(normalized, loadedChats);
          // The merged state now includes any pages preserved by an
          // unverified-sync logout — recovery complete, resume autosave.
          preserveLocalPages.current = false;
          if (normalized.length > 0) {
            applyLoadedPages(normalized);
            setAiChats(loadedChats);
            const deepLinkId = routeParams.pageId && normalized.some((p) => p.id === routeParams.pageId)
              ? routeParams.pageId
              : normalized[0].id;
            setActiveId(deepLinkId);
            setStackedPageIds([deepLinkId]);
          } else {
            const initialTimestamp = now();
            const defaultInitialPage: Page = {
              id: uid(),
              title: "Getting Started",
              icon: "Rocket",
              favorite: false,
              trashed: false,
              tags: [],
              parentId: null,
              createdAt: initialTimestamp,
              updatedAt: initialTimestamp,
              lineage: [{ action: "created" as const, timestamp: initialTimestamp, detail: "Default starter page" }],
              blocks: textToBlocks("# Getting Started\n\nWelcome to your workspace!"),
            };
            normalized.push(defaultInitialPage);
            applyLoadedPages(normalized);
            setAiChats(loadedChats);
            setActiveId(defaultInitialPage.id);
            setStackedPageIds([defaultInitialPage.id]);
            if (u.id) {
              savePage(defaultInitialPage, u.id).catch(() => {});
            }
          }
          setAppFlowState("workspace");
        } else {
          if (isMobile()) {
            const initialTimestamp = now();
            const starterPages: Page[] = [
              {
                id: uid(),
                title: "Getting Started",
                icon: "Rocket",
                favorite: true,
                trashed: false,
                tags: ["welcome", "guide"],
                parentId: null,
                createdAt: initialTimestamp,
                updatedAt: initialTimestamp,
                lineage: [{ action: "created" as const, timestamp: initialTimestamp, detail: "Mobile starter page" }],
                blocks: textToBlocks("# Welcome to Noska Mobile\n\nYour workspace — pages, tasks, widgets and AI — right on your phone.\n\n- [x] Explore pages\n- [ ] Create custom widgets\n- [ ] Try AI chat"),
              },
              {
                id: uid(),
                title: "Mobile Projects & Tasks",
                icon: "Target",
                favorite: true,
                trashed: false,
                tags: ["work", "active"],
                parentId: null,
                createdAt: initialTimestamp,
                updatedAt: initialTimestamp,
                lineage: [{ action: "created" as const, timestamp: initialTimestamp, detail: "Mobile starter page" }],
                blocks: textToBlocks("# Mobile Projects & Roadmap\n\nTrack your priorities on the go.\n\n- [x] Setup Android test environment\n- [x] Configure GPU acceleration\n- [ ] Customize workspace layout"),
              }
            ];
            applyLoadedPages(starterPages);
            setAiChats([]);
            setActiveId(starterPages[0].id);
            setStackedPageIds([starterPages[0].id]);
            setAppFlowState("workspace");
          } else {
            // New user: clear everything, redirect to onboarding
            setPages([]);
            setAiChats([]);
            setActiveId(null);
            setStackedPageIds([]);
            setAppFlowState("onboarding");
          }
        }
      } catch {
        if (!isCurrent()) return;
        if (loadedPages && loadedPages.length > 0) {
          const normalized = normalizePages(loadedPages.map(p => ({ ...p, content: p.content || [] })));
          initStorageSyncBaseline(normalized, loadedChats);
          preserveLocalPages.current = false;
          applyLoadedPages(normalized);
          setAiChats(loadedChats);
          const deepLinkId = routeParams.pageId && normalized.some((p) => p.id === routeParams.pageId)
            ? routeParams.pageId
            : normalized[0].id;
          setActiveId(deepLinkId);
          setStackedPageIds([deepLinkId]);
          setAppFlowState("workspace");
        } else {
          if (isMobile()) {
            const initialTimestamp = now();
            const defaultPage: Page = {
              id: uid(),
              title: "Getting Started",
              icon: "Rocket",
              favorite: true,
              trashed: false,
              tags: ["welcome"],
              parentId: null,
              createdAt: initialTimestamp,
              updatedAt: initialTimestamp,
              lineage: [{ action: "created" as const, timestamp: initialTimestamp, detail: "Mobile starter page" }],
              blocks: textToBlocks("# Welcome to Noska Mobile\n\nYour workspace is ready!"),
            };
            applyLoadedPages([defaultPage]);
            setAiChats([]);
            setActiveId(defaultPage.id);
            setStackedPageIds([defaultPage.id]);
            setAppFlowState("workspace");
          } else {
            setPages([]);
            setAiChats([]);
            setActiveId(null);
            setStackedPageIds([]);
            setAppFlowState("onboarding");
          }
        }
      }

      try {
        const localWs = restoreLocal ? localStorage.getItem("workspaceName") : null;
        if (localWs) {
          const parsed = JSON.parse(localWs);
          if (parsed && typeof parsed === "string" && parsed.trim() && parsed !== "Noska") {
            setWorkspaceName(parsed);
          }
        } else if (loadedSettings.workspaceName && loadedSettings.workspaceName !== "Noska") {
          setWorkspaceName(loadedSettings.workspaceName as string);
        }
      } catch {}
      if (loadedSettings.theme) {
        setTheme(String(loadedSettings.theme));
      }

      hydrated.current = true;
      setLoading(false);

      const storedApiKey = localStorage.getItem("apiKey");
      const storedProvider = localStorage.getItem("aiProvider") || "nvidia";
      const storedNvidiaKey = localStorage.getItem("nvidiaKey");
      initializeMemory().catch(() => {});

      aiManager.migrateFromLegacy({
        apiKey: storedApiKey ? JSON.parse(storedApiKey) : "",
        aiProvider: storedProvider,
        nvidiaKey: storedNvidiaKey ? JSON.parse(storedNvidiaKey) : ""
      });

      if (routeParams.pageId && loadedPages.some((p) => p.id === routeParams.pageId)) {
        setActiveId(routeParams.pageId);
        setStackedPageIds((prev) => prev.includes(routeParams.pageId) ? prev : [routeParams.pageId]);
      }
    })();
    return () => { mounted = false; };
  }, [clerkLoaded, isSignedIn, clerkUser?.id, session?.id, bootstrapRetry]);

  // Supabase Realtime for the `pages` table: keeps an established session
  // current with writes committed by other devices/instances of the same
  // user (multi-device sync, and re-login refetches handled by the
  // DB-first restore paths above). Torn down automatically when
  // currentUserId clears on logout.
  useEffect(() => {
    if (!currentUserId) return;
    let deltaCursor: string | null = null;
    let deltaInFlight = false;

    const applyDeltaPages = (incoming: Page[]) => {
      if (incoming.length === 0) return;
      initStorageSyncBaseline(incoming);
      setPages((prev) => {
        const byId = new Map(prev.map((p) => [p.id, p]));
        let changed = false;
        for (const page of incoming) {
          if (isOwnEchoOp(page.lastOpId) || isRecentlyDeletedPage(page.id) || hasPendingPageSync(page.id)) continue;
          const local = byId.get(page.id);
          if (!local) {
            if (hydrated.current && appFlowState !== "onboarding") {
              byId.set(page.id, page);
              changed = true;
            }
            continue;
          }
          const isNewer =
            typeof page.version === "number" && typeof local.version === "number"
              ? page.version > local.version
              : new Date(page.updatedAt || 0) > new Date(local.updatedAt || 0);
          if (isNewer) {
            byId.set(page.id, page);
            changed = true;
          }
        }
        return changed ? Array.from(byId.values()) : prev;
      });
    };

    const runDeltaSync = async () => {
      if (deltaInFlight || !hydrated.current || appFlowState === "onboarding") return;
      deltaInFlight = true;
      try {
        const { pages: incoming, isDelta } = await fetchPagesDeltaOrFull(deltaCursor, currentUserId);
        if (incoming.length > 0) {
          if (isDelta) {
            const newest = incoming.reduce(
              (max, p) => (p.updatedAt && p.updatedAt > max ? p.updatedAt : max),
              deltaCursor ?? "",
            );
            if (newest) deltaCursor = newest;
          }
          applyDeltaPages(incoming);
        }
      } catch (e) {
        console.warn("App: delta sync failed", e);
      } finally {
        deltaInFlight = false;
      }
    };

    const unsubPages = subscribeToPages(currentUserId, {
      onPageUpsert: (page) => {
        if (isOwnEchoOp(page.lastOpId) || isRecentlyDeletedPage(page.id) || hasPendingPageSync(page.id)) return;
        initStorageSyncBaseline([page]);
        if (page.updatedAt && (!deltaCursor || page.updatedAt > deltaCursor)) {
          deltaCursor = page.updatedAt;
        }
        setPages((prev) => {
          const idx = prev.findIndex((p) => p.id === page.id);
          if (idx >= 0) {
            const local = prev[idx];
            const isNewer =
              typeof page.version === "number" && typeof local.version === "number"
                ? page.version > local.version
                : new Date(page.updatedAt || 0) > new Date(local.updatedAt || 0);
            if (!isNewer) return prev;
            const next = [...prev];
            next[idx] = page;
            return next;
          }
          if (!hydrated.current || appFlowState === "onboarding") return prev;
          return [...prev, page];
        });
      },
      onPageDelete: (pageId) => {
        setPages((prev) => (prev.some((p) => p.id === pageId) ? prev.filter((p) => p.id !== pageId) : prev));
      },
      onSubscribed: () => {
        void runDeltaSync();
      },
      onChannelIssue: () => {
        void runDeltaSync();
      },
    });

    const unsubWorkspaces = subscribeToWorkspaces(currentUserId, () => {
      void refreshWorkspaceRows();
    });

    const flushPendingAndSync = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (currentUserId) {
        const pending = loadSyncQueue(currentUserId).filter(
          (op) => op.entityType === "page" && op.status === "pending",
        );
        for (const op of pending) {
          try {
            const p = op.payload as unknown as Page;
            if (p?.id) {
              await savePage(p, currentUserId);
              removeSyncOp(currentUserId, op.opId);
            }
          } catch {
            // keep in queue for next online retry
          }
        }
      }
      if (offlineBootstrapRef.current) {
        offlineBootstrapRef.current = false;
        setBootstrapRetry((v) => v + 1);
      }
      void runDeltaSync();
      void refreshWorkspaceRows();
    };
    const onFocusOrOnline = () => {
      void flushPendingAndSync();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") onFocusOrOnline();
    };
    window.addEventListener("focus", onFocusOrOnline);
    window.addEventListener("online", onFocusOrOnline);
    document.addEventListener("visibilitychange", onVisible);
    const backstop = setInterval(() => {
      void runDeltaSync();
    }, 60_000);

    const unsubSavedMeta = subscribeSavedPageMeta((savedRow) => {
      if (hasPendingPageSync(savedRow.id)) return;
      setPages((prev) => {
        const idx = prev.findIndex((p) => p.id === savedRow.id);
        if (idx < 0) return prev;
        const local = prev[idx];
        if (
          local.version === savedRow.version &&
          local.lastOpId === savedRow.lastOpId &&
          local.updatedAt === savedRow.updatedAt
        ) {
          return prev;
        }
        const next = [...prev];
        next[idx] = {
          ...local,
          version: savedRow.version ?? local.version,
          lastOpId: savedRow.lastOpId ?? local.lastOpId,
          updatedAt: savedRow.updatedAt ?? local.updatedAt,
        };
        return next;
      });
    });

    return () => {
      unsubSavedMeta();
      unsubPages();
      unsubWorkspaces();
      window.removeEventListener("focus", onFocusOrOnline);
      window.removeEventListener("online", onFocusOrOnline);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(backstop);
    };
  }, [currentUserId, appFlowState, refreshWorkspaceRows]);

  // Supabase Realtime for `page_permissions`: keeps "Shared with you" in step
  // with the owner. An approval drops the page into the list without a reload,
  // and — the case that used to leave a stale entry behind — an owner removing
  // a collaborator removes the page from *that* user's list. The subscription is
  // filtered to rows for this user, so the owner's own state never changes as a
  // side effect of someone else's grant or revocation.
  //
  // The payload is deliberately not trusted: `page_permissions.user_id` stores
  // the Clerk subject, which is not always the JWT `sub`, so the list is
  // refetched instead of patched from the event.
  useEffect(() => {
    if (!currentUserId) return;
    let inFlight = false;

    const refresh = () => {
      if (inFlight) return;
      inFlight = true;
      void fetchSharedPages(currentUserId)
        .then((shared) => {
          setSharedPages(shared);
          // If the page just lost is the one open, the gate has to take over
          // again — otherwise the user keeps editing a page they can no
          // longer read.
          const activeShared = shared.some((p) => p.id === activeIdRef.current);
          if (!activeShared && activeIdRef.current && !pagesRef.current.some((p) => p.id === activeIdRef.current)) {
            gateDismissedRef.current.delete(activeIdRef.current);
            setPendingSharedPageId(activeIdRef.current);
          }
        })
        .catch((e) => console.warn("App: failed to refresh shared pages", e))
        .finally(() => {
          inFlight = false;
        });
    };

    const unsubscribe = subscribeToPagePermissions(currentUserId, { onPermissionsChanged: refresh });

    // Realtime is the fast path, not the only one. A websocket that joined
    // before the session token was available, or a dropped connection, would
    // otherwise leave a revoked page sitting in the list. Re-checking whenever
    // the tab becomes active guarantees the list matches what the server will
    // actually let the user open.
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      unsubscribe();
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [currentUserId]);

  // Build starter pages (local state, no DB dependency). The onboarding
  // flow lets the user pick one starter template — build that page, falling
  // back to a default "Getting Started" page if none was picked.
  //
  // NOTE on the return type: `OnboardingProviderProps.onFinalize` (see
  // OnboardingContext.tsx) declares this callback's return as
  // `OnboardingPagePreview[]` ({title, icon} only), but the objects
  // actually produced here (and by starterPageForTemplate) are full
  // page-like objects with id/blocks/lineage/etc. — and
  // handleOnboardingComplete below genuinely relies on those extra
  // fields (it passes `starterPages` straight into `setPages`/`savePage`).
  // This is a pre-existing type/reality mismatch in the onboarding
  // context's declared callback type, not introduced here; documented
  // via a cast rather than "fixed" by narrowing what this function
  // builds, since the real page objects are what the rest of the app
  // needs.
  const handleFinalize = useCallback(async (formData: OnboardingFormData): Promise<OnboardingPagePreview[]> => {
    const result: Page[] = [];
    if (formData.template) {
      let appliedFromDb = false;
      if (currentUserId && (typeof navigator === "undefined" || navigator.onLine !== false)) {
        try {
          const kits = await fetchStarterKits();
          const matched = kits.find((k) => k.slug === formData.template);
          if (matched) {
            const dbPages = await applyStarterKit(matched, {
              userId: currentUserId,
              workspaceId: activeWorkspaceId || workspaceRows[0]?.id || null,
            });
            if (dbPages.length > 0) {
              result.push(...dbPages);
              appliedFromDb = true;
            }
          }
        } catch {
          // Fall back to client-side starter page if offline or RPC unavailable
        }
      }
      if (!appliedFromDb) {
        result.push(starterPageForTemplate(formData.template) as unknown as Page);
      }
    }
    // "Bring your notes" onboarding step: staged imports become real pages
    // alongside the template starter. Blocks were already parsed + restamped
    // with unique ids by ImportStep; just wrap them in full page objects.
    if (Array.isArray(formData.importedPages)) {
      for (const draft of formData.importedPages) {
        if (!draft || !Array.isArray(draft.blocks) || draft.blocks.length === 0) continue;
        const timestamp = now();
        result.push({
          id: uid(), title: (draft.title || "Untitled").slice(0, 120), icon: draft.icon || "FileText",
          favorite: false, trashed: false, tags: Array.isArray(draft.tags) ? draft.tags : [], parentId: null,
          createdAt: timestamp, updatedAt: timestamp,
          lineage: [{ action: "created" as const, timestamp, detail: draft.sourceFile ? `Imported from ${draft.sourceFile} during onboarding` : "Imported during onboarding" }],
          blocks: draft.blocks,
        });
      }
    }
    if (result.length === 0) {
      // Real bug, fixed: this fallback page never set createdAt/updatedAt
      // (same gap as onboardingService.ts's basePage()), so it hit the
      // same "~20640d ago" epoch-fallback display bug in timeAgo().
      const timestamp = now();
      result.push({
        id: uid(), title: "Getting Started", icon: "Rocket",
        favorite: false, trashed: false, tags: [], parentId: null,
        createdAt: timestamp, updatedAt: timestamp,
        lineage: [{ action: "created" as const, timestamp, detail: "Default starter page" }],
        blocks: textToBlocks("# Getting Started\n\nWelcome to Noska!")
      });
    }
    return result as unknown as OnboardingPagePreview[];
  }, [currentUserId, activeWorkspaceId]);

  // Onboarding complete — set pages directly in state, persist async
  const handleOnboardingComplete = useCallback(async (formData: OnboardingFormData, starterPages: OnboardingPagePreview[]) => {
    capture("signup_completed");
    if (formData.workspaceName) {
      capture("workspace_created");
      setWorkspaceName(formData.workspaceName);
    }
    // See handleFinalize's comment above — `starterPages` is declared as
    // OnboardingPagePreview[] but is really the Page[] built by
    // handleFinalize; cast back to what this function actually needs.
    const realStarterPages = starterPages as unknown as Page[];
    // Real bug, fixed: same missing createdAt/updatedAt gap as
    // handleFinalize's fallback above — this is the last-resort path when
    // starterPages itself is empty.
    const fallbackTimestamp = now();
    const starterPagesList: Page[] = realStarterPages && realStarterPages.length > 0 ? realStarterPages : [{
      id: uid(), title: "Getting Started", icon: "Rocket",
      favorite: false, trashed: false, tags: [], parentId: null,
      createdAt: fallbackTimestamp, updatedAt: fallbackTimestamp,
      lineage: [{ action: "created" as const, timestamp: fallbackTimestamp, detail: "Fallback starter page" }],
      blocks: textToBlocks("# Getting Started\n\nWelcome to Noska!")
    }];
    const userId = clerkUser?.id || currentUserId || realtimeCollab?.getUser?.()?.userId;
    let targetWsId = activeWorkspaceId;
    if (userId) {
      try {
        const wsTitle = formData.workspaceName?.trim() || "My Workspace";
        if (workspaceRows.length === 0 || onboardingOpen) {
          const created = await createWorkspaceRow(wsTitle, { icon: formData.workspaceIcon });
          targetWsId = created.id;
          setActiveWorkspaceId(created.id);
          await refreshWorkspaceRows();
        }
      } catch {}
    }

    const scopedStarterPages = targetWsId
      ? starterPagesList.map((p) => ({ ...p, workspaceId: targetWsId }))
      : starterPagesList;
    const finalPages = pages.length > 0
      ? [...scopedStarterPages, ...pages.filter(p => !scopedStarterPages.some(sp => sp.id === p.id))]
      : scopedStarterPages;

    setPages(finalPages);
    setActiveId(scopedStarterPages[0].id);
    setStackedPageIds([scopedStarterPages[0].id]);

    if (userId) {
      for (const page of scopedStarterPages) {
        try { await savePage(page, userId); } catch (e) {}
      }
      try {
        const useCaseValue = Array.isArray(formData.useCase) ? formData.useCase.join(",") : formData.useCase;
        await setOnboardingComplete(userId, useCaseValue, formData.workspaceName, formData.username);
        if (formData.workspaceName?.trim()) setWorkspaceName(formData.workspaceName.trim());
        setCurrentUsername(formData.username || currentUsername);

        // Persist workspace & profile metadata in settings
        await Promise.allSettled([
          formData.workspaceName?.trim() ? saveSetting("workspace_name", formData.workspaceName.trim()) : Promise.resolve(),
          formData.workspaceIcon ? saveSetting("workspace_icon", formData.workspaceIcon) : Promise.resolve(),
          formData.role ? saveSetting("onboarding_role", formData.role) : Promise.resolve(),
          formData.teamSize ? saveSetting("onboarding_team_size", formData.teamSize) : Promise.resolve(),
          formData.template ? saveSetting("onboarding_template", formData.template) : Promise.resolve(),
        ]);

        // Track workspace creation on waitlist entry for admin analytics
        if (clerkUser?.primaryEmailAddress?.emailAddress) {
          try {
            await supabase
              .from("waitlist_entries")
              .update({ workspace_created_at: new Date().toISOString() })
              .eq("email", clerkUser.primaryEmailAddress.emailAddress.toLowerCase())
              .in("status", ["invited", "accepted", "approved"]);
          } catch {
            // Non-critical: don't block onboarding if tracking fails
          }
        }
      } catch (e) {}
    }
    setOnboardingTransition({
      workspaceName: formData.workspaceName?.trim() || workspaceName || "My Workspace",
      username: formData.username || currentUsername,
    });
    setAppFlowState("workspace");
  }, [currentUsername, currentUserId, clerkUser, workspaceName, workspaceRows.length, onboardingOpen, activeWorkspaceId, refreshWorkspaceRows, setActiveWorkspaceId]);

  // Accept/decline handlers for the Inbox's real invite cards. Both
  // update local state optimistically then reconcile with the server
  // response/failure — accepting also refreshes `sharedPages` since the
  // newly-granted page needs to actually appear somewhere.
  const handleAcceptInvite = useCallback(async (inviteId: string) => {
    if (!currentUserId) return;
    if (guardLocked()) return;
    try {
      await acceptPageInvite(inviteId, currentUserId);
      setPendingInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
      const shared = await fetchSharedPages(currentUserId);
      setSharedPages(shared);
      showToast("Invite accepted");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Couldn't accept invite");
    }
  }, [currentUserId, guardLocked]);

  const handleDeclineInvite = useCallback(async (inviteId: string) => {
    if (!currentUserId) return;
    if (guardLocked()) return;
    try {
      await declinePageInvite(inviteId, currentUserId);
      setPendingInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
      showToast("Invite declined");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Couldn't decline invite");
    }
  }, [currentUserId, guardLocked]);

  // Replay onboarding from settings
  const handleReplayOnboarding = useCallback(() => {
    setSettingsOpen(false);
    setOnboardingOpen(true);
  }, []);

  // Logout handler — flushes pending page writes, verifies the DB sync
  // completed, clears cache/state, redirects to auth immediately
  const handleLogout = useCallback(async () => {
    identityGeneration.current++;
    hydrated.current = false;
    capture("logout");

    // 1. Immediate UI transition (0ms delay for the user)
    setAppFlowState("auth");
    setToast("Logged out. See you next time.");
    setCurrentUserId(null);
    setCurrentUsername(null);
    setCurrentUserEmail(null);
    setPages([]);
    setAiChats([]);
    setActiveId(null);
    setStackedPageIds([]);
    setWorkspaceName('My Workspace');
    realtimeCollab.initUser(`anon-${Math.random().toString(36).slice(2, 11)}`, 'Anonymous', '👤');
    realtimeCollab.leaveWorkspace();
    navigate("/login", { replace: true });

    // 2. Fast background flush of queued writes before token destruction
    const flushUserId = currentUserId || (() => { try { return localStorage.getItem("noska_user_id"); } catch { return null; } })();
    let syncVerified = true;
    if (flushUserId) {
      try {
        const store = storageApi();
        const existingRaw = await store.get("pages");
        const existing: Page[] = existingRaw?.value ? JSON.parse(existingRaw.value) : [];
        const byId = new Map(existing.filter(p => p?.id).map(p => [p.id, p]));
        for (const p of pagesSnapshotRef.current) {
          if (!p?.id || p.isEncrypted) continue;
          byId.set(p.id, p);
        }
        await store.set("pages", JSON.stringify(Array.from(byId.values())));
      } catch (e) {
        console.warn("[logout] final pages snapshot write failed:", e);
      }
      try {
        syncVerified = await flushStorageSyncVerified(800);
      } catch (e) {
        console.warn("[logout] flush verification threw:", e);
        syncVerified = false;
      }
    }
    resetIdentity();
    clearJournalCaches();
    clearMeetingCaches();
    clearCalendarCaches();
    try {
      void clerk.signOut();
    } catch {}
    // Native shells (desktop AND mobile): drop the paired browser-handoff
    // session + any pending sign-in transaction
    if (isNativeApp()) {
      desktopSignOut();
      clearBrowserAuthState();
    }
    // If the flush couldn't be verified, keep local copies for recovery
    if (!syncVerified) {
      discardPendingSyncWrites();
      preserveLocalPages.current = true;
      console.warn("[logout] pending page writes not verified in DB — local pages preserved for recovery on next login");
    }
    // Clear all user-data localStorage keys
    const keysToClear = [
      "noska_user_id", "noska_workspace_joined", "noska_sidebar_data",
      "noska_share_invites", "noska_ai_profile", "noska_ghost_writer_enabled",
      "noska_api_key", "noska_ai_config", "noska_memory", "noska_user_profile",
      "noska_inbox_reminders", "noska_graph_state_v2:default",
      ...(syncVerified ? ["pages", "activeId", "stackedPageIds"] : []),
      "aiChats", "workspaceName", "sidebarOpen",
      "apiKey", "themeFx", "aiProvider", "nvidiaKey", "appView",
      "activeChatId"
    ];
    keysToClear.forEach(k => { try {
      localStorage.removeItem(k);
      if (k === "noska_user_id") {
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith("noska-canvas-pos-") || key.startsWith("noska-graph-"))) {
            toRemove.push(key);
          }
        }
        toRemove.forEach(key => localStorage.removeItem(key));
      }
    } catch {} });
  }, [clerk, currentUserId, navigate]);

  useEffect(() => {
    if (!hydrated.current) return;
    const pagesChanged = persistedPagesRef.current !== pages || persistedDecryptionKeysRef.current !== decryptionKeys;
    setSaveState("Saving...");
    const t = setTimeout(async () => {
      const store = storageApi();
      const safeStringify = (val: unknown, fallback: string = "[]") => {
        try { return JSON.stringify(val); } catch (e) { console.warn("Safe stringify failed:", (e as Error).message); return fallback; }
      };
      const pageWrite = pagesChanged && !preserveLocalPages.current
        ? (async () => {
            const serializedPages = await Promise.all(pages.map(async (p) => {
              if (p.isEncrypted) {
                const passphrase = decryptionKeys[p.id];
                if (passphrase) {
                  try {
                    const { encryptedBlocks, iv, salt } = await encryptData(JSON.stringify(p.blocks || []), passphrase);
                    return { ...p, blocks: [], isLocked: true, encryptedBlocks, iv, salt };
                  } catch (e) {
                    console.error("Autosave encryption error", e);
                  }
                }
                return { ...p, blocks: [], isLocked: true };
              }
              return p;
            }));
            await store.set("pages", safeStringify(serializedPages));
          })()
        : Promise.resolve();
      await Promise.all([
        pageWrite,
        store.set("activeId", safeStringify(activeId, '""')),
        store.set("workspaceName", safeStringify(workspaceName, '""')),
        store.set("theme", safeStringify(theme, '"dark"')),
        store.set("sidebarOpen", safeStringify(sidebarOpen, "true")),
        store.set("apiKey", safeStringify(apiKey, '""')),
        store.set("themeFx", safeStringify(themeFx)),
        store.set("aiProvider", safeStringify(aiProvider, '"nvidia"')),
        store.set("nvidiaKey", safeStringify(nvidiaKey, '""')),
        store.set("appView", safeStringify(appView, '"page"')),
        store.set("aiChats", safeStringify(aiChats)),
        store.set("activeChatId", safeStringify(activeChatId, "null")),
        store.set("stackedPageIds", safeStringify(stackedPageIds))
      ]);
      if (pagesChanged && !preserveLocalPages.current) {
        persistedPagesRef.current = pages;
        persistedDecryptionKeysRef.current = decryptionKeys;
      }
      setSaveState("Saved");
    }, 500);
    return () => clearTimeout(t);
  }, [pages, activeId, workspaceName, theme, sidebarOpen, apiKey, themeFx, aiProvider, nvidiaKey, appView, aiChats, activeChatId, stackedPageIds, decryptionKeys]);

  // Keep the URL in sync with appFlowState: /login while signing in,
  // /onboarding for first-time users, /<workspace-slug>/<pageId> once inside
  // the workspace. Uses replace so these transitions don't spam browser
  // history — back/forward within the workspace is handled by
  // selectByOffset/sidebar navigation, not URL history entries.
  useEffect(() => {
    if (appFlowState === "loading") return;
    if (ticketPending) return;
    if (location.pathname === "/waitlist" || location.pathname === "/banned") return;
    if (appFlowState === "auth") {
      if (location.pathname !== "/login") {
        if (import.meta.env.DEV && location.pathname !== "/" && !location.pathname.startsWith("/login")) {
          sessionStorage.setItem("noska_dev_deep_link", location.pathname);
        }
        navigate("/login", { replace: true });
      }
      return;
    }
    if (appFlowState === "onboarding") {
      if (location.pathname !== "/onboarding") navigate("/onboarding", { replace: true });
      return;
    }
    if (appFlowState === "workspace") {
      // Mobile: the product lives under /app/* — the router drives state
      // there (push navigations for system back), this effect only corrects
      // external entries (e.g. /dashboard at cold start) and stale page ids
      // (active page trashed → fallback selection).
      if (isMobile()) {
        // A deep link /app/page/<id> for a page that exists is authoritative —
        // sync STATE to it instead of forcing the URL back to the last-active
        // page (otherwise a cold-start deep link would be silently discarded).
        const routePageId = location.pathname.match(/^\/app\/page\/([^/]+)/)?.[1];
        if (routePageId) {
          const decoded = decodeURIComponent(routePageId);
          if (pages.some((p) => p.id === decoded)) {
            if (activeId !== decoded) {
              setActiveId(decoded);
              setAppView("page");
            }
            return;
          }
        }
        const expected = activeId ? `/app/page/${activeId}` : "/app/home";
        const matches =
          location.pathname === expected ||
          (location.pathname.startsWith("/app/") && !location.pathname.startsWith("/app/page/"));
        if (!matches) navigate(expected, { replace: true });
        return;
      }
      // A share link the user cannot open yet belongs to the access gate.
      // Rewriting it to the local workspace slug here would discard the page
      // id and drop the visitor into their own workspace, losing the request
      // or fork action entirely.
      if (gatePageId) return;
      // Same protection during bootstrap, when `gatePageId` is still false
      // because it also requires `loading` to have finished. Without this the
      // effect rewrote the path to whatever page the bootstrap had provisionally
      // selected, destroying the deep link before the shared page (or the gate)
      // had a chance to resolve it.
      if (
        routePageId &&
        !pages.some((p) => p.id === routePageId) &&
        !sharedPages.some((p) => p.id === routePageId)
      ) {
        return;
      }
      const slug = slugifyWorkspaceName(workspaceName);
      const nextPath = activeId ? `/${slug}/${activeId}` : `/${slug}`;
      if (location.pathname !== nextPath) navigate(nextPath, { replace: true });
    }
  }, [appFlowState, activeId, workspaceName, location.pathname, ticketPending, gatePageId, routePageId, pages, sharedPages]);

  // Desktop: skip the decorative startup splash entirely — land straight on
  // pairing (signed out) or let the workspace bootstrap take over.
  useEffect(() => {
    if (isDesktop() && !desktopIdentity && !TEST_MODE && !ticketPending) {
      if (loading) setLoading(false);
      if (appFlowState === "loading") setAppFlowState("auth");
    }
  }, [isDesktop, desktopIdentity, appFlowState, loading, ticketPending]);

  // Desktop paired-session watchdog: the bootstrap's data layer is verified
  // working with paired sessions (all queries 200); if the splash is still up
  // after 6s, force it down so the user lands in their workspace instead of
  // staring at a spinner.
  useEffect(() => {
    if (!isDesktop() || !desktopIdentity || !loading) return;
    const t = setTimeout(() => {
      setLoading(false);
      setAppFlowState((prev) => (prev === "loading" || prev === "auth" ? "workspace" : prev));
    }, 6000);
    return () => clearTimeout(t);
  }, [isDesktop, desktopIdentity, loading]);

  useShortcuts({
    "command-palette": () => setPaletteOpen(true),
    "new-page": () => addPage("blank"),
    "toggle-sidebar": () => setSidebarOpen(!sidebarOpen),
    "go-back": () => selectByOffset(-1),
    "go-forward": () => selectByOffset(1),
    undo: () => undo(),
    redo: () => redo(),
    duplicate: () => { if (activePage?.id) duplicatePage(activePage.id); },
    export: () => setExportOpen(true),
    "web-clipper": () => setClipperOpen(true),
    voice: () => setVoiceOpen(true),
    help: () => setHelpOpen(true),
    "open-ai": () => setAiOpen((prev: boolean) => !prev),
    "quick-capture": () => addPage("blank"),
    "open-settings": () => setSettingsOpen(true),
    "open-inbox": () => handleViewSelect("inbox"),
    "open-spaces": () => handleViewSelect("spaces"),
    "toggle-theme": () => setThemeWithTransition(theme === "dark" ? "light" : "dark"),
    "focus-mode": () => setSidebarOpen(false),
    "reading-mode": () => setSidebarOpen(!sidebarOpen),
    "close-panel": () => {
      setPaletteOpen(false);
      setHelpOpen(false);
      setSettingsOpen(false);
    },
  });

  useEffect(() => {
    const openVoiceSettings = () => { setVoiceSettingsRequested(true); setVoiceOpen(true); };
    window.addEventListener(VOICE_SETTINGS_EVENT, openVoiceSettings);
    return () => window.removeEventListener(VOICE_SETTINGS_EVENT, openVoiceSettings);
  }, [setVoiceOpen]);

  // Centralized shortcut handler (fires for all customizable shortcuts)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      handleShortcutEvent(e);
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [redo]);

  const normalizePageTree = (sourcePages: Page[], orderHints: Map<string, string[]> = new Map()) => normalizePages(sourcePages, orderHints);

  const sortSiblings = (sourcePages: Page[], parentId: string | null, orderedIds: string[] = []): Page[] => {
    if (!orderedIds.length) return sourcePages;
    const targetParentId = parentId || null;
    const originalIndex = new Map(sourcePages.map((page, index) => [page.id, index]));
    const order = new Map(orderedIds.map((id, index) => [id, index]));

    return [...sourcePages].sort((a, b) => {
      const aSibling = (a.parentId || null) === targetParentId;
      const bSibling = (b.parentId || null) === targetParentId;
      if (aSibling && !bSibling) return -1;
      if (!aSibling && bSibling) return 1;
      if (!aSibling && !bSibling) return (originalIndex.get(a.id) ?? 0) - (originalIndex.get(b.id) ?? 0);
      const aOrder = order.has(a.id) ? order.get(a.id)! : Number.MAX_SAFE_INTEGER;
      const bOrder = order.has(b.id) ? order.get(b.id)! : Number.MAX_SAFE_INTEGER;
      return aOrder - bOrder;
    });
  };

  const getPageSubtreeIdsLocal = (pageId: string, sourcePages: Page[] = pages) => getPageSubtreeIds(pageId, sourcePages);

  const movePage = (pageId: string, parentId: string | null, orderedSiblingIds: string[] = []) => {
    if (guardLocked()) return;
    const page = pages.find((p) => p.id === pageId);
    if (!page) return;
    const targetParentId = parentId || null;
    if (targetParentId && getPageSubtreeIdsLocal(pageId).has(targetParentId)) {
      showToast("Cannot move a page inside itself");
      return;
    }

    const movedAt = now();
    let nextPages = pages.map((p) => {
      if (p.id !== pageId) return p;
      return {
        ...p,
        parentId: targetParentId,
        updatedAt: movedAt,
        lineage: [
          ...(p.lineage || []),
          { action: "moved" as const, timestamp: movedAt, detail: targetParentId ? "Moved under another page" : "Moved to top level" }
        ]
      };
    });

    const siblingOrder = orderedSiblingIds.includes(pageId) ? orderedSiblingIds : [...orderedSiblingIds, pageId];
    nextPages = sortSiblings(nextPages, targetParentId, siblingOrder);
    const hints = new Map<string, string[]>();
    if (targetParentId) hints.set(targetParentId, siblingOrder);
    commitPages(normalizePageTree(nextPages, hints));
  };

  // Move a page (with its whole subtree, so children never strand in the
  // old workspace) into another workspace. Blocked in locked workspaces,
  // and never into a locked target.
  const movePageToWorkspace = (pageId: string, workspaceId: string) => {
    if (guardLocked()) return;
    if (isWorkspaceLockedByIndex(workspaceRows, workspaceId, wsEntLimit)) {
      showToast("That workspace is locked — upgrade your plan to move pages into it. Import and export still work.");
      return;
    }
    const subtreeIds = getPageSubtreeIdsLocal(pageId);
    if (!subtreeIds.size) return;
    const timestamp = now();
    const targetName = workspaceRows.find((w) => w.id === workspaceId)?.name || "workspace";
    const nextPages = normalizePageTree(pages.map((p) =>
      subtreeIds.has(p.id)
        ? { ...p, workspaceId, updatedAt: timestamp,
            lineage: [...(p.lineage || []), { action: "moved" as const, timestamp, detail: `Moved to "${targetName}"` }] }
        : p
    ));
    commitPages(nextPages);
    showToast(`Moved to "${targetName}".`);
  };

  const trashPageSubtree = (pageId: string) => {
    if (guardLocked()) return;
    const subtreeIds = getPageSubtreeIdsLocal(pageId);
    if (!subtreeIds.size) return;
    const timestamp = now();
    const purgeAfter = new Date(Date.now() + TRASH_PURGE_MS).toISOString();
    const nextPages = normalizePageTree(
      pages.map((p) => subtreeIds.has(p.id)
        ? {
            ...p,
            trashed: true,
            trashedAt: timestamp,
            purgeAfter,
            updatedAt: timestamp,
            lineage: [
              ...(p.lineage || []),
              { action: "trashed" as const, timestamp, detail: p.id === pageId ? `Moved page subtree to trash; purges after ${TRASH_PURGE_DAYS} days` : "Moved to trash with parent page" }
            ]
          }
        : p
      )
    );

    setStackedPageIds((prev) => prev.filter((id) => !subtreeIds.has(id)));
    if (activeId && subtreeIds.has(activeId)) {
      const nextActive = nextPages.find((p) => !p.trashed && !subtreeIds.has(p.id));
      if (nextActive) setActiveId(nextActive.id);
    }
    auditEngine.log({ pageId, userId: realtimeCollab.getUser()?.userId || 'system', userName: realtimeCollab.getUser()?.userName || 'System', action: 'trashed', detail: 'Moved page subtree to trash' });
    commitPages(nextPages);
  };

  const restorePageSubtree = (pageId: string) => {
    if (guardLocked()) return;
    const subtreeIds = getPageSubtreeIdsLocal(pageId);
    if (!subtreeIds.size) return;
    const timestamp = now();
    const byId = new Map(pages.map((p) => [p.id, p]));
    const root = byId.get(pageId);
    const canRestoreRootParent = root?.parentId && byId.has(root.parentId) && !byId.get(root.parentId).trashed;

    const nextPages = normalizePageTree(
      pages.map((p) => {
        if (!subtreeIds.has(p.id)) return p;
        const parent = p.parentId ? byId.get(p.parentId) : null;
        const parentIsRestoring = p.parentId ? subtreeIds.has(p.parentId) : false;
        const parentStillValid = parentIsRestoring || (parent && !parent.trashed);
        return {
          ...p,
          parentId: p.id === pageId && !canRestoreRootParent ? null : (parentStillValid ? p.parentId : null),
          trashed: false,
          trashedAt: undefined,
          purgeAfter: undefined,
          deleteAfter: undefined,
          updatedAt: timestamp,
          lineage: [
            ...(p.lineage || []),
            { action: "restored" as const, timestamp, detail: p.id === pageId ? "Restored page subtree from trash" : "Restored with parent page" }
          ]
        };
      })
    );

    setActiveId(pageId);
    setAppView("page");
    setStackedPageIds((prev) => prev.includes(pageId) ? prev : [pageId]);
    commitPages(nextPages);
  };

  const deletePageSubtreeForever = (pageId: string) => {
    if (guardLocked()) return;
    const subtreeIds = getPageSubtreeIdsLocal(pageId);
    if (!subtreeIds.size) return;
    purgePageFromSyncState(subtreeIds, currentUserId);
    setStackedPageIds((prev) => prev.filter((id) => !subtreeIds.has(id)));
    const nextPages = normalizePageTree(pages.filter((p) => !subtreeIds.has(p.id)));
    if (activeId && subtreeIds.has(activeId)) {
      const nextActive = nextPages.find((p) => !p.trashed);
      if (nextActive) setActiveId(nextActive.id);
    }
    commitPages(nextPages);
    if (currentUserId) {
      for (const delId of subtreeIds) {
        void deletePage(delId).catch((e) => console.warn("App: deletePage failed", delId, e));
      }
    }
  };

  const setThemeWithTransition = useCallback((nextTheme: string) => {
    const animation = createThemeAnimation(themeFx.variant, themeFx.start, themeFx.blur, themeFx.gifUrl);
    ensureThemeTransitionStyles(animation.css);
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const nextDark = nextTheme === "dark" || (nextTheme === "system" && prefersDark);
    const switchTheme = () => {
      document.documentElement.classList.toggle("dark", nextDark);
      document.documentElement.classList.toggle("light", !nextDark);
      setTheme(nextTheme);
    };
    if (document.startViewTransition) {
      document.startViewTransition(switchTheme);
    } else {
      switchTheme();
    }
  }, [themeFx, createThemeAnimation, ensureThemeTransitionStyles, setTheme]);

  interface PageSelectOptions {
    altKey?: boolean;
    shiftKey?: boolean;
    sidePeek?: boolean;
    openInNewTab?: boolean;
  }

  const handlePageSelect = useCallback((pageId: string, options: PageSelectOptions = {}) => {
    setAiOpen(false);
    if (options.openInNewTab) {
      openTab("page", pageId, { inNewTab: true, makeActive: true });
      return;
    }
    if (options.altKey || options.sidePeek) {
      splitPage({ pageId, direction: 'right' });
      setAppView("page");
      setActiveId(pageId);
      setStackedPageIds((prev) => prev.includes(pageId) ? prev : [...prev, pageId]);
      return;
    }
    // Make regular sidebar/favorites/recents navigation update the active tab
    // in the same event as the workspace selection.
    openTab("page", pageId, { inNewTab: false, makeActive: true });
    setAppView("page");
    setStackedPageIds((prev) => {
      if (prev.length <= 1) return [pageId];
      const idx = prev.indexOf(pageId);
      if (idx >= 0) return prev.slice(0, idx + 1);
      return [...prev.slice(0, -1), pageId];
    });
    setActiveId(pageId);
  }, [setAppView, setStackedPageIds, setActiveId, openTab, splitPage]);

  const handleViewSelect = useCallback((view: string, options: PageSelectOptions = {}) => {
    setAiOpen(false);
    if (options.openInNewTab) {
      openTab("view", view, { inNewTab: true, makeActive: true });
      return;
    }
    if (options.altKey || options.sidePeek) {
      splitPage({ pageId: view, direction: 'right', type: 'view' });
      setAppView(view);
      return;
    }
    openTab("view", view, { inNewTab: false, makeActive: true });
    setAppView(view);
  }, [setAppView, openTab, splitPage]);

  // ── Agent navigation bridge ─────────────────────────────────────────
  // The agent tool context (open_view / open_page tools) and the AI panel's
  // deterministic navigation fast-path navigate through this ref, so they
  // reuse the exact same code paths as sidebar clicks (tab state included).
  const navigationRef = useRef<{ openView: (view: string) => string; openPage: (pageId: string) => string }>({
    openView: () => "",
    openPage: () => "",
  });

  const openViewTarget = useCallback((view: string): string => {
    if (view === "trash") { setTrashOpen(true); return "trash"; }
    if (view === "settings") { setSettingsOpen(true); return "settings"; }
    handleViewSelect(view);
    return view;
  }, [handleViewSelect, setTrashOpen, setSettingsOpen]);

  useEffect(() => {
    navigationRef.current = {
      openView: openViewTarget,
      openPage: (pageId: string) => { handlePageSelect(pageId); return pageId; },
    };
  }, [openViewTarget, handlePageSelect]);

  const handleTabNavigate = useCallback((type: "page" | "view", targetId: string) => {
    if (type === "page") {
      setAppView("page");
      setActiveId(targetId);
      setStackedPageIds([targetId]);
    } else {
      setAppView(targetId);
    }
  }, [setAppView, setActiveId, setStackedPageIds]);

  // A link can point at a page the signed-in user cannot open. Previously the
  // route silently fell through to `visiblePages[0]`, so the recipient landed on
  // an unrelated page with no explanation. The route id is now held aside and
  // resolved by `page_access_info`, which either opens the page or raises the
  // access gate (request / fork).
  useEffect(() => {
    if (gatePageId && gatePageId !== pendingSharedPageId) setPendingSharedPageId(gatePageId);
    if (!gatePageId && pendingSharedPageId) setPendingSharedPageId(null);
  }, [gatePageId, pendingSharedPageId]);

  useEffect(() => {
    const id = routeParams.pageId || null;
    if (!id) {
      appliedRoutePageRef.current = null;
      return;
    }
    if (
      appliedRoutePageRef.current !== id &&
      (pages.some((p) => p.id === id) || sharedPages.some((p) => p.id === id))
    ) {
      appliedRoutePageRef.current = id;
      setActiveId(id);
      setAppView("page");
      setStackedPageIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    }
  }, [routeParams.pageId, pages, sharedPages, setActiveId, setAppView, setStackedPageIds]);

  const navigateToChildPage = useCallback((pageId: string, options: PageSelectOptions = {}) => {
    if (options.altKey || options.sidePeek) {
      splitPage({ pageId, direction: 'right' });
      setAppView("page");
      setActiveId(pageId);
      setStackedPageIds((prev) => (prev.includes(pageId) ? prev : [...prev, pageId]));
      return;
    }
    setAppView("page");
    openTab("page", pageId, { inNewTab: false, makeActive: true });
    setActiveId(pageId);
    setStackedPageIds((prev) => {
      const idx = prev.indexOf(pageId);
      if (idx >= 0) return prev.slice(0, idx + 1);
      return [...prev.slice(0, -1), pageId];
    });
  }, [setAppView, setActiveId, setStackedPageIds, openTab, splitPage]);

  const closeStackedColumn = (pageId: string) => {
    setStackedPageIds((prev) => {
      const next = prev.filter((id) => id !== pageId);
      if (next.length === 0) return prev;
      if (activeId === pageId) setActiveId(next[next.length - 1]);
      return next;
    });
  };

  const loadCollabData = useCallback(async (userId: string, isCurrent: () => boolean) => {
    try {
      await autoAcceptPendingInvites().catch(() => 0);
      const [shared, invites] = await Promise.all([
        fetchSharedPages(userId),
        fetchPageInvites(userId, "pending"),
      ]);
      if (!isCurrent()) return;
      setSharedPages(shared);
      setPendingInvites(invites);
    } catch (e) {
      console.warn("App: failed to load shared pages/invites", e);
    }
  }, []);

  /**
   * Called after the access gate resolves — a fresh fork, or an approval that
   * just landed. Pulls the caller's pages again and opens the page so the gate
   * can hand over to the real editor.
   */
  const adoptGrantedPage = useCallback(async (pageId: string) => {
    gateDismissedRef.current.add(pageId);
    // The gate is keyed on the id in the URL, which is still the page that was
    // shared — not the page just granted or forked. Without dismissing that id
    // too, `gatePageId` stays truthy, the overlay never goes away and the URL
    // sync effect keeps bailing out, leaving the recipient on the gate.
    if (routePageId) gateDismissedRef.current.add(routePageId);
    setPendingSharedPageId(null);
    try {
      // Two different shapes can arrive here:
      //  - an approved collaborator: the page belongs to somebody else and
      //    arrives through `sharedPages`, never through the owner-scoped read
      //  - a fork: the caller now owns it, so it belongs in `pages`
      // Refresh the shared set first and branch on where the page shows up.
      if (currentUserId) {
        const shared = await fetchSharedPages(currentUserId);
        setSharedPages(shared);
        if (!shared.some((p) => p.id === pageId)) {
          const page = await fetchPageById(pageId, currentUserId);
          if (page) setPages((prev) => (prev.some((p) => p.id === page.id) ? prev : [...prev, page]));
        }
        await loadCollabData(currentUserId, () => true);
      }
    } catch (e) {
      console.warn("App: failed to load the page after access was granted", e);
    }
    setAppView("page");
    setActiveId(pageId);
    setStackedPageIds((prev) => (prev.includes(pageId) ? prev : [...prev, pageId]));
  }, [currentUserId, loadCollabData, routePageId, setActiveId, setAppView, setStackedPageIds]);

  /**
   * Fork from the Topbar's "Make a copy", used on a published page in fork mode
   * that the visitor can already read (so the access gate is not shown). Reuses
   * the same RPC and the same adoption path as the gate, so the copy lands in
   * `pages` and becomes the active page.
   */
  const handleForkFromTopbar = useCallback(async () => {
    if (!currentUserId || !activePage) return;
    setForkBusy(true);
    try {
      const result = await forkPage(activePage.id, { workspaceId: activeWorkspaceId });
      await adoptGrantedPage(result.pageId);
      showToast(`Copied to your workspace as "${result.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create a copy.");
    } finally {
      setForkBusy(false);
    }
  }, [activePage, activeWorkspaceId, adoptGrantedPage, currentUserId, showToast]);

  // Stamps real user attribution (replacing the "Krishna Handibag"
  // hardcoded fallback in Editor.tsx/BlockContextMenu.tsx) onto any block
  // that's new or was actually touched in `nextBlocks`, detected via
  // reference inequality against `prevBlocks`. Every real edit path here
  // constructs a NEW object only for the block(s) it actually touches
  // (`{ ...b, ...patch }`) and passes untouched sibling blocks through by
  // the same reference — so `next !== prev` is a reliable "this one
  // changed" signal without needing a deep diff. Shared between
  // updatePage (Editor.tsx's onBlocks path) and handleBlockPatchByPage
  // (CoThinking/SpacedRepetition/CanvasView's single-block patch path) so
  // both real editing entry points stamp consistently.
  const stampBlockAttribution = (prevBlocks: Block[] | undefined, nextBlocks: Block[]): Block[] => {
    const editorName = realtimeCollab.getUser()?.userName || null;
    const stampTime = now();
    const prevById = new Map((prevBlocks || []).map((b) => [b.id, b]));
    return nextBlocks.map((b) => {
      const prevBlock = prevById.get(b.id);
      if (prevBlock === b) return b; // untouched — passed through by reference
      return {
        ...b,
        createdBy: prevBlock ? b.createdBy : (b.createdBy ?? editorName),
        lastEditedBy: editorName,
        lastEditedTime: stampTime,
      };
    });
  };

  // Edits to a page shared TO this user (not owned) must never go through
  // the owner-scoped `pages`/commitPages pipeline — that pipeline's
  // auto-save (utils/storage.ts) stamps every page with the CURRENT
  // user's id on every save, which would silently steal ownership of the
  // shared page. Instead: update `sharedPages` locally (optimistic) and
  // persist via updateSharedPage(), a plain field UPDATE that never
  // touches `user_id`, gated server-side by the `can_edit` RLS check
  // (migration rls_page_permissions_and_shared_pages). Trash/restore/
  // move-parent aren't supported on a shared page (no owner-level
  // actions), so those patches are ignored here rather than routed.
  const updateSharedPage = (id: string, patch: Partial<Page>) => {
    if (patch.trashed !== undefined || patch.parentId !== undefined) return;
    const target = sharedPages.find((p) => p.id === id);
    if (!target || target.sharedRole !== "editor") {
      showToast("You don't have edit access to this page.");
      return;
    }
    const editorId = currentUserId;
    if (!editorId) return;
    const stampedPatch = patch.blocks
      ? { ...patch, blocks: stampBlockAttribution(target.blocks, patch.blocks) }
      : patch;
    setSharedPages((prev) => prev.map((p) => p.id === id ? { ...p, ...stampedPatch, updatedAt: now() } : p));
    updateSharedPageRemote(id, { ...stampedPatch, id }, editorId).catch((e) => {
      showToast(e instanceof Error ? e.message : "Couldn't save changes to shared page.");
    });
  };

  const updatePage = useCallback((id: string, patch: Partial<Page>, opts?: { allowLocked?: boolean }) => {
    // Locked workspaces are read-only (import/export bypass via allowLocked).
    if (!opts?.allowLocked && guardLocked()) return;
    // Route to the shared-page pipeline for ANY page id that's shared-not-
    // owned (not just the active page) — a shared page can also be open
    // in a background stacked column (see stackedPageIds.map above).
    if (!pages.some((p) => p.id === id) && sharedPages.some((p) => p.id === id)) {
      updateSharedPage(id, patch);
      return;
    }
    if (patch.trashed === true) {
      trashPageSubtree(id);
      return;
    }
    if (patch.trashed === false) {
      restorePageSubtree(id);
      return;
    }
    if (patch.trashed) {
      closeStackedColumn(id);
      auditEngine.log({ pageId: id, userId: realtimeCollab.getUser()?.userId || 'system', userName: realtimeCollab.getUser()?.userName || 'System', action: 'trashed', detail: 'Moved page to trash' });
    }
    const prevPage = pages.find((p) => p.id === id);
    // ── Intelligence event bus prep: runtime-caused patches carry
    // __noskaExec provenance. Extract it, then strip it so it never
    // persists onto the page object or into Supabase.
    const execProvenance = (patch as { __noskaExec?: { executionId: string; sourceId: string } }).__noskaExec;
    if (execProvenance) {
      const { [PROVENANCE_KEY]: _stripped, ...rest } = patch as Record<string, unknown>;
      void _stripped;
      patch = rest as Partial<Page>;
    }
    commitPages((prevPages) => {
      const nextPages = prevPages.map((p) => {
        if (p.id === id) {
          // Stamp real user attribution on any block that's new or was
          // actually touched by this patch — see stampBlockAttribution's
          // doc comment above for the full rationale. Every real edit
          // path (Editor.tsx's onBlocks/onBlockPatch, StackedColumn,
          // CanvasView, SpacedRepetition, CoThinking) converges on this
          // function, so stamping happens exactly once here rather than
          // needing to be duplicated at every call site.
          const effectivePatch = patch.blocks
            ? { ...patch, blocks: stampBlockAttribution(p.blocks, patch.blocks) }
            : patch;
          // Stamp page-level attribution alongside block-level — read by
          // PageOptionsMenu.tsx/BlockContextMenu.tsx's "Last edited by"
          // footer as the fallback when a specific block has no edits of
          // its own yet.
          const editorNameForPage = realtimeCollab.getUser()?.userName || p.lastEditedBy;
          const nextLineage: LineageEntry[] = [...(p.lineage || [])];
          if (effectivePatch.trashed !== undefined) {
            nextLineage.push({
              action: effectivePatch.trashed ? "trashed" : "restored",
              timestamp: now(),
              detail: effectivePatch.trashed ? "Moved page to trash" : "Restored page from trash"
            });
          } else if (effectivePatch.title && effectivePatch.title !== p.title) {
            nextLineage.push({
              action: "edited",
              timestamp: now(),
              detail: `Renamed page to "${effectivePatch.title}"`
            });
            auditEngine.log({ pageId: id, userId: realtimeCollab.getUser()?.userId || 'system', userName: realtimeCollab.getUser()?.userName || 'System', action: 'rename', contentBefore: { title: p.title }, contentAfter: { title: effectivePatch.title }, detail: `Renamed to "${effectivePatch.title}"` });
          } else if (effectivePatch.blocks && effectivePatch.blocks !== p.blocks) {
            const added = effectivePatch.blocks.length - p.blocks.length;
            if (added > 0) {
              nextLineage.push({
                action: "ai_generated",
                timestamp: now(),
                detail: `AI added ${added} block${added !== 1 ? 's' : ''}`
              });
              auditEngine.log({ pageId: id, userId: realtimeCollab.getUser()?.userId || 'system', userName: realtimeCollab.getUser()?.userName || 'System', action: 'ai_generated', aiProvider: aiManager.getActiveProviderName(), aiModel: aiManager.getActiveModelName(), contentBefore: { blockCount: p.blocks.length }, contentAfter: { blockCount: effectivePatch.blocks.length }, detail: `AI added ${added} blocks` });
            } else if (added < 0) {
              nextLineage.push({
                action: "edited",
                timestamp: now(),
                detail: `AI removed ${Math.abs(added)} block${added !== -1 ? 's' : ''}`
              });
              auditEngine.log({ pageId: id, userId: realtimeCollab.getUser()?.userId || 'system', userName: realtimeCollab.getUser()?.userName || 'System', action: 'delete', contentBefore: { blockCount: p.blocks.length }, contentAfter: { blockCount: effectivePatch.blocks.length }, detail: `Removed ${Math.abs(added)} blocks` });
            } else {
              nextLineage.push({
                action: "edited",
                timestamp: now(),
                detail: "AI modified page content"
              });
              auditEngine.log({ pageId: id, userId: realtimeCollab.getUser()?.userId || 'system', userName: realtimeCollab.getUser()?.userName || 'System', action: 'edit', detail: 'Modified page content' });
            }
          } else if (effectivePatch.icon && effectivePatch.icon !== p.icon) {
            auditEngine.log({ pageId: id, userId: realtimeCollab.getUser()?.userId || 'system', userName: realtimeCollab.getUser()?.userName || 'System', action: 'edit', detail: `Changed icon to ${effectivePatch.icon}` });
          }
          return { ...p, ...effectivePatch, lineage: nextLineage, updatedAt: now(), lastEditedBy: editorNameForPage };
        }
        return p;
      });
      return patch.parentId !== undefined || patch.content !== undefined ? normalizePageTree(nextPages) : nextPages;
    });
    // ── Intelligence event bus: publish workspace mutations so agents and
    // automations can react. Provenance (when present) lets the trigger
    // service skip events caused by runtime executions — loop prevention.
    if (prevPage && !prevPage.trashed) {
      publishWorkspaceEvent({
        type: "page_updated",
        pageId: id,
        pageTitle: patch.title || prevPage.title,
        provenance: execProvenance,
        detail: "page updated",
      });
      if (patch.title && patch.title !== prevPage.title) {
        publishWorkspaceEvent({ type: "title_changed", pageId: id, pageTitle: patch.title, provenance: execProvenance });
      }
      if (patch.blocks) {
        for (const block of patch.blocks) {
          const checked = Boolean((block as { properties?: { checked?: boolean } }).properties?.checked);
          const wasChecked = Boolean(
            (prevPage.blocks?.find((b) => b.id === block.id) as { properties?: { checked?: boolean } } | undefined)?.properties?.checked
          );
          if (block.type === "todo" && checked && !wasChecked) {
            publishWorkspaceEvent({
              type: "task_completed",
              pageId: id,
              pageTitle: prevPage.title,
              blockId: block.id,
              blockText: String(block.text || ""),
              provenance: execProvenance,
            });
          }
        }
      }
    }
  }, [pages, sharedPages, updateSharedPage, trashPageSubtree, restorePageSubtree, closeStackedColumn, auditEngine, realtimeCollab, stampBlockAttribution, now, commitPages, normalizePageTree, guardLocked]);

  const updateBlocks = useCallback((blocks: Block[], opts?: { allowLocked?: boolean }) => {
    if (!opts?.allowLocked && guardLocked()) return;
    const prev = pages.find(p => p.id === activePage.id);
    auditEngine.log({
      pageId: activePage.id, userId: realtimeCollab.getUser()?.userId || 'system', userName: realtimeCollab.getUser()?.userName || 'System',
      action: 'edit', blockType: null, contentBefore: { blocks: prev?.blocks }, contentAfter: { blocks }, detail: 'Blocks updated'
    });
    updatePage(activePage.id, { blocks }, opts);
  }, [pages, activePage, auditEngine, realtimeCollab, updatePage, guardLocked]);

  const openAIChat = (chatId: string | null = null) => {
    setActiveChatId(chatId);
    setAiOpen(true);
  };

  const startAIChat = () => {
    setActiveChatId(null);
    setAiOpen(true);
  };

  const openRightPanel = (chatId: string | null = null) => {
    setActiveChatId(chatId);
    setAiRightOpen(true);
  };

  const updateBlock = (blockId: string, patch: Record<string, unknown>) => {
    if (!activePage?.blocks) return;
    updateBlocks(activePage.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)));
  };

  interface AddPageOptions {
    modal?: boolean;
    title?: string;
  }

  const addPage = (template: string = "blank", parentId: string | null = null, options: AddPageOptions = {}) => {
    if (guardLocked()) return "";
    const templateTitles: Record<string, string> = {
      standup: "Meeting Notes",
      prd: "Tasks Tracker",
      tasks: "Tasks Tracker",
      projects: "Projects",
      docs: "Document Hub",
      brainstorm: "Brainstorm Session",
      goals: "Goals Tracker",
      blank: "New page",
      form: "Untitled form"
    };
    const templateIcons: Record<string, string> = {
      tasks: "CheckSquare", prd: "CheckSquare", projects: "Search", docs: "FileText",
      brainstorm: "Lightbulb", goals: "Flag", standup: "Calendar"
    };
    const next: Page = ensurePageEntity({
      id: uid(),
      title: options.title?.trim() || templateTitles[template] || "Untitled",
      icon: templateIcons[template] || "FileText",
      cover: null,
      parentId,
      content: [],
      favorite: false,
      trashed: false,
      tags: [],
      updatedAt: now(),
      lineage: [
        {
          action: template === "blank" ? "created" as const : "template" as const,
          timestamp: now(),
          detail: template === "blank" ? "Page created" : `Created from template "${templateTitles[template] || template}"`
        }
      ],
      blocks: templateBlocks(template)
    });
    // New pages belong to the active workspace; subpages inherit the parent.
    const parentWs = parentId ? pages.find((p) => p.id === parentId)?.workspaceId : null;
    next.workspaceId = parentWs || activeWorkspaceId || workspaceRows[0]?.id || null;
    if (template === "blank") capture("note_created", { creation_method: "blank" });
    let nextPages = [next, ...pages];
    // Method A & C: If parentId is given, append the new page's id to the parent's content array
    if (parentId) {
      nextPages = nextPages.map(p =>
        p.id === parentId ? { ...p, content: [...(p.content || []), next.id] } : p
      );
    }
    commitPages(normalizePageTree(nextPages));
    setActiveId(next.id);
    setStackedPageIds([next.id]);
    setAppView("page");
    openTab("page", next.id, { inNewTab: true, makeActive: true });
    setRenameFocusId(next.id);
    if (options.modal) {
      setNewPageDraft(next);
      setNewPageOpen(true);
    } else {
      setNewPageOpen(false);
      setNewPageDraft(null);
    }
    return next.id;
  };

  useEffect(() => {
    setScreenContext({ view: appView, pageId: activeId }, activeWorkspaceId);
  }, [appView, activeId, activeWorkspaceId]);

  const selectByOffsetRef = useRef<(offset: -1 | 1) => void>(() => {});
  useEffect(() => {
    setAppActionBridge({
      openView: (view) => navigationRef.current.openView(view as any),
      openPage: (pageId) => handlePageSelect(pageId),
      goBack: () => selectByOffsetRef.current(-1),
      goForward: () => selectByOffsetRef.current(1),
      createPage: (title) => addPage("blank", null, { title }),
      movePage: (pageId, parentId) => movePage(pageId, parentId),
      addTask: (title, due) => {
        const target = pages.find((p) => p.id === activeId && !p.trashed) || visiblePages[0];
        if (!target) return null;
        const text = due ? `${title} (${due})` : title;
        const b = blockFor("todo", text);
        commitPages(
          pages.map((p) =>
            p.id === target.id ? { ...p, blocks: [...(p.blocks || []), b], updatedAt: now() } : p,
          ),
        );
        return b.id;
      },
      markActiveTaskDone: () => {
        const target = pages.find((p) => p.id === activeId && !p.trashed);
        if (!target?.blocks) return false;
        const openTodo = target.blocks.find((b: any) => (b.type === "todo" || b.type === "playful-todo") && !b.checked);
        if (!openTodo) return false;
        commitPages(
          pages.map((p) =>
            p.id === target.id
              ? { ...p, blocks: p.blocks.map((b: any) => (b.id === openTodo.id ? { ...b, checked: true } : b)), updatedAt: now() }
              : p,
          ),
        );
        return true;
      },
      searchGlobal: (q) => {
        setQuery(q);
        setPaletteOpen(true);
      },
      undo: () => { undo(); return true; },
      redo: () => { redo(); return true; },
      openSettings: (tab) => {
        if (tab) setSettingsInitialTab(tab);
        setSettingsOpen(true);
      },
      getUserName: () => realtimeCollab.getUser()?.userName || currentUsername || "User",
      getAgentContext: () => toolContext,
      openHelp: () => setHelpOpen(true),
    });
  }, [activeId, addPage, commitPages, currentUsername, handlePageSelect, movePage, pages, redo, setHelpOpen, setPaletteOpen, setQuery, setSettingsInitialTab, setSettingsOpen, toolContext, undo, visiblePages]);

  const runVoiceAgentCommand = useCallback((spoken: string) => {
    if (isVoiceControlV2Enabled()) {
      void handleVoiceUtterance(
        spoken,
        {
          channel: "voice",
          userId: currentUserId ?? null,
          workspaceId: activeWorkspaceId,
          isWorkspaceLocked: activeWorkspaceLocked,
          onToast: showToast,
        },
        {
          pages: visiblePages.map((p) => ({ id: p.id, label: p.title || "Untitled", updatedAt: p.updatedAt })),
          workspaces: workspaceRows.map((w) => ({ id: w.id, label: w.name })),
        },
        { ttsEnabled: true, allowSmartPath: true },
      ).then((res) => {
        if (res.message) showToast(res.message);
      });
      return;
    }
    const command = parseVoiceAgentCommand(spoken);
    if (command.kind === "open-view") {
      navigationRef.current.openView(command.view);
      showToast(`Opened ${viewLabel(command.view)}`);
      return;
    }
    if (command.kind === "open-page") {
      const page = pages
        .filter((candidate) => !candidate.trashed)
        .map((candidate) => ({ page: candidate, score: scorePageName(command.query, candidate.title) }))
        .filter(({ score }) => score >= 50)
        .sort((a, b) => b.score - a.score)[0]?.page;
      if (!page) { showToast(`I couldn't find a page named “${command.query}”.`); return; }
      handlePageSelect(page.id);
      showToast(`Opened “${page.title}”`);
      return;
    }
    if (command.kind === "write") {
      const page = pages.find((candidate) => candidate.id === activeId && !candidate.trashed);
      if (!page) { showToast("Open a page first, then say “write …”."); return; }
      const block = blockFor("text", command.text);
      commitPages(pages.map((candidate) => candidate.id === page.id
        ? { ...candidate, blocks: [...(candidate.blocks || []), block], updatedAt: now() }
        : candidate));
      showToast(`Added text to “${page.title}”`);
      return;
    }
    if (command.kind === "create-page") {
      addPage("blank", null, { title: command.title });
      showToast(`Created “${command.title}”`);
      return;
    }
    if (command.kind === "search-pages") {
      setQuery(command.query);
      setPaletteOpen(true);
      showToast(`Searching pages for “${command.query}”`);
      return;
    }
    if (command.kind === "configure-provider") {
      setSettingsInitialTab("Noska AI");
      setSettingsOpen(true);
      setVoiceAgentPrompt({ providerId: command.providerId, providerName: command.providerName });
      return;
    }
    if (command.kind === "open-settings") {
      setSettingsOpen(true);
      return;
    }
    if (command.kind === "open-ai") {
      setAiOpen(true);
      return;
    }
    if (command.kind === "open-agents" || command.kind === "open-automations") {
      const view = command.kind === "open-agents" ? "agents" : "automations";
      setAppView(view);
      openTab("view", view, { inNewTab: true, makeActive: true });
      return;
    }
    if (command.kind === "create-agent") {
      void (async () => {
        try {
          await saveAgent(blankAgent({
            name: command.name,
            description: command.instructions,
            instructions: command.instructions,
            status: "active",
          }));
          await refreshDefinitions();
          showToast(`Agent “${command.name}” is ready`);
          setAppView("agents");
          openTab("view", "agents", { inNewTab: true, makeActive: true });
        } catch {
          showToast("I couldn't create that agent. Check your connection and try again.");
        }
      })();
      return;
    }
    if (command.kind === "create-automation") {
      void (async () => {
        try {
          await saveAutomation(blankAutomation({
            name: command.name,
            description: command.instructions,
            status: "active",
            steps: [{ id: uid(), label: "Run workflow", kind: "ai_step", instruction: command.instructions }],
          }));
          await refreshDefinitions();
          showToast(`Automation “${command.name}” is ready`);
          setAppView("automations");
          openTab("view", "automations", { inNewTab: true, makeActive: true });
        } catch {
          showToast("I couldn't create that automation. Check your connection and try again.");
        }
      })();
      return;
    }
    if (command.kind === "diagnose") {
      const report = collectLocalDiagnostics();
      const largest = report.storage.filter((entry) => !entry.protected).slice(0, 1)[0];
      showToast(`Local health: ${report.ai.recentRequests} AI requests, ${report.ai.errors} errors${largest ? ` · largest cache: ${largest.key}` : ""}`);
      return;
    }
    if (command.kind === "report-bug") {
      queueLocalBugReport(command.description);
      showToast("Bug report queued locally. It contains no keys, tokens, or page content.");
      return;
    }
    // Unknown speech hands off to the full agentic pipeline in the AI panel
    // (auto-sent via seedPrompt), so voice requests aren't limited to the
    // deterministic command list. Guarded by permissions + approvals there.
    setAiRightOpen(true);
    setAiSeedPrompt(spoken);
    showToast("Working on it — the AI panel is running your request.");
  }, [activeId, addPage, commitPages, handlePageSelect, openTab, pages, setAiRightOpen, setAppView, setPaletteOpen, setQuery, setSettingsInitialTab, setSettingsOpen, showToast]);

  useEffect(() => globalVoiceController.onAgentCommand(runVoiceAgentCommand), [runVoiceAgentCommand]);

  const buildBlankPage = (parentId: string | null = null): Page => ensurePageEntity({
    id: uid(),
    title: "Untitled",
    icon: "FileText",
    cover: null,
    parentId,
    content: [],
    favorite: false,
    trashed: false,
    tags: [],
    updatedAt: now(),
    lineage: [{ action: "created" as const, timestamp: now(), detail: "Page created" }],
    blocks: [{ id: uid(), type: "text", text: "" }],
    workspaceId: activeWorkspaceId || workspaceRows[0]?.id || null,
  });

  const commitNewPageDraft = (draft: Page, patch: Partial<Page> = {}): Page => {
    if (guardLocked()) return draft;
    const page = ensurePageEntity({ ...draft, ...patch });
    let nextPages = [page, ...pages.filter((p) => p.id !== page.id)];
    if (page.parentId) {
      nextPages = nextPages.map((p) =>
        p.id === page.parentId
          ? { ...p, content: [...(p.content || []).filter((id) => id !== page.id), page.id] }
          : p
      );
    }
    commitPages(normalizePageTree(nextPages));
    setActiveId(page.id);
    setStackedPageIds([page.id]);
    setAppView("page");
    setRenameFocusId(page.id);
    return page;
  };

  const createSubpageAtBlock = (parentPageId: string, afterBlockId: string, title: string = ""): string | null => {
    if (guardLocked()) return null;
    const parent = pages.find((p) => p.id === parentPageId);
    if (!parent) return null;

    const subpageId = uid();
    const subpage = ensurePageEntity({
      id: subpageId,
      title: title || "Untitled",
      icon: "FileText",
      cover: null,
      parentId: parentPageId,
      content: [],
      favorite: false,
      trashed: false,
      tags: [],
      updatedAt: now(),
      blocks: [{ id: uid(), type: "text", text: "" }],
      lineage: [{ action: "created" as const, timestamp: now(), detail: "Subpage created from editor" }],
      workspaceId: parent.workspaceId ?? activeWorkspaceId ?? null,
    });

    const pageBlock = {
      id: subpageId,
      type: "page",
      text: title || "",
      linkedPageId: subpageId,
      parentId: null,
      content: []
    };

    // Replace the text block in-place (no insert+delete — avoids stale closure bug)
    const nextBlocks = (parent.blocks || []).map((b) =>
      b.id === afterBlockId ? pageBlock : b
    );

    const content = [...(parent.content || [])];
    // Ensure subpageId is in parent content
    if (!content.includes(subpageId)) {
      const idx = content.indexOf(afterBlockId);
      if (idx >= 0) content.splice(idx + 1, 0, subpageId);
      else content.push(subpageId);
    }

    commitPages(normalizePageTree([
      subpage,
      ...pages.map((p) =>
        p.id === parentPageId ? { ...p, blocks: nextBlocks, content } : p
      )
    ]));
    setCollapsedPages((prev) => {
      const next = new Set(prev);
      next.delete(parentPageId);
      return next;
    });
    return subpageId;
  };

  function templateBlocks(template: string): Block[] {
    const emptyDb = makeEmptyDatabase();
    // makeEmptyDatabase()'s `rows` is typed `unknown[]` (blockModel.ts —
    // it's always empty at creation, so the element shape is genuinely
    // unknown there); these template builders are the first real place
    const namedRow = (r: unknown, name: string) => ({ ...(r as Record<string, unknown>), name });
    switch (template) {
      case "prd": case "tasks":
        return [{ id: uid(), type: "playful-todo", text: "Tactile Tasks Tracker" } as unknown as Block];
      case "projects":
        return [{ id: uid(), type: "database", text: "Projects", database: { ...emptyDb, view: "board", rows: emptyDb.rows.map((r, i) => namedRow(r, ["Website refresh", "Launch plan", "Customer research"][i] || "")) } } as unknown as Block];
      case "docs":
        return [
          { id: uid(), type: "h2", text: "Document Hub" } as unknown as Block,
          { id: uid(), type: "database", text: "Documents", database: { ...emptyDb, rows: emptyDb.rows.map((r, i) => namedRow(r, ["Project brief", "Meeting recap", "Research notes"][i] || "")) } } as unknown as Block
        ];
      case "brainstorm":
        return [
          { id: uid(), type: "h2", text: "Ideas" },
          { id: uid(), type: "bullet", text: "Big opportunity" },
          { id: uid(), type: "bullet", text: "Crazy idea" },
          { id: uid(), type: "bullet", text: "Next experiment" },
          { id: uid(), type: "database", text: "Brainstorm Session", database: emptyDb }
        ];
      case "goals":
        return [
          { id: uid(), type: "h2", text: "Goals Tracker" },
          { id: uid(), type: "todo", text: "Set first measurable goal", checked: false },
          { id: uid(), type: "todo", text: "Choose owner", checked: false },
          { id: uid(), type: "database", text: "Goals", database: emptyDb }
        ];
      case "standup":
        return [
          { id: uid(), type: "h2", text: "Updates" },
          { id: uid(), type: "bullet", text: "Yesterday" },
          { id: uid(), type: "bullet", text: "Today" },
          { id: uid(), type: "bullet", text: "Blockers" },
          { id: uid(), type: "todo", text: "Send follow-up notes", checked: false }
        ];
      case "form":
        return [
          { id: uid(), type: "h2", text: "Form" },
          { id: uid(), type: "text", text: "Collect responses with a simple form layout." },
          { id: uid(), type: "database", text: "Responses", database: emptyDb }
        ];
      default:
        return [{ id: uid(), type: "text", text: "" }];
    }
  }

  const addPageInside = (parentId: string) => {
    setCollapsedPages((prev) => {
      const next = new Set(prev);
      next.delete(parentId);
      return next;
    });
    const newId = addPage("blank", parentId);
    setRenameFocusId(newId);
  };

  const openNewPage = () => {
    setNewPageDraft(buildBlankPage(null));
    setNewPageOpen(true);
  };

  const finishNewPage = (action: string) => {
    const draft = newPageDraft;
    if (!draft) {
      setNewPageOpen(false);
      return;
    }

    if (action === "close") {
      const hasTypedTitle = Boolean(draft.title && draft.title.trim() && draft.title.trim() !== "Untitled");
      const hasBodyContent = Array.isArray(draft.blocks) && draft.blocks.some((b) => Boolean((b as { text?: string }).text?.trim()));
      if (!hasTypedTitle && !hasBodyContent) {
        setNewPageDraft(null);
        setNewPageOpen(false);
        return;
      }
    }

    const commitAndClose = (patch: Partial<Page> = {}) => {
      commitNewPageDraft(draft, patch);
      setNewPageDraft(null);
      setNewPageOpen(false);
    };

    if (action === "ai") {
      commitAndClose();
      openRightPanel();
      return;
    }
    if (action === "meeting") {
      commitAndClose({
        title: "Meeting Notes",
        icon: "🗓️",
        blocks: [
          { id: uid(), type: "h2", text: "Updates" },
          { id: uid(), type: "bullet", text: "Yesterday" },
          { id: uid(), type: "bullet", text: "Today" },
          { id: uid(), type: "bullet", text: "Blockers" },
          { id: uid(), type: "todo", text: "Send follow-up notes", checked: false }
        ]
      });
      return;
    }
    if (action === "database") {
      commitAndClose({
        blocks: [{ id: uid(), type: "database", text: "New database", database: makeEmptyDatabase() }]
      });
      return;
    }
    if (action === "canvas") {
      commitAndClose();
      setPageMode("canvas");
      return;
    }
    if (action === "graph") {
      commitAndClose();
      setPageMode("graph");
      return;
    }
    if (action === "project") {
      // makeEmptyDatabase()'s rows are always [] (see templateBlocks'
      // `namedRow` comment above) — this .map() is dead code today, kept
      // as-is (documented, not removed).
      commitAndClose({
        title: "Project Tracker",
        icon: "🔎",
        blocks: [{ id: uid(), type: "database", text: "Projects", database: { ...makeEmptyDatabase(), view: "board", rows: makeEmptyDatabase().rows.map((r, i) => ({ ...(r as Record<string, unknown>), name: ["Website refresh", "Launch plan", "Customer research"][i] || "" })) } } as unknown as Block]
      });
      return;
    }
    if (action === "form") {
      commitAndClose({
        title: "Untitled form",
        blocks: [
          { id: uid(), type: "h2", text: "Form" },
          { id: uid(), type: "text", text: "Collect responses with a simple form layout." },
          { id: uid(), type: "database", text: "Responses", database: makeEmptyDatabase() }
        ]
      });
      return;
    }
    if (action === "templates") {
      setNewPageDraft(null);
      setNewPageOpen(false);
      setTemplateOpen(true);
      return;
    }
    commitAndClose();
  };

  const createFromTemplate = (template: string) => {
    const resolved = template === "database" ? "tasks" : template;
    setTemplateOpen(false);
    setNewPageOpen(false);
    setNewPageDraft(null);
    const basePages = pages;
    const templateTitles = {
      standup: "Meeting Notes",
      prd: "Tasks Tracker",
      tasks: "Tasks Tracker",
      projects: "Projects",
      docs: "Document Hub",
      brainstorm: "Brainstorm Session",
      goals: "Goals Tracker"
    };
    const next = ensurePageEntity({
      id: uid(),
      title: templateTitles[resolved] || "Untitled",
      icon: resolved === "tasks" || resolved === "prd" ? "CheckSquare" : resolved === "projects" ? "Search" : resolved === "docs" ? "FileText" : resolved === "brainstorm" ? "Lightbulb" : resolved === "goals" ? "Flag" : resolved === "standup" ? "Calendar" : "FileText",
      cover: null,
      parentId: null,
      favorite: false,
      trashed: false,
      tags: [],
      updatedAt: now(),
      lineage: [
        {
          action: "template" as const,
          timestamp: now(),
          detail: `Created from template "${templateTitles[resolved] || resolved}"`
        }
      ],
      blocks: (
        resolved === "prd" || resolved === "tasks"
          ? [{ id: uid(), type: "playful-todo", text: "Tactile Tasks Tracker" }]
          : resolved === "projects"
            ? [{ id: uid(), type: "database", text: "Projects", database: { ...makeEmptyDatabase(), view: "board", rows: makeEmptyDatabase().rows.map((r, i) => ({ ...(r as Record<string, unknown>), name: ["Website refresh", "Launch plan", "Customer research"][i] || "" })) } }]
            : resolved === "standup"
              ? [
                  { id: uid(), type: "h2", text: "Updates" },
                  { id: uid(), type: "bullet", text: "Yesterday" },
                  { id: uid(), type: "bullet", text: "Today" },
                  { id: uid(), type: "bullet", text: "Blockers" },
                  { id: uid(), type: "todo", text: "Send follow-up notes", checked: false }
                ]
              : [{ id: uid(), type: "text", text: "" }]
      ) as unknown as Block[]
    });
    capture("template_created", { template_type: resolved });
    commitPages(normalizePageTree([next, ...basePages]));
    setActiveId(next.id);
    setAppView("page");
  };

  const duplicatePage = (pageId: string) => {
    if (guardLocked()) return;
    const original = pages.find((p) => p.id === pageId);
    if (!original) return;
    const idMap = new Map<string, string>();
    const clonePage = (p: Page): Page => {
      const newId = uid();
      idMap.set(p.id, newId);
      return {
        ...JSON.parse(JSON.stringify(p)),
        id: newId,
        title: p.id === pageId ? `${p.title || "Untitled"} copy` : p.title,
        favorite: false,
        updatedAt: now(),
        content: (p.content || []).map((cid) => idMap.get(cid) || cid),
        parentId: idMap.get(p.parentId) || p.parentId,
        blocks: (p.blocks || []).map((block) => ({ ...block, id: uid() })),
        lineage: [
          ...(p.lineage || []),
          {
            action: "duplicated" as const,
            timestamp: now(),
            detail: p.id === pageId ? `Duplicated from "${p.title || "Untitled"}"` : "Duplicated as subtree"
          }
        ]
      };
    };
    const subtreeIds = getPageSubtreeIdsLocal(pageId);
    const clones = [pageId, ...subtreeIds].map((pid) => {
      const p = pages.find((pp) => pp.id === pid);
      return p ? clonePage(p) : null;
    }).filter(Boolean);
    let nextPages = [...clones, ...pages];
    const newParentId = idMap.get(original.parentId) || original.parentId;
    if (newParentId) {
      nextPages = nextPages.map(p =>
        p.id === newParentId ? { ...p, content: [...(p.content || []), idMap.get(pageId) || clones[0]?.id].filter(Boolean) } : p
      );
    }
    commitPages(normalizePageTree(nextPages));
    // Real bug fix (not a preservable quirk — a ReferenceError, since no
    // variable named `copy` exists in this function's scope; only
    // `clones` does). This has been crashing every real call to
    // duplicatePage() (bound to Ctrl+D) at runtime. The evident intent —
    // confirmed by every other duplicate-page path in this file
    // (finishNewPage/WorkspaceView's onDuplicate) — is to activate the
    // newly duplicated page, i.e. the first clone.
    setActiveId(clones[0]?.id);
    setAppView("page");
  };

  const handleUnlockPage = async (pageId: string, passphrase: string): Promise<boolean> => {
    const page = pages.find((p) => p.id === pageId);
    if (!page) return false;
    try {
      const decrypted = await decryptData(page.encryptedBlocks, passphrase, page.iv, page.salt);
      const blocks = JSON.parse(decrypted);
      setPages((prevPages) =>
        prevPages.map((p) =>
          p.id === pageId ? { ...p, blocks, isLocked: false } : p
        )
      );
      setDecryptionKeys((prev) => ({ ...prev, [pageId]: passphrase }));
      return true;
    } catch (err) {
      console.error("Decryption failed", err);
      return false;
    }
  };

  const handleLockPage = async (pageId: string, passphrase: string) => {
    const page = pages.find((p) => p.id === pageId);
    if (!page) return;
    try {
      const { encryptedBlocks, iv, salt } = await encryptData(JSON.stringify(page.blocks || []), passphrase);
      setPages((prevPages) =>
        prevPages.map((p) =>
          p.id === pageId
            ? {
                ...p,
                isEncrypted: true,
                isLocked: false,
                encryptedBlocks,
                iv,
                salt
              }
            : p
        )
      );
      setDecryptionKeys((prev) => ({ ...prev, [pageId]: passphrase }));
    } catch (err) {
      console.error("Encryption failed", err);
      throw err;
    }
  };

  const handleRemoveEncryption = (pageId: string) => {
    const page = pages.find((p) => p.id === pageId);
    if (!page) return;
    setPages((prevPages) =>
      prevPages.map((p) =>
        p.id === pageId
          ? {
              ...p,
              isEncrypted: false,
              isLocked: false,
              encryptedBlocks: undefined,
              iv: undefined,
              salt: undefined
            }
          : p
      )
    );
    setDecryptionKeys((prev) => {
      const next = { ...prev };
      delete next[pageId];
      return next;
    });
    showToast("Encryption removed from page.");
  };

  // Supports two call conventions (documented, not a migration change):
  // 3-arg `(pageId, blockId, patch)` and 2-arg `(blockId, patch)` — the
  // latter used by CoThinking.jsx/SpacedRepetition.tsx, which don't know
  // which page a block belongs to. `pageId`/`blockId`/`patch` are typed
  // loosely (`string | Record<string, unknown> | undefined`) to cover
  // both shapes; the runtime shuffle below narrows them per call.
  const handleBlockPatchByPage = useCallback((pageIdOrBlockId: string, blockIdOrPatch: string | Record<string, unknown>, maybePatch?: Record<string, unknown>) => {
    let targetPageId: string | null = pageIdOrBlockId;
    let blockId: string = blockIdOrPatch as string;
    let patch: Record<string, unknown> | undefined = maybePatch;
    // Support both 2-arg (blockId, patch) and 3-arg (pageId, blockId, patch) call patterns
    if (patch === undefined && typeof blockIdOrPatch === 'object') {
      patch = blockIdOrPatch;
      blockId = pageIdOrBlockId;
      targetPageId = null;
    }
    if (!blockId || !patch) return;
    commitPages((prevPages) => {
      let patchedBlock: Block | null = null;
      let resolvedPageId: string | null = targetPageId;
      for (const p of prevPages) {
        if (targetPageId && p.id !== targetPageId) continue;
        const b = p.blocks?.find(b => b.id === blockId);
        if (b) { patchedBlock = b; resolvedPageId = p.id; break; }
      }
      if (!resolvedPageId || !patchedBlock) return prevPages;
      const syncedGroupId = (patchedBlock as unknown as { syncedGroupId?: string })?.syncedGroupId;
      return prevPages.map((page) => {
        if (page.id !== resolvedPageId && !syncedGroupId) return page;
        if (page.id === resolvedPageId) {
          const patchedBlocks = (page.blocks || []).map((block) =>
            block.id === blockId ? { ...block, ...patch } : block
          );
          return {
            ...page,
            updatedAt: now(),
            blocks: stampBlockAttribution(page.blocks, patchedBlocks)
          };
        }
        // Propagate patch to mirror synced blocks in other pages
        if (syncedGroupId) {
          const hasMirror = (page.blocks || []).some(b => b.syncedGroupId === syncedGroupId);
          if (hasMirror) {
            const mirroredBlocks = (page.blocks || []).map((block) =>
              block.syncedGroupId === syncedGroupId && block.id !== blockId
                ? { ...block, ...patch }
                : block
            );
            return {
              ...page,
              updatedAt: now(),
              blocks: stampBlockAttribution(page.blocks, mirroredBlocks)
            };
          }
        }
        return page;
      });
    });
  }, [commitPages, now, stampBlockAttribution]);

  const renamePage = (pageId: string) => {
    setActiveId(pageId);
    setAppView("page");
    setRenameFocusId(pageId);
  };

  const removeFromRecents = (pageId: string) => {
    updatePage(pageId, { hiddenFromRecents: true });
    showToast("Removed from Recents");
  };

  const toggleOffline = (pageId: string) => {
    const page = pages.find((p) => p.id === pageId);
    if (!page) return;
    updatePage(pageId, { offline: !page.offline });
    showToast(page.offline ? "Removed from offline" : "Available offline");
  };

  useEffect(() => {
    if (!activeId) return;
    setCollapsedPages((prev) => {
      let changed = false;
      const next = new Set(prev);
      let cursor = pages.find((p) => p.id === activeId);
      while (cursor?.parentId) {
        if (next.has(cursor.parentId)) { next.delete(cursor.parentId); changed = true; }
        cursor = pages.find((p) => p.id === cursor.parentId);
      }
      return changed ? next : prev;
    });
  }, [activeId, pages]);

  const copyPageLink = async (pageId: string) => {
    const targetPage = pages.find((p) => p.id === pageId) || (activePage?.id === pageId ? activePage : null);
    const linkAccess = (targetPage as { linkAccess?: PageLinkAccess } | null)?.linkAccess ?? "restricted";
    const slug = slugifyWorkspaceName(workspaceName);
    // Always the real web origin: inside the desktop shell `location.origin`
    // is `tauri.localhost`, which nobody else can open.
    const url = buildPageLink(slug, pageId);

    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {}
    }

    if (!copied) {
      try {
        const textArea = document.createElement("textarea");
        textArea.value = url;
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        copied = document.execCommand("copy");
        document.body.removeChild(textArea);
      } catch {}
    }

    if (!copied) {
      showToast("Could not copy link");
      return;
    }
    showToast(
      linkAccess === "fork"
        ? "Link copied — anyone with it can take their own copy"
        : linkAccess === "view"
          ? "Link copied — anyone with it can view"
          : "Link copied — others will need to request access",
    );
  };



  const addBlockAfter = (blockId: string, type: string = "text", text: string = "") => {
    if (!activePage?.blocks) return;
    const index = activePage.blocks.findIndex((b) => b.id === blockId);
    if (index < 0) return;
    const block = blockFor(type, text);
    updateBlocks([...activePage.blocks.slice(0, index + 1), block, ...activePage.blocks.slice(index + 1)]);
  };

  const deleteBlock = (blockId: string) => {
    if (!activePage?.blocks) return;
    updateBlocks(activePage.blocks.filter((b) => b.id !== blockId));
  };

  const duplicateBlock = (blockId: string) => {
    if (!activePage?.blocks) return;
    const index = activePage.blocks.findIndex((b) => b.id === blockId);
    if (index < 0) return;
    const copy = JSON.parse(JSON.stringify(activePage.blocks[index]));
    copy.id = uid();
    updateBlocks([...activePage.blocks.slice(0, index + 1), copy, ...activePage.blocks.slice(index + 1)]);
  };

  const moveBlock = (blockId: string, dir: number) => {
    if (!activePage?.blocks) return;
    const blocks = [...activePage.blocks];
    const i = blocks.findIndex((b) => b.id === blockId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= blocks.length) return;
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
    updateBlocks(blocks);
  };

  const handleToggleSidebar = useCallback(() => setSidebarOpen(prev => !prev), []);
  useEffect(() => {
    const onToggleSidebar = () => handleToggleSidebar();
    window.addEventListener("noska:toggle-sidebar", onToggleSidebar);
    return () => window.removeEventListener("noska:toggle-sidebar", onToggleSidebar);
  }, [handleToggleSidebar]);
  const handleNewPage = useCallback((template?: string) => addPage(template || "blank"), [addPage]);
  const handleTrashPage = useCallback((id: string) => updatePage(id, { trashed: true }), [updatePage]);
  const handleTabNewPage = useCallback((template?: string) => {
    const newId = addPage(template || "blank");
    if (newId) setRenameFocusId(newId);
  }, [addPage, setRenameFocusId]);

  if (bootstrapError) {
    return (
      <div role="alert" className="flex h-full items-center justify-center bg-[var(--bg)] text-[var(--text)]">
        <div className="flex max-w-sm flex-col items-center gap-3 p-6 text-center">
          <h1 className="text-lg font-medium">Unable to load your pages</h1>
          <p className="text-sm text-[var(--muted)]">Your workspace could not be loaded safely. Your existing pages have not been replaced. Please retry.</p>
          <button
            type="button"
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm text-white"
            onClick={() => {
              setLoading(true);
              setBootstrapError(false);
              setBootstrapRetry(value => value + 1);
            }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (loading && !(isDesktop() && !desktopIdentity && !TEST_MODE && !ticketPending)) {
    const stallHint =
      clerkStallSecs >= 6 && !clerkLoadedRaw && !isDesktop() && !isMobile()
        ? import.meta.env.DEV || window.location.protocol === "http:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
          ? "Still loading — the sign-in service isn't responding. Local dev must run via https://app.noska.me:5173: the production sign-in key rejects localhost and plain-http origins."
          : "Still loading — the sign-in service is taking longer than expected. Please check your connection or refresh the page."
        : undefined;
    if (!isSignedIn || location.pathname === "/login") {
      return <AuthRouteLoader hint={stallHint} />;
    }
    return (
      <>
        <WorkspaceShellSkeleton fullScreen />
        {stallHint && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-sm rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-center text-xs text-[var(--muted)] shadow-sm">
            {stallHint}
          </div>
        )}
      </>
    );
  }
  if (appFlowState === "workspace" && !activePage && !isMobile()) {
    // Real dead-end bug, fixed: `activePage` falls back through
    // `pages.find(!trashed) || pages[0]`, so it's only ever falsy when
    // `pages` is genuinely empty (not merely "all trashed" — a trashed
    // page is still found by id and stays active). An empty `pages` array
    // is reachable in production (e.g. a failed/partial load, or
    // `purgeExpiredTrash` clearing out a page whose 30-day window lapsed
    // while it was still the active page). This branch previously rendered
    // a static message with no sidebar and no buttons; Ctrl+N doesn't
    // reliably reach the app's keydown handler here (some browsers
    // intercept it as "new window" before it bubbles), and even when it
    // did fire, openNewPage()'s NewPageOverlay was mounted further down
    // the tree past this early return, so nothing ever appeared. Since
    // `pages` being empty means `trashPages` is empty too, there's nothing
    // to recover here — the fix is just a working "New page" button.
    return (
      <div className="flex h-full items-center justify-center bg-[var(--bg)] text-[var(--muted)]">
        <div className="flex flex-col items-center gap-3">
          <FileText className="h-9 w-9 text-[var(--muted)]" />
          <span className="text-sm">No pages yet. Create one to get started.</span>
          <button
            onClick={openNewPage}
            className="mt-1 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--accent)] text-white hover:opacity-90 transition"
          >
            New page
          </button>
        </div>
        {newPageOpen && newPageDraft && (
          <NewPageOverlay
            page={newPageDraft}
            onClose={() => finishNewPage("close")}
            onPagePatch={(patch) => setNewPageDraft((prev) => (prev ? { ...prev, ...patch } : prev))}
            onShare={() => setShareOpen(true)}
            onFavorite={() => setNewPageDraft((prev) => (prev ? { ...prev, favorite: !prev.favorite } : prev))}
            onMore={() => handleOpenSettings("General")}
            onAction={finishNewPage}
            onToast={showToast}
          />
        )}
      </div>
    );
  }
  const currentIndex = Math.max(0, visiblePages.findIndex((p) => p.id === activeId));
  const selectByOffset = (offset: number) => {
    if (!visiblePages.length) return;
    const next = visiblePages[Math.min(Math.max(currentIndex + offset, 0), visiblePages.length - 1)];
    if (next) {
      setActiveId(next.id);
      setAppView("page");
    }
  };
  selectByOffsetRef.current = selectByOffset;
  const viewMeta = {
    home: ["Home", "Home"],
    calendar: ["Calendar", "Calendar"],
    inbox: ["Inbox", "Inbox"],
    library: ["LayoutGrid", "Library"],
    tasks: ["CheckSquare", "My Tasks"],
    marketplace: ["Store", "Marketplace"],
    support: ["Ticket", "Support Tickets"],
    chats: ["MessageSquare", "Chats"],
    meetings: ["Video", "Meetings"],
    meetingNote: ["Sparkles", "AI meeting note"],
    shared: ["Users", "Shared"],
    teamspace: ["Home", workspaceName]
  };
  const topPage = appView === "page" ? activePage : { ...activePage, icon: viewMeta[appView]?.[0] || "Pin", title: viewMeta[appView]?.[1] || activePage.title };

  const handleOpenSettings = (tab?: string) => {
    setSettingsInitialTab(tab || "General");
    setSettingsOpen(true);
  };

  // ── Mobile (iOS/Android native shell) ────────────────────────────────────
  // The mobile app renders a dedicated touch-first UI (bottom navigation,
  // sheets, safe areas) while sharing EVERY piece of state and every handler
  // defined above — one business layer across web, desktop and mobile.
  // Platform specifics (auth handoff, deep links, notifications, storage)
  // resolve through src/platform adapters, not duplicated logic.
  if (isMobile()) {
    const mobileController: MobileAppController = {
      visiblePages,
      trashPages: visibleTrashPages,
      sharedPages,
      pendingInvites,
      activeId,
      activePage,
      workspaceName,
      saveState,
      theme,
      dark,
      currentUserId,
      currentUsername,
      currentUserEmail,
      currentUserAvatar,
      ghostWriterEnabled,
      renameFocusId,
      appView,
      stackedPageIds,
      selectPage: (id) => handlePageSelect(id),
      selectView: (view) => handleViewSelect(view),
      newPage: addPage,
      updatePage,
      trashPage: handleTrashPage,
      restorePage: restorePageSubtree,
      deleteForever: deletePageSubtreeForever,
      duplicatePage,
      toggleOffline,
      copyPageLink: (id) => { void copyPageLink(id); },
      renameFocus: renamePage,
      removeRecent: removeFromRecents,
      unlockPage: handleUnlockPage,
      patchBlockByPage: (pageId, blockId, patch) => handleBlockPatchByPage(pageId, blockId, patch),
      createSubpage: createSubpageAtBlock,
      addInside: addPageInside,
      acceptInvite: handleAcceptInvite,
      declineInvite: handleDeclineInvite,
      logout: () => { void handleLogout(); },
      setTheme: setThemeWithTransition,
      updateWorkspaceName: (name) => {
        setWorkspaceName(name);
        if (currentUserId) {
          saveSetting("workspaceName", name).catch(() => {});
        }
      },
      showToast,
      openSettings: (tab) => {
        setSettingsInitialTab(tab || "General");
        setSettingsOpen(true);
      },
      toolContext,
      editorProps: {
        pages: visiblePages,
        sharedPages,
        currentUserId,
        renameFocusId,
        onRenameFocusDone: () => setRenameFocusId(null),
        onPagePatch: (pId, patch) => updatePage(pId, patch),
        onUpdatePage: updatePage,
        onAddBlock: (pId, blockId, type, text) => {
          const p = pages.find((page) => page.id === pId);
          if (!p?.blocks) return;
          const index = p.blocks.findIndex((b) => b.id === blockId);
          if (index < 0) return;
          const block = blockFor(type, text);
          updatePage(pId, {
            blocks: [...p.blocks.slice(0, index + 1), block, ...p.blocks.slice(index + 1)]
          });
        },
        onDeleteBlock: (pId, blockId) => {
          const p = pages.find((page) => page.id === pId);
          if (!p?.blocks) return;
          updatePage(pId, { blocks: p.blocks.filter((b) => b.id !== blockId) });
        },
        onDuplicateBlock: (pId, blockId) => {
          const p = pages.find((page) => page.id === pId);
          if (!p?.blocks) return;
          const index = p.blocks.findIndex((b) => b.id === blockId);
          if (index < 0) return;
          const copy = JSON.parse(JSON.stringify(p.blocks[index]));
          copy.id = uid();
          updatePage(pId, {
            blocks: [...p.blocks.slice(0, index + 1), copy, ...p.blocks.slice(index + 1)]
          });
        },
        onMoveBlock: (pId, blockId, dir) => {
          const p = pages.find((page) => page.id === pId);
          if (!p?.blocks) return;
          const blocks = [...p.blocks];
          const i = blocks.findIndex((b) => b.id === blockId);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= blocks.length) return;
          [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
          updatePage(pId, { blocks });
        },
        onBlocks: (pId, blocks) => updatePage(pId, { blocks }),
        onAskAI: openRightPanel,
        onFocusBlock: (block) => setFocusedBlock(block),
        onReadingModePage: (p) => setReadingPage(p),
        onUnlockPage: handleUnlockPage,
        onDeletePage: (id) => { if (guardLocked()) return; commitPages(pages.filter((p) => p.id !== id)); },
        onToast: showToast,
        onVoiceCapture: () => setVoiceOpen(true),
        ghostWriterEnabled,
        apiKey,
        aiProvider,
        nvidiaKey,
        onCreateSubpage: createSubpageAtBlock,
        onTrashPage: handleTrashPage,
        onNewPage: (template) => addPage(template),
        onImportPages: (drafts) => {
          if (guardLocked()) return;
          if (!drafts?.length) return;
          const fresh: Page[] = drafts.map((d) => ensurePageEntity({
            id: uid(),
            title: (d.title || "Untitled").slice(0, 120),
            icon: d.icon || "FileText",
            cover: null,
            parentId: null,
            content: [],
            favorite: false,
            trashed: false,
            tags: Array.isArray(d.tags) ? d.tags : [],
            updatedAt: now(),
            lineage: [{
              action: "created" as const,
              timestamp: now(),
              detail: d.sourceFile ? `Imported from ${d.sourceFile}` : "Imported into Noska",
            }],
            blocks: Array.isArray(d.blocks) && d.blocks.length ? d.blocks : [{ id: uid(), type: "text", text: "" }],
          }) as unknown as Page);
          for (const p of fresh) p.workspaceId = activeWorkspaceId || null;
          commitPages(normalizePageTree([...fresh, ...pages]));
          capture("note_created", { creation_method: "import", pages: fresh.length, blocks: fresh.reduce((n, p) => n + (p.blocks?.length || 0), 0) });
          handlePageSelect(fresh[0].id);
          showToast(fresh.length === 1 ? `Imported “${fresh[0].title}”` : `Imported ${fresh.length} pages`);
        },
        locked: activeWorkspaceLocked,
        onMoveToWorkspace: movePageToWorkspace,
      },
      needsUsernameClaim,
      claimUsername: (username) => {
        setCurrentUsername(username);
        setNeedsUsernameClaim(false);
      },
    };

    return (
      <CompanyProvider>
        <TeamProvider>
          <MobileControllerContext.Provider value={mobileController}>
            {loading ? (
              isSignedIn ? (
                <div className="mobile-auth-screen mobile-auth-screen--center" data-testid="mobile-loading">
                  <img src="/logo-256.webp" alt="Noska" className="mobile-auth-logo" style={{ width: 52, height: 52 }} />
                  <div className="mobile-auth-loading">
                    <span className="mobile-spinner" aria-hidden />
                    <p>Loading your workspace…</p>
                  </div>
                </div>
              ) : (
                <LoadingScreen
                  key="mobile-loader"
                  onComplete={() => {
                    // Dev-only auto sign-in: skips the browser handoff in dev
                    // builds so engineers (and emulators) land straight in a
                    // local workspace. Production NEVER bypasses — it goes to
                    // the sign-in screen.
                    if (isMobile() && !isSignedIn && isDevBypassAvailable()) {
                      devSignInLocal("Mobile Tester");
                      setAppFlowState("workspace");
                    } else if (!ticketPending) {
                      setAppFlowState("auth");
                    }
                  }}
                />
              )
            ) : appFlowState === "auth" ? (
              <MobileAuthScreen key="mobile-auth" />
            ) : location.pathname === "/banned" ? (
              <div className="mobile-auth-screen mobile-auth-screen--center">
                <h1 className="mobile-auth-title">Access revoked</h1>
                <p className="mobile-auth-subtitle">Your account has been suspended. Contact the workspace administrator if you believe this is a mistake.</p>
                <div className="mobile-auth-actions">
                  <button type="button" className="mobile-btn mobile-btn--secondary" onClick={() => clerk.signOut()}>Sign out</button>
                </div>
              </div>
            ) : (
              <MobileWorkspaceApp />
            )}
            {settingsOpen && (
              <SettingsModal
                key="mobile-settings"
                initialTab={settingsInitialTab}
                workspaceName={workspaceName}
                setWorkspaceName={setWorkspaceName}
                theme={theme}
                setTheme={setThemeWithTransition}
                themeFx={themeFx}
                setThemeFx={setThemeFx}
                apiKey={apiKey}
                setApiKey={setApiKey}
                aiProvider={aiProvider}
                setAIProvider={setAiProvider}
                nvidiaKey={nvidiaKey}
                setNvidiaKey={setNvidiaKey}
                onReplayOnboarding={handleReplayOnboarding}
                onLogout={handleLogout}
                onProfileNameChanged={(name) => {
                  const avatar = realtimeCollab.getUser()?.userAvatar || "👤";
                  realtimeCollab.initUser(currentUserId || "", name, avatar);
                }}
                onProfileAvatarChanged={(avatarUrl) => {
                  setCurrentUserAvatar(avatarUrl);
                  const name = realtimeCollab.getUser()?.userName || "Workspace User";
                  realtimeCollab.initUser(currentUserId || "", name, avatarUrl || "👤");
                }}
                onClose={() => setSettingsOpen(false)}
                ghostWriterEnabled={ghostWriterEnabled}
                setGhostWriterEnabled={setGhostWriterEnabled}
                currentUserId={currentUserId}
                currentUsername={currentUsername}
                currentUserEmail={currentUserEmail}
                onUsernameChanged={setCurrentUsername}
              />
            )}
          </MobileControllerContext.Provider>
        </TeamProvider>
      </CompanyProvider>
    );
  }

  return (
    <NotificationPlatformProvider userId={currentUserId}>
      <NotificationNavigationBridge onPage={(pageId) => handlePageSelect(pageId)} onInbox={() => handleViewSelect("inbox")} onSearch={() => setPaletteOpen(true)} onSpaces={() => handleViewSelect("spaces")} onSettings={() => { setSettingsInitialTab("notifications"); setSettingsOpen(true); }} onError={showToast} />
      <SpacesHubBridge
        pages={pages}
        isSignedIn={Boolean(isSignedIn)}
        userId={currentUserId ?? null}
        workspaceId={activeWorkspaceId ?? null}
        onBlockPatch={handleBlockPatchByPage}
        onUpdatePage={updatePage}
        onAddPage={addPage}
        onCommitPages={commitPages}
        onSelectPage={(pageId) => handlePageSelect(pageId)}
        onSelectView={(view) => handleViewSelect(view)}
      />
      <CompanyProvider>
    <TeamProvider>
    <AnimatePresence mode="wait">
      {showDesktopSetup && (
        <DesktopSetupAnimation
          key="desktop-setup"
          onComplete={handleDesktopSetupComplete}
        />
      )}
      {appFlowState === "loading" && !TEST_MODE && !isSignedIn && !isDesktop() && (
        <LoadingScreen key="loader" onComplete={() => { if (!ticketPending) setAppFlowState("auth"); }} />
      )}
      {appFlowState === "loading" && !TEST_MODE && isSignedIn && (
        <WorkspaceShellSkeleton fullScreen />
      )}
      {appFlowState === "auth" && (
        <LoginGate>
          {isDesktop() ? (
            !desktopIdentity ? <DesktopAuthScreen key="desktop-auth" /> : null
          ) : (
            <AuthPage key="auth" />
          )}
        </LoginGate>
      )}
      {(appFlowState === "onboarding" || appFlowState === "workspace") && location.pathname !== "/banned" && (
        <WaitlistGate enabled={waitlistActive}>
          {appFlowState === "onboarding" && !onboardingOpen && (
            <OnboardingPage
              key="onboarding"
              initialWorkspaceName={workspaceName}
              initialUsername={currentUsername ?? undefined}
              currentUserId={currentUserId ?? undefined}
              onFinalize={handleFinalize}
              onComplete={handleOnboardingComplete}
            />
          )}
          {onboardingOpen && (
            <OnboardingPage
              key="onboarding-overlay"
              overlay
              initialWorkspaceName={workspaceName}
              initialUsername={currentUsername ?? undefined}
              currentUserId={currentUserId ?? undefined}
              onFinalize={handleFinalize}
              onComplete={(data, starterPages) => {
                setOnboardingTransition({
                  workspaceName: data.workspaceName?.trim() || workspaceName || "My Workspace",
                  username: data.username || currentUsername,
                });
                setOnboardingOpen(false);
                handleOnboardingComplete(data, starterPages);
              }}
            />
          )}
          <AnimatePresence>
            {onboardingTransition && (
              <OnboardingTransitionOverlay
                workspaceName={onboardingTransition.workspaceName}
                username={onboardingTransition.username}
                onDone={() => setOnboardingTransition(null)}
              />
            )}
          </AnimatePresence>
          {appFlowState === "workspace" && !onboardingTransition && (
        <motion.div
          key="workspace"
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ type: "spring", stiffness: 180, damping: 24 }}
          className="flex h-full w-full overflow-hidden bg-[var(--bg)] text-[var(--text)]"
        >
          {confetti && <Confetti />}
          <AnimatePresence>
            {toast && <Toast message={toast} onDone={() => setToast("")} />}
          </AnimatePresence>
          <OfflineStatusPill />
          <VoiceFloatingIndicator />
          {needsUsernameClaim && currentUserId && !isMobile() && (
            <ClaimUsernameModal
              userId={currentUserId}
              onDone={(username) => {
                if (username) setCurrentUsername(username);
                setNeedsUsernameClaim(false);
              }}
            />
          )}
          <Sidebar
            open={sidebarOpen}
            pages={visiblePages}
            sharedPages={sharedPages}
            trashCount={visibleTrashPages.length}
            pendingInvitesCount={pendingInvites.length}
            activeId={activeId}
            workspaceName={workspaceName}
            setWorkspaceName={setWorkspaceName}
            onToggle={handleToggleSidebar}
            onSelect={handlePageSelect}
            onNew={handleNewPage}
            onSearch={() => setPaletteOpen(true)}
            onTrash={() => setTrashOpen(true)}
            onSettings={handleOpenSettings}
            onProfile={() => setProfileOpen(true)}
            onAI={openRightPanel}
            onAIFull={startAIChat}
            onHelp={() => setHelpOpen(true)}
            onView={handleViewSelect}
            onPrev={() => selectByOffset(-1)}
            onNext={() => selectByOffset(1)}
            onPatchPage={updatePage}
            onMovePage={movePage}
            onDuplicatePage={duplicatePage}
            onAddInside={addPageInside}
            onRenamePage={renamePage}
            onRemoveFromRecents={removeFromRecents}
            onToggleOffline={toggleOffline}
            onCopyLink={copyPageLink}
            onTrashPage={handleTrashPage}
            collapsedPages={collapsedPages}
            onToggleCollapse={togglePageCollapse}
            onReview={() => setReviewOpen(true)}
            onAPI={() => setApiConsoleOpen(true)}
            theme={theme}
            onThemeChange={setThemeWithTransition}
            appView={appView}
            onShare={() => setShareOpen(true)}
            onToast={showToast}
            onLogout={handleLogout}
            currentUsername={currentUsername}
            currentUserEmail={currentUserEmail}
            currentUserAvatar={currentUserAvatar}
          />
          {!sidebarOpen && appView === "page" && pageMode !== "canvas" && pageMode !== "graph" && (
            <LineNavigationRail
              pages={visiblePages}
              activeId={activeId}
              appView={appView}
              sidebarOpen={sidebarOpen}
              onSelectPage={handlePageSelect}
              onSelectView={handleViewSelect}
            />
          )}
          <main className="relative flex min-w-0 flex-1 flex-col bg-[var(--bg)]">
            <InfoCardBanner hidden={!!releaseNotes} />
            <ReleaseNotesModal notes={releaseNotes} dismiss={dismissReleaseNotes} />
            <WorkspaceTabBar
              pages={visiblePages}
              sharedPages={sharedPages}
              pendingInvites={pendingInvites}
              aiChats={visibleAiChats}
              onNewPage={handleTabNewPage}
              onCopyLink={copyPageLink}
            />
            <div className={`flex-1 flex flex-col min-h-0 pr-3 pb-3 ${!sidebarOpen && !(appView === "page" && pageMode !== "canvas" && pageMode !== "graph") ? "pl-3" : ""}`}>
              <div className="flex-1 flex flex-col min-h-0 relative overflow-hidden rounded-[26px] border-4 border-[var(--sheet-frame)] bg-[var(--surface)] shadow-none">
                {aiOpen ? (
                  <Suspense fallback={null}>
                    <AIPanel
                      open={aiOpen}
                      onClose={() => setAiOpen(false)}
                      page={activePage}
                      pages={visiblePages}
                      apiKey={apiKey}
                      aiProvider={aiProvider}
                      nvidiaKey={nvidiaKey}
                      aiChats={visibleAiChats}
                      activeChatId={activeChatId}
                      onChatsChange={(next) => setAiChats((prev) => mergeAiChats(prev, next))}
                      onActiveChat={setActiveChatId}
                      onNewChat={startAIChat}
                      onSelectChat={(id) => { setActiveChatId(id); setAiOpen(true); }}
                      onDeleteChat={(id) => setAiChats((prev) => prev.filter((c) => c.id !== id))}
                      onRenameChat={(id, name) => setAiChats((prev) => prev.map((c) => c.id === id ? { ...c, name } : c))}
                      onPagePatch={(patch) => updatePage(activePage.id, patch)}
                      onInsert={(blocks) => updateBlocks([...blocks, ...activePage.blocks])}
                      onAppend={(blocks) => updateBlocks([...activePage.blocks, ...blocks])}
                      onReplaceText={(text) => updateBlocks([{ id: uid(), type: "callout", text, meta: { tone: "tip", icon: "✦" } }, ...activePage.blocks])}
                      onSelectPage={(p) => { setAiOpen(false); setActiveId(p.id); }}
                      onToast={showToast}
                      toolContext={toolContext}
                      currentUsername={currentUsername}
                      currentUserEmail={currentUserEmail}
                      currentUserAvatar={currentUserAvatar}
                      currentUserId={currentUserId}
                      locked={activeWorkspaceLocked}
                    />
                  </Suspense>
                ) : (
                  <>
                {appView === "page" && (
                  <Topbar
                page={topPage}
                sidebarOpen={sidebarOpen}
                saveState={saveState}
                onSidebar={() => setSidebarOpen(true)}
                onShare={() => setShareOpen(true)}
                onCopyLink={() => copyPageLink(activePage.id)}
                onAI={openRightPanel}
                onFavorite={() => updatePage(activePage.id, { favorite: !activePage.favorite })}
                onMore={() => handleOpenSettings("General")}
                onQuickActions={() => setPaletteOpen(true)}
                onUndo={undo}
                onRedo={redo}
                canUndo={history.length > 0}
                canRedo={future.length > 0}
                dark={dark}
                onThemeChange={setThemeWithTransition}
                onReadingModeToggle={() => setReadingPage(activePage)}
                pageMode={pageMode}
                onPageModeChange={setPageMode}
                appView={appView}
                onExport={() => setExportOpen(true)}
                onClipper={() => setClipperOpen(true)}
                onLineage={() => setLineageOpen(true)}
                onCollab={() => setCollabOpen(true)}
                onLockPage={() => setEncryptOpen(true)}
                onRemoveEncryption={handleRemoveEncryption}
                onVisibilityChange={(visibility) => updatePage(activePage.id, { visibility })}
                onToggleCalendar={() => updatePage(activePage.id, { inCalendar: !activePage.inCalendar })}
                onFork={activeSharedMatch && activePage.linkAccess === "fork" ? handleForkFromTopbar : undefined}
                forkBusy={forkBusy}
                onToast={showToast}
              />
            )}

            <div className="flex-1 flex flex-col min-h-0 relative overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={appView === "page" ? `workspace-editor-${pageMode}` : appView}
                  initial={{ opacity: 0, y: 8, filter: "blur(3px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -6, filter: "blur(3px)" }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex flex-col min-h-0 overflow-hidden"
                >
                  {appView === "page" ? (
                    pageMode === "canvas" ? (
                      <Suspense fallback={null}><CanvasView
                        page={activePage}
                        onBlockPatch={(blockId, patch) => {
                          if (!activePage?.blocks) return;
                          updatePage(activePage.id, {
                            blocks: activePage.blocks.map((b) => b.id === blockId ? { ...b, ...patch } : b)
                          });
                        }}
                        onAddBlock={(blockId, type = "text", text = "") => {
                          if (!activePage?.blocks) return;
                          const index = activePage.blocks.findIndex((b) => b.id === blockId);
                          if (index < 0) return;
                          const block = blockFor(type, text);
                          updatePage(activePage.id, {
                            blocks: [...activePage.blocks.slice(0, index + 1), block, ...activePage.blocks.slice(index + 1)]
                          });
                        }}
                      /></Suspense>
                    ) : pageMode === "graph" ? (
                      <Suspense fallback={null}><GraphView
                        pages={pages}
                        activeId={activeId}
                        onSelect={handlePageSelect}
                        onUpdatePage={updatePage}
                        onOpenCanvas={() => setPageMode("canvas")}
                      /></Suspense>
                    ) : (
                      <SplitWorkspaceRenderer
                        pages={visiblePages}
                        sharedPages={sharedPages}
                        currentUserId={currentUserId}
                        renameFocusId={renameFocusId}
                        onRenameFocusDone={() => setRenameFocusId(null)}
                        onPagePatch={(pId, patch) => updatePage(pId, patch)}
                        onUpdatePage={updatePage}
                        onAddBlock={(pId, blockId, type, text) => {
                          const p = pages.find((page) => page.id === pId);
                          if (!p?.blocks) return;
                          const index = p.blocks.findIndex((b) => b.id === blockId);
                          if (index < 0) return;
                          const block = blockFor(type, text);
                          updatePage(pId, {
                            blocks: [...p.blocks.slice(0, index + 1), block, ...p.blocks.slice(index + 1)]
                          });
                        }}
                        onDeleteBlock={(pId, blockId) => {
                          const p = pages.find((page) => page.id === pId);
                          if (!p?.blocks) return;
                          updatePage(pId, {
                            blocks: p.blocks.filter((b) => b.id !== blockId)
                          });
                        }}
                        onDuplicateBlock={(pId, blockId) => {
                          const p = pages.find((page) => page.id === pId);
                          if (!p?.blocks) return;
                          const index = p.blocks.findIndex((b) => b.id === blockId);
                          if (index < 0) return;
                          const copy = JSON.parse(JSON.stringify(p.blocks[index]));
                          copy.id = uid();
                          updatePage(pId, {
                            blocks: [...p.blocks.slice(0, index + 1), copy, ...p.blocks.slice(index + 1)]
                          });
                        }}
                        onMoveBlock={(pId, blockId, dir) => {
                          const p = pages.find((page) => page.id === pId);
                          if (!p?.blocks) return;
                          const blocks = [...p.blocks];
                          const i = blocks.findIndex((b) => b.id === blockId);
                          const j = i + dir;
                          if (i < 0 || j < 0 || j >= blocks.length) return;
                          [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
                          updatePage(pId, { blocks });
                        }}
                        onBlocks={(pId, blocks) => updatePage(pId, { blocks })}
                        onAskAI={openRightPanel}
                        onFocusBlock={(block) => setFocusedBlock(block)}
                        onReadingModePage={(p) => setReadingPage(p)}
                        onUnlockPage={handleUnlockPage}
                        onDeletePage={(id) => { if (guardLocked()) return; commitPages(pages.filter((p) => p.id !== id)); }}
                        onToast={showToast}
                        onVoiceCapture={() => setVoiceOpen(true)}
                        ghostWriterEnabled={ghostWriterEnabled}
                        apiKey={apiKey}
                        aiProvider={aiProvider}
                        nvidiaKey={nvidiaKey}
                        onCreateSubpage={(pId, afterBlockId, title) =>
                          createSubpageAtBlock(pId, afterBlockId, title)
                        }
                        onTrashPage={handleTrashPage}
                        onNewPage={(template) => addPage(template)}
                        locked={activeWorkspaceLocked}
                        onMoveToWorkspace={movePageToWorkspace}
                      />
                    )
                  ) : (
                    <Suspense fallback={<HomeDashboardSkeleton />}>
                    <WorkspaceView
                      view={appView}
                      pages={visiblePages}
                      currentUserId={currentUserId}
                      sharedPages={sharedPages}
                      pendingInvites={pendingInvites}
                      onAcceptInvite={handleAcceptInvite}
                      onDeclineInvite={handleDeclineInvite}
                      workspaceName={workspaceName}
                      activeWorkspaceId={activeWorkspaceId}
                      aiChats={visibleAiChats}
                      onSelect={handlePageSelect}
                      onNew={(template) => template === "blank" ? openNewPage() : addPage(template)}
                      onAI={openRightPanel}
                      onOpenChat={openAIChat}
                      onBlockPatch={handleBlockPatchByPage}
                      onReview={() => setReviewOpen(true)}
                      onToast={showToast}
                      apiKey={apiKey}
                      aiProvider={aiProvider}
                      nvidiaKey={nvidiaKey}
                      onDuplicate={(page) => {
                        const copy = JSON.parse(JSON.stringify(page));
                        copy.id = uid();
                        copy.title = `${page.title || "Untitled"} copy`;
                        copy.favorite = false;
                        copy.updatedAt = now();
                        copy.blocks = (copy.blocks || []).map((b) => ({ ...b, id: uid() }));
                        commitPages([copy, ...pages]);
                        setActiveId(copy.id);
                      }}
                      onView={(view) => setAppView(view)}
                      toolContext={toolContext}
                    />
                    </Suspense>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
                  </>
                )}
              </div>
            </div>
          </main>
          {newPageOpen && newPageDraft && (
            <Suspense fallback={null}>
            <NewPageOverlay
              page={newPageDraft}
              onClose={() => finishNewPage("close")}
              onPagePatch={(patch) => setNewPageDraft((prev) => (prev ? { ...prev, ...patch } : prev))}
              onShare={() => setShareOpen(true)}
              onFavorite={() => updatePage(activePage.id, { favorite: !activePage.favorite })}
              onMore={() => handleOpenSettings("General")}
              onAction={finishNewPage}
              onToast={showToast}
            />
            </Suspense>
          )}
          <Suspense fallback={null}><AIRightPanel
            open={aiRightOpen}
            onClose={() => setAiRightOpen(false)}
            onSelectPage={(p) => setActiveId(p.id)}
            page={activePage}
            pages={visiblePages}
            appView={appView}
            pageMode={pageMode}
            openPanePages={openPanePages}
            apiKey={apiKey}
            aiProvider={aiProvider}
            nvidiaKey={nvidiaKey}
            aiChats={visibleAiChats}
            activeChatId={activeChatId}
            onChatsChange={(next) => setAiChats((prev) => mergeAiChats(prev, next))}
            onActiveChat={setActiveChatId}
            onNewChat={openRightPanel}
            onSelectChat={(id) => { setActiveChatId(id); setAiRightOpen(true); }}
            onDeleteChat={(id) => setAiChats((prev) => prev.filter((c) => c.id !== id))}
            onRenameChat={(id, name) => setAiChats((prev) => prev.map((c) => c.id === id ? { ...c, name } : c))}
            onPagePatch={(patch) => updatePage(activePage.id, patch)}
            onInsert={(blocks) => updateBlocks([...blocks, ...activePage.blocks])}
            onAppend={(blocks) => updateBlocks([...activePage.blocks, ...blocks])}
            onReplaceText={(text) => updateBlocks([{ id: uid(), type: "callout", text, meta: { tone: "tip", icon: "✦" } }, ...activePage.blocks])}
            onToast={showToast}
            toolContext={toolContext}
            seedPrompt={aiSeedPrompt}
            onSeedConsumed={() => setAiSeedPrompt(null)}
            locked={activeWorkspaceLocked}
          /></Suspense>
          <AnimatePresence>
            {paletteOpen && (
              // IMPORTANT — do not "fix" by adding `open={paletteOpen}` here.
              // This call site never passes `open`, so CommandPalette.jsx's
              // own `{open && (...)}` render guard keeps this specific
              // instance invisible even while mounted — which is exactly
              // what currently prevents a second, broken command palette
              // from appearing on top of Editor.tsx's real one.
              // Editor.tsx (rendered inside StackedColumn, mounted for
              // every open page in doc view) renders its OWN CommandPalette
              // instance with a correctly-populated `context` prop, and
              // registers its own separate Ctrl+K listener
              // (`setCommandPaletteOpen`). Both this App.tsx handler and
              // Editor.tsx's handler are plain `window.addEventListener`
              // listeners with no stopPropagation, so a single Ctrl+K press
              // sets BOTH `paletteOpen` (here) and `commandPaletteOpen`
              // (Editor.tsx) to true at once. Today, only Editor.tsx's
              // instance actually becomes visible (this one stays invisible
              // for the missing-`open` reason above) — so despite two
              // parallel, semi-duplicated command-palette implementations
              // existing, the user only ever sees one, working, palette.
              // Passing `open` here would make BOTH visible simultaneously,
              // stacked on top of each other — a regression, not a fix.
              // See CommandPalette.jsx's own note for the deeper `context`
              // prop-shape mismatch on this specific call site, which is
              // the reason this instance would show empty search results
              // even if it were made visible.
              <CommandPalette
                key="app-command-palette"
                // Deliberately `undefined`, not `paletteOpen` — see the
                // long comment above. This keeps this instance invisible
                // (matching current real behavior) while still
                // type-checking against CommandPalette.jsx's required
                // `open` prop.
                open={undefined}
                pages={visiblePages}
                query={query}
                setQuery={setQuery}
                onClose={() => setPaletteOpen(false)}
                onSelect={handlePageSelect}
                onNew={(template) => template === "blank" ? openNewPage() : addPage(template)}
                onTheme={() => setThemeWithTransition(dark ? "light" : "dark")}
                onTrash={() => setTrashOpen(true)}
                onExport={() => setExportOpen(true)}
                onClipper={() => setClipperOpen(true)}
                onVoice={() => setVoiceOpen(true)}
                onReview={() => setReviewOpen(true)}
onLineage={() => setLineageOpen(true)}
                onAPI={() => setApiConsoleOpen(true)}
                onSettings={handleOpenSettings}
                onCollab={() => { setPaletteOpen(false); setCollabOpen(true); }}
                onToast={showToast}
              />
            )}
            {settingsOpen && (
              <SettingsModal
                key="app-settings"
                initialTab={settingsInitialTab}
                workspaceName={workspaceName}
                setWorkspaceName={setWorkspaceName}
                theme={theme}
                setTheme={setThemeWithTransition}
                themeFx={themeFx}
                setThemeFx={setThemeFx}
                apiKey={apiKey}
                setApiKey={setApiKey}
                aiProvider={aiProvider}
                setAIProvider={setAiProvider}
                nvidiaKey={nvidiaKey}
                setNvidiaKey={setNvidiaKey}
                onReplayOnboarding={handleReplayOnboarding}
                onLogout={handleLogout}
                onProfileNameChanged={(name) => {
                  const avatar = realtimeCollab.getUser()?.userAvatar || "👤";
                  realtimeCollab.initUser(currentUserId || "", name, avatar);
                }}
                onProfileAvatarChanged={(avatarUrl) => {
                  setCurrentUserAvatar(avatarUrl);
                  const name = realtimeCollab.getUser()?.userName || "Workspace User";
                  realtimeCollab.initUser(currentUserId || "", name, avatarUrl || "👤");
                }}
                onClose={() => setSettingsOpen(false)}
                ghostWriterEnabled={ghostWriterEnabled}
                setGhostWriterEnabled={setGhostWriterEnabled}
                currentUserId={currentUserId}
                currentUsername={currentUsername}
                currentUserEmail={currentUserEmail}
                onUsernameChanged={setCurrentUsername}
              />
            )}
            {profileOpen && (
            <Suspense fallback={null}>
            <ProfileModal
              key="app-profile"
              open={profileOpen}
              onClose={() => setProfileOpen(false)}
              currentUserId={currentUserId}
              currentUsername={currentUsername}
              currentUserEmail={currentUserEmail}
              onNameChanged={(name) => {
                const avatar = realtimeCollab.getUser()?.userAvatar || "👤";
                realtimeCollab.initUser(currentUserId || "", name, avatar);
              }}
              onAvatarChanged={(avatarUrl) => {
                setCurrentUserAvatar(avatarUrl);
                const name = realtimeCollab.getUser()?.userName || "Workspace User";
                realtimeCollab.initUser(currentUserId || "", name, avatarUrl || "👤");
              }}
              onToast={showToast}
            />
            </Suspense>
            )}
            {trashOpen && <Suspense fallback={null}><TrashModal key="app-trash" pages={visibleTrashPages} onClose={() => setTrashOpen(false)} onRestore={restorePageSubtree} onDelete={deletePageSubtreeForever} /></Suspense>}
            {pendingSharedPageId && (
              <PageAccessGate
                key={`page-gate-${pendingSharedPageId}`}
                pageId={pendingSharedPageId}
                currentUserId={currentUserId}
                workspaceId={activeWorkspaceId}
                onGranted={adoptGrantedPage}
                onClose={() => {
                  gateDismissedRef.current.add(pendingSharedPageId);
                  setPendingSharedPageId(null);
                }}
              />
            )}
            {shareOpen && (
              <Suspense fallback={null}>
              <ShareModal
                key="app-share"
                page={activePage}
                onClose={() => setShareOpen(false)}
                onToast={showToast}
                onVisibilityChange={(pageId, visibility) => updatePage(pageId, { visibility })}
                currentUserId={currentUserId}
                currentUsername={currentUsername}
                workspaceSlug={slugifyWorkspaceName(workspaceName)}
                locked={activeWorkspaceLocked}
              />
              </Suspense>
            )}
            {helpOpen && <Suspense fallback={null}><HelpModal key="app-help" onClose={() => setHelpOpen(false)} /></Suspense>}
            
            {/* Phase 3-5 Feature Modals */}
            <Suspense fallback={null}>
              {exportOpen && (
                <ExportPanel
                  page={activePage}
                  pages={pages}
                  onClose={() => setExportOpen(false)}
                  onToast={showToast}
                />
              )}
              {clipperOpen && (
                <WebClipper
                  onClose={() => setClipperOpen(false)}
                  onAppendBlocks={(blocks) => updateBlocks([...activePage.blocks, ...blocks], { allowLocked: true })}
                  apiKey={apiKey}
                  aiProvider={aiProvider}
                  nvidiaKey={nvidiaKey}
                  onToast={showToast}
                  pageTitle={activePage?.title}
                />
              )}
              {voiceOpen && (
                <NoskaVoiceHub initialShowSettings={voiceSettingsRequested} onClose={() => { setVoiceOpen(false); setVoiceSettingsRequested(false); }} />
              )}
              {voiceAgentPrompt && (
                <VoiceAgentPrompt
                  providerName={voiceAgentPrompt.providerName}
                  onClose={() => setVoiceAgentPrompt(null)}
                  onOpenSettings={() => { setSettingsInitialTab("Noska AI"); setSettingsOpen(true); setVoiceAgentPrompt(null); }}
                  onSave={(key) => {
                    aiManager.setProviderConfig(voiceAgentPrompt.providerId, { apiKey: key, enabled: true });
                    aiManager.setActiveProvider(voiceAgentPrompt.providerId);
                    setAiProvider(voiceAgentPrompt.providerId);
                    setVoiceAgentPrompt(null);
                    showToast(`${voiceAgentPrompt.providerName} is ready`);
                  }}
                />
              )}
              {reviewOpen && (
                <SpacedRepetition
                  pages={pages}
                  onBlockPatch={handleBlockPatchByPage}
                  onClose={() => setReviewOpen(false)}
                  onToast={showToast}
                />
              )}
              {lineageOpen && (
                <NoteLineage
                  page={activePage}
                  pages={pages}
                  onClose={() => setLineageOpen(false)}
                />
              )}
              {collabOpen && (
                <CoThinking
                  page={activePage}
                  onBlockPatch={handleBlockPatchByPage}
                  onClose={() => setCollabOpen(false)}
                  onToast={showToast}
                />
              )}
              {encryptOpen && (
                <LockPageModal
                  pageTitle={activePage.title}
                  onLock={async (passphrase) => {
                    await handleLockPage(activePage.id, passphrase);
                  }}
                  onClose={() => setEncryptOpen(false)}
                  onToast={showToast}
                />
              )}
              {apiConsoleOpen && (
                <ApiConsole
                  pages={pages}
                  activePageId={activeId}
                  currentUserId={currentUserId}
                  onClose={() => setApiConsoleOpen(false)}
                  onToast={showToast}
                />
              )}
              {isVoiceControlV2Enabled() && (
                <VoiceCommandHUD
                  runtimeContext={{
                    channel: "voice",
                    userId: currentUserId ?? null,
                    workspaceId: activeWorkspaceId,
                    isWorkspaceLocked: activeWorkspaceLocked,
                    onToast: showToast,
                  }}
                />
              )}
            </Suspense>
            {dialogState.open && (
              <Suspense fallback={null}>
              <CustomDialog
                key="app-dialog"
                open={dialogState.open}
                type={dialogState.type}
                title={dialogState.title}
                placeholder={dialogState.placeholder}
                defaultValue={dialogState.defaultValue}
                onClose={() => {
                  dialogState.resolve(null);
                  setDialogState((prev) => ({ ...prev, open: false }));
                }}
                onConfirm={(val) => {
                  dialogState.resolve(val);
                  setDialogState((prev) => ({ ...prev, open: false }));
                }}
              />
              </Suspense>
            )}
          </AnimatePresence>
          {focusedBlock && (
            <Suspense fallback={null}>
            <FocusZoom
              block={focusedBlock}
              onClose={() => setFocusedBlock(null)}
              onPatch={(patch) => {
                updateBlock(focusedBlock.id, patch);
                setFocusedBlock((prev) => ({ ...prev, ...patch }));
              }}
            />
            </Suspense>
          )}
          {readingPage && (
            <Suspense fallback={null}>
            <ReadingMode
              page={readingPage}
              pages={visiblePages}
              onClose={() => setReadingPage(null)}
              onSelectPage={(id) => {
                const target = pages.find((p) => p.id === id);
                if (target) {
                  setReadingPage(target);
                  setActiveId(id);
                }
              }}
              onPagePatch={(id, patch) => {
                updatePage(id, patch);
                setReadingPage((prev) => prev && prev.id === id ? { ...prev, ...patch } : prev);
              }}
            />
            </Suspense>
          )}
        </motion.div>
      )}
          {appFlowState === "workspace" && !onboardingTransition && !onboardingOpen && workspaceRows.length === 0 && (
            <CreateFirstWorkspaceGate
              onCreated={async (row) => {
                await refreshWorkspaceRows();
                setActiveWorkspaceId(row.id);
                setWorkspaceName(row.name);
              }}
              onOpenGuidedSetup={() => setOnboardingOpen(true)}
            />
          )}
        </WaitlistGate>
      )}
      {location.pathname === "/banned" && (
        <motion.div
          key="banned"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed inset-0 flex items-center justify-center bg-[#0a0a0a] z-50"
        >
          <div className="w-full max-w-md text-center p-4">
            <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-red-950/50">
              <svg className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
              </svg>
            </div>
            <h1 className="mb-3 text-2xl font-bold text-white">Access Revoked</h1>
            <p className="mb-2 text-zinc-400">
              Your account has been suspended. You no longer have access to this workspace.
            </p>
            <p className="mb-8 text-sm text-zinc-500">
              If you believe this is a mistake, please contact the workspace administrator.
            </p>
            <button
              onClick={() => clerk.signOut()}
              className="rounded-lg bg-zinc-800 px-6 py-2.5 text-sm text-zinc-300 transition-colors hover:bg-zinc-700"
            >
              Sign out
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
    </TeamProvider>
    </CompanyProvider>
    </NotificationPlatformProvider>
  );
}

function ensureThemeTransitionStyles(css) {
  let style = document.getElementById("theme-transition-styles");
  if (!style) {
    style = document.createElement("style");
    style.id = "theme-transition-styles";
    document.head.appendChild(style);
  }
  style.textContent = css;
}

function createThemeAnimation(variant, start = "center", blur = false, url = "") {
  const blurStart = blur ? "filter: blur(8px);" : "";
  const blurMid = blur ? "50% { filter: blur(4px); }" : "";
  const blurEnd = blur ? "filter: blur(0px);" : "";
  const blurNew = blur ? "filter: blur(2px);" : "";

  if (variant === "gif") {
    return {
      css: `
        ::view-transition-group(root) { animation-timing-function: var(--expo-in); }
        ::view-transition-new(root) {
          mask: url('${url}') center / 0 no-repeat;
          animation: theme-gif-scale 3s;
        }
        ::view-transition-old(root),
        .dark::view-transition-old(root) {
          animation: theme-gif-scale 3s;
        }
        @keyframes theme-gif-scale {
          0% { mask-size: 0; }
          10% { mask-size: 50vmax; }
          90% { mask-size: 50vmax; }
          100% { mask-size: 2000vmax; }
        }
      `
    };
  }

  if (variant === "rectangle") {
    const clip = rectangleClip(start);
    return {
      css: `
        ::view-transition-group(root) {
          animation-duration: 0.7s;
          animation-timing-function: var(--expo-out);
        }
        ::view-transition-new(root) {
          animation-name: theme-rect-reveal;
          ${blurNew}
        }
        ::view-transition-old(root),
        .dark::view-transition-old(root) {
          animation: none;
          z-index: -1;
        }
        @keyframes theme-rect-reveal {
          from { clip-path: ${clip.from}; ${blurStart} }
          ${blurMid}
          to { clip-path: ${clip.to}; ${blurEnd} }
        }
      `
    };
  }

  if (variant === "polygon") {
    const clip = polygonClip(start);
    return {
      css: `
        ::view-transition-group(root) {
          animation-duration: 0.7s;
          animation-timing-function: var(--expo-out);
        }
        ::view-transition-new(root) {
          animation-name: theme-poly-reveal;
          ${blurNew}
        }
        ::view-transition-old(root),
        .dark::view-transition-old(root) {
          animation: none;
          z-index: -1;
        }
        @keyframes theme-poly-reveal {
          from { clip-path: ${clip.from}; ${blurStart} }
          ${blurMid}
          to { clip-path: ${clip.to}; ${blurEnd} }
        }
      `
    };
  }

  const position = circlePosition(start);
  const duration = variant === "circle-blur" ? "1s" : start === "center" ? "0.7s" : "1s";
  const radius = start === "center" ? "100%" : "150%";
  const filter = variant === "circle-blur" ? "filter: blur(2px);" : blurNew;
  return {
    css: `
      ::view-transition-group(root) {
        animation-duration: ${duration};
        animation-timing-function: var(--expo-out);
      }
      ::view-transition-new(root) {
        animation-name: theme-circle-reveal;
        ${filter}
      }
      ::view-transition-old(root),
      .dark::view-transition-old(root) {
        animation: none;
        z-index: -1;
      }
      @keyframes theme-circle-reveal {
        from { clip-path: circle(0% at ${position}); ${variant === "circle-blur" ? "filter: blur(8px);" : blurStart} }
        ${variant === "circle-blur" || blur ? "50% { filter: blur(4px); }" : ""}
        to { clip-path: circle(${radius} at ${position}); filter: blur(0px); }
      }
    `
  };
}

function rectangleClip(start) {
  const options = {
    "bottom-up": { from: "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" },
    "top-down": { from: "polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" },
    "left-right": { from: "polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" },
    "right-left": { from: "polygon(100% 0%, 100% 0%, 100% 100%, 100% 100%)", to: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)" }
  };
  return options[start] || options["bottom-up"];
}

function polygonClip(start) {
  if (start === "top-right") {
    return {
      from: "polygon(150% -71%, 250% 71%, 250% 71%, 150% -71%)",
      to: "polygon(150% -71%, 250% 71%, 50% 171%, -71% 50%)"
    };
  }
  return {
    from: "polygon(50% -71%, -50% 71%, -50% 71%, 50% -71%)",
    to: "polygon(50% -71%, -50% 71%, 50% 171%, 171% 50%)"
  };
}

function circlePosition(start) {
  const positions = {
    "top-left": "0% 0%",
    "top-right": "100% 0%",
    "bottom-left": "0% 100%",
    "bottom-right": "100% 100%",
    "top-center": "50% 0%",
    "bottom-center": "50% 100%",
    center: "50% 50%"
  };
  return positions[start] || "50% 50%";
}

export default App;
