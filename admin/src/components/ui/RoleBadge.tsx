import {
  Briefcase,
  Code2,
  Crown,
  FlaskConical,
  LifeBuoy,
  Megaphone,
  Shield,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ROLE_CONFIG: Record<
  string,
  {
    label: string;
    icon: typeof User;
    pillClass: string;
    iconClass: string;
  }
> = {
  super_admin: {
    label: "Super Admin",
    icon: Crown,
    pillClass:
      "bg-gradient-to-r from-[#FFE4EA] to-[#FFD6E0] border-[#FB7185] text-[#881337] shadow-[0_1px_2px_rgba(244,63,94,0.14)]",
    iconClass: "bg-[#F43F5E] text-white shadow-2xs",
  },
  admin: {
    label: "Admin",
    icon: ShieldCheck,
    pillClass:
      "bg-gradient-to-r from-[#DBEAFE] to-[#E0E7FF] border-[#60A5FA] text-[#1E3A8A] shadow-[0_1px_2px_rgba(59,130,246,0.14)]",
    iconClass: "bg-[#2563EB] text-white shadow-2xs",
  },
  developer: {
    label: "Developer",
    icon: Code2,
    pillClass:
      "bg-gradient-to-r from-[#EDE9FE] to-[#F3E8FF] border-[#A78BFA] text-[#4C1D95] shadow-[0_1px_2px_rgba(139,92,246,0.14)]",
    iconClass: "bg-[#7C3AED] text-white shadow-2xs",
  },
  support: {
    label: "Support",
    icon: LifeBuoy,
    pillClass:
      "bg-gradient-to-r from-[#DCFCE7] to-[#D1FAE5] border-[#34D399] text-[#064E3B] shadow-[0_1px_2px_rgba(16,185,129,0.14)]",
    iconClass: "bg-[#059669] text-white shadow-2xs",
  },
  marketing: {
    label: "Marketing",
    icon: Megaphone,
    pillClass:
      "bg-gradient-to-r from-[#FEF3C7] to-[#FFEDD5] border-[#FBBF24] text-[#78350F] shadow-[0_1px_2px_rgba(245,158,11,0.14)]",
    iconClass: "bg-[#D97706] text-white shadow-2xs",
  },
  staff: {
    label: "Staff",
    icon: Briefcase,
    pillClass:
      "bg-gradient-to-r from-[#D1FAE5] to-[#CCFBF1] border-[#2DD4BF] text-[#134E4A] shadow-[0_1px_2px_rgba(20,184,166,0.14)]",
    iconClass: "bg-[#0D9488] text-white shadow-2xs",
  },
  vip: {
    label: "VIP",
    icon: Sparkles,
    pillClass:
      "bg-gradient-to-r from-[#FEF08A] to-[#FDE68A] border-[#F59E0B] text-[#713F12] shadow-[0_1px_2px_rgba(245,158,11,0.18)]",
    iconClass: "bg-[#EA580C] text-white shadow-2xs",
  },
  beta: {
    label: "Beta",
    icon: FlaskConical,
    pillClass:
      "bg-gradient-to-r from-[#FAE8FF] to-[#F3E8FF] border-[#E879F9] text-[#701A75] shadow-[0_1px_2px_rgba(217,70,239,0.14)]",
    iconClass: "bg-[#C026D3] text-white shadow-2xs",
  },
  moderator: {
    label: "Moderator",
    icon: Shield,
    pillClass:
      "bg-gradient-to-r from-[#CFFAFE] to-[#E0F2FE] border-[#22D3EE] text-[#164E63] shadow-[0_1px_2px_rgba(6,182,212,0.14)]",
    iconClass: "bg-[#0891B2] text-white shadow-2xs",
  },
  user: {
    label: "User",
    icon: User,
    pillClass:
      "bg-gradient-to-r from-[#F1F5F9] to-[#E2E8F0] border-[#94A3B8] text-[#1E293B] shadow-[0_1px_2px_rgba(15,23,42,0.08)]",
    iconClass: "bg-[#475569] text-white shadow-2xs",
  },
};

export function RoleBadgePill({
  role,
  labelOverride,
  className,
}: {
  role?: string | null;
  labelOverride?: string;
  className?: string;
}) {
  const key = (role || "user").toLowerCase().trim();
  const cfg = ROLE_CONFIG[key] ?? ROLE_CONFIG.user;
  const Icon = cfg.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border-[1.5px] pl-1 pr-2.5 py-0.5 text-[11px] font-bold leading-tight tracking-tight whitespace-nowrap",
        cfg.pillClass,
        className,
      )}
    >
      <span className={cn("inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full", cfg.iconClass)}>
        <Icon className="h-2.5 w-2.5" strokeWidth={2.4} />
      </span>
      <span>{labelOverride ?? cfg.label}</span>
    </span>
  );
}
