import React from "react";
import { motion } from "framer-motion";
import { usePlan } from "@/hooks/billing/useEntitlements";

export interface PlanBadgeProps {
  slug?: string | null;
  name?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  animated?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
}

interface TierConfig {
  label: string;
  badgeClass: string;
  textClass: string;
  shimmerColor: string;
  hasShimmer: boolean;
}

const TIER_CONFIGS: Record<string, TierConfig> = {
  free: {
    label: "Free",
    badgeClass: "bg-[var(--panel)] text-[var(--text-secondary)] border border-[var(--border)]",
    textClass: "font-medium tracking-wide text-[var(--text-secondary)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  starter: {
    label: "Starter",
    badgeClass: "bg-[var(--panel)] text-[var(--text-secondary)] border border-[var(--border)]",
    textClass: "font-medium tracking-wide text-[var(--text-secondary)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  plus: {
    label: "Plus",
    badgeClass: "bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)] border border-transparent",
    textClass: "font-semibold tracking-wide text-[var(--accent-lavender-ink)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  basic: {
    label: "Basic",
    badgeClass: "bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)] border border-transparent",
    textClass: "font-semibold tracking-wide text-[var(--accent-lavender-ink)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  pro: {
    label: "Pro",
    badgeClass: "bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)] border border-transparent",
    textClass: "font-semibold tracking-wide text-[var(--accent-lavender-ink)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  team: {
    label: "Team",
    badgeClass: "bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)] border border-transparent",
    textClass: "font-semibold tracking-wide text-[var(--accent-lavender-ink)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  growth: {
    label: "Growth",
    badgeClass: "bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)] border border-transparent",
    textClass: "font-semibold tracking-wide text-[var(--accent-lavender-ink)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  business: {
    label: "Business",
    badgeClass: "bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)] border border-transparent",
    textClass: "font-semibold tracking-wide text-[var(--accent-lavender-ink)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  enterprise: {
    label: "Enterprise",
    badgeClass: "bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)] border border-transparent",
    textClass: "font-semibold tracking-wide text-[var(--accent-lavender-ink)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  ultimate: {
    label: "Ultimate",
    badgeClass: "bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)] border border-transparent",
    textClass: "font-semibold tracking-wide text-[var(--accent-lavender-ink)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
  founder: {
    label: "Founder",
    badgeClass: "bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)] border border-transparent",
    textClass: "font-semibold tracking-wide text-[var(--accent-lavender-ink)]",
    shimmerColor: "transparent",
    hasShimmer: false,
  },
};

const SIZE_MAP = {
  xs: {
    badge: "px-2 py-[2px] text-[10px] leading-none rounded-lg",
  },
  sm: {
    badge: "px-2.5 py-[3px] text-[11px] leading-none rounded-lg",
  },
  md: {
    badge: "px-3 py-1 text-xs leading-none rounded-lg",
  },
  lg: {
    badge: "px-3.5 py-1.5 text-sm leading-none rounded-lg",
  },
};

export function PlanBadge({
  slug,
  name,
  size = "xs",
  animated = true,
  className = "",
  onClick,
}: PlanBadgeProps) {
  const { plan } = usePlan();
  const rawKey = (slug ?? plan.slug ?? "free").toLowerCase().replace(/[\s_-]+/g, "");
  const config =
    TIER_CONFIGS[rawKey] ||
    TIER_CONFIGS[Object.keys(TIER_CONFIGS).find((k) => rawKey.includes(k)) || "free"] ||
    TIER_CONFIGS.free;

  const sizeCfg = SIZE_MAP[size] || SIZE_MAP.xs;
  const displayLabel = name ?? plan.name ?? config.label;

  return (
    <motion.span
      className={`relative inline-flex items-center shrink-0 select-none ${onClick ? "cursor-pointer" : ""} ${className}`}
      whileHover={animated ? { scale: 1.05, y: -0.5 } : undefined}
      whileTap={animated && onClick ? { scale: 0.96 } : undefined}
      transition={{ type: "spring", stiffness: 450, damping: 26 }}
      onClick={onClick}
      title={`${displayLabel} Plan`}
    >
      <span
        className={`relative inline-flex items-center justify-center overflow-hidden transition-all duration-150 ${sizeCfg.badge} ${config.badgeClass}`}
      >
        {/* Smooth Gentle Shimmer Sweep Ray on Paid Tiers */}
        {config.hasShimmer && animated && (
          <motion.span
            className="absolute inset-0 -translate-x-full pointer-events-none z-10"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${config.shimmerColor} 50%, transparent 100%)`,
              width: "140%",
            }}
            animate={{ translateX: ["-100%", "200%"] }}
            transition={{
              repeat: Infinity,
              duration: 3.2,
              ease: "easeInOut",
              repeatDelay: 2,
            }}
          />
        )}

        {/* Smooth Bold Uppercase Typography */}
        <span className={`relative z-10 uppercase ${config.textClass}`}>
          {displayLabel}
        </span>
      </span>
    </motion.span>
  );
}

