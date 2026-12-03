import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useWorkspace } from "./WorkspaceContext";
import {
  type SplitDirection,
  type SplitOrientation,
  type WorkspacePane,
  type LayoutNode,
  type SplitEngineState,
  createInitialState,
  splitPaneTree,
  closePaneTree,
  updateSplitNodeSizes,
  prunePageFromPanes,
  generateId,
  getAllPaneIds
} from "../features/split/SplitEngine";

export type { SplitDirection, SplitOrientation, WorkspacePane, LayoutNode, SplitEngineState };

export interface WorkspaceTab {
  id: string;
  type: "page" | "view";
  targetId: string; // page UUID or view key (e.g., 'marketplace', 'calendar', 'home', 'tasks')
  pinned?: boolean;
}

export const VIEW_META: Record<string, { icon: string; title: string }> = {
  home: { icon: "Home", title: "Home" },
  calendar: { icon: "Calendar", title: "Calendar" },
  inbox: { icon: "Inbox", title: "Inbox" },
  library: { icon: "LayoutGrid", title: "Library" },
  tasks: { icon: "CheckSquare", title: "My Tasks" },
  marketplace: { icon: "Store", title: "Marketplace" },
  support: { icon: "Ticket", title: "Support Tickets" },
  creator: { icon: "Palette", title: "Creator Studio" },
  agents: { icon: "Bot", title: "Personal Agent" },
  chats: { icon: "MessageSquare", title: "Chats" },
  meetings: { icon: "Video", title: "Meetings" },
  meetingNote: { icon: "Mic", title: "AI Meeting Capture" },
  shared: { icon: "Users", title: "Shared" },
  teamspace: { icon: "Building2", title: "Teamspace" },
  companyHome: { icon: "Building2", title: "Company" },
  companySettings: { icon: "Settings", title: "Company Settings" },
  spaces: { icon: "Puzzle", title: "Noska Spaces" }
};

interface TabContextValue {
  // Multi-pane Split Engine state & methods
  panes: Record<string, WorkspacePane>;
  layout: LayoutNode;
  activePaneId: string;
  setActivePaneId: (paneId: string) => void;
  splitPage: (options: { pageId: string; sourcePaneId?: string; direction?: SplitDirection; type?: "page" | "view" }) => void;
  closePane: (paneId: string) => void;
  resizeSplitNode: (splitNodeId: string, sizes: number[]) => void;
  navigatePane: (paneId: string, type: "page" | "view", targetId: string, options?: { inNewTab?: boolean; makeActive?: boolean }) => void;
  closePaneTab: (paneId: string, tabId: string) => void;
  setPaneActiveTab: (paneId: string, tabId: string) => void;

  // Active-pane convenience / Backward compatibility
  tabs: WorkspaceTab[];
  activeTabId: string | null;
  activeTab: WorkspaceTab | null;
  openTab: (type: "page" | "view", targetId: string, options?: { inNewTab?: boolean; makeActive?: boolean }) => string;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  closeTabsToRight: (tabId: string) => void;
  closeAllTabs: () => void;
  closeAllPaneTabs: (paneId: string) => void;
  togglePinTab: (tabId: string) => void;
  reorderTabs: (newTabs: WorkspaceTab[]) => void;
  duplicateTab: (tabId: string) => void;
}

const TabContext = createContext<TabContextValue | null>(null);

const STORAGE_SPLIT_STATE_KEY = "noska_split_engine_state_v1";

