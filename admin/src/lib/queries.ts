import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase, SUPABASE_ENABLED, getAdminToken } from "./supabase";
import { subscribeRealtime, subscribeRealtimeInvalidation } from "./realtime";
import { adminApi } from "./admin-api";
import type { SupportTicket, SupportMessage, BannedUser, DeletedAccount, DemoRequest, AdminTrashItem, FeatureRequestItem } from "./types";
import type { FeatureFlag, FeedbackItem, EmailCampaign, RoadmapItem, Integration, ApiKey, NotificationItem } from "./types";

function token(): string {
  const t = getAdminToken();
  if (!t) throw new Error("No admin session. Please sign in again.");
  return t;
}

export async function adminSelect<T>(table: string, select = "*", options?: { order?: string; limit?: number; eq?: [string, unknown] }): Promise<T[]> {
  if (!SUPABASE_ENABLED || !supabase) return [];
  const params: Record<string, unknown> = { p_session_token: token(), p_table: table, p_select: select };
  if (options?.order) {
    const parts = options.order.split(/\s+/);
    params.p_order_col = parts[0];
    params.p_order_dir = parts[1]?.toLowerCase() === "asc" ? "asc" : "desc";
  }
  if (options?.limit) params.p_limit = options.limit;
  if (options?.eq) { params.p_eq_col = options.eq[0]; params.p_eq_val = String(options.eq[1]); }
  const { data, error } = await supabase.rpc("admin_select", params);
  if (error) throw error;
  return (data ?? []) as T[];
}

async function adminCount(table: string): Promise<number> {
  if (!SUPABASE_ENABLED || !supabase) return 0;
  const { data, error } = await supabase.rpc("admin_count", { p_session_token: token(), p_table: table });
  if (error) throw error;
  return data ?? 0;
}

// ── Users ──
export interface AdminUserRow {
  id: string; user_name: string; email: string | null; avatar_url: string | null;
  created_at: string | null; username: string | null; updated_at: string | null;
  bio?: string | null; role?: string | null;
  country?: string | null; state?: string | null; city?: string | null; area?: string | null;
  postal_code?: string | null; ip_address?: string | null;
  latitude?: number | null; longitude?: number | null;
}
export function useUsers() {
  return useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => adminSelect<AdminUserRow>("user_profiles", "*", { order: "created_at desc" }),
  });
}

export function useUserCount() {
  return useQuery({ queryKey: ["admin", "users", "count"], queryFn: () => adminCount("user_profiles"), refetchInterval: 30000 });
}

// ── Individual User Detail ──

export interface UserDetailProfile extends AdminUserRow {
  user_id: string | null;
  avatar_url: string | null;
  role?: string | null;
  use_case?: string | null;
  workspace_name?: string | null;
  preferences?: Record<string, unknown> | null;
  onboarding_complete?: boolean | null;
  bypass_waitlist?: boolean | null;
}

export interface UserSubscriptionRow {
  id: string;
  customer_name: string | null;
  email: string | null;
  plan: string | null;
  status: string | null;
  mrr: number | null;
  payment_method: string | null;
  started_at: string | null;
  renews_at: string | null;
  user_id: string | null;
}

export interface UserAiChatRow {
  id: string;
  name: string | null;
  chat_type: string | null;
  page_title: string | null;
  page_id: string | null;
  pinned: boolean | null;
  archived: boolean | null;
  created_at: string | null;
  updated_at: string | null;
  messages?: Array<{ role: string | null; text?: string | null; content?: string | null; created_at?: string | null; [k: string]: unknown }> | null;
}

export interface UserAuditRow {
  id: string;
  action: string | null;
  detail: string | null;
  block_type: string | null;
  created_at: string | null;
}

export function useUserProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", userId],
    queryFn: () => adminSelect<UserDetailProfile>("user_profiles", "*", { eq: ["id", userId ?? ""], limit: 1 }),
    enabled: !!userId,
  });
}

export function useUserSubscriptions(userId: string | undefined, clerkId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", userId, "subscriptions"],
    queryFn: async () => {
      if (!userId) return [];
      const byUuid = await adminSelect<UserSubscriptionRow>("subscriptions", "*", { eq: ["user_id", userId], limit: 20 });
      if (byUuid.length > 0) return byUuid;
      return [];
    },
    enabled: !!userId,
    refetchInterval: 30000,
  });
}

export function useUserAiChats(clerkId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", clerkId, "chats"],
    queryFn: () => adminSelect<UserAiChatRow>("ai_chats", "*", { eq: ["user_id", clerkId ?? ""], order: "updated_at desc", limit: 50 }),
    enabled: !!clerkId,
    refetchInterval: false,
  });
}

export function useUserPages(clerkId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", clerkId, "pages"],
    queryFn: () => adminSelect<PageRow>("pages", "id,title,trashed,created_at,updated_at", { eq: ["user_id", clerkId ?? ""], order: "updated_at desc", limit: 100 }),
    enabled: !!clerkId,
    refetchInterval: 30000,
  });
}

export function useUserAuditEvents(clerkId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", clerkId, "audit"],
    queryFn: () => adminSelect<UserAuditRow>("audit_events", "id,action,detail,block_type,created_at", { eq: ["user_id", clerkId ?? ""], order: "created_at desc", limit: 100 }),
    enabled: !!clerkId,
    refetchInterval: 30000,
  });
}

// ── User Detail: rich audit feed with content / AI metadata for preview ──
export interface UserAuditDetailRow {
  id: string; action: string; detail: string | null; block_type: string | null;
  page_id: string | null; block_id: string | null;
  content_before: unknown; content_after: unknown;
  ai_provider: string | null; ai_model: string | null;
  ai_prompt_tokens: number | null; ai_completion_tokens: number | null;
  ai_latency_ms: number | null; ai_cost: number | null;
  created_at: string | null;
}
export function useUserAuditDetail(clerkId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", clerkId, "audit-detail"],
    queryFn: () => adminSelect<UserAuditDetailRow>(
      "audit_events",
      "id,action,detail,block_type,page_id,block_id,content_before,content_after,ai_provider,ai_model,ai_prompt_tokens,ai_completion_tokens,ai_latency_ms,ai_cost,created_at",
      { eq: ["user_id", clerkId ?? ""], order: "created_at desc", limit: 500 },
    ),
    enabled: !!clerkId,
    refetchInterval: false,
  });
}

// ── User Detail: is this user also a platform admin? (matched by email) ──
export interface AdminMatchRow {
  id: string; name: string; email: string; role: string; avatar_url: string | null; last_login: string | null;
}
export function useAdminMatchByEmail(email: string | null | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "admin-match", email],
    queryFn: () => adminSelect<AdminMatchRow>("admin_users", "id,name,email,role,avatar_url,last_login", { eq: ["email", email ?? ""], limit: 1 }),
    enabled: !!email,
  });
}

// ── User Detail: active / historical bans for this user ──
export interface UserBanRow {
  id: string; user_id: string | null; email: string; user_name: string | null;
  reason: string; ban_type: string; banned_by: string | null;
  expires_at: string | null; lifted_at: string | null; created_at: string | null;
}
export function useUserBans(clerkId: string | undefined, email: string | null | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", clerkId, "bans"],
    queryFn: async () => {
      if (!clerkId) return [] as UserBanRow[];
      const byUser = await adminSelect<UserBanRow>("banned_users", "*", { eq: ["user_id", clerkId], order: "created_at desc", limit: 20 });
      if (byUser.length > 0) return byUser;
      if (email) return adminSelect<UserBanRow>("banned_users", "*", { eq: ["email", email], order: "created_at desc", limit: 20 });
      return [] as UserBanRow[];
    },
    enabled: !!clerkId,
    refetchInterval: 30000,
  });
}

// ── User Detail: database storage usage for this user (clerk id) ──
export interface UserStorageRow {
  total_bytes: number;
  tables: Array<{ table: string; label: string; rows: number; bytes: number }>;
}
export function useUserStorage(clerkId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", clerkId, "storage"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return null as UserStorageRow | null;
      const { data, error } = await supabase.rpc("admin_user_storage", {
        p_session_token: token(), p_user_id: clerkId ?? "",
      });
      if (error) throw error;
      return data as UserStorageRow | null;
    },
    enabled: !!clerkId,
    refetchInterval: 30000,
  });
}

// ── User Detail: admin actions targeting this user (profile uuid) ──
export interface AdminUserActionRow {
  id: string; admin_id: string; admin_name: string; action: string;
  target_type: string | null; target_id: string | null; target_name: string | null;
  detail: unknown; created_at: string;
}
export function useUserAdminActions(profileId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", profileId, "admin-actions"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return [] as AdminUserActionRow[];
      const { data, error } = await supabase.rpc("read_admin_user_audit", {
        p_session_token: token(), p_target_id: profileId ?? "", p_limit: 100,
      });
      if (error) throw error;
      return (data ?? []) as AdminUserActionRow[];
    },
    enabled: !!profileId,
    refetchInterval: 30000,
  });
}

// ── User Detail: live collaboration sessions ──
export interface UserSessionRow {
  id: string; page_id: string | null; user_id: string; user_name: string;
  user_avatar: string | null; user_color: string; status: string | null;
  current_block_id: string | null; last_activity: string | null;
  started_at: string | null; updated_at: string | null;
}
export function useUserSessions(clerkId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "users", "detail", clerkId, "sessions"],
    queryFn: async () => [] as UserSessionRow[],
    enabled: !!clerkId,
  });
}

// ── Pages / Workspaces ──
export interface PageRow {
  id: string; title: string; user_id: string | null;
  workspace_id?: string | null;
  created_at: string | null; updated_at: string | null;
  trashed: boolean; blocks: unknown;
}
export function usePages() {
  return useQuery({
    queryKey: ["admin", "pages"],
    queryFn: () => adminSelect<PageRow>("pages", "id,title,user_id,created_at,updated_at,trashed", { order: "created_at desc" }),
  });
}

export function usePageDetail(pageId: string | null) {
  return useQuery({
    queryKey: ["admin", "pages", "detail", pageId],
    queryFn: async () => {
      if (!pageId) return null;
      const rows = await adminSelect<PageRow>(
        "pages",
        "id,title,blocks,user_id,created_at,updated_at,trashed",
        { eq: ["id", pageId], limit: 1 },
      );
      return rows[0] ?? null;
    },
    enabled: !!pageId,
  });
}

export function usePageCount() {
  return useQuery({ queryKey: ["admin", "pages", "count"], queryFn: () => adminCount("pages"), refetchInterval: 30000 });
}

