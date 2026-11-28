import { lazy, Suspense } from "react";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryCache, MutationCache, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DialogProvider } from "@/components/ui/ConfirmationDialog";
import { AuthProvider, useAuth } from "@/lib/auth";
import { isUnauthorizedError, triggerSessionExpired } from "@/lib/session-expired";
import { Shell } from "@/components/layout/Shell";
import { RouteGuard } from "@/components/layout/RouteGuard";
import { Login } from "@/pages/Login";
import { ResetPassword } from "@/pages/ResetPassword";
import { Forbidden } from "@/pages/Forbidden";
import { Loader2 } from "lucide-react";

const Dashboard = lazy(() => import("@/pages/Dashboard").then((m) => ({ default: m.Dashboard })));
const Analytics = lazy(() => import("@/pages/Analytics").then((m) => ({ default: m.Analytics })));
const UserFunnel = lazy(() => import("@/pages/UserFunnel"));
const Waitlist = lazy(() => import("@/pages/Waitlist").then((m) => ({ default: m.Waitlist })));
const WaitlistAnalyticsPage = lazy(() => import("@/pages/WaitlistAnalyticsPage"));
const Users = lazy(() => import("@/pages/Users").then((m) => ({ default: m.Users })));
const UserDetail = lazy(() => import("@/pages/UserDetail").then((m) => ({ default: m.UserDetail })));
const BannedUsers = lazy(() => import("@/pages/BannedUsers").then((m) => ({ default: m.BannedUsers })));
const Trash = lazy(() => import("@/pages/Trash").then((m) => ({ default: m.Trash })));
const Workspaces = lazy(() => import("@/pages/Workspaces").then((m) => ({ default: m.Workspaces })));
const Teams = lazy(() => import("@/pages/Teams").then((m) => ({ default: m.Teams })));
const BillingOverview = lazy(() => import("@/pages/billing/BillingOverview").then((m) => ({ default: m.BillingOverview })));
const BillingPlans = lazy(() => import("@/pages/billing/BillingPlans").then((m) => ({ default: m.BillingPlans })));
const BillingSubscriptions = lazy(() => import("@/pages/billing/BillingSubscriptions").then((m) => ({ default: m.BillingSubscriptions })));
const BillingCoupons = lazy(() => import("@/pages/billing/BillingCoupons").then((m) => ({ default: m.BillingCoupons })));
const BillingOverrides = lazy(() => import("@/pages/billing/BillingOverrides").then((m) => ({ default: m.BillingOverrides })));
const BillingWebhooks = lazy(() => import("@/pages/billing/BillingWebhooks").then((m) => ({ default: m.BillingWebhooks })));
const BillingAudit = lazy(() => import("@/pages/billing/BillingAudit").then((m) => ({ default: m.BillingAudit })));
const BillingConfig = lazy(() => import("@/pages/billing/BillingConfig").then((m) => ({ default: m.BillingConfig })));
const BillingFeatures = lazy(() => import("@/pages/billing/BillingFeatures").then((m) => ({ default: m.BillingFeatures })));
const BillingUsage = lazy(() => import("@/pages/billing/BillingUsage").then((m) => ({ default: m.BillingUsage })));
const BillingCustomers = lazy(() => import("@/pages/billing/BillingCustomers").then((m) => ({ default: m.BillingCustomers })));
const BillingTopups = lazy(() => import("@/pages/billing/BillingTopups").then((m) => ({ default: m.BillingTopups })));
const BillingFailed = lazy(() => import("@/pages/billing/BillingFailed").then((m) => ({ default: m.BillingFailed })));
const Models = lazy(() => import("@/pages/Models").then((m) => ({ default: m.Models })));
const FeatureFlags = lazy(() => import("@/pages/FeatureFlags").then((m) => ({ default: m.FeatureFlags })));
const Widgets = lazy(() => import("@/pages/Widgets").then((m) => ({ default: m.Widgets })));
const UserNotifications = lazy(() => import("@/pages/UserNotifications").then((m) => ({ default: m.UserNotifications })));
const WidgetDetail = lazy(() => import("@/pages/WidgetDetail").then((m) => ({ default: m.WidgetDetail })));
const EmailCampaigns = lazy(() => import("@/pages/EmailCampaigns").then((m) => ({ default: m.EmailCampaigns })));
const Referrals = lazy(() => import("@/pages/Referrals").then((m) => ({ default: m.Referrals })));
const LaunchControl = lazy(() => import("@/pages/LaunchControl").then((m) => ({ default: m.LaunchControl })));
const LandingPage = lazy(() => import("@/pages/LandingPage").then((m) => ({ default: m.LandingPage })));
const CTAManager = lazy(() => import("@/pages/CTAManager").then((m) => ({ default: m.CTAManager })));
const AnnouncementBarPage = lazy(() => import("@/pages/AnnouncementBar").then((m) => ({ default: m.AnnouncementBarPage })));
const WaitlistSettingsPage = lazy(() => import("@/pages/WaitlistSettings").then((m) => ({ default: m.WaitlistSettingsPage })));
const SEOSettingsPage = lazy(() => import("@/pages/SEOSettings").then((m) => ({ default: m.SEOSettingsPage })));
const SocialLinksPage = lazy(() => import("@/pages/SocialLinks").then((m) => ({ default: m.SocialLinksPage })));
const DemoRequests = lazy(() => import("@/pages/DemoRequests").then((m) => ({ default: m.DemoRequests })));
const Feedback = lazy(() => import("@/pages/Feedback").then((m) => ({ default: m.Feedback })));
const Support = lazy(() => import("@/pages/Support").then((m) => ({ default: m.Support })));
const AuditLogs = lazy(() => import("@/pages/AuditLogs").then((m) => ({ default: m.AuditLogs })));
const NotificationDetail = lazy(() => import("@/pages/NotificationDetail").then((m) => ({ default: m.NotificationDetail })));
const Roadmap = lazy(() => import("@/pages/Roadmap").then((m) => ({ default: m.Roadmap })));
const ChangelogEntries = lazy(() => import("@/pages/ChangelogEntries").then((m) => ({ default: m.ChangelogEntries })));
const BlogPosts = lazy(() => import("@/pages/BlogPosts").then((m) => ({ default: m.BlogPosts })));
const LegalPages = lazy(() => import("@/pages/LegalPages").then((m) => ({ default: m.LegalPages })));
const InfoCards = lazy(() => import("@/pages/InfoCards").then((m) => ({ default: m.InfoCardsPage })));
const Broadcasts = lazy(() => import("@/pages/Broadcasts").then((m) => ({ default: m.Broadcasts })));
const EmailAnalytics = lazy(() => import("@/pages/EmailAnalytics").then((m) => ({ default: m.EmailAnalytics })));
const Settings = lazy(() => import("@/pages/Settings").then((m) => ({ default: m.Settings })));
const AdminAccounts = lazy(() => import("@/pages/AdminAccounts").then((m) => ({ default: m.AdminAccounts })));
const ContentPages = lazy(() => import("@/pages/ContentPages").then((m) => ({ default: m.ContentPages })));
const ContentFiles = lazy(() => import("@/pages/ContentFiles").then((m) => ({ default: m.ContentFiles })));
const ContentTemplates = lazy(() => import("@/pages/ContentTemplates").then((m) => ({ default: m.ContentTemplates })));
const AnnouncementCards = lazy(() => import("@/pages/AnnouncementCards").then((m) => ({ default: m.AnnouncementCardsPage })));
const Releases = lazy(() => import("@/pages/Releases").then((m) => ({ default: m.ReleasesPage })));

