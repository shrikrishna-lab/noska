import type { GraphEdgeModel, GraphForceSettings, GraphNodeModel } from "./graphModel";

export interface SimNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx: number | null;
  fy: number | null;
}

export class SpatialForceSimulation {
  private nodeMap = new Map<string, SimNode>();
  private nodes: SimNode[] = [];
  private links: Array<{ source: SimNode; target: SimNode; weight: number }> = [];
  private forces: GraphForceSettings;
  private alpha = 0;
  private readonly alphaMin = 0.004;
  private readonly alphaDecay = 0.965;
  private readonly velocityDecay = 0.82;
  private centerX = 0;
  private centerY = 0;

  constructor(forces: GraphForceSettings, centerX = 0, centerY = 0) {
    this.forces = { ...forces };
    this.centerX = centerX;
    this.centerY = centerY;
  }

  public setForces(forces: GraphForceSettings): void {
    this.forces = { ...forces };
    this.reheat(0.45);
  }

  public setCenter(cx: number, cy: number): void {
    this.centerX = cx;
    this.centerY = cy;
  }

  public isActive(): boolean {
    return this.alpha >= this.alphaMin;
  }

  public reheat(level = 0.65): void {
    this.alpha = Math.max(this.alpha, level);
  }

  public stop(): void {
    this.alpha = 0;
  }

  public getPositions(): Record<string, { x: number; y: number }> {
    const out: Record<string, { x: number; y: number }> = {};
    for (const n of this.nodes) {
      out[n.id] = { x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10 };
    }
    return out;
  }

  public getNode(id: string): SimNode | undefined {
    return this.nodeMap.get(id);
  }

  public getNodes(): readonly SimNode[] {
    return this.nodes;
  }

  public pin(id: string, x: number, y: number): void {
    const n = this.nodeMap.get(id);
    if (!n) return;
    n.fx = x;
    n.fy = y;
    n.x = x;
    n.y = y;
    n.vx = 0;
    n.vy = 0;
    this.reheat(0.35);
  }

  public unpin(id: string): void {
    const n = this.nodeMap.get(id);
    if (!n) return;
    n.fx = null;
    n.fy = null;
    this.reheat(0.25);
  }