// ── Audit Events ──
export interface AuditEventRow {
  id: string; action: string; user_name: string; detail: string | null;
  created_at: string | null; user_id: string; page_id: string | null;
  ai_model: string | null; ai_provider: string | null; ai_latency_ms: number | null;
  ai_cost: number | null; ai_prompt_tokens: number | null; ai_completion_tokens: number | null;
}
export function useAuditEvents(limit = 50) {
  return useQuery({
    queryKey: ["admin", "audit", limit],
    queryFn: () => adminSelect<AuditEventRow>("audit_events", "*", { order: "created_at desc", limit }),
  });
}

export function useAuditCount() {
  return useQuery({ queryKey: ["admin", "audit", "count"], queryFn: () => adminCount("audit_events"), refetchInterval: 30000 });
}

// ── User lifecycle activity (for DAU / returning-user analytics) ──
export interface UserActivityRow {
  id: string;
  user_id: string;
  user_name: string;
  action: string;
  created_at: string | null;
}
export function useUserActivity() {
  return useQuery({
    queryKey: ["admin", "user-activity"],
    queryFn: () => adminSelect<UserActivityRow>(
      "audit_events", "id, user_id, user_name, action, created_at", { order: "created_at asc" },
    ),
    refetchInterval: 300_000,
    refetchIntervalInBackground: false,
  });
}

export interface UserLifecycleStats {
  totalWaitlist: number;
  approved: number;
  rejected: number;
  invited: number;
  accepted: number;
  pending: number;
  accounts: number;
  onboardingComplete: number;
  firstPageUsers: number;
  dau: number;
  active7d: number;
  active30d: number;
  returning30d: number;
  notReturning: number;
}
export function useUserLifecycle() {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return useQuery({
    queryKey: ["admin", "user-lifecycle", timezone],
    queryFn: async (): Promise<UserLifecycleStats> => {
      if (!SUPABASE_ENABLED || !supabase) {
        return {
          totalWaitlist: 0, approved: 0, rejected: 0, invited: 0, accepted: 0, pending: 0,
          accounts: 0, onboardingComplete: 0, firstPageUsers: 0,
          dau: 0, active7d: 0, active30d: 0, returning30d: 0, notReturning: 0,
        };
      }
      const { data, error } = await supabase.rpc("admin_user_lifecycle", {
        p_session_token: token(), p_timezone: timezone,
      });
      if (error) throw error;
      if (!data) throw new Error("Lifecycle aggregation returned no counts.");
      return data as UserLifecycleStats;
    },
    refetchInterval: 300_000,
    refetchIntervalInBackground: false,
  });
}

// ── Admin audit log (admin_audit_log via read_admin_audit_log RPC) ──
export interface AdminAuditLogRow {
  id: string; admin_id: string; admin_name: string; action: string;
  target_type: string | null; target_id: string | null; target_name: string | null;
  detail: unknown; created_at: string;
}
export function useAdminAuditLog(limit = 10) {
  return useQuery({
    queryKey: ["admin", "admin-audit-log", limit],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return [] as AdminAuditLogRow[];
      const { data, error } = await supabase.rpc("read_admin_audit_log", {
        p_session_token: token(), p_limit: limit, p_offset: 0,
      });
      if (error) throw error;
      return (data ?? []) as AdminAuditLogRow[];
    },
    refetchInterval: 30000,
  });
}

// ── Recent admin login attempts (admin_login_attempts) ──
export interface AdminLoginAttemptRow {
  id: string; email: string; attempted_at: string;
}
export function useAdminLoginAttempts(limit = 20) {
  return useQuery({
    queryKey: ["admin", "admin-login-attempts", limit],
    queryFn: () => adminSelect<AdminLoginAttemptRow>(
      "admin_login_attempts", "id, email, attempted_at", { order: "attempted_at desc", limit }
    ),
    refetchInterval: 30000,
  });
}

// ── Record a real admin audit entry (admin_audit_log) ──
export function useLogAdminAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { action: string; target_type?: string; target_id?: string; target_name?: string; detail?: Record<string, unknown> }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("record_admin_action", {
        p_session_token: token(),
        p_action: input.action,
        p_target_type: input.target_type ?? null,
        p_target_id: input.target_id ?? null,
        p_target_name: input.target_name ?? null,
        p_detail: input.detail ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "admin-audit-log"] });
    },
  });
}

// ── AI Chats ──
export interface AiChatRow {
  id: string; name: string | null; chat_type: string | null;
  created_at: string | null; updated_at: string | null;
  user_id: string | null; messages: unknown;
}
export function useAiChats() {
  return useQuery({
    queryKey: ["admin", "aichats"],
    queryFn: () => adminSelect<AiChatRow>("ai_chats", "id,name,chat_type,messages,created_at,updated_at,user_id", { order: "created_at desc" }),
  });
}

export function useAiChatCount() {
  return useQuery({ queryKey: ["admin", "aichats", "count"], queryFn: () => adminCount("ai_chats"), refetchInterval: 30000 });
}

// ── AI Usage from audit events ──
export function useAiUsageFromAudit() {
  return useQuery({
    queryKey: ["admin", "ai-usage"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return [];
      const { data, error } = await supabase
        .rpc("admin_select", {
          p_session_token: token(), p_table: "audit_events",
          p_select: "ai_model, ai_provider, ai_latency_ms, ai_cost, ai_prompt_tokens, ai_completion_tokens, user_id, user_name, created_at",
          p_order_col: "created_at", p_order_dir: "desc", p_limit: 200,
        });
      if (error) throw error;
      return (data ?? []).filter((r: Record<string, unknown>) => r.ai_model != null);
    },
  });
}

// ── Leaderboard: user_ai_usage_stats via admin RPC ──
export interface LeaderboardRow {
  user_id: string;
  total_tokens: number;
  total_messages: number;
  total_sessions: number;
  current_streak: number;
  longest_streak: number;
  active_days: number;
  favorite_model: string | null;
  total_cost: number;
  avg_latency_ms: number;
  last_active_at: string | null;
}
export function useLeaderboardStats() {
  return useQuery({
    queryKey: ["admin", "leaderboard"],
    queryFn: () => adminSelect<LeaderboardRow>(
      "user_ai_usage_stats",
      "user_id, total_tokens, total_messages, total_sessions, current_streak, longest_streak, active_days, favorite_model, total_cost, avg_latency_ms, last_active_at",
      { order: "total_tokens desc", limit: 50 },
    ),
    refetchInterval: 15000,
  });
}

// ── Leaderboard fallback: computed from audit_events ──
export interface AuditLeaderboardRow {
  user_id: string;
  user_name: string;
  email: string | null;
  avatar_url: string | null;
  username: string | null;
  total_messages: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  total_latency_ms: number;
  avg_latency_ms: number;
  total_cost: number;
  current_streak: number;
  longest_streak: number;
  favorite_model: string | null;
  active_days: number;
  first_active_at: string | null;
  last_active_at: string | null;
}
export function useLeaderboardFromAudit() {
  return useQuery({
    queryKey: ["admin", "leaderboard-audit"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return [];
      const { data, error } = await supabase.rpc("admin_compute_leaderboard", { p_session_token: token() });
      if (error) throw error;
      return (data ?? []) as AuditLeaderboardRow[];
    },
    refetchInterval: 15000,
  });
}

// ── Feature Flags ──
export type DbFeatureFlag = {
  id: string; key: string; name: string; description: string | null;
  enabled: boolean; rollout_percent: number; category: string;
  updated_at: string | null;
};
export function useFeatureFlags() {
  return useQuery({
    queryKey: ["admin", "feature-flags"],
    queryFn: () => adminSelect<DbFeatureFlag>("feature_flags", "*", { order: "key asc" }),
  });
}

export function useCreateFeatureFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { key: string; name: string; description?: string; category: string; enabled: boolean; rollout_percent: number }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "feature_flags",
        p_data: { ...data }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "feature-flags"] }); },
  });
}

export function useToggleFeatureFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "feature_flags", p_id: id,
        p_data: { enabled, updated_at: new Date().toISOString() }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "feature-flags"] }); },
  });
}

export function useUpdateFeatureFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "feature_flags", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "feature-flags"] }); },
  });
}

export function useDeleteFeatureFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "feature_flags", p_id: id, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "feature-flags"] }); },
  });
}

// ── Waitlist ──
export interface DbWaitlistEntry {
  id: string; name: string; email: string; provider: string;
  country: string | null; joined_at: string | null;
  referral_count: number; status: string; position: number | null;
  invite_sent: boolean; accepted: boolean;
  invite_code: string | null; notes: string | null;
  approved_by: string | null; approved_at: string | null;
  rejected_by: string | null; rejected_at: string | null;
  invite_expires_at: string | null;
  email_status: string | null;
  email_queued_at: string | null;
  email_sent_at: string | null;
  email_delivered_at: string | null;
  email_opened_at: string | null;
  email_clicked_at: string | null;
  first_login_at: string | null;
  workspace_created_at: string | null;
  clerk_entry_id: string | null;
  github_id: string | null;
  google_id: string | null;
  microsoft_id: string | null;
  referrer_id: string | null;
  banned_at: string | null;
  ban_reason: string | null;
  suspended_at: string | null;
  suspension_reason: string | null;
}
export function useWaitlist() {
  return useQuery({
    queryKey: ["admin", "waitlist"],
    queryFn: () => adminSelect<DbWaitlistEntry>("waitlist_entries", "*", { order: "position asc" }),
    refetchInterval: 300_000,
    refetchIntervalInBackground: false,
  });
}

export function useWaitlistCount() {
  return useQuery({
    queryKey: ["admin", "waitlist", "count"],
    queryFn: () => adminCount("waitlist_entries"),
    refetchInterval: 300_000,
    refetchIntervalInBackground: false,
  });
}

// ── Admin Users ──
export interface DbAdminUser {
  id: string; name: string; email: string; role: string;
  avatar_url: string | null; created_at: string | null; last_login: string | null;
}
export function useAdminUsers() {
  return useQuery({
    queryKey: ["admin", "admin-users"],
    queryFn: () => adminSelect<DbAdminUser>("admin_users", "*", { order: "created_at asc" }),
  });
}

// ── Feedback ──
export function useFeedback() {
  return useQuery({
    queryKey: ["admin", "feedback"],
    queryFn: () => adminSelect<FeedbackItem>("feedback", "*", { order: "created_at desc" }),
  });
}

// ── Support Tickets ──
export function useSupportTickets() {
  return useQuery({
    queryKey: ["admin", "support-tickets"],
    queryFn: () => adminSelect<SupportTicket>("support_tickets", "*", { order: "last_update desc", limit: 500 }),
  });
}

// ── Subscriptions ──
export interface DbSubscription {
  id: string; customer_name: string; email: string | null;
  plan: string; status: string; mrr: number;
  payment_method: string | null; started_at: string | null; renews_at: string | null;
  user_id: string | null;
}
export function useSubscriptions() {
  return useQuery({
    queryKey: ["admin", "subscriptions"],
    queryFn: () => adminSelect<DbSubscription>("subscriptions", "*", { order: "started_at desc" }),
  });
}