const MonitoringOverview = lazy(() => import("@/pages/monitoring/Overview").then((m) => ({ default: m.MonitoringOverview })));
const MonitoringErrors = lazy(() => import("@/pages/monitoring/Errors").then((m) => ({ default: m.MonitoringErrors })));
const MonitoringPerformance = lazy(() => import("@/pages/monitoring/Performance").then((m) => ({ default: m.MonitoringPerformance })));
const MonitoringSessions = lazy(() => import("@/pages/monitoring/Sessions").then((m) => ({ default: m.MonitoringSessions })));
const MonitoringInfrastructure = lazy(() => import("@/pages/monitoring/Infrastructure").then((m) => ({ default: m.MonitoringInfrastructure })));
const MonitoringEmailHealth = lazy(() => import("@/pages/monitoring/EmailHealth").then((m) => ({ default: m.MonitoringEmailHealth })));
const MonitoringDeployments = lazy(() => import("@/pages/monitoring/Deployments").then((m) => ({ default: m.MonitoringDeployments })));
const MonitoringLogs = lazy(() => import("@/pages/monitoring/Logs").then((m) => ({ default: m.MonitoringLogs })));
const MonitoringIntegrations = lazy(() => import("@/pages/monitoring/Integrations").then((m) => ({ default: m.MonitoringIntegrations })));
const NotificationCenter = lazy(() => import("@/pages/NotificationCenter").then((m) => ({ default: m.NotificationCenter })));
const EmailDashboard = lazy(() => import("@/pages/EmailDashboard").then((m) => ({ default: m.EmailDashboard })));
const EmailTemplates = lazy(() => import("@/pages/EmailTemplates").then((m) => ({ default: m.EmailTemplates })));
const EmailTemplateEditor = lazy(() => import("@/pages/EmailTemplateEditor").then((m) => ({ default: m.EmailTemplateEditor })));
const TransactionalEmails = lazy(() => import("@/pages/TransactionalEmails").then((m) => ({ default: m.TransactionalEmails })));
const AudienceManager = lazy(() => import("@/pages/AudienceManager").then((m) => ({ default: m.AudienceManager })));
const Subscribers = lazy(() => import("@/pages/Subscribers").then((m) => ({ default: m.Subscribers })));
const Segments = lazy(() => import("@/pages/Segments").then((m) => ({ default: m.Segments })));
const ScheduledEmails = lazy(() => import("@/pages/ScheduledEmails").then((m) => ({ default: m.ScheduledEmails })));
const BrandSettings = lazy(() => import("@/pages/BrandSettings").then((m) => ({ default: m.BrandSettings })));
const EmailHistory = lazy(() => import("@/pages/EmailHistory").then((m) => ({ default: m.EmailHistory })));
const DatabaseOverview = lazy(() => import("@/pages/database/DatabaseOverview").then((m) => ({ default: m.DatabaseOverview })));
const DatabaseRollback = lazy(() => import("@/pages/database/DatabaseRollback").then((m) => ({ default: m.DatabaseRollback })));
const DatabaseInspector = lazy(() => import("@/pages/database/DatabaseInspector").then((m) => ({ default: m.DatabaseInspector })));
const DatabaseQueryBuilder = lazy(() => import("@/pages/database/DatabaseQueryBuilder").then((m) => ({ default: m.DatabaseQueryBuilder })));
const DatabaseBackup = lazy(() => import("@/pages/database/DatabaseBackup").then((m) => ({ default: m.DatabaseBackup })));
const DatabaseLogs = lazy(() => import("@/pages/database/DatabaseLogs"));
const McpManagement = lazy(() => import("@/pages/platform/McpManagement"));
const AuthSecurity = lazy(() => import("@/pages/platform/AuthSecurity"));
const SyncCenter = lazy(() => import("@/pages/platform/SyncCenter"));
const DeveloperTools = lazy(() => import("@/pages/platform/DeveloperTools"));
const AgentManagement = lazy(() => import("@/pages/platform/AgentManagement"));

