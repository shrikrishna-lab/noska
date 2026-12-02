/**
 * Admin data layer for server-delivered user notifications
 * (user_notifications table via the admin_user_notification_* RPCs).
 */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase, SUPABASE_ENABLED, getAdminToken } from "@/lib/supabase";

function token(): string {
  const t = getAdminToken();
  if (!t) throw new Error("No admin session. Please sign in again.");
  return t;
}

export type TargetFilter =
  | { type: "plan"; value: "free" | "plus" | "pro" | "team" | "enterprise" }
  | { type: "role"; value: "moderator" | "user" }
  | { type: "organization"; value: string };

export interface UserNotificationRow {
  id: string;
  title: string;
  body: string;
  category: string;
  severity: string;
  is_test: boolean;
  created_by_email: string | null;
  created_at: string;
  broadcast: boolean;
  target_label: string;
  read_count: number;
  recipient_count?: number;
  action_label?: string | null;
  action_url?: string | null;
  target_filter?: TargetFilter | null;
  scheduled_at?: string | null;
  dispatched_at?: string | null;
  cancelled_at?: string | null;
  status?: "scheduled" | "cancelled" | "sent";
}

export interface UserNotificationKpis {
  sent_30d: number;
  broadcasts_30d: number;
  tests_30d: number;
  recipients_30d: number;
  read_rate_30d: number | null;
}

export interface UserNotificationOverview {
  kpis: UserNotificationKpis;
  recent: UserNotificationRow[];
}

export interface PreviewCountResult {
  total: number;
  eligible: number;
}

async function rpc<T>(fn: string, params: Record<string, unknown>): Promise<T> {
  if (!SUPABASE_ENABLED || !supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase.rpc(fn, { p_session_token: token(), ...params });
  if (error) throw error;
  return data as T;
}

export function useUserNotificationOverview() {
  return useQuery({
    queryKey: ["admin", "user-notifications", "overview"],
    queryFn: () => rpc<UserNotificationOverview>("admin_user_notification_overview", {}),
    refetchInterval: 60_000,
  });
}

export function usePreviewNotificationCount(
  enabled: boolean,
  broadcast: boolean,
  targetFilter: TargetFilter | null,
) {
  return useQuery({
    queryKey: ["admin", "user-notifications", "preview-count", broadcast, targetFilter],
    queryFn: () =>
      rpc<PreviewCountResult>("admin_user_notification_preview_count", {
        p_broadcast: broadcast,
        p_target_filter: broadcast ? null : targetFilter,
      }),
    enabled: enabled && (broadcast || Boolean(targetFilter?.value)),
    staleTime: 15_000,
  });
}

export interface SendNotificationInput {
  title: string;
  body: string;
  category: string;
  severity: string;
  broadcast: boolean;
  userIds: string[];
  isTest: boolean;
  actionLabel?: string | null;
  actionUrl?: string | null;
  targetFilter?: TargetFilter | null;
  scheduledAt?: string | null;
}

export function useSendUserNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SendNotificationInput) =>
      rpc<{ ids: string[]; count: number; broadcast: boolean; scheduled?: boolean }>(
        "admin_user_notification_send",
        {
          p_title: input.title,
          p_body: input.body,
          p_category: input.category,
          p_severity: input.severity,
          p_user_ids: input.broadcast || input.targetFilter ? null : input.userIds,
          p_broadcast: input.broadcast,
          p_is_test: input.isTest,
          p_action_label: input.actionLabel?.trim() || null,
          p_action_url: input.actionUrl?.trim() || null,
          p_target_filter: input.broadcast ? null : (input.targetFilter ?? null),
          p_scheduled_at: input.scheduledAt || null,
        },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "user-notifications"] });
    },
  });
}

export function useCancelUserNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) =>
      rpc<boolean>("admin_user_notification_cancel", { p_notification_id: notificationId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "user-notifications"] });
    },
  });
}

export function useDeleteUserNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) =>
      rpc<boolean>("admin_user_notification_delete", { p_notification_id: notificationId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "user-notifications"] });
    },
  });
}
