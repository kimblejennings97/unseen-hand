import { geoNaturalEarth1, geoPath, geoGraticule10, geoCircle, type GeoProjection, type GeoPath } from 'd3-geo';
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { select } from 'd3-selection';
import 'd3-transition';
import { TERRITORIES, TERR, ANTARCTICA, type Territory } from '../engine/geo';
import { G, N, getRel, hasPact, hasTrade, occupationOf, sanctions, atWar, warsOf, tradePartners, sharedBloc, enemiesOf } from '../engine/query';
import { RES_INFO, type ResKey } from '../engine/types';
import { bus, clamp, dayToDate } from '../engine/util';
import { colorScale } from './dom';
import { Fx } from './fx';

export type MapMode = 'political' | 'relations' | 'alliances' | 'economy' | 'stability' | 'resources' | 'war';
const SVGNS = 'http://www.w3.org/2000/svg';

export class WorldMap {
  root: HTMLElement;
  svg!: SVGSVGElement;
  g!: SVGGElement;
  canvas!: HTMLCanvasElement;
  ctx!: CanvasRenderingContext2D;
  proj!: GeoProjection;
  path!: GeoPath;
  t: ZoomTransform = zoomIdentity;
  zoomer!: ZoomBehavior<SVGSVGElement, unknown>;
  paths = new Map<string, SVGPathElement>();
  mode: MapMode = 'political';
  resource: ResKey = 'oil';
  selected: string | null = null;
  hovered: string | null = null;
  W = 0; H = 0; dpr = 1;
  fx: Fx;
  night!: SVGPathElement;
  occG!: SVGGElement; auraG!: SVGGElement; selG!: SVGGElement; hoverG!: SVGGElement;
  labelPts: { code: string; key: string; x: number; y: number; size: number; major: boolean }[] = [];
  centroids: Record<string, [number, number]> = {};

  constructor(root: HTMLElement) {
    this.root = root;
    this.fx = new Fx(this);
    this.build();
    window.addEventListener('resize', () => this.resize());
    bus.on('mapdirty', () => this.recolor());
    bus.on('month', () => this.recolor());
  }

  P(lonlat: [number, number]): [number, number] { return (this.proj(lonlat) as [number, number]) || [0, 0]; }

  build() {
    this.W = this.root.clientWidth; this.H = this.root.clientHeight;
    this.svg = document.createElementNS(SVGNS, 'svg') as SVGSVGElement;
    this.svg.classList.add('map-svg');
    this.root.appendChild(this.svg);
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'map-fx';
    this.root.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.proj = geoNaturalEarth1();
    this.fit();
    this.path = geoPath(this.proj);
    this.svg.innerHTML = `
      <defs>
        <radialGradient id="ocean" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#0d2140"/><stop offset=".6" stop-color="#081630"/><stop offset="1" stop-color="#040a18"/></radialGradient>
        <filter id="nightblur"><feGaussianBlur stdDeviation="14"/></filter>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <pattern id="waves" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M0 20 Q10 14 20 20 T40 20" stroke="rgba(120,190,255,.045)" fill="none"/></pattern>
      </defs>
      <rect class="ocean" width="100%" height="100%" fill="url(#ocean)"/>
      <g class="world"></g>`;
    this.g = this.svg.querySelector('.world')!;
    const sphere = { type: 'Sphere' } as any;
    this.g.innerHTML = `<path class="sphere" d="${this.path(sphere)}"/><path class="sphere-waves" d="${this.path(sphere)}" fill="url(#waves)"/><path class="graticule" d="${this.path(geoGraticule10())}"/>`;
    if (ANTARCTICA) this.g.insertAdjacentHTML('beforeend', `<path class="antarctica" d="${this.path(ANTARCTICA as any)}"/>`);
    const cg = document.createElementNS(SVGNS, 'g'); cg.classList.add('countries'); this.g.appendChild(cg);
    TERRITORIES.forEach(t => {
      const p = document.createElementNS(SVGNS, 'path') as SVGPathElement;
      p.setAttribute('d', this.path(t.feature as any) || '');
      p.dataset.key = t.key;
      p.classList.add('country');
      cg.appendChild(p);
      this.paths.set(t.key, p);
    });
    const mk = (cls: string) => { const e = document.createElementNS(SVGNS, 'g') as SVGGElement; e.classList.add(cls); this.g.appendChild(e); return e; };
    this.occG = mk('occ'); this.auraG = mk('aura'); this.hoverG = mk('hoverg'); this.selG = mk('sel');
    this.night = document.createElementNS(SVGNS, 'path') as SVGPathElement;
    this.night.classList.add('night');
    this.g.appendChild(this.night);
    // interactions
    cg.addEventListener('mousemove', e => {
      const k = (e.target as SVGElement).dataset?.key;
      if (k && k !== this.hovered) { this.hovered = k; this.drawHover(); bus.emit('hover', { code: G.owner[k], x: e.clientX, y: e.clientY }); }
      else if (k) bus.emit('hovermove', { x: e.clientX, y: e.clientY });
    });
    cg.addEventListener('mouseleave', () => { this.hovered = null; this.drawHover(); bus.emit('hover', null); });
    let downAt = [0, 0];
    this.svg.addEventListener('pointerdown', e => (downAt = [e.clientX, e.clientY]));
    cg.addEventListener('click', e => {
      if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
      const k = (e.target as SVGElement).dataset?.key;
      if (k) this.select(G.owner[k]);
    });
    cg.addEventListener('dblclick', e => { const k = (e.target as SVGElement).dataset?.key; if (k) this.focusNation(G.owner[k]); });
    this.zoomer = zoom<SVGSVGElement, unknown>().scaleExtent([1, 14]).translateExtent([[-this.W * 0.1, -this.H * 0.1], [this.W * 1.1, this.H * 1.1]])
      .filter((e: any) => !e.ctrlKey && !e.button && e.type !== 'dblclick')
      .on('zoom', (e: any) => {
        this.t = e.transform;
        this.g.setAttribute('transform', e.transform.toString());
        this.svg.style.setProperty('--k', String(e.transform.k));
        this.root.classList.toggle('zoomed', e.transform.k > 2.5);
      });
    select(this.svg).call(this.zoomer as any).on('dblclick.zoom', null);
    this.computeLabels();
    this.resize();
    this.updateNight();
    setInterval(() => this.updateNight(), 400);
    this.loop();
  }

