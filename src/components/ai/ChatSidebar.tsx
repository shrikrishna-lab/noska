import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import PageIcon from "../PageIcon";
import { SPRING_PRESETS, useReducedMotion, motionSafe } from "@/features/motion/MotionSystem";
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, MessageSquare, Pin, Archive, ArchiveRestore,
  MoreHorizontal, Trash2, Copy, Edit3, Sparkles, ChevronDown,
  ChevronRight, FileText, Bot, Sliders, Layers, Terminal,
  Code2, Check, X, Settings2, Share2, Folder, FolderPlus,
  HardDrive, BarChart3, Key, Palette
} from 'lucide-react';
import type { AIChat, Page } from '../../lib/supabaseService';
import AIAnalyticsDashboard from './AIAnalyticsDashboard';
import ThemesModal from './ThemesModal';

interface ChatSidebarProps {
  chats: AIChat[];
  activeChatId?: string | null;
  pages?: Page[];
  activePageId?: string;
  currentAgentName?: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onSelectPage?: (page: Page) => void;
  onNewPage?: () => void;
  onOpenKeyModal?: () => void;
  onOpenAgentMenu?: () => void;
  onOpenStudio?: () => void;
  studioOpen?: boolean;
  onRename?: (id: string, name: string) => void;
  onArchive?: (id: string) => void;
  onDelete?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onTogglePin?: (id: string) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  filter?: string;
  onFilterChange?: (filter: string) => void;
  workspaceName?: string;
  userName?: string;
  userAvatar?: string | null;
  userEmail?: string | null;
  userId?: string | null;
}

function timeGroup(dateStr?: string | null): string {
  if (!dateStr) return 'Recent';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'Recent';
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startYesterday = new Date(startToday.getTime() - 86400000);
  const startWeek = new Date(startToday.getTime() - 7 * 86400000);

  if (d >= startToday) return 'Today';
  if (d >= startYesterday) return 'Yesterday';
  if (d >= startWeek) return 'This Week';
  return 'Earlier';
}

