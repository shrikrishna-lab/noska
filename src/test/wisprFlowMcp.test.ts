// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { IntegrationRegistry } from "../lib/connections/registry";
import { EcosystemRegistry } from "../lib/connections/ecosystemRegistry";
import {
  addWisprTask,
  classifyWisprError,
  evaluateWisprCaptureRequirements,
  findWisprFlowMcpConnection,
  getAllScratchpadNotes,
  getMeeting,
  getScratchpadNotes,
  getUpcomingMeeting,
  getUpcomingMeetings,
  listWisprTools,
  searchAllMeetings,
  searchAllWisprTasks,
  searchMeetings,
  updateWisprTask,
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

  it("evaluates Wispr capture requirements with exact cause (a)-(e) and stale-success conflict", () => {
    // (a) MCP disabled in Wispr desktop app (0 tools, no gateway error, no prior success)
    const mcpOff = evaluateWisprCaptureRequirements({ connected: true, toolNames: [] });
    expect(mcpOff.ready).toBe(false);
    expect(mcpOff.issues[0].id).toBe("mcp_disabled");
    expect(mcpOff.issues[0].fix).toContain("Enable MCP in the Wispr desktop app");

    // (b) Cloud Sync off
    const cloudOff = evaluateWisprCaptureRequirements({
      connected: true,
      error: "Cloud Sync is disabled",
    });
    expect(cloudOff.ready).toBe(false);
    expect(cloudOff.issues[0].id).toBe("cloud_sync_off");
    expect(cloudOff.issues[0].fix).toContain("Turn on Cloud Sync");

    // (c) Gateway/connection failure (expired / rejected token / decrypt error)
    const connErr = evaluateWisprCaptureRequirements({
      connected: true,
      connectionStatus: "expired",
    });
    expect(connErr.ready).toBe(false);
    expect(connErr.issues[0].id).toBe("connection_problem");
    expect(connErr.issues[0].fix).toBe("Connection problem — reconnect Wispr.");
    expect(connErr.issues[0].action).toBe("reconnect");

    // Stale-success-then-failure: must report connection broke, NOT MCP-off!
    const staleThenFail = evaluateWisprCaptureRequirements({
      connected: true,
      toolNames: [],
      hadRecentSuccess: true,
    });
    expect(staleThenFail.ready).toBe(false);
    expect(staleThenFail.issues[0].id).toBe("connection_problem");
    expect(staleThenFail.issues[0].title).toContain("broke since last check");

    // (d) Account not SSO
    const ssoErr = evaluateWisprCaptureRequirements({
      connected: true,
      error: "Email+password cannot authorize SSO",
    });
    expect(ssoErr.ready).toBe(false);
    expect(ssoErr.issues[0].id).toBe("sso_required");
    expect(ssoErr.issues[0].fix).toContain("Google/Apple/Microsoft/SSO");

    // (e) Wispr desktop app not running
    const appErr = evaluateWisprCaptureRequirements({
      connected: true,
      error: "Wispr desktop app not running on Mac/Windows",
    });
    expect(appErr.ready).toBe(false);
    expect(appErr.issues[0].id).toBe("app_not_running");
    expect(appErr.issues[0].fix).toContain("Mac/Windows");

    const ready = evaluateWisprCaptureRequirements({
      connected: true,
      toolNames: ["search_meetings", "get_meeting"],
    });
    expect(ready.ready).toBe(true);
    expect(ready.issues).toEqual([]);
  });

  it("listWisprTools passes conn.connector_id (not conn.id), force=true, and surfaces unavailable error", async () => {
    const listTools = vi.fn().mockResolvedValue({
      tools: [{ name: "search_meetings", connector_slug: "wispr-flow" }],
      unavailable: [],
    });
    const gw: WisprFlowGateway = {
      listConnections: vi.fn().mockResolvedValue([
        {
          id: "user-conn-row-id",
          connector_id: "catalog-connector-id",
          status: "connected",
          auth_mode: "oauth",
          connectors: { slug: "wispr-flow" },
        },
      ]),
      listTools,
      startConnect: vi.fn(),
      disconnect: vi.fn(),
      callTool: vi.fn(),
    };

    const tools = await listWisprTools(gw, { force: true });
    expect(tools).toHaveLength(1);
    expect(listTools).toHaveBeenCalledWith({
      connectorId: "catalog-connector-id",
      force: true,
    });

    listTools.mockResolvedValueOnce({
      tools: [],
      unavailable: [{ connector_slug: "wispr-flow", error: "401 token rejected" }],
    });
    await expect(listWisprTools(gw, { force: true })).rejects.toThrow(/expired/i);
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

  it("pages through searchAllMeetings, getAllScratchpadNotes, and manages Wispr tasks", async () => {
    const gw: WisprFlowGateway = {
      listConnections: vi.fn(),
      listTools: vi.fn(),
      startConnect: vi.fn(),
      disconnect: vi.fn(),
      callTool: vi.fn().mockImplementation(async (_slug, tool, args) => {
        if (tool === "search_meetings") {
          if (!args.cursor) {
            return {
              result: {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify({
                      meetings: [{ id: "m1", title: "Meeting 1", start_time: "2026-12-04T09:00:00Z" }],
                      next_cursor: "cur-2",
                      total_count: 2,
                    }),
                  },
                ],
              },
            };
          }
          return {
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    meetings: [{ id: "m2", title: "Meeting 2", start_time: "2026-12-04T10:00:00Z" }],
                    total_count: 2,
                  }),
                },
              ],
            },
          };
        }
        if (tool === "search_scratchpad_notes") {
          return {
            result: {
              content: [{ type: "text", text: JSON.stringify({ notes: [{ id: "n1", title: "Idea", content: "Ship it" }] }) }],
            },
          };
        }
        if (tool === "search_tasks") {
          return {
            result: {
              content: [{ type: "text", text: JSON.stringify({ tasks: [{ id: "t1", title: "Follow up", completed: false }] }) }],
            },
          };
        }
        if (tool === "add_task") {
          return {
            result: {
              content: [{ type: "text", text: JSON.stringify({ id: "t2", title: args.title, completed: false }) }],
            },
          };
        }
        if (tool === "update_task") {
          return {
            result: {
              content: [{ type: "text", text: JSON.stringify({ id: args.task_id, title: "Follow up", completed: args.completed }) }],
            },
          };
        }
        return { result: {} };
      }),
    };

    const allM = await searchAllMeetings({}, gw);
    expect(allM.meetings.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(allM.totalCount).toBe(2);

    const notes = await getAllScratchpadNotes("", gw);
    expect(notes).toHaveLength(1);

    const tasks = await searchAllWisprTasks("", gw);
    expect(tasks).toHaveLength(1);

    const added = await addWisprTask({ title: "Send deck", meetingId: "m1" }, gw);
    expect(added.id).toBe("t2");

    const updated = await updateWisprTask({ taskId: "t1", completed: true }, gw);
    expect(updated.completed).toBe(true);
  });
});