// ── Payments ──
export interface DbPayment {
  id: string; amount: number; currency: string;
  customer_name: string; status: string; method: string | null;
  paid_at: string | null;
}
export function usePayments() {
  return useQuery({
    queryKey: ["admin", "payments"],
    queryFn: () => adminSelect<DbPayment>("payments", "*", { order: "paid_at desc" }),
  });
}

export function useRefundPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "payments", p_id: id,
        p_data: { status: "refunded", updated_at: new Date().toISOString() }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "payments"] }),
  });
}

// ── Teams (create) ──
export function useCreateTeam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; description?: string | null; lead_name?: string | null }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "teams",
        p_data: { ...data, member_count: 0, workspace_count: 0 }, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "teams"] }),
  });
}

// ── Email Campaigns ──
export function useEmailCampaigns() {
  return useQuery({
    queryKey: ["admin", "campaigns"],
    queryFn: () => adminSelect<EmailCampaign>("email_campaigns", "*", { order: "created_at desc" }),
  });
}

// ── Roadmap ──
export function useRoadmap() {
  return useQuery({
    queryKey: ["admin", "roadmap"],
    queryFn: () => adminSelect<RoadmapItem>("roadmap_items", "*", { order: "priority desc" }),
  });
}

export function useRoadmapVoteCounts() {
  return useQuery({
    queryKey: ["admin", "roadmap", "votes"],
    queryFn: async () => {
      const votes = await adminSelect<{ roadmap_item_id: string; email: string }>("roadmap_votes", "roadmap_item_id, email");
      const map: Record<string, number> = {};
      for (const v of votes) {
        map[v.roadmap_item_id] = (map[v.roadmap_item_id] || 0) + 1;
      }
      return map;
    },
  });
}

export function useCreateRoadmapItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "roadmap_items", p_data: data,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "roadmap"] }),
  });
}

export function useUpdateRoadmapItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; [key: string]: unknown }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "roadmap_items", p_id: id, p_data: data,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "roadmap"] }),
  });
}

export function useDeleteRoadmapItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "roadmap_items", p_id: id,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "roadmap"] }),
  });
}

// ── Integrations ──
export function useIntegrations() {
  return useQuery({
    queryKey: ["admin", "integrations"],
    queryFn: () => adminSelect<Integration>("integrations", "*", { order: "name asc" }),
  });
}

// ── API Keys ──
export function useApiKeys() {
  return useQuery({
    queryKey: ["admin", "api-keys"],
    queryFn: () => adminSelect<ApiKey>("api_keys", "*", { order: "created_at desc" }),
  });
}

export interface UserApiKeyRow {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  scopes: string[] | null;
  read_only?: boolean | null;
  created_at: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
  expires_at?: string | null;
}

export function useUserApiKeys() {
  return useQuery({
    queryKey: ["admin", "user-api-keys"],
    queryFn: () => adminSelect<UserApiKeyRow>(
      "user_api_keys",
      "id, user_id, name, key_prefix, scopes, read_only, created_at, last_used_at, revoked_at, expires_at",
      { order: "created_at desc" },
    ),
  });
}

// ── Notifications ──
export function useNotifications() {
  return useQuery({
    queryKey: ["admin", "notifications"],
    queryFn: () => adminSelect<NotificationItem>("notifications", "*", { order: "created_at desc" }),
  });
}

// ── Teams ──
export interface DbTeam {
  id: string; name: string; description: string | null; lead_name: string | null;
  member_count: number; workspace_count: number; created_at: string | null;
}
export function useTeams() {
  return useQuery({
    queryKey: ["admin", "teams"],
    queryFn: () => adminSelect<DbTeam>("teams", "*", { order: "name asc" }),
  });
}

export function useUpdateTeam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "teams", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() }, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "teams"] }),
  });
}

export function useDeleteTeam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "teams", p_id: id,
      });
      if (error) throw error;
    },
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ["admin", "teams"] });
      const previous = qc.getQueryData<DbTeam[]>(["admin", "teams"]);
      qc.setQueryData<DbTeam[]>(["admin", "teams"], (old) => old?.filter((e) => e.id !== id));
      return { previous };
    },
    onError: (_err, _id, context) => { if (context?.previous) qc.setQueryData(["admin", "teams"], context.previous); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "teams"] }),
  });
}

// ── Workspaces ──
export interface DbWorkspace {
  id: string;
  name: string;
  owner_id: string | null;
  icon?: string | null;
  color?: string | null;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}
export function useWorkspaces() {
  return useQuery({
    queryKey: ["admin", "workspaces"],
    queryFn: () => adminSelect<DbWorkspace>("workspaces", "*", { order: "created_at desc" }),
  });
}

export function useCreateWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; owner_id?: string | null; icon?: string | null; color?: string | null }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(),
        p_table: "workspaces",
        p_data: {
          name: data.name,
          owner_id: data.owner_id || null,
          icon: data.icon || "🗂️",
          color: data.color || null,
        },
        p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "workspaces"] }),
  });
}

export function useUpdateWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "workspaces", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() }, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "workspaces"] }),
  });
}

export function useDeleteWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "workspaces", p_id: id,
      });
      if (error) throw error;
    },
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ["admin", "workspaces"] });
      const previous = qc.getQueryData<DbWorkspace[]>(["admin", "workspaces"]);
      qc.setQueryData<DbWorkspace[]>(["admin", "workspaces"], (old) => old?.filter((e) => e.id !== id));
      return { previous };
    },
    onError: (_err, _id, context) => { if (context?.previous) qc.setQueryData(["admin", "workspaces"], context.previous); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "workspaces"] }),
  });
}

// ── Dashboard KPIs ──
export function useDashboardKpis() {
  return useQuery({
    queryKey: ["admin", "dashboard", "kpis"],
    queryFn: async () => {
      const [userCount, pageCount, auditCount, chatCount] = await Promise.all([
        adminCount("user_profiles"),
        adminCount("pages"),
        adminCount("audit_events"),
        adminCount("ai_chats"),
      ]);
      if (!SUPABASE_ENABLED || !supabase) {
        return { userCount: 0, pageCount: 0, auditCount: 0, chatCount: 0, aiEventsToday: 0 };
      }
      const { data: aiToday, error: aiError } = await supabase
        .rpc("get_ai_events_today_count", { p_session_token: token() });
      if (aiError) throw aiError;
      return { userCount, pageCount, auditCount, chatCount, aiEventsToday: aiToday ?? 0 };
    },
    refetchInterval: 30000,
  });
}

// ── Workspace settings ──
export interface WorkspaceSetting {
  id: string; key: string; value: unknown; created_at: string | null;
}
export function useWorkspaceSettings() {
  return useQuery({
    queryKey: ["admin", "workspace-settings"],
    queryFn: () => adminSelect<WorkspaceSetting>("workspace_settings", "*", { order: "created_at desc" }),
  });
}

// ── Overview stats ──
export function useDailySignups(days = 14) {
  return useQuery({
    queryKey: ["admin", "daily-signups", days],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return [];
      const since = new Date();
      since.setDate(since.getDate() - days);
      const { data, error } = await supabase
        .rpc("admin_select", {
          p_session_token: token(), p_table: "user_profiles",
          p_select: "created_at",
          p_order_col: "created_at", p_order_dir: "asc",
        });
      if (error) throw error;
      const map = new Map<string, number>();
      for (const row of (data ?? []) as Array<{ created_at: string | null }>) {
        if (!row.created_at) continue;
        const day = row.created_at.slice(0, 10);
        map.set(day, (map.get(day) ?? 0) + 1);
      }
      const labels: string[] = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(since);
        d.setDate(d.getDate() + i);
        labels.push(d.toISOString().slice(0, 10));
      }
      return labels.map((d) => ({ date: d.slice(5), value: map.get(d) ?? 0 }));
    },
    refetchInterval: 60000,
  });
}

export function useDailyAuditEvents(days = 30) {
  return useQuery({
    queryKey: ["admin", "daily-audit", days],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return [];
      const since = new Date();
      since.setDate(since.getDate() - days);
      const { data, error } = await supabase
        .rpc("admin_select", {
          p_session_token: token(), p_table: "audit_events",
          p_select: "created_at",
          p_order_col: "created_at", p_order_dir: "asc",
        });
      if (error) throw error;
      const map = new Map<string, number>();
      for (const row of (data ?? []) as Array<{ created_at: string | null }>) {
        if (!row.created_at) continue;
        const day = row.created_at.slice(0, 10);
        map.set(day, (map.get(day) ?? 0) + 1);
      }
      const labels: string[] = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(since);
        d.setDate(d.getDate() + i);
        labels.push(d.toISOString().slice(0, 10));
      }
      return labels.map((d) => ({ date: d.slice(5), value: map.get(d) ?? 0 }));
    },
    refetchInterval: 60000,
  });
}

export function useRecordCount(table: string) {
  return useQuery({
    queryKey: ["admin", "count", table],
    queryFn: () => adminCount(table),
  });
}

// ── Platform Settings ──
export function usePlatformSetting(key: string) {
  return useQuery({
    queryKey: ["admin", "settings", key],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return null;
      const data = await adminSelect<{ key: string; value: unknown }>("platform_settings", "key, value", { eq: ["key", key] });
      return data?.[0]?.value ?? null;
    },
  });
}

export function useAllPlatformSettings() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return {};
      const data = await adminSelect<{ key: string; value: unknown }>("platform_settings", "key, value");
      const map: Record<string, unknown> = {};
      for (const row of data ?? []) { map[row.key] = row.value; }
      return map;
    },
  });
}

export function useUpdatePlatformSetting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ key, value }: { key: string; value: unknown }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const existing = await adminSelect<{ id: string }>("platform_settings", "id", { eq: ["key", key] });
      if (existing && existing.length > 0) {
        const { error } = await supabase.rpc("admin_update", {
          p_session_token: token(), p_table: "platform_settings", p_id: existing[0].id,
          p_data: { value: JSON.stringify(value) }, p_min_role: "admin",
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("admin_insert", {
          p_session_token: token(), p_table: "platform_settings",
          p_data: { key, value: JSON.stringify(value) }, p_min_role: "admin",
        });
        if (error) throw error;
      }
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["admin", "settings", variables.key] });
      qc.invalidateQueries({ queryKey: ["admin", "settings"] });
    },
  });
}

