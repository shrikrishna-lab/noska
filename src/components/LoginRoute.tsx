// Gate for the /login route.
// - Native shells (desktop/mobile) with a paired/handoff session: straight
//   through to the app.
// - Desktop without one: the browser-first auth screen (providers open the
//   system browser; the app is handed back via noska://auth/callback).
// - Mobile without one: the mobile-styled variant of the same flow.
// - Web: cached Clerk session skips the form; otherwise render the login UI.
import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-neutral/theme.css";
import "../index.css";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { Navigate } from "react-router-dom";
import { isDesktop } from "../lib/desktop/platform";
import { isMobile } from "../platform";
import { getDesktopIdentity } from "../lib/desktop/pairing";
import ProductApp from "./ProductApp";
import DesktopAuthScreen from "./auth/DesktopAuthScreen";
import MobileAuthScreen from "../platform/mobile/MobileAuthScreen";
import { AuthRouteLoader } from "./ui/NoskaSkeletons";

export default function LoginRoute({ children }: { children?: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    if (isLoaded || isDesktop()) return;
    const t = window.setTimeout(() => setStalled(true), 4000);
    return () => window.clearTimeout(t);
  }, [isLoaded]);

  if (isDesktop()) {
    if (getDesktopIdentity()) return children ?? <ProductApp />;
    return isMobile() ? <MobileAuthScreen /> : <DesktopAuthScreen />;
  }
  if (!isLoaded) {
    const isUnsafeLocalOrigin =
      typeof window !== "undefined" &&
      (window.location.protocol === "http:" ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1");
    const hint = stalled
      ? isUnsafeLocalOrigin
        ? "Sign-in service did not respond on this origin. Local dev with the production Clerk key requires https://app.noska.me:5173/login."
        : "Sign-in is taking longer than expected. Please check your connection or refresh."
      : undefined;
    return <AuthRouteLoader hint={hint} />;
  }
  if (isSignedIn) {
    return <Navigate to="/dashboard" replace />;
  }
  // Signed out: render the real login experience (<ProductApp /> auth flow).
  return children ?? <ProductApp />;
}
