/**
 * Higgsfield Official MCP Connector Client (OAuth 2.1 + DCR, server-proxied).
 *
 * Routes all MCP tool calls through `connector-gateway` -> `mcp-client.ts`
 * targeting `https://mcp.higgsfield.ai/mcp` with the user's OAuth access token.
 *
 * Billing lane: generations through MCP ALWAYS deduct the user's Higgsfield
 * plan credits (distinct from the BYOK REST lane in `higgsfield.ts`, which
 * bills the developer API prepaid USD balance).
 */
import { connectorGateway, type GatewayTool } from "../connectorGateway";

export const HIGGSFIELD_MCP_SERVER_URL = "https://mcp.higgsfield.ai/mcp";
export const HIGGSFIELD_CONNECTOR_SLUG = "higgsfield";

export const HIGGSFIELD_BILLING_LANES = {
  mcp: {
    id: "mcp_plan_credits" as const,
    label: "MCP · Billed to your Higgsfield plan credits",
    shortLabel: "Plan credits (MCP)",
  },
  byok: {
    id: "byok_prepaid_usd" as const,
    label: "BYOK REST · Billed to your prepaid USD balance",
    shortLabel: "Prepaid USD (BYOK)",
  },
};

export interface HiggsfieldMcpImageInput {
  prompt: string;
  model?: string;
  aspect_ratio?: string;
  character_id?: string;
  [key: string]: unknown;
}

export interface HiggsfieldMcpVideoInput {
  prompt: string;
  model?: string;
  duration?: number;
  image_url?: string;
  aspect_ratio?: string;
  [key: string]: unknown;
}

export interface HiggsfieldMcpCharacterInput {
  name: string;
  image_urls?: string[];
  description?: string;
  [key: string]: unknown;
}

export interface HiggsfieldMcpCreditBalance {
  available: boolean;
  credits?: number;
  plan?: string;
  raw?: unknown;
  billingLane: "mcp_plan_credits";
  message?: string;
}

export interface HiggsfieldMcpStatusResult {
  jobId: string;
  status: "queued" | "in_progress" | "completed" | "failed" | "cancelled" | "timed_out";
  outputUrl?: string | null;
  raw: unknown;
}

export interface HiggsfieldMcpGateway {
  listConnections: typeof connectorGateway.listConnections;
  listTools: typeof connectorGateway.listTools;
  callTool: typeof connectorGateway.callTool;
}

const defaultGateway: HiggsfieldMcpGateway = {
  listConnections: () => connectorGateway.listConnections(),
  listTools: (opts) => connectorGateway.listTools(opts),
  callTool: (connectorSlug, tool, args) => connectorGateway.callTool(connectorSlug, tool, args),
};

function parseToolPayload(res: { content?: Array<{ type: string; text?: string }>; structuredContent?: unknown }): unknown {
  if (res.structuredContent !== undefined) return res.structuredContent;
  const text = res.content?.find((c) => typeof c.text === "string")?.text;
  if (!text) return res;
  try {
    return JSON.parse(text);
  } catch {
    return { text };
  }
}

export async function findHiggsfieldMcpConnection(gw: HiggsfieldMcpGateway = defaultGateway) {
  const connections = await gw.listConnections();
  return (
    connections.find(
      (c) =>
        c.connectors?.slug?.toLowerCase() === HIGGSFIELD_CONNECTOR_SLUG &&
        c.auth_mode === "oauth" &&
        c.status === "connected",
    ) ?? null
  );
}

export async function listHiggsfieldMcpTools(
  connectionId: string,
  gw: HiggsfieldMcpGateway = defaultGateway,
): Promise<GatewayTool[]> {
  const res = await gw.listTools({ connectorId: connectionId });
  return res.tools;
}

export async function generateHiggsfieldMcpImage(
  _connectionId: string,
  input: HiggsfieldMcpImageInput,
  gw: HiggsfieldMcpGateway = defaultGateway,
): Promise<unknown> {
  const { result } = await gw.callTool(HIGGSFIELD_CONNECTOR_SLUG, "generate_image", input);
  if (result.isError) {
    throw new Error(JSON.stringify(parseToolPayload(result)));
  }
  return parseToolPayload(result);
}

