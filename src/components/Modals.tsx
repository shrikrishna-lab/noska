import React, { useState, useMemo, useCallback, useEffect } from "react";
import type { ChangeEvent } from "react";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import { HelpCenterModal } from "./HelpCenterModal";
import { FloatingPortal } from "./ui/FloatingPortal";
import RolePicker, { roleHint, type AccessLevel } from "./share/RolePicker";
import { MotionInput, SPRING_PRESETS } from "../features/motion/MotionSystem";
import { isDesktop } from "../lib/desktop/platform";
import { checkForUpdate, type AppUpdate } from "../lib/desktop/updater";
import { APP_CURRENT_VERSION } from "../lib/versionService";
import { useTheme } from "../contexts/ThemeContext";
import {
  buildStudioThemeFromBrief,
  checkModeCompatibility,
  removeStoredTheme,
  resolveThemeList,
  saveStoredTheme,
} from "../lib/themeStudio";
import { ThemeStudioLayers } from "./ThemeStudioLayers";
import { loadDesignSettings, saveDesignSettings, type DesignSettings } from "../lib/designSkill";
import {
  HOME_GREETING_STORAGE_KEYS,
  loadHomeGreetingSetting,
  saveHomeGreetingSetting,
  type HomeGreetingSetting,
} from "../lib/homeGreeting";
import { MINI_AGENTS_STORAGE_KEY } from "./ai/ThemesModal";
import {
  Bot,
  Settings,
  Sparkles,
  HardDrive,
  UserRound,
  X,
  Search,
  GripHorizontal,
  Trash2,
  ArchiveRestore,
  Lock,
  ChevronDown,
  CircleHelp,
  Link2,
  Globe,
  Check,
  Loader2,
  Palette,
  Camera,
  MapPin,
  Mail,
  Pencil,
  Save,
  RotateCcw,
  Copy,
  CheckCircle2,
  Share2,
  Bookmark,
  Code2,
  Mic,
  Cloud,
  RotateCw,
  Keyboard,
  CreditCard,
  Plug,
  PanelRight,
  Layout,
  LayoutGrid,
  type LucideIcon,
  ChevronRight,
  FolderTree,
  Layers
} from "lucide-react";
const WorkspacesSettingsTab = React.lazy(() => import("./workspaces/WorkspacesSettingsTab").then(m => ({ default: m.WorkspacesSettingsTab })));
import { Modal, ModalHeader, IconButton, Field } from "./ui";
import { DeleteButton } from "./ui/delete-button";
import { RestoreButton } from "./ui/restore-button";
const CustomProviders = React.lazy(() => import("./settings/CustomProviders"));
const IntegrationsSettings = React.lazy(() => import("./settings/IntegrationsSettings"));
const NotchySettings = React.lazy(() => import("./settings/NotchySettings"));
const ConnectionsSettings = React.lazy(() => import("./settings/ConnectionsSettings"));
const VoiceCustomizationSettings = React.lazy(() => import("./settings/VoiceCustomizationSettings"));
const NoskaAISettings = React.lazy(() => import("./settings/NoskaAISettings"));
const ShortcutsSettings = React.lazy(() => import("./ShortcutsSettings"));
const BillingPromotionalTab = React.lazy(() => import("./settings/BillingPromotionalTab").then(m => ({ default: m.BillingPromotionalTab })));
// Widgets moved to Space (Home); keep deep-link redirect instead of Settings tab.
import NotificationSettings from "../features/notifications/Settings";
const SidebarCustomizer = React.lazy(() => import("./customization/SidebarCustomizer"));
import { PageIcon } from "./PageIcon";
import { UserAvatar } from "./UserAvatar";
const ApiKeysManager = React.lazy(() => import("../features/api/ApiKeysManager"));
import { aiManager } from "../ai/AIManager";
import { getProviderList, testProviderConnection } from "../ai/providers";
import { modelCatalogService } from "../ai/ModelCatalogService";
import { getAgentList } from "../ai/agents";
import {
  PROFILE_CARD_GRADIENTS_BY_CATEGORY,
  getProfileCardGradient,
  setProfileCardGradient,
  type ProfileCardGradient,
} from "../lib/profileCardGradient";
import {
  sendPageInvite, sendPageInviteByEmail, fetchSentPageInvites, withdrawPageInvite, type PageInviteRole,
  isUsernameAvailable, isValidUsernameFormat, normalizeUsername, setUsername,
  fetchUserProfile, updateUserProfile, detectLocationFromIp,
  uploadImage, ensureImagesBucket, searchUsersByUsername, preloadUserDirectory, searchUsersInMemory, type UserSearchResult
} from "../lib/supabaseService";
import type { Page } from "../lib/supabaseService";
import { buildPageLink } from "../lib/share/origin";
import {
  fetchIncomingAccessRequests,
  fetchPageCollaborators,
  respondToAccessRequest,
  revokeCollaborator,
  setPageLinkAccess,
  updateCollaboratorRole,
  type AccessRequest,
  type LinkAccess,
  type PageCollaborator,
  type ShareRole,
} from "../lib/share/access";
import {
  fetchPageApproval,
  requestPageApproval,
  setPageReviewers,
  type ApprovalState,
} from "../lib/share/approval";
import type { Tables } from "../../types/supabase";
import {
  getImportedIcons,
  addImportedIcon,
  removeImportedIcon,
  getImportedCategories,
  type ImportedIcon
} from "../registry/icons/IconRegistry";
import { pickImageFile } from "../lib/filePicker";


// `window.realtimeCollab` is declared as `unknown` in vite-env.d.ts
// (deliberately, to avoid a circular type dependency — see that file's
// comment) — narrow it at each read site, matching the established
// pattern in src/features/collab/CoThinking.tsx / src/components/PageInspector.tsx.
interface RealtimeCollabLike {
  getUser?: () => { userId?: string; userName?: string } | undefined;
}

/** Theme-transition effect settings — mirrors the shape of the `themeFx`
 * state literal initialized in src/App.tsx (variant/start/blur/gifType/gifUrl). */
interface ThemeFx {
  variant: string;
  start: string;
  blur: boolean;
  gifType: string;
  gifUrl: string;
}

