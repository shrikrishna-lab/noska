import React, { useEffect, useRef } from "react";

interface KoiPondBackgroundProps {
  /** True when user is typing in the prompt box. */
  makeRoom?: boolean;
  /** True while Noska AI is actively generating/working. */
  isWorking?: boolean;
  /** True when the user has attached files or images. */
  hasAttachments?: boolean;
  /** Current reasoning effort level ("low" | "medium" | "high"). */
  effort?: "low" | "medium" | "high";
  /** True when active chat messages are visible (mascots stay in outer margins/corners). */
  hasMessages?: boolean;
  /** Total messages in current chat (used to trigger celebration when AI replies). */
  messageCount?: number;
  /** Time-aware mascot mood. */
  mascotMood?: "sparkle" | "excited" | "chill" | "sleepy";
  /** Contextual bubble glyph/text (replaces generic "?"). */
  mascotBubble?: string;
}

type MascotBehavior =
  | "walk"
  | "coding"
  | "blink"
  | "wave"
  | "sleep"
  | "scan"
  | "cook"
  | "explore"
  | "share"
  | "play"
  | "shout"
  | "dance"
  | "peek"
  | "celebrate"
  | "sit_bar"
  | "wait_output";

type OutfitId =
  | "none"
  | "deerstalker"
  | "chef"
  | "beanie"
  | "crown"
  | "headphones"
  | "wizard"
  | "shades";

interface NoriAgent {
  id: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  dir: 1 | -1;
  behavior: MascotBehavior;
  outfit: OutfitId;
  nextSwitchAt: number;
  phase: number;
  scale: number;
  alpha: number;
  hopY: number;
  hopV: number;
  variant: "emerald" | "cobalt" | "persimmon";
  foundItem: string | null;
  speech: string | null;
  speechUntil: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  char: string;
  color: string;
}

const VARIANT_BODY: Record<NoriAgent["variant"], { main: string; hi: string; sh: string; led: string }> = {
  emerald: { main: "#1f9d73", hi: "#34d399", sh: "#11664a", led: "#bef264" },
  cobalt: { main: "#3b82f6", hi: "#60a5fa", sh: "#1d4ed8", led: "#fde047" },
  persimmon: { main: "#f07249", hi: "#fb923c", sh: "#c2410c", led: "#fef08a" },
};

const SHARED = {
  K: "#141416",
  W: "#faf8f4",
  S: "#d6cfc4",
  B: "#47413c",
  b: "#2e2a26",
  G: "#38bdf8",
  M: "#334155",
  T: "#6b4423",
  Y: "#facc15",
  P: "#fb7185",
  V: "#6366f1",
  v: "#4338ca",
  R: "#ef4444",
};

// Base Nori Sprites (22x13)
const NORI_CODING = [
  ".......LL..LL.........",
  "........BBBB..........",
  ".....HHHHHHHHHH.......",
  "....HMMMMMMMMMMH......",
  "....MKKKKKKKKKKM......",
  "...WMKEEK..KEEKM......",
  "..WTWMKKKKKKKKKM......",
  "..WWWWMMMMMMMMMM......",
  "...SSWMMMMMMMMMM.KKKK.",
  "....DMMMMMMMMMMM.KWWWK",
  "....DMMMMMMMMMMM.KWWWK",
  ".....DD.DD..DD.D.KKKK.",
  ".....KK.KK..KK.K......",
];

const NORI_BLINK = [
  ".......LL..LL.........",
  "........BBBB..........",
  ".....HHHHHHHHHH.......",
  "....HMMMMMMMMMMH......",
  "....MKKKKKKKKKKM......",
  "....MK.EE..EE.KM......",
  "....MKKKKKKKKKKM......",
  "...DMMMMMMMMMMMMD.....",
  "....MMMMMMMMMMMM......",
  "....DMMMMMMMMMMD......",
  ".....DD.DD..DD.D......",
  ".....KK.KK..KK.K......",
];

const NORI_SIT = [
  ".......LL..LL.........",
  "........BBBB..........",
  ".....HHHHHHHHHH.......",
  "....HMMMMMMMMMMH......",
  "....MKKKKKKKKKKM......",
  "....MKEEK..KEEKM......",
  "...DMKKKKKKKKKKMD.....",
  "....MMMMMMMMMMMM......",
  "....DMMMMMMMMMMD......",
  "....KKKKKKKKKKKK......",
];

