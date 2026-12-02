import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-neutral/theme.css";
import "../index.css";
import { EntitlementsProvider } from "../hooks/billing/useEntitlements";
import App from "../App.jsx";

export default function ProductApp() {
  return (
    <EntitlementsProvider>
      <App />
    </EntitlementsProvider>
  );
}
