import React, { useEffect, useState } from "react";
import PageIcon from "@/components/PageIcon";
import {
  Activity,
  Building2,
  ChevronRight,
  FolderKanban,
  Loader2,
  Settings,
  Shield,
  UserPlus,
  Users,
} from "lucide-react";
import { useCompany } from "../../contexts/CompanyContext";
import { getCompanyAuditLogs, type CompanyAuditLog } from "../../lib/company";
import { isCompanyAdmin } from "../../lib/companyAuth";
import { FinanceWorkflowHub } from "../ui/WorkflowWidgets";

interface CompanyHomeProps {
  onViewSelect: (view: string, options?: Record<string, unknown>) => void;
}

export function CompanyHome({ onViewSelect }: CompanyHomeProps) {
  const { currentCompany, currentMember, companyMembers, companyTeams, createCompany } = useCompany();
  const [recentActivity, setRecentActivity] = useState<CompanyAuditLog[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  useEffect(() => {
    if (!currentCompany) return;
    setLoadingActivity(true);
    getCompanyAuditLogs(currentCompany.id, 10)
      .then(setRecentActivity)
      .catch(() => setRecentActivity([]))
      .finally(() => setLoadingActivity(false));
  }, [currentCompany]);

  if (!currentCompany) {
    return (
      <div className="flex flex-1 items-center justify-center bg-[var(--surface-1)] p-8 text-[var(--text)] select-none">
        <div className="w-full max-w-[440px] space-y-4 rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-8 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)]">
            <Building2 size={20} />
          </div>
          <h2 className="text-[28px] font-normal font-serif tracking-tight text-[var(--text)]">
            No organization selected
          </h2>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Create or select a company workspace to manage teams, shared documents, and audit logs.
          </p>
          <button
            type="button"
            onClick={() =>
              createCompany("Noska Labs", "noska-labs", "Enterprise intelligence and workspace collaboration")
            }
            className="w-full rounded-xl bg-[var(--text)] py-2.5 text-xs font-semibold text-white transition hover:bg-[#33312c] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
          >
            Launch Noska Labs Workspace
          </button>
        </div>
      </div>
    );
  }

  const stats = [
    { label: "Active members", value: companyMembers.length || 1, icon: Users },
    { label: "Teams & hubs", value: companyTeams.length || 1, icon: Building2 },
    { label: "Audit events", value: recentActivity.length, icon: Activity },
    { label: "Access level", value: isCompanyAdmin(currentMember, currentCompany) ? "Admin" : "Member", icon: Shield },
  ];

  const quickLaunch = [
    {
      id: "teams",
      label: "Teams & Departments",
      desc: "Collaborate by squad and division",
      icon: Building2,
    },
    {
      id: "members",
      label: "Directory & Roles",
      desc: "Manage members, admins, and guests",
      icon: Users,
    },
    {
      id: "projects",
      label: "Projects & Roadmaps",
      desc: "Cross-functional initiatives and milestones",
      icon: FolderKanban,
    },
    {
      id: "security",
      label: "Security & Audit Logs",
      desc: "Organization compliance and access trail",
      icon: Shield,
    },
  ];

  const formatTimeAgo = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.max(0, Math.floor(diff / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const actionMap: Record<string, string> = {
    "company.created": "Created the organization workspace",
    "member.joined": "Joined the organization",
    "member.invited": "Sent team invitation",
    "member.removed": "Removed member access",
    "role.changed": "Updated member role",
    "team.created": "Created department team",
    "ownership.transferred": "Transferred organization ownership",
    "company.deleted": "Deleted organization",
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--surface-1)] text-[var(--text)] select-none scrollbar-thin">
      <div className="mx-auto max-w-5xl space-y-8 px-8 py-9">
        {/* Editorial Organization Masthead */}
        <header className="flex flex-col justify-between gap-6 border-b border-[var(--border)] pb-7 md:flex-row md:items-end">
          <div className="flex items-start gap-4 min-w-0">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)]">
              {currentCompany.logo_url ? (
                <span className="text-2xl">{currentCompany.logo_url}</span>
              ) : (
                <Building2 size={22} />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[32px] font-normal font-serif leading-tight tracking-tight text-[var(--text)]">
                  {currentCompany.name}
                </h1>
                <span className="rounded-full border border-emerald-600/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  Active
                </span>
              </div>
              <p className="mt-1 max-w-xl text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
                {currentCompany.description ||
                  "Organization workspace for teams, projects, internal docs, and audit history."}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 py-0.5 font-mono text-[11px] text-[var(--text)]">
                  /{currentCompany.slug}
                </span>
                <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-2 py-0.5 text-[11px] capitalize text-[var(--text-secondary)]">
                  {currentMember?.job_title || "Team Member"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onViewSelect("invitations")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-1)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
            >
              <UserPlus size={13} />
              <span>Invite</span>
            </button>
            {isCompanyAdmin(currentMember, currentCompany) && (
              <button
                type="button"
                onClick={() => onViewSelect("settings")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#33312c] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
              >
                <Settings size={13} />
                <span>Settings</span>
              </button>
            )}
          </div>
        </header>

        {/* Key Metrics */}
        <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">{stat.label}</span>
                  <span className="grid h-7 w-7 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)]">
                    <Icon size={13} />
                  </span>
                </div>
                <div className="text-2xl font-normal font-serif tracking-tight text-[var(--text)]">{stat.value}</div>
              </div>
            );
          })}
        </section>

        {/* Workspace Hubs */}
        <section className="space-y-3">
          <h2 className="text-lg font-normal font-serif text-[var(--text)]">Workspace Hubs</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {quickLaunch.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onViewSelect(item.id)}
                  className="group flex items-center gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4 text-left transition hover:-translate-y-0.5 hover:bg-[var(--surface-2)]/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)]">
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-sm font-semibold text-[var(--text)]">
                      <span>{item.label}</span>
                      <ChevronRight
                        size={13}
                        className="text-[var(--text-secondary)] opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100"
                      />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{item.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Departments & Teams */}
        {companyTeams.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-normal font-serif text-[var(--text)]">Departments &amp; Teams</h2>
              <button
                type="button"
                onClick={() => onViewSelect("teams")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text)] hover:underline cursor-pointer"
              >
                <span>View all ({companyTeams.length})</span>
                <ChevronRight size={12} />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {companyTeams.slice(0, 6).map((team) => (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => onViewSelect("teamHome", { teamId: team.id })}
                  className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-3.5 text-left transition hover:bg-[var(--surface-2)]/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1c1b18]"
                >
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)]">
                    <PageIcon icon={team.icon} size={17} fallback="👥" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[var(--text)]">{team.name}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{team.member_count ?? 1} members</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Financial Operations & Cash Flow Hub */}
        <FinanceWorkflowHub
          companyId={currentCompany.id}
          companyName={currentCompany.name}
          isOwner={isCompanyAdmin(currentMember, currentCompany)}
          currentUserId={currentMember?.user_id}
        />

        {/* Recent Organization Activity */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-normal font-serif text-[var(--text)]">Recent Activity</h2>
            <button
              type="button"
              onClick={() => onViewSelect("audit")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text)] hover:underline cursor-pointer"
            >
              <span>Full Audit Log</span>
              <ChevronRight size={12} />
            </button>
          </div>

          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]">
            {loadingActivity ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 size={16} className="animate-spin text-[var(--text-muted)]" />
              </div>
            ) : recentActivity.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
                Organization initialized. No recent audit events recorded.
              </div>
            ) : (
              recentActivity.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-4 px-4 py-3 text-xs transition-colors hover:bg-white/70"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Activity size={13} className="shrink-0 text-[var(--text-secondary)]" />
                    <span className="truncate font-medium text-[var(--text)]">
                      {actionMap[log.action] || log.action}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                    {formatTimeAgo(log.created_at)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