const NORI_WALK_A = [
  ".......LL..LL.........",
  "........BBBB..........",
  ".....HHHHHHHHHH.......",
  "....HMMMMMMMMMMH......",
  "....MKKKKKKKKKKM......",
  "....MKEEK..KEEKM......",
  "...DMKKKKKKKKKKMD.....",
  "....MMMMMMMMMMMM......",
  "....DMMMMMMMMMMD......",
  "....DD..DD.DD..DD.....",
  "...KK...KK..KK..KK....",
  "......................",
];

const NORI_WALK_B = [
  ".......LL..LL.........",
  "........BBBB..........",
  ".....HHHHHHHHHH.......",
  "....HMMMMMMMMMMH......",
  "....MKKKKKKKKKKM......",
  "....MKEEK..KEEKM......",
  "...DMKKKKKKKKKKMD.....",
  "....MMMMMMMMMMMM......",
  "....DMMMMMMMMMMD......",
  ".....DD.DD..DD.DD.....",
  ".....KK..KK..KK..KK...",
  "......................",
];

const NORI_WAVE = [
  ".......LL..LL.........",
  "........BBBB..........",
  "..H..HHHHHHHHHH..H....",
  "..D.HMMMMMMMMMMH.D....",
  "....MKKKKKKKKKKM......",
  "....MKEEK..KEEKM......",
  "....MKKKKKKKKKKM......",
  "....MMMMMMMMMMMM......",
  "....DMMMMMMMMMMD......",
  ".....DD.DD..DD.D......",
  ".....KK.KK..KK.K......",
];

const NORI_SHARE = [
  "........YYYY..........",
  "........YPPY..........",
  "..H..HHHHHHHHHH..H....",
  "....HMMMMMMMMMMH......",
  "....MKKKKKKKKKKM......",
  "....MKEEK..KEEKM......",
  "....MKKKKKKKKKKM......",
  "....MMMMMMMMMMMM......",
  "....DMMMMMMMMMMD......",
  ".....DD.DD..DD.D......",
  ".....KK.KK..KK.K......",
];

const NORI_SHOUT = [
  ".......LL..LL.........",
  "........BBBB..........",
  ".....HHHHHHHHHH.......",
  "....HMMMMMMMMMMH......",
  "....MKKKKKKKKKKM..MM..",
  "....MKEEK..KEEKM.MWWM.",
  "...DMKKKKKKKKKKM..MM..",
  "....MMMMMMMMMMMM......",
  "....DMMMMMMMMMMD......",
  ".....DD.DD..DD.D......",
  ".....KK.KK..KK.K......",
];

const NORI_SCAN = [
  "......bb....bb........",
  ".....BBBBBBBBBB.......",
  "....bBBBBBBBBBBb......",
  "..bbbBBBBBBBBBBbbb....",
  "....HMMMMMMMMMMH......",
  "....MKKKKKKKKKKM......",
  "....MKEEE..KK.KM.GGG..",
  "...DMKKKKKKKKKKMGWWWG.",
  "....MMMMMMMMMMMMGWWWG.",
  "....DMMMMMMMMMMD.GGG..",
  ".....DD.DD..DD.D..K...",
  ".....KK.KK..KK.K..K...",
];

const NORI_COOK = [
  ".....WWWWWWWW.........",
  "....WWWWWWWWWW........",
  ".....SSSSSSSS.........",
  "....HMMMMMMMMMMH..Y...",
  "....MKKKKKKKKKKM...Y..",
  "....MKEEK..KEEKM.Y....",
  "...DMKKKKKKKKKKMD.....",
  "....MMMMMMMMMMMMMMMMM.",
  "....DMMMMMMMMMMD.MMMM.",
  ".....DD.DD..DD.D......",
  ".....KK.KK..KK.K......",
];

