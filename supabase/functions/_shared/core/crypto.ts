import { errors } from "./pure.ts";

function secretKeyValue(dedicatedEnv?: string): string {
  const denoEnv = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno?.env;
  if (dedicatedEnv) {
    const dedicated = denoEnv?.get(dedicatedEnv);
    if (dedicated) return dedicated;
  }
  return denoEnv?.get("WEBHOOK_ENCRYPTION_KEY") ?? denoEnv?.get("AGENT_ENCRYPTION_KEY") ?? "";
}

async function deriveSecretKey(keyValue: string): Promise<CryptoKey> {
  if (!keyValue) throw errors.internal("Encryption key is not configured");
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(keyValue));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptSecret(plaintext: string, dedicatedEnv?: string): Promise<string> {
  const key = await deriveSecretKey(secretKeyValue(dedicatedEnv));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plaintext));
  const bytes = new Uint8Array(iv.length + ct.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(ct), iv.length);
  return btoa(String.fromCharCode(...bytes));
}

export async function decryptSecret(blob: string, dedicatedEnv?: string): Promise<string> {
  const key = await deriveSecretKey(secretKeyValue(dedicatedEnv));
  const bytes = Uint8Array.from(atob(blob), (c) => c.charCodeAt(0));
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12))
    .catch(() => {
      throw errors.internal(`Stored secret could not be decrypted — check ${dedicatedEnv ?? "WEBHOOK_ENCRYPTION_KEY"}`);
    });
  return new TextDecoder().decode(pt);
}
