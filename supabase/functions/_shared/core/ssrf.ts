// SSRF protection for outbound webhook & external URL fetches.
// Validates HTTPS scheme, blocks private/loopback/link-local/metadata IPv4 & IPv6
// ranges both syntactically and after DNS resolution.

const IPV4_BLOCKED: Array<[number, number]> = [
  [0x00000000, 0xff000000], // 0.0.0.0/8
  [0x0a000000, 0xff000000], // 10.0.0.0/8
  [0x64400000, 0xffc00000], // 100.64.0.0/10 (CGNAT)
  [0x7f000000, 0xff000000], // 127.0.0.0/8 (loopback)
  [0xa9fe0000, 0xffff0000], // 169.254.0.0/16 (link-local / cloud metadata)
  [0xac100000, 0xfff00000], // 172.16.0.0/12
  [0xc0a80000, 0xffff0000], // 192.168.0.0/16
  [0xe0000000, 0xe0000000], // 224.0.0.0/3 (multicast / reserved)
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let out = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    out = (out << 8) | n;
  }
  return out >>> 0;
}

export function isBlockedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const v4 = ipv4ToInt(clean);
  if (v4 !== null) {
    return IPV4_BLOCKED.some(([net, mask]) => ((v4 & mask) >>> 0) === net);
  }
  // IPv6 checks: loopback ::1, unspecified ::, ULA fc00::/7, link-local fe80::/10, IPv4-mapped ::ffff:
  if (clean === "::1" || clean === "::") return true;
  if (clean.startsWith("fc") || clean.startsWith("fd")) return true;
  if (clean.startsWith("fe8") || clean.startsWith("fe9") || clean.startsWith("fea") || clean.startsWith("feb")) return true;
  if (clean.startsWith("::ffff:")) {
    const mapped = clean.slice(7);
    return isBlockedIp(mapped);
  }
  return false;
}

export async function assertSafePublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid webhook URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Webhook URL must use https://.");
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Webhook URL host is not allowed.");
  }
  if (isBlockedIp(host)) {
    throw new Error("Webhook URL resolves to a blocked private or metadata IP.");
  }

  // DNS resolution check (best-effort in runtimes supporting Deno.resolveDns)
  const denoRuntime = (globalThis as { Deno?: { resolveDns?: (q: string, t: string) => Promise<string[]> } }).Deno;
  if (denoRuntime && typeof denoRuntime.resolveDns === "function") {
    try {
      const [aRecords, aaaaRecords] = await Promise.all([
        denoRuntime.resolveDns(host, "A").catch(() => [] as string[]),
        denoRuntime.resolveDns(host, "AAAA").catch(() => [] as string[]),
      ]);
      for (const ip of [...aRecords, ...aaaaRecords]) {
        if (isBlockedIp(ip)) {
          throw new Error("Webhook URL DNS resolves to a private or reserved IP.");
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("private or reserved IP")) {
        throw err;
      }
    }
  }

  return parsed;
}
