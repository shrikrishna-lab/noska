import { describe, expect, it, vi } from "vitest";
import { DEFAULT_BASE_URL, Noska } from "../../sdk/typescript/src/index";
import { PROD_API_URL, PROD_MCP_URL, publicApiUrl, publicMcpUrl } from "../../admin/src/lib/platform-queries";

describe("PR #158 SDK & Platform URL guards", () => {
  it("rejects missing or empty baseUrl before making any network request", () => {
    const fetchSpy = vi.fn();
    expect(() => new Noska({ apiKey: "nsk_test", baseUrl: "", fetchImpl: fetchSpy as any })).toThrow("baseUrl is required");
    expect(() => new Noska({ apiKey: "nsk_test", baseUrl: "   ", fetchImpl: fetchSpy as any })).toThrow("baseUrl is required");
    expect(() => new Noska({ apiKey: "nsk_test", fetchImpl: fetchSpy as any } as any)).toThrow("baseUrl is required");
    expect(fetchSpy).not.toHaveBeenCalled();

    const ok = new Noska({ apiKey: "nsk_test", baseUrl: DEFAULT_BASE_URL, fetchImpl: fetchSpy as any });
    expect(ok).toBeInstanceOf(Noska);
  });

  it("preserves branded public URLs without appending Supabase function paths", () => {
    expect(publicApiUrl(PROD_API_URL)).toBe(PROD_API_URL);
    expect(publicApiUrl(`${PROD_API_URL}/`)).toBe(PROD_API_URL);
    expect(publicMcpUrl(PROD_MCP_URL)).toBe(PROD_MCP_URL);
    expect(publicMcpUrl(`${PROD_MCP_URL}/`)).toBe(PROD_MCP_URL);
    expect(publicApiUrl("http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321/functions/v1/api-v1");
    expect(publicMcpUrl("http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321/functions/v1/mcp");
  });
});