const PageLoading = () => (
  <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60000, gcTime: 300000, retry: 1 } },
  queryCache: new QueryCache({
    onError: (err) => {
      if (isUnauthorizedError(err)) {
        triggerSessionExpired(
          err instanceof Error ? err.message : "UNAUTHORIZED",
          "react-query",
        );
      }
    },
  }),
  mutationCache: new MutationCache({
    onError: (err) => {
      if (isUnauthorizedError(err)) {
        triggerSessionExpired(
          err instanceof Error ? err.message : "UNAUTHORIZED",
          "react-query",
        );
      }
    },
  }),
});

function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename="/control">
        <AuthProvider queryClient={queryClient}>
          <TooltipProvider delayDuration={200}>
            <DialogProvider>
              <ErrorBoundary>
                <Routes>
                  <Route path="/403" element={<Suspense fallback={<PageLoading />}><Forbidden /></Suspense>} />
                  <Route path="/reset-password" element={<Suspense fallback={<PageLoading />}><ResetPassword /></Suspense>} />
                  <Route element={<AuthGate><Shell /></AuthGate>}>
                    <Route element={<RouteGuard />}>
                       <Route index element={<Suspense fallback={<PageLoading />}><Dashboard /></Suspense>} />
                       <Route path="my-dashboard" element={<Navigate to="/" replace />} />
                      <Route path="analytics" element={<Suspense fallback={<PageLoading />}><Analytics /></Suspense>} />
                      <Route path="user-funnel" element={<Suspense fallback={<PageLoading />}><UserFunnel /></Suspense>} />
                      <Route path="waitlist" element={<Suspense fallback={<PageLoading />}><Waitlist /></Suspense>} />
                      <Route path="users" element={<Suspense fallback={<PageLoading />}><Users /></Suspense>} />
                      <Route path="users/:id" element={<Suspense fallback={<PageLoading />}><UserDetail /></Suspense>} />
                      <Route path="banned-users" element={<Suspense fallback={<PageLoading />}><BannedUsers /></Suspense>} />
                      <Route path="trash" element={<Suspense fallback={<PageLoading />}><Trash /></Suspense>} />
                      <Route path="workspaces" element={<Suspense fallback={<PageLoading />}><Workspaces /></Suspense>} />
                      <Route path="teams" element={<Suspense fallback={<PageLoading />}><Teams /></Suspense>} />
                      <Route path="subscriptions" element={<Navigate to="/billing/subscriptions" replace />} />
                      <Route path="payments" element={<Navigate to="/billing/customers" replace />} />
                      <Route path="billing" element={<Suspense fallback={<PageLoading />}><BillingOverview /></Suspense>} />
                      <Route path="billing/plans" element={<Suspense fallback={<PageLoading />}><BillingPlans /></Suspense>} />
                      <Route path="billing/subscriptions" element={<Suspense fallback={<PageLoading />}><BillingSubscriptions /></Suspense>} />
                      <Route path="billing/coupons" element={<Suspense fallback={<PageLoading />}><BillingCoupons /></Suspense>} />
                      <Route path="billing/overrides" element={<Suspense fallback={<PageLoading />}><BillingOverrides /></Suspense>} />
                      <Route path="billing/webhooks" element={<Suspense fallback={<PageLoading />}><BillingWebhooks /></Suspense>} />
                      <Route path="billing/audit" element={<Suspense fallback={<PageLoading />}><BillingAudit /></Suspense>} />
                      <Route path="billing/config" element={<Suspense fallback={<PageLoading />}><BillingConfig /></Suspense>} />
                      <Route path="billing/features" element={<Suspense fallback={<PageLoading />}><BillingFeatures /></Suspense>} />
                      <Route path="billing/usage" element={<Suspense fallback={<PageLoading />}><BillingUsage /></Suspense>} />
                      <Route path="billing/customers" element={<Suspense fallback={<PageLoading />}><BillingCustomers /></Suspense>} />
                      <Route path="billing/topups" element={<Suspense fallback={<PageLoading />}><BillingTopups /></Suspense>} />
                      <Route path="billing/failed" element={<Suspense fallback={<PageLoading />}><BillingFailed /></Suspense>} />
                      <Route path="ai-usage" element={<Navigate to="/billing/usage" replace />} />
                      <Route path="user-ai-dashboard" element={<Navigate to="/billing/usage" replace />} />
                      <Route path="models" element={<Suspense fallback={<PageLoading />}><Models /></Suspense>} />
                      <Route path="launch-control" element={<Suspense fallback={<PageLoading />}><LaunchControl /></Suspense>} />
                      <Route path="landing-page" element={<Suspense fallback={<PageLoading />}><LandingPage /></Suspense>} />
                      <Route path="cta-buttons" element={<Suspense fallback={<PageLoading />}><CTAManager /></Suspense>} />
                      <Route path="announcement-bar" element={<Suspense fallback={<PageLoading />}><AnnouncementBarPage /></Suspense>} />
                      <Route path="info-cards" element={<Suspense fallback={<PageLoading />}><InfoCards /></Suspense>} />
                      <Route path="announcement-cards" element={<Suspense fallback={<PageLoading />}><AnnouncementCards /></Suspense>} />
                      <Route path="waitlist-analytics" element={<Suspense fallback={<PageLoading />}><WaitlistAnalyticsPage /></Suspense>} />
                      <Route path="waitlist-settings" element={<Suspense fallback={<PageLoading />}><WaitlistSettingsPage /></Suspense>} />
                      <Route path="demo-requests" element={<Suspense fallback={<PageLoading />}><DemoRequests /></Suspense>} />
                      <Route path="seo-settings" element={<Suspense fallback={<PageLoading />}><SEOSettingsPage /></Suspense>} />
                      <Route path="social-links" element={<Suspense fallback={<PageLoading />}><SocialLinksPage /></Suspense>} />
                      <Route path="pages" element={<Suspense fallback={<PageLoading />}><ContentPages /></Suspense>} />
                      <Route path="files" element={<Suspense fallback={<PageLoading />}><ContentFiles /></Suspense>} />
                      <Route path="templates" element={<Suspense fallback={<PageLoading />}><ContentTemplates /></Suspense>} />
                      <Route path="feature-flags" element={<Suspense fallback={<PageLoading />}><FeatureFlags /></Suspense>} />
                      <Route path="widgets" element={<Suspense fallback={<PageLoading />}><Widgets /></Suspense>} />
                      <Route path="widgets/:widgetId" element={<Suspense fallback={<PageLoading />}><WidgetDetail /></Suspense>} />
                      <Route path="user-notifications" element={<Suspense fallback={<PageLoading />}><UserNotifications /></Suspense>} />
                      <Route path="email-dashboard" element={<Suspense fallback={<PageLoading />}><EmailDashboard /></Suspense>} />
                      <Route path="email-templates" element={<Suspense fallback={<PageLoading />}><EmailTemplates /></Suspense>} />
                      <Route path="email-templates/:id/edit" element={<Suspense fallback={<PageLoading />}><EmailTemplateEditor /></Suspense>} />
                      <Route path="email-campaigns" element={<Suspense fallback={<PageLoading />}><EmailCampaigns /></Suspense>} />
                      <Route path="transactional-emails" element={<Suspense fallback={<PageLoading />}><TransactionalEmails /></Suspense>} />
                      <Route path="audience-manager" element={<Suspense fallback={<PageLoading />}><AudienceManager /></Suspense>} />
                      <Route path="subscribers" element={<Suspense fallback={<PageLoading />}><Subscribers /></Suspense>} />
                      <Route path="segments" element={<Suspense fallback={<PageLoading />}><Segments /></Suspense>} />
                      <Route path="scheduled-emails" element={<Suspense fallback={<PageLoading />}><ScheduledEmails /></Suspense>} />
                      <Route path="email-analytics" element={<Suspense fallback={<PageLoading />}><EmailAnalytics /></Suspense>} />
                      <Route path="brand-settings" element={<Suspense fallback={<PageLoading />}><BrandSettings /></Suspense>} />
                      <Route path="email-history" element={<Suspense fallback={<PageLoading />}><EmailHistory /></Suspense>} />
                      <Route path="referrals" element={<Suspense fallback={<PageLoading />}><Referrals /></Suspense>} />
                      <Route path="notifications" element={<Suspense fallback={<PageLoading />}><NotificationCenter /></Suspense>} />
                      <Route path="notifications/:id" element={<Suspense fallback={<PageLoading />}><NotificationDetail /></Suspense>} />
                      <Route path="feedback" element={<Suspense fallback={<PageLoading />}><Feedback /></Suspense>} />
                      <Route path="support" element={<Suspense fallback={<PageLoading />}><Support /></Suspense>} />
                      <Route path="audit-logs" element={<Suspense fallback={<PageLoading />}><AuditLogs /></Suspense>} />
                      <Route path="roadmap" element={<Suspense fallback={<PageLoading />}><Roadmap /></Suspense>} />
                      <Route path="changelog" element={<Suspense fallback={<PageLoading />}><ChangelogEntries /></Suspense>} />
                      <Route path="blog" element={<Suspense fallback={<PageLoading />}><BlogPosts /></Suspense>} />
                      <Route path="legal" element={<Suspense fallback={<PageLoading />}><LegalPages /></Suspense>} />
                      <Route path="broadcasts" element={<Suspense fallback={<PageLoading />}><Broadcasts /></Suspense>} />
                      <Route path="integrations" element={<Navigate to="/monitoring/integrations" replace />} />
                      <Route path="api-keys" element={<Navigate to="/security/api-keys" replace />} />
                      <Route path="system-status" element={<Navigate to="/monitoring/overview" replace />} />
                      <Route path="system-health" element={<Navigate to="/monitoring/infrastructure" replace />} />
                      <Route path="settings" element={<Suspense fallback={<PageLoading />}><Settings /></Suspense>} />
                      <Route path="admin-accounts" element={<Suspense fallback={<PageLoading />}><AdminAccounts /></Suspense>} />
                      <Route path="routes-manager" element={<Navigate to="/settings" replace />} />
                      <Route path="webhooks" element={<Navigate to="/devtools/webhooks" replace />} />
                      <Route path="sentry" element={<Navigate to="/monitoring/errors" replace />} />
                      <Route path="posthog" element={<Navigate to="/analytics" replace />} />
                      <Route path="monitoring" element={<Navigate to="/monitoring/overview" replace />} />
                      <Route path="monitoring/overview" element={<Suspense fallback={<PageLoading />}><MonitoringOverview /></Suspense>} />
                      <Route path="monitoring/errors" element={<Suspense fallback={<PageLoading />}><MonitoringErrors /></Suspense>} />
                      <Route path="monitoring/performance" element={<Suspense fallback={<PageLoading />}><MonitoringPerformance /></Suspense>} />
                      <Route path="monitoring/sessions" element={<Suspense fallback={<PageLoading />}><MonitoringSessions /></Suspense>} />
                      <Route path="monitoring/infrastructure" element={<Suspense fallback={<PageLoading />}><MonitoringInfrastructure /></Suspense>} />
                      <Route path="monitoring/email-health" element={<Suspense fallback={<PageLoading />}><MonitoringEmailHealth /></Suspense>} />
                      <Route path="monitoring/deployments" element={<Suspense fallback={<PageLoading />}><MonitoringDeployments /></Suspense>} />
                      <Route path="monitoring/logs" element={<Suspense fallback={<PageLoading />}><MonitoringLogs /></Suspense>} />
                      <Route path="monitoring/integrations" element={<Suspense fallback={<PageLoading />}><MonitoringIntegrations /></Suspense>} />
                      <Route path="perf" element={<Navigate to="/monitoring/performance" replace />} />
                      <Route path="releases" element={<Suspense fallback={<PageLoading />}><Releases /></Suspense>} />
                      <Route path="database/overview" element={<Suspense fallback={<PageLoading />}><DatabaseOverview /></Suspense>} />
                      <Route path="database/rollback" element={<Suspense fallback={<PageLoading />}><DatabaseRollback /></Suspense>} />
                      <Route path="database/handlers" element={<Navigate to="/devtools/webhooks" replace />} />
                      <Route path="database/inspector" element={<Suspense fallback={<PageLoading />}><DatabaseInspector /></Suspense>} />
                      <Route path="database/queries" element={<Suspense fallback={<PageLoading />}><DatabaseQueryBuilder /></Suspense>} />
                      <Route path="database/backup" element={<Suspense fallback={<PageLoading />}><DatabaseBackup /></Suspense>} />
                      <Route path="database/logs" element={<Suspense fallback={<PageLoading />}><DatabaseLogs /></Suspense>} />
                      <Route path="mcp/*" element={<Suspense fallback={<PageLoading />}><McpManagement /></Suspense>} />
                      <Route path="security/*" element={<Suspense fallback={<PageLoading />}><AuthSecurity /></Suspense>} />
                      <Route path="sync/*" element={<Suspense fallback={<PageLoading />}><SyncCenter /></Suspense>} />
                      <Route path="devtools/*" element={<Suspense fallback={<PageLoading />}><DeveloperTools /></Suspense>} />
                      <Route path="agents/*" element={<Suspense fallback={<PageLoading />}><AgentManagement /></Suspense>} />
                    </Route>
                  </Route>
                  <Route path="*" element={<Forbidden />} />
                </Routes>
              </ErrorBoundary>
            </DialogProvider>
            <Toaster
              position="bottom-right"
              containerClassName="noska-toaster"
              toastOptions={{
                duration: 4500,
                style: {
                  background: "transparent",
                  boxShadow: "none",
                  border: "none",
                  padding: 0,
                },
                success: { iconTheme: { primary: "transparent", secondary: "transparent" } },
                error: { iconTheme: { primary: "transparent", secondary: "transparent" } },
              }}
            />
          </TooltipProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
