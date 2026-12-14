import { G, N, tradePartners, hasPact, sharedBloc } from '../engine/query';
import { bus } from '../engine/util';
import type { WorldMap } from './map';
import { sfx } from './audio';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; g?: number }
interface Effect { type: string; t0: number; dur: number; [k: string]: any }

const now = () => performance.now();

export class Fx {
  map: WorldMap;
  effects: Effect[] = [];
  particles: Particle[] = [];
  screen: Effect[] = [];
  constructor(map: WorldMap) {
    this.map = map;
    bus.on('fx', (e: any) => this.spawn(e));
  }
  P(ll: [number, number]) { return this.map.P(ll); }
  C(code: string) { return this.P(this.map.centroidOf(code)); }

  arcPoint(a: [number, number], b: [number, number], t: number, lift = 0.22): [number, number] {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const cx = mx, cy = my - d * lift;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]];
  }

  burst(x: number, y: number, n: number, colors: string[], speed = 1, size = 1.4, life = 900, g = 0) {
    if (this.particles.length > 2500) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (0.2 + Math.random()) * speed;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.5 + Math.random() * 0.5), max: life, color: colors[i % colors.length], size: size * (0.5 + Math.random()), g });
    }
  }

  spawn(e: any) {
    const t0 = now();
    switch (e.type) {
      case 'pulse': this.effects.push({ type: 'ring', t0, dur: e.big ? 2200 : 1400, at: this.P(e.at), color: e.color || '#5fd4ff', r: e.big ? 60 : 30 }); break;
      case 'war': {
        const a = this.C(e.a), d = this.C(e.d);
        this.effects.push({ type: 'ring', t0, dur: 2500, at: d, color: '#ff3030', r: 90 });
        this.effects.push({ type: 'ring', t0: t0 + 300, dur: 2500, at: d, color: '#ff6030', r: 60 });
        this.burst(d[0], d[1], 40, ['#ff4a2a', '#ffb02a', '#ffe0a0'], 0.8, 1.6, 1400);
        if (e.a === G.player || e.d === G.player) sfx.war();
        void a; break;
      }
      case 'battle': {
        if (Math.random() > 0.55) break;
        const a = this.C(e.a), d = this.C(e.d);
        const f = 0.5 + e.control / 220;
        const x = a[0] + (d[0] - a[0]) * f + (Math.random() - 0.5) * 6, y = a[1] + (d[1] - a[1]) * f + (Math.random() - 0.5) * 6;
        this.burst(x, y, 10, ['#ff6a2a', '#ffd27a', '#888'], 0.25, 0.9, 700);
        this.effects.push({ type: 'flash', t0, dur: 400, at: [x, y], color: '#ffb060', r: 4 });
        break;
      }
      case 'peace': {
        const d = this.C(e.d);
        this.effects.push({ type: 'ring', t0, dur: 2400, at: d, color: '#ffffff', r: 70 });
        this.burst(d[0], d[1], 30, ['#ffffff', '#cfe8ff'], 0.5, 1.2, 1600, -0.002);
        break;
      }
      case 'annex': {
        const d = this.C(e.d);
        this.effects.push({ type: 'ring', t0, dur: 3000, at: d, color: N(e.a)?.color || '#fff', r: 120 });
        this.burst(d[0], d[1], 60, [N(e.a)?.color || '#fff', '#fff'], 0.9, 1.5, 1800);
        break;
      }
      case 'envoy': case 'aid': {
        this.effects.push({ type: 'courier', t0, dur: 1800, a: this.P(e.from), b: this.P(e.to), color: e.type === 'aid' ? '#ffd76a' : '#ffffff' });
        break;
      }
      case 'tradeNew': case 'pact': {
        const a = this.C(e.a), b = this.C(e.b);
        this.effects.push({ type: 'beamArc', t0, dur: 2000, a, b, color: e.type === 'pact' ? '#5a9cff' : '#3fe0c0' });
        sfx.coin();
        break;
      }
      case 'air': case 'missile': {
        const n = e.type === 'air' ? 5 : 3;
        for (let i = 0; i < n; i++) this.effects.push({ type: 'missile', t0: t0 + i * 180, dur: e.type === 'air' ? 1400 : 1900, a: this.P(e.from), b: jitter(this.P(e.to), 6), color: e.type === 'air' ? '#9fd0ff' : '#ff9a4a', intercepted: e.intercepted && i % 2 === 0, lift: 0.3 });
        setTimeout(() => sfx.boom(), e.type === 'air' ? 1300 : 1800);
        break;
      }
      case 'nuke': {
        this.effects.push({ type: 'missile', t0, dur: 2600, a: this.P(e.from), b: this.P(e.to), color: '#ffffff', nuke: true, intercepted: e.intercepted, lift: 0.45 });
        setTimeout(() => { if (!e.intercepted) { sfx.nuke(); this.nukeAt(this.P(e.to)); } }, 2600);
        break;
      }
      case 'nuketest': { this.nukeAt(this.P(e.at), true); break; }
      case 'divine': {
        const p = this.P(e.at);
        this.effects.push({ type: 'beam', t0, dur: 3200, at: p, color: e.id === 'storm' || e.id === 'smite' ? '#b8c8ff' : '#ffd980' });
        this.burst(p[0], p[1], 70, ['#fff3c0', '#ffd060', '#ffffff'], 0.6, 1.3, 2200, -0.0015);
        if (e.id === 'smite' || e.id === 'storm') this.effects.push({ type: 'lightning', t0, dur: 900, at: p });
        break;
      }
      case 'disaster': {
        const p = this.P(e.at);
        const col: Record<string, string[]> = { hurricane: ['#9fd8ff', '#ffffff'], flood: ['#3a8cff', '#9fd8ff'], wildfire: ['#ff6a1a', '#ffcf4a', '#555'], drought: ['#d8a04a', '#8a6a3a'], heatwave: ['#ff4a2a', '#ffb04a'] };
        const c = col[e.kind] || ['#fff'];
        this.effects.push({ type: 'ring', t0, dur: 2600, at: p, color: c[0], r: 70 });
        if (e.kind === 'hurricane') this.effects.push({ type: 'spiral', t0, dur: 4000, at: p });
        this.burst(p[0], p[1], 50, c, 0.7, 1.4, 1800);
        break;
      }
      case 'wonder': {
        const p = this.P(e.at);
        for (let i = 0; i < 6; i++) setTimeout(() => this.burst(p[0] + (Math.random() - 0.5) * 30, p[1] - Math.random() * 20, 50, ['#ffd060', '#ff6aa0', '#6ad0ff', '#ffffff'], 0.9, 1.2, 1500, 0.0015), i * 280);
        this.effects.push({ type: 'ring', t0, dur: 2500, at: p, color: '#ffd060', r: 80 });
        break;
      }
    }
  }

  nukeAt(p: [number, number], test = false) {
    const t0 = now();
    this.effects.push({ type: 'nukeblast', t0, dur: 6000, at: p });
    this.burst(p[0], p[1], 160, ['#ffffff', '#fff0a0', '#ff9030', '#ff4020', '#555'], 1.6, 2, 3000, -0.0008);
    if (!test) {
      this.screen.push({ type: 'whiteflash', t0, dur: 1600 });
      document.body.classList.remove('shake'); void document.body.offsetWidth; document.body.classList.add('shake');
    }
  }

  drawWorld(c: CanvasRenderingContext2D, time: number, k: number) {
    const t = now();
    c.lineCap = 'round';
    // capitals of majors
    const pl = N(G.player);
    for (const code in G.nations) {
      const n = G.nations[code];
      if (!n.major || !n.alive) continue;
      const [x, y] = this.P(n.cap);
      if (code === G.player) {
        const pulse = 0.5 + 0.5 * Math.sin(time / 400);
        c.fillStyle = `rgba(255,220,130,${0.25 + pulse * 0.25})`;
        c.beginPath(); c.arc(x, y, (5 + pulse * 3) / k, 0, 7); c.fill();
        star(c, x, y, 3.6 / k, '#ffe6a0');
      } else {
        c.fillStyle = 'rgba(255,255,255,.75)';
        c.beginPath(); c.arc(x, y, 1.3 / k, 0, 7); c.fill();
      }
    }
    // trade routes of the player
    if (pl?.alive) {
      const a = this.P(pl.cap);
      tradePartners(G.player).forEach((code, i) => {
        const n = N(code); if (!n?.alive) return;
        const b = this.P(n.cap);
        c.strokeStyle = 'rgba(63,224,192,.22)'; c.lineWidth = 1.2 / k;
        c.beginPath();
        for (let s = 0; s <= 24; s++) { const p = this.arcPoint(a, b, s / 24, 0.18); s ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }
        c.stroke();
        for (let j = 0; j < 3; j++) {
          const tt = ((time / 3200 + j / 3 + i * 0.13) % 1);
          const p = this.arcPoint(a, b, tt, 0.18);
          c.fillStyle = `rgba(120,255,220,${0.9 - Math.abs(tt - 0.5)})`;
          c.beginPath(); c.arc(p[0], p[1], 1.6 / k, 0, 7); c.fill();
        }
      });
      // alliance links (subtle)
      for (const code in G.nations) {
        if (code === G.player || !G.nations[code].major || !G.nations[code].alive) continue;
        if (!hasPact(G.player, code) || sharedBloc(G.player, code, true).length) continue;
        const b = this.P(G.nations[code].cap);
        c.setLineDash([3 / k, 4 / k]); c.lineDashOffset = -time / 60 / k;
        c.strokeStyle = 'rgba(90,156,255,.35)'; c.lineWidth = 1 / k;
        c.beginPath();
        for (let s = 0; s <= 20; s++) { const p = this.arcPoint(a, b, s / 20, 0.12); s ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }
        c.stroke(); c.setLineDash([]);
      }
    }
    // war arrows
    for (const w of G.wars) for (const f of w.fronts) {
      const A = N(f.a), D = N(f.d); if (!A?.alive || !D?.alive) continue;
      const a = this.C(f.a), d = this.C(f.d);
      const mine = f.a === G.player || f.d === G.player;
      const fpos = 0.5 + f.control / 220;
      const fx = a[0] + (d[0] - a[0]) * fpos, fy = a[1] + (d[1] - a[1]) * fpos;
      // attacker arrow pushes toward defender if control>0 else reversed
      const [from, to] = f.control >= 0 ? [a, [fx, fy]] : [d, [fx, fy]];
      const col = mine ? '255,70,60' : '255,120,70';
      const grd = c.createLinearGradient(from[0], from[1], to[0], to[1]);
      grd.addColorStop(0, `rgba(${col},0)`); grd.addColorStop(1, `rgba(${col},.85)`);
      c.strokeStyle = grd; c.lineWidth = (mine ? 3.2 : 2.2) / k;
      c.setLineDash([6 / k, 5 / k]); c.lineDashOffset = -time / 30 / k;
      c.beginPath(); c.moveTo(from[0], from[1]); c.lineTo(to[0], to[1]); c.stroke(); c.setLineDash([]);
      arrowHead(c, from as any, to as any, (mine ? 7 : 5) / k, `rgba(${col},.95)`);
      // flickering front glow
      const fl = 0.6 + 0.4 * Math.sin(time / 90 + fx);
      c.fillStyle = `rgba(255,140,60,${0.35 * fl})`;
      c.beginPath(); c.arc(fx, fy, (6 + fl * 3) / k, 0, 7); c.fill();
      if (f.naval) { c.font = `${10 / k}px sans-serif`; c.fillText('⚓', fx, fy - 9 / k); }
    }
    // effects
    this.effects = this.effects.filter(e => t < e.t0 + e.dur);
    for (const e of this.effects) {
      const p = (t - e.t0) / e.dur;
      if (p < 0) continue;
      switch (e.type) {
        case 'ring': {
          for (let i = 0; i < 2; i++) {
            const q = p - i * 0.18; if (q < 0) continue;
            c.strokeStyle = hexA(e.color, (1 - q) * 0.9); c.lineWidth = (2.5 * (1 - q) + 0.5) / k;
            c.beginPath(); c.arc(e.at[0], e.at[1], (e.r * easeOut(q)) / k, 0, 7); c.stroke();
          }
          break;
        }
        case 'flash': { c.fillStyle = hexA(e.color, 1 - p); c.beginPath(); c.arc(e.at[0], e.at[1], (e.r + p * 6) / k, 0, 7); c.fill(); break; }
        case 'courier': {
          const q = easeInOut(p);
          for (let i = 0; i < 12; i++) {
            const tq = q - i * 0.015; if (tq < 0) continue;
            const pt = this.arcPoint(e.a, e.b, tq, 0.25);
            c.fillStyle = hexA(e.color, (1 - i / 12) * 0.9);
            c.beginPath(); c.arc(pt[0], pt[1], (2.4 - i * 0.15) / k, 0, 7); c.fill();
          }
          if (p > 0.97 && !e.done) { e.done = true; this.burst(e.b[0], e.b[1], 18, [e.color, '#fff'], 0.4, 1, 900); }
          break;
        }
        case 'beamArc': {
          const q = easeOut(Math.min(1, p * 1.6));
          c.strokeStyle = hexA(e.color, 1 - p * 0.7); c.lineWidth = 2.4 / k; c.shadowColor = e.color; c.shadowBlur = 12;
          c.beginPath();
          for (let s = 0; s <= 30 * q; s++) { const pt = this.arcPoint(e.a, e.b, s / 30, 0.25); s ? c.lineTo(pt[0], pt[1]) : c.moveTo(pt[0], pt[1]); }
          c.stroke(); c.shadowBlur = 0;
          break;
        }
        case 'missile': {
          const q = easeIn(Math.min(1, p / 0.92));
          const cut = e.intercepted ? 0.82 : 1;
          if (q <= cut) {
            for (let i = 0; i < 16; i++) {
              const tq = q - i * 0.012; if (tq < 0) continue;
              const pt = this.arcPoint(e.a, e.b, tq, e.lift);
              c.fillStyle = hexA(i === 0 ? '#ffffff' : e.color, (1 - i / 16) * (e.nuke ? 1 : 0.85));
              c.beginPath(); c.arc(pt[0], pt[1], ((e.nuke ? 3.2 : 2) - i * 0.1) / k, 0, 7); c.fill();
            }
          } else if (!e.hit) {
            e.hit = true;
            const pt = this.arcPoint(e.a, e.b, cut, e.lift);
            if (e.intercepted) { this.burst(pt[0], pt[1], 25, ['#9fe8ff', '#ffffff'], 0.6, 1, 700); }
            else if (!e.nuke) { this.burst(pt[0], pt[1], 35, ['#ff5a2a', '#ffc04a', '#ffffff', '#666'], 0.7, 1.4, 1100); this.effects.push({ type: 'ring', t0: now(), dur: 900, at: pt, color: '#ffa050', r: 16 }); }
          }
          break;
        }
        case 'beam': {
          const a = p < 0.15 ? p / 0.15 : p > 0.7 ? (1 - p) / 0.3 : 1;
          const g = c.createLinearGradient(e.at[0], e.at[1] - 220 / k, e.at[0], e.at[1]);
          g.addColorStop(0, hexA(e.color, 0)); g.addColorStop(0.7, hexA(e.color, 0.35 * a)); g.addColorStop(1, hexA('#ffffff', 0.9 * a));
          c.fillStyle = g;
          const wdt = (10 + Math.sin(t / 80) * 2) / k;
          c.beginPath(); c.moveTo(e.at[0] - wdt * 2.5, e.at[1] - 220 / k); c.lineTo(e.at[0] + wdt * 2.5, e.at[1] - 220 / k); c.lineTo(e.at[0] + wdt * 0.6, e.at[1]); c.lineTo(e.at[0] - wdt * 0.6, e.at[1]); c.fill();
          c.fillStyle = hexA('#fff4c8', 0.5 * a);
          c.beginPath(); c.ellipse(e.at[0], e.at[1], (26 + p * 20) / k, (8 + p * 6) / k, 0, 0, 7); c.fill();
          if (Math.random() < 0.6) this.particles.push({ x: e.at[0] + (Math.random() - 0.5) * 20 / k, y: e.at[1], vx: 0, vy: -0.03 - Math.random() * 0.05, life: 1600, max: 1600, color: Math.random() < 0.5 ? '#ffe9a0' : '#ffffff', size: 1.1 });
          break;
        }
        case 'spiral': {
          const a = Math.sin(p * Math.PI);
          c.strokeStyle = 'rgba(220,240,255,' + (0.7 * a) + ')'; c.lineWidth = 2 / k;
          for (let arm = 0; arm < 3; arm++) { c.beginPath(); for (let s = 0; s < 40; s++) { const r = (s / 40) * 34 / k, ang = s * 0.25 + arm * 2.09 - t / 300; const x = e.at[0] + Math.cos(ang) * r, y = e.at[1] + Math.sin(ang) * r; s ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
          break;
        }
        case 'lightning': {
          if (Math.random() < 0.5) {
            c.strokeStyle = 'rgba(220,235,255,.95)'; c.lineWidth = 1.6 / k; c.shadowColor = '#bcd4ff'; c.shadowBlur = 18;
            c.beginPath(); let x = e.at[0] + (Math.random() - 0.5) * 30 / k, y = e.at[1] - 200 / k; c.moveTo(x, y);
            while (y < e.at[1]) { x += (Math.random() - 0.5) * 16 / k; y += (10 + Math.random() * 18) / k; c.lineTo(x, Math.min(y, e.at[1])); }
            c.stroke(); c.shadowBlur = 0;
          }
          break;
        }
        case 'nukeblast': {
          const [x, y] = e.at;
          const fl = Math.max(0, 1 - p * 4);
          c.fillStyle = `rgba(255,255,240,${fl})`; c.beginPath(); c.arc(x, y, (14 + p * 30) / k, 0, 7); c.fill();
          for (let i = 0; i < 3; i++) { const q = p * 1.4 - i * 0.12; if (q <= 0 || q > 1) continue; c.strokeStyle = `rgba(255,${200 - i * 50},${120 - i * 40},${1 - q})`; c.lineWidth = (3 - i) / k; c.beginPath(); c.arc(x, y, (q * 160) / k, 0, 7); c.stroke(); }
          const g = c.createRadialGradient(x, y - 10 / k, 0, x, y - 10 / k, 40 / k);
          g.addColorStop(0, `rgba(255,200,120,${0.8 * (1 - p)})`); g.addColorStop(1, 'rgba(120,40,20,0)');
          c.fillStyle = g; c.beginPath(); c.arc(x, y - (10 + p * 25) / k, (22 + p * 25) / k, 0, 7); c.fill();
          break;
        }
      }
    }
    // particles
    this.particles = this.particles.filter(pt => pt.life > 0);
    const dt = 16;
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt * 0.05 / Math.sqrt(k); pt.y += pt.vy * dt * 0.05 / Math.sqrt(k);
      pt.vx *= 0.985; pt.vy *= 0.985; pt.vy += (pt.g || 0) * dt;
      c.fillStyle = hexA(pt.color, Math.max(0, pt.life / pt.max));
      c.beginPath(); c.arc(pt.x, pt.y, pt.size / k, 0, 7); c.fill();
    }
  }

  drawScreen(c: CanvasRenderingContext2D, _time: number) {
    const t = now();
    this.screen = this.screen.filter(e => t < e.t0 + e.dur);
    for (const e of this.screen) {
      const p = (t - e.t0) / e.dur;
      if (e.type === 'whiteflash') { c.fillStyle = `rgba(255,252,235,${Math.pow(1 - p, 2)})`; c.fillRect(0, 0, this.map.W, this.map.H); }
    }
  }
}

const jitter = (p: [number, number], r: number): [number, number] => [p[0] + (Math.random() - 0.5) * r, p[1] + (Math.random() - 0.5) * r];
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
function hexA(c: string, a: number) {
  a = Math.max(0, Math.min(1, a));
  if (c.startsWith('#')) { const h = c.slice(1); return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`; }
  if (c.startsWith('rgb(')) return c.replace('rgb(', 'rgba(').replace(')', `,${a})`);
  return c;
}
function arrowHead(c: CanvasRenderingContext2D, from: [number, number], to: [number, number], s: number, color: string) {
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
  c.fillStyle = color;
  c.beginPath(); c.moveTo(to[0] + Math.cos(ang) * s, to[1] + Math.sin(ang) * s);
  c.lineTo(to[0] + Math.cos(ang + 2.5) * s, to[1] + Math.sin(ang + 2.5) * s);
  c.lineTo(to[0] + Math.cos(ang - 2.5) * s, to[1] + Math.sin(ang - 2.5) * s); c.fill();
}
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  c.fillStyle = color; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.fill();
}
