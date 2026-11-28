/**
 * Feature flag for Voice Control v2 (unified ActionRegistry + FocusStack + HUD).
 * Defaults to enabled; set localStorage["noska_flag_voice_control_v2"] = "false"
 * or VITE_VOICE_CONTROL_V2=false for instant rollback.
 */
const FLAG_STORAGE_KEY = "noska_flag_voice_control_v2";

export function isVoiceControlV2Enabled(): boolean {
  try {
    if (typeof localStorage !== "undefined") {
      const override = localStorage.getItem(FLAG_STORAGE_KEY);
      if (override === "false" || override === "0") return false;
      if (override === "true" || override === "1") return true;
    }
  } catch {
    // ignore storage errors
  }
  const envVal = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_VOICE_CONTROL_V2;
  if (envVal === "false" || envVal === "0") return false;
  return true;
}

export function setVoiceControlV2Enabled(enabled: boolean): void {
  try {
    localStorage.setItem(FLAG_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // ignore
  }
}