  public resetPositions(): void {
    const count = this.nodes.length;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const n = this.nodes[i];
      const r = 24 * Math.sqrt(i + 1);
      const a = i * golden;
      n.x = this.centerX + r * Math.cos(a);
      n.y = this.centerY + r * Math.sin(a);
      n.vx = 0;
      n.vy = 0;
      n.fx = null;
      n.fy = null;
    }
    this.reheat(1.0);
  }

  /**
   * Syncs simulation nodes & edges with graph model.
   * New nodes spawn at their connected neighbors' centroid (or golden spiral if orphan).
   */
  public syncGraph(
    graphNodes: GraphNodeModel[],
    graphEdges: GraphEdgeModel[],
    savedPositions: Record<string, { x: number; y: number }> = {}
  ): void {
    const nextMap = new Map<string, SimNode>();
    const nextNodes: SimNode[] = [];
    let addedNew = false;

    // Build adjacency for neighbor-centroid spawn
    const adj = new Map<string, string[]>();
    for (const e of graphEdges) {
      if (e.type === "suggested") continue;
      const la = adj.get(e.source) ?? [];
      la.push(e.target);
      adj.set(e.source, la);
      const lb = adj.get(e.target) ?? [];
      lb.push(e.source);
      adj.set(e.target, lb);
    }

    const golden = Math.PI * (3 - Math.sqrt(5));
    let spawnIdx = 0;

    for (const gn of graphNodes) {
      const existing = this.nodeMap.get(gn.id);
      if (existing) {
        nextMap.set(gn.id, existing);
        nextNodes.push(existing);
        continue;
      }

      const saved = savedPositions[gn.id];
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
        const sn: SimNode = { id: gn.id, x: saved.x, y: saved.y, vx: 0, vy: 0, fx: null, fy: null };
        nextMap.set(gn.id, sn);
        nextNodes.push(sn);
        continue;
      }

      // Spawn at neighbors' centroid if any neighbor already has a position
      addedNew = true;
      let sx = 0;
      let sy = 0;
      let nCount = 0;
      for (const nbId of adj.get(gn.id) ?? []) {
        const nb = this.nodeMap.get(nbId) ?? nextMap.get(nbId);
        if (nb) {
          sx += nb.x;
          sy += nb.y;
          nCount++;
        }
      }

      let x: number;
      let y: number;
      if (nCount > 0) {
        const jitterA = (spawnIdx * 2.39996) % (Math.PI * 2);
        x = sx / nCount + Math.cos(jitterA) * 32;
        y = sy / nCount + Math.sin(jitterA) * 32;
      } else {
        const r = 28 * Math.sqrt(spawnIdx + 1);
        const a = spawnIdx * golden;
        x = this.centerX + r * Math.cos(a);
        y = this.centerY + r * Math.sin(a);
      }
      spawnIdx++;

      const sn: SimNode = { id: gn.id, x, y, vx: 0, vy: 0, fx: null, fy: null };
      nextMap.set(gn.id, sn);
      nextNodes.push(sn);
    }

    this.nodeMap = nextMap;
    this.nodes = nextNodes;

    const nextLinks: Array<{ source: SimNode; target: SimNode; weight: number }> = [];
    for (const e of graphEdges) {
      if (e.type === "suggested") continue;
      const s = nextMap.get(e.source);
      const t = nextMap.get(e.target);
      if (s && t) nextLinks.push({ source: s, target: t, weight: e.weight });
    }
    this.links = nextLinks;

    if (addedNew) {
      this.reheat(0.75);
    }
  }

  /**
   * Single tick using a uniform spatial hash grid for O(n) average repulsion.
   * Stops automatically when alpha drops below alphaMin (0 CPU at rest).
   */
  public step(): boolean {
    if (this.alpha < this.alphaMin || this.nodes.length === 0) {
      this.alpha = 0;
      return false;
    }

    const nCount = this.nodes.length;
    const cellSize = Math.max(90, this.forces.linkDistance * 1.45);
    const invCell = 1 / cellSize;
    const maxRangeSq = (cellSize * 1.8) * (cellSize * 1.8);
    const repel = this.forces.repelStrength * this.alpha;

    // 1. Build spatial hash grid with cell centroids (O(n) Barnes-Hut-style hybrid)
    const grid = new Map<number, { nodes: SimNode[]; sumX: number; sumY: number }>();
    const hashCell = (cx: number, cy: number) => ((cx + 32768) << 16) ^ (cy + 32768);

    for (let i = 0; i < nCount; i++) {
      const n = this.nodes[i];
      const cx = Math.floor(n.x * invCell);
      const cy = Math.floor(n.y * invCell);
      const key = hashCell(cx, cy);
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = { nodes: [], sumX: 0, sumY: 0 };
        grid.set(key, bucket);
      }
      bucket.nodes.push(n);
      bucket.sumX += n.x;
      bucket.sumY += n.y;
    }

    // 2. Spatial-grid repulsion (exact for sparse cells, cell-centroid for dense cells -> strict O(n))
    for (let i = 0; i < nCount; i++) {
      const a = this.nodes[i];
      const cx = Math.floor(a.x * invCell);
      const cy = Math.floor(a.y * invCell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const bucket = grid.get(hashCell(cx + ox, cy + oy));
          if (!bucket) continue;
          const bNodes = bucket.nodes;
          const len = bNodes.length;
          if (len > 6 && (ox !== 0 || oy !== 0)) {
            const mx = bucket.sumX / len;
            const my = bucket.sumY / len;
            const dx = a.x - mx;
            const dy = a.y - my;
            const distSq = dx * dx + dy * dy;
            if (distSq > 16 && distSq <= maxRangeSq) {
              const dist = Math.sqrt(distSq);
              const force = (repel * len) / distSq;
              a.vx += (dx / dist) * force;
              a.vy += (dy / dist) * force;
            }
            continue;
          }
          const cap = len > 16 ? 16 : len;
          const massScale = len > 16 ? len / 16 : 1;
          for (let j = 0; j < cap; j++) {
            const b = bNodes[j];
            if (b === a) continue;
            let dx = a.x - b.x;
            let dy = a.y - b.y;
            let distSq = dx * dx + dy * dy;
            if (distSq > maxRangeSq) continue;
            if (distSq < 16) {
              dx = ((i % 7) - 3) * 0.7 || 0.5;
              dy = ((j % 7) - 3) * 0.7 || -0.5;
              distSq = 16;
            }
            const dist = Math.sqrt(distSq);
            const force = (repel * massScale) / distSq;
            a.vx += (dx / dist) * force;
            a.vy += (dy / dist) * force;
          }
        }
      }
    }

    // 3. Spring attraction along edges
    const linkStr = this.forces.linkStrength * this.alpha;
    const restLen = this.forces.linkDistance;
    for (let i = 0; i < this.links.length; i++) {
      const l = this.links[i];
      const dx = l.target.x - l.source.x;
      const dy = l.target.y - l.source.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 0.5) continue;
      const force = (dist - restLen) * linkStr * l.weight;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      l.source.vx += fx;
      l.source.vy += fy;
      l.target.vx -= fx;
      l.target.vy -= fy;
    }

    // 4. Center gravity & integration
    const centerStr = this.forces.centerStrength * this.alpha;
    const maxSpeed = 28;
    for (let i = 0; i < nCount; i++) {
      const n = this.nodes[i];
      if (n.fx !== null && n.fy !== null) {
        n.x = n.fx;
        n.y = n.fy;
        n.vx = 0;
        n.vy = 0;
        continue;
      }
      n.vx += (this.centerX - n.x) * centerStr;
      n.vy += (this.centerY - n.y) * centerStr;
      n.vx *= this.velocityDecay;
      n.vy *= this.velocityDecay;

      if (n.vx > maxSpeed) n.vx = maxSpeed;
      else if (n.vx < -maxSpeed) n.vx = -maxSpeed;
      if (n.vy > maxSpeed) n.vy = maxSpeed;
      else if (n.vy < -maxSpeed) n.vy = -maxSpeed;

      n.x += n.vx;
      n.y += n.vy;
    }

    this.alpha *= this.alphaDecay;
    return true;
  }

  /** Batch settle for headless benchmarks or initial layout. */
  public tickMany(steps = 120): void {
    this.reheat(1.0);
    for (let i = 0; i < steps; i++) {
      if (!this.step()) break;
    }
  }
}