export function TabProvider({ children }: { children: React.ReactNode }) {
  const [
    { pages, sharedPages, visiblePages, activeId, appView },
    { setActiveId, setAppView, setStackedPageIds }
  ] = useWorkspace();

  // Initialize split engine state from localStorage or fallback
  const [engineState, setEngineState] = useState<SplitEngineState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SPLIT_STATE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.panes && parsed?.layout && parsed?.activePaneId) {
          return parsed;
        }
      }
    } catch { }

    const initialTargetId = appView && appView !== "page" ? appView : (activeId || "home");
    const initialType = appView && appView !== "page" ? "view" : (activeId ? "page" : "view");
    return createInitialState(initialTargetId, initialType);
  });

  const stateRef = useRef(engineState);
  stateRef.current = engineState;

  // When navigation originates from a tab, update the workspace selection in
  // the same event batch. The sync effect below must not then treat that
  // already-applied selection as an external navigation and create/replace a
  // second tab on the following render.
  const navigationTargetRef = useRef<string | null>(null);

  // Persist state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SPLIT_STATE_KEY, JSON.stringify(engineState));
    } catch { }
  }, [engineState]);

  // Synchronize active workspace state when external activeId / appView changes
  useEffect(() => {
    const targetType: "page" | "view" = appView === "page" ? "page" : "view";
    const targetId = appView === "page" ? activeId : appView;
    if (!targetId) return;

    // If a tab action already applied this exact workspace target in the same
    // event batch, the tab state is authoritative — skip the external sync.
    if (navigationTargetRef.current === targetId) {
      navigationTargetRef.current = null;
      return;
    }
    navigationTargetRef.current = null;

    setEngineState((prev) => {
      const activePane = prev.panes[prev.activePaneId] || Object.values(prev.panes)[0];
      if (!activePane) return prev;

      const currentActiveTab = activePane.tabs.find((t) => t.id === activePane.activeTabId);
      if (currentActiveTab && currentActiveTab.type === targetType && currentActiveTab.targetId === targetId) {
        return prev;
      }

      // 1. Check if existing tab matches target in this pane -> switch to it
      const existing = activePane.tabs.find((t) => t.type === targetType && t.targetId === targetId);
      if (existing) {
        return {
          ...prev,
          panes: {
            ...prev.panes,
            [activePane.id]: {
              ...activePane,
              activeTabId: existing.id
            }
          }
        };
      }

      // 1b. Check ALL panes for the target — if it's already open somewhere else,
      //     switch to that pane rather than creating a duplicate tab
      for (const [pId, p] of Object.entries(prev.panes)) {
        if (pId === activePane.id) continue;
        const found = p.tabs.find((t) => t.type === targetType && t.targetId === targetId);
        if (found) {
          return {
            ...prev,
            activePaneId: pId,
            panes: {
              ...prev.panes,
              [pId]: { ...p, activeTabId: found.id }
            }
          };
        }
      }

      // 2. If active tab was an initial placeholder, replace it
      if (currentActiveTab && currentActiveTab.targetId === "initial") {
        return {
          ...prev,
          panes: {
            ...prev.panes,
            [activePane.id]: {
              ...activePane,
              tabs: activePane.tabs.map((t) =>
                t.id === currentActiveTab.id ? { ...t, type: targetType, targetId } : t
              )
            }
          }
        };
      }

      // 3. If active tab is pinned, never overwrite it -> append a new tab
      if (currentActiveTab?.pinned) {
        const newTabId = generateId("tab");
        return {
          ...prev,
          panes: {
            ...prev.panes,
            [activePane.id]: {
              ...activePane,
              tabs: [...activePane.tabs, { id: newTabId, type: targetType, targetId }],
              activeTabId: newTabId
            }
          }
        };
      }

      // 4. If target is a newly created/selected page not currently open in a tab,
      // append a new tab rather than destroying the current active tab
      const newTabId = generateId("tab");
      return {
        ...prev,
        panes: {
          ...prev.panes,
          [activePane.id]: {
            ...activePane,
            tabs: [...activePane.tabs, { id: newTabId, type: targetType, targetId }],
            activeTabId: newTabId
          }
        }
      };
    });
  }, [appView, activeId]);

  // Prune trashed/deleted/stale/"initial" pages from open tabs automatically
  useEffect(() => {
    const hasLoadedPages = pages && pages.length > 0;
    const validIds = new Set<string>([
      ...(visiblePages ?? []).filter((p) => !p.trashed).map((p) => p.id),
      ...(sharedPages ?? []).map((p) => p.id),
    ]);
    const fallbackTab = (): WorkspaceTab =>
      visiblePages && visiblePages[0]
        ? { id: generateId("tab"), type: "page", targetId: visiblePages[0].id }
        : { id: generateId("tab"), type: "view", targetId: "home" };

    setEngineState((prev) => {
      let changed = false;
      const nextPanes = { ...prev.panes };
      for (const [paneId, pane] of Object.entries(nextPanes)) {
        const remainingTabs = pane.tabs.filter((t) => {
          if (t.type !== "page") return true;
          if (!t.targetId || t.targetId === "initial") return false;
          if (hasLoadedPages && !validIds.has(t.targetId)) return false;
          return true;
        });
        if (remainingTabs.length !== pane.tabs.length) {
          changed = true;
          const nextTabs = remainingTabs.length > 0 ? remainingTabs : [fallbackTab()];
          const newActiveTabId = nextTabs.some((t) => t.id === pane.activeTabId)
            ? pane.activeTabId
            : nextTabs[0]?.id || "";
          nextPanes[paneId] = {
            ...pane,
            tabs: nextTabs,
            activeTabId: newActiveTabId,
          };
        }
      }
      return changed ? { ...prev, panes: nextPanes } : prev;
    });
  }, [pages, sharedPages, visiblePages]);

  // Synchronize global activeId & appView when activePane changes
  const onNavigatePane = useCallback((type: "page" | "view", targetId: string) => {
    if (type === "page") {
      setAppView("page");
      setActiveId(targetId);
      setStackedPageIds([targetId]);
    } else {
      setAppView(targetId);
    }
  }, [setAppView, setActiveId, setStackedPageIds]);

  const setActivePaneId = useCallback((paneId: string) => {
    setEngineState((prev) => {
      if (prev.activePaneId === paneId || !prev.panes[paneId]) return prev;
      const pane = prev.panes[paneId];
      const activeTab = pane.tabs.find((t) => t.id === pane.activeTabId) || pane.tabs[0];
      if (activeTab) {
        onNavigatePane(activeTab.type, activeTab.targetId);
      }
      return {
        ...prev,
        activePaneId: paneId
      };
    });
  }, [onNavigatePane]);

  const splitPage = useCallback(
    (options: { pageId: string; sourcePaneId?: string; direction?: SplitDirection; type?: "page" | "view" }) => {
      setEngineState((prev) => {
        const nextState = splitPaneTree(prev, {
          targetPageId: options.pageId,
          sourcePaneId: options.sourcePaneId,
          direction: options.direction || "right",
          type: options.type || "page"
        });
        return nextState;
      });
    },
    []
  );

  const closePane = useCallback((paneId: string) => {
    setEngineState((prev) => {
      const nextState = closePaneTree(prev, paneId);
      const activePane = nextState.panes[nextState.activePaneId];
      if (activePane) {
        const activeTab = activePane.tabs.find((t) => t.id === activePane.activeTabId) || activePane.tabs[0];
        if (activeTab) {
          onNavigatePane(activeTab.type, activeTab.targetId);
        }
      }
      return nextState;
    });
  }, [onNavigatePane]);

  const resizeSplitNode = useCallback((splitNodeId: string, sizes: number[]) => {
    setEngineState((prev) => ({
      ...prev,
      layout: updateSplitNodeSizes(prev.layout, splitNodeId, sizes)
    }));
  }, []);

  const navigatePane = useCallback(
    (
      paneId: string,
      type: "page" | "view",
      targetId: string,
      options?: { inNewTab?: boolean; makeActive?: boolean }
    ) => {
      const { inNewTab = false, makeActive = true } = options || {};

      // Keep the global workspace state, sidebar highlight, stacked columns,
      // and tab content aligned immediately. Previously this was intentionally
      // omitted and the sync effect repaired it later, which produced a
      // visible old-page/new-page flicker during rapid navigation.
      if (makeActive) {
        navigationTargetRef.current = targetId;
        onNavigatePane(type, targetId);
      }

      setEngineState((prev) => {
        const pane = prev.panes[paneId];
        if (!pane) return prev;

        let nextTabs = [...pane.tabs];
        let nextActiveTabId = pane.activeTabId;

        if (!inNewTab) {
          const existing = pane.tabs.find((t) => t.type === type && t.targetId === targetId);
          if (existing) {
            nextActiveTabId = existing.id;
          } else {
            // Replace current active tab or append
            if (pane.activeTabId) {
              nextTabs = pane.tabs.map((t) =>
                t.id === pane.activeTabId ? { ...t, type, targetId } : t
              );
            } else {
              const newTabId = generateId("tab");
              nextTabs.push({ id: newTabId, type, targetId });
              nextActiveTabId = newTabId;
            }
          }
        } else {
          const newTabId = generateId("tab");
          nextTabs.push({ id: newTabId, type, targetId });
          if (makeActive) nextActiveTabId = newTabId;
        }

        const nextPanes = {
          ...prev.panes,
          [paneId]: {
            ...pane,
            tabs: nextTabs,
            activeTabId: nextActiveTabId
          }
        };

        return {
          ...prev,
          panes: nextPanes,
          activePaneId: makeActive ? paneId : prev.activePaneId
        };
      });
    },
    [onNavigatePane]
  );

  const setPaneActiveTab = useCallback(
    (paneId: string, tabId: string) => {
      const selectedPane = stateRef.current.panes[paneId];
      const selectedTab = selectedPane?.tabs.find((t) => t.id === tabId);
      if (!selectedPane || !selectedTab) return;
      if (stateRef.current.activePaneId === paneId) {
        navigationTargetRef.current = selectedTab.targetId;
        onNavigatePane(selectedTab.type, selectedTab.targetId);
      }

      setEngineState((prev) => {
        const pane = prev.panes[paneId];
        if (!pane) return prev;
        const tab = pane.tabs.find((t) => t.id === tabId);
        if (!tab) return prev;

        return {
          ...prev,
          panes: {
            ...prev.panes,
            [paneId]: {
              ...pane,
              activeTabId: tabId
            }
          }
        };
      });
    },
    [onNavigatePane]
  );

  const closePaneTab = useCallback(
    (paneId: string, tabId: string) => {
      setEngineState((prev) => {
        const pane = prev.panes[paneId];
        if (!pane) return prev;

        const allPaneIds = getAllPaneIds(prev.layout);

        if (pane.tabs.length <= 1) {
          if (allPaneIds.length > 1) {
            // If pane has 1 tab and multiple panes exist, closing tab closes the pane
            const nextState = closePaneTree(prev, paneId);
            const activePane = nextState.panes[nextState.activePaneId];
            if (activePane) {
              const activeTab = activePane.tabs.find((t) => t.id === activePane.activeTabId) || activePane.tabs[0];
              if (activeTab) onNavigatePane(activeTab.type, activeTab.targetId);
            }
            return nextState;
          }

          // If last tab of last pane, fallback to first page or home
          const fallbackTabId = generateId("tab");
          const fallbackTab: WorkspaceTab = {
            id: fallbackTabId,
            type: pages[0] ? "page" : "view",
            targetId: pages[0]?.id || "home"
          };
          onNavigatePane(fallbackTab.type, fallbackTab.targetId);
          return {
            ...prev,
            panes: {
              ...prev.panes,
              [paneId]: {
                ...pane,
                tabs: [fallbackTab],
                activeTabId: fallbackTabId
              }
            }
          };
        }

        const filtered = pane.tabs.filter((t) => t.id !== tabId);
        let nextActiveTabId = pane.activeTabId;

        if (tabId === pane.activeTabId) {
          const index = pane.tabs.findIndex((t) => t.id === tabId);
          const nextIndex = Math.min(index, filtered.length - 1);
          const nextTab = filtered[Math.max(0, nextIndex)];
          nextActiveTabId = nextTab?.id || null;
          if (nextTab && prev.activePaneId === paneId) {
            onNavigatePane(nextTab.type, nextTab.targetId);
          }
        }

        return {
          ...prev,
          panes: {
            ...prev.panes,
            [paneId]: {
              ...pane,
              tabs: filtered,
              activeTabId: nextActiveTabId
            }
          }
        };
      });
    },
    [pages, onNavigatePane]
  );

  // Active pane tabs & convenience methods for active pane
  const activePane = engineState.panes[engineState.activePaneId] || Object.values(engineState.panes)[0];
  const tabs = activePane?.tabs || [];
  const activeTabId = activePane?.activeTabId || tabs[0]?.id || null;
  const activeTab = useMemo(() => tabs.find((t) => t.id === activeTabId) || tabs[0] || null, [tabs, activeTabId]);

  const openTab = useCallback(
    (type: "page" | "view", targetId: string, options?: { inNewTab?: boolean; makeActive?: boolean }) => {
      const activeId = stateRef.current.activePaneId;
      navigatePane(activeId, type, targetId, options);
      return targetId;
    },
    [navigatePane]
  );

  const closeTab = useCallback(
    (tabId: string) => {
      const activeId = stateRef.current.activePaneId;
      closePaneTab(activeId, tabId);
    },
    [closePaneTab]
  );

  const closeOtherTabs = useCallback(
    (tabId: string) => {
      const activeId = stateRef.current.activePaneId;
      setEngineState((prev) => {
        const pane = prev.panes[activeId];
        if (!pane) return prev;
        const kept = pane.tabs.filter((t) => t.id === tabId || t.pinned);
        return {
          ...prev,
          panes: {
            ...prev.panes,
            [activeId]: {
              ...pane,
              tabs: kept.length > 0 ? kept : pane.tabs,
              activeTabId: tabId
            }
          }
        };
      });
    },
    []
  );

  const closeTabsToRight = useCallback(
    (tabId: string) => {
      const activeId = stateRef.current.activePaneId;
      setEngineState((prev) => {
        const pane = prev.panes[activeId];
        if (!pane) return prev;
        const index = pane.tabs.findIndex((t) => t.id === tabId);
        if (index < 0) return prev;
        const filtered = pane.tabs.filter((t, i) => i <= index || t.pinned);
        return {
          ...prev,
          panes: {
            ...prev.panes,
            [activeId]: {
              ...pane,
              tabs: filtered
            }
          }
        };
      });
    },
    []
  );

  const closeAllPaneTabs = useCallback(
    (paneId: string) => {
      const fallbackTabId = generateId("tab");
      const fallbackTab: WorkspaceTab = {
        id: fallbackTabId,
        type: pages[0] ? "page" : "view",
        targetId: pages[0]?.id || "home"
      };
      if (stateRef.current.activePaneId === paneId) {
        onNavigatePane(fallbackTab.type, fallbackTab.targetId);
      }
      setEngineState((prev) => {
        const pane = prev.panes[paneId];
        if (!pane) return prev;
        return {
          ...prev,
          panes: {
            ...prev.panes,
            [paneId]: {
              ...pane,
              tabs: [fallbackTab],
              activeTabId: fallbackTabId
            }
          }
        };
      });
    },
    [pages, onNavigatePane]
  );

  const closeAllTabs = useCallback(() => {
    closeAllPaneTabs(stateRef.current.activePaneId);
  }, [closeAllPaneTabs]);

  const togglePinTab = useCallback(
    (tabId: string) => {
      const activeId = stateRef.current.activePaneId;
      setEngineState((prev) => {
        const pane = prev.panes[activeId];
        if (!pane) return prev;
        return {
          ...prev,
          panes: {
            ...prev.panes,
            [activeId]: {
              ...pane,
              tabs: pane.tabs.map((t) => (t.id === tabId ? { ...t, pinned: !t.pinned } : t))
            }
          }
        };
      });
    },
    []
  );

  const reorderTabs = useCallback(
    (newTabs: WorkspaceTab[]) => {
      const activeId = stateRef.current.activePaneId;
      setEngineState((prev) => {
        const pane = prev.panes[activeId];
        if (!pane) return prev;
        return {
          ...prev,
          panes: {
            ...prev.panes,
            [activeId]: {
              ...pane,
              tabs: newTabs
            }
          }
        };
      });
    },
    []
  );

  const duplicateTab = useCallback(
    (tabId: string) => {
      const activeId = stateRef.current.activePaneId;
      const pane = stateRef.current.panes[activeId];
      const source = pane?.tabs.find((t) => t.id === tabId);
      if (!source) return;
      navigatePane(activeId, source.type, source.targetId, { inNewTab: true, makeActive: true });
    },
    [navigatePane]
  );

  const value = useMemo(
    () => ({
      panes: engineState.panes,
      layout: engineState.layout,
      activePaneId: engineState.activePaneId,
      setActivePaneId,
      splitPage,
      closePane,
      resizeSplitNode,
      navigatePane,
      closePaneTab,
      setPaneActiveTab,

      tabs,
      activeTabId,
      activeTab,
      openTab,
      closeTab,
      closeOtherTabs,
      closeTabsToRight,
      closeAllTabs,
      closeAllPaneTabs,
      togglePinTab,
      reorderTabs,
      duplicateTab
    }),
    [
      engineState.panes,
      engineState.layout,
      engineState.activePaneId,
      setActivePaneId,
      splitPage,
      closePane,
      resizeSplitNode,
      navigatePane,
      closePaneTab,
      setPaneActiveTab,

      tabs,
      activeTabId,
      activeTab,
      openTab,
      closeTab,
      closeOtherTabs,
      closeTabsToRight,
      closeAllTabs,
      closeAllPaneTabs,
      togglePinTab,
      reorderTabs,
      duplicateTab
    ]
  );

  return <TabContext.Provider value={value}>{children}</TabContext.Provider>;
}

export function useTabs() {
  const context = useContext(TabContext);
  if (!context) {
    throw new Error("useTabs must be used within a TabProvider");
  }
  return context;
}