// Modular Dress-Up Overlays (drawn anchored to the Nori's head/visor)
const OUTFITS: Record<OutfitId, string[] | null> = {
  none: null,
  deerstalker: [
    "......bb....bb........",
    ".....BBBBBBBBBB.......",
    "....bBBBBBBBBBBb......",
    "..bbbBBBBBBBBBBbbb....",
  ],
  chef: [
    ".....WWWWWWWW.........",
    "....WWWWWWWWWW........",
    ".....SSSSSSSS.........",
  ],
  beanie: [
    ".......RRRR...........",
    ".....RRRRRRRR.........",
    "....RRRRRRRRRR........",
    "....WWWWWWWWWW........",
  ],
  crown: [
    "....Y...YY...Y........",
    "....YYYYYYYYYY........",
    "....YPYPYYPYPY........",
  ],
  wizard: [
    "........VV............",
    ".......VVYV...........",
    "......VVVVVV..........",
    "...vvvvvvvvvvvv.......",
  ],
  headphones: [
    ".....KKKKKKKKKK.......",
    "...KK..........KK.....",
    "...GG..........GG.....",
    "...GG..........GG.....",
  ],
  shades: [
    "......................",
    "......................",
    "......................",
    "....KKKKKKKKKKKK......",
    "....KGGGKKKGGGGK......",
  ],
};

const OUTFIT_POOL: OutfitId[] = ["none", "deerstalker", "beanie", "crown", "headphones", "wizard", "shades"];
const ASCII_TEXTURE = "@#*+=:";
const TREASURES = ["*gem", "*star", "*key", "*leaf", "*chip", "*bug"];
const SHOUT_LINES = ["yo!", "hey!", "psst!", "look!", "vibe!"];
const CELEBRATE_LINES = ["shipped!", "gg!", "nice!", "clean!"];
const WATCH_LINES = ["ooh!", "typing...", "watching!", "cook it!"];

function pickCornerTarget(idx: number): { x: number; y: number } {
  const corners = [
    { x: 0.07, y: 0.14 },
    { x: 0.93, y: 0.14 },
    { x: 0.07, y: 0.86 },
    { x: 0.93, y: 0.86 },
  ];
  return corners[(idx + Math.floor(Math.random() * corners.length)) % corners.length];
}

