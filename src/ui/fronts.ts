// Live war fronts on the map: occupied zones sized by real land area, a jagged burning front line
// that creeps as control changes, chevrons showing who is advancing, and a progress label.
import { TERRITORIES } from '../engine/geo';
import { G, N } from '../engine/query';
import { clamp } from '../engine/util';
import type { WorldMap } from './map';

interface Shape { path: Path2D; pts: [number, number][]; bbox: [number, number, number, number] }
interface Axis { ux: number; uy: number; proj: number[]; vmin: number; vmax: number } // proj sorted ascending along u
interface Zone { key: string; occupier: string; victim: string; frac: number; war: boolean; momentum: number; mine: boolean; seed: number }

const MOMENTUM_DAYS = 30;

export class FrontLayer {
  map: WorldMap;
  shapes = new Map<string, Shape>();
  axes = new Map<string, Axis>();
  disp = new Map<string, number>(); // smoothed displayed fraction per zone
  hist = new Map<string, number[]>(); // daily control history per zone
  lastDay = -1;
  lastT = 0;
  patterns = new Map<string, CanvasPattern>();
  probe = document.createElement('canvas').getContext('2d')!;
  pending: (() => void)[] = []; // front labels, drawn after country names so they stay on top

  constructor(map: WorldMap) { this.map = map; }

  /** Largest territory still owned by a nation: the land a front is drawn across. */
  private mainTerritory(code: string) {
    let best: (typeof TERRITORIES)[number] | null = null;
    for (const t of TERRITORIES) if (G.owner[t.key] === code && (!best || t.area > best.area)) best = t;
    return best;
  }

  private shape(key: string): Shape | null {
    let s = this.shapes.get(key);
    if (s) return s;
    const el = this.map.paths.get(key);
    const d = el?.getAttribute('d');
    if (!el || !d) return null;
    const bb = el.getBBox();
    const path = new Path2D(d);
    // grid-sample interior points once so occupied area matches real land area, not bounding-box width
    const probe = document.createElement('canvas').getContext('2d')!;
    const pts: [number, number][] = [];
    const N_ = 56;
    for (let i = 0; i < N_; i++) for (let j = 0; j < N_; j++) {
      const x = bb.x + ((i + 0.5) / N_) * bb.width, y = bb.y + ((j + 0.5) / N_) * bb.height;
      if (probe.isPointInPath(path, x, y)) pts.push([x, y]);
    }
    if (!pts.length) pts.push([bb.x + bb.width / 2, bb.y + bb.height / 2]);
    s = { path, pts, bbox: [bb.x, bb.y, bb.width, bb.height] };
    this.shapes.set(key, s);
    return s;
  }

  private axis(victimKey: string, occupier: string, sh: Shape): Axis {
    const k = victimKey + '>' + occupier;
    let a = this.axes.get(k);
    if (a) return a;
    const [bx, by, bw, bh] = sh.bbox;
    const cx = bx + bw / 2, cy = by + bh / 2;
    const [ox, oy] = this.map.P(this.map.centroidOf(occupier));
    let ux = ox - cx, uy = oy - cy;
    const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L;
    const proj = sh.pts.map(([x, y]) => x * ux + y * uy).sort((p, q) => p - q);
    const vs = sh.pts.map(([x, y]) => -x * uy + y * ux);
    a = { ux, uy, proj, vmin: Math.min(...vs), vmax: Math.max(...vs) };
    this.axes.set(k, a);
    return a;
  }

  private hatch(c: CanvasRenderingContext2D, color: string) {
    let p = this.patterns.get(color);
    if (p) return p;
    const cv = document.createElement('canvas'); cv.width = cv.height = 10;
    const x = cv.getContext('2d')!;
    x.strokeStyle = color; x.lineWidth = 3; x.globalAlpha = 0.9;
    x.beginPath(); x.moveTo(-2, 12); x.lineTo(12, -2); x.moveTo(-2, 2); x.lineTo(2, -2); x.moveTo(8, 12); x.lineTo(12, 8); x.stroke();
    p = c.createPattern(cv, 'repeat')!;
    this.patterns.set(color, p);
    return p;
  }

  private zones(): Zone[] {
    const out: Zone[] = [];
    for (const w of G.wars) for (const f of w.fronts) {
      const A = N(f.a), D = N(f.d);
      if (!A?.alive || !D?.alive || Math.abs(f.control) < 0.3) continue;
      const [occupier, victim] = f.control > 0 ? [f.a, f.d] : [f.d, f.a];
      const key = `${w.id}:${f.a}>${f.d}`;
      // momentum measured as the occupier's gain over the last month
      const h = this.hist.get(key) || [];
      const then = h.length ? h[0] : f.control;
      const gain = (f.control - then) * (f.control > 0 ? 1 : -1);
      out.push({ key, occupier, victim, frac: Math.abs(f.control) / 100, war: true, momentum: gain, mine: f.a === G.player || f.d === G.player, seed: hashSeed(key) });
    }
    // land ceded in past peace deals: static shading, no live front
    for (const code in G.nations) {
      const n = G.nations[code];
      if (!n.alive || !n.ceded) continue;
      for (const holder in n.ceded) {
        const pct = n.ceded[holder];
        if (pct < 0.5 || out.some(z => z.victim === code && z.occupier === holder)) continue;
        out.push({ key: `ceded:${holder}>${code}`, occupier: holder, victim: code, frac: pct / 100, war: false, momentum: 0, mine: false, seed: hashSeed(holder + code) });
      }
    }
    return out;
  }