  fit() {
    this.proj.fitExtent([[10, 30], [this.W - 10, this.H - 30]], { type: 'Sphere' } as any);
  }

  resize() {
    this.W = this.root.clientWidth; this.H = this.root.clientHeight;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.W * this.dpr; this.canvas.height = this.H * this.dpr;
    this.canvas.style.width = this.W + 'px'; this.canvas.style.height = this.H + 'px';
    this.svg.setAttribute('width', String(this.W)); this.svg.setAttribute('height', String(this.H));
  }

  computeLabels() {
    this.labelPts = [];
    const best: Record<string, Territory> = {};
    TERRITORIES.forEach(t => { const o = t.homeOf; if (!best[o] || t.area > best[o].area) best[o] = t; });
    for (const code in best) {
      const t = best[code];
      const [x, y] = this.P(t.centroid);
      this.centroids[code] = t.centroid;
      const n = G?.nations[code];
      this.labelPts.push({ code, key: t.key, x, y, size: clamp(Math.sqrt(t.area) * 60, 5, 17), major: !!n?.major });
    }
  }
  centroidOf(code: string): [number, number] {
    // largest owned territory
    let best: Territory | null = null;
    for (const t of TERRITORIES) if (G.owner[t.key] === code && (!best || t.area > best.area)) best = t;
    return best ? best.centroid : N(code)?.cap || [0, 0];
  }

  colorFor(code: string): string {
    const n = N(code);
    if (!n) return '#333';
    const p = G.player;
    switch (this.mode) {
      case 'political': {
        if (n.overlord && N(n.overlord)) return mix(N(n.overlord).color, '#2a3446', 0.45);
        return n.major ? n.color : n.color;
      }
      case 'relations': return code === p ? '#e8c372' : colorScale(getRel(p, code));
      case 'alliances': {
        if (code === p) return '#e8c372';
        if (atWar(p, code)) return '#e04040';
        if (n.overlord === p) return '#c8a84a';
        if (hasPact(p, code)) return '#3d7bdc';
        if (sharedBloc(p, code).length) return '#4a8ab0';
        if (sanctions(p, code) || sanctions(code, p)) return '#c86a30';
        if (hasTrade(p, code)) return '#3aa08a';
        return '#2c3646';
      }
      case 'economy': return heat(clamp((n.growth + 2) / 9, 0, 1));
      case 'stability': return heat(n.stability / 100);
      case 'resources': {
        const v = n.res[this.resource];
        return v <= 0 ? '#1e2634' : mix(RES_INFO[this.resource].color, '#1e2634', clamp(1 - v / 70, 0, 0.92));
      }
      case 'war': {
        if (!warsOf(code).length) return '#232b38';
        const pw = warsOf(p);
        if (code === p) return '#e8c372';
        if (pw.some(w => (w.sideA.includes(p) && w.sideB.includes(code)) || (w.sideB.includes(p) && w.sideA.includes(code)))) return '#e04040';
        if (pw.some(w => (w.sideA.includes(p) && w.sideA.includes(code)) || (w.sideB.includes(p) && w.sideB.includes(code)))) return '#3d7bdc';
        return '#a0503a';
      }
    }
  }