function HomeGreetingSelector() {
  const [val, setVal] = useState<HomeGreetingSetting>(() => loadHomeGreetingSetting());
  const options: Array<{ id: HomeGreetingSetting; label: string }> = [
    { id: "personalized", label: "Personalized" },
    { id: "simple", label: "Simple" },
    { id: "off", label: "Off" },
  ];
  return (
    <div className="flex items-center gap-1 p-1 rounded-xl bg-[#ede8df]">
      {options.map((opt) => {
        const isSelected = val === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              setVal(opt.id);
              saveHomeGreetingSetting(opt.id);
            }}
            className={`relative px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer select-none ${
              isSelected ? "text-[#1c1b18] bg-white shadow-xs" : "text-[#706c64] hover:text-[#1c1b18]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface SettingsModalProps {
  initialTab?: string;
  workspaceName: string;
  setWorkspaceName: (name: string) => void;
  theme: string;
  setTheme: (theme: string) => void;
  themeFx: ThemeFx;
  setThemeFx: (fx: ThemeFx) => void;
  apiKey: string;
  setApiKey: (key: string) => void;
  aiProvider: string;
  setAIProvider: (provider: string) => void;
  nvidiaKey: string;
  setNvidiaKey: (key: string) => void;
  onReplayOnboarding?: () => void;
  onLogout?: () => void;
  onProfileNameChanged?: (name: string) => void;
  onProfileAvatarChanged?: (avatarUrl: string | null) => void;
  onClose: () => void;
  ghostWriterEnabled: boolean;
  setGhostWriterEnabled: (enabled: boolean) => void;
  /** Real signed-in identity, sourced from App.tsx's actual auth session
   * / user_profiles row — used by the Account tab instead of the
   * previous fake "Full Name"/"Email Address" fields that only wrote to
   * local component state and were silently lost on reload. */
  currentUserId?: string | null;
  currentUsername?: string | null;
  currentUserEmail?: string | null;
  /** Called after a successful real username change (setUsername), so
   * App.tsx's currentUsername state (and everywhere that reads it —
   * ShareModal, block attribution, etc.) stays in sync. */
  onUsernameChanged?: (username: string) => void;
}

export function SettingsModal({
  initialTab = "General",
  workspaceName,
  setWorkspaceName,
  theme,
  setTheme,
  themeFx,
  setThemeFx,
  apiKey,
  setApiKey,
  aiProvider,
  setAIProvider,
  nvidiaKey,
  setNvidiaKey,
  onReplayOnboarding,
  onLogout,
  onProfileNameChanged,
  onProfileAvatarChanged,
  onClose,
  ghostWriterEnabled,
  setGhostWriterEnabled,
  currentUserId,
  currentUsername,
  currentUserEmail,
  onUsernameChanged
}: SettingsModalProps) {
  const getUserName = () => (window.realtimeCollab as RealtimeCollabLike | undefined)?.getUser?.()?.userName || 'Workspace User';
  const [{ aiTheme }, { resetAiTheme }] = useTheme();
  const [tab, setTab] = useState(initialTab);
  const [updateState, setUpdateState] = useState<"idle" | "checking" | "available" | "up-to-date" | "installing" | "error">("idle");
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdate | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const displayName = getUserName();
  const displayEmail = currentUserEmail || (window.realtimeCollab as RealtimeCollabLike | undefined)?.getUser?.()?.userId || 'user@workspace';

  React.useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);

  // Real, measured local-storage usage for the Offline tab — replaces
  // the previous hardcoded "342 KB used of 50 MB" literal with an actual
  // byte count computed from localStorage's real contents.
  const [storageBytes, setStorageBytes] = useState(0);
  const computeStorageBytes = React.useCallback(() => {
    let bytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        bytes += key.length + (localStorage.getItem(key)?.length || 0);
      }
    } catch {}
    setStorageBytes(bytes);
  }, []);
  React.useEffect(() => { computeStorageBytes(); }, [computeStorageBytes]);

  // Real username-change flow for the Account tab (mirrors
  // UsernameStep.tsx's debounced availability-check pattern) — replaces
  // the previous fake "Full Name"/"Email Address" fields whose "Save
  // Profile" button never called any Supabase write.
  const [usernameDraft, setUsernameDraft] = useState(currentUsername || "");
  const [usernameCheckState, setUsernameCheckState] = useState<"idle" | "checking" | "available" | "taken" | "invalid" | "unchanged">("unchanged");
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [savingUsername, setSavingUsername] = useState(false);
  const usernameDebounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const usernameRequestIdRef = React.useRef(0);

  React.useEffect(() => {
    const value = usernameDraft.trim();
    if (usernameDebounceRef.current) clearTimeout(usernameDebounceRef.current);

    if (!value || value === currentUsername) {
      setUsernameCheckState("unchanged");
      setUsernameError(null);
      return;
    }
    if (!isValidUsernameFormat(value)) {
      setUsernameCheckState("invalid");
      setUsernameError("3-20 characters: lowercase letters, numbers, or underscores, starting with a letter.");
      return;
    }

    setUsernameCheckState("checking");
    setUsernameError(null);
    const requestId = ++usernameRequestIdRef.current;
    usernameDebounceRef.current = setTimeout(async () => {
      try {
        const available = await isUsernameAvailable(value, currentUserId || undefined);
        if (usernameRequestIdRef.current !== requestId) return;
        setUsernameCheckState(available ? "available" : "taken");
        if (!available) setUsernameError("That username is already taken.");
      } catch {
        if (usernameRequestIdRef.current !== requestId) return;
        setUsernameCheckState("idle");
        setUsernameError("Couldn't check availability — check your connection and try again.");
      }
    }, 400);

    return () => { if (usernameDebounceRef.current) clearTimeout(usernameDebounceRef.current); };
  }, [usernameDraft, currentUserId, currentUsername]);

  const handleSaveUsername = async () => {
    if (usernameCheckState !== "available" || !currentUserId) return;
    setSavingUsername(true);
    try {
      await setUsername(currentUserId, usernameDraft);
      const normalized = normalizeUsername(usernameDraft);
      onUsernameChanged?.(normalized);
      setUsernameCheckState("unchanged");
      setSaveStatus(`Username changed to @${normalized}`);
      setTimeout(() => setSaveStatus(""), 2500);
    } catch (e) {
      setUsernameError(e instanceof Error ? e.message : "Couldn't save username. Try again.");
    } finally {
      setSavingUsername(false);
    }
  };

  const [saveStatus, setSaveStatus] = useState("");

  // Automatically dismiss toast notifications after 3 seconds
  React.useEffect(() => {
    if (!saveStatus) return;
    const timer = setTimeout(() => {
      setSaveStatus("");
    }, 3000);
    return () => clearTimeout(timer);
  }, [saveStatus]);

  // Listen to global noska:toast custom events dispatched from cards
  React.useEffect(() => {
    const handleToastEvent = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        setSaveStatus(customEvent.detail);
      }
    };
    window.addEventListener("noska:toast", handleToastEvent);
    return () => window.removeEventListener("noska:toast", handleToastEvent);
  }, []);

  // ── Profile card preview + inline edit (My Profile tab) ─────────────
  const [profileMode, setProfileMode] = useState<"card" | "edit">("card");
  const [pUserName, setPUserName] = useState("");
  const [pBio, setPBio] = useState("");
  const [pAvatarUrl, setPAvatarUrl] = useState<string | null>(null);
  const [pAvatarLocal, setPAvatarLocal] = useState<string | null>(null);
  const [pAvatarFile, setPAvatarFile] = useState<File | null>(null);
  const [pCountry, setPCountry] = useState("");
  const [pState, setPState] = useState("");
  const [pCity, setPCity] = useState("");
  const [pPostalCode, setPPostalCode] = useState("");
  const [pSaving, setPSaving] = useState(false);
  const [pSaved, setPSaved] = useState(false);
  const [pDetecting, setPDetecting] = useState(false);
  const [pUploading, setPUploading] = useState(false);
  const [pLoaded, setPLoaded] = useState(false);
  const [pCopiedShare, setPCopiedShare] = useState(false);
  const [pCopiedEmail, setPCopiedEmail] = useState(false);
  const [pBookmarked, setPBookmarked] = useState(false);

  const loadProfileForSettings = React.useCallback(async () => {
    if (!currentUserId) return;
    setPLoaded(false);
    setPSaved(false);
    try {
      const profile = await fetchUserProfile(currentUserId);
      if (profile) {
        setPUserName(profile.user_name || "");
        setPBio(profile.bio || "");
        setPAvatarUrl(profile.avatar_url || null);
        setPAvatarLocal(null);
        setPAvatarFile(null);
        setPCountry(profile.country || "");
        setPState(profile.state || "");
        setPCity(profile.city || "");
        setPPostalCode(profile.postal_code || "");
      }
    } catch {}
    setPLoaded(true);
  }, [currentUserId]);

  React.useEffect(() => {
    if (tab === "Profile") {
      setProfileMode("card");
      loadProfileForSettings();
    }
  }, [tab, loadProfileForSettings]);

  const pickProfileAvatar = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSaveStatus("Please choose an image file.");
      setTimeout(() => setSaveStatus(""), 2500);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setSaveStatus("Image must be under 2 MB.");
      setTimeout(() => setSaveStatus(""), 2500);
      return;
    }
    setPAvatarFile(file);
    setPAvatarLocal(URL.createObjectURL(file));
  };

  const uploadProfileAvatar = async (): Promise<string | null> => {
    if (!pAvatarFile) return pAvatarUrl;
    try {
      setPUploading(true);
      await ensureImagesBucket();
      const url = await uploadImage(pAvatarFile, currentUserId);
      setPAvatarUrl(url);
      setPAvatarLocal(null);
      setPAvatarFile(null);
      return url;
    } catch {
      setSaveStatus("Avatar upload failed — try again.");
      setTimeout(() => setSaveStatus(""), 2500);
      return pAvatarUrl;
    } finally {
      setPUploading(false);
    }
  };

  const detectProfileLocation = async () => {
    if (!currentUserId) return;
    setPDetecting(true);
    try {
      const loc = await detectLocationFromIp();
      if (loc) {
        if (loc.country) setPCountry(loc.country);
        if (loc.state) setPState(loc.state);
        if (loc.city) setPCity(loc.city);
        if (loc.postalCode) setPPostalCode(loc.postalCode);
        setSaveStatus("Location detected from IP.");
        setTimeout(() => setSaveStatus(""), 2500);
      } else {
        setSaveStatus("Couldn't detect location.");
        setTimeout(() => setSaveStatus(""), 2500);
      }
    } catch {
      setSaveStatus("Couldn't detect location.");
      setTimeout(() => setSaveStatus(""), 2500);
    } finally {
      setPDetecting(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!currentUserId) return;
    setPSaving(true);
    try {
      const finalAvatar = await uploadProfileAvatar();
      const patch: Record<string, unknown> = {};
      const trimmedName = pUserName.trim();
      if (trimmedName) patch.userName = trimmedName;
      if (finalAvatar !== null) patch.avatarUrl = finalAvatar;
      if (pBio !== undefined) patch.bio = pBio.trim() || null;
      patch.country = pCountry.trim() || null;
      patch.state = pState.trim() || null;
      patch.city = pCity.trim() || null;
      patch.postalCode = pPostalCode.trim() || null;
      await updateUserProfile(currentUserId, patch);
      if (trimmedName) onProfileNameChanged?.(trimmedName);
      if (finalAvatar !== null) onProfileAvatarChanged?.(finalAvatar);
      setPSaved(true);
      setSaveStatus("Profile saved!");
      setTimeout(() => {
        setSaveStatus("");
        setPSaved(false);
        setProfileMode("card");
      }, 1200);
    } catch (e) {
      setSaveStatus(e instanceof Error ? e.message : "Couldn't save profile. Try again.");
      setTimeout(() => setSaveStatus(""), 2500);
    } finally {
      setPSaving(false);
    }
  };

  const pDisplayName = pUserName.trim() || (currentUsername ? `@${currentUsername}` : "Workspace User");
  const pDisplayUsername = currentUsername ? `@${currentUsername}` : "@username";
  const pLocationString = [pCity, pState, pCountry].filter(Boolean).join(", ") || "Location not set";

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const updateFx = (patch: Partial<ThemeFx>) => setThemeFx({ ...themeFx, ...patch });

  // Dead code, preserved as-is: chooseGif is defined but never invoked
  // anywhere in this component (no call site references it) — same
  // untouched-quirk handling as everywhere else in this migration.
  const chooseGif = (gifType: string) => {
    const urls: Record<string, string> = {
      "1": "https://media.giphy.com/media/KBbr4hHl9DSahKvInO/giphy.gif?cid=790b76112m5eeeydoe7et0cr3j3ekb1erunxozyshuhxx2vl&ep=v1_stickers_search&rid=giphy.gif&ct=s",
      "2": "https://media.giphy.com/media/5PncuvcXbBuIZcSiQo/giphy.gif?cid=ecf05e47j7vdjtytp3fu84rslaivdun4zvfhej6wlvl6qqsz&ep=v1_stickers_search&rid=giphy.gif&ct=s",
      "3": "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExZ3JwcXdzcHd5MW92NWprZXVpcTBtNXM5cG9obWh0N3I4NzFpaDE3byZlcD12MV9zdGlja2Vyc19zZWFyY2gmY3Q9cw/WgsVx6C4N8tjy/giphy.gif"
    };
    updateFx({ gifType, gifUrl: urls[gifType] || themeFx.gifUrl });
  };
  // Referenced only to keep the migration behavior-identical (avoids an
  // "unused variable" lint signal changing observable behavior); the
  // dead code itself is preserved untouched above, per the migration's
  // "don't fix pre-existing quirks" rule.
  void chooseGif;

  const starts =
    themeFx.variant === "rectangle"
      ? ["bottom-up", "top-down", "left-right", "right-left"]
      : themeFx.variant === "polygon"
      ? ["top-left", "top-right"]
      : ["center", "top-left", "top-right", "bottom-left", "bottom-right", "top-center", "bottom-center"];

  return (
    <FloatingPortal onClose={onClose}>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[9999] pointer-events-auto bg-black/50 p-5 backdrop-blur-[6px] flex items-center justify-center"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 8 }}
        transition={SPRING_PRESETS.soft}
        className={`relative flex h-[min(calc(100vh-40px),720px)] ${tab === "Profile" || tab === "Billing" || tab === "Sidebar" || tab === "Customization" || tab === "Integrations" || tab === "Connections" || tab === "Widgets" ? "w-[1200px]" : "w-[980px]"} max-w-[calc(100vw-32px)] overflow-hidden rounded-3xl border border-[#e8e4db] bg-white shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3)] transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          aria-label="Close settings"
          className="absolute right-5 top-5 z-30 grid h-8 w-8 place-items-center rounded-xl bg-[#ede8df] text-[#706c64] hover:bg-[#e4ded3] hover:text-[#1c1b18] transition cursor-pointer"
        >
          <X size={16} />
        </button>
        {/* Left Wispr Flow Clean Sidebar */}
        <aside className="w-[230px] shrink-0 border-r border-[#e8e4db] bg-[#f8f6f0] p-4 flex flex-col justify-between overflow-y-auto scrollbar-none select-none">
          <div className="space-y-5">
            <div>
              <div className="mb-2 text-[11px] font-bold tracking-wider text-[#8c887f] uppercase px-3">
                Settings
              </div>
              <div className="space-y-0.5">
                {[
                  { id: "General", label: "General", icon: Settings },
                  { id: "Design", label: "Design", icon: Sparkles },
                  { id: "Workspaces", label: "Workspaces", icon: Layers },
                  { id: "Notifications", label: "Notifications", icon: Mail },
                  // Widgets moved to Space
                  { id: "Shortcuts", label: "Shortcuts", icon: Keyboard },
                  { id: "Voice & Dictation", label: "Voice & Dictation", icon: Mic },
                  { id: "Noska AI", label: "Noska AI", icon: Sparkles },
                  { id: "Notchy", label: "Notchy", icon: PanelRight },
                  { id: "Integrations", label: "Integrations", icon: Plug },
                  { id: "Developer", label: "Developer", icon: Code2 },
                  { id: "Offline", label: "Offline", icon: HardDrive },
                ].map((item) => (
                  <SettingsNavItem
                    key={item.id}
                    icon={item.icon}
                    label={item.label}
                    active={tab === item.id}
                    onClick={() => setTab(item.id)}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-[11px] font-bold tracking-wider text-[#8c887f] uppercase px-3">
                Account
              </div>
              <div className="space-y-0.5">
                <SettingsNavItem icon={UserRound} label="My Profile" active={tab === "Profile"} onClick={() => setTab("Profile")} />
                <SettingsNavItem icon={Bot} label={displayName || "Account"} active={tab === "Account"} onClick={() => setTab("Account")} />
                <SettingsNavItem icon={Palette} label="Customization" active={tab === "Customization" || tab === "Sidebar"} onClick={() => setTab("Customization")} />
              </div>
            </div>

            <div>
              <div className="mb-2 text-[11px] font-bold tracking-wider text-[#8c887f] uppercase px-3">
                Plans & Rewards
              </div>
              <div className="space-y-0.5">
                <SettingsNavItem
                  icon={CreditCard}
                  label="Billing & Promotional"
                  active={tab === "Billing"}
                  onClick={() => setTab("Billing")}
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#e8e4db] flex items-center justify-between text-[11px] font-semibold text-[#8c887f] px-2">
            <span>Noska</span>
            <Cloud size={13} />
          </div>
        </aside>
        
        <main className="relative min-w-0 flex-1 overflow-y-auto p-10 scrollbar-thin bg-white text-[#1c1b18]">
          {/* Floating Toast Notification at bottom-center with auto-dismiss and close (x) button */}
          <AnimatePresence>
            {saveStatus && (
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14, scale: 0.94 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => setSaveStatus("")}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1c1b18] text-white text-xs px-4 py-2 rounded-full shadow-2xl font-semibold flex items-center gap-2 border border-white/10 cursor-pointer select-none whitespace-nowrap active:scale-95 group"
                title="Click to dismiss"
              >
                <span>{saveStatus}</span>
                <span className="w-4 h-4 rounded-full flex items-center justify-center text-white/50 group-hover:text-white hover:bg-white/10 text-[10px] ml-1 transition">
                  ✕
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 10, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, filter: "blur(3px)" }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="min-h-full"
            >
              <React.Suspense fallback={<div className="py-12 text-center text-xs text-[#8c887f]">Loading...</div>}>
              {tab === "Notifications" && <NotificationSettings />}
              {tab === "Widgets" && (
                <div className="py-12 text-center space-y-3">
                  <p className="text-sm font-semibold text-neutral-900 dark:text-white">Widgets moved to your Space</p>
                  <p className="text-xs text-neutral-500">Manage, add, and configure widgets directly from Home.</p>
                  <button
                    onClick={() => {
                      onClose();
                      window.dispatchEvent(new CustomEvent("noska:open-widget-picker"));
                      window.dispatchEvent(new CustomEvent("noska:toast", { detail: "Widgets moved here — manage them from your Space." }));
                    }}
                    className="rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 px-4 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    Open Space Widget Picker
                  </button>
                </div>
              )}

              {tab === "Billing" && (
                <BillingPromotionalTab
                  currentUsername={currentUsername}
                  onToast={(msg) => {
                    setSaveStatus(msg);
                    setTimeout(() => setSaveStatus(""), 3200);
                  }}
                />
              )}

          {tab === "Account" && (
            <div className="max-w-2xl space-y-6 text-[#1c1b18] pb-16 font-sans">
              {/* Title */}
              <div className="pt-1">
                <h1 className="text-[32px] font-normal tracking-tight font-serif text-[#1c1b18]">
                  Account
                </h1>
                <p className="text-xs text-[#706c64] mt-1">
                  Manage your personal user profile, account credentials, and session security.
                </p>
              </div>

              {/* Account Details Card */}
              <div className="rounded-2xl bg-[#f8f6f0] p-6 shadow-sm divide-y divide-[#e8e4db]">
                {/* Name */}
                <div className="py-4 first:pt-0">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-[#1c1b18]">Display Name</div>
                      <div className="text-xs text-[#706c64] mt-0.5">{displayName || "Anonymous User"}</div>
                    </div>
                  </div>
                </div>

                {/* Email */}
                <div className="py-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-[#1c1b18]">Email Address</div>
                      <div className="text-xs text-[#706c64] mt-0.5">{displayEmail || "No email connected"}</div>
                    </div>
                  </div>
                </div>

                {/* Username */}
                <div className="py-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-[#1c1b18]">Username</div>
                      <div className="text-xs text-[#706c64] mt-0.5">
                        {currentUsername ? `@${currentUsername}` : "@username"}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#8c887f] bg-[#ede8df] px-2.5 py-1 rounded-lg">
                      Read-only
                    </span>
                  </div>
                </div>

                {/* Log Out */}
                <div className="py-4 last:pb-0">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-rose-700">Sign Out</div>
                      <div className="text-xs text-[#706c64] mt-0.5">End your current authenticated workspace session.</div>
                    </div>
                    <button
                      onClick={() => { onLogout?.(); onClose?.(); }}
                      className="px-4 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition cursor-pointer border border-rose-200"
                    >
                      Log out
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {(tab === "Integrations" || tab === "Connections") && (
            <div className="w-full max-w-5xl space-y-6 pb-16 font-sans">
              <div className="pt-1">
                <div className="flex items-center gap-2.5">
                  <h1 className="text-[28px] font-normal tracking-tight font-serif text-[#1c1b18] dark:text-white">
                    Integrations & Ecosystems
                  </h1>
                  <span className="rounded-full bg-[#ede8df] dark:bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#78716c] dark:text-white/70 border border-[#e3ded4] dark:border-white/10">
                    Ecosystem-First
                  </span>
                </div>
                <p className="text-xs text-[#706c64] dark:text-white/60 mt-1">
                  Connect your entire workspace suite once (Google Workspace, Microsoft 365, Atlassian, GitHub) and granularly manage child services and tools for AI agents.
                </p>
              </div>
              <IntegrationsSettings onToast={(msg) => setSaveStatus(msg)} />
            </div>
          )}

          {tab === "Notchy" && (
            <div className="w-full max-w-full">
              <NotchySettings />
            </div>
          )}

          {tab === "Developer" && (
            <div className="max-w-2xl space-y-6 pb-16 font-sans">
              <div className="pt-1">
                <h1 className="text-[28px] font-normal tracking-tight font-serif text-[#1c1b18] dark:text-white">
                  Developer & API Keys
                </h1>
                <p className="text-xs text-[#706c64] dark:text-white/60 mt-1">
                  Manage API keys and developer access for custom scripts and integrations.
                </p>
              </div>
              <ApiKeysManager userId={currentUserId} onToast={(msg) => setSaveStatus(msg)} />
            </div>
          )}

          {tab === "Shortcuts" && (
            <ShortcutsSettings />
          )}

          {tab === "Profile" && (
            <div className="flex h-full gap-10">
              {/* Left: live profile card preview (mirrors ProfileModal card) */}
              <div className="w-[360px] sm:w-[380px] shrink-0 p-3.5 rounded-[44px] bg-[#f8f6f0] border border-[#e8e4db] shadow-inner flex items-center justify-center">
                <div
                  className="relative w-full rounded-[36px] overflow-hidden p-6 sm:p-7 flex flex-col justify-between backdrop-blur-2xl text-[#111827] border border-white/90 shadow-[0_25px_60px_-12px_rgba(0,170,230,0.3),0_0_0_1px_rgba(255,255,255,0.7),inset_0_1px_2px_rgba(255,255,255,1)] min-h-[480px]"
                  style={{ background: getProfileCardGradient().background }}
                >
                  <div className="pointer-events-none absolute -bottom-20 left-0 right-0 h-44"
                    style={{ backgroundImage: `linear-gradient(to top, ${getProfileCardGradient().glow}, rgba(255,255,255,0) 100%)` }}
                  />

                  {/* Top Bar: Share Profile + Close (mirrors real card) */}
                  <div className="relative flex items-center justify-end w-full gap-2 mb-1">
                    <button
                      type="button"
                      onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/@${currentUsername || "user"}`).then(() => { setPCopiedShare(true); setSaveStatus("Profile link copied!"); setTimeout(() => { setPCopiedShare(false); setSaveStatus(""); }, 2000); }).catch(() => {}); }}
                      className="grid h-10 w-10 place-items-center rounded-full bg-white/70 hover:bg-white text-[#1e293b] border border-black/[0.04] shadow-sm hover:shadow transition cursor-pointer"
                      title="Share profile"
                    >
                      {pCopiedShare ? (
                        <Check size={16} className="text-emerald-600" />
                      ) : (
                        <Share2 size={16} className="text-slate-700" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="grid h-10 w-10 place-items-center rounded-full bg-black/5 hover:bg-black/10 text-slate-600 transition cursor-pointer"
                      title="Close"
                    >
                      <X size={15} />
                    </button>
                  </div>

                  {/* Avatar (click to change — mirrors ProfileModal) */}
                  <div className="relative mt-2 mb-3 flex items-start">
                    <div
                      className="group relative cursor-pointer"
                      onClick={(e) => { e.stopPropagation(); pickImageFile(pickProfileAvatar); }}
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); pickProfileAvatar(e.dataTransfer.files?.[0] || null); }}
                      title="Change photo — click or drag & drop"
                    >
                      <div
                        className="relative h-[92px] w-[92px] rounded-full ring-4 ring-white/95 shadow-[0_8px_20px_rgba(0,140,220,0.2)] overflow-hidden grid place-items-center text-4xl"
                        style={{ background: getProfileCardGradient().background }}
                      >
                        {pAvatarLocal ? (
                          <img src={pAvatarLocal} alt="Avatar preview" className="h-full w-full object-cover" />
                        ) : pAvatarUrl ? (
                          <img src={pAvatarUrl} alt="Avatar" className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-4xl text-white">👤</span>
                        )}
                        {pUploading && (
                          <div className="absolute inset-0 bg-black/50 grid place-items-center">
                            <Loader2 size={22} className="animate-spin text-white" />
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); e.preventDefault(); pickImageFile(pickProfileAvatar); }}
                        className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full bg-white text-slate-700 border border-slate-200/80 shadow-[0_2px_6px_rgba(0,0,0,0.12)] hover:bg-slate-50 transition cursor-pointer"
                        title="Change photo"
                      >
                        <Camera size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Name & Handle */}
                  <div className="relative space-y-0.5 mb-3">
                    <h3 className="text-[23px] font-bold tracking-tight text-[#0f172a] leading-tight">{pDisplayName}</h3>
                    <p className="text-[14px] font-medium text-[#64748b]">{pDisplayUsername}</p>
                  </div>

                  {/* Bio */}
                  {pBio ? (
                    <div className="relative mb-3.5 px-3.5 py-2 rounded-2xl bg-white/50 backdrop-blur-sm border border-white/80 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
                      <p className="text-[12.5px] text-[#334155] leading-relaxed line-clamp-3">"{pBio}"</p>
                    </div>
                  ) : null}

                  {/* Details: Email & Location */}
                  <div className="relative rounded-2xl bg-white/60 backdrop-blur-md p-3.5 mb-5 border border-white/90 shadow-[0_2px_6px_rgba(0,0,0,0.03)] space-y-2.5">
                    <div
                      onClick={async () => {
                        if (currentUserEmail) {
                          await navigator.clipboard.writeText(currentUserEmail);
                          setPCopiedEmail(true);
                          setSaveStatus("Email copied to clipboard!");
                          setTimeout(() => { setPCopiedEmail(false); setSaveStatus(""); }, 2000);
                        }
                      }}
                      className="flex items-center gap-2.5 text-[12.5px] text-[#334155] hover:text-[#0f172a] transition cursor-pointer"
                      title="Click to copy email"
                    >
                      <div className="h-6 w-6 rounded-full bg-sky-100/80 grid place-items-center shrink-0">
                        <Mail size={13} style={{ color: getProfileCardGradient().accent }} />
                      </div>
                      <span className="truncate flex-1 font-medium">{currentUserEmail || "No email"}</span>
                      {pCopiedEmail ? <Check size={14} className="text-emerald-600 shrink-0" /> : <Copy size={13} className="text-[#94a3b8] shrink-0" />}
                    </div>
                    <div className="flex items-center gap-2.5 text-[12.5px] text-[#334155]">
                      <div className="h-6 w-6 rounded-full bg-cyan-100/80 text-[#0891b2] grid place-items-center shrink-0">
                        <MapPin size={13} />
                      </div>
                      <span className="truncate font-medium">{pLocationString}</span>
                    </div>
                  </div>

                  {/* Bottom Action Row (mirrors real card) */}
                  <div className="relative flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const input = document.getElementById("pDisplayNameInput");
                        input?.scrollIntoView({ behavior: "smooth", block: "center" });
                        input?.focus();
                      }}
                      className="flex-1 h-[52px] rounded-full font-semibold text-[14.5px] text-[#0f172a] bg-gradient-to-r from-[#d0f3f8] via-[#bfeef6] to-[#a8e6f2] active:scale-[0.98] border border-[#9ee4ef] shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_4px_16px_rgba(0,180,225,0.22)] flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Pencil size={16} style={{ color: getProfileCardGradient().accent }} />
                      <span>Edit Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPBookmarked((v) => !v);
                        const msg = pBookmarked ? "Removed from favorites" : "Profile pinned to favorites";
                        setSaveStatus(msg);
                        setTimeout(() => setSaveStatus(""), 2500);
                      }}
                      className={`h-[52px] w-[52px] shrink-0 rounded-full border shadow-[inset_0_1px_1px_rgba(255,255,255,1),0_4px_12px_rgba(0,0,0,0.04)] grid place-items-center transition cursor-pointer ${
                        pBookmarked
                          ? "bg-[#0f172a] text-white border-transparent shadow-md"
                          : "bg-white/85 hover:bg-white text-[#1e293b] border-black/[0.05]"
                      }`}
                      title={pBookmarked ? "Remove bookmark" : "Bookmark profile"}
                    >
                      <Bookmark size={19} className={pBookmarked ? "fill-current text-white" : ""} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: edit form + save */}
              <div className="flex-1 min-w-0 max-w-xl space-y-6 text-[#1c1b18] font-sans">
                <div>
                  <h1 className="text-[32px] font-normal tracking-tight font-serif text-[#1c1b18]">
                    My Profile
                  </h1>
                  <p className="text-xs text-[#706c64] mt-1">Preview updates live as you edit.</p>
                </div>

                {/* Form Card */}
                <div className="rounded-2xl bg-[#f8f6f0] p-6 shadow-sm divide-y divide-[#e8e4db] space-y-4">
                  {/* Display Name */}
                  <div className="pt-0">
                    <label className="text-xs font-semibold text-[#1c1b18] block mb-1.5">
                      Display Name
                    </label>
                    <input
                      id="pDisplayNameInput"
                      type="text"
                      value={pUserName}
                      onChange={(e) => setPUserName(e.target.value)}
                      placeholder="How others see you..."
                      maxLength={60}
                      className="w-full rounded-xl border border-[#e8e4db] bg-white px-3.5 py-2 text-xs text-[#1c1b18] placeholder:text-[#a09c94] outline-none focus:border-[#1c1b18] transition font-medium"
                    />
                  </div>

                  {/* Username */}
                  <div className="pt-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-[#1c1b18]">
                        Username
                      </label>
                      <span className="text-[10px] font-semibold text-[#8c887f] bg-[#ede8df] px-2 py-0.5 rounded-md">
                        Read-only
                      </span>
                    </div>
                    <div className="flex h-9 items-center rounded-xl border border-[#e8e4db] bg-[#ede8df]/50 px-3.5 text-xs text-[#706c64] font-mono">
                      {pDisplayUsername}
                    </div>
                    <p className="mt-1 text-[11px] text-[#8c887f]">Username is set at signup and can only be changed by an admin.</p>
                  </div>

                  {/* Bio */}
                  <div className="pt-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-[#1c1b18]">
                        Bio
                      </label>
                      <span className="text-[10px] text-[#8c887f]">{pBio.length}/240</span>
                    </div>
                    <textarea
                      value={pBio}
                      onChange={(e) => setPBio(e.target.value)}
                      placeholder="A few words about you (optional)..."
                      maxLength={240}
                      rows={3}
                      className="w-full rounded-xl border border-[#e8e4db] bg-white px-3.5 py-2 text-xs font-medium text-[#1c1b18] placeholder:text-[#a09c94] focus:outline-none focus:border-[#1c1b18] transition resize-none"
                    />
                  </div>

                  {/* Location Group */}
                  <div className="pt-4">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-[#1c1b18] flex items-center gap-1.5">
                        <MapPin size={13} className="text-[#a8824b]" /> Location
                      </label>
                      <button
                        type="button"
                        onClick={detectProfileLocation}
                        disabled={pDetecting}
                        className="text-xs font-semibold text-[#a8824b] hover:underline cursor-pointer flex items-center gap-1"
                      >
                        {pDetecting ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} />}
                        Auto-detect
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-white border border-[#e8e4db]">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-[#706c64]">Country</label>
                        <input
                          type="text"
                          value={pCountry}
                          onChange={(e) => setPCountry(e.target.value)}
                          placeholder="Country..."
                          className="w-full rounded-lg border border-[#e8e4db] bg-[#f8f6f0] px-2.5 py-1.5 text-xs text-[#1c1b18] placeholder:text-[#a09c94] outline-none focus:border-[#1c1b18] font-medium"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-[#706c64]">State</label>
                        <input
                          type="text"
                          value={pState}
                          onChange={(e) => setPState(e.target.value)}
                          placeholder="State..."
                          className="w-full rounded-lg border border-[#e8e4db] bg-[#f8f6f0] px-2.5 py-1.5 text-xs text-[#1c1b18] placeholder:text-[#a09c94] outline-none focus:border-[#1c1b18] font-medium"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-[#706c64]">City</label>
                        <input
                          type="text"
                          value={pCity}
                          onChange={(e) => setPCity(e.target.value)}
                          placeholder="City..."
                          className="w-full rounded-lg border border-[#e8e4db] bg-[#f8f6f0] px-2.5 py-1.5 text-xs text-[#1c1b18] placeholder:text-[#a09c94] outline-none focus:border-[#1c1b18] font-medium"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-[#706c64]">Postal Code</label>
                        <input
                          type="text"
                          value={pPostalCode}
                          onChange={(e) => setPPostalCode(e.target.value)}
                          placeholder="Postal code..."
                          className="w-full rounded-lg border border-[#e8e4db] bg-[#f8f6f0] px-2.5 py-1.5 text-xs text-[#1c1b18] placeholder:text-[#a09c94] outline-none focus:border-[#1c1b18] font-medium"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Save Button */}
                  <div className="pt-4">
                    <button
                      onClick={handleSaveProfile}
                      disabled={pSaving || !pLoaded}
                      className="w-full h-11 rounded-xl font-semibold text-xs text-white bg-[#1c1b18] hover:bg-black active:scale-[0.99] shadow-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                    >
                      {pSaving ? (
                        <Loader2 size={14} className="animate-spin text-white" />
                      ) : pSaved ? (
                        <CheckCircle2 size={14} className="text-emerald-400" />
                      ) : (
                        <Save size={14} />
                      )}
                      <span>{pSaving ? "Saving..." : pSaved ? "Profile Saved" : "Save Profile"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Real, measured local storage usage — replaces the previous
              hardcoded "342 KB used of 50 MB" literal and a "Clear Local
              Cache" button that never actually cleared anything. Now
              computes real byte usage and, on clear, calls the exact
              same key list App.tsx's handleLogout uses (minus the
              actual sign-out call), then reloads so the UI reflects the
              real post-clear state instead of just showing a toast. */}
          {tab === "Offline" && (
            <div className="max-w-2xl space-y-6 text-[#1c1b18] dark:text-white pb-16 font-sans">
              {/* Title */}
              <div className="pt-1">
                <h1 className="text-[28px] font-normal tracking-tight font-serif text-[#1c1b18] dark:text-white">
                  Offline & Storage
                </h1>
                <p className="text-xs text-[#706c64] dark:text-white/60 mt-1">
                  Manage local storage cache, offline sync status, and storage limits.
                </p>
              </div>

              {/* ── Storage Gauge & Footprint Card ─────────────────── */}
              <div className="rounded-2xl bg-[#f8f6f0] dark:bg-[#181b24] p-5 border border-[#e8e4db] dark:border-white/10 shadow-sm space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                      <HardDrive size={17} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#1c1b18] dark:text-white">Local Storage Footprint</span>
                        <span className="flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Synced & Ready
                        </span>
                      </div>
                      <p className="text-[11px] text-[#706c64] dark:text-white/60 mt-0.5">
                        {storageBytes < 1024
                          ? `${storageBytes} B`
                          : storageBytes < 1024 * 1024
                          ? `${(storageBytes / 1024).toFixed(1)} KB`
                          : `${(storageBytes / (1024 * 1024)).toFixed(2)} MB`}{" "}
                        cached across workspace databases and local states.
                      </p>
                    </div>
                  </div>

                  <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-xl bg-white dark:bg-white/5 border border-[#e8e4db] dark:border-white/10 text-[#706c64] dark:text-white/70 shrink-0">
                    Quota: 50 MB
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5 pt-1">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#ede8df] dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{
                        width: `${Math.max(1, Math.min(100, (storageBytes / (50 * 1024 * 1024)) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#8c887f] dark:text-white/50 font-medium">
                    <span>{((storageBytes / (50 * 1024 * 1024)) * 100).toFixed(2)}% of browser quota used</span>
                    <span>{(50 - storageBytes / (1024 * 1024)).toFixed(1)} MB available</span>
                  </div>
                </div>
              </div>

              {/* ── Offline Architecture Card ──────────────────────── */}
              <div className="rounded-2xl bg-[#f8f6f0] dark:bg-[#181b24] p-5 border border-[#e8e4db] dark:border-white/10 shadow-sm flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-500/10 dark:bg-sky-500/15 border border-sky-500/20 text-sky-600 dark:text-sky-400">
                    <Cloud size={17} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#1c1b18] dark:text-white">Offline-First Engine</span>
                      <span className="rounded-full bg-white dark:bg-white/5 border border-[#e8e4db] dark:border-white/10 px-2 py-0.5 text-[10px] font-medium text-[#706c64] dark:text-white/60">
                        Zero-Latency
                      </span>
                    </div>
                    <p className="text-[11px] text-[#706c64] dark:text-white/60 mt-0.5">
                      Edits persist locally in real-time and automatically synchronize when connected.
                    </p>
                  </div>
                </div>

                <span className="flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 size={12} /> Active
                </span>
              </div>

              {/* ── Cache Flush Card ──────────────────────────────── */}
              <div className="rounded-2xl bg-[#f8f6f0] dark:bg-[#181b24] p-5 border border-[#e8e4db] dark:border-white/10 shadow-sm flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/20 text-rose-600 dark:text-rose-400">
                    <Trash2 size={17} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-rose-700 dark:text-rose-400">Clear Local Cache</div>
                    <p className="text-[11px] text-[#706c64] dark:text-white/60 mt-0.5">
                      Flushes local device copies without affecting cloud-synced documents.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    if (
                      !(await window.noskaConfirm?.(
                        "Clear locally cached pages, chats, and settings? Anything already synced to your account is safe."
                      ))
                    )
                      return;
                    const keysToClear = [
                      "noska_workspace_joined",
                      "noska_sidebar_data",
                      "noska_share_invites",
                      "noska_ai_profile",
                      "noska_ghost_writer_enabled",
                      "noska_api_key",
                      "noska_ai_config",
                      "noska_memory",
                      "noska_user_profile",
                      "noska_inbox_reminders",
                      "noska_graph_state_v2:default",
                      "pages",
                      "aiChats",
                      "activeChatId",
                      "stackedPageIds",
                      ...HOME_GREETING_STORAGE_KEYS,
                      MINI_AGENTS_STORAGE_KEY,
                    ];
                    keysToClear.forEach((k) => {
                      try {
                        localStorage.removeItem(k);
                      } catch {}
                    });
                    computeStorageBytes();
                    setSaveStatus("Local cache cleared. Reloading...");
                    setTimeout(() => window.location.reload(), 800);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 text-xs font-semibold transition active:scale-[0.98] cursor-pointer border border-rose-200 dark:border-rose-500/25 shrink-0 shadow-xs"
                >
                  Clear Cache
                </button>
              </div>
            </div>
          )}

          {tab === "Workspaces" && (
            <WorkspacesSettingsTab
              onToast={(msg) => setSaveStatus(msg)}
              onOpenBilling={() => setTab("Billing")}
            />
          )}

          {tab === "General" && (
            <div className="max-w-2xl space-y-6 text-[#1c1b18] pb-16 font-sans">
              {/* Title */}
              <div className="pt-1">
                <h1 className="text-[32px] font-normal tracking-tight font-serif text-[#1c1b18]">
                  General
                </h1>
                <p className="text-xs text-[#706c64] mt-1">
                  Manage workspace identity, themes, motion effects, and onboarding.
                </p>
              </div>

              {/* Main Settings Card */}
              <div className="rounded-2xl bg-[#f8f6f0] p-6 shadow-sm divide-y divide-[#e8e4db]">
                {/* 1. Workspace Identity */}
                <div className="py-4 first:pt-0">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-[#1c1b18]">Workspace Name</div>
                      <div className="text-xs text-[#706c64] mt-0.5">{workspaceName || "Personal Workspace"}</div>
                    </div>
                    <div className="w-48">
                      <input
                        type="text"
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        className="w-full rounded-xl border border-[#e8e4db] bg-white px-3 py-1.5 text-xs text-[#1c1b18] font-medium outline-none focus:border-[#1c1b18] transition"
                        placeholder="Workspace name..."
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Appearance Theme */}
                <div className="py-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-[#1c1b18]">Theme Appearance</div>
                      <div className="text-xs text-[#706c64] mt-0.5">
                        {theme === "system" ? "Follows system preferences" : theme === "light" ? "Light theme" : "Dark theme"}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-[#ede8df]">
                      {(["system", "light", "dark"] as const).map((t) => {
                        const isSelected = theme === t;
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTheme(t)}
                            className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors duration-150 cursor-pointer select-none ${
                              isSelected ? "text-[#1c1b18]" : "text-[#706c64] hover:text-[#1c1b18]"
                            }`}
                          >
                            {isSelected && (
                              <motion.div
                                layoutId="themeAppearanceActivePill"
                                className="absolute inset-0 rounded-lg bg-white shadow-xs"
                                transition={{ type: "spring", stiffness: 440, damping: 32 }}
                              />
                            )}
                            <span className="relative z-10">{t}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 3. Home Greeting */}
                <div className="py-4 border-t border-[#e8e4db]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1c1b18]">Home greeting</div>
                      <div className="text-xs text-[#706c64] mt-0.5">
                        Controls the AI Space welcome headline
                      </div>
                    </div>
                    <HomeGreetingSelector />
                  </div>
                </div>

                {/* 3. Theme Transition Effects */}
                <div className="py-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1c1b18]">Theme Transition Animation</div>
                      <div className="text-xs text-[#706c64] mt-0.5">Fluid morphing animations on theme switches</div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[#e8e4db]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#706c64]">Effect Style</span>
                      <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#ede8df]">
                        {["circle", "rectangle", "polygon", "circle-blur"].map((variant) => {
                          const isSelected = themeFx.variant === variant;
                          return (
                            <button
                              key={variant}
                              type="button"
                              onClick={() => updateFx({ variant, start: variant === "rectangle" ? "bottom-up" : variant === "polygon" ? "top-left" : "center" })}
                              className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer select-none ${
                                isSelected
                                  ? "text-white"
                                  : "text-[#4a4742] hover:text-[#1c1b18]"
                              }`}
                            >
                              {isSelected && (
                                <motion.div
                                  layoutId="themeVariantActivePill"
                                  className="absolute inset-0 rounded-lg bg-[#1c1b18] shadow-xs"
                                  transition={{ type: "spring", stiffness: 440, damping: 32 }}
                                />
                              )}
                              <span className="relative z-10">{variant}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-semibold text-[#706c64]">Motion Blur</span>
                      <div className="flex gap-1 p-1 rounded-xl bg-[#ede8df]">
                        {["off", "on"].map((v) => {
                          const isSelected = (themeFx.blur ? "on" : "off") === v;
                          return (
                            <button
                              key={v}
                              type="button"
                              onClick={() => updateFx({ blur: v === "on" })}
                              className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer select-none ${
                                isSelected
                                  ? "text-white"
                                  : "text-[#4a4742] hover:text-[#1c1b18]"
                              }`}
                            >
                              {isSelected && (
                                <motion.div
                                  layoutId="motionBlurActivePill"
                                  className="absolute inset-0 rounded-lg bg-[#1c1b18] shadow-xs"
                                  transition={{ type: "spring", stiffness: 440, damping: 32 }}
                                />
                              )}
                              <span className="relative z-10">{v}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. AI Theme Reset */}
                <div className="py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#1c1b18]">
                        AI Theme{aiTheme ? `: ${aiTheme.name}` : ""}
                      </div>
                      <div className="text-xs text-[#706c64] mt-0.5">
                        {aiTheme
                          ? `Active scene: ${aiTheme.ascii.scene} (${aiTheme.font}). Restore the default Noska theme anytime.`
                          : "Ask Noska AI in chat to generate an animated theme, or restore defaults here."}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void resetAiTheme();
                        setSaveStatus("Theme restored to default");
                        setTimeout(() => setSaveStatus(""), 3000);
                      }}
                      className="px-4 py-1.5 rounded-xl bg-[#ede8df] hover:bg-[#e4ded3] text-[#1c1b18] text-xs font-semibold transition cursor-pointer shrink-0"
                    >
                      Reset Theme
                    </button>
                  </div>
                </div>

                {/* 5. Desktop App Updates (Desktop only — hidden on Web) */}
                {isDesktop() && (
                  <div className="py-4 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#1c1b18]">App Updates</span>
                          {APP_CURRENT_VERSION && (
                            <span className="rounded-full bg-[#ede8df] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#4a4742]">
                              {APP_CURRENT_VERSION}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#706c64] mt-0.5">
                          {updateState === "checking" && "Checking for updates in real time..."}
                          {updateState === "up-to-date" && (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                              <CheckCircle2 size={13} /> You're on the latest Noska version.
                            </span>
                          )}
                          {updateState === "available" && availableUpdate && (
                            <span className="font-medium text-[#1c1b18]">
                              Noska v{availableUpdate.version} is available to install.
                            </span>
                          )}
                          {updateState === "installing" && "Downloading and installing update..."}
                          {updateState === "error" && (
                            <span className="text-red-600">{updateError || "Could not check for updates."}</span>
                          )}
                          {updateState === "idle" && "Check for signed desktop releases and install updates."}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {updateState === "available" && availableUpdate && (
                          <button
                            type="button"
                            onClick={async () => {
                              setUpdateState("installing");
                              setUpdateError(null);
                              try {
                                await availableUpdate.install();
                              } catch (err) {
                                setUpdateState("error");
                                setUpdateError(err instanceof Error ? err.message : "Failed to install update.");
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#1c1b18] hover:bg-[#312f2a] text-white text-xs font-semibold transition cursor-pointer"
                          >
                            Update to v{availableUpdate.version}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={updateState === "checking" || updateState === "installing"}
                          onClick={async () => {
                            setUpdateState("checking");
                            setUpdateError(null);
                            try {
                              const found = await checkForUpdate();
                              if (found) {
                                setAvailableUpdate(found);
                                setUpdateState("available");
                              } else {
                                setAvailableUpdate(null);
                                setUpdateState("up-to-date");
                              }
                            } catch (err) {
                              setUpdateState("error");
                              setUpdateError(
                                err instanceof Error
                                  ? err.message
                                  : typeof err === "string" && err
                                    ? err
                                    : "Update check failed.",
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#ede8df] hover:bg-[#e4ded3] disabled:opacity-50 text-[#1c1b18] text-xs font-semibold transition cursor-pointer"
                        >
                          {updateState === "checking" ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <RotateCw size={13} />
                          )}
                          {updateState === "checking" ? "Checking..." : updateState === "error" ? "Retry" : "Check for Updates"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}


          {tab === "Design" && (
            <DesignSettingsSection
              onToast={(msg) => {
                setSaveStatus(msg);
                setTimeout(() => setSaveStatus(""), 3000);
              }}
            />
          )}

          {(tab === "Customization" || tab === "Sidebar") && (
            <ProfileCardCustomization
              onToast={(msg) => {
                setSaveStatus(msg);
                setTimeout(() => setSaveStatus(""), 3000);
              }}
            />
          )}
          {tab === "Noska AI" && (
            <NoskaAISettings
              apiKey={apiKey}
              setApiKey={setApiKey}
              aiProvider={aiProvider}
              setAIProvider={setAIProvider}
              nvidiaKey={nvidiaKey}
              setNvidiaKey={setNvidiaKey}
              ghostWriterEnabled={ghostWriterEnabled}
              setGhostWriterEnabled={setGhostWriterEnabled}
              onToast={(msg) => setSaveStatus(msg)}
            />
          )}
          {tab === "Voice & Dictation" && (
            <VoiceCustomizationSettings />
          )}
              </React.Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </motion.div>
    </motion.div>
    </FloatingPortal>
  );
}

interface SettingsNavItemProps {
  icon: LucideIcon;
  label: string;
  active: boolean;
  onClick: () => void;
}

function SettingsNavItem({ icon: Icon, label, active, onClick }: SettingsNavItemProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.98 }}
      className={`relative mb-1 flex h-9 w-full items-center rounded-xl px-3 text-left text-xs font-semibold cursor-pointer select-none transition-colors duration-150 ${
        active
          ? "text-[#1c1b18]"
          : "text-[#706c64] hover:text-[#1c1b18]"
      }`}
    >
      {active && (
        <motion.div
          layoutId="settingsSidebarActivePill"
          className="absolute inset-0 rounded-xl bg-[#ede8df] shadow-xs"
          transition={{ type: "spring", stiffness: 440, damping: 32 }}
        />
      )}
      <span className="relative z-10 flex items-center gap-2.5 truncate">
        <Icon size={16} className={`transition-colors duration-200 shrink-0 ${active ? "text-[#1c1b18]" : "text-[#706c64]"}`} />
        <span className="truncate">{label}</span>
      </span>
    </motion.button>
  );
}

export interface TrashModalProps {
  pages: Page[];
  onClose: () => void;
  onRestore: (id: string) => void;
  onDelete: (id: string) => void;
}

interface TrashTreeNodeData {
  page: Page;
  children: TrashTreeNodeData[];
  depth: number;
}

function buildTrashTree(pages: Page[]): TrashTreeNodeData[] {
  const pageMap = new Map<string, Page>();
  const childrenMap = new Map<string, Page[]>();

  pages.forEach((p) => {
    pageMap.set(p.id, p);
  });

  pages.forEach((p) => {
    if (p.parentId && pageMap.has(p.parentId)) {
      const list = childrenMap.get(p.parentId) || [];
      list.push(p);
      childrenMap.set(p.parentId, list);
    }
  });

  function buildNode(page: Page, depth: number): TrashTreeNodeData {
    const rawChildren = childrenMap.get(page.id) || [];
    return {
      page,
      depth,
      children: rawChildren.map((child) => buildNode(child, depth + 1)),
    };
  }

  const rootNodes: TrashTreeNodeData[] = [];
  pages.forEach((p) => {
    // If it has no parent or its parent is not in the trashed list, it's a top-level root
    if (!p.parentId || !pageMap.has(p.parentId)) {
      rootNodes.push(buildNode(p, 0));
    }
  });

  return rootNodes;
}

function countDescendants(node: TrashTreeNodeData): number {
  let count = node.children.length;
  for (const child of node.children) {
    count += countDescendants(child);
  }
  return count;
}

function filterTrashTree(nodes: TrashTreeNodeData[], query: string): TrashTreeNodeData[] {
  if (!query.trim()) return nodes;
  const q = query.toLowerCase().trim();

  function nodeMatches(node: TrashTreeNodeData): boolean {
    if (node.page.title.toLowerCase().includes(q)) return true;
    return node.children.some(nodeMatches);
  }

  return nodes
    .filter(nodeMatches)
    .map((node) => ({
      ...node,
      children: filterTrashTree(node.children, query),
    }));
}

function TrashTreeItem({
  node,
  expandedMap,
  onToggleExpand,
  onRestore,
  onDelete,
  isChild = false,
  isLastChild = false,
}: {
  node: TrashTreeNodeData;
  expandedMap: Record<string, boolean>;
  onToggleExpand: (id: string) => void;
  onRestore: (id: string) => void;
  onDelete: (id: string) => void;
  isChild?: boolean;
  isLastChild?: boolean;
}) {
  const { page, children, depth } = node;
  const hasChildren = children.length > 0;
  const isExpanded = expandedMap[page.id] ?? true;
  const totalDescendants = hasChildren ? countDescendants(node) : 0;

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 450, damping: 30 }}
      className="flex flex-col relative"
    >
      <div className="flex items-center relative">
        {/* Rounded Elbow Branch Connector (Image 2 style) */}
        {isChild && (
          <div className="w-7 sm:w-8 shrink-0 relative h-10 flex items-center justify-start pointer-events-none select-none">
            {/* Vertical trunk line */}
            <div
              className={`absolute left-3 top-0 w-[2px] bg-neutral-300/80 dark:bg-neutral-700/80 ${
                isLastChild ? "h-[22px]" : "h-full"
              }`}
            />
            {/* Curved elbow to the right */}
            <div className="absolute left-3 top-0 w-3.5 sm:w-4 h-[22px] border-b-[2px] border-l-[2px] border-neutral-300/80 dark:border-neutral-700/80 rounded-bl-[10px]" />
          </div>
        )}

        {/* Row Card */}
        <div
          onClick={() => {
            if (hasChildren) onToggleExpand(page.id);
          }}
          className={`group relative flex-1 min-w-0 flex items-center justify-between gap-2.5 rounded-xl border border-black/[0.06] dark:border-white/[0.08] px-3 py-2 bg-[var(--surface)] hover:bg-[var(--surface-2)] hover:border-black/15 dark:hover:border-white/15 transition-all shadow-xs ${
            hasChildren ? "cursor-pointer" : ""
          } ${isChild ? "bg-[var(--surface)]/90" : ""}`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {/* Expand / Collapse Chevron */}
            {hasChildren ? (
              <motion.button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand(page.id);
                }}
                whileHover={{ scale: 1.15 }}
                whileTap={{ scale: 0.88 }}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/10 dark:hover:bg-white/12 text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title={isExpanded ? "Collapse subpages" : "Expand subpages"}
                aria-label={isExpanded ? "Collapse subpages" : "Expand subpages"}
              >
                <motion.div
                  animate={{ rotate: isExpanded ? 90 : 0 }}
                  transition={{ type: "spring", stiffness: 450, damping: 24 }}
                >
                  <ChevronRight size={12} strokeWidth={2.4} />
                </motion.div>
              </motion.button>
            ) : isChild ? null : (
              <div className="flex h-5 w-5 shrink-0 items-center justify-center">
                <div className="h-1.5 w-1.5 rounded-full bg-[var(--muted)]/40" />
              </div>
            )}

            {/* Page Icon */}
            <div className="shrink-0">
              <PageIcon icon={page.icon} size={16} fallback="📄" />
            </div>

            {/* Page Title & Badges */}
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="font-semibold text-xs sm:text-[13px] text-[var(--text)] truncate">
                {page.title || "Untitled"}
              </span>

              {hasChildren && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
                  <FolderTree size={9} />
                  <span>
                    {totalDescendants} {totalDescendants === 1 ? "subpage" : "subpages"}
                  </span>
                </span>
              )}

              {page.purgeAfter && (
                <span className="hidden sm:inline-block text-[10.5px] text-[var(--muted)] truncate font-mono">
                  · Purges {new Date(page.purgeAfter).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>

          {/* Action Controls: Compact Animated RestoreButton + DeleteButton */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 shrink-0"
          >
            <div
              title={
                hasChildren
                  ? `Restore "${page.title || "Untitled"}" and ${totalDescendants} subpage${
                      totalDescendants === 1 ? "" : "s"
                    }`
                  : `Restore "${page.title || "Untitled"}"`
              }
            >
              <RestoreButton
                onConfirm={() => onRestore(page.id)}
                className="scale-[0.74] origin-right"
              />
            </div>
            <div
              title={
                hasChildren
                  ? `Delete "${page.title || "Untitled"}" and ${totalDescendants} subpage${
                      totalDescendants === 1 ? "" : "s"
                    } forever`
                  : `Delete "${page.title || "Untitled"}" forever`
              }
            >
              <DeleteButton
                onConfirm={() => onDelete(page.id)}
                className="scale-[0.74] origin-right"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Nested Tree Children with Continuous Branch Lines & Smooth Spring Animation */}
      <AnimatePresence initial={false}>
        {hasChildren && isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 28 }}
            className="relative ml-2.5 sm:ml-3 flex flex-col space-y-1.5 mt-1.5 overflow-hidden"
          >
            {children.map((child, index) => (
              <TrashTreeItem
                key={child.page.id}
                node={child}
                expandedMap={expandedMap}
                onToggleExpand={onToggleExpand}
                onRestore={onRestore}
                onDelete={onDelete}
                isChild={true}
                isLastChild={index === children.length - 1}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function TrashModal({ pages, onClose, onRestore, onDelete }: TrashModalProps) {
  const [search, setSearch] = useState("");
  const treeNodes = useMemo(() => buildTrashTree(pages), [pages]);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedMap((prev) => ({
      ...prev,
      [id]: prev[id] === undefined ? false : !prev[id],
    }));
  };

  const handleExpandAll = () => {
    const next: Record<string, boolean> = {};
    pages.forEach((p) => {
      next[p.id] = true;
    });
    setExpandedMap(next);
  };

  const handleCollapseAll = () => {
    const next: Record<string, boolean> = {};
    pages.forEach((p) => {
      next[p.id] = false;
    });
    setExpandedMap(next);
  };

  const filteredTree = useMemo(() => filterTrashTree(treeNodes, search), [treeNodes, search]);

  const hasTrees = useMemo(
    () => pages.some((p) => p.parentId && pages.some((parent) => parent.id === p.parentId)),
    [pages]
  );

  return (
    <FloatingPortal onClose={onClose}>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[9999] pointer-events-auto bg-black/50 p-5 backdrop-blur-[8px] saturate-[120%] flex items-center justify-center"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 10 }}
        transition={SPRING_PRESETS.soft}
        className="relative flex flex-col w-[780px] max-w-[calc(100vw-32px)] max-h-[min(calc(100vh-40px),720px)] overflow-hidden rounded-3xl border border-[#e8e4db] bg-white text-[#1c1b18] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e8e4db] bg-[#f8f6f0] px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-[#1c1b18] text-white">
              <Trash2 size={15} />
            </div>
            <div>
              <h2 className="font-serif text-xl font-normal tracking-tight text-[#1c1b18]">Trash</h2>
              <p className="text-[11px] text-[#706c64]">Restore deleted pages or remove them permanently</p>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onClose(); }}
            aria-label="Close trash"
            className="grid h-8 w-8 place-items-center rounded-xl bg-[#ede8df] text-[#706c64] hover:bg-[#e4ded3] hover:text-[#1c1b18] transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-6 overflow-y-auto scrollbar-thin flex-1">
          {/* Top Search & Actions Bar */}
          {pages.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e8e4db]">
              <div className="relative flex-1 min-w-[240px]">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8c887f]"
                />
                <input
                  type="text"
                  placeholder="Search trashed pages…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#e8e4db] bg-[#f8f6f0] pl-9 pr-8 text-xs text-[#1c1b18] outline-none placeholder:text-[#8c887f] focus:border-[#1c1b18]/40 focus:bg-white transition-all"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8c887f] hover:text-[#1c1b18]"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-[#706c64]">
                  {pages.length} {pages.length === 1 ? "item" : "items"}
                </span>

                {hasTrees && (
                  <>
                    <span className="text-[#e8e4db]">•</span>
                    <div className="flex items-center gap-1 rounded-xl bg-[#ede8df] p-0.5">
                      <button
                        type="button"
                        onClick={handleExpandAll}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium text-[#706c64] hover:text-[#1c1b18] hover:bg-white transition-colors cursor-pointer"
                      >
                        Expand All
                      </button>
                      <button
                        type="button"
                        onClick={handleCollapseAll}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium text-[#706c64] hover:text-[#1c1b18] hover:bg-white transition-colors cursor-pointer"
                      >
                        Collapse All
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Tree Stream Body */}
          {pages.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] py-14 text-center">
              <Trash2 size={32} className="mb-2.5 text-[#8c887f]" />
              <p className="text-sm font-semibold text-[#1c1b18]">Trash is empty</p>
              <p className="text-xs text-[#706c64] mt-1">
                Deleted pages will appear here before being permanently removed
              </p>
            </div>
          ) : filteredTree.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] py-10 text-center">
              <Search size={24} className="mb-1.5 text-[#8c887f]" />
              <p className="text-xs font-semibold text-[#706c64]">No trashed pages match "{search}"</p>
            </div>
          ) : (
            <div className="space-y-2 rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] p-3">
              {filteredTree.map((node) => (
                <TrashTreeItem
                  key={node.page.id}
                  node={node}
                  expandedMap={expandedMap}
                  onToggleExpand={toggleExpand}
                  onRestore={onRestore}
                  onDelete={onDelete}
                />
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
    </FloatingPortal>
  );
}

interface ShareModalProps {
  page: Page;
  onClose: () => void;
  onToast?: (message: string) => void;
  /**
   * Persists a visibility change into the owner's page state. Without this the
   * modal keeps reading the pre-publish `page.visibility`, so the fork option
   * stays greyed out ("publish first") even right after publishing.
   */
  onVisibilityChange?: (pageId: string, visibility: "public" | "private") => void;
  /** The signed-in user's id/username — required to actually send
   * real invites (sendPageInvite requires an authenticated inviter) and
   * to build a real, working page URL (see `link` below). Optional only
   * so this modal doesn't hard-crash if App.tsx somehow renders it before
   * these resolve; the invite form is disabled until both are present. */
  currentUserId?: string | null;
  currentUsername?: string | null;
  workspaceSlug: string;
  /** Locked (over-limit) workspace: invites and access changes are disabled. */
  locked?: boolean;
}

export function ShareModal({ page, onClose, onToast, onVisibilityChange, currentUserId, currentUsername, workspaceSlug, locked = false }: ShareModalProps) {
  const [tab, setTab] = useState("share");
  const [usernameInput, setUsernameInput] = useState("");
  const [access, setAccess] = useState<PageInviteRole>("editor");
  const [sentInvites, setSentInvites] = useState<Tables<"page_invites">[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [linkAccess, setLinkAccess] = useState<LinkAccess>(page.linkAccess || "restricted");
  const [accessBusy, setAccessBusy] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [collaborators, setCollaborators] = useState<PageCollaborator[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [collaboratorsLoading, setCollaboratorsLoading] = useState(true);
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [generalAccessOpen, setGeneralAccessOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  // Username typeahead: as you type, matching user_profiles rows show in a
  // dropdown — click one to select it, then Invite sends to that exact user.
  const [suggestions, setSuggestions] = useState<UserSearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(null);
  const [publishStats, setPublishStats] = useState<{ views: number; forks: number; forkers: Array<{ user_name: string; created_at: string }> }>({ views: 0, forks: 0, forkers: [] });

  React.useEffect(() => {
    if (tab !== "publish" || !page?.id) return;
    let active = true;
    import("../lib/supabase").then(async ({ supabase }) => {
      try {
        const sb = supabase as unknown as { from(t: string): any };
        const { data } = await sb
          .from("collab_activity")
          .select("action,user_name,created_at")
          .eq("page_id", page.id)
          .in("action", ["view", "fork", "viewed", "forked"])
          .order("created_at", { ascending: false })
          .limit(200);
        if (!active || !Array.isArray(data)) return;
        const rows = data as Array<{ action?: string; user_name?: string; created_at?: string }>;
        const views = rows.filter((r) => /view/.test(String(r.action))).length;
        const forkRows = rows.filter((r) => /fork/.test(String(r.action)));
        setPublishStats({
          views,
          forks: forkRows.length,
          forkers: forkRows.slice(0, 5).map((r) => ({
            user_name: String(r.user_name || "Workspace user"),
            created_at: String(r.created_at || new Date().toISOString()),
          })),
        });
      } catch { /* non-fatal */ }
    });
    return () => { active = false; };
  }, [tab, page?.id]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const loadSentInvites = React.useCallback(async () => {
    if (!currentUserId) { setInvitesLoading(false); return; }
    setInvitesLoading(true);
    try {
      const rows = await fetchSentPageInvites(currentUserId, page.id);
      setSentInvites(rows);
    } catch {
      // Non-fatal — the invite list is a convenience view, not required
      // for sending new invites.
    } finally {
      setInvitesLoading(false);
    }
  }, [currentUserId, page.id]);

  React.useEffect(() => { loadSentInvites(); }, [loadSentInvites]);

  // Real access state: who already collaborates, and who is waiting on a
  // decision. Both were invisible before, so an approved collaborator never
  // appeared in this dialog and incoming requests had nowhere to surface.
  const loadAccessState = React.useCallback(async () => {
    if (!currentUserId) { setCollaboratorsLoading(false); return; }
    setCollaboratorsLoading(true);
    setAccessError(null);
    try {
      const [people, requests] = await Promise.all([
        fetchPageCollaborators(page.id),
        fetchIncomingAccessRequests(page.id),
      ]);
      setCollaborators(people);
      setAccessRequests(requests);
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : "Could not load access details.");
    } finally {
      setCollaboratorsLoading(false);
    }
  }, [currentUserId, page.id]);

  React.useEffect(() => { loadAccessState(); }, [loadAccessState]);

  // Keep the toggle in step when the page object changes underneath the modal.
  React.useEffect(() => {
    setLinkAccess(page.linkAccess || "restricted");
  }, [page.id, page.linkAccess]);

  const changeLinkAccess = async (next: LinkAccess) => {
    if (locked || next === linkAccess) return;
    // Forking hands out a full copy of the content, so it is only available
    // for pages published to the web. Publish first, then pick fork — the
    // server enforces the same rule.
    if (next === "fork" && page.visibility !== "public") {
      setGeneralAccessOpen(false);
      setAccessError("Publish this page to the web first — forking is only offered for published pages.");
      return;
    }
    const previous = linkAccess;
    setLinkAccess(next);
    setGeneralAccessOpen(false);
    setAccessBusy(true);
    setAccessError(null);
    try {
      await setPageLinkAccess(page.id, next);
      onToast?.(
        next === "restricted"
          ? "Only invited people can open this link"
          : next === "view"
            ? "Anyone with the link can view this page"
            : "Anyone with the link can take their own copy",
      );
    } catch (err) {
      setLinkAccess(previous);
      setAccessError(err instanceof Error ? err.message : "Could not change link access.");
    } finally {
      setAccessBusy(false);
    }
  };

  const decideRequest = async (request: AccessRequest, approve: boolean) => {
    if (locked) return;
    setAccessBusy(true);
    setAccessError(null);
    try {
      await respondToAccessRequest(request.id, approve);
      setAccessRequests((prev) => prev.filter((r) => r.id !== request.id));
      if (approve) {
        onToast?.(`${request.requester_username || "They"} can now edit this page with you`);
        await loadAccessState();
      } else {
        onToast?.("Request declined");
      }
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : "Could not respond to the request.");
    } finally {
      setAccessBusy(false);
    }
  };

  // ── Reviewers ────────────────────────────────────────────────────────────
  // Reviewing is an assignment, not a role: any collaborator can be nominated
  // and keeps their existing permissions. The owner cannot be a reviewer on
  // their own page, which is why the picker only lists collaborators.
  const [reviewers, setReviewers] = useState<string[]>([]);
  const [approvalState, setApprovalState] = useState<ApprovalState>("draft");
  const [reviewerBusy, setReviewerBusy] = useState(false);

  const loadApproval = useCallback(async () => {
    try {
      const info = await fetchPageApproval(page.id);
      setReviewers(info?.reviewers.map((r) => r.user_id) ?? []);
      setApprovalState(info?.approval_state ?? "draft");
    } catch {
      setReviewers([]);
      setApprovalState("draft");
    }
  }, [page.id]);

  useEffect(() => {
    void loadApproval();
  }, [loadApproval]);

  const toggleReviewer = async (userId: string) => {
    setReviewerBusy(true);
    setAccessError(null);
    try {
      const next = reviewers.includes(userId)
        ? reviewers.filter((id) => id !== userId)
        : [...reviewers, userId];
      await setPageReviewers(
        page.id,
        next.map((id) => ({
          userId: id,
          userName: collaborators.find((c) => c.user_id === id)?.user_name ?? null,
        })),
      );
      await loadApproval();
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : "Could not update reviewers.");
    } finally {
      setReviewerBusy(false);
    }
  };

  const startApproval = async () => {
    setReviewerBusy(true);
    setAccessError(null);
    try {
      await requestPageApproval(page.id);
      await loadApproval();
      onToast("Approval requested.");
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : "Could not request approval.");
    } finally {
      setReviewerBusy(false);
    }
  };

  const changeCollaboratorRole = async (person: PageCollaborator, role: ShareRole) => {
    if (locked) return;
    setPendingRequestId(person.user_id);
    setAccessError(null);
    try {
      await updateCollaboratorRole(page.id, person.user_id, role);
      setCollaborators((prev) => prev.map((c) => (c.user_id === person.user_id ? { ...c, role } : c)));
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : "Could not change that role.");
    } finally {
      setPendingRequestId(null);
    }
  };

  const removeCollaborator = async (person: PageCollaborator) => {
    if (locked) return;
    setPendingRequestId(person.user_id);
    setAccessError(null);
    try {
      await revokeCollaborator(page.id, person.user_id);
      setCollaborators((prev) => prev.filter((c) => c.user_id !== person.user_id));
      onToast?.(`${person.user_name || "Collaborator"} removed`);
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : "Could not remove that collaborator.");
    } finally {
      setPendingRequestId(null);
    }
  };

  // Preload directory in memory as soon as Share modal opens for 0ms instant typing responses
  React.useEffect(() => {
    preloadUserDirectory().catch(() => {});
  }, []);

  const [isSearching, setIsSearching] = useState(false);

  // Snappy typeahead search — instantaneous in-memory results + fast async sync
  React.useEffect(() => {
    const clean = usernameInput.trim().replace(/^@/, "");
    if (clean.length < 1 || selectedUser?.username === clean.toLowerCase()) {
      setSuggestions([]);
      setSearched(false);
      setIsSearching(false);
      setShowSuggestions(false);
      return;
    }

    const invited = new Set(sentInvites.map((inv) => (inv.invitee_username || "").toLowerCase()));

    // 1. Instant 0ms memory lookup
    const memMatches = searchUsersInMemory(clean, 6, currentUserId || undefined);
    const filteredMem = memMatches.filter((r) => !invited.has(r.username.toLowerCase()));

    if (filteredMem.length > 0) {
      setSuggestions(filteredMem);
      setSearched(true);
      setIsSearching(false);
      setShowSuggestions(true);
    } else {
      setIsSearching(true);
      setShowSuggestions(true);
    }

    let isMounted = true;

    // 2. Fast background query for complete/fresh directory matches
    const t = setTimeout(async () => {
      try {
        const results = await searchUsersByUsername(clean, 6, currentUserId || undefined);
        if (!isMounted) return;
        setSuggestions(results.filter((r) => !invited.has(r.username.toLowerCase())));
        setSearched(true);
      } catch {
        if (!isMounted) return;
        if (filteredMem.length === 0) setSuggestions([]);
        setSearched(true);
      } finally {
        if (isMounted) setIsSearching(false);
      }
    }, 60);

    return () => {
      isMounted = false;
      clearTimeout(t);
    };
  }, [usernameInput, currentUserId, sentInvites, selectedUser]);

  const selectSuggestedUser = (user: UserSearchResult) => {
    setSelectedUser(user);
    setUsernameInput(user.username);
    setShowSuggestions(false);
    setSuggestions([]);
    setInviteError(null);
  };

  const currentUser = (window.realtimeCollab as RealtimeCollabLike | undefined)?.getUser?.();
  const userName = currentUser?.userName || 'Workspace User';
  const userHandle = currentUsername ? `@${currentUsername}` : (currentUser?.userId || 'local@workspace');

  // Real, resolvable app URL (App.tsx's own <Route path="/:workspaceSlug/:pageId">)
  // on the canonical web origin. `window.location.origin` would hand out
  // `http://tauri.localhost/...` inside the desktop shell, which nobody else
  // can open.
  const link = buildPageLink(workspaceSlug, page.id);

  const copyLink = () => {
    navigator.clipboard?.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const sendInvite = async (targetUser?: UserSearchResult) => {
    const userToInvite = targetUser || selectedUser;
    const handle = (userToInvite ? userToInvite.username : usernameInput).trim().replace(/^@/, "");
    if (locked || !handle || !currentUserId) return;
    setSending(true);
    setInviteError(null);
    try {
      if (!userToInvite && handle.includes("@")) {
        const res = await sendPageInviteByEmail(page.id, handle, access);
        setUsernameInput("");
        setSelectedUser(null);
        setShowSuggestions(false);
        onToast?.(res.resent ? `Resent invite email to ${handle}` : `Sent invite email to ${handle}`);
        await loadSentInvites();
        return;
      }
      await sendPageInvite({
        pageId: page.id,
        pageTitle: page.title || "Untitled",
        inviterUserId: currentUserId,
        inviterUsername: currentUsername,
        inviteeUsername: handle,
        inviteeUserId: userToInvite?.userId,
        role: access,
      });
      setUsernameInput("");
      setSelectedUser(null);
      setShowSuggestions(false);
      onToast?.(`Invited @${handle.toLowerCase()}`);
      await loadSentInvites();
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : "Couldn't send invite.");
    } finally {
      setSending(false);
    }
  };

  const removeInvite = async (inviteId: string) => {
    if (locked || !currentUserId) return;
    setSentInvites(prev => prev.filter((inv) => inv.id !== inviteId)); // optimistic
    try {
      await withdrawPageInvite(inviteId, currentUserId);
    } catch {
      await loadSentInvites(); // reconcile on failure
    }
  };

  return (
    <FloatingPortal onClose={onClose}>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[9999] pointer-events-auto backdrop-blur-md bg-black/40 flex items-center justify-center p-4 select-none"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* Main Share & Publish Modal */}
      <motion.div
        initial={{ y: 8, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 8, opacity: 0, scale: 0.97 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-[500px] max-w-[calc(100vw-32px)] rounded-[28px] border border-black/[0.08] dark:border-white/10 bg-white dark:bg-[#1a1917] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.25)] font-sans p-6 text-neutral-900 dark:text-white relative"
      >
        {/* Header: Page Icon, Title & Subtitle, Close Button */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-neutral-100 dark:bg-white/5 border border-black/[0.06] dark:border-white/10 flex items-center justify-center text-lg shrink-0 shadow-2xs">
              <PageIcon icon={page.icon} size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-neutral-900 dark:text-white truncate leading-tight">
                {page.title || "Untitled"}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                Share and manage access permissions
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer shrink-0"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Top Segmented Mode Switcher: Share / Publish to Web */}
        <div className="mt-5 p-1 rounded-2xl bg-neutral-100/80 dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.06] grid grid-cols-2 gap-1">
          {[
            { id: "share", label: "Share", icon: Share2 },
            { id: "publish", label: "Publish to Web", icon: Globe }
          ].map((item) => {
            const isSelected = tab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer select-none ${
                  isSelected
                    ? "bg-white dark:bg-[#282724] text-neutral-900 dark:text-white shadow-xs border border-black/[0.04] dark:border-white/10"
                    : "text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-white"
                }`}
              >
                <Icon size={14} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === "share" ? (
          <div className="mt-4 space-y-4">
            {locked && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                Workspace locked — sharing is read-only. Upgrade your plan to invite collaborators or change access.
              </div>
            )}
            {/* Invite Input Bar */}
            <div className="relative">
              <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-neutral-100/70 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] focus-within:border-black/20 dark:focus-within:border-white/20 transition">
                <Search size={14} className="text-neutral-400 ml-2.5 shrink-0" />
                <input
                  value={usernameInput}
                  onChange={(e) => { setUsernameInput(e.target.value); setSelectedUser(null); setInviteError(null); }}
                  onFocus={() => { if (suggestions.length > 0) setShowSuggestions(true); }}
                  onKeyDown={(e) => { if (e.key === "Enter" && usernameInput.trim() && !sending && !locked) sendInvite(); }}
                  placeholder={locked ? "Sharing disabled while locked" : "Invite user or email..."}
                  disabled={locked}
                  className="min-w-0 flex-1 bg-transparent px-2 py-1 text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none border-none ring-0 focus:ring-0 focus:outline-none"
                  style={{ outline: "none", boxShadow: "none" }}
                />

                {/* Role Picker */}
                <RolePicker
                  value={access}
                  onChange={setAccess}
                  disabled={locked}
                  withEmoji
                  ariaLabel="Invite access level"
                />

                {/* Invite Button */}
                <button
                  disabled={!usernameInput.trim() || !currentUserId || sending || locked}
                  onClick={() => sendInvite()}
                  className="shrink-0 px-3.5 py-1.5 rounded-xl bg-[#E3CFB3] hover:bg-[#d8c2a2] text-neutral-900 text-xs font-semibold shadow-2xs disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer active:scale-95"
                >
                  {sending ? "Inviting..." : "Invite"}
                </button>
              </div>

              {/* Suggestions Dropdown */}
              <AnimatePresence>
                {showSuggestions && (
                  <>
                    <div className="fixed inset-0 z-20" onMouseDown={() => setShowSuggestions(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-2xl border border-black/[0.08] dark:border-white/10 bg-white dark:bg-[#22211e] p-1.5 shadow-xl max-h-56 overflow-y-auto"
                    >
                      {suggestions.length > 0 ? (
                        <>
                          {suggestions.map((user) => (
                            <button
                              key={user.userId}
                              onClick={() => selectSuggestedUser(user)}
                              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                                selectedUser?.userId === user.userId
                                  ? "bg-black/5 dark:bg-white/10"
                                  : "hover:bg-black/5 dark:hover:bg-white/5"
                              }`}
                            >
                              <UserAvatar
                                name={user.userName || user.username}
                                avatar={user.avatarUrl}
                                size={28}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-medium text-neutral-900 dark:text-white">{user.userName}</span>
                                <span className="block truncate text-[10px] text-neutral-400">@{user.username}</span>
                              </span>
                              {selectedUser?.userId === user.userId && (
                                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">✓ selected</span>
                              )}
                            </button>
                          ))}
                          <div className="px-2 pt-1 pb-0.5 text-[10px] text-neutral-400">
                            Click a user to select, then press Invite.
                          </div>
                        </>
                      ) : (
                        <div className="px-3 py-2.5 text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2">
                          {isSearching ? (
                            <>
                              <div className="w-3.5 h-3.5 border-2 border-neutral-400 border-t-transparent rounded-full animate-spin shrink-0" />
                              <span>Searching users...</span>
                            </>
                          ) : currentUsername && usernameInput.trim().toLowerCase().replace(/^@/, "") === currentUsername.toLowerCase() ? (
                            <span>That's your account (you cannot invite yourself).</span>
                          ) : (
                            <span>No other users found matching &quot;{usernameInput.trim()}&quot;</span>
                          )}
                        </div>
                      )}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {inviteError && (
              <p className="text-[11px] font-medium text-rose-500 pl-1">{inviteError}</p>
            )}

            {/* PEOPLE WITH ACCESS Card Section */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold tracking-wider text-neutral-400 dark:text-neutral-500 uppercase px-1">
                PEOPLE WITH ACCESS
              </div>

              <div className="rounded-2xl border border-black/[0.06] dark:border-white/10 bg-neutral-50/50 dark:bg-white/[0.02] p-2 space-y-1.5">
                {/* Current User Row */}
                <div className="flex items-center justify-between p-2.5 rounded-xl">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <div className="h-9 w-9 rounded-full bg-neutral-900 dark:bg-neutral-800 text-white flex items-center justify-center text-xs font-bold overflow-hidden shadow-2xs">
                        {userName[0]?.toUpperCase() || 'U'}
                      </div>
                      {/* Active green status dot */}
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#1a1917]" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                        <span>{userName}</span>
                        <span className="text-neutral-400 font-normal text-[11px]">(You)</span>
                      </div>
                      <div className="truncate text-[11px] text-neutral-400 dark:text-neutral-500">
                        {userHandle}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 bg-white dark:bg-[#282724] border border-black/[0.08] dark:border-white/10 px-3 py-1 rounded-lg shadow-2xs">
                    Owner
                  </span>
                </div>

                {/* Pending Access Requests — somebody opened the link and asked in */}
                {accessRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] dark:bg-amber-500/10"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 shrink-0 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center text-xs font-bold">
                        {(req.requester_username || "?").replace(/^@/, "")[0]?.toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                          {req.requester_username ? `@${req.requester_username.replace(/^@/, "")}` : "Someone"}
                        </div>
                        {req.message && (
                          <div className="truncate text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                            “{req.message}”
                          </div>
                        )}
                        <div className="text-[11px] text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                          Wants to {req.role_requested}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => decideRequest(req, true)}
                        disabled={accessBusy || locked}
                        className="rounded-lg bg-[#E3CFB3] px-2.5 py-1 text-[11px] font-semibold text-neutral-900 transition hover:bg-[#d8c2a2] disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => decideRequest(req, false)}
                        disabled={accessBusy || locked}
                        className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-neutral-500 transition hover:bg-black/5 hover:text-neutral-800 disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}

                {/* Accepted collaborators */}
                {collaborators.map((person) => (
                  <div
                    key={person.user_id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-black/[0.06] dark:border-white/10 bg-white dark:bg-[#282724] shadow-2xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 shrink-0 rounded-full bg-neutral-100 dark:bg-white/10 flex items-center justify-center text-xs font-bold text-neutral-700 dark:text-neutral-300">
                        {(person.user_name || "?").replace(/^@/, "")[0]?.toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                          {person.user_name || "Collaborator"}
                        </div>
                        <div className="truncate text-[11px] text-neutral-400 dark:text-neutral-500">
                          {roleHint(person.role)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {/* Nomination for sign-off. A reviewer keeps this
                          person's existing permissions; the badge only appears
                          once they are on the list, so it reads as a duty
                          rather than another access level. */}
                      <button
                        onClick={() => toggleReviewer(person.user_id)}
                        disabled={accessBusy || locked || reviewerBusy}
                        title={reviewers.includes(person.user_id)
                          ? "Remove as reviewer"
                          : "Require their approval before publishing"}
                        className={`rounded-lg px-1.5 py-1 text-[10px] font-semibold transition disabled:opacity-50 ${
                          reviewers.includes(person.user_id)
                            ? "bg-[var(--accent)]/12 text-[var(--accent)]"
                            : "text-neutral-400 hover:text-[var(--text)] hover:bg-[var(--hover)]"
                        }`}
                      >
                        Reviewer
                      </button>
                      <RolePicker
                        value={(person.role as AccessLevel) ?? "viewer"}
                        onChange={(next) => changeCollaboratorRole(person, next)}
                        disabled={accessBusy || locked || pendingRequestId === person.user_id}
                        size="compact"
                        ariaLabel={`Access level for ${person.user_name || "collaborator"}`}
                      />
                      <button
                        onClick={() => removeCollaborator(person)}
                        disabled={accessBusy || locked || pendingRequestId === person.user_id}
                        title="Remove access"
                        className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-50"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}

                {!collaboratorsLoading && collaborators.length === 0 && accessRequests.length === 0 && (
                  <p className="px-2.5 py-1.5 text-[11px] text-neutral-400 dark:text-neutral-500">
                    Only you can open this link right now.
                  </p>
                )}

                {/* Publishing gate. Hidden entirely unless the owner picked at
                    least one reviewer, since a request with nobody to answer it
                    would deadlock the owner. The server rejects it too. */}
                {reviewers.length > 0 && approvalState !== "pending_approval" && (
                  <div className="mt-2 rounded-xl border border-black/[0.06] dark:border-white/10 bg-white dark:bg-[#282724] p-3">
                    <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                      Require sign-off from{" "}
                      <span className="font-semibold text-neutral-700 dark:text-neutral-200">
                        {reviewers.length === 1
                          ? collaborators.find((c) => c.user_id === reviewers[0])?.user_name || "1 reviewer"
                          : `${reviewers.length} reviewers`}
                      </span>{" "}
                      before this page can be published, re-shared or locked.
                    </p>
                    <button
                      onClick={startApproval}
                      disabled={accessBusy || locked || reviewerBusy}
                      className="mt-2 rounded-lg bg-neutral-900 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-black disabled:opacity-50 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                    >
                      Request approval
                    </button>
                  </div>
                )}

                {accessError && (
                  <p className="px-2.5 py-1.5 text-[11px] text-rose-500">{accessError}</p>
                )}

                {/* Pending Sent Invites */}
                {!invitesLoading && sentInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-black/[0.06] dark:border-white/10 bg-white dark:bg-[#282724] shadow-2xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 shrink-0 rounded-full bg-neutral-100 dark:bg-white/10 flex items-center justify-center text-xs font-bold text-neutral-700 dark:text-neutral-300">
                        {inv.invitee_username[0]?.toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                          @{inv.invitee_username}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 dark:text-neutral-500 mt-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                          <span>Pending invitation · {inv.role}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => removeInvite(inv.id)}
                      className="text-xs font-medium text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer active:scale-95"
                    >
                      Withdraw
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* General Access / Restricted Section Card */}
            <div className="relative">
              <button
                onClick={() => setGeneralAccessOpen((open) => !open)}
                className="flex w-full items-center justify-between p-3 rounded-2xl border border-black/[0.06] dark:border-white/10 bg-neutral-50/70 dark:bg-white/[0.03] hover:bg-neutral-100/70 dark:hover:bg-white/[0.05] text-left transition shadow-2xs cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-xl border border-black/[0.06] dark:border-white/10 bg-white dark:bg-[#282724] flex items-center justify-center text-amber-700/80 dark:text-amber-400/80 shadow-2xs shrink-0">
                    {linkAccess === "restricted" ? <Lock size={15} /> : <Globe size={15} />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-neutral-900 dark:text-white">
                      {linkAccess === "restricted" ? "Restricted" : "Anyone with the link"}
                    </div>
                    <div className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
                      {linkAccess === "restricted"
                        ? "Others must request access"
                        : linkAccess === "view"
                        ? "Anyone with the link can view"
                        : "Anyone with the link can fork a copy"}
                    </div>
                  </div>
                </div>
                <ChevronDown size={14} className={`text-neutral-400 transition-transform duration-200 ${generalAccessOpen ? "rotate-180" : ""}`} />
              </button>

              <AnimatePresence>
                {generalAccessOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onMouseDown={() => setGeneralAccessOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute left-0 right-0 bottom-full mb-2 z-30 space-y-0.5 rounded-2xl border border-black/[0.08] dark:border-white/10 bg-white dark:bg-[#22211e] p-1.5 shadow-2xl backdrop-blur-md"
                    >
                      {[
                        { id: "restricted" as LinkAccess, title: "Restricted", desc: "Others must request access, you approve" },
                        { id: "view" as LinkAccess, title: "Anyone with the link", desc: "They can read it, no collaboration" },
                        {
                          id: "fork" as LinkAccess,
                          title: "Anyone with the link (fork)",
                          desc: page.visibility === "public"
                            ? "They get their own copy, you stay separate"
                            : "Publish to web first — forks hand over a copy",
                        }
                      ].map((option) => {
                        const isSelected = linkAccess === option.id;
                        const unavailable = option.id === "fork" && page.visibility !== "public";
                        return (
                          <button
                            key={option.id}
                            onClick={() => changeLinkAccess(option.id)}
                            disabled={accessBusy || locked}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition cursor-pointer disabled:opacity-50 ${
                              isSelected
                                ? "bg-neutral-100 dark:bg-white/10 font-semibold text-neutral-900 dark:text-white"
                                : "text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/5"
                            }`}
                          >
                            <div>
                              <div className={`font-semibold ${unavailable ? "text-neutral-400 dark:text-neutral-500" : ""}`}>
                                {unavailable && <Lock size={11} className="mr-1 inline align-[-1px]" />}
                                {option.title}
                              </div>
                              <div className="text-[10px] text-neutral-400 font-normal">{option.desc}</div>
                            </div>
                            {isSelected && <Check size={14} className="text-neutral-900 dark:text-white shrink-0" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Footer Actions: Copy Link & Done */}
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                onClick={copyLink}
                className="px-4 py-2 rounded-xl border border-black/[0.08] dark:border-white/10 bg-neutral-100/80 dark:bg-white/5 hover:bg-neutral-200/80 dark:hover:bg-white/10 text-xs font-semibold text-neutral-800 dark:text-white shadow-2xs transition-all active:scale-95 cursor-pointer flex items-center gap-2"
              >
                {copied ? <Check size={13} className="text-emerald-500" /> : <Link2 size={13} />}
                <span>{copied ? "Copied Link!" : "Copy Link"}</span>
              </button>

              <button
                onClick={onClose}
                className="px-6 py-2 rounded-xl bg-[#E3CFB3] hover:bg-[#d8c2a2] text-neutral-900 text-xs font-semibold shadow-2xs transition active:scale-95 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 p-5 space-y-4 rounded-2xl bg-neutral-50/50 dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/10">
            <div className="flex items-start gap-3">
              <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border ${page.visibility === "public" ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400" : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/40 text-[#a8824b]"}`}>
                <Globe size={19} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-neutral-900 dark:text-white">
                  {page.visibility === "public" ? "Published to Web" : "Publish this page to the web"}
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
                  {page.visibility === "public"
                    ? "Live on the web. Manage reader permissions, forks, and popularity below."
                    : "Anyone signed in will be able to read and explore this page."}
                </p>
              </div>
            </div>

            {page.visibility === "public" && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-black/[0.06] dark:border-white/10 bg-white dark:bg-white/[0.03] p-3">
                    <div className="text-[10.5px] font-medium uppercase tracking-wider text-neutral-400">Views</div>
                    <div className="mt-1 text-xl font-bold text-neutral-900 dark:text-white tabular-nums">{publishStats.views}</div>
                  </div>
                  <div className="rounded-xl border border-black/[0.06] dark:border-white/10 bg-white dark:bg-white/[0.03] p-3">
                    <div className="text-[10.5px] font-medium uppercase tracking-wider text-neutral-400">Forks</div>
                    <div className="mt-1 text-xl font-bold text-neutral-900 dark:text-white tabular-nums">{publishStats.forks}</div>
                  </div>
                </div>

                {publishStats.forkers.length > 0 && (
                  <div className="rounded-xl border border-black/[0.06] dark:border-white/10 bg-white dark:bg-white/[0.03] p-3 space-y-1.5">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-neutral-400">Recent Forks</div>
                    {publishStats.forkers.map((f, i) => (
                      <div key={i} className="flex items-center justify-between text-xs">
                        <span className="font-medium text-neutral-800 dark:text-neutral-200">{f.user_name}</span>
                        <span className="text-[10.5px] text-neutral-400">{new Date(f.created_at).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between rounded-xl border border-black/[0.06] dark:border-white/10 bg-white dark:bg-white/[0.03] px-3 py-2.5 text-xs">
                  <div>
                    <div className="font-medium text-neutral-900 dark:text-white">Allow readers to fork</div>
                    <div className="text-[11px] text-neutral-500">Readers can duplicate a copy into their workspace</div>
                  </div>
                  <button
                    type="button"
                    disabled={accessBusy || locked}
                    onClick={async () => {
                      const nextMode: LinkAccess = linkAccess === "fork" ? "view" : "fork";
                      setAccessBusy(true);
                      try {
                        const { supabase } = await import("../lib/supabase");
                        const { error } = await supabase.from("pages").update({ link_access: nextMode } as never).eq("id", page.id);
                        if (error) throw new Error(error.message);
                        setLinkAccess(nextMode);
                        onToast?.(nextMode === "fork" ? "Forking enabled for readers" : "Switched to read-only");
                      } catch (err) {
                        setAccessError(err instanceof Error ? err.message : "Could not update fork setting.");
                      } finally {
                        setAccessBusy(false);
                      }
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      linkAccess === "fork"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                        : "bg-neutral-100 dark:bg-white/10 text-neutral-600 dark:text-neutral-300"
                    }`}
                  >
                    {linkAccess === "fork" ? "Forking On" : "View Only"}
                  </button>
                </div>
              </>
            )}

            <div className="flex gap-2">
              <button
                onClick={async () => {
                  if (locked) return;
                  if (page.visibility === "public") {
                    copyLink();
                    return;
                  }
                  setAccessBusy(true);
                  setAccessError(null);
                  try {
                    const { supabase } = await import("../lib/supabase");
                    const { error } = await supabase
                      .from("pages")
                      .update({ visibility: "public" } as never)
                      .eq("id", page.id);
                    if (error) throw new Error(error.message);
                    onVisibilityChange?.(page.id, "public");
                    window.dispatchEvent(new CustomEvent("noska:shared-pages-changed"));
                    onToast?.("Page published to web");
                    copyLink();
                  } catch (err) {
                    setAccessError(err instanceof Error ? err.message : "Could not publish this page.");
                  } finally {
                    setAccessBusy(false);
                  }
                }}
                disabled={accessBusy || locked}
                className="flex-1 py-2.5 rounded-xl bg-[#E3CFB3] hover:bg-[#d8c2a2] text-neutral-900 text-xs font-semibold shadow-2xs flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer disabled:opacity-60"
              >
                <Globe size={14} />
                <span>{page.visibility === "public" ? "Copy Public URL" : "Publish to web & Copy URL"}</span>
              </button>
              {page.visibility === "public" && (
                <button
                  onClick={async () => {
                    if (locked) return;
                    setAccessBusy(true);
                    try {
                      const { supabase } = await import("../lib/supabase");
                      const { error } = await supabase
                        .from("pages")
                        .update({ visibility: "private" } as never)
                        .eq("id", page.id);
                      if (error) throw new Error(error.message);
                      onVisibilityChange?.(page.id, "private");
                      window.dispatchEvent(new CustomEvent("noska:shared-pages-changed"));
                      onToast?.("Unpublished from web");
                    } catch (err) {
                      setAccessError(err instanceof Error ? err.message : "Could not unpublish.");
                    } finally {
                      setAccessBusy(false);
                    }
                  }}
                  disabled={accessBusy || locked}
                  className="px-4 py-2.5 rounded-xl border border-red-500/25 bg-red-500/5 hover:bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                >
                  Unpublish
                </button>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
    </FloatingPortal>
  );
}

interface HelpModalProps {
  onClose: () => void;
}

export function HelpModal({ onClose }: HelpModalProps) {
  return <HelpCenterModal onClose={onClose} />;
}

interface CustomDialogProps {
  open: boolean;
  type: "prompt" | "confirm";
  title: string;
  placeholder?: string;
  defaultValue?: string;
  onClose: () => void;
  onConfirm: (value: string | boolean) => void;
}

export function CustomDialog({ open, type, title, placeholder, defaultValue, onClose, onConfirm }: CustomDialogProps) {
  const [value, setValue] = useState(defaultValue || "");

  if (!open) return null;

  return (
    <FloatingPortal open={open} onClose={onClose}>
    <div className="fixed inset-0 z-[10000] pointer-events-auto flex items-center justify-center p-4 select-none">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-neutral-950/40 dark:bg-black/70 backdrop-blur-md"
      />

      {/* Modal Dialog Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 10 }}
        transition={{ type: "spring", stiffness: 440, damping: 32 }}
        className="relative w-full max-w-[420px] rounded-3xl border border-neutral-200/80 dark:border-white/10 bg-white/95 dark:bg-neutral-900/95 p-6 shadow-2xl backdrop-blur-2xl text-neutral-900 dark:text-neutral-100 flex flex-col gap-4 overflow-hidden"
      >
        {/* Subtle Ambient Glow */}
        <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-48 h-24 bg-gradient-to-b from-amber-500/10 via-orange-500/5 to-transparent rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-center justify-between gap-3 relative">
          <h3 className="text-[15px] font-bold tracking-tight text-neutral-900 dark:text-white leading-snug">
            {title}
          </h3>
          <button
            onClick={onClose}
            className="h-7 w-7 rounded-full bg-neutral-100 dark:bg-white/10 hover:bg-neutral-200 dark:hover:bg-white/15 text-neutral-400 hover:text-neutral-900 dark:hover:text-white grid place-items-center transition cursor-pointer outline-none shrink-0"
            title="Close"
          >
            <X size={13} />
          </button>
        </div>

        {type === "prompt" && (
          <div className="relative">
            <input
              type="text"
              className="w-full rounded-xl border border-neutral-300/80 dark:border-white/15 bg-white dark:bg-neutral-800/80 px-3.5 py-2.5 text-[13px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:border-amber-500/70 focus:outline-none focus:ring-3 focus:ring-amber-500/15 transition shadow-xs"
              placeholder={placeholder}
              value={value}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onConfirm(value);
                if (e.key === "Escape") onClose();
              }}
              autoFocus
            />
            {value && (
              <button
                type="button"
                onClick={() => setValue("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {type === "confirm" && (
          <p className="text-[12.5px] text-neutral-500 dark:text-neutral-400">
            Are you sure you want to proceed?
          </p>
        )}

        <div className="flex justify-end items-center gap-2 pt-2 border-t border-neutral-200/60 dark:border-white/[0.08]">
          <button
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-[12px] font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 transition cursor-pointer outline-none"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(type === "prompt" ? value : true)}
            className="rounded-xl px-4 py-2 text-[12px] font-semibold bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:bg-neutral-800 dark:hover:bg-neutral-100 shadow-md transition cursor-pointer outline-none"
          >
            Confirm
          </button>
        </div>
      </motion.div>
    </div>
    </FloatingPortal>
  );
}

function ProfileCardCustomization({ onToast }: { onToast?: (message: string) => void }) {
  const [customSubTab, setCustomSubTab] = useState<"sidebar" | "profile">("sidebar");
  const [selected, setSelected] = useState<ProfileCardGradient>(() => getProfileCardGradient());
  const [hovered, setHovered] = useState<ProfileCardGradient | null>(null);
  const [saved, setSaved] = useState(false);
  const [customIcons, setCustomIcons] = useState<ImportedIcon[]>(() => getImportedIcons());
  const [catDraft, setCatDraft] = useState("");
  const [iconUploadSuccess, setIconUploadSuccess] = useState("");
  const preview = hovered || selected;

  const apply = (g: ProfileCardGradient) => {
    setSelected(g);
    setProfileCardGradient(g.id);
    setSaved(true);
    onToast?.(`Applied ${g.label} gradient`);
    window.setTimeout(() => setSaved(false), 1400);
  };

  const handleImportFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const cat = catDraft.trim() || "Custom";
    let count = 0;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const url = ev.target?.result as string;
        addImportedIcon({
          url,
          name: file.name.replace(/\.[^/.]+$/, ""),
          category: cat
        });
        count++;
        setCustomIcons(getImportedIcons());
        setIconUploadSuccess(`Imported ${count} icon(s) into "${cat}"`);
        onToast?.(`Imported ${count} icon(s)`);
        setTimeout(() => setIconUploadSuccess(""), 3000);
      };
      reader.readAsDataURL(file);
    });
    setCatDraft("");
  };

  const categories = Array.from(new Set(customIcons.map(i => i.category || "Custom")));

  return (
    <div className="space-y-6 text-[#1c1b18] pb-16 font-sans">
      {/* Top Customization Mode Switcher */}
      <div className="flex items-center gap-2 p-1 rounded-2xl bg-[#f8f6f0] border border-[#e8e4db] max-w-md mb-2">
        <button
          onClick={() => setCustomSubTab("sidebar")}
          className={`relative flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer select-none ${
            customSubTab === "sidebar" ? "text-[#1c1b18]" : "text-[#706c64] hover:text-[#1c1b18]"
          }`}
        >
          {customSubTab === "sidebar" && (
            <motion.div
              layoutId="customizationSubTabActive"
              className="absolute inset-0 rounded-xl bg-white shadow-xs border border-[#e8e4db]"
              transition={{ type: "spring", stiffness: 440, damping: 32 }}
            />
          )}
          <span className="relative z-10 flex items-center gap-1.5">
            <Layout size={14} />
            <span>Sidebar Customizer</span>
          </span>
        </button>

        <button
          onClick={() => setCustomSubTab("profile")}
          className={`relative flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer select-none ${
            customSubTab === "profile" ? "text-[#1c1b18]" : "text-[#706c64] hover:text-[#1c1b18]"
          }`}
        >
          {customSubTab === "profile" && (
            <motion.div
              layoutId="customizationSubTabActive"
              className="absolute inset-0 rounded-xl bg-white shadow-xs border border-[#e8e4db]"
              transition={{ type: "spring", stiffness: 440, damping: 32 }}
            />
          )}
          <span className="relative z-10 flex items-center gap-1.5">
            <Palette size={14} />
            <span>Profile Card & Icons</span>
          </span>
        </button>
      </div>

      {customSubTab === "sidebar" ? (
        <SidebarCustomizer onToast={onToast} />
      ) : (
        <div className="max-w-2xl space-y-6">
          {/* Title */}
          <div className="flex items-center justify-between pt-1">
            <div>
              <h1 className="text-[32px] font-normal tracking-tight font-serif text-[#1c1b18]">
                Profile Card & Icons
              </h1>
              <p className="text-xs text-[#706c64] mt-1">
                Personalize profile card gradients, appearance themes, and custom icon packs.
              </p>
            </div>
          </div>

      {/* ─── Profile Card Gradient Card ─── */}
      <div className="rounded-2xl bg-[#f8f6f0] p-6 shadow-sm space-y-4">
        <div>
          <div className="text-sm font-semibold text-[#1c1b18]">Profile Card Gradient</div>
          <div className="text-xs text-[#706c64] mt-0.5">
            Choose a gradient for your profile card. Hover any palette to preview it live.
          </div>
        </div>

        {/* Live preview and gradient picker */}
        <div className="grid grid-cols-[220px_1fr] gap-4 items-start max-[640px]:grid-cols-1">
          <div className="rounded-2xl bg-white border border-[#e8e4db] p-3.5 sticky top-0 max-[640px]:static">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#a09c94]">
              Card Preview
            </div>
            <svg
              viewBox="0 0 260 320"
              className="w-full rounded-[20px] border border-white/80 shadow-md"
              style={{ background: preview.background }}
            >
              <defs>
                <linearGradient id="pcp-avatar" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={preview.background} />
                  <stop offset="100%" stopColor={preview.accent} />
                </linearGradient>
              </defs>
              <rect
                x="10"
                y="248"
                width="240"
                height="80"
                rx="20"
                fill={preview.glow}
                opacity="0.5"
              />
              <circle cx="130" cy="78" r="34" fill="url(#pcp-avatar)" stroke="rgba(255,255,255,0.9)" strokeWidth="4" />
              <rect x="86" y="130" width="88" height="12" rx="6" fill="#111827" opacity="0.75" />
              <rect x="92" y="152" width="76" height="8" rx="4" fill="#111827" opacity="0.35" />
              <g>
                <rect x="34" y="196" width="18" height="18" rx="9" fill={preview.background} />
                <rect x="58" y="200" width="120" height="8" rx="4" fill="#111827" opacity="0.45" />
              </g>
              <g>
                <rect x="34" y="222" width="18" height="18" rx="9" fill={preview.background} />
                <rect x="58" y="226" width="140" height="8" rx="4" fill="#111827" opacity="0.45" />
              </g>
              <circle cx="226" cy="44" r="14" fill="rgba(255,255,255,0.6)" stroke={preview.accent} strokeWidth="2" />
              <rect x="220" y="41" width="12" height="6" rx="3" fill={preview.accent} />
            </svg>
            <div className="mt-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1c1b18] truncate">{preview.label}</span>
              <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: preview.glow }} />
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#e8e4db] p-3.5">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#a09c94]">
              Gradient Palette
            </div>
            <div className="max-h-[300px] space-y-3.5 overflow-y-auto pr-1.5 scrollbar-thin">
              {PROFILE_CARD_GRADIENTS_BY_CATEGORY.map(({ category, items }) => (
                <div key={category.id}>
                  <div className="mb-1.5">
                    <div className="text-xs font-bold text-[#1c1b18]">{category.label}</div>
                    <div className="text-[10px] text-[#706c64]">{category.tagline}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {items.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => apply(g)}
                        onMouseEnter={() => setHovered(g)}
                        onMouseLeave={() => setHovered(null)}
                        className={[
                          "group flex items-center gap-2 rounded-xl border p-1.5 text-left transition cursor-pointer",
                          selected.id === g.id
                            ? "border-[#1c1b18] bg-[#f8f6f0] shadow-sm"
                            : "border-[#e8e4db] hover:border-[#b0aca3] hover:bg-[#faf9f5]",
                        ].join(" ")}
                      >
                        <span
                          className="h-6 w-6 shrink-0 rounded-lg border border-white/80 shadow-xs"
                          style={{ background: g.background }}
                        />
                        <span className="flex-1 min-w-0">
                          <span className="block truncate text-[11px] font-semibold text-[#1c1b18]">{g.label}</span>
                        </span>
                        {selected.id === g.id && (
                          <Check size={11} className="shrink-0 text-[#1c1b18]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Custom Icons & Icon Packs Manager ─── */}
      <div className="rounded-2xl bg-[#f8f6f0] p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-[#1c1b18]">Imported Icons & Icon Packs</div>
            <div className="text-xs text-[#706c64] mt-0.5">
              Import SVG or PNG icon packs. When you import with a category name, a new icon category appears in the Page Icon Picker.
            </div>
          </div>
          {iconUploadSuccess && (
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-xl">
              ✓ {iconUploadSuccess}
            </span>
          )}
        </div>

        <div className="p-4 rounded-xl bg-white border border-[#e8e4db] space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={catDraft}
              onChange={(e) => setCatDraft(e.target.value)}
              placeholder="Category Name (e.g. Company Brands, Product Badges)..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-[#f8f6f0] border border-[#e8e4db] text-xs text-[#1c1b18] placeholder:text-[#a09c94] outline-none focus:border-[#1c1b18] transition font-medium"
            />
            <label className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1c1b18] hover:bg-black text-white text-xs font-semibold cursor-pointer shadow-sm active:scale-95 transition">
              <Camera size={13} />
              <span>Import Icon Files</span>
              <input
                type="file"
                multiple
                accept="image/*,.svg"
                className="hidden"
                onChange={handleImportFiles}
              />
            </label>
          </div>

          {customIcons.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#706c64] border border-dashed border-[#dcd7cb] rounded-xl bg-[#faf9f5]">
              No custom icons imported yet. Choose icon files above to import.
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              {categories.map((cat) => {
                const iconsInCat = customIcons.filter(i => (i.category || "Custom") === cat);
                return (
                  <div key={cat} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#1c1b18]">
                      <span className="flex items-center gap-1.5">📁 {cat} ({iconsInCat.length})</span>
                    </div>
                    <div className="grid grid-cols-8 gap-2 p-2 rounded-xl bg-[#f8f6f0] border border-[#e8e4db]">
                      {iconsInCat.map((icon) => (
                        <div key={icon.id} className="relative group/ic h-10 w-10 rounded-lg bg-white border border-[#e8e4db] p-1 flex items-center justify-center">
                          <img src={icon.url} alt={icon.name} className="w-full h-full object-contain" />
                          <button
                            onClick={() => {
                              removeImportedIcon(icon.id);
                              setCustomIcons(getImportedIcons());
                            }}
                            className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-rose-500 text-white text-[9px] grid place-items-center opacity-0 group-hover/ic:opacity-100 transition shadow-xs cursor-pointer"
                            title="Delete icon"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </div>
      )}
    </div>
  );
}


function ThemesSettingsSection({ onToast }: { onToast: (msg: string) => void }) {
  const [{ theme: appTheme, studioTheme }, { applyStudioTheme, resetStudioTheme }] = useTheme();
  const [brief, setBrief] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const windowMode: "light" | "dark" = appTheme === "dark" ? "dark" : "light";

  const themes = useMemo(() => resolveThemeList(), [refreshTick]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = brief.trim();
    if (!trimmed) return;
    const created = buildStudioThemeFromBrief(trimmed, windowMode);
    saveStoredTheme(created, "project");
    applyStudioTheme({ ...created, scope: "ai_space" });
    setBrief("");
    setRefreshTick((t) => t + 1);
    onToast(`Created and applied ${created.name}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-[#1c1b18] dark:text-foreground">Theme Studio</h3>
          <p className="text-xs text-[#6f6b63] dark:text-muted-foreground mt-0.5">
            Calm AI Space &amp; workspace themes with margin art. Use <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10">/custom-theme</code> in AI Space.
          </p>
        </div>
        {studioTheme && (
          <button
            type="button"
            onClick={() => {
              resetStudioTheme();
              onToast("Restored default Noska theme");
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#e2ddd2] dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
          >
            Reset to Default
          </button>
        )}
      </div>

      <form onSubmit={handleCreate} className="rounded-xl border border-[#e6e1d7] dark:border-white/10 bg-[#faf8f4] dark:bg-white/5 p-3.5 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#1c1b18] dark:text-foreground">
          <Sparkles size={14} className="text-purple-500" />
          <span>Create with AI</span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder='Describe a theme, e.g. "matcha paper garden" or "midnight lagoon"...'
            className="flex-1 px-3 py-2 rounded-lg text-xs bg-white dark:bg-black/30 border border-[#e2ddd2] dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-purple-500/30"
          />
          <button
            type="submit"
            disabled={!brief.trim()}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#1c1b18] text-white dark:bg-white dark:text-black disabled:opacity-40 hover:opacity-90 transition cursor-pointer"
          >
            Create &amp; Apply
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {themes.map(({ theme: item, source }) => {
          const isActive = studioTheme?.slug === item.slug;
          const compat = checkModeCompatibility(item, windowMode);
          return (
            <div
              key={item.slug}
              className={`rounded-xl border overflow-hidden transition ${
                isActive
                  ? "border-purple-500 ring-2 ring-purple-500/25"
                  : "border-[#e6e1d7] dark:border-white/10"
              }`}
            >
              <div className="relative h-28 w-full overflow-hidden">
                <ThemeStudioLayers theme={item} contained />
                <div className="relative z-10 h-full p-3 flex flex-col justify-between pointer-events-none">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: item.palette.surface,
                        color: item.palette.text,
                      }}
                    >
                      {item.mode} · {source}
                    </span>
                    {isActive && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-600 text-white">
                        Active
                      </span>
                    )}
                  </div>
                  <div
                    className="self-end px-2.5 py-1 text-[11px] font-medium shadow-xs"
                    style={{
                      backgroundColor: item.palette.surface,
                      color: item.palette.text,
                      borderRadius: `${item.chrome.bubble.radius}px`,
                      border: `1px solid ${item.chrome.bubble.border}`,
                    }}
                  >
                    {item.name}
                  </div>
                </div>
              </div>

              <div className="p-3 bg-white dark:bg-[#1c1c20] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#1c1b18] dark:text-foreground truncate">{item.name}</div>
                  <div className="text-[11px] text-[#6f6b63] dark:text-muted-foreground truncate">
                    {compat.matches ? item.slug : compat.message}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!compat.matches) {
                        onToast(compat.message || "Mode mismatch");
                        return;
                      }
                      applyStudioTheme({ ...item, scope: "ai_space" }, { preview: true });
                      onToast(`Previewing ${item.name} (Esc to revert)`);
                    }}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium border border-[#e2ddd2] dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!compat.matches) {
                        onToast(compat.message || "Mode mismatch");
                        return;
                      }
                      applyStudioTheme({ ...item, scope: "ai_space" });
                      onToast(`Applied ${item.name}`);
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#1c1b18] text-white dark:bg-white dark:text-black hover:opacity-90 transition cursor-pointer"
                  >
                    Apply
                  </button>
                  {source !== "builtin" && (
                    <button
                      type="button"
                      onClick={() => {
                        removeStoredTheme(item.slug, source);
                        if (isActive) resetStudioTheme();
                        setRefreshTick((t) => t + 1);
                        onToast(`Removed ${item.name}`);
                      }}
                      className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                      title="Remove theme"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


function DesignSettingsSection({ onToast }: { onToast: (msg: string) => void }) {
  const [settings, setSettings] = useState<DesignSettings>(() => loadDesignSettings());

  const update = (next: DesignSettings) => {
    setSettings(next);
    saveDesignSettings(next);
  };

  const dialMeta: Array<{
    key: keyof DesignSettings["dials"];
    label: string;
    low: string;
    high: string;
  }> = [
    { key: "variance", label: "Design Variance", low: "1 · Symmetric", high: "10 · Editorial" },
    { key: "motion", label: "Motion Intensity", low: "1 · Static", high: "10 · Choreographed" },
    { key: "density", label: "Visual Density", low: "1 · Airy", high: "10 · Cockpit" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-[#1c1b18] dark:text-foreground">Design-Skill</h3>
          <p className="text-xs text-[#6f6b63] dark:text-muted-foreground mt-0.5">
            Controls Noska AI&apos;s UI design workflow, dials, and accessibility/anti-slop checks.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => {
              update({ ...settings, enabled: e.target.checked });
              onToast(e.target.checked ? "Design-Skill enabled" : "Design-Skill disabled");
            }}
            className="rounded border-black/20"
          />
          <span>Enabled</span>
        </label>
      </div>

      <div className="space-y-4 rounded-xl border border-[#e6e1d7] dark:border-white/10 bg-[#faf8f4] dark:bg-white/5 p-4">
        {dialMeta.map((dial) => (
          <div key={dial.key} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1c1b18] dark:text-foreground">{dial.label}</span>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-black/5 dark:bg-white/10">
                {settings.dials[dial.key]} / 10
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={settings.dials[dial.key]}
              onChange={(e) =>
                update({
                  ...settings,
                  dials: { ...settings.dials, [dial.key]: Number(e.target.value) },
                })
              }
              className="w-full accent-[#1c1b18] dark:accent-white cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#6f6b63] dark:text-muted-foreground">
              <span>{dial.low}</span>
              <span>{dial.high}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6e1d7] dark:border-white/10 p-4">
        <div className="text-xs space-y-0.5">
          <div className="font-semibold text-[#1c1b18] dark:text-foreground">Skill Definition</div>
          <code className="text-[11px] text-[#6f6b63] dark:text-muted-foreground">
            .noska/skills/design-skill/SKILL.md
          </code>
        </div>
        <button
          type="button"
          onClick={() => {
            try {
              navigator.clipboard?.writeText("/design system");
            } catch {
              // ignore clipboard errors
            }
            window.dispatchEvent(new CustomEvent("noska:design-command", { detail: "/design system" }));
            onToast("Copied '/design system' — paste in AI Space to generate DESIGN.md");
          }}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#1c1b18] text-white dark:bg-white dark:text-black hover:opacity-90 transition cursor-pointer"
        >
          Generate DESIGN.md
        </button>
      </div>
    </div>
  );
}