// ── Webhooks ──
export interface WebhookEndpoint {
  id: string;
  name: string;
  url: string;
  description: string | null;
  secret: string | null;
  events: string[];
  status: "active" | "paused" | "disabled";
  last_triggered_at: string | null;
  failure_count: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export function useWebhookEndpoints() {
  return useQuery({
    queryKey: ["admin", "webhooks"],
    queryFn: () => adminSelect<WebhookEndpoint>("webhook_endpoints", "*", { order: "created_at desc" }),
  });
}

export function useWebhookDeliveries(limit = 50) {
  return useQuery({
    queryKey: ["admin", "webhook-deliveries", limit],
    queryFn: () => adminSelect<WebhookDelivery>("webhook_deliveries", "*", { order: "created_at desc", limit }),
  });
}

export interface WebhookDelivery {
  id: string;
  endpoint_id: string;
  event: string;
  payload: unknown;
  status: "pending" | "delivering" | "success" | "failed" | "retrying";
  request_headers: unknown;
  request_body: string;
  response_status: number;
  response_body: string;
  duration_ms: number;
  error_message: string;
  retry_count: number;
  created_at: string;
}

export function useCreateWebhookEndpoint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; url: string; description?: string; events: string[]; secret?: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "webhook_endpoints",
        p_data: data satisfies Record<string, unknown>, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "webhooks"] }),
  });
}

export function useUpdateWebhookStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "webhook_endpoints", p_id: id,
        p_data: { status, updated_at: new Date().toISOString() }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "webhooks"] }),
  });
}

export function useDeleteWebhookEndpoint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "webhook_endpoints", p_id: id, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "webhooks"] }),
  });
}

// ── Active collaboration sessions ──
export function useActiveCollabSessions() {
  return useQuery({
    queryKey: ["admin", "collab-sessions"],
    queryFn: async () => [] as Array<Record<string, unknown>>,
    refetchInterval: 15000,
  });
}

// ── Banned Users ──
export function useBannedUsers() {
  return useQuery({
    queryKey: ["admin", "banned-users"],
    queryFn: () => adminSelect<BannedUser>("banned_users", "*", { order: "created_at desc" }),
  });
}

export function useBanUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ user_id, reason, ban_type, expires_at }: { user_id: string; reason: string; ban_type: string; expires_at?: string | null }) => {
      await adminApi.users.ban(user_id, reason, ban_type, expires_at);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "banned-users"] });
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

export function useHardBanUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ user_id, reason }: { user_id: string; reason: string }) => {
      await adminApi.users.hardBan(user_id, reason);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "banned-users"] });
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

export function useUnbanUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (user_id: string) => {
      await adminApi.users.unban(user_id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "banned-users"] });
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

export function useDeleteUserData() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (user_id: string) => {
      await adminApi.users.delete(user_id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
      qc.invalidateQueries({ queryKey: ["admin", "deleted-accounts"] });
    },
  });
}

// ── Deleted Accounts (Trash) ──
export function useDeletedAccounts() {
  return useQuery({
    queryKey: ["admin", "deleted-accounts"],
    queryFn: () => adminSelect<DeletedAccount>("deleted_accounts", "*", { order: "deleted_at desc" }),
    refetchInterval: 30000,
  });
}

export function useRestoreAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (account_id: string) => {
      await adminApi.users.restore(account_id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "deleted-accounts"] });
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

export function usePermanentDeleteAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (account_id: string) => {
      await adminApi.users.permanentDelete(account_id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "deleted-accounts"] });
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

// ── Trashed Pages (Trash) ──
export interface TrashedPageRow {
  id: string;
  title: string;
  icon: string | null;
  user_id: string | null;
  created_at: string | null;
  updated_at: string | null;
  deleted_at: string | null;
  trashed: boolean;
}

export function useTrashedPages() {
  return useQuery({
    queryKey: ["admin", "trashed-pages"],
    queryFn: () => adminSelect<TrashedPageRow>(
      "pages",
      "id, title, icon, user_id, created_at, updated_at, deleted_at, trashed",
      { order: "deleted_at desc", eq: ["trashed", true] }
    ),
    refetchInterval: 30000,
  });
}

export function useRestoreTrashedPage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (pageId: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "pages", p_id: pageId,
        p_data: { trashed: false, deleted_at: null, updated_at: new Date().toISOString() }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "trashed-pages"] }); },
  });
}

export function usePermanentDeletePage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (pageId: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "pages", p_id: pageId, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "trashed-pages"] }); },
  });
}

export function usePurgeExpiredTrashedPages() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (expiredPageIds: string[]) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      let deleted = 0;
      for (const pageId of expiredPageIds) {
        const { error } = await supabase.rpc("admin_delete", {
          p_session_token: token(), p_table: "pages", p_id: pageId, p_min_role: "admin",
        });
        if (error) throw error;
        deleted += 1;
      }
      return deleted;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "trashed-pages"] }); },
  });
}

// ── Universal Trash (Workspaces, AI Chats, Dashboards, Templates, Admin Records) ──
export interface DeletedWorkspaceRow {
  id: string;
  name: string | null;
  owner_id: string | null;
  deleted_at: string | null;
  created_at: string | null;
}

export function useDeletedWorkspaces() {
  return useQuery({
    queryKey: ["admin", "deleted-workspaces"],
    queryFn: async () => {
      const rows = await adminSelect<DeletedWorkspaceRow>("workspaces", "id,name,owner_id,deleted_at,created_at", { order: "deleted_at desc" });
      return rows.filter((w) => Boolean(w.deleted_at));
    },
    refetchInterval: 30000,
  });
}

export function useRestoreWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (workspaceId: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "workspaces", p_id: workspaceId,
        p_data: { deleted_at: null }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "deleted-workspaces"] });
      qc.invalidateQueries({ queryKey: ["admin", "workspaces"] });
    },
  });
}

export function usePermanentDeleteWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (workspaceId: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "workspaces", p_id: workspaceId, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "deleted-workspaces"] });
      qc.invalidateQueries({ queryKey: ["admin", "workspaces"] });
    },
  });
}

export interface ArchivedChatRow {
  id: string;
  name: string | null;
  user_id: string | null;
  chat_type: string | null;
  archived: boolean;
  updated_at: string | null;
  created_at: string | null;
}

export function useArchivedChats() {
  return useQuery({
    queryKey: ["admin", "archived-chats"],
    queryFn: () => adminSelect<ArchivedChatRow>(
      "ai_chats",
      "id,name,user_id,chat_type,archived,updated_at,created_at",
      { order: "updated_at desc", eq: ["archived", true] }
    ),
    refetchInterval: 30000,
  });
}

export function useRestoreArchivedChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (chatId: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "ai_chats", p_id: chatId,
        p_data: { archived: false, updated_at: new Date().toISOString() }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "archived-chats"] }); },
  });
}

export function usePermanentDeleteChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (chatId: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "ai_chats", p_id: chatId, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "archived-chats"] }); },
  });
}

export interface ArchivedAssetRow {
  id: string;
  title?: string | null;
  name?: string | null;
  user_id?: string | null;
  archived: boolean;
  updated_at?: string | null;
  created_at?: string | null;
  assetType: "noska_dashboards" | "noska_templates";
}

export function useArchivedAssets() {
  return useQuery({
    queryKey: ["admin", "archived-assets"],
    queryFn: async () => {
      const [dashboards, templates] = await Promise.all([
        adminSelect<Omit<ArchivedAssetRow, "assetType">>("noska_dashboards", "*", { order: "updated_at desc", eq: ["archived", true] }).catch(() => []),
        adminSelect<Omit<ArchivedAssetRow, "assetType">>("noska_templates", "*", { order: "updated_at desc", eq: ["archived", true] }).catch(() => []),
      ]);
      return [
        ...dashboards.map((d) => ({ ...d, assetType: "noska_dashboards" as const })),
        ...templates.map((t) => ({ ...t, assetType: "noska_templates" as const })),
      ];
    },
    refetchInterval: 30000,
  });
}

export function useRestoreArchivedAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, table }: { id: string; table: "noska_dashboards" | "noska_templates" }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: table, p_id: id,
        p_data: { archived: false, updated_at: new Date().toISOString() }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "archived-assets"] }); },
  });
}

export function usePermanentDeleteArchivedAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, table }: { id: string; table: "noska_dashboards" | "noska_templates" }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: table, p_id: id, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "archived-assets"] }); },
  });
}

export function useAdminTrashItems() {
  return useQuery({
    queryKey: ["admin", "admin-trash"],
    queryFn: () => adminSelect<AdminTrashItem>("admin_trash", "*", { order: "deleted_at desc" }),
    refetchInterval: 30000,
  });
}

export function useRestoreAdminTrashItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (trashId: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_restore_trash_item", {
        p_session_token: token(), p_trash_id: trashId,
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "admin-trash"] }); },
  });
}

export function usePermanentDeleteAdminTrashItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (trashId: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_permanent_delete_trash_item", {
        p_session_token: token(), p_trash_id: trashId,
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "admin-trash"] }); },
  });
}

// ── Support Messages (Live Chat) ──
export function useSupportMessages(ticketId: string) {
  const [visible, setVisible] = useState(() => typeof document !== "undefined" && document.visibilityState === "visible");
  useEffect(() => {
    const updateVisibility = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", updateVisibility);
    updateVisibility();
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);
  return useQuery({
    queryKey: ["admin", "support-messages", ticketId],
    queryFn: () => adminSelect<SupportMessage>("support_messages", "*", { order: "created_at asc", eq: ["ticket_id", ticketId] }),
    enabled: !!ticketId && visible,
    refetchInterval: visible ? 3_000 : false,
    refetchIntervalInBackground: false,
    staleTime: 0,
  });
}

export function useSendSupportMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (msg: { ticket_id: string; sender_type: "admin" | "user"; sender_id?: string; sender_name: string; message: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "support_messages",
        p_data: msg satisfies Record<string, unknown>, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["admin", "support-messages", variables.ticket_id] });
    },
  });
}

export function useUpdateTicketStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, assignedTo, priority }: { id: string; status?: string; assignedTo?: string | null; priority?: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const updates: Record<string, unknown> = { last_update: new Date().toISOString() };
      if (status !== undefined) updates.status = status;
      if (assignedTo !== undefined) updates.assigned_to = assignedTo;
      if (priority !== undefined) updates.priority = priority;
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "support_tickets", p_id: id,
        p_data: updates, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "support-tickets"] }),
  });
}

export function useDeleteTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "support_tickets", p_id: id, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "support-tickets"] }),
  });
}

// ── Realtime subscription hooks ──
//
// These use the shared `admin_realtime_outbox` relay (see lib/realtime.ts)
// instead of subscribing to RLS-protected tables directly — the anon-key
// admin client can actually receive those relay events.

