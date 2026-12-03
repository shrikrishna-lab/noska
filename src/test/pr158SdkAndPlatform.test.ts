import { describe, expect, it, vi } from "vitest";
import { DEFAULT_BASE_URL, Noska } from "../../sdk/typescript/src/index";
import { PROD_API_URL, PROD_MCP_URL, publicApiUrl, publicMcpUrl } from "../../admin/src/lib/platform-queries";

describe("PR #158 SDK & Platform URL guards", () => {
  it("rejects explicitly blank baseUrl before making any network request", () => {
    const fetchSpy = vi.fn();
    expect(() => new Noska({ apiKey: "nsk_test", baseUrl: "", fetchImpl: fetchSpy as any })).toThrow("baseUrl must not be empty");
    expect(() => new Noska({ apiKey: "nsk_test", baseUrl: "   ", fetchImpl: fetchSpy as any })).toThrow("baseUrl must not be empty");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("defaults to DEFAULT_BASE_URL when baseUrl is omitted and preserves explicit self-hosted URLs", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    const defaultClient = new Noska({ apiKey: "nsk_test", fetchImpl: fetchSpy as any });
    await defaultClient.pages.list();
    expect(fetchSpy).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^${DEFAULT_BASE_URL.replace(/\./g, "\\.")}/pages`)), expect.any(Object));

    const selfHosted = new Noska({ apiKey: "nsk_test", baseUrl: "https://selfhosted.example.com/", fetchImpl: fetchSpy as any });
    await selfHosted.pages.list();
    expect(fetchSpy).toHaveBeenLastCalledWith(expect.stringMatching(/^https:\/\/selfhosted\.example\.com\/pages/), expect.any(Object));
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
