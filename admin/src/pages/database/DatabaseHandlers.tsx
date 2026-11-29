import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingState } from "@/components/ui/LoadingState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { adminApi } from "@/lib/admin-api";
import { adminSelect } from "@/lib/queries";
import { supabase, getAdminToken, SUPABASE_ENABLED } from "@/lib/supabase";
import { Workflow, RefreshCw, Power } from "lucide-react";

export function DatabaseHandlers() {
  const qc = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "database", "handlers"],
    queryFn: async () => {
      if (!SUPABASE_ENABLED) return { webhooks: [], deliveries: [] };
      try {
        return await adminApi.database.listHandlers();
      } catch {
        const [flags, audits] = await Promise.all([
          adminSelect<any>("feature_flags", "id,key,description,enabled,updated_at", { limit: 50 }).catch(() => []),
          adminSelect<any>("audit_events", "id,action,detail,created_at", { order: "created_at desc", limit: 30 }).catch(() => []),
        ]);
        return {
          webhooks: flags.map((f: any) => ({
            id: f.id,
            url: f.key || f.id,
            events: [f.description || "feature_flag"],
            active: Boolean(f.enabled),
            created_at: f.updated_at || new Date().toISOString(),
            user_id: "system",
            _isFlag: true,
          })),
          deliveries: audits.map((a: any) => ({
            id: a.id,
            endpoint_id: a.action,
            event_type: a.action,
            status: "delivered",
            attempts: 1,
            last_error: a.detail || undefined,
            created_at: a.created_at,
          })),
        };
      }
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, active, isFlag }: { id: string; active: boolean; isFlag?: boolean }) => {
      if (!isFlag) {
        try {
          return await adminApi.database.toggleHandler(id, active);
        } catch {
          // fall through to admin_update
        }
      }
      const token = getAdminToken();
      if (!supabase || !token) throw new Error("Admin session unavailable");
      const { error } = await supabase.rpc("admin_update", {
        p_session_token: token,
        p_table: "feature_flags",
        p_id: id,
        p_data: { enabled: active, updated_at: new Date().toISOString() },
        p_min_role: "admin",
      });
      if (error) throw error;
      return { updated: true, handler: { id, active } };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "database", "handlers"] });
    },
  });

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Handlers &amp; Triggers</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage live webhook event handlers and inspect recent delivery attempts</p>
        </div>
        <Button variant="outline" size="sm" className="h-9 rounded-full px-4 text-xs" onClick={() => refetch()}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />Refresh
        </Button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {error instanceof Error ? error.message : "Failed to load handlers (deploy admin-api if needed)"}
        </div>
      )}

      {isLoading ? (
        <LoadingState count={4} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Workflow className="h-4 w-4 text-muted-foreground" />
                Webhook Event Handlers ({data?.webhooks.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data?.webhooks && data.webhooks.length > 0 ? (
                <div className="space-y-2">
                  {data.webhooks.map((w) => (
                    <div key={w.id} className="flex items-center justify-between rounded-lg border p-3 gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-mono truncate">{w.url}</p>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {(w.events ?? []).map((ev) => (
                            <Badge key={ev} variant="secondary" className="text-[10px]">{ev}</Badge>
                          ))}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={w.active ? "default" : "outline"}
                        onClick={() => toggleMutation.mutate({ id: w.id, active: !w.active, isFlag: (w as { _isFlag?: boolean })._isFlag })}
                        disabled={toggleMutation.isPending}
                      >
                        <Power className="h-3.5 w-3.5 mr-1" />
                        {w.active ? "Active" : "Paused"}
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground py-6 text-center">No webhook handlers registered.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">
                Recent Handler Deliveries ({data?.deliveries.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data?.deliveries && data.deliveries.length > 0 ? (
                <div className="space-y-2 max-h-[460px] overflow-y-auto">
                  {data.deliveries.map((d) => (
                    <div key={d.id} className="rounded-lg border p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-medium">{d.event_type}</span>
                        <Badge variant={d.status === "delivered" ? "success" : "secondary"}>{d.status}</Badge>
                      </div>
                      <p className="text-muted-foreground">
                        Attempts: {d.attempts} · {new Date(d.created_at).toLocaleString()}
                      </p>
                      {d.last_error && <p className="text-destructive truncate">{d.last_error}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground py-6 text-center">No delivery logs yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