export function useRealtimeInvalidate(queryKey: string[], table: string, event: "INSERT" | "UPDATE" | "DELETE" | "*" = "*") {
  const qc = useQueryClient();
  const serializedKey = JSON.stringify(queryKey);

  useEffect(() => {
    return subscribeRealtimeInvalidation(qc, JSON.parse(serializedKey), table, event);
  }, [qc, serializedKey, table, event]);
}

export function useRealtimeAuditFeed(limit = 20) {
  const [events, setEvents] = useState<AuditEventRow[]>([]);
  useRealtimeInvalidate(["admin", "audit"], "audit_events", "INSERT");
  const limitRef = useRef(limit);
  limitRef.current = limit;

  useEffect(() => {
    return subscribeRealtime(async (row) => {
      if (row.table_name !== "audit_events" || row.event !== "INSERT" || !row.record_id) return;
      try {
        const t = getAdminToken();
        if (!t || !supabase) return;
        const { data, error } = await supabase.rpc("admin_select", {
          p_session_token: t,
          p_table: "audit_events",
          p_select: "*",
          p_eq_col: "id",
          p_eq_val: row.record_id,
          p_limit: 1,
        });
        if (error) throw error;
        const rec = (data as AuditEventRow[])[0];
        if (!rec) return;
        setEvents((prev) => [rec, ...prev].slice(0, limitRef.current));
      } catch {
        // row might have been deleted already — ignore
      }
    });
  }, []);

  return events;
}

// ── Changelog Entries ──
export function useChangelogEntries() {
  return useQuery({
    queryKey: ["admin", "changelog"],
    queryFn: () => adminSelect<import("./types").ChangelogEntry>("changelog_entries", "*", { order: "created_at desc" }),
  });
}

export function useCreateChangelogEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { title: string; description?: string; tag?: string; version?: string; published?: boolean; published_at?: string | null }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "changelog_entries",
        p_data: { ...data, updated_at: new Date().toISOString() } satisfies Record<string, unknown>, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "changelog"] }),
  });
}

export function useUpdateChangelogEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; title?: string; description?: string; tag?: string; version?: string; published?: boolean; published_at?: string | null }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "changelog_entries", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() } satisfies Record<string, unknown>, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "changelog"] }),
  });
}

export function useDeleteChangelogEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "changelog_entries", p_id: id, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "changelog"] }),
  });
}

// ── Blog Posts ──
export function useBlogPosts() {
  return useQuery({
    queryKey: ["admin", "blog-posts"],
    queryFn: () => adminSelect<import("./types").BlogPost>("blog_posts", "*", { order: "created_at desc" }),
  });
}

export function useCreateBlogPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { title: string; slug: string; excerpt?: string; content?: string; author?: string; cover_image?: string; tags?: string[]; published?: boolean; published_at?: string | null }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "blog_posts",
        p_data: { ...data, tags: data.tags ?? [], updated_at: new Date().toISOString() } satisfies Record<string, unknown>, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "blog-posts"] }),
  });
}

export function useUpdateBlogPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; title?: string; slug?: string; excerpt?: string; content?: string; author?: string; cover_image?: string; tags?: string[]; published?: boolean; published_at?: string | null }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "blog_posts", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() } satisfies Record<string, unknown>, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "blog-posts"] }),
  });
}

export function useDeleteBlogPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "blog_posts", p_id: id, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "blog-posts"] }),
  });
}

// ── Legal Pages ──
export function useLegalPages() {
  return useQuery({
    queryKey: ["admin", "legal-pages"],
    queryFn: () => adminSelect<import("./types").LegalPage>("legal_pages", "*", { order: "title asc" }),
  });
}

export function useCreateLegalPage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { title: string; slug: string; content?: string; published?: boolean }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "legal_pages",
        p_data: { ...data, updated_at: new Date().toISOString() } satisfies Record<string, unknown>, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "legal-pages"] }),
  });
}

export function useUpdateLegalPage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; title?: string; slug?: string; content?: string; published?: boolean }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "legal_pages", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() } satisfies Record<string, unknown>, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "legal-pages"] }),
  });
}

export function useDeleteLegalPage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "legal_pages", p_id: id, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "legal-pages"] }),
  });
}

// ── Broadcast Campaigns ──
export function useBroadcasts() {
  return useQuery({
    queryKey: ["admin", "broadcasts"],
    queryFn: () => adminSelect<import("./types").BroadcastCampaign>("admin_broadcasts", "*", { order: "created_at desc" }),
  });
}

export function useCreateBroadcast() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "admin_broadcasts",
        p_data: { ...data, updated_at: new Date().toISOString() } satisfies Record<string, unknown>, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "broadcasts"] }),
  });
}

export function useUpdateBroadcast() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "admin_broadcasts", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() } satisfies Record<string, unknown>, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "broadcasts"] }),
  });
}

export function useDeleteBroadcast() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "admin_broadcasts", p_id: id, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "broadcasts"] }),
  });
}

// ── Admin Accounts Mutations ──
export function useInviteAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, email, role }: { name: string; email: string; role: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "admin_users",
        p_data: { name, email, role, avatar_url: null }, p_min_role: "super_admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "admin-users"] }),
  });
}

export function useDeleteAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "admin_users", p_id: id, p_min_role: "super_admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "admin-users"] }),
  });
}

export function useUpdateAdminRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, role }: { id: string; role: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "admin_users", p_id: id,
        p_data: { role }, p_min_role: "super_admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "admin-users"] }),
  });
}

// ── Subscription Provisioning ──
export function useProvisionSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sub: { customer_name: string; email: string; plan: string; mrr: number; started_at: string; renews_at: string; payment_method: string; status: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "subscriptions",
        p_data: sub satisfies Record<string, unknown>, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "subscriptions"] }),
  });
}

// ── Waitlist Mutations ──
export function useDeleteWaitlistEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const token = getAdminToken();
      const { error } = await supabase.functions.invoke("delete-waitlist", {
        body: { waitlist_id: id },
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (error) throw new Error(error.message || "Delete failed");
    },
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ["admin", "waitlist"] });
      const previous = qc.getQueryData<DbWaitlistEntry[]>(["admin", "waitlist"]);
      qc.setQueryData<DbWaitlistEntry[]>(["admin", "waitlist"], (old) => old?.filter((e) => e.id !== id));
      return { previous };
    },
    onError: (_err, _id, context) => { if (context?.previous) qc.setQueryData(["admin", "waitlist"], context.previous); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "waitlist"] }),
  });
}

export function useSendWaitlistInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const code = Math.random().toString(36).substring(2, 10).toUpperCase();
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "waitlist_entries", p_id: id,
        p_data: { invite_sent: true, status: "invited", invite_code: code }, p_min_role: "support",
      });
      if (error) throw error;
    },
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ["admin", "waitlist"] });
      const previous = qc.getQueryData<DbWaitlistEntry[]>(["admin", "waitlist"]);
      qc.setQueryData<DbWaitlistEntry[]>(["admin", "waitlist"], (old) =>
        old?.map((e) => e.id === id ? { ...e, status: "invited", invite_sent: true } : e)
      );
      return { previous };
    },
    onError: (_err, _id, context) => { if (context?.previous) qc.setQueryData(["admin", "waitlist"], context.previous); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "waitlist"] }),
  });
}

export function useApproveWaitlistEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "waitlist_entries", p_id: id,
        p_data: { status: "accepted", approved_at: new Date().toISOString() }, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "waitlist"] }),
  });
}

export function useRejectWaitlistEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "waitlist_entries", p_id: id,
        p_data: { status: "rejected", rejected_at: new Date().toISOString() }, p_min_role: "support",
      });
      if (error) throw error;
    },
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ["admin", "waitlist"] });
      const previous = qc.getQueryData<DbWaitlistEntry[]>(["admin", "waitlist"]);
      qc.setQueryData<DbWaitlistEntry[]>(["admin", "waitlist"], (old) =>
        old?.map((e) => e.id === id ? { ...e, status: "rejected", rejected_at: new Date().toISOString() } : e)
      );
      return { previous };
    },
    onError: (_err, _id, context) => { if (context?.previous) qc.setQueryData(["admin", "waitlist"], context.previous); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "waitlist"] }),
  });
}

// ── API Keys Mutations ──
export function useCreateApiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; scopes: string[] }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const prefix = "nsk_" + Array.from({ length: 8 }, () => Math.random().toString(36)[2]).join("");
      const key = prefix + "_" + Array.from({ length: 32 }, () => Math.random().toString(36)[2]).join("");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "api_keys",
        p_data: { name: data.name, prefix, key, scopes: data.scopes, usage_this_month: 0 },
        p_min_role: "admin",
      });
      if (error) throw error;
      return { prefix, key, name: data.name };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "api-keys"] }),
  });
}

export function useDeleteApiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "api_keys", p_id: id, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "api-keys"] }),
  });
}

// ── Email Campaigns Mutations ──
export function useCreateEmailCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { name: string; subject: string; html_content: string; status: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { data: newId, error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "email_campaigns",
        p_data: { ...data, recipients: 0, sent: 0, open_rate: "0", click_rate: "0", bounce_rate: "0", created_by: getAdminId() }, p_min_role: "marketing",
      });
      if (error) throw error;
      return (newId ?? null) as string | null;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "campaigns"] }),
  });
}

export function useCreateNewsletterSubscriber() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { email: string; name?: string; source?: string; status?: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "newsletter_subscribers",
        p_data: {
          email: data.email, name: data.name ?? "",
          status: data.status ?? "active", source: data.source ?? "manual",
          subscribed_at: new Date().toISOString(),
        },
        p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "newsletter-subscribers"] }),
  });
}

export function useUpdateEmailCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; name?: string; subject?: string; html_content?: string; status?: string; scheduled_for?: string | null }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "email_campaigns", p_id: id,
        p_data: { ...data }, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "campaigns"] }),
  });
}

export function useDeleteEmailCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "email_campaigns", p_id: id, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "campaigns"] }),
  });
}

// ── Email Template Queries ──
export function useEmailTemplates() {
  return useQuery({
    queryKey: ["admin", "email-templates"],
    queryFn: () => adminSelect<import("./types").EmailTemplate>("email_templates", "*", { order: "updated_at desc" }),
    refetchInterval: 30000,
  });
}

export function useEmailTemplate(id: string | undefined) {
  return useQuery({
    queryKey: ["admin", "email-templates", id],
    enabled: !!id,
    queryFn: async () => {
      const data = await adminSelect<import("./types").EmailTemplate>("email_templates", "*");
      return data?.find((t) => t.id === id) ?? null;
    },
  });
}

export function useCreateEmailTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "email_templates", p_data: data, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "email-templates"] }),
  });
}

export function useUpdateEmailTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "email_templates", p_id: id, p_data: data, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "email-templates"] }),
  });
}

export function useDeleteEmailTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "email_templates", p_id: id, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "email-templates"] }),
  });
}

