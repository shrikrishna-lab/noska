import { ClerkProvider } from "@clerk/react";
import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import posthog from "posthog-js";
import { PostHogProvider } from "posthog-js/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Analytics } from "@vercel/analytics/react";
import { initPosthog } from "./lib/posthog";
import { initSentry, Sentry } from "./lib/sentry";
import { isDesktop } from "./lib/desktop/platform";
import { isMobile } from "./platform";
import DesktopShell from "./components/desktop/DesktopShell";
import { AuthRouteLoader, MarketingPageSkeleton, WorkspaceShellSkeleton } from "./components/ui/NoskaSkeletons";
import { lazyWithRetry } from "./lib/lazyWithRetry";

const DesktopBridge = lazy(() => import("./lib/desktop/DesktopBridge"));
const MobileBridge = lazy(() => import("./platform/mobile/MobileBridge"));
const UpdatePrompt = lazy(() => import("./components/desktop/UpdatePrompt"));
const MarketingShell = lazyWithRetry(() => import("./components/MarketingShell"));
const LoginRoute = lazyWithRetry(() => import("./components/LoginRoute"));
const ProductApp = lazyWithRetry(() => import("./components/ProductApp"));
const ControlCenter = lazyWithRetry(() => import("./ControlCenter"));

// Global bridge: upgrade-required → toast (the settings modal and AIPanel
// also surface their own upgrade UI; this guarantees feedback everywhere).
if (typeof window !== "undefined") {
  window.addEventListener("noska:upgrade-required", () => {
    window.dispatchEvent(new CustomEvent("noska:toast", {
      detail: "This feature needs a higher plan. See Pricing to upgrade.",
    }));
  });
}

function ScrollToTop() {
  const { pathname, search } = useLocation();
  React.useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const mkt = document.querySelector('.marketing');
    if (mkt) {
      mkt.scrollTop = 0;
    }
  }, [pathname, search]);
  return null;
}

const MarketingHome = lazy(() => import("./pages/marketing/Home"));
const MarketingPricing = lazy(() => import("./pages/marketing/Pricing"));
const MarketingEnterprise = lazy(() => import("./pages/marketing/Enterprise"));
const MarketingProduct = lazy(() => import("./pages/marketing/Product"));
const MarketingSolutions = lazy(() => import("./pages/marketing/Solutions"));
const MarketingResources = lazy(() => import("./pages/marketing/Resources"));
const MarketingChangelog = lazy(() => import("./pages/marketing/Changelog"));
const MarketingBlog = lazy(() => import("./pages/marketing/Blog"));
const BlogPost = lazy(() => import("./pages/marketing/BlogPost"));
const Legal = lazy(() => import("./pages/marketing/Legal"));
const Docs = lazy(() => import("./pages/marketing/Docs"));
const McpDocs = lazy(() => import("./pages/marketing/McpDocs"));
const Referrals = lazy(() => import("./pages/marketing/Referrals"));
const Roadmap = lazy(() => import("./pages/marketing/Roadmap"));
const NewUpdated = lazy(() => import("./pages/marketing/NewUpdated"));
const Launch = lazy(() => import("./pages/marketing/launch/Launch"));
const Download = lazy(() => import("./pages/marketing/Download"));
const PluginsLanding = lazy(() => import("./pages/marketing/PluginsLanding"));
const McpLanding = lazy(() => import("./pages/marketing/McpLanding"));
const ApiKeysLanding = lazy(() => import("./pages/marketing/ApiKeysLanding"));
const AuthCallbackScreen = lazy(() => import("./components/auth/AuthCallbackScreen").then(m => ({ default: m.AuthCallbackScreen })));
const InvitePage = lazy(() => import("./pages/invite/InvitePage").then(m => ({ default: m.InvitePage })));
const AcceptInvitePage = lazyWithRetry(() => import("./pages/AcceptInvitePage"));
const EnterCodePage = lazy(() => import("./pages/invite/EnterCodePage").then(m => ({ default: m.EnterCodePage })));
const DesktopAuthPage = lazy(() => import("./pages/DesktopAuthPage"));
const InfoCardDemo = lazy(() => import("./components/ui/info-card-demo"));
const NoskaWispr = lazy(() => import("./pages/marketing/NoskaWispr"));
const SupportTicket = lazy(() => import("./pages/marketing/SupportTicket"));
const MobileLinkRedirect = lazy(() => import("./platform/mobile/MobileLinkRedirect"));
const BillingPage = lazy(() => import("./pages/BillingPage"));
const BillingReturn = lazy(() => import("./pages/BillingReturn"));

