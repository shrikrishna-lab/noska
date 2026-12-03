import packageJson from "../../package.json";

/** Resolves the app version from `VITE_APP_VERSION`, falling back to `package.json` when unset or blank. */
export function resolveAppVersion(envVersion?: string): string {
  const trimmedEnv = typeof envVersion === "string" ? envVersion.trim() : "";
  return trimmedEnv || String(packageJson.version || "").trim();
}
