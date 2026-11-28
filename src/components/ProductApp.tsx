import { EntitlementsProvider } from "../hooks/billing/useEntitlements";
import App from "../App.jsx";

export default function ProductApp() {
  return (
    <EntitlementsProvider>
      <App />
    </EntitlementsProvider>
  );
}