  private sampleHistory() {
    if (G.day === this.lastDay) return;
    this.lastDay = G.day;
    const live = new Set<string>();
    for (const w of G.wars) for (const f of w.fronts) {
      const key = `${w.id}:${f.a}>${f.d}`; live.add(key);
      const h = this.hist.get(key) || [];
      h.push(f.control);
      if (h.length > MOMENTUM_DAYS) h.shift();
      this.hist.set(key, h);
    }
    for (const k of this.hist.keys()) if (!live.has(k)) { this.hist.delete(k); this.disp.delete(k); }
  }

  draw(c: CanvasRenderingContext2D, time: number, k: number) {
    if (!G) return;
    this.pending = [];
    this.sampleHistory();
    const dt = Math.min(0.1, (time - (this.lastT || time)) / 1000); this.lastT = time;
    for (const z of this.zones()) {
      const terr = this.mainTerritory(z.victim);
      if (!terr) continue;
      const sh = this.shape(terr.key);
      if (!sh) continue;
      const ax = this.axis(terr.key, z.occupier, sh);
      // smooth the displayed front toward the real one so land visibly creeps
      const prev = this.disp.get(z.key) ?? z.frac;
      const frac = prev + (z.frac - prev) * Math.min(1, dt * 2.2);
      this.disp.set(z.key, frac);
      this.drawZone(c, time, k, z, sh, ax, clamp(frac, 0, 1));
    }
  }