  recolor() {
    if (!G) return;
    this.paths.forEach((p, k) => {
      const o = G.owner[k];
      const c = this.colorFor(o);
      if (p.dataset.fill !== c) { p.style.fill = c; p.dataset.fill = c; }
      p.classList.toggle('minor', !N(o)?.major);
      p.classList.toggle('player', o === G.player);
    });
    this.drawAura();
    this.drawOccupation();
    this.drawSel();
  }

  territoriesOf(code: string) { return TERRITORIES.filter(t => G.owner[t.key] === code); }

  clonePaths(target: SVGGElement, code: string, cls: string) {
    target.innerHTML = '';
    if (!code) return;
    this.territoriesOf(code).forEach(t => {
      const src = this.paths.get(t.key)!;
      const c = src.cloneNode() as SVGPathElement;
      c.removeAttribute('style'); c.setAttribute('class', cls);
      target.appendChild(c);
    });
  }
  drawAura() { this.clonePaths(this.auraG, G.player, 'aura-path'); }
  drawSel() { this.clonePaths(this.selG, this.selected && this.selected !== G.player ? this.selected : '', 'sel-path'); }
  drawHover() { this.clonePaths(this.hoverG, this.hovered ? G.owner[this.hovered] : '', 'hover-path'); }

  drawOccupation() {
    const defs = this.svg.querySelector('defs')!;
    this.occG.innerHTML = '';
    const done = new Set<string>();
    for (const code in G.nations) {
      const n = G.nations[code];
      if (!n.alive) continue;
      // collect who holds this nation's land
      const holders: Record<string, number> = { ...n.ceded };
      for (const w of G.wars) for (const f of w.fronts) {
        if (f.d === code && f.control > 0.5) holders[f.a] = (holders[f.a] || 0) + f.control;
        if (f.a === code && f.control < -0.5) holders[f.d] = (holders[f.d] || 0) - f.control;
      }
      const entries = Object.entries(holders).filter(([, v]) => v > 0.5);
      if (!entries.length) continue;
      let main: Territory | null = null;
      for (const t of TERRITORIES) if (G.owner[t.key] === code && (!main || t.area > main.area)) main = t;
      if (!main || done.has(main.key)) continue;
      done.add(main.key);
      const src = this.paths.get(main.key)!;
      const bb = src.getBBox();
      const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2, R = Math.hypot(bb.width, bb.height) / 2;
      const clipId = 'clip-' + main.key.replace(/[^\w]/g, '');
      if (!defs.querySelector('#' + clipId)) {
        const cp = document.createElementNS(SVGNS, 'clipPath'); cp.id = clipId;
        cp.appendChild(src.cloneNode());
        defs.appendChild(cp);
      }
      let offset = 0;
      entries.sort((a, b) => b[1] - a[1]).forEach(([holder, pct]) => {
        const H = N(holder); if (!H) return;
        const hc = this.centroidOf(holder);
        const [hx, hy] = this.P(hc);
        const ang = Math.atan2(hy - cy, hx - cx) * 180 / Math.PI;
        const pid = 'hatch-' + holder;
        if (!defs.querySelector('#' + pid)) {
          defs.insertAdjacentHTML('beforeend', `<pattern id="${pid}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="${H.color}" opacity=".35"/><line x1="0" y1="0" x2="0" y2="5" stroke="${H.color}" stroke-width="2.6"/></pattern>`);
        }
        const frac = clamp(pct / 100, 0, 1);
        const x0 = R - 2 * R * clamp(offset + frac, 0, 1), x1 = R - 2 * R * offset;
        offset += frac;
        const war = !n.ceded[holder] || pct > (n.ceded[holder] || 0) + 0.5;
        this.occG.insertAdjacentHTML('beforeend', `<g clip-path="url(#${clipId})"><g transform="translate(${cx},${cy}) rotate(${ang})">
          <rect x="${x0}" y="${-R * 1.5}" width="${x1 - x0 + R * 0.05}" height="${R * 3}" fill="url(#${pid})"/>
          ${war ? `<line class="frontline" x1="${x0}" y1="${-R * 1.5}" x2="${x0}" y2="${R * 1.5}"/>` : ''}
        </g></g>`);
      });
    }
  }

