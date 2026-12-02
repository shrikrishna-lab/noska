import { useState, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { CommandCenterProvider, AdminCommandCenter, useCommandCenter } from "@/components/ui/AdminCommandCenter";
import { DynamicIslandNotificationProvider } from "@/components/ui/DynamicIslandNotification";
import { useRealtimeNotificationPopups } from "@/lib/notifications/hooks";
import { Forbidden } from "@/pages/Forbidden";
import { requiredCapabilityForPath } from "@/lib/navigation";
import { can } from "@/lib/rbac";
import { useAuth } from "@/lib/auth";

function ShellInner() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const { user } = useAuth();
  const { trigger } = useCommandCenter();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((p) => !p);
      }
      // Ctrl+Space to summon Quick Actions Command Center
      if (e.ctrlKey && e.key === " ") {
        e.preventDefault();
        trigger({ type: "quick_actions" });
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [trigger]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((p) => !p)} mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header onMenuClick={() => setMobileOpen(true)} onSearchOpen={() => setSearchOpen(true)} />
        <main className="flex-1 overflow-y-auto isolate">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: "transform, opacity" }}
              className="min-h-full"
            >
              {(() => {
                const requiredCapability = requiredCapabilityForPath(location.pathname);
                return requiredCapability && !can(user, requiredCapability) ? <Forbidden /> : <Outlet />;
              })()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <AdminCommandCenter />
    </div>
  );
}

export function Shell() {
  return (
    <DynamicIslandNotificationProvider>
      <CommandCenterProvider>
        <RealtimePopupsBridge />
        <ShellInner />
      </CommandCenterProvider>
    </DynamicIslandNotificationProvider>
  );
}

function RealtimePopupsBridge() {
  useRealtimeNotificationPopups();
  return null;
}