  private drawZone(c: CanvasRenderingContext2D, time: number, k: number, z: Zone, sh: Shape, ax: Axis, frac: number) {
    const O = N(z.occupier)!, V = N(z.victim)!;
    const n = ax.proj.length;
    // front position: the quantile that leaves `frac` of the land on the occupier's side
    const s0 = ax.proj[clamp(Math.floor((1 - frac) * (n - 1)), 0, n - 1)];
    const sMax = ax.proj[n - 1] + 50, span = ax.proj[n - 1] - ax.proj[0] || 1;
    const { ux, uy } = ax, vx = -uy, vy = ux;
    const pad = (ax.vmax - ax.vmin) * 0.15 + 2;
    const v0 = ax.vmin - pad, v1 = ax.vmax + pad;
    // jagged front line: layered sines, gently alive
    const amp = Math.min(span * 0.05, 6) * (z.war ? 1 : 0.4);
    const STEPS = 48;
    const line: [number, number][] = [];
    for (let i = 0; i <= STEPS; i++) {
      const v = v0 + ((v1 - v0) * i) / STEPS;
      const tt = v / (v1 - v0 || 1) * 6.283;
      const wob = z.war ? Math.sin(time / 1400 + i * 0.7 + z.seed) * 0.25 : 0;
      const off = amp * (Math.sin(tt * 2 + z.seed) * 0.6 + Math.sin(tt * 5.3 + z.seed * 2) * 0.3 + wob);
      const s = s0 + off;
      line.push([ux * s + vx * v, uy * s + vy * v]);
    }
    c.save();
    c.clip(sh.path);
    // occupied zone polygon: front line, then out past the occupier-side edge
    c.beginPath();
    line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineTo(ux * sMax + vx * v1, uy * sMax + vy * v1);
    c.lineTo(ux * sMax + vx * v0, uy * sMax + vy * v0);
    c.closePath();
    c.globalAlpha = z.war ? 0.6 : 0.45; c.fillStyle = O.color; c.fill();
    const pat = this.hatch(c, O.color);
    pat.setTransform(new DOMMatrix().scale(1 / k));
    c.globalAlpha = 0.35; c.fillStyle = pat; c.fill();
    c.globalAlpha = 1;
    if (z.war) {
      // scorched band just behind the front
      const g = c.createLinearGradient(ux * s0, uy * s0, ux * (s0 + span * 0.07), uy * (s0 + span * 0.07));
      g.addColorStop(0, 'rgba(255,110,40,.3)'); g.addColorStop(1, 'rgba(255,110,40,0)');
      c.fillStyle = g; c.fill();
    }
    c.restore();

    // the front line itself
    const stroke = (w: number, col: string, dash?: number[], off = 0) => {
      c.beginPath(); line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.lineWidth = w / k; c.strokeStyle = col; c.setLineDash(dash ? dash.map(d => d / k) : []); c.lineDashOffset = off / k; c.stroke();
    };
    c.save();
    c.clip(sh.path);
    if (z.war) {
      const fl = 0.75 + 0.25 * Math.sin(time / 110 + z.seed);
      stroke(14, `rgba(255,90,30,${0.22 * fl})`);
      stroke(4.5, `rgba(255,140,50,${0.95 * fl})`);
      stroke(1.6, 'rgba(255,245,210,.95)', [6, 5], -time / 40);
    } else {
      stroke(1.6, 'rgba(220,220,230,.55)', [3, 3]);
    }
    c.restore();
    c.setLineDash([]);
    if (!z.war) return;

    // chevrons: point into the victim when the occupier is advancing, back toward the occupier when pushed back
    const adv = z.momentum >= -0.05;
    const dir = adv ? -1 : 1;
    // only the stretch of the line that actually crosses the country gets chevrons and the label
    const inside = line.filter(([x, y]) => this.probe.isPointInPath(sh.path, x, y));
    const along = inside.length >= 3 ? inside : line;
    const at = (f: number) => along[clamp(Math.floor(f * (along.length - 1)), 0, along.length - 1)];
    // label sits partway along the front, away from the country's centre where its name is drawn
    const mid = at(0.3);
    const strong = Math.abs(z.momentum) > 0.6;
    const nChev = 3;
    for (let j = 0; j < 3; j++) {
      const [px, py] = at(0.2 + j * 0.3);
      for (let q = 0; q < nChev; q++) {
        const phase = ((time / (strong ? 500 : 900) + q / nChev) % 1);
        const d = (phase * 26 - 6) / k * dir;
        const cx = px + ux * d, cy = py + uy * d;
        const sz = 6.5 / k;
        c.globalAlpha = 0.3 + Math.sin(phase * Math.PI) * 0.7;
        c.lineCap = 'round'; c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(cx - ux * sz * dir + vx * sz, cy - uy * sz * dir + vy * sz);
        c.lineTo(cx, cy);
        c.lineTo(cx - ux * sz * dir - vx * sz, cy - uy * sz * dir - vy * sz);
        // dark outline under a bright core so chevrons read on any country colour
        c.strokeStyle = 'rgba(6,10,20,.9)'; c.lineWidth = 5.5 / k; c.stroke();
        c.strokeStyle = adv ? '#ffb27a' : '#8fdcff'; c.lineWidth = 2.6 / k; c.stroke();
      }
    }
    c.globalAlpha = 1; c.lineCap = 'butt';

    // progress label: who holds how much, and which way it's moving
    const screenSpan = (ax.vmax - ax.vmin) * k;
    if (!z.mine && screenSpan < 60) return;
    this.pending.push(() => {
      const pct = frac * 100;
      const arrow = Math.abs(z.momentum) < 0.05 ? '■' : adv ? '▲' : '▼';
      const mTxt = Math.abs(z.momentum) < 0.05 ? 'stalled' : `${adv ? '+' : ''}${z.momentum.toFixed(1)}%/mo`;
      const t1 = `${O.name.toUpperCase()} HOLDS ${pct.toFixed(pct < 10 ? 1 : 0)}%`;
      const fs = (13 * Math.pow(k, 0.25)) / k;
      c.font = `700 ${fs}px Rajdhani, sans-serif`;
      const w1 = c.measureText(t1).width;
      c.font = `600 ${fs * 0.9}px Rajdhani, sans-serif`;
      const w2 = c.measureText(`${arrow} ${mTxt}`).width;
      const W = Math.max(w1, w2) + 14 / k, H = fs * 2.5;
      // sit the label inside the occupied zone, clear of the country's name on the free side
      const lx = mid[0] + ux * (W * 0.5 + 8 / k), ly = mid[1] + uy * (H * 0.9 + 8 / k);
      const bx = lx - W / 2, by = ly - H / 2;
      c.fillStyle = 'rgba(6,10,20,.86)';
      c.strokeStyle = z.mine ? 'rgba(255,120,80,.9)' : 'rgba(255,160,90,.5)';
      c.lineWidth = 1 / k;
      roundRect(c, bx, by, W, H, 3 / k); c.fill(); c.stroke();
      c.fillStyle = O.color; c.fillRect(bx, by, 3 / k, H);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `700 ${fs}px Rajdhani, sans-serif`; c.fillStyle = '#f2ead8';
      c.fillText(t1, lx + 1.5 / k, by + H * 0.33);
      c.font = `600 ${fs * 0.9}px Rajdhani, sans-serif`;
      c.fillStyle = Math.abs(z.momentum) < 0.05 ? '#9aa8c0' : adv ? '#ff9a70' : '#7fd4ff';
      c.fillText(`${arrow} ${mTxt}`, lx + 1.5 / k, by + H * 0.72);
    });
  }

  drawLabels() { this.pending.forEach(f => f()); }
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function hashSeed(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (Math.abs(h) % 1000) / 100; }
