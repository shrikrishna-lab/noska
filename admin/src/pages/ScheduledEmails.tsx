import { useMemo } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useEmailCampaigns, useUpdateEmailCampaign } from "@/lib/queries";
import { useRealtimeInvalidate } from "@/lib/queries";
import { LoadingState } from "@/components/ui/LoadingState";
import { Clock, Send, XCircle, Calendar } from "lucide-react";
import toast from "react-hot-toast";

export function ScheduledEmails() {
  const { data: campaigns, isLoading } = useEmailCampaigns();
  const update = useUpdateEmailCampaign();
  useRealtimeInvalidate(["admin", "campaigns"], "email_campaigns");

  const scheduled = useMemo(() =>
    (campaigns ?? []).filter((c) => c.status === "scheduled").sort(
      (a, b) => new Date(a.scheduled_for ?? 0).getTime() - new Date(b.scheduled_for ?? 0).getTime()
    ),
    [campaigns]
  );

  const handleCancel = async (id: string) => {
    try {
      await update.mutateAsync({ id, status: "draft", scheduled_for: null });
      toast.success("Campaign unscheduled");
    } catch { toast.error("Failed to unschedule campaign"); }
  };

  const handleSendNow = async (id: string) => {
    try {
      await update.mutateAsync({ id, status: "sending" });
      toast.success("Campaign sending...");
    } catch { toast.error("Failed to send campaign"); }
  };

  if (isLoading) return <LoadingState />;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="rounded-3xl border border-border/80 bg-stone-100/75 dark:bg-stone-900/40 p-5 sm:p-6 shadow-xs flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Scheduled Emails</h1>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">{scheduled.length} campaigns queued for future dispatch</p>
        </div>
        <Badge variant="outline" className="h-8 rounded-full px-3.5 text-xs tabular-nums">
          {scheduled.length} scheduled
        </Badge>
      </div>

      {scheduled.length === 0 ? (
        <Card className="rounded-3xl border-border/80 shadow-xs">
          <CardContent className="p-12 text-center text-muted-foreground">
            <Calendar className="mx-auto h-12 w-12 mb-3 opacity-30" />
            <p>No scheduled campaigns</p>
            <p className="text-xs mt-1">Schedule a campaign from the Email Campaigns page</p>
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs">
          <div className="relative pl-6 space-y-3 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-border">
            {scheduled.map((c) => (
              <div key={c.id} className="relative">
                <span className="absolute -left-[22px] top-5 h-3 w-3 rounded-full bg-lime-400 border-2 border-card" />
                <div className="rounded-2xl border border-border/70 bg-background/70 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="rounded-xl p-2 bg-indigo-100 dark:bg-indigo-900/30">
                      <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{c.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.recipients} recipients · Subject: {c.subject}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Scheduled: {c.scheduled_for ? new Date(c.scheduled_for).toLocaleString() : "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className="rounded-full tabular-nums">{new Date(c.scheduled_for ?? "").toLocaleDateString()}</Badge>
                    <Button variant="outline" size="sm" className="h-8 rounded-full text-xs" onClick={() => handleSendNow(c.id)}>
                      <Send className="mr-1 h-3 w-3" /> Send Now
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => handleCancel(c.id)}>
                      <XCircle className="h-4 w-4 text-red-400" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