export default function KoiPondBackground({
  makeRoom = false,
  isWorking = false,
  hasAttachments = false,
  effort = "medium",
  hasMessages = false,
  messageCount = 0,
  mascotMood = "chill",
  mascotBubble = "✦",
}: KoiPondBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moodRef = useRef(mascotMood);
  const bubbleRef = useRef(mascotBubble);
  moodRef.current = mascotMood;
  bubbleRef.current = mascotBubble;
  const stateRef = useRef({ makeRoom, isWorking, hasAttachments, effort, hasMessages, messageCount });
  stateRef.current = { makeRoom, isWorking, hasAttachments, effort, hasMessages, messageCount };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const agents: NoriAgent[] = [
      {
        id: 0,
        x: 0.5,
        y: 0.37,
        targetX: 0.5,
        targetY: 0.37,
        dir: 1,
        behavior: "coding",
        outfit: "none",
        nextSwitchAt: 3200,
        phase: 0,
        scale: 1.05,
        alpha: 0.98,
        hopY: 0,
        hopV: 0,
        variant: "emerald",
        foundItem: null,
        speech: null,
        speechUntil: 0,
      },
      {
        id: 1,
        x: 0.12,
        y: 0.45,
        targetX: 0.28,
        targetY: 0.65,
        dir: 1,
        behavior: "sit_bar",
        outfit: "beanie",
        nextSwitchAt: 3800,
        phase: 1.6,
        scale: 0.8,
        alpha: 0.84,
        hopY: 0,
        hopV: 0,
        variant: "cobalt",
        foundItem: null,
        speech: null,
        speechUntil: 0,
      },
      {
        id: 2,
        x: 0.88,
        y: 0.28,
        targetX: 0.86,
        targetY: 0.22,
        dir: -1,
        behavior: "dance",
        outfit: "headphones",
        nextSwitchAt: 4200,
        phase: 3.1,
        scale: 0.78,
        alpha: 0.82,
        hopY: 0,
        hopV: 0,
        variant: "persimmon",
        foundItem: null,
        speech: null,
        speechUntil: 0,
      },
    ];

    let pointerX = 0.5;
    let pointerY = 0.4;
    let prevWorking = stateRef.current.isWorking;
    let prevMsgCount = stateRef.current.messageCount;
    let prevAttachments = stateRef.current.hasAttachments;
    let prevTyping = stateRef.current.makeRoom;
    const bursts: BurstParticle[] = [];

    const spawnBurst = (nx: number, ny: number, color: string, char = "*") => {
      for (let i = 0; i < 7; i++) {
        const angle = (Math.PI * 2 * i) / 7 + Math.random() * 0.35;
        bursts.push({
          x: nx,
          y: ny,
          vx: Math.cos(angle) * 0.002,
          vy: Math.sin(angle) * 0.002 - 0.0012,
          life: 1,
          char: i % 2 === 0 ? char : "+",
          color,
        });
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      pointerY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    };

    const handlePointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const clickPxX = e.clientX - rect.left;
      const clickPxY = e.clientY - rect.top;
      const px = rect.width < 640 ? 5.0 : 6.6;

      let hit: NoriAgent | null = null;
      let bestDist = Infinity;
      for (const ag of agents) {
        const ax = ag.x * rect.width;
        const ay = ag.y * rect.height;
        const d = Math.hypot(clickPxX - ax, clickPxY - ay);
        const hitRadius = px * 13 * ag.scale;
        if (d < hitRadius && d < bestDist) {
          bestDist = d;
          hit = ag;
        }
      }

      if (!hit) return;

      const now = performance.now();
      const clickBehaviors: MascotBehavior[] = ["wave", "play", "share", "cook", "shout", "dance"];
      const next = clickBehaviors[Math.floor(Math.random() * clickBehaviors.length)];
      hit.behavior = next;
      // Dress up into a new outfit on click!
      const nextOutfit = OUTFIT_POOL[(OUTFIT_POOL.indexOf(hit.outfit) + 1) % OUTFIT_POOL.length];
      hit.outfit = nextOutfit;
      hit.nextSwitchAt = now + 2800;
      hit.hopV = -4.6;
      if (next === "share") {
        hit.foundItem = TREASURES[Math.floor(Math.random() * TREASURES.length)];
        hit.speech = "for u!";
      } else if (next === "shout") {
        hit.speech = SHOUT_LINES[Math.floor(Math.random() * SHOUT_LINES.length)];
      } else if (nextOutfit !== "none" && Math.random() < 0.5) {
        hit.speech = `${nextOutfit}!`;
      } else if (next === "dance") {
        hit.speech = "vibe~";
      } else if (next === "play") {
        hit.speech = "whee!";
      } else {
        hit.speech = "hi!";
      }
      hit.speechUntil = now + 1800;
      spawnBurst(hit.x, hit.y - 0.04, VARIANT_BODY[hit.variant].led, "*");
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const drawPixelMatrix = (
      matrix: string[],
      startX: number,
      startY: number,
      pxSize: number,
      bodyPal: { main: string; hi: string; sh: string; led: string },
    ) => {
      for (let r = 0; r < matrix.length; r++) {
        const line = matrix[r];
        for (let c = 0; c < line.length; c++) {
          const code = line[c];
          if (code === ".") continue;
          const color =
            code === "M"
              ? bodyPal.main
              : code === "H"
                ? bodyPal.hi
                : code === "D"
                  ? bodyPal.sh
                  : code === "L" || code === "E"
                    ? bodyPal.led
                    : SHARED[code as keyof typeof SHARED];
          if (!color) continue;
          const x = startX + c * pxSize;
          const y = startY + r * pxSize;
          ctx.fillStyle = color;
          ctx.fillRect(x, y, pxSize - 0.5, pxSize - 0.5);

          const ascii = ASCII_TEXTURE[(r + c) % ASCII_TEXTURE.length];
          ctx.fillStyle = code === "K" ? "rgba(255,255,255,0.22)" : "rgba(20,20,22,0.16)";
          ctx.fillText(ascii, x + pxSize / 2, y + pxSize / 2);
        }
      }
    };

    const drawNori = (
      sprite: string[],
      cx: number,
      cy: number,
      pxSize: number,
      t: number,
      ag: NoriAgent,
      extraBounce = 0,
      extraTilt = 0,
      alphaOverride?: number,
      scaleOverride?: number,
      suppressCustomOutfit = false,
    ) => {
      const rows = sprite.length;
      const cols = sprite[0].length;
      const isSitting = ag.behavior === "sit_bar";
      const bob = isSitting ? Math.sin(t * 0.002 + ag.phase) * 1.2 : Math.sin(t * 0.0032 + ag.phase) * 3.5 + extraBounce;
      const tilt = isSitting ? 0 : Math.sin(t * 0.0018 + ag.phase) * 0.03 + extraTilt;
      const bodyPal = VARIANT_BODY[ag.variant];
      const effScale = scaleOverride ?? ag.scale;

      ctx.save();
      ctx.translate(cx, cy + bob + ag.hopY);
      ctx.rotate(tilt);
      ctx.scale(ag.dir < 0 ? -effScale : effScale, effScale);
      ctx.globalAlpha = alphaOverride ?? ag.alpha;
      ctx.font = `700 ${Math.max(7, Math.floor(pxSize * 0.72))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const startX = -(cols * pxSize) / 2;
      const startY = -(rows * pxSize) / 2;

      drawPixelMatrix(sprite, startX, startY, pxSize, bodyPal);

      // Draw dress-up outfit overlay anchored above/on the Nori head
      if (!suppressCustomOutfit && ag.outfit !== "none") {
        const overlay = OUTFITS[ag.outfit];
        if (overlay) {
          const yOffset = ag.outfit === "shades" ? startY : startY - (overlay.length - 1) * pxSize;
          drawPixelMatrix(overlay, startX, yOffset, pxSize, bodyPal);
        }
      }
      ctx.restore();
    };

    const drawFrame = (t: number) => {
      if (!width || !height) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }

      const isDark = document.documentElement.classList.contains("dark");
      ctx.clearRect(0, 0, width, height);

      const {
        makeRoom: typing,
        isWorking: working,
        hasAttachments: attached,
        effort: eff,
        hasMessages: inChat,
        messageCount: msgCount,
      } = stateRef.current;

      // Measure live chat bar bounding box so mascots can sit right on top of it
      const canvasRect = canvas.getBoundingClientRect();
      const chatBarEl = document.querySelector('[data-ai-chat-input="true"]');
      let barTopNorm: number | null = null;
      let barLeftNorm = 0.25;
      let barRightNorm = 0.75;
      if (chatBarEl && canvasRect.width > 0 && canvasRect.height > 0) {
        const r = chatBarEl.getBoundingClientRect();
        if (r.width > 0 && r.top > canvasRect.top + 40) {
          barTopNorm = (r.top - canvasRect.top) / canvasRect.height;
          barLeftNorm = Math.max(0.1, (r.left - canvasRect.left) / canvasRect.width);
          barRightNorm = Math.min(0.9, (r.right - canvasRect.left) / canvasRect.width);
        }
      }

      const gridCell = 18;
      ctx.strokeStyle = isDark
        ? inChat ? "rgba(255,255,255,0.018)" : "rgba(255,255,255,0.03)"
        : inChat ? "rgba(28,27,24,0.02)" : "rgba(28,27,24,0.035)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 0; gx < width; gx += gridCell) {
        ctx.moveTo(gx + 0.5, 0);
        ctx.lineTo(gx + 0.5, height);
      }
      for (let gy = 0; gy < height; gy += gridCell) {
        ctx.moveTo(0, gy + 0.5);
        ctx.lineTo(width, gy + 0.5);
      }
      ctx.stroke();

      // React to AI completion, attachments, and user typing
      if ((prevWorking && !working) || msgCount > prevMsgCount) {
        const celebrator = agents[Math.floor(Math.random() * agents.length)];
        celebrator.behavior = "celebrate";
        celebrator.hopV = -4.8;
        celebrator.speech = CELEBRATE_LINES[Math.floor(Math.random() * CELEBRATE_LINES.length)];
        celebrator.speechUntil = t + 2000;
        celebrator.nextSwitchAt = t + 2400;
        spawnBurst(celebrator.x, celebrator.y - 0.04, VARIANT_BODY[celebrator.variant].led, "*");
      }
      if (!prevAttachments && attached) {
        agents[1].behavior = "scan";
        agents[1].outfit = "deerstalker";
        agents[1].speech = "ooh files!";
        agents[1].speechUntil = t + 1800;
      }
      if (!prevTyping && typing) {
        agents[1].speech = WATCH_LINES[Math.floor(Math.random() * WATCH_LINES.length)];
        agents[1].speechUntil = t + 1400;
      }
      prevWorking = working;
      prevMsgCount = msgCount;
      prevAttachments = attached;

      const px = width < 640 ? 5.0 : 6.6;

      for (let idx = 0; idx < agents.length; idx++) {
        const ag = agents[idx];
        if (inChat && width < 900 && idx === 0) continue;
        if (!inChat && idx > 0 && width < 680) continue;

        ag.hopY += ag.hopV;
        ag.hopV += 0.34;
        if (ag.hopY > 0) {
          ag.hopY = 0;
          ag.hopV = 0;
        }

        if (t > ag.nextSwitchAt) {
          if (ag.behavior === "explore") {
            ag.foundItem = TREASURES[Math.floor(Math.random() * TREASURES.length)];
            ag.behavior = "share";
            ag.targetX = inChat ? (ag.x < 0.5 ? 0.09 : 0.91) : idx === 1 ? 0.32 : idx === 2 ? 0.68 : 0.5;
            ag.targetY = inChat ? 0.35 + Math.random() * 0.35 : 0.38;
            ag.dir = ag.targetX >= ag.x ? 1 : -1;
            ag.speech = `found ${ag.foundItem}!`;
            ag.speechUntil = t + 2500;
            ag.nextSwitchAt = t + 3000;
          } else {
            const pool: MascotBehavior[] = [
              "walk",
              "coding",
              "explore",
              "play",
              "sleep",
              "shout",
              "cook",
              "wave",
              "dance",
              "peek",
              "sit_bar",
            ];
            const next = pool[Math.floor(Math.random() * pool.length)];
            ag.behavior = next;
            ag.foundItem = null;
            ag.nextSwitchAt = t + 2600 + Math.random() * 2800;

            // Occasional random dress-up change!
            if (Math.random() < 0.25) {
              ag.outfit = OUTFIT_POOL[Math.floor(Math.random() * OUTFIT_POOL.length)];
            }

            if (next === "sit_bar" && barTopNorm !== null) {
              // Sit right on top of the chat bar!
              const sitOffsetPx = (px * 5 * ag.scale) / height;
              ag.targetY = Math.max(0.15, barTopNorm - sitOffsetPx);
              ag.targetX = inChat
                ? (idx % 2 === 1 ? barLeftNorm + 0.04 : barRightNorm - 0.04)
                : barLeftNorm + 0.12 + Math.random() * (barRightNorm - barLeftNorm - 0.24);
              ag.dir = ag.targetX < 0.5 ? 1 : -1;
            } else if (inChat) {
              const onLeft = idx % 2 === 1;
              ag.targetX = onLeft ? 0.04 + Math.random() * 0.06 : 0.9 + Math.random() * 0.06;
              ag.targetY = 0.14 + Math.random() * 0.72;
              ag.dir = onLeft ? 1 : -1;
            } else if (next === "explore" || next === "peek") {
              const corner = pickCornerTarget(idx);
              ag.targetX = corner.x;
              ag.targetY = corner.y;
              ag.dir = corner.x < 0.5 ? 1 : -1;
              if (next === "peek") {
                ag.speech = "peek!";
                ag.speechUntil = t + 1300;
              }
            } else if (next === "walk") {
              const rx = 0.08 + Math.random() * 0.84;
              const ry = rx > 0.25 && rx < 0.75 ? 0.14 + Math.random() * 0.44 : 0.14 + Math.random() * 0.72;
              ag.targetX = rx;
              ag.targetY = ry;
              ag.dir = rx >= ag.x ? 1 : -1;
            } else if (next === "shout") {
              const peer = agents[(idx + 1) % agents.length];
              ag.dir = peer.x >= ag.x ? 1 : -1;
              ag.speech = SHOUT_LINES[Math.floor(Math.random() * SHOUT_LINES.length)];
              ag.speechUntil = t + 1800;
              peer.speech = "?";
              peer.speechUntil = t + 1400;
              peer.dir = ag.x >= peer.x ? 1 : -1;
            } else if ((next === "play" || next === "dance") && ag.hopY === 0) {
              ag.hopV = -3.2;
            }
          }
        }

        const ease =
          ag.behavior === "walk" || ag.behavior === "explore" || ag.behavior === "share" || ag.behavior === "peek" || ag.behavior === "sit_bar"
            ? 0.022
            : 0.012;
        let tx = ag.targetX;
        let ty = ag.targetY;
        if (inChat && ag.behavior !== "sit_bar") {
          tx = ag.x < 0.5 ? Math.min(tx, 0.11) : Math.max(tx, 0.89);
        } else if (!inChat && idx === 0 && !typing && ag.behavior === "coding") {
          tx = 0.5 + (pointerX - 0.5) * 0.05;
        } else if (!inChat && idx === 0 && typing && ag.behavior !== "sit_bar") {
          ty = Math.min(ty, 0.29);
        }

        ag.x += (tx - ag.x) * ease;
        ag.y += (ty - ag.y) * ease;

        let effectiveBehavior: MascotBehavior = ag.behavior;
        if (idx === 0) {
          if (working) effectiveBehavior = "cook";
          else if (attached || eff === "high") effectiveBehavior = "scan";
          else if (typing && effectiveBehavior !== "share" && effectiveBehavior !== "celebrate" && effectiveBehavior !== "sit_bar") {
            effectiveBehavior = "wave";
          }
        } else if (working && idx === 1) {
          effectiveBehavior = "wait_output";
        }

        const isMoving = Math.abs(tx - ag.x) > 0.02 || effectiveBehavior === "walk" || effectiveBehavior === "explore";
        const stride = Math.floor(t / 200) % 2 === 0 ? NORI_WALK_A : NORI_WALK_B;
        const autoBlink = Math.floor(t / 2600 + idx) % 4 === 0 && (t % 2600) < 220;
        const playBounce = effectiveBehavior === "play" ? -Math.abs(Math.sin(t * 0.008 + ag.phase)) * 11 : 0;
        const danceTilt = effectiveBehavior === "dance" ? Math.sin(t * 0.011 + ag.phase) * 0.14 : 0;
        const danceBounce = effectiveBehavior === "dance" ? -Math.abs(Math.sin(t * 0.011 + ag.phase)) * 5 : 0;

        const suppressCustomOutfit = effectiveBehavior === "cook" || effectiveBehavior === "scan";

        const sprite =
          effectiveBehavior === "cook"
            ? NORI_COOK
            : effectiveBehavior === "scan"
              ? NORI_SCAN
              : effectiveBehavior === "share" || effectiveBehavior === "celebrate"
                ? NORI_SHARE
                : effectiveBehavior === "shout"
                  ? NORI_SHOUT
                  : isMoving
                    ? stride
                    : effectiveBehavior === "sit_bar" || effectiveBehavior === "wait_output"
                      ? NORI_SIT
                      : effectiveBehavior === "wave" || effectiveBehavior === "play" || effectiveBehavior === "dance"
                        ? NORI_WAVE
                        : effectiveBehavior === "sleep" || effectiveBehavior === "blink" || autoBlink
                          ? NORI_BLINK
                          : NORI_CODING;

        const cx = ag.x * width;
        const cy = ag.y * height;
        const effectiveAlpha = inChat ? ag.alpha * 0.65 : ag.alpha;
        const effectiveScale = inChat ? ag.scale * 0.78 : ag.scale;

        drawNori(
          sprite,
          cx,
          cy,
          px,
          t,
          ag,
          playBounce + danceBounce,
          danceTilt,
          effectiveAlpha,
          effectiveScale,
          suppressCustomOutfit,
        );

        ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "center";

        if (effectiveBehavior === "wait_output") {
          const dots = ".".repeat((Math.floor(t / 350) % 3) + 1);
          ctx.fillStyle = isDark ? "#bef264" : "#11664a";
          ctx.globalAlpha = 0.85;
          ctx.fillText(dots, cx, cy - px * 8);
        } else if (effectiveBehavior === "sleep") {
          const cycle = (t * 0.0009 + ag.phase) % 1;
          ctx.fillStyle = isDark ? "#a1a1aa" : "#71717a";
          ctx.globalAlpha = (1 - cycle) * (inChat ? 0.5 : 0.75);
          ctx.fillText(cycle > 0.5 ? "Z" : "z", cx + px * 6, cy - px * 6 - cycle * 20);
        } else if (effectiveBehavior === "cook") {
          for (let i = 0; i < 3; i++) {
            const cycle = (t * 0.0018 + i * 0.33) % 1;
            ctx.fillStyle = i % 2 === 0 ? "#facc15" : "#fb923c";
            ctx.globalAlpha = (1 - cycle) * (inChat ? 0.65 : 0.9);
            ctx.fillText(i % 2 === 0 ? "*" : "+", cx + px * 6 + Math.sin(cycle * 6 + i) * 7, cy - px * 2 - cycle * 28);
          }
        } else if (effectiveBehavior === "coding") {
          const cycle = (t * 0.001 + ag.phase) % 1;
          ctx.fillStyle = isDark ? "#34d399" : "#11664a";
          ctx.globalAlpha = (1 - cycle) * (inChat ? 0.45 : 0.65);
          ctx.fillText("</>", cx + px * 8, cy - px * 3 - cycle * 16);
        } else if (effectiveBehavior === "dance") {
          const cycle = (t * 0.0014 + ag.phase) % 1;
          ctx.fillStyle = VARIANT_BODY[ag.variant].led;
          ctx.globalAlpha = (1 - cycle) * (inChat ? 0.6 : 0.85);
          ctx.fillText("♪", cx + Math.sin(cycle * 5) * 10, cy - px * 7 - cycle * 18);
        } else if (effectiveBehavior === "play") {
          const ballY = cy - px * 8 - Math.abs(Math.cos(t * 0.008 + ag.phase)) * 15;
          ctx.fillStyle = "#facc15";
          ctx.globalAlpha = inChat ? 0.65 : 0.9;
          ctx.fillText("●", cx + Math.sin(t * 0.006) * 12, ballY);
        } else if (effectiveBehavior === "explore") {
          const mood = moodRef.current;
          ctx.fillStyle = mood === "sleepy" ? (isDark ? "#94a3b8" : "#64748b") : mood === "sparkle" ? (isDark ? "#fbbf24" : "#d97706") : (isDark ? "#60a5fa" : "#2563eb");
          ctx.globalAlpha = inChat ? 0.55 : 0.8;
          ctx.fillText(bubbleRef.current || "✦", cx, cy - px * 8);
        } else if (effectiveBehavior === "scan") {
          const sweep = (t * 0.0013 + ag.phase) % 1;
          ctx.strokeStyle = isDark ? "rgba(56,189,248,0.45)" : "rgba(37,99,235,0.35)";
          ctx.lineWidth = 1.2;
          ctx.globalAlpha = (1 - sweep) * (inChat ? 0.6 : 1);
          ctx.beginPath();
          ctx.arc(cx + px * 6 * ag.dir, cy, 10 + sweep * 34, -0.5, 0.5);
          ctx.stroke();
        }

        if (ag.speech && t < ag.speechUntil) {
          const label = ag.speech;
          const bw = label.length * 6.8 + 14;
          const bx = Math.max(bw / 2 + 8, Math.min(width - bw / 2 - 8, cx));
          const by = Math.max(20, cy - px * 10 + ag.hopY);
          ctx.globalAlpha = inChat ? 0.85 : 0.95;
          ctx.fillStyle = isDark ? "#1f2024" : "#faf8f4";
          ctx.strokeStyle = isDark ? "rgba(255,255,255,0.18)" : "rgba(28,27,24,0.2)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(bx - bw / 2, by - 10, bw, 18, 9);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isDark ? "#faf8f4" : "#1c1b18";
          ctx.fillText(label, bx, by);
        }
        ctx.globalAlpha = 1;
      }

      ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.x += b.vx;
        b.y += b.vy;
        b.life -= 0.024;
        if (b.life <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        ctx.fillStyle = b.color;
        ctx.globalAlpha = b.life;
        ctx.fillText(b.char, b.x * width, b.y * height);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      ro?.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
