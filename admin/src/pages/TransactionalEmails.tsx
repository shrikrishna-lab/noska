import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Portal } from "@/components/ui/Portal";
import { ArrowRight, Bell, Mail, RotateCcw, FileText, Send, X, Loader2 } from "lucide-react";
import { useEmailTemplates, useRealtimeInvalidate } from "@/lib/queries";
import { sendEmail } from "@/lib/email";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatRelativeTime } from "@/lib/utils";
import { Link } from "react-router-dom";
import type { EmailTemplate } from "@/lib/types";
import toast from "react-hot-toast";

function TestEmailDialog({ template, onClose }: { template: EmailTemplate; onClose: () => void }) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState(template.subject ?? "");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const handleSend = async () => {
    if (!to.trim()) { toast.error("Enter a recipient email"); return; }
    setSending(true);
    setResult(null);
    try {
      const res = await sendEmail({
        to: to.trim(),
        subject: subject.trim() || `${template.name} — test`,
        html: template.html_content || "<p>This is a test email.</p>",
      });
      if (res.error) { setResult(`Failed: ${res.error}`); toast.error("Test email failed"); }
      else { setResult("Test email sent"); toast.success("Test email sent"); }
    } catch (e) {
      setResult(e instanceof Error ? e.message : "Send failed");
      toast.error("Test email failed");
    }
    setSending(false);
  };

  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
        <div className="w-full max-w-md rounded-xl border bg-background p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Test Email</h2>
            <Button variant="ghost" size="icon" onClick={onClose}><X className="h-4 w-4" /></Button>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Send <strong>{template.name}</strong> to a recipient.
          </p>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Recipient Email</Label>
              <Input type="email" placeholder="you@example.com" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Subject</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            {result && (
              <div className="rounded-lg bg-muted p-3 text-sm">{result}</div>
            )}
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={onClose} disabled={sending}>Cancel</Button>
              <Button className="flex-1" onClick={handleSend} disabled={sending || !to.trim()}>
                {sending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
                Send Test
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}

export function TransactionalEmails() {
  useRealtimeInvalidate(["admin", "email-templates"], "email_templates");
  const { data: templates, isLoading } = useEmailTemplates();
  const [testing, setTesting] = useState<EmailTemplate | null>(null);

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <PageHeader title="Transactional Emails" description="Automated email flows triggered by user actions" />
        <LoadingState count={6} />
      </div>
    );
  }

  const active = (templates ?? []).filter((t) => t.status === "published");

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Transactional Emails</h1>
          <p className="mt-1 text-sm text-muted-foreground">Automated email flows triggered by user actions</p>
        </div>
        <span className="inline-flex h-9 items-center rounded-full border border-border/80 bg-card px-4 text-xs font-medium tabular-nums text-foreground">
          {active.length} published / {(templates ?? []).length} total
        </span>
      </div>

      <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-border/70 pb-3">
          <span className="relative pb-2 text-sm font-medium text-foreground">
            Configured Templates
            <span className="absolute inset-x-0 -bottom-[13px] h-0.5 rounded-full bg-rose-500" />
          </span>
        </div>

        {templates && templates.length > 0 ? (
          <div className="space-y-2.5">
            {(templates ?? []).map((tpl) => {
              const isPublished = active.some((a) => a.id === tpl.id);
              return (
                <div
                  key={tpl.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/70 px-4 py-3.5 transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-md ${
                    tpl.status === "archived" ? "opacity-55" : ""
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="rounded-xl p-2 bg-indigo-100 dark:bg-indigo-900/30 shrink-0">
                      <Mail className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-foreground truncate">{tpl.name}</p>
                        <Badge variant={isPublished ? "default" : "outline"} className="rounded-full text-[10px]">
                          {tpl.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {tpl.subject || "No subject"} {tpl.updated_at ? `· Updated ${formatRelativeTime(tpl.updated_at)}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link to={`/email-templates/${tpl.id}/edit`}>
                      <Button variant="outline" size="sm" className="h-8 rounded-full text-xs">
                        <Bell className="mr-1 h-3 w-3" /> Configure
                      </Button>
                    </Link>
                    <Button variant="outline" size="sm" className="h-8 rounded-full text-xs" onClick={() => setTesting(tpl)}>
                      <RotateCcw className="mr-1 h-3 w-3" /> Test
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="No email templates"
            description="Transactional email templates will appear here once created."
            icon={FileText}
          />
        )}
      </div>

      <Card className="rounded-3xl border-border/80 shadow-xs">
        <CardHeader><CardTitle className="text-sm font-semibold">Automation Rules</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>Transactional emails are sent automatically based on events. Configure which templates to use for each trigger above. When no template is assigned, the system will use the default built-in email.</p>
        </CardContent>
      </Card>

      {testing && <TestEmailDialog template={testing} onClose={() => setTesting(null)} />}
    </div>
  );
}