// ── Email Branding Queries ──
export function useEmailBranding() {
  return useQuery({
    queryKey: ["admin", "email-branding"],
    queryFn: async () => {
      const data = await adminSelect<import("./types").EmailBranding>("email_branding", "*");
      return data?.[0] ?? null;
    },
  });
}

export function useUpdateEmailBranding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "email_branding", p_id: id, p_data: data, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "email-branding"] }),
  });
}

// ── Email Segment Queries ──
export function useEmailSegments() {
  return useQuery({
    queryKey: ["admin", "email-segments"],
    queryFn: () => adminSelect<import("./types").EmailSegment>("email_segments", "*", { order: "name asc" }),
  });
}

export function useCreateEmailSegment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "email_segments", p_data: data, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "email-segments"] }),
  });
}

export function useDeleteEmailSegment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "email_segments", p_id: id, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "email-segments"] }),
  });
}

export function useUpdateEmailSegment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; name?: string; description?: string; filters?: unknown; subscriber_count?: number }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "email_segments", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() }, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "email-segments"] }),
  });
}

// ── Admin Route Registry Queries ──
export function useAdminRoutes(area?: "admin" | "web") {
  return useQuery({
    queryKey: ["admin", "routes", area ?? "all"],
    queryFn: () => adminSelect<import("./types").AdminRoute>("admin_routes", "*", { order: "area asc, section asc, path asc" }),
    select: (rows) => (area ? (rows ?? []).filter((r) => r.area === area) : rows ?? []),
  });
}

export function useUpdateAdminRoute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; enabled?: boolean; min_role?: string | null; label?: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "admin_routes", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() }, p_min_role: "super_admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "routes"] }),
  });
}

// ── User Profile Location Queries ──
export function useUpdateUserLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: {
      id: string;
      country?: string | null; state?: string | null; city?: string | null; area?: string | null;
      postal_code?: string | null; ip_address?: string | null;
      latitude?: number | null; longitude?: number | null;
    }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { data: updated, error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "user_profiles", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() }, p_min_role: "support",
      });
      if (error) throw error;
      return updated as UserDetailProfile | null;
    },
    onSuccess: (updated, vars) => {
      if (updated) {
        qc.setQueryData<UserDetailProfile[]>(["admin", "users", "detail", vars.id], [updated]);
        qc.setQueryData<AdminUserRow[]>(["admin", "users"], (prev) =>
          prev ? prev.map((u) => (u.id === vars.id ? { ...u, ...updated } : u)) : prev
        );
      }
      qc.invalidateQueries({ queryKey: ["admin", "users", "detail"] });
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

// ── User Profile Edit Queries (name / username / bio / avatar / onboarding) ──
export function useUpdateUserProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: {
      id: string;
      user_name?: string | null; username?: string | null; email?: string | null; bio?: string | null;
      avatar_url?: string | null; use_case?: string | null; workspace_name?: string | null;
      onboarding_complete?: boolean | null; role?: string | null;
    }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { data: updated, error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "user_profiles", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() }, p_min_role: "support",
      });
      if (error) throw error;
      return updated as UserDetailProfile | null;
    },
    onSuccess: (updated, vars) => {
      if (updated) {
        qc.setQueryData<UserDetailProfile[]>(["admin", "users", "detail", vars.id], [updated]);
        qc.setQueryData<AdminUserRow[]>(["admin", "users"], (prev) =>
          prev ? prev.map((u) => (u.id === vars.id ? { ...u, ...updated } : u)) : prev
        );
      }
      qc.invalidateQueries({ queryKey: ["admin", "users", "detail"] });
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

// Toggle a user's waitlist bypass flag (admin-only access control).
export function useSetBypassWaitlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, bypass_waitlist }: { id: string; bypass_waitlist: boolean }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { data: updated, error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "user_profiles", p_id: id,
        p_data: { bypass_waitlist, updated_at: new Date().toISOString() }, p_min_role: "admin",
      });
      if (error) throw error;
      return updated as UserDetailProfile | null;
    },
    onSuccess: (updated, vars) => {
      if (updated) {
        qc.setQueryData<UserDetailProfile[]>(["admin", "users", "detail", vars.id], [updated]);
        qc.setQueryData<AdminUserRow[]>(["admin", "users"], (prev) =>
          prev ? prev.map((u) => (u.id === vars.id ? { ...u, ...updated } : u)) : prev
        );
      }
      qc.invalidateQueries({ queryKey: ["admin", "users", "detail"] });
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

// Upload an avatar for a user through the admin-upload-avatar edge function
// (service-role storage upload bypasses bucket RLS). Returns the public URL.
export async function adminUploadAvatar(file: File, userId: string): Promise<{ url?: string; error?: string }> {
  if (!SUPABASE_ENABLED || !supabase) return { error: "Supabase not available" };
  const t = getAdminToken();
  if (!t) return { error: "No admin session" };
  if (file.size > 2 * 1024 * 1024) return { error: "Image must be under 2 MB" };

  const reader = new FileReader();
  const base64 = await new Promise<string>((resolve, reject) => {
    reader.onload = () => {
      const result = reader.result as string;
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });

  try {
    const { data, error } = await supabase.functions.invoke("admin-upload-avatar", {
      body: { user_id: userId, file_name: file.name || "avatar.png", base64, content_type: file.type || "image/png" },
      headers: { Authorization: `Bearer ${t}` },
    });
    if (error) return { error: error.message };
    const res = data as { url?: string; error?: string } | null;
    if (!res?.url) return { error: res?.error ?? "Upload failed" };
    return { url: res.url };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed" };
  }
}

// ── Email Version Queries ──
export function useEmailVersions(templateId: string | undefined) {
  return useQuery({
    queryKey: ["admin", "email-versions", templateId],
    enabled: !!templateId,
    queryFn: () => adminSelect<import("./types").EmailVersion>(
      "email_versions", "*", { order: "version_number desc" }
    ).then((rows) => rows?.filter((v) => v.template_id === templateId) ?? []),
  });
}

export function useCreateEmailVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "email_versions", p_data: data, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "email-versions"] }),
  });
}

// ── Email History Queries ──
export function useEmailHistory(limit = 50) {
  return useQuery({
    queryKey: ["admin", "email-history", limit],
    queryFn: () => adminSelect<import("./types").EmailHistoryEntry>(
      "email_history", "*", { order: "created_at desc", limit }
    ),
  });
}

export function useEmailHistoryStats() {
  return useQuery({
    queryKey: ["admin", "email-history-stats"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return defaultStats();
      const { data, error } = await supabase.rpc("admin_select", {
        p_session_token: token(), p_table: "email_history", p_select: "*",
        p_order_col: "created_at", p_order_dir: "desc",
      });
      if (error) throw error;
      const entries = (data ?? []) as import("./types").EmailHistoryEntry[];
      const today = entries.filter((e) =>
        new Date(e.created_at).toDateString() === new Date().toDateString()
      );
      const total = today.length;
      const delivered = today.filter((e) => e.status === "delivered" || e.status === "sent").length;
      const opened = today.filter((e) => e.status === "opened" || e.status === "clicked").length;
      const clicked = today.filter((e) => e.status === "clicked").length;
      const bounced = today.filter((e) => e.status === "bounced").length;
      const spammed = today.filter((e) => e.status === "complained").length;
      return {
        sentToday: total,
        deliveryRate: total > 0 ? Math.round((delivered / total) * 100) : 0,
        openRate: delivered > 0 ? Math.round((opened / delivered) * 100) : 0,
        clickRate: opened > 0 ? Math.round((clicked / opened) * 100) : 0,
        bounceRate: total > 0 ? Math.round((bounced / total) * 100) : 0,
        spamRate: total > 0 ? Math.round((spammed / total) * 100) : 0,
      };
    },
    refetchInterval: 30000,
  });
}

function defaultStats() {
  return { sentToday: 0, deliveryRate: 0, openRate: 0, clickRate: 0, bounceRate: 0, spamRate: 0 };
}

// ── Newsletter Subscriber Queries ──
export function useNewsletterSubscribers() {
  return useQuery({
    queryKey: ["admin", "newsletter-subscribers"],
    queryFn: () => adminSelect<import("./types").NewsletterSubscriber>(
      "newsletter_subscribers", "*", { order: "created_at desc" }
    ),
  });
}

// ── Integration Mutations ──
export function useSyncIntegration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "integrations", p_id: id,
        p_data: { last_sync_at: new Date().toISOString() }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "integrations"] }),
  });
}

export function useDisconnectIntegration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "integrations", p_id: id,
        p_data: { status: "disconnected" }, p_min_role: "admin",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "integrations"] }),
  });
}

// ── Launch Control ──
import type { LaunchSettings, LandingContent, CTAButton, AnnouncementBar, WaitlistSettings, SocialLink, SEOSettings, LaunchAuditLog, WaitlistStats } from "./types";

export function useLaunchSettings() {
  return useQuery({
    queryKey: ["admin", "launch-settings"],
    queryFn: async () => {
      const data = await adminSelect<LaunchSettings>("launch_settings", "*");
      return data?.[0] ?? null;
    },
  });
}

export function useUpdateLaunchSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<LaunchSettings> & { admin_name?: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const existing = await adminSelect<LaunchSettings>("launch_settings", "*");
      const id = existing?.[0]?.id;
      if (!id) throw new Error("No launch settings found");
      const { admin_name, ...updates } = data;
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "launch_settings", p_id: id,
        p_data: { ...updates, updated_at: new Date().toISOString(), updated_by: getAdminId() }, p_min_role: "super_admin",
      });
      if (error) throw error;
      // Log audit
      for (const [key, newVal] of Object.entries(updates)) {
        const oldVal = existing[0]?.[key as keyof LaunchSettings];
        if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
          try { await supabase.rpc("log_launch_audit", {
            p_admin_id: getAdminId(),
            p_admin_name: admin_name ?? "Unknown",
            p_action: "update",
            p_entity_type: "launch_settings",
            p_entity_id: id,
            p_field: key,
            p_old_value: JSON.parse(JSON.stringify(oldVal ?? null)),
            p_new_value: JSON.parse(JSON.stringify(newVal)),
            p_details: null,
          }); } catch {}
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "launch-settings"] });
    },
  });
}

export function useLandingContent() {
  return useQuery({
    queryKey: ["admin", "landing-content"],
    queryFn: () => adminSelect<LandingContent>("landing_content", "*", { order: "sort_order asc" }),
  });
}

export function useUpdateLandingContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, admin_name, ...data }: { id: string; admin_name?: string } & Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "landing_content", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString(), updated_by: getAdminId() }, p_min_role: "marketing",
      });
      if (error) throw error;
      try { await supabase.rpc("log_launch_audit", {
        p_admin_id: getAdminId(),
        p_admin_name: admin_name ?? "Unknown",
        p_action: "update", p_entity_type: "landing_content", p_entity_id: id,
        p_field: Object.keys(data).join(", "),
        p_old_value: null,
        p_new_value: null,
        p_details: null,
      }); } catch {}
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "landing-content"] }),
  });
}

