// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { IntegrationRegistry } from "../lib/connections/registry";
import { EcosystemRegistry } from "../lib/connections/ecosystemRegistry";
import {
  classifyWisprError,
  evaluateWisprCaptureRequirements,
  findWisprFlowMcpConnection,
  getMeeting,
  getScratchpadNotes,
  getUpcomingMeeting,
  getUpcomingMeetings,
  searchMeetings,
  WISPR_FLOW_CONNECTOR_SLUG,
  WISPR_FLOW_MCP_SERVER_URL,
  type WisprFlowGateway,
} from "../lib/connections/wisprFlowMcp";
import {
  buildMeetingPageBlocks,
  deterministicMeetingPageId,
  syncActionItemsToNoskaTasks,
} from "../features/meeting/meetingPagePersistence";

describe("Wispr Flow MCP Connector & Note Taker Persistence", () => {
  it("registers wispr-flow as live OAuth MCP connector in registry and ecosystemRegistry", () => {
    expect(WISPR_FLOW_MCP_SERVER_URL).toBe("https://api.wisprflow.ai/connect/mcp");
    const reg = IntegrationRegistry.get("wispr-flow");
    expect(reg).toBeDefined();
    expect(reg?.status).toBe("live");
    expect(reg?.authModes).toEqual(["oauth"]);
    expect(reg?.capabilities.oauth).toBe(true);

    const eco = EcosystemRegistry.get("wispr-flow");
    expect(eco).toBeDefined();
    expect(eco?.authModes).toEqual(["oauth"]);
    expect(eco?.gatewaySlugs).toContain(WISPR_FLOW_CONNECTOR_SLUG);
  });

  it("finds active OAuth wispr-flow connection and searches meetings with cursor pagination", async () => {
    const gw: WisprFlowGateway = {
      listConnections: vi.fn().mockResolvedValue([
        {
          id: "conn-1",
          auth_mode: "oauth",
          status: "connected",
          connectors: { slug: "wispr-flow" },
        },
      ]),
      listTools: vi.fn().mockResolvedValue([]),
      callTool: vi.fn().mockResolvedValue({
        structuredContent: {
          meetings: [
            {
              id: "wm-101",
              title: "Architecture Sync",
              start_time: "2026-12-03T10:00:00Z",
              summary: "Agreed on OAuth DCR flow.",
              attendees: [{ name: "Alex", is_user: false }],
              pre_read: null,
            },
          ],
          next_cursor: "cur-2",
        },
      }),
      startConnect: vi.fn(),
      disconnect: vi.fn(),
    };

    const conn = await findWisprFlowMcpConnection(gw);
    expect(conn?.id).toBe("conn-1");

    const res = await searchMeetings({ query: "Architecture" }, gw);
    expect(res.meetings).toHaveLength(1);
    expect(res.meetings[0].title).toBe("Architecture Sync");
    expect(res.meetings[0].preRead).toBeNull();
    expect(res.nextCursor).toBe("cur-2");
    expect(gw.callTool).toHaveBeenCalledWith("wispr-flow", "search_meetings", { query: "Architecture" });
  });

  it("fetches bounded transcript with continuation offset and retention notice", async () => {
    const gw: WisprFlowGateway = {
      listConnections: vi.fn().mockResolvedValue([]),
      listTools: vi.fn().mockResolvedValue([]),
      callTool: vi.fn().mockResolvedValue({
        structuredContent: {
          id: "wm-202",
          title: "Design Review",
          summary: "Approved final layout.",
          transcript: [{ speaker: "Alex", text: "Let us ship this.", timestamp: "2026-12-03T11:00:00Z" }],
          has_more: true,
          next_offset: 4000,
          transcript_deleted: false,
          tasks: [{ id: "t1", title: "Send recap", assignee: "Alex", due_date: "2026-12-04", completed: false }],
        },
      }),
      startConnect: vi.fn(),
      disconnect: vi.fn(),
    };

    const detail = await getMeeting("wm-202", { offset: 0 }, gw);
    expect(detail.summary).toBe("Approved final layout.");
    expect(detail.transcriptChunks).toHaveLength(1);
    expect(detail.hasMoreTranscript).toBe(true);
    expect(detail.nextTranscriptOffset).toBe(4000);
    expect(detail.tasks[0].title).toBe("Send recap");
  });

  it("reads upcoming meetings and scratchpad notes", async () => {
    const gw: WisprFlowGateway = {
      listConnections: vi.fn().mockResolvedValue([]),
      listTools: vi.fn().mockResolvedValue([]),
      callTool: vi
        .fn()
        .mockResolvedValueOnce({
          structuredContent: {
            meetings: [
              { id: "ev-1", title: "Weekly Standup", start_time: "2026-12-04T09:00:00Z", pre_read: "Review metrics" },
            ],
          },
        })
        .mockResolvedValueOnce({
          structuredContent: {
            notes: [{ id: "sp-1", title: "Ideas", content: "Explore graph shortcuts" }],
          },
        }),
      startConnect: vi.fn(),
      disconnect: vi.fn(),
    };

    const upcoming = await getUpcomingMeetings(gw);
    expect(upcoming[0].preRead).toBe("Review metrics");
    const scratchpad = await getScratchpadNotes("", gw);
    expect(scratchpad[0].content).toBe("Explore graph shortcuts");
  });

  it("classifies Wispr failure modes explicitly", () => {
    expect(classifyWisprError(new Error("429 Too Many Requests")).code).toBe("rate_limited");
    expect(classifyWisprError(new Error("HIPAA BAA blocks MCP")).code).toBe("hipaa_blocked");
    expect(classifyWisprError(new Error("Email+password cannot authorize")).code).toBe("sso_required");
    expect(classifyWisprError(new Error("401 token expired")).code).toBe("auth_expired");
  });

  it("builds idempotent Noska page IDs, blocks, and deduplicates local tasks", () => {
    const id1 = deterministicMeetingPageId({ meetingId: "m1", wisprMeetingId: "wm/123" });
    const id2 = deterministicMeetingPageId({ meetingId: "m2", wisprMeetingId: "wm/123" });
    expect(id1).toBe("wispr-mtg-wm_123");
    expect(id1).toBe(id2);

    const blocks = buildMeetingPageBlocks({
      meetingId: "m1",
      wisprMeetingId: "wm-1",
      title: "Product Sync",
      summary: "Decided Q4 roadmap.",
      actionItems: [{ id: "a1", text: "Publish spec", assignee: "Sam" }],
    });
    expect(blocks.some((b) => b.type === "todo" && String(b.text).includes("Publish spec"))).toBe(true);

    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
    });
    localStorage.removeItem("noska_local_tasks");
    const addedFirst = syncActionItemsToNoskaTasks("m1", "Product Sync", [{ id: "a1", text: "Publish spec" }]);
    const addedSecond = syncActionItemsToNoskaTasks("m1", "Product Sync", [{ id: "a1", text: "Publish spec" }]);
    expect(addedFirst).toBe(1);
    expect(addedSecond).toBe(0);
  });

  it("evaluates Wispr capture requirements with exact missing reason and fix", () => {
    const disconnected = evaluateWisprCaptureRequirements({ connected: false });
    expect(disconnected.ready).toBe(false);
    expect(disconnected.issues[0].id).toBe("not_connected");
    expect(disconnected.issues[0].fix).toContain("SSO");

    const cloudOff = evaluateWisprCaptureRequirements({
      connected: true,
      error: "Cloud Sync is disabled",
    });
    expect(cloudOff.ready).toBe(false);
    expect(cloudOff.issues[0].id).toBe("cloud_sync_off");

    const ready = evaluateWisprCaptureRequirements({
      connected: true,
      toolNames: ["search_meetings", "get_meeting"],
    });
    expect(ready.ready).toBe(true);
    expect(ready.issues).toEqual([]);
  });

  it("fetches getUpcomingMeeting with fallback to list_upcoming_meetings", async () => {
    const gw: WisprFlowGateway = {
      listConnections: vi.fn().mockResolvedValue([{ id: "c1", status: "connected", connectors: { slug: "wispr-flow" } }]),
      listTools: vi.fn().mockResolvedValue({ tools: [], unavailable: [] }),
      startConnect: vi.fn(),
      disconnect: vi.fn(),
      callTool: vi
        .fn()
        .mockRejectedValueOnce(new Error("get_upcoming_meeting not found"))
        .mockResolvedValueOnce({
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  meetings: [{ id: "cal-1", title: "Weekly Design", start_time: "2026-12-04T16:00:00Z" }],
                }),
              },
            ],
          },
        }),
    };
    const next = await getUpcomingMeeting(gw);
    expect(next?.title).toBe("Weekly Design");
  });
});
