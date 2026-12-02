// Runtime-aware shell for marketing routes.
// - Desktop + mobile (native shells): always hand over to <App /> (loading ->
//   auth -> workspace/login); the installed app never shows the public
//   marketing site.
// - Web: the marketing site (including "/") is browsable signed in or out —
//   a signed-in visitor typing the bare domain sees the landing page instead
//   of being bounced to their workspace. The navbar's "Open app" CTA is the
//   way back in. While Clerk is still resolving we hold on a spinner so the
//   page never renders in a half-authenticated state.
import { lazy, Suspense, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { useLocation, Navigate } from "react-router-dom";
import { isDesktop } from "../lib/desktop/platform";
import { isMobile } from "../platform";
import ProductApp from "./ProductApp";
import { MarketingPageSkeleton, WorkspaceShellSkeleton } from "./ui/NoskaSkeletons";

// Lazy-load MarketingLayout so marketing-theme.css (and its external font
// @imports, which Tauri's desktop CSP blocks) is never preloaded by native
// shells when handling "/" or marketing deep-links.
const MarketingLayout = lazy(() => import("../pages/marketing/MarketingLayout"));

export function RouteFallbackSpinner() {
  return <WorkspaceShellSkeleton fullScreen />;
}

export default function MarketingShell({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const location = useLocation();

  if (isDesktop() || isMobile()) {
    // Native shells: the product IS the app — deep-link a marketing URL
    // straight into the workspace.
    return <ProductApp />;
  }
  if (isLoaded && isSignedIn && location.pathname === "/") {
    return <Navigate to="/dashboard" replace />;
  }
  return (
    <Suspense fallback={<MarketingPageSkeleton />}>
      <MarketingLayout>{children}</MarketingLayout>
    </Suspense>
  );
}
