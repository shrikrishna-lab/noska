import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, NAV_GROUPS, type NavItem } from "@/lib/navigation";
import { useAuth } from "@/lib/auth";
import { can, type AdminCapability } from "@/lib/rbac";
import { Button } from "@/components/ui/button";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

function SidebarNavItem({
  item,
  collapsed,
  index,
  scrollContainerRef,
}: {
  item: NavItem;
  collapsed: boolean;
  index: number;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const location = useLocation();
  const { user } = useAuth();
  const itemRef = useRef<HTMLDivElement>(null);
  const [rollStyle, setRollStyle] = useState({ scale: 1, opacity: 1 });
  const active = location.pathname === item.to || (item.to !== "/" && location.pathname.startsWith(item.to + "/"));

  useEffect(() => {
    const container = scrollContainerRef.current;
    const el = itemRef.current;
    if (!container || !el) return;

    let raf = 0;
    const updateRoll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const cRect = container.getBoundingClientRect();
        const eRect = el.getBoundingClientRect();
        if (cRect.height <= 0) return;

        // Distance inside viewport from top/bottom edges for smooth Apple wheel roll
        const topDist = eRect.top - cRect.top;
        const bottomDist = cRect.bottom - eRect.bottom;
        const edgeZone = 34;

        let factor = 1;
        if (topDist < edgeZone) {
          factor = Math.max(0.25, Math.min(1, topDist / edgeZone));
        } else if (bottomDist < edgeZone) {
          factor = Math.max(0.25, Math.min(1, bottomDist / edgeZone));
        }

        const scale = 0.94 + factor * 0.06;
        const opacity = active ? 1 : 0.42 + factor * 0.58;
        setRollStyle((prev) =>
          Math.abs(prev.scale - scale) < 0.005 && Math.abs(prev.opacity - opacity) < 0.02
            ? prev
            : { scale, opacity }
        );
      });
    };

    updateRoll();
    container.addEventListener("scroll", updateRoll, { passive: true });
    window.addEventListener("resize", updateRoll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      container.removeEventListener("scroll", updateRoll);
      window.removeEventListener("resize", updateRoll);
    };
  }, [scrollContainerRef, active, collapsed]);

  if (!can(user, item.capability as AdminCapability)) return null;

  const Icon = item.icon;

  return (
    <motion.div
      ref={itemRef}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: rollStyle.opacity, y: 0, scale: rollStyle.scale }}
      whileHover={{ x: collapsed ? 0 : 3, scale: 1.01 }}
      whileTap={{ scale: 0.975 }}
      transition={{
        opacity: { duration: 0.14 },
        scale: { type: "spring", stiffness: 500, damping: 34 },
        y: { duration: 0.22, delay: Math.min(index * 0.015, 0.2), ease: [0.22, 1, 0.36, 1] },
      }}
      style={{ willChange: "transform, opacity" }}
    >
      <Link
        to={item.to}
        className={cn(
          "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-150",
          active ? "text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-accent/55",
          collapsed && "justify-center px-2"
        )}
      >
        <Icon className={cn("h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110", active && "text-foreground")} />
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.span
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -4 }}
              transition={{ duration: 0.14, ease: "easeOut" }}
              className="flex flex-1 items-center gap-2 min-w-0"
            >
              <span className="flex-1 truncate">{item.label}</span>
              {item.badge && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/10 px-1.5 text-[10px] font-semibold text-primary">
                  {item.badge}
                </span>
              )}
            </motion.span>
          )}
        </AnimatePresence>
        {active && (
          <motion.div
            layoutId="sidebar-active"
            className="absolute inset-0 -z-10 rounded-xl bg-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]"
            transition={{ type: "spring", stiffness: 460, damping: 34, mass: 0.7 }}
          />
        )}
      </Link>
    </motion.div>
  );
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }: SidebarProps) {
  const location = useLocation();
  const { user } = useAuth();
  const currentGroup = NAV_ITEMS.find((i) => i.to === location.pathname)?.group;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({ top: false, bottom: false });

  const updateScrollFades = () => {
    const el = scrollRef.current;
    if (!el) return;
    const top = el.scrollTop > 6;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight > 6;
    setScrollState((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  };

  useEffect(() => {
    updateScrollFades();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateScrollFades);
    ro.observe(el);
    return () => ro.disconnect();
  }, [collapsed]);

  const maskGradient =
    scrollState.top && scrollState.bottom
      ? "linear-gradient(to bottom, transparent 0px, black 26px, black calc(100% - 30px), transparent 100%)"
      : scrollState.top
        ? "linear-gradient(to bottom, transparent 0px, black 26px, black 100%)"
        : scrollState.bottom
          ? "linear-gradient(to bottom, black 0px, black calc(100% - 30px), transparent 100%)"
          : undefined;

  let runningIndex = 0;

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-40 bg-black/25 backdrop-blur-sm md:hidden"
            onClick={onMobileClose}
          />
        )}
      </AnimatePresence>

      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 68 : 256 }}
        transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.8 }}
        style={{ willChange: "width" }}
        className={cn(
          "fixed left-0 top-0 z-50 flex h-full flex-col border-r bg-background/95 backdrop-blur-xl md:static",
          mobileOpen ? "flex" : "hidden md:flex"
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b px-4 shrink-0">
          {!collapsed && (
            <Link to="/" className="flex items-center gap-2 font-bold tracking-tight">
              <img src={`${import.meta.env.BASE_URL}logo-128.webp`} alt="Noska" className="h-7 w-7 rounded-lg" />
              <span>Noska Admin</span>
            </Link>
          )}
          {collapsed && (
            <img src={`${import.meta.env.BASE_URL}logo-128.webp`} alt="Noska" className="mx-auto h-7 w-7 rounded-lg" />
          )}
          <Button variant="ghost" size="icon" className="ml-auto hidden md:flex" onClick={onToggle}>
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" className="ml-auto md:hidden" onClick={onMobileClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="relative flex-1 min-h-0">
          <div
            ref={scrollRef}
            onScroll={updateScrollFades}
            className="h-full overflow-y-auto p-3 scroll-smooth"
            style={{
              maskImage: maskGradient,
              WebkitMaskImage: maskGradient,
            }}
          >
            {NAV_GROUPS.map((group) => {
              const items = NAV_ITEMS.filter((i) => i.group === group.id && can(user, i.capability as AdminCapability));
              if (!items.length) return null;
              return (
                <div key={group.id} className="mb-4">
                  {!collapsed && (
                    <p
                      className={cn(
                        "mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-opacity duration-200",
                        currentGroup !== group.id && "opacity-50"
                      )}
                    >
                      {group.label}
                    </p>
                  )}
                  <nav className="space-y-0.5">
                    {items.map((item) => {
                      const idx = runningIndex++;
                      return (
                        <SidebarNavItem
                          key={item.to}
                          item={item}
                          collapsed={collapsed}
                          index={idx}
                          scrollContainerRef={scrollRef}
                        />
                      );
                    })}
                  </nav>
                </div>
              );
            })}
          </div>
        </div>

        {!collapsed && (
          <div className="border-t p-4 text-center text-[11px] text-muted-foreground shrink-0">
            Noska Admin v1.0
          </div>
        )}
      </motion.aside>
    </>
  );
}
