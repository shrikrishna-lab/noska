import { PageHeader } from "@/components/ui/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useNotifications } from "@/lib/queries";
import { formatRelativeTime, cn } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import type { NotificationItem } from "@/lib/types";

const severityIcons: Record<string, string> = { info: "bg-blue-500", warning: "bg-warning", critical: "bg-destructive" };
const typeLabels: Record<string, string> = { invitation: "Invitation", error: "Error", deployment: "Deployment", billing: "Billing", feedback: "Feedback", security: "Security" };

export function Notifications() {
  const { data: notifs, isLoading } = useNotifications();

  if (isLoading) return <div className="p-6"><PageHeader title="Notifications" description="System notifications" /><LoadingState count={5} /></div>;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">System Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">Platform alerts, system events, and unread notices</p>
        </div>
        <span className="inline-flex h-9 items-center rounded-full border border-border/80 bg-card px-4 text-xs font-medium tabular-nums text-foreground">
          {notifs?.length ?? 0} alerts
        </span>
      </div>
      <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs">
        {notifs && notifs.length > 0 ? (
          <div className="space-y-2.5">
            {notifs.map((n) => (
              <div
                key={n.id}
                className={cn(
                  "flex items-start gap-4 rounded-2xl border border-border/70 bg-background/70 p-4 transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-md",
                  n.unread && "border-primary/30 bg-primary/[0.03]"
                )}
              >
                <div className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", severityIcons[n.severity] ?? "bg-blue-500")} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={cn("text-sm", n.unread && "font-semibold")}>{n.title}</span>
                    <Badge variant="outline" className="rounded-full text-[10px] px-2">{typeLabels[n.type] ?? n.type}</Badge>
                    {n.unread && <div className="h-1.5 w-1.5 rounded-full bg-primary" />}
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{n.detail}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">{formatRelativeTime(n.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No notifications" description="Notifications will appear here as system events occur." />
        )}
      </div>
    </div>
  );
}