// /launch is a marketing funnel page — never render it inside the native app.
function LaunchRouteGate() {
  return isMobile() ? <Navigate to="/dashboard" replace /> : <Launch />;
}

const MARKETING_PATH_PREFIXES = [
  "/pricing", "/enterprise", "/product", "/solutions", "/guide",
  "/changelog", "/blog", "/privacy", "/terms", "/policy", "/refund",
  "/docs", "/referrals", "/roadmap", "/new-updated", "/launch",
  "/download", "/plugins", "/mcp", "/api-keys", "/wispr", "/support",
];

const RouteFallback = () => {
  const path = typeof window !== "undefined" ? window.location.pathname : "/";
  if ((path === "/login" || path.startsWith("/login/") || path === "/desktop-auth") && !isDesktop() && !isMobile()) {
    return <AuthRouteLoader />;
  }
  const isMarketing =
    path === "/" ||
    MARKETING_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  if (isMarketing && !isDesktop() && !isMobile()) {
    return <MarketingPageSkeleton />;
  }
  return <WorkspaceShellSkeleton fullScreen />;
};

const deferInit = typeof requestIdleCallback !== "undefined" ? requestIdleCallback : (fn: () => void, opts?: { timeout: number }) => setTimeout(fn, opts?.timeout ?? 200);
deferInit(() => {
  initPosthog();
  initSentry();
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator && !isDesktop() && !isMobile() && import.meta.env.PROD) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}, { timeout: 500 });

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <DesktopShell>
    <BrowserRouter>
      <PostHogProvider client={posthog}>
        <ClerkProvider
          publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}
          afterSignOutUrl="/login"
          signInFallbackRedirectUrl="/dashboard"
          signUpFallbackRedirectUrl="/dashboard"
          signInForceRedirectUrl="/dashboard"
          signUpForceRedirectUrl="/dashboard"
        >
        <Sentry.ErrorBoundary fallback={({ error }) => (
          <div className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] p-8">
            <div className="max-w-md text-center">
              <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Something went wrong</h1>
              <p className="text-[var(--text-secondary)] mb-4">An unexpected error occurred. Our team has been notified.</p>
              <button
                onClick={() => window.location.reload()}
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-white hover:opacity-90"
              >
                Reload page
              </button>
            </div>
          </div>
        )}>
        {!isDesktop() && !isMobile() && <SpeedInsights />}
        {!isDesktop() && !isMobile() && <Analytics />}
        {isDesktop() && !isMobile() && (
          <Suspense fallback={null}>
            <DesktopBridge />
          </Suspense>
        )}
        {isMobile() && (
          <Suspense fallback={null}>
            <MobileBridge />
          </Suspense>
        )}
         <ScrollToTop />
         <Suspense fallback={<RouteFallback />}>
         <Routes>
          <Route path="/" element={isDesktop() || isMobile() ? <ProductApp /> : <MarketingShell><MarketingHome /></MarketingShell>} />
          <Route path="/pricing" element={<MarketingShell><MarketingPricing /></MarketingShell>} />
          <Route path="/enterprise" element={<MarketingShell><MarketingEnterprise /></MarketingShell>} />
          <Route path="/product" element={<MarketingShell><MarketingProduct /></MarketingShell>} />
          <Route path="/solutions" element={<MarketingShell><MarketingSolutions /></MarketingShell>} />
          <Route path="/guide" element={<MarketingShell><MarketingResources /></MarketingShell>} />
          <Route path="/changelog" element={<MarketingShell><MarketingChangelog /></MarketingShell>} />
          <Route path="/blog" element={<MarketingShell><MarketingBlog /></MarketingShell>} />
          <Route path="/blog/:slug" element={<MarketingShell><BlogPost /></MarketingShell>} />
          <Route path="/privacy" element={<MarketingShell><Legal /></MarketingShell>} />
          <Route path="/terms" element={<MarketingShell><Legal /></MarketingShell>} />
          <Route path="/policy" element={<MarketingShell><Legal /></MarketingShell>} />
          <Route path="/refund" element={<MarketingShell><Legal /></MarketingShell>} />
          <Route path="/docs" element={<MarketingShell><Docs /></MarketingShell>} />
          <Route path="/docs/mcp" element={<MarketingShell><McpDocs /></MarketingShell>} />
          <Route path="/referrals" element={<MarketingShell><Referrals /></MarketingShell>} />
          <Route path="/roadmap" element={<MarketingShell><Roadmap /></MarketingShell>} />
          <Route path="/new-updated" element={<MarketingShell><NewUpdated /></MarketingShell>} />
          <Route path="/launch" element={<LaunchRouteGate />} />
          <Route path="/download" element={<MarketingShell><Download /></MarketingShell>} />
          <Route path="/ticket" element={<MarketingShell><SupportTicket /></MarketingShell>} />
          <Route path="/support" element={<MarketingShell><SupportTicket /></MarketingShell>} />
          <Route path="/plugins" element={<MarketingShell><PluginsLanding /></MarketingShell>} />
          <Route path="/mcp" element={<MarketingShell><McpLanding /></MarketingShell>} />
          <Route path="/api-keys" element={<MarketingShell><ApiKeysLanding /></MarketingShell>} />
          <Route path="/invite/:code" element={<InvitePage />} />
          <Route path="/accept-invite" element={<Suspense fallback={<RouteFallback />}><AcceptInvitePage /></Suspense>} />
          <Route path="/code" element={<EnterCodePage />} />
          <Route path="/sso-callback" element={<AuthCallbackScreen />} />
          <Route path="/desktop-auth" element={<DesktopAuthPage />} />
          <Route path="/control" element={<ControlCenter />} />
          <Route path="/demo" element={<InfoCardDemo />} />
          <Route path="/info-card-demo" element={<InfoCardDemo />} />
          <Route path="/wispr" element={<NoskaWispr />} />
          <Route path="/noska-wispr" element={<NoskaWispr />} />
          <Route path="/flow" element={<NoskaWispr />} />
          <Route path="/noska-flow" element={<NoskaWispr />} />
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/settings/billing" element={<BillingPage />} />
          <Route path="/billing/return" element={<BillingReturn />} />
          {/* ── Mobile app routes (native iOS/Android shell) ─────────────
              The authenticated product surfaces. MarketingShell redirects
              mobile users here, so the marketing site is unreachable in
              the app. On web/desktop these simply render the product. */}
          <Route path="/app/home" element={<ProductApp />} />
          <Route path="/app/search" element={<ProductApp />} />
          <Route path="/app/inbox" element={<ProductApp />} />
          <Route path="/app/ai" element={<ProductApp />} />
          <Route path="/app/profile" element={<ProductApp />} />
          <Route path="/app/page/:pageId" element={<ProductApp />} />
          {/* Web fallback for noska:// deep links (Universal Links / App
              Links point here when the app is NOT installed). */}
          <Route path="/link/workspace/:id/page/:pageId" element={<Suspense fallback={<RouteFallback />}><MobileLinkRedirect /></Suspense>} />
          <Route path="/link/workspace/:id" element={<Suspense fallback={<RouteFallback />}><MobileLinkRedirect /></Suspense>} />
          <Route path="/link/page/:pageId" element={<Suspense fallback={<RouteFallback />}><MobileLinkRedirect /></Suspense>} />
          <Route path="/link/task/:taskId" element={<Suspense fallback={<RouteFallback />}><MobileLinkRedirect /></Suspense>} />
          <Route path="/link/project/:projectId" element={<Suspense fallback={<RouteFallback />}><MobileLinkRedirect /></Suspense>} />
          <Route path="/dashboard" element={<ProductApp />} />
          <Route path="/onboarding" element={<ProductApp />} />
          <Route path="/waitlist" element={<ProductApp />} />
          <Route path="/banned" element={<ProductApp />} />
          <Route path="/:workspaceSlug" element={<ProductApp />} />
          <Route path="/:workspaceSlug/:pageId" element={<ProductApp />} />
         </Routes>
         </Suspense>
         {isDesktop() && !isMobile() && (
           <Suspense fallback={null}>
             <UpdatePrompt />
           </Suspense>
         )}
        </Sentry.ErrorBoundary>
      </ClerkProvider>
      </PostHogProvider>
    </BrowserRouter>
    </DesktopShell>
  </React.StrictMode>
);