// ── CTA Buttons ──
export function useCTAButtons() {
  return useQuery({
    queryKey: ["admin", "cta-buttons"],
    queryFn: () => adminSelect<CTAButton>("cta_buttons", "*", { order: "priority asc" }),
  });
}

export function useUpdateCTAButton() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, admin_name, ...data }: { id: string; admin_name?: string } & Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "cta_buttons", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString(), updated_by: getAdminId() }, p_min_role: "marketing",
      });
      if (error) throw error;
      try { await supabase.rpc("log_launch_audit", {
        p_admin_id: getAdminId(),
        p_admin_name: admin_name ?? "Unknown",
        p_action: "update", p_entity_type: "cta_button", p_entity_id: id,
        p_field: Object.keys(data).join(", "),
        p_old_value: null,
        p_new_value: null,
        p_details: null,
      }); } catch {}
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "cta-buttons"] }),
  });
}

export function useResetCTAButton() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "cta_buttons", p_id: id,
        p_data: { destination: null, button_text: null, variant: null, visible: true, enabled: true, updated_at: new Date().toISOString() }, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "cta-buttons"] }),
  });
}

// ── Announcement Bar ──
export function useAnnouncementBar() {
  return useQuery({
    queryKey: ["admin", "announcement-bar"],
    queryFn: async () => {
      const data = await adminSelect<AnnouncementBar>("announcement_bar", "*");
      return data?.[0] ?? null;
    },
  });
}

export function useUpdateAnnouncementBar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<AnnouncementBar> & { admin_name?: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const existing = await adminSelect<AnnouncementBar>("announcement_bar", "*");
      const id = existing?.[0]?.id;
      if (!id) throw new Error("No announcement bar found");
      const { admin_name, ...updates } = data;
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "announcement_bar", p_id: id,
        p_data: { ...updates, updated_at: new Date().toISOString(), updated_by: getAdminId() }, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "announcement-bar"] }),
  });
}

// ── Waitlist Settings ──
export function useWaitlistSettings() {
  return useQuery({
    queryKey: ["admin", "waitlist-settings"],
    queryFn: async () => {
      const data = await adminSelect<WaitlistSettings>("waitlist_settings", "*");
      return data?.[0] ?? null;
    },
  });
}

export function useUpdateWaitlistSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<WaitlistSettings>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const existing = await adminSelect<WaitlistSettings>("waitlist_settings", "*");
      const id = existing?.[0]?.id;
      if (!id) throw new Error("No waitlist settings found");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "waitlist_settings", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString(), updated_by: getAdminId() }, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "waitlist-settings"] }),
  });
}

export function useWaitlistStats() {
  return useQuery({
    queryKey: ["admin", "waitlist-stats"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return null;
      const { data, error } = await supabase.rpc("get_waitlist_stats", { p_session_token: token() });
      if (error) throw error;
      return data as WaitlistStats;
    },
  });
}

// ── Social Links ──
export function useSocialLinks() {
  return useQuery({
    queryKey: ["admin", "social-links"],
    queryFn: () => adminSelect<SocialLink>("social_links", "*", { order: "sort_order asc" }),
  });
}

export function useUpdateSocialLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "social_links", p_id: id,
        p_data: data, p_min_role: "marketing",
      });
      if (error) throw error;
    },
    onMutate: async ({ id, ...data }) => {
      await qc.cancelQueries({ queryKey: ["admin", "social-links"] });
      const previous = qc.getQueryData<SocialLink[]>(["admin", "social-links"]);
      qc.setQueryData<SocialLink[]>(["admin", "social-links"], (old) =>
        old?.map((link) => link.id === id ? { ...link, ...data } : link)
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) qc.setQueryData(["admin", "social-links"], context.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin", "social-links"] }),
  });
}

// ── SEO Settings ──
export function useSEOSettings(pagePath = "/") {
  return useQuery({
    queryKey: ["admin", "seo", pagePath],
    queryFn: async () => {
      const data = await adminSelect<SEOSettings>("seo_settings", "*", { eq: ["page_path", pagePath] });
      return data?.[0] ?? null;
    },
  });
}

export function useUpdateSEOSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ page_path, admin_name, ...data }: { page_path: string; admin_name?: string } & Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const existing = await adminSelect<SEOSettings>("seo_settings", "*", { eq: ["page_path", page_path] });
      const id = existing?.[0]?.id;
      if (id) {
        const { error } = await supabase.rpc("admin_update", {
          p_session_token: token(), p_table: "seo_settings", p_id: id,
          p_data: { ...data, updated_at: new Date().toISOString(), updated_by: getAdminId() }, p_min_role: "marketing",
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("admin_insert", {
          p_session_token: token(), p_table: "seo_settings",
          p_data: { page_path, ...data, updated_by: getAdminId() }, p_min_role: "marketing",
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "seo"] }),
  });
}

// ── Launch Audit Log ──
export function useLaunchAuditLogs(limit = 50) {
  return useQuery({
    queryKey: ["admin", "launch-audit", limit],
    queryFn: () => adminSelect<LaunchAuditLog>("launch_audit_log", "*", { order: "created_at desc", limit }),
  });
}

// Helper to get admin ID from session
function getAdminId(): string | null {
  try {
    const token = getAdminToken();
    if (!token) return null;
    const payload = JSON.parse(atob(token.split(".")[1] ?? ""));
    return payload.sub ?? payload.admin_id ?? null;
  } catch { return null; }
}

// ── Referral Types ──
export interface DbReferralCode {
  id: string; user_id: string; code: string;
  total_referrals: number; active_referrals: number;
  rewards_earned: number; ai_credits: number; xp: number; level: number;
  created_at: string; updated_at: string;
}

export interface AdminReferralCode extends DbReferralCode {
  email: string | null;
  user_name: string | null;
}

export interface AdminUserReferral {
  id: string;
  referrer_id: string;
  referrer_email: string | null;
  referrer_name: string | null;
  referred_id: string;
  referred_email: string | null;
  referred_name: string | null;
  referral_code_id: string | null;
  status: string;
  reward_claimed: boolean;
  reward_id: string | null;
  joined_at: string | null;
  created_at: string;
}

export interface DbReferralReward {
  id: string; name: string; description: string | null;
  type: string; value: number; min_referrals: number;
  icon: string | null; color: string | null; active: boolean;
  created_at: string;
}

export interface DbUserReferral {
  id: string; referrer_id: string; referred_id: string;
  referral_code_id: string | null;
  status: string; reward_claimed: boolean;
  reward_id: string | null; joined_at: string | null;
  created_at: string;
}

export function useReferralCodes() {
  return useQuery({
    queryKey: ["admin", "referral-codes"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return [];
      const { data, error } = await supabase.rpc("get_admin_referral_codes", { p_session_token: token() });
      if (error) throw error;
      return (data ?? []) as AdminReferralCode[];
    },
  });
}

export function useReferralRewards() {
  return useQuery({
    queryKey: ["admin", "referral-rewards"],
    queryFn: () => adminSelect<DbReferralReward>("referral_rewards", "*", { order: "min_referrals asc" }),
  });
}

export function useUserReferrals() {
  return useQuery({
    queryKey: ["admin", "user-referrals"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED || !supabase) return [];
      const { data, error } = await supabase.rpc("get_admin_user_referrals", { p_session_token: token() });
      if (error) throw error;
      return (data ?? []) as AdminUserReferral[];
    },
  });
}

export function useCreateReferralReward() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_insert", {
        p_session_token: token(), p_table: "referral_rewards", p_data: data,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "referral-rewards"] }),
  });
}

export function useUpdateReferralReward() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: string; [key: string]: unknown }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "referral_rewards", p_id: id, p_data: data,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "referral-rewards"] }),
  });
}

export function useDeleteReferralReward() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "referral_rewards", p_id: id,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "referral-rewards"] }),
  });
}

// ── Demo Requests ──
export function useDemoRequests() {
  return useQuery({
    queryKey: ["admin", "demo-requests"],
    queryFn: () => adminSelect<DemoRequest>("demo_requests", "*", { order: "created_at desc" }),
    refetchInterval: 15_000,
  });
}

export function useUpdateDemoRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "demo_requests", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() }, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "demo-requests"] }),
  });
}

export function useDeleteDemoRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "demo_requests", p_id: id,
      });
      if (error) throw error;
    },
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ["admin", "demo-requests"] });
      const previous = qc.getQueryData<DemoRequest[]>(["admin", "demo-requests"]);
      qc.setQueryData<DemoRequest[]>(["admin", "demo-requests"], (old) => old?.filter((e) => e.id !== id));
      return { previous };
    },
    onError: (_err, _id, context) => { if (context?.previous) qc.setQueryData(["admin", "demo-requests"], context.previous); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "demo-requests"] }),
  });
}

// ── Feature & Service Requests ──
export function useFeatureRequests() {
  return useQuery({
    queryKey: ["admin", "feature-requests"],
    queryFn: () => adminSelect<FeatureRequestItem>("feature_requests", "*", { order: "created_at desc" }),
    refetchInterval: 15_000,
  });
}

export function useUpdateFeatureRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "feature_requests", p_id: id,
        p_data: { ...data, updated_at: new Date().toISOString() }, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "feature-requests"] }),
  });
}

export function useDeleteFeatureRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "feature_requests", p_id: id,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "feature-requests"] }),
  });
}

// ── Feedback Mutations ──
export function useUpdateFeedbackStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token(), p_table: "feedback", p_id: id,
        p_data: { status }, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "feedback"] }),
  });
}

export function useDeleteFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not available");
      const { error } = await supabase.rpc("admin_delete", {
        p_session_token: token(), p_table: "feedback", p_id: id, p_min_role: "support",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "feedback"] }),
  });
}

// ── Model Usage & Cost Analytics (combines audit_events + ai_chats messages) ──
export interface ModelMetricRow {
  model: string;
  provider: string;
  requests: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  estimatedTokens: number;
  costUsd: number;
  uniqueUsers: number;
  lastUsedAt: string | null;
}

export interface ModelUsageAnalytics {
  models: ModelMetricRow[];
  totalRequests: number;
  totalTokens: number;
  totalCostUsd: number;
  avgLatencyMs: number;
  dailyTrend: Array<{ date: string; requests: number; cost: number }>;
}