function ChatItem({
  chat,
  active,
  pages = [],
  onSelect,
  onRename,
  onArchive,
  onDelete,
  onDuplicate,
  onTogglePin,
  onMoveToPage
}: {
  chat: AIChat;
  active: boolean;
  pages?: Page[];
  onSelect: (id: string) => void;
  onRename?: (id: string, name: string) => void;
  onArchive?: (id: string) => void;
  onDelete?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onTogglePin?: (id: string) => void;
  onMoveToPage?: (chatId: string, pageId: string) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<'main' | 'project'>('main');
  const [openUpward, setOpenUpward] = useState(false);
  const [menuCoords, setMenuCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [name, setName] = useState(chat.name || 'Conversation');
  const [pressed, setPressed] = useState(false);
  // Apple-level polish includes honouring the OS motion preference; the sidebar
  // previously ran every transition regardless.
  const reducedMotion = useReducedMotion();

  const handleRename = () => {
    if (name.trim() && name !== chat.name) {
      onRename?.(chat.id, name.trim());
    }
    setRenaming(false);
  };

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    setMenuOpen(false);
  };

  const handleToggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const upward = spaceBelow < 240;
    setOpenUpward(upward);
    const menuWidth = 192;
    const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
    const top = upward ? Math.max(8, rect.top - 224) : Math.min(window.innerHeight - 230, rect.bottom + 4);
    setMenuCoords({ top, left });
    setMenuOpen(!menuOpen);
    setMenuView('main');
  };

  return (
    <div className="relative group px-1 py-0.5">
      {/* Was a clickable <div>: not focusable, no keyboard activation, and no
          way to show a focus ring — so the chat list was unreachable without a
          mouse. Now a real button with press feedback and explicit transition
          properties (transition-all animates every property, including layout
          ones, which is what causes the jank on long lists). */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(chat.id)}
        aria-current={active ? "true" : undefined}
        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl cursor-pointer text-left select-none
          transition-[background-color,border-color,color,transform] duration-150 ease-out
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50
          ${pressed ? "scale-[0.98]" : "scale-100"}
          ${active
            ? 'bg-[#ede8df] dark:bg-white/10 border border-[#dcd0bc] dark:border-white/15 text-[#1c1b18] dark:text-white font-semibold'
            : 'text-[var(--text-secondary)] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df]/60 dark:hover:bg-white/10 border border-transparent'
          }`}
        onPointerDown={() => { if (!reducedMotion) setPressed(true); }}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(chat.id); }
          if (e.key === "F2") { e.preventDefault(); setRenaming(true); }
        }}
        onDoubleClick={() => setRenaming(true)}
      >
        <div className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 text-xs ${active ? 'text-[#1c1b18] dark:text-white font-bold' : 'text-[var(--muted)]'
          }`}>
          {chat.pinned ? <Pin size={12} className="text-[#1c1b18] dark:text-white" /> : <MessageSquare size={12} />}
        </div>

        <div className="flex-1 min-w-0">
          {renaming ? (
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={handleRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRename();
                if (e.key === 'Escape') setRenaming(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-[var(--surface-3)] rounded px-1.5 py-0.5 text-xs text-[var(--text)] outline-none border border-[var(--accent)]"
            />
          ) : (
            <div className="truncate text-xs font-normal">
              {chat.name || 'Conversation'}
            </div>
          )}
        </div>

        {/* Action Menu Trigger. opacity-0 group-hover:opacity-100 hid this from
            keyboard users entirely — focusing it via Tab left it invisible.
            group-focus-within restores it whenever the row has focus. */}
        <button
          type="button"
          onClick={handleToggleMenu}
          className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-3)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50 transition-opacity cursor-pointer shrink-0"
          title="More options"
          aria-label={`More options for ${chat.name || "Conversation"}`}
        >
          <MoreHorizontal size={13} />
        </button>
      </div>

      {/* Floating Context Menu via Portal (never clipped by sidebar overflow) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-[120]"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                    setMenuView('main');
                  }}
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: openUpward ? 4 : -2 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: openUpward ? 4 : -2 }}
                  transition={{ duration: 0.12 }}
                  onClick={(e) => e.stopPropagation()}
                  style={{ top: menuCoords.top, left: menuCoords.left }}
                  className="fixed w-48 rounded-2xl border border-[#e8e4db] dark:border-white/10 bg-[#ffffff] dark:bg-[#1e1e22] p-1.5 shadow-2xl backdrop-blur-2xl z-[130] text-left space-y-0.5 font-sans"
                >
              {menuView === 'main' ? (
                <>
                  {/* Share */}
                  <button
                    type="button"
                    onClick={handleShare}
                    className="flex items-center justify-between w-full px-2.5 py-1.5 text-xs text-[#1c1b18] dark:text-[#ececec] hover:bg-[#ede8df] dark:hover:bg-white/10 rounded-xl transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Share2 size={13} className="text-[#706c64] dark:text-[#a09c94]" />
                      <span>Share</span>
                    </div>
                  </button>

                  {/* Rename */}
                  <button
                    type="button"
                    onClick={() => {
                      setRenaming(true);
                      setMenuOpen(false);
                    }}
                    className="flex items-center justify-between w-full px-2.5 py-1.5 text-xs text-[#1c1b18] dark:text-[#ececec] hover:bg-[#ede8df] dark:hover:bg-white/10 rounded-xl transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Edit3 size={13} className="text-[#706c64] dark:text-[#a09c94]" />
                      <span>Rename</span>
                    </div>
                    <span className="text-[10px] text-[#a09c94] font-mono">R</span>
                  </button>

                  <div className="my-1 border-t border-[#e8e4db] dark:border-white/10" />

                  {/* Pin Chat */}
                  <button
                    type="button"
                    onClick={() => {
                      onTogglePin?.(chat.id);
                      setMenuOpen(false);
                    }}
                    className="flex items-center justify-between w-full px-2.5 py-1.5 text-xs text-[#1c1b18] dark:text-[#ececec] hover:bg-[#ede8df] dark:hover:bg-white/10 rounded-xl transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Pin size={13} className={chat.pinned ? 'text-[#1c1b18] dark:text-white' : 'text-[#706c64] dark:text-[#a09c94]'} />
                      <span>{chat.pinned ? 'Unpin chat' : 'Pin chat'}</span>
                    </div>
                    <span className="text-[10px] text-[#a09c94] font-mono">P</span>
                  </button>

                  {/* Archive */}
                  <button
                    type="button"
                    onClick={() => {
                      onArchive?.(chat.id);
                      setMenuOpen(false);
                    }}
                    className="flex items-center justify-between w-full px-2.5 py-1.5 text-xs text-[#1c1b18] dark:text-[#ececec] hover:bg-[#ede8df] dark:hover:bg-white/10 rounded-xl transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Archive size={13} className="text-[#706c64] dark:text-[#a09c94]" />
                      <span>{chat.archived ? 'Unarchive' : 'Archive'}</span>
                    </div>
                  </button>

                  {/* Delete */}
                  <button
                    type="button"
                    onClick={() => {
                      onDelete?.(chat.id);
                      setMenuOpen(false);
                    }}
                    className="flex items-center justify-between w-full px-2.5 py-1.5 text-xs text-red-500 hover:bg-red-500/10 rounded-xl transition cursor-pointer font-medium"
                  >
                    <div className="flex items-center gap-2">
                      <Trash2 size={13} className="text-red-500" />
                      <span>Delete</span>
                    </div>
                    <span className="text-[10px] text-red-400/80 font-mono">D</span>
                  </button>

                  <div className="my-1 border-t border-[#e8e4db] dark:border-white/10" />

                  {/* Move to Project Trigger */}
                  <button
                    type="button"
                    onClick={() => setMenuView('project')}
                    className="flex items-center justify-between w-full px-2.5 py-1.5 text-xs text-[#1c1b18] dark:text-[#ececec] hover:bg-[#ede8df] dark:hover:bg-white/10 rounded-xl transition cursor-pointer whitespace-nowrap"
                  >
                    <div className="flex items-center gap-2">
                      <Folder size={13} className="text-[#706c64] dark:text-[#a09c94] shrink-0" />
                      <span>Move to project</span>
                    </div>
                    <ChevronRight size={12} className="text-[#a09c94] shrink-0 ml-2" />
                  </button>
                </>
              ) : (
                /* Projects Submenu View */
                <div className="space-y-1">
                  <div className="flex items-center justify-between px-1 py-1 border-b border-[#e8e4db] dark:border-white/10 mb-1">
                    <button
                      type="button"
                      onClick={() => setMenuView('main')}
                      className="flex items-center gap-1 text-[11px] font-semibold text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white transition cursor-pointer"
                    >
                      <ChevronRight size={12} className="rotate-180" />
                      <span>Projects</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setMenuView('main');
                    }}
                    className="flex items-center gap-2 w-full px-2 py-1.5 text-xs text-[#1c1b18] dark:text-[#ececec] hover:bg-[#ede8df] dark:hover:bg-white/10 rounded-xl transition cursor-pointer font-medium"
                  >
                    <FolderPlus size={13} className="text-[#1c1b18] dark:text-white" />
                    <span>New project</span>
                  </button>

                  <div className="my-1 border-t border-[#e8e4db] dark:border-white/10" />

                  <div className="max-h-40 overflow-y-auto scrollbar-thin space-y-0.5">
                    {pages.length === 0 ? (
                      <div className="px-2 py-2 text-[11px] text-[#a09c94] text-center">
                        No projects found
                      </div>
                    ) : (
                      pages.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            onMoveToPage?.(chat.id, p.id);
                            setMenuOpen(false);
                            setMenuView('main');
                          }}
                          className="flex items-center gap-2 w-full px-2 py-1.5 text-xs text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df] dark:hover:bg-white/10 rounded-xl transition cursor-pointer truncate"
                        >
                          <Folder size={12} className="shrink-0 text-[#a09c94]" />
                          <span className="truncate">{getSafePageTitle(p.title)}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
                </motion.div>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}

function getSafePageTitle(title?: string | null): string {
  if (!title || typeof title !== 'string') return 'Untitled';
  const t = title.trim();
  if (t.startsWith('data:') || t.startsWith('http://') || t.startsWith('https://') || t.startsWith('<svg') || t.includes('%3Csvg')) {
    return 'Untitled';
  }
  return t || 'Untitled';
}

/**
 * Page icon for the chat sidebar list.
 *
 * Was a third copy of the URL/lucide/text decision — this one used
 * `object-contain` where AIPanel's twin used `object-cover`, and neither
 * understood the `lucide:` prefix, so identifiers leaked as visible text.
 * Defers to the single PageIcon implementation.
 */
function renderPageIcon(icon?: string | null) {
  return <PageIcon icon={icon} size={14} fallback={<span className="text-xs leading-none shrink-0">📄</span>} />;
}

export default function ChatSidebar({
  chats = [],
  activeChatId,
  pages = [],
  activePageId,
  currentAgentName = "Assistant",
  onSelect,
  onNew,
  onSelectPage,
  onNewPage,
  onOpenKeyModal,
  onOpenAgentMenu,
  onOpenStudio,
  studioOpen = false,
  onRename,
  onArchive,
  onDelete,
  onDuplicate,
  onTogglePin,
  searchQuery = "",
  onSearchChange,
  filter = "all",
  onFilterChange,
  workspaceName = "Workspace",
  userName = "Krishna Handibags",
  userAvatar,
  userEmail,
  userId
}: ChatSidebarProps) {
  const reducedMotion = useReducedMotion();
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [pinnedOpen, setPinnedOpen] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [themesOpen, setThemesOpen] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);

  // Resolve real user identity from Noska profile props
  const realDisplayName = userName || workspaceName || 'Workspace User';
  const realEmail = userEmail || workspaceName || 'Workspace';
  const realImageUrl = userAvatar || null;

  const isImageAvatar = typeof realImageUrl === 'string' && (realImageUrl.startsWith('http://') || realImageUrl.startsWith('https://') || realImageUrl.startsWith('data:') || realImageUrl.startsWith('blob:'));
  const isEmojiAvatar = typeof realImageUrl === 'string' && realImageUrl.length > 0 && !isImageAvatar && realImageUrl !== '👤';
  const initials = realDisplayName ? realDisplayName.replace(/^@/, '').slice(0, 2).toUpperCase() : 'WU';

  const pinnedChats = useMemo(() => chats.filter(c => c.pinned && !c.archived), [chats]);

  const filteredChats = useMemo(() => {
    return chats.filter((c) => {
      if (filter === 'pinned' && !c.pinned) return false;
      if (filter === 'archived' && !c.archived) return false;
      if (filter === 'all' && c.archived) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchTitle = (c.name || '').toLowerCase().includes(query);
        const matchPage = (c.pageTitle || '').toLowerCase().includes(query);
        if (!matchTitle && !matchPage) return false;
      }
      return true;
    });
  }, [chats, filter, searchQuery]);

  // Group by date
  const grouped = useMemo(() => {
    const groups: Record<string, AIChat[]> = {};
    for (const chat of filteredChats) {
      const g = timeGroup(chat.updatedAt || chat.createdAt);
      if (!groups[g]) groups[g] = [];
      groups[g].push(chat);
    }
    return groups;
  }, [filteredChats]);

  return (
    <motion.div
      // The sidebar previously appeared with no transition at all, which is the
      // other half of why it never felt native: everything inside animated
      // (hover, press) but the surface itself did not arrive. A short slide on
      // the inline axis only — not a scale, which would distort the type.
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={motionSafe({ type: "spring", stiffness: 400, damping: 40, mass: 1 }, reducedMotion)}
      className="flex flex-col h-full bg-[#faf9f6] dark:bg-[#141416] border-r border-[#e8e4db] dark:border-white/10 select-none text-[#1c1b18] dark:text-[#ececec] w-full overflow-hidden"
      // A docked rail reads as a distinct material layer when its surface is
      // slightly translucent and saturated rather than an opaque slab.
      style={{ backdropFilter: "blur(20px) saturate(150%)", WebkitBackdropFilter: "blur(20px) saturate(150%)" }}
    >
      {/* 1. Clean Noska AI Header */}
      <div className="px-3.5 py-3 border-b border-[#e8e4db] dark:border-white/10 shrink-0 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-lg bg-[#141416] dark:bg-[#1c1c20] border border-black/10 dark:border-white/15 flex items-center justify-center shrink-0">
            {/* Mini Nori Mascot Icon */}
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect x="5" y="1" width="2" height="2" fill="#bef264" />
              <rect x="9" y="1" width="2" height="2" fill="#bef264" />
              <rect x="3" y="3" width="10" height="8" rx="1.5" fill="#1f9d73" />
              <rect x="4" y="4" width="8" height="4" fill="#141416" />
              <rect x="5" y="5" width="2" height="2" fill="#bef264" />
              <rect x="9" y="5" width="2" height="2" fill="#bef264" />
              <rect x="3" y="11" width="2" height="3" fill="#11664a" />
              <rect x="6" y="11" width="2" height="3" fill="#11664a" />
              <rect x="8" y="11" width="2" height="3" fill="#11664a" />
              <rect x="11" y="11" width="2" height="3" fill="#11664a" />
            </svg>
          </div>
          <span className="font-serif text-base font-normal text-[#1c1b18] dark:text-white tracking-tight">
            Noska AI
          </span>
        </div>
      </div>

      {/* 2. Top Primary Action Buttons */}
      <div className="px-2 pt-2 pb-1 space-y-0.5 shrink-0">
        {/* + New Chat Action */}
        <button
          type="button"
          onClick={onNew}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#1c1b18] dark:text-white hover:bg-[#ede8df] dark:hover:bg-white/10 transition-[background-color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c1b18]/40 motion-reduce:transition-none cursor-pointer group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-5 h-5 rounded-lg bg-[#ede8df] dark:bg-white/10 text-[#1c1b18] dark:text-white border border-[#e8e4db] dark:border-white/10 flex items-center justify-center shrink-0">
              <Plus size={12} />
            </div>
            <span>New chat</span>
          </div>
          <span className="text-[10px] text-[#8c887f] font-mono group-hover:text-[#1c1b18] dark:group-hover:text-white">⌘K</span>
        </button>

        {/* AI Agents Switcher */}
        <button
          type="button"
          onClick={onOpenAgentMenu}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#1c1b18] dark:text-white hover:bg-[#ede8df] dark:hover:bg-white/10 transition-[background-color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c1b18]/40 motion-reduce:transition-none cursor-pointer group"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-5 h-5 rounded-lg bg-[#ede8df] dark:bg-white/10 text-[#1c1b18] dark:text-white border border-[#e8e4db] dark:border-white/10 flex items-center justify-center shrink-0">
              <Bot size={12} />
            </div>
            <span>AI Agents</span>
          </div>
          <span className="min-w-[68px] text-center text-[10.5px] font-medium px-2.5 py-0.5 rounded-full bg-[#E3CFB3]/55 dark:bg-white/10 text-[#1c1b18] dark:text-white border border-[#dcd0bc] dark:border-white/15 max-w-[110px] truncate">
            {currentAgentName || "Noska AI"}
          </span>
        </button>

        {/* Noska Studio Full-Screen Launcher */}
        {onOpenStudio && (
          <button
            type="button"
            onClick={onOpenStudio}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium transition-[background-color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c1b18]/40 motion-reduce:transition-none cursor-pointer group ${
              studioOpen
                ? "bg-[#1c1b18] text-[#faf8f4] dark:bg-white dark:text-[#141414]"
                : "text-[#1c1b18] dark:text-white hover:bg-[#ede8df] dark:hover:bg-white/10"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                  studioOpen
                    ? "bg-white/15 border-white/25 text-white dark:bg-black/10 dark:border-black/20 dark:text-[#141414]"
                    : "bg-[#ede5d4] dark:bg-white/10 text-[#1c1b18] dark:text-white border-[#d8ceb8] dark:border-white/15 group-hover:bg-[#e3d7be]"
                }`}
              >
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <rect x="2" y="2" width="5" height="5" rx="1.4" stroke="currentColor" strokeWidth="1.4" />
                  <rect x="9" y="2" width="5" height="5" rx="1.4" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.4" />
                  <rect x="2" y="9" width="5" height="5" rx="1.4" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M11.5 9.2V13.8M9.2 11.5H13.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </div>
              <span>Noska Studio</span>
            </div>
            <span
              className={`min-w-[68px] text-center text-[10.5px] font-medium px-2.5 py-0.5 rounded-full border ${
                studioOpen
                  ? "bg-white/15 border-white/25 text-white dark:bg-black/10 dark:border-black/20 dark:text-[#141414]"
                  : "bg-[#E3CFB3]/55 dark:bg-white/10 text-[#1c1b18] dark:text-white border-[#dcd0bc] dark:border-white/15"
              }`}
            >
              Studio
            </span>
          </button>
        )}
      </div>

      <div className="mx-3 my-1.5 h-[1px] bg-[#e8e4db] dark:bg-white/10 shrink-0" />

      {/* 3. Scrollable Middle Lists */}
      <div className="flex-1 overflow-y-auto scrollbar-thin px-2 space-y-3">
        {/* Projects Section */}
        {pages.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2 py-1">
              <button
                type="button"
                onClick={() => setProjectsOpen(!projectsOpen)}
                className="flex items-center gap-1 text-[11px] font-semibold text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50 rounded-md px-1 -mx-1"
                aria-expanded={projectsOpen}
              >
                <span>Projects</span>
                <ChevronDown
                  size={12}
                  className={`transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${projectsOpen ? '' : '-rotate-90'}`}
                />
              </button>

              <button
                type="button"
                onClick={onNewPage}
                className="p-1 rounded-md text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df] dark:hover:bg-white/10 transition-[background-color,color,transform] duration-150 ease-out active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50 cursor-pointer"
                title="New project document"
                aria-label="New project document"
              >
                <Plus size={12} />
              </button>
            </div>

            {/* Was `{projectsOpen && …}` — an instant mount/unmount, so the
                chevron rotated while the content snapped, which is the tell
                that a collapse is not native-feeling. Animating height keeps the
                motion continuous in both directions. */}
            <AnimatePresence initial={false}>
              {projectsOpen && (
                <motion.div
                  key="projectsOpen"
                  initial={reducedMotion ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={motionSafe(SPRING_PRESETS.panel, reducedMotion)}
                  style={{ overflow: "hidden" }}
                >
                  <div className="space-y-0.5">
                    {pages.map((p) => {
                      const safeTitle = getSafePageTitle(p.title);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectPage?.(p)}
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left text-xs transition-colors cursor-pointer ${p.id === activePageId
                              ? 'bg-[#ede8df] dark:bg-white/10 text-[#1c1b18] dark:text-white font-semibold'
                              : 'text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df]/60 dark:hover:bg-white/10'
                            }`}
                        >
                          {renderPageIcon(p.icon)}
                          <span className="truncate">{safeTitle}</span>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Pinned Section */}
        {pinnedChats.length > 0 && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setPinnedOpen(!pinnedOpen)}
              aria-expanded={pinnedOpen}
              className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50 rounded-lg"
            >
              <span className="flex items-center gap-1">
                <span>Pinned</span>
                <ChevronDown size={12} className={`transition-transform duration-200 ${pinnedOpen ? '' : '-rotate-90'}`} />
              </span>
              <span className="text-[10px] font-mono">{pinnedChats.length}</span>
            </button>

            <AnimatePresence initial={false}>
              {pinnedOpen && (
                <motion.div
                  key="pinnedOpen"
                  initial={reducedMotion ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={motionSafe(SPRING_PRESETS.panel, reducedMotion)}
                  style={{ overflow: "hidden" }}
                >
                  <div className="space-y-0.5">
                    {pinnedChats.map((c) => (
                      <ChatItem
                        key={c.id}
                        chat={c}
                        active={c.id === activeChatId}
                        pages={pages}
                        onSelect={onSelect}
                        onRename={onRename}
                        onArchive={onArchive}
                        onDelete={onDelete}
                        onDuplicate={onDuplicate}
                        onTogglePin={onTogglePin}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Chats & Tasks Section */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2 py-1 relative">
            <button
              type="button"
              onClick={() => setHistoryOpen(!historyOpen)}
              aria-expanded={historyOpen}
              className="flex items-center gap-1 text-[11px] font-semibold text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50 rounded-md px-1 -mx-1"
            >
              <span>Chats and tasks</span>
              <ChevronDown
                size={12}
                className={`transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${historyOpen ? '' : '-rotate-90'}`}
              />
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowSearch(!showSearch)}
                className={`p-1 rounded-md transition-[background-color,color,transform] duration-150 ease-out active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c1b18]/40 cursor-pointer ${showSearch
                    ? 'text-[#1c1b18] dark:text-white bg-[#E3CFB3]/55 dark:bg-white/15'
                    : 'text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df] dark:hover:bg-white/10'
                  }`}
                aria-expanded={showSearch}
                aria-label="Search conversations"
                title="Search conversations"
              >
                <Search size={12} />
              </button>

              {/* Sliders / Filter & Settings Menu Button */}
              <button
                type="button"
                onClick={() => setShowFilterMenu(!showFilterMenu)}
                className={`p-1 rounded-md transition cursor-pointer ${showFilterMenu || filter !== 'all'
                    ? 'text-[#1c1b18] dark:text-white bg-[#E3CFB3]/55 dark:bg-white/15'
                    : 'text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df] dark:hover:bg-white/10'
                  }`}
                title="Filter and chat settings"
              >
                <Sliders size={12} />
              </button>
            </div>

            {/* Filter & Settings Popover Dropdown */}
            <AnimatePresence>
              {showFilterMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowFilterMenu(false)}
                  />
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.12 }}
                    className="absolute right-2 top-full mt-1 w-44 rounded-2xl border border-[#e8e4db] dark:border-white/10 bg-[#ffffff] dark:bg-[#1c1c20] p-1.5 shadow-2xl backdrop-blur-2xl z-50 text-left space-y-0.5"
                  >
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#a09c94] font-mono">
                      Filter Views
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onFilterChange?.('all');
                        setShowFilterMenu(false);
                      }}
                      className={`flex items-center justify-between w-full px-2.5 py-1.5 text-xs rounded-xl transition cursor-pointer ${filter === 'all'
                          ? 'bg-[#E3CFB3]/45 dark:bg-white/15 text-[#1c1b18] dark:text-white font-semibold'
                          : 'text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df] dark:hover:bg-white/10'
                        }`}
                    >
                      <div className="flex items-center gap-2">
                        <MessageSquare size={12} />
                        <span>All Chats</span>
                      </div>
                      {filter === 'all' && <Check size={12} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onFilterChange?.('pinned');
                        setShowFilterMenu(false);
                      }}
                      className={`flex items-center justify-between w-full px-2.5 py-1.5 text-xs rounded-xl transition cursor-pointer ${filter === 'pinned'
                          ? 'bg-[#E3CFB3]/45 dark:bg-white/15 text-[#1c1b18] dark:text-white font-semibold'
                          : 'text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df] dark:hover:bg-white/10'
                        }`}
                    >
                      <div className="flex items-center gap-2">
                        <Pin size={12} />
                        <span>Pinned Only</span>
                      </div>
                      {filter === 'pinned' && <Check size={12} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onFilterChange?.('archived');
                        setShowFilterMenu(false);
                      }}
                      className={`flex items-center justify-between w-full px-2.5 py-1.5 text-xs rounded-xl transition cursor-pointer ${filter === 'archived'
                          ? 'bg-[#E3CFB3]/45 dark:bg-white/15 text-[#1c1b18] dark:text-white font-semibold'
                          : 'text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df] dark:hover:bg-white/10'
                        }`}
                    >
                      <div className="flex items-center gap-2">
                        <Archive size={12} />
                        <span>Archived</span>
                      </div>
                      {filter === 'archived' && <Check size={12} />}
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* Collapsible Search Input */}
          {showSearch && (
            <div className="px-1 py-1">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#ede8df] dark:bg-[#202024] border border-[#e8e4db] dark:border-white/10 focus-within:border-[var(--accent)] transition-colors">
                <Search size={11} className="text-[#a09c94] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  placeholder="Search history..."
                  className="w-full bg-transparent text-xs text-[var(--text)] border-none outline-none ring-0 shadow-none focus:outline-none focus:ring-0 focus:border-none placeholder:text-[#a09c94] p-0"
                  style={{ outline: 'none', border: 'none', boxShadow: 'none' }}
                />
                {searchQuery && (
                  <button onClick={() => onSearchChange?.('')} className="text-[#a09c94] hover:text-[var(--text)] cursor-pointer">
                    <X size={11} />
                  </button>
                )}
              </div>
            </div>
          )}

          <AnimatePresence initial={false}>
            {historyOpen && (
              <motion.div
                key="historyOpen"
                initial={reducedMotion ? false : { height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={motionSafe(SPRING_PRESETS.panel, reducedMotion)}
                style={{ overflow: "hidden" }}
              >
                <div className="space-y-2.5 pt-0.5">
                  {Object.keys(grouped).length === 0 ? (
                    <div className="text-center py-6 text-xs text-[#a09c94]">
                      No conversation history
                    </div>
                  ) : (
                    Object.entries(grouped).map(([groupName, groupChats]) => (
                      <div key={groupName} className="space-y-0.5">
                        <div className="px-2.5 pt-1.5 pb-0.5 text-[11px] font-medium text-[#8c887f]">
                          {groupName}
                        </div>
                        {groupChats.map((c) => (
                          <ChatItem
                            key={c.id}
                            chat={c}
                            active={c.id === activeChatId}
                            pages={pages}
                            onSelect={onSelect}
                            onRename={onRename}
                            onArchive={onArchive}
                            onDelete={onDelete}
                            onDuplicate={onDuplicate}
                            onTogglePin={onTogglePin}
                          />
                        ))}
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 4. Local-First Storage Privacy Notice */}
      <div
        title="Your AI chats and history are saved strictly in your local browser cache & machine. Private, offline-ready, and never stored on remote servers."
        className="mx-2.5 my-1.5 px-2.5 py-1.5 rounded-xl bg-[#f8f6f0] dark:bg-white/5 border border-[#e8e4db] dark:border-white/10 flex items-center gap-2 text-[10.5px] text-[#706c64] dark:text-[#a09c94] shrink-0"
      >
        <HardDrive size={11} className="shrink-0 text-[#1c1b18] dark:text-white/70" />
        <span className="truncate font-medium">100% Local-first cache · Private</span>
      </div>

      {/* 5. Bottom Workspace / User Profile Badge */}
      <div className="p-2.5 border-t border-[#e8e4db] dark:border-white/10 shrink-0 bg-[#f4f2ec] dark:bg-[#18181a]">
        <div
          onClick={() => setDashboardOpen(true)}
          className="flex items-center justify-between p-1.5 rounded-xl hover:bg-[#ede8df] dark:hover:bg-white/10 transition-colors cursor-pointer group"
          title="Open AI Analytics & Usage Dashboard"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Real Profile Image or Avatar Pill */}
            {isImageAvatar ? (
              <img
                src={realImageUrl!}
                alt={realDisplayName}
                className="w-7 h-7 rounded-xl object-cover shrink-0 border border-black/5 dark:border-white/10 shadow-xs"
              />
            ) : isEmojiAvatar ? (
              <div className="w-7 h-7 rounded-xl bg-[#ede8df] dark:bg-white/10 flex items-center justify-center text-sm shrink-0 border border-black/5 dark:border-white/10 shadow-xs">
                {realImageUrl}
              </div>
            ) : (
              <div className="w-7 h-7 rounded-xl bg-[#1c1b18] dark:bg-white text-white dark:text-[#18181a] flex items-center justify-center text-xs font-bold shrink-0 shadow-xs">
                {initials}
              </div>
            )}
            <div className="min-w-0 text-left">
              <div className="text-xs font-bold text-[#1c1b18] dark:text-white truncate">
                {realDisplayName}
              </div>
              <div className="text-[10.5px] text-[#706c64] dark:text-[#a09c94] truncate">
                {realEmail}
              </div>
            </div>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSettingsMenuOpen((prev) => !prev);
              }}
              className="p-1.5 rounded-lg text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              title="Activity & Providers"
              aria-label="Activity & Providers"
            >
              <Settings2 size={14} />
            </button>

            <AnimatePresence>
              {settingsMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSettingsMenuOpen(false);
                    }}
                  />
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 bottom-full mb-2 z-50 w-44 rounded-2xl bg-white dark:bg-[#1f1d1a] border border-[#e8e4db] dark:border-white/10 shadow-[0_16px_40px_rgba(28,27,24,0.18)] p-1.5 space-y-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsMenuOpen(false);
                        setDashboardOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#1c1b18] dark:text-white hover:bg-[#f8f6f0] dark:hover:bg-white/10 transition-colors cursor-pointer text-left"
                    >
                      <BarChart3 size={14} className="text-[#706c64] dark:text-[#a09c94]" />
                      <span>Activity</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsMenuOpen(false);
                        onOpenKeyModal?.();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#1c1b18] dark:text-white hover:bg-[#f8f6f0] dark:hover:bg-white/10 transition-colors cursor-pointer text-left"
                    >
                      <Key size={14} className="text-[#706c64] dark:text-[#a09c94]" />
                      <span>Providers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsMenuOpen(false);
                        setThemesOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-[#1c1b18] dark:text-white hover:bg-[#f8f6f0] dark:hover:bg-white/10 transition-colors cursor-pointer text-left"
                    >
                      <Palette size={14} className="text-[#706c64] dark:text-[#a09c94]" />
                      <span>Themes</span>
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* AI Analytics & Usage Dashboard Modal */}
      <AIAnalyticsDashboard
        open={dashboardOpen}
        onClose={() => setDashboardOpen(false)}
        chats={chats}
        userName={realDisplayName}
        userAvatar={realImageUrl}
        userEmail={realEmail}
        userId={userId}
      />

      {/* AI Space Themes Modal */}
      <ThemesModal
        open={themesOpen}
        onClose={() => setThemesOpen(false)}
      />
    </motion.div>
  );
}
