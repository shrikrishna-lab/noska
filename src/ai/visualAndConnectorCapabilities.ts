/**
 * Noska AI — Interactive Visuals, Animations, Simulations, Agent Orchestration,
 * Custom Connectors, MCP & API Key Management Tools.
 */

import type { Block } from "../../types/blocks";
import { uid } from "../utils/helpers";
import type { AgiToolDef } from "./agiCapabilities";

export const VISUAL_AND_CONNECTOR_TOOL_DEFINITIONS: AgiToolDef[] = [
  {
    name: "create_visual",
    description: "Create a rich interactive visual or infographic (HTML/SVG/CSS) and embed it directly on a Noska page.",
    params: {
      title: { type: "string", desc: "Visual title", required: true },
      html: { type: "string", desc: "HTML/SVG markup for the visual (optional — auto-generates a styled visual card if omitted)", required: false },
      subtitle: { type: "string", desc: "Optional subtitle or key takeaway", required: false },
      page_id: { type: "string", desc: "Target page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "create_animation",
    description: "Create an animated SVG/CSS/Canvas scene (e.g. data flow, wave, orbit, pulse) and embed it live on a Noska page.",
    params: {
      title: { type: "string", desc: "Animation title", required: true },
      preset: { type: "string", desc: "Optional preset: 'pulse' | 'orbit' | 'wave' | 'flow'", required: false },
      html: { type: "string", desc: "Optional custom HTML/CSS/SVG animation markup", required: false },
      javascript: { type: "string", desc: "Optional animation JS", required: false },
      page_id: { type: "string", desc: "Target page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "create_simulation",
    description: "Create an interactive parameter-driven simulation (sliders, Play/Pause, Reset, live canvas) on a Noska page.",
    params: {
      title: { type: "string", desc: "Simulation title", required: true },
      kind: { type: "string", desc: "Preset: 'physics' | 'growth' | 'wave' | 'queue' or 'custom'", required: false },
      html: { type: "string", desc: "Optional custom HTML markup", required: false },
      javascript: { type: "string", desc: "Optional custom simulation JS", required: false },
      page_id: { type: "string", desc: "Target page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "orchestrate_agents",
    description: "Automatically select the best specialist agents from Noska's 35-agent roster for a task and optionally run them.",
    params: {
      task: { type: "string", desc: "Task or goal to route to specialist agents", required: true },
      execute: { type: "boolean", desc: "If true, runs the top matched agents via aiManager", required: false },
    },
  },
  {
    name: "manage_custom_connector",
    description: "List, create, or delete a custom HTTPS API/Webhook/MCP connector for Noska AI.",
    params: {
      action: { type: "string", desc: "'list' | 'create' | 'delete'", required: true },
      name: { type: "string", desc: "Connector name (for create/delete)", required: false },
      url: { type: "string", desc: "HTTPS endpoint URL (for create)", required: false },
      auth_type: { type: "string", desc: "'bearer' | 'api_key' | 'none'", required: false },
      description: { type: "string", desc: "What this connector does", required: false },
    },
  },
  {
    name: "manage_mcp_and_keys",
    description: "Inspect Noska MCP endpoint configuration, generate client setup JSON, and list API key metadata.",
    params: {
      client: { type: "string", desc: "'claude' | 'cursor' | 'vscode'", required: false },
    },
  },
];

const CUSTOM_CONNECTORS_KEY = "noska_custom_connectors";

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function appendInteractiveBlock(
  targetPage: any,
  currentPage: any,
  title: string,
  html: string,
  css: string,
  javascript: string,
  height: number,
  actions: any,
) {
  const block = {
    id: uid(),
    type: "interactive",
    text: title,
    html,
    css,
    javascript,
    height,
    properties: { title, code: html },
  };
  if (targetPage.id !== currentPage?.id) {
    actions.updateAnyPage(targetPage.id, { blocks: [...(targetPage.blocks || []), block as unknown as Block] });
  } else {
    actions.appendBlocks([block as unknown as Block]);
  }
  return block.id;
}

function buildAnimationPreset(title: string, preset: string): { html: string; css: string } {
  const safe = escHtml(title);
  if (preset === "orbit") {
    return {
      html: `<div class="wrap"><div class="orbit"><div class="core"></div><div class="ring"><div class="dot"></div></div></div><h3>${safe}</h3></div>`,
      css: `body{margin:0;background:#0f172a;color:#f8fafc;font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh}.wrap{text-align:center}.orbit{position:relative;width:160px;height:160px;margin:0 auto 16px}.core{position:absolute;inset:56px;border-radius:50%;background:radial-gradient(circle,#38bdf8,#6366f1);box-shadow:0 0 32px #38bdf8}.ring{position:absolute;inset:0;border:2px dashed rgba(148,163,184,.4);border-radius:50%;animation:spin 4s linear infinite}.dot{width:18px;height:18px;border-radius:50%;background:#f472b6;position:absolute;top:-9px;left:71px;box-shadow:0 0 16px #f472b6}@keyframes spin{to{transform:rotate(360deg)}}`,
    };
  }
  return {
    html: `<div class="wrap"><div class="pulse-ring"></div><div class="card"><h3>${safe}</h3><p>Live CSS/SVG Motion</p></div></div>`,
    css: `body{margin:0;background:#090d16;color:#fff;font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh}.wrap{position:relative;display:grid;place-items:center}.pulse-ring{position:absolute;width:180px;height:180px;border-radius:50%;border:2px solid #38bdf8;animation:pulse 2.2s ease-out infinite}.card{padding:24px 32px;border-radius:16px;background:rgba(30,41,59,.8);border:1px solid rgba(148,163,184,.25);text-align:center}@keyframes pulse{0%{transform:scale(.6);opacity:.9}100%{transform:scale(1.6);opacity:0}}`,
  };
}

function buildSimulationPreset(title: string, kind: string): { html: string; javascript: string } {
  const safe = escHtml(title);
  if (kind === "growth") {
    return {
      html: `<div style="font-family:system-ui;padding:16px;background:#0f172a;color:#f8fafc;min-height:100vh;box-sizing:border-box"><h3 style="margin:0 0 12px">${safe}</h3><div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:12px;font-size:13px"><label>Monthly Growth %: <input id="rate" type="range" min="1" max="30" value="10"> <span id="rateVal">10%</span></label><label>Months: <input id="months" type="range" min="6" max="36" value="18"> <span id="monthsVal">18</span></label></div><canvas id="c" width="620" height="220" style="width:100%;background:#1e293b;border-radius:10px"></canvas><div id="out" style="margin-top:8px;font-size:13px;color:#38bdf8"></div></div>`,
      javascript: `const rate=document.getElementById('rate'),months=document.getElementById('months'),c=document.getElementById('c'),ctx=c.getContext('2d'),out=document.getElementById('out');function draw(){const r=Number(rate.value)/100,m=Number(months.value);document.getElementById('rateVal').textContent=rate.value+'%';document.getElementById('monthsVal').textContent=m;ctx.clearRect(0,0,c.width,c.height);let v=100;const pts=[];for(let i=0;i<=m;i++){pts.push(v);v*=1+r;}const max=pts[pts.length-1];ctx.strokeStyle='#38bdf8';ctx.lineWidth=3;ctx.beginPath();pts.forEach((p,i)=>{const x=20+(i/m)*(c.width-40),y=c.height-20-(p/max)*(c.height-40);i===0?ctx.moveTo(x,y):ctx.lineTo(x,y);});ctx.stroke();out.textContent='Start: 100 → Projected End: '+Math.round(max);}rate.oninput=draw;months.oninput=draw;draw();`,
    };
  }
  return {
    html: `<div style="font-family:system-ui;padding:16px;background:#0f172a;color:#f8fafc;min-height:100vh;box-sizing:border-box"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3 style="margin:0">${safe}</h3><div><button id="toggle" style="padding:5px 12px;border-radius:6px;border:0;background:#38bdf8;color:#0f172a;font-weight:600;cursor:pointer">Pause</button> <button id="reset" style="padding:5px 12px;border-radius:6px;border:1px solid #475569;background:transparent;color:#fff;cursor:pointer">Reset</button></div></div><label style="font-size:12px">Gravity: <input id="grav" type="range" min="1" max="10" value="4"></label><canvas id="sim" width="620" height="230" style="width:100%;margin-top:8px;background:#1e293b;border-radius:10px"></canvas></div>`,
    javascript: `const c=document.getElementById('sim'),ctx=c.getContext('2d'),grav=document.getElementById('grav');let running=true,balls=[];function init(){balls=Array.from({length:12},(_,i)=>({x:40+i*48,y:30+(i%3)*25,vx:(i%2?1:-1)*2.2,vy:0,r:10,col:i%2?'#38bdf8':'#a78bfa'}));}init();document.getElementById('toggle').onclick=(e)=>{running=!running;e.target.textContent=running?'Pause':'Play';};document.getElementById('reset').onclick=init;function step(){ctx.clearRect(0,0,c.width,c.height);const g=Number(grav.value)*0.08;if(running){for(const b of balls){b.vy+=g;b.x+=b.vx;b.y+=b.vy;if(b.y+b.r>c.height){b.y=c.height-b.r;b.vy*=-0.88;}if(b.x-b.r<0||b.x+b.r>c.width)b.vx*=-1;}}for(const b of balls){ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,Math.PI*2);ctx.fillStyle=b.col;ctx.fill();}requestAnimationFrame(step);}step();`,
  };
}

function matchAgentsForTask(task: string): string[] {
  const q = task.toLowerCase();
  const matched = new Set<string>();
  if (/security|auth|ssrf|xss|owasp|pentest|vuln/.test(q)) matched.add("security");
  if (/ui|react|css|frontend|component|design|layout/.test(q)) matched.add("frontend");
  if (/api|backend|edge|webhook|server|rate/.test(q)) matched.add("backend");
  if (/sql|postgres|schema|database|migration|rls/.test(q)) matched.add("db_architect");
  if (/test|qa|vitest|playwright|bug|regression/.test(q)) matched.add("qa");
  if (/deploy|docker|ci|cd|devops|infra|k8s/.test(q)) matched.add("devops");
  if (/prd|roadmap|okr|sprint|product|spec/.test(q)) matched.add("pm");
  if (/seo|marketing|copy|blog|landing|growth/.test(q)) matched.add("growth");
  if (/data|metric|chart|csv|forecast/.test(q)) matched.add("data_scientist");
  if (/visual|video|animation|simulation|image/.test(q)) matched.add("designer");
  if (matched.size === 0) {
    matched.add("agi");
    matched.add("researcher");
  }
  return [...matched].slice(0, 4);
}

export async function executeVisualOrConnectorTool(
  name: string,
  params: Record<string, any>,
  ctx: {
    pages: any[];
    currentPage: any;
    actions: any;
    findPage: (idOrTitle: unknown) => any;
  },
): Promise<unknown | undefined> {
  const { pages, currentPage, actions, findPage } = ctx;

  switch (name) {
    case "create_visual": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const title = String(params.title || "Interactive Visual");
      const subtitle = String(params.subtitle || "Generated by Noska AI");
      const html = params.html
        ? String(params.html)
        : `<div style="font-family:system-ui;padding:24px;background:linear-gradient(135deg,#0f172a,#1e1b4b);color:#fff;border-radius:14px;min-height:100vh;box-sizing:border-box"><div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#38bdf8;margin-bottom:6px">Noska Visual</div><h2 style="margin:0 0 8px">${escHtml(title)}</h2><p style="margin:0;color:#cbd5e1">${escHtml(subtitle)}</p></div>`;
      const blockId = appendInteractiveBlock(target, currentPage, title, html, "", "", 360, actions);
      return { created: true, blockId, pageId: target.id, title };
    }

    case "create_animation": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const title = String(params.title || "Animated Scene");
      const preset = buildAnimationPreset(title, String(params.preset || "pulse"));
      const html = params.html ? String(params.html) : preset.html;
      const css = params.html ? String(params.css || "") : preset.css;
      const js = String(params.javascript || "");
      const blockId = appendInteractiveBlock(target, currentPage, title, html, css, js, 340, actions);
      return { created: true, blockId, pageId: target.id, title, preset: params.preset || "pulse" };
    }

    case "create_simulation": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const title = String(params.title || "Interactive Simulation");
      const preset = buildSimulationPreset(title, String(params.kind || "physics"));
      const html = params.html ? String(params.html) : preset.html;
      const js = params.javascript ? String(params.javascript) : preset.javascript;
      const blockId = appendInteractiveBlock(target, currentPage, title, html, "", js, 400, actions);
      return { created: true, blockId, pageId: target.id, title, kind: params.kind || "physics" };
    }

    case "orchestrate_agents": {
      const task = String(params.task || "").trim();
      if (!task) throw new Error("task is required");
      const matchedIds = matchAgentsForTask(task);
      const { getAgent } = await import("./agents");
      const roster = matchedIds.map((id) => {
        const a = getAgent(id);
        return { id: a.id, name: a.name, icon: a.icon, description: a.description };
      });
      if (params.execute) {
        const { aiManager } = await import("./AIManager");
        const outputs = await Promise.all(
          matchedIds.slice(0, 2).map(async (agentId) => ({
            agentId,
            output: await aiManager.send({ agent: agentId, prompt: task, page: currentPage, pages }),
          })),
        );
        return { task, agents: roster, executed: true, outputs };
      }
      return { task, recommendedAgents: roster, executed: false };
    }

    case "manage_custom_connector": {
      const action = String(params.action || "list").toLowerCase();
      let list: Array<{ name: string; url: string; authType: string; description: string; createdAt: string }> = [];
      try {
        const raw = typeof localStorage !== "undefined" ? localStorage.getItem(CUSTOM_CONNECTORS_KEY) : null;
        if (raw) list = JSON.parse(raw);
      } catch {
        list = [];
      }

      if (action === "list") {
        return { count: list.length, connectors: list };
      }
      if (action === "create") {
        const nameVal = String(params.name || "").trim();
        const urlVal = String(params.url || "").trim();
        if (!nameVal || !urlVal) throw new Error("name and url are required to create a custom connector.");
        const parsed = new URL(urlVal);
        if (parsed.protocol !== "https:") throw new Error("Custom connector URL must use https://.");
        const entry = {
          name: nameVal,
          url: parsed.toString(),
          authType: String(params.auth_type || "bearer"),
          description: String(params.description || ""),
          createdAt: new Date().toISOString(),
        };
        list = [...list.filter((c) => c.name !== nameVal), entry];
        try {
          if (typeof localStorage !== "undefined") localStorage.setItem(CUSTOM_CONNECTORS_KEY, JSON.stringify(list));
        } catch { /* ignore */ }
        return { created: true, connector: entry };
      }
      if (action === "delete") {
        const nameVal = String(params.name || "").trim();
        list = list.filter((c) => c.name !== nameVal);
        try {
          if (typeof localStorage !== "undefined") localStorage.setItem(CUSTOM_CONNECTORS_KEY, JSON.stringify(list));
        } catch { /* ignore */ }
        return { deleted: true, name: nameVal };
      }
      throw new Error(`Unsupported connector action: ${action}`);
    }

    case "manage_mcp_and_keys": {
      const client = String(params.client || "claude").toLowerCase();
      const mcpUrl = "https://yxgtmzksnyarlivgxujf.supabase.co/functions/v1/mcp";
      const snippet =
        client === "vscode"
          ? { servers: { noska: { type: "http", url: mcpUrl, headers: { Authorization: "Bearer ${env:NOSKA_API_KEY}" } } } }
          : { mcpServers: { noska: { url: mcpUrl, headers: { Authorization: "Bearer ${NOSKA_API_KEY}" } } } };
      return {
        mcpEndpoint: mcpUrl,
        apiBaseUrl: "https://yxgtmzksnyarlivgxujf.supabase.co/functions/v1/api-v1",
        client,
        configSnippet: snippet,
        note: "Create and manage scoped API keys (nk_...) in Workspace Settings → API Console.",
      };
    }

    default:
      return undefined;
  }
}