function estimateModelCostPer1MTokens(model: string, provider: string): number {
  const m = model.toLowerCase();
  const p = provider.toLowerCase();
  if (p === "local" || m.includes("local") || m.includes("ollama")) return 0;
  if (m.includes("opus")) return 15.0;
  if (m.includes("sonnet")) return 3.0;
  if (m.includes("haiku")) return 0.8;
  if (m.includes("gpt-4o-mini")) return 0.3;
  if (m.includes("gpt-4o") || m.includes("gpt-4")) return 5.0;
  if (m.includes("gemini") && m.includes("pro")) return 2.5;
  if (m.includes("gemini") && m.includes("flash")) return 0.2;
  if (m.includes("gemma") || m.includes("llama")) return 0.15;
  return 1.0;
}

export function useModelUsageAnalytics() {
  return useQuery({
    queryKey: ["admin", "models-analytics"],
    queryFn: async (): Promise<ModelUsageAnalytics> => {
      if (!SUPABASE_ENABLED || !supabase) {
        return { models: [], totalRequests: 0, totalTokens: 0, totalCostUsd: 0, avgLatencyMs: 0, dailyTrend: [] };
      }
      const [auditRows, chatRows] = await Promise.all([
        adminSelect<{
          ai_model: string | null;
          ai_provider: string | null;
          ai_latency_ms: number | null;
          ai_cost: number | null;
          ai_prompt_tokens: number | null;
          ai_completion_tokens: number | null;
          user_id: string | null;
          created_at: string | null;
        }>("audit_events", "ai_model, ai_provider, ai_latency_ms, ai_cost, ai_prompt_tokens, ai_completion_tokens, user_id, created_at", {
          order: "created_at desc",
          limit: 500,
        }).catch(() => []),
        adminSelect<{
          id: string;
          user_id: string | null;
          messages: Array<{
            role?: string;
            text?: string;
            model?: string;
            provider?: string;
            latencyMs?: number;
            tokens?: number;
            cost?: number;
          }> | null;
          created_at: string | null;
          updated_at: string | null;
        }>("ai_chats", "id, user_id, messages, created_at, updated_at", {
          order: "updated_at desc",
          limit: 500,
        }).catch(() => []),
      ]);

      type Acc = {
        provider: string;
        requests: number;
        latencies: number[];
        tokens: number;
        cost: number;
        users: Set<string>;
        lastUsedAt: string | null;
      };
      const map = new Map<string, Acc>();
      const dailyMap = new Map<string, { requests: number; cost: number }>();

      const recordEvent = (
        model: string,
        provider: string,
        latencyMs: number | null,
        tokens: number,
        explicitCost: number | null,
        userId: string | null,
        at: string | null,
      ) => {
        const key = model.trim() || "unknown";
        if (!map.has(key)) {
          map.set(key, {
            provider: provider || "unknown",
            requests: 0,
            latencies: [],
            tokens: 0,
            cost: 0,
            users: new Set<string>(),
            lastUsedAt: at,
          });
        }
        const acc = map.get(key)!;
        acc.requests += 1;
        if (latencyMs != null && latencyMs > 0) acc.latencies.push(latencyMs);
        acc.tokens += tokens;
        const computedCost = explicitCost != null
          ? explicitCost
          : (tokens / 1_000_000) * estimateModelCostPer1MTokens(key, acc.provider);
        acc.cost += computedCost;
        if (userId) acc.users.add(userId);
        if (at && (!acc.lastUsedAt || at > acc.lastUsedAt)) acc.lastUsedAt = at;

        if (at) {
          const day = at.slice(0, 10);
          const cur = dailyMap.get(day) ?? { requests: 0, cost: 0 };
          cur.requests += 1;
          cur.cost += computedCost;
          dailyMap.set(day, cur);
        }
      };

      for (const e of auditRows) {
        if (!e.ai_model) continue;
        const tok = (e.ai_prompt_tokens ?? 0) + (e.ai_completion_tokens ?? 0);
        recordEvent(e.ai_model, e.ai_provider ?? "unknown", e.ai_latency_ms, tok, e.ai_cost, e.user_id, e.created_at);
      }

      for (const chat of chatRows) {
        const msgs = Array.isArray(chat.messages) ? chat.messages : [];
        const at = chat.updated_at || chat.created_at;
        for (const m of msgs) {
          if (m.role !== "ai" && !m.model) continue;
          const modelName = m.model || "noska-assistant";
          const providerName = m.provider || (modelName.includes("claude") ? "Anthropic" : modelName.includes("gpt") ? "OpenAI" : modelName.includes("gemini") ? "Google" : "Noska AI");
          const estTokens = typeof m.tokens === "number" && m.tokens > 0
            ? m.tokens
            : Math.max(24, Math.round(((m.text || "").length) / 4));
          recordEvent(
            modelName,
            providerName,
            typeof m.latencyMs === "number" ? m.latencyMs : null,
            estTokens,
            typeof m.cost === "number" ? m.cost : null,
            chat.user_id,
            at,
          );
        }
      }

      const models: ModelMetricRow[] = Array.from(map.entries())
        .map(([model, acc]) => {
          const sortedLat = [...acc.latencies].sort((a, b) => a - b);
          const avgLatencyMs = sortedLat.length
            ? Math.round(sortedLat.reduce((s, n) => s + n, 0) / sortedLat.length)
            : 0;
          const p95LatencyMs = sortedLat.length
            ? sortedLat[Math.min(sortedLat.length - 1, Math.floor(sortedLat.length * 0.95))]
            : 0;
          return {
            model,
            provider: acc.provider,
            requests: acc.requests,
            avgLatencyMs,
            p95LatencyMs,
            estimatedTokens: acc.tokens,
            costUsd: acc.cost,
            uniqueUsers: acc.users.size,
            lastUsedAt: acc.lastUsedAt,
          };
        })
        .sort((a, b) => b.requests - a.requests);

      const totalRequests = models.reduce((s, m) => s + m.requests, 0);
      const totalTokens = models.reduce((s, m) => s + m.estimatedTokens, 0);
      const totalCostUsd = models.reduce((s, m) => s + m.costUsd, 0);
      const latModels = models.filter((m) => m.avgLatencyMs > 0);
      const avgLatencyMs = latModels.length
        ? Math.round(latModels.reduce((s, m) => s + m.avgLatencyMs, 0) / latModels.length)
        : 0;

      const dailyTrend = Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-14)
        .map(([day, val]) => ({ date: day.slice(5), requests: val.requests, cost: Number(val.cost.toFixed(4)) }));

      return { models, totalRequests, totalTokens, totalCostUsd, avgLatencyMs, dailyTrend };
    },
    refetchInterval: 60000,
  });
}

// ── Comprehensive Platform Analytics ──
export interface PlatformAnalyticsData {
  days: number;
  totals: {
    users: number;
    pages: number;
    activePages: number;
    aiChats: number;
    workspaces: number;
    eventsInWindow: number;
    signupsInWindow: number;
    avgRating: number;
  };
  dailySeries: Array<{ date: string; signups: number; activity: number; pages: number }>;
  topActions: Array<{ action: string; count: number }>;
  feedbackByCategory: Array<{ category: string; count: number }>;
}

export function usePlatformAnalytics(days = 30) {
  return useQuery({
    queryKey: ["admin", "platform-analytics", days],
    queryFn: async (): Promise<PlatformAnalyticsData> => {
      if (!SUPABASE_ENABLED || !supabase) {
        return {
          days,
          totals: { users: 0, pages: 0, activePages: 0, aiChats: 0, workspaces: 0, eventsInWindow: 0, signupsInWindow: 0, avgRating: 0 },
          dailySeries: [],
          topActions: [],
          feedbackByCategory: [],
        };
      }
      const [users, events, pages, chats, workspaces, feedback] = await Promise.all([
        adminSelect<{ created_at: string | null }>("user_profiles", "created_at", { order: "created_at asc", limit: 2000 }).catch(() => []),
        adminSelect<{ action: string | null; created_at: string | null }>("audit_events", "action, created_at", { order: "created_at desc", limit: 2000 }).catch(() => []),
        adminSelect<{ created_at: string | null; trashed: boolean | null }>("pages", "created_at, trashed", { order: "created_at desc", limit: 2000 }).catch(() => []),
        adminSelect<{ created_at: string | null }>("ai_chats", "created_at", { order: "created_at desc", limit: 1000 }).catch(() => []),
        adminSelect<{ created_at: string | null }>("workspaces", "created_at", { order: "created_at desc", limit: 1000 }).catch(() => []),
        adminSelect<{ rating: number; category: string }>("feedback", "rating, category", { limit: 500 }).catch(() => []),
      ]);

      const now = new Date();
      const labels: string[] = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        labels.push(d.toISOString().slice(0, 10));
      }
      const labelSet = new Set(labels);

      const signupMap = new Map<string, number>();
      const activityMap = new Map<string, number>();
      const pageMap = new Map<string, number>();
      const actionCounts = new Map<string, number>();

      let signupsInWindow = 0;
      for (const u of users) {
        if (!u.created_at) continue;
        const day = u.created_at.slice(0, 10);
        if (labelSet.has(day)) {
          signupsInWindow++;
          signupMap.set(day, (signupMap.get(day) ?? 0) + 1);
        }
      }

      let eventsInWindow = 0;
      for (const e of events) {
        if (e.action) actionCounts.set(e.action, (actionCounts.get(e.action) ?? 0) + 1);
        if (!e.created_at) continue;
        const day = e.created_at.slice(0, 10);
        if (labelSet.has(day)) {
          eventsInWindow++;
          activityMap.set(day, (activityMap.get(day) ?? 0) + 1);
        }
      }

      for (const p of pages) {
        if (!p.created_at) continue;
        const day = p.created_at.slice(0, 10);
        if (labelSet.has(day)) pageMap.set(day, (pageMap.get(day) ?? 0) + 1);
      }

      const catMap = new Map<string, number>();
      let ratingSum = 0;
      for (const f of feedback) {
        ratingSum += Number(f.rating || 0);
        if (f.category) catMap.set(f.category, (catMap.get(f.category) ?? 0) + 1);
      }

      return {
        days,
        totals: {
          users: users.length,
          pages: pages.length,
          activePages: pages.filter((p) => !p.trashed).length,
          aiChats: chats.length,
          workspaces: workspaces.length,
          eventsInWindow,
          signupsInWindow,
          avgRating: feedback.length > 0 ? Number((ratingSum / feedback.length).toFixed(2)) : 0,
        },
        dailySeries: labels.map((d) => ({
          date: d.slice(5),
          signups: signupMap.get(d) ?? 0,
          activity: activityMap.get(d) ?? 0,
          pages: pageMap.get(d) ?? 0,
        })),
        topActions: Array.from(actionCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([action, count]) => ({ action, count })),
        feedbackByCategory: Array.from(catMap.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([category, count]) => ({ category, count })),
      };
    },
    refetchInterval: 60000,
  });
}