export async function getHiggsfieldMcpGenerationStatus(
  _connectionId: string,
  jobId: string,
  gw: HiggsfieldMcpGateway = defaultGateway,
): Promise<HiggsfieldMcpStatusResult> {
  const { result } = await gw.callTool(HIGGSFIELD_CONNECTOR_SLUG, "get_generation_status", {
    job_id: jobId,
    generation_id: jobId,
  });
  const payload = parseToolPayload(result) as Record<string, unknown>;
  const rawStatus = String(payload?.status ?? "in_progress").toLowerCase();
  const status: HiggsfieldMcpStatusResult["status"] =
    rawStatus === "completed" || rawStatus === "succeeded" || rawStatus === "done"
      ? "completed"
      : rawStatus === "failed" || rawStatus === "error"
      ? "failed"
      : rawStatus === "cancelled" || rawStatus === "canceled"
      ? "cancelled"
      : rawStatus === "queued"
      ? "queued"
      : "in_progress";
  const outputUrl =
    (typeof payload?.video_url === "string" && payload.video_url) ||
    (typeof payload?.image_url === "string" && payload.image_url) ||
    (typeof payload?.url === "string" && payload.url) ||
    null;
  return { jobId, status, outputUrl, raw: payload };
}

export async function generateHiggsfieldMcpVideo(
  connectionId: string,
  input: HiggsfieldMcpVideoInput,
  opts: {
    pollIntervalMs?: number;
    maxAttempts?: number;
    onProgress?: (status: HiggsfieldMcpStatusResult) => void;
    gateway?: HiggsfieldMcpGateway;
  } = {},
): Promise<HiggsfieldMcpStatusResult> {
  const gw = opts.gateway ?? defaultGateway;
  const { result } = await gw.callTool(HIGGSFIELD_CONNECTOR_SLUG, "generate_video", input);
  if (result.isError) {
    throw new Error(JSON.stringify(parseToolPayload(result)));
  }
  const submitted = parseToolPayload(result) as Record<string, unknown>;
  const directUrl =
    (typeof submitted?.video_url === "string" && submitted.video_url) ||
    (typeof submitted?.url === "string" && submitted.url) ||
    null;
  const jobId = String(submitted?.job_id ?? submitted?.generation_id ?? submitted?.id ?? "");
  if (!jobId) {
    return {
      jobId: "",
      status: directUrl ? "completed" : "failed",
      outputUrl: directUrl,
      raw: submitted,
    };
  }

  const maxAttempts = opts.maxAttempts ?? 40;
  const intervalMs = opts.pollIntervalMs ?? 3000;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const status = await getHiggsfieldMcpGenerationStatus(connectionId, jobId, gw);
    opts.onProgress?.(status);
    if (status.status === "completed" || status.status === "failed" || status.status === "cancelled") {
      return status;
    }
    if (intervalMs > 0) {
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
  return { jobId, status: "timed_out", outputUrl: null, raw: submitted };
}

export async function createHiggsfieldMcpCharacter(
  _connectionId: string,
  input: HiggsfieldMcpCharacterInput,
  gw: HiggsfieldMcpGateway = defaultGateway,
): Promise<unknown> {
  const { result } = await gw.callTool(HIGGSFIELD_CONNECTOR_SLUG, "create_character", input);
  if (result.isError) {
    throw new Error(JSON.stringify(parseToolPayload(result)));
  }
  return parseToolPayload(result);
}

export async function listHiggsfieldMcpCharacters(
  _connectionId: string,
  gw: HiggsfieldMcpGateway = defaultGateway,
): Promise<unknown> {
  const { result } = await gw.callTool(HIGGSFIELD_CONNECTOR_SLUG, "list_characters", {});
  if (result.isError) {
    throw new Error(JSON.stringify(parseToolPayload(result)));
  }
  return parseToolPayload(result);
}

/**
 * Best-effort credit balance lookup from the official MCP server without
 * ever triggering a paid generation. Checks `tools/list` for a read-only
 * credits/balance/account tool and invokes it if advertised.
 */
export async function getHiggsfieldMcpCreditBalance(
  connectionId: string,
  gw: HiggsfieldMcpGateway = defaultGateway,
): Promise<HiggsfieldMcpCreditBalance> {
  const tools = await listHiggsfieldMcpTools(connectionId, gw);
  const balanceTool = tools.find((t) =>
    /credit|balance|account|quota|subscription/i.test(t.name) &&
    !/generate|create|delete/i.test(t.name),
  );
  if (!balanceTool) {
    return {
      available: false,
      billingLane: "mcp_plan_credits",
      message: "Check your active Higgsfield plan credits at higgsfield.ai (MCP generations deduct plan credits).",
    };
  }
  const { result } = await gw.callTool(HIGGSFIELD_CONNECTOR_SLUG, balanceTool.name, {});
  const payload = parseToolPayload(result) as Record<string, unknown>;
  const credits =
    typeof payload?.credits === "number"
      ? payload.credits
      : typeof payload?.remaining_credits === "number"
      ? payload.remaining_credits
      : typeof payload?.balance === "number"
      ? payload.balance
      : undefined;
  const plan = typeof payload?.plan === "string" ? payload.plan : undefined;
  return {
    available: true,
    credits,
    plan,
    raw: payload,
    billingLane: "mcp_plan_credits",
  };
}