  select(code: string | null) {
    this.selected = code;
    this.drawSel();
    bus.emit('select', code);
  }

  focusNation(code: string, ms = 1200, k?: number) {
    const ts = this.territoriesOf(code);
    if (!ts.length) return;
    let main = ts[0];
    ts.forEach(t => { if (t.area > main.area) main = t; });
    const [[x0, y0], [x1, y1]] = this.path.bounds(main.feature as any);
    const scale = k ?? clamp(0.5 / Math.max((x1 - x0) / this.W, (y1 - y0) / this.H), 1, 8);
    const tr = zoomIdentity.translate(this.W / 2, this.H / 2).scale(scale).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    (select(this.svg) as any).transition().duration(ms).call(this.zoomer.transform, tr);
  }
  zoomBy(f: number) { (select(this.svg) as any).transition().duration(350).call(this.zoomer.scaleBy, f); }
  resetZoom() { (select(this.svg) as any).transition().duration(900).call(this.zoomer.transform, zoomIdentity); }

  updateNight() {
    const now = performance.now() / 1000;
    const doy = G ? dayToDate(G.day) : { m: 5, d: 1 };
    const dayOfYear = (doy as any).m * 30.4 + (doy as any).d;
    const dec = 23.44 * Math.sin((2 * Math.PI * (dayOfYear - 81)) / 365);
    const sunLon = 180 - ((now * 4) % 360);
    const anti: [number, number] = [sunLon + 180 > 180 ? sunLon - 180 : sunLon + 180, -dec];
    this.night.setAttribute('d', this.path(geoCircle().center(anti).radius(90)() as any) || '');
  }

  loop() {
    const frame = (time: number) => {
      requestAnimationFrame(frame);
      const c = this.ctx, t = this.t, d = this.dpr;
      c.setTransform(d, 0, 0, d, 0, 0);
      c.clearRect(0, 0, this.W, this.H);
      c.setTransform(d * t.k, 0, 0, d * t.k, d * t.x, d * t.y);
      if (G) {
        this.fx.drawWorld(c, time, t.k);
        this.drawLabels(c, t.k);
      }
      c.setTransform(d, 0, 0, d, 0, 0);
      this.fx.drawScreen(c, time);
    };
    requestAnimationFrame(frame);
  }

  drawLabels(c: CanvasRenderingContext2D, k: number) {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const l of this.labelPts) {
      const n = N(l.code);
      if (!n) continue;
      if (G.owner[l.key] !== l.code) continue; // annexed
      if (!n.alive) continue;
      const screenSize = l.size * Math.pow(k, 0.55);
      if (!l.major && k < 3.2) continue;
      if (screenSize < 7.5) continue;
      const fs = screenSize / k;
      const isP = l.code === G.player;
      c.font = `${isP ? 700 : 600} ${fs}px Rajdhani, sans-serif`;
      c.lineWidth = 2.6 / k;
      c.strokeStyle = 'rgba(4,8,18,.85)';
      const txt = (l.major ? n.name : n.name).toUpperCase();
      c.strokeText(txt, l.x, l.y);
      c.fillStyle = isP ? '#ffe6a8' : l.major ? 'rgba(235,242,255,.92)' : 'rgba(200,210,225,.7)';
      c.fillText(txt, l.x, l.y);
    }
  }
}

export function mix(a: string, b: string, t: number) {
  const pa = parse(a), pb = parse(b);
  return `rgb(${Math.round(pa[0] * (1 - t) + pb[0] * t)},${Math.round(pa[1] * (1 - t) + pb[1] * t)},${Math.round(pa[2] * (1 - t) + pb[2] * t)})`;
}
function parse(c: string): [number, number, number] {
  if (c.startsWith('#')) { const h = c.length === 4 ? c.slice(1).split('').map(x => x + x).join('') : c.slice(1); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  if (c.startsWith('hsl')) {
    const [h, s, l] = c.match(/[\d.]+/g)!.map(Number);
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }
  const m = c.match(/\d+/g)!.map(Number); return [m[0], m[1], m[2]];
}
function heat(t: number) {
  // red → amber → green
  const stops = [[200, 60, 60], [220, 170, 60], [70, 190, 110]];
  const i = t < 0.5 ? 0 : 1, k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const a = stops[i], b = stops[i + 1];
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)})`;
}
export { tradePartners, enemiesOf, occupationOf, TERR };
