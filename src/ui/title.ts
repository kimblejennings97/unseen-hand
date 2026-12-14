import { geoOrthographic, geoPath, geoGraticule10, geoDistance, type GeoProjection } from 'd3-geo';
import { feature } from 'topojson-client';
import topo110 from 'world-atlas/countries-110m.json';
import { NATIONS, type NationSeed } from '../data/nations';
import { $, el, flag, esc } from './dom';
import { sfx, muted, setMuted } from './audio';
import { fmtMoney, fmtPop } from '../engine/util';
import { DEFAULT_SETTINGS, PRESETS, type Settings } from '../engine/settings';

const DIFF: Record<string, number> = { superpower: 2, great: 2, richsmall: 2, regional: 3, developing: 3, petro: 3, embattled: 5 };
const DIFF_OVR: Record<string, number> = { UKR: 5, TWN: 5, PRK: 4, ISR: 4, CUB: 4, SYR: 5, AFG: 5, MMR: 5, VEN: 4, IRN: 4, RUS: 3, USA: 1, CHN: 2, DEU: 2, BRA: 2, IND: 2 };
export const difficulty = (s: NationSeed) => DIFF_OVR[s.code] ?? DIFF[s.arch];
const ARCH_LABEL: Record<string, string> = { superpower: 'Superpower', great: 'Great Power', regional: 'Regional Power', developing: 'Developing Nation', petro: 'Petrostate', richsmall: 'Wealthy Small State', embattled: 'Embattled Nation' };
const GOV_LABEL: Record<string, string> = { democracy: 'Democracy', hybrid: 'Hybrid Regime', autocracy: 'Autocracy', monarchy: 'Monarchy', communist: 'One-Party State', theocracy: 'Theocracy' };
export { ARCH_LABEL, GOV_LABEL };

export function showTitle(onStart: (code: string, mode: 'sandbox' | 'objective', settings: Settings) => void, onContinue: (() => void) | null, objectivesPreview: (code: string) => string[]) {
  const root = el(`<div id="title">
    <canvas class="globe"></canvas>
    <div class="title-vignette"></div>
    <div class="title-stage stage-menu">
      <div class="logo">
        <div class="logo-eye"><div class="iris"></div></div>
        <h1 data-text="UNSEEN HAND">UNSEEN HAND</h1>
        <div class="tagline">Nations rise and fall. <em>You</em> decide which.</div>
      </div>
      <div class="menu">
        <button class="mbtn" data-a="new"><span>New Dominion</span></button>
        ${onContinue ? '<button class="mbtn" data-a="cont"><span>Continue</span></button>' : ''}
        <button class="mbtn ghost" data-a="sound"><span>Sound: ${muted ? 'Off' : 'On'}</span></button>
      </div>
      <div class="credits">A grand strategy game of quiet divinity · Real-world data, compressed for balance · All politicians are fictional</div>
    </div>
  </div>`);
  document.body.appendChild(root);
  const canvas = $('canvas', root) as HTMLCanvasElement;
  const globe = new Globe(canvas);
  const stage = $('.title-stage', root);
  root.addEventListener('mouseover', e => { if ((e.target as HTMLElement).closest('.mbtn,.ncard,.modecard')) sfx.hover(); });

  const goMode = () => {
    sfx.open();
    stage.className = 'title-stage stage-mode';
    stage.innerHTML = `
      <h2 class="stage-h">Choose your path</h2>
      <div class="modes">
        <div class="modecard" data-m="objective"><div class="mc-icon">🎯</div><h3>Destiny</h3><p>Each nation has a destiny shaped by its size and situation. Guide it to fulfilment before the deadline you choose (5–20 years).</p><ul><li>Unique goals per nation</li><li>Victory & defeat</li><li>Exposure ends the game</li></ul></div>
        <div class="modecard" data-m="sandbox"><div class="mc-icon">♾</div><h3>Eternity</h3><p>No deadline, no win condition. Shape the world however you please, forever.</p><ul><li>Endless play</li><li>Objectives shown as suggestions</li><li>Exposure cripples, never ends</li></ul></div>
      </div>
      <button class="back">← Back</button>`;
    stage.querySelectorAll('.modecard').forEach(c => c.addEventListener('click', () => { sfx.click(); goNation((c as HTMLElement).dataset.m as any); }));
    $('.back', stage).onclick = () => { sfx.close(); location.reload(); };
  };

  const goNation = (mode: 'sandbox' | 'objective') => {
    stage.className = 'title-stage stage-nation';
    let sel: NationSeed | null = null;
    let filter = 'all';
    stage.innerHTML = `
      <div class="ns-left">
        <h2 class="stage-h">Choose your nation</h2>
        <div class="ns-filters">${['all', 'superpower', 'great', 'regional', 'developing', 'petro', 'richsmall', 'embattled'].map(f => `<button data-f="${f}" class="${f === 'all' ? 'on' : ''}">${f === 'all' ? 'All' : ARCH_LABEL[f]}</button>`).join('')}<input class="ns-search" placeholder="Search…"/></div>
        <div class="ns-grid"></div>
      </div>
      <div class="ns-right"><div class="ns-detail empty">Hover the globe or pick a nation<br/>to inspect its fate.</div></div>`;
    const grid = $('.ns-grid', stage), detail = $('.ns-detail', stage), search = $('.ns-search', stage) as HTMLInputElement;
    const render = () => {
      const q = search.value.toLowerCase();
      const list = NATIONS.filter(n => (filter === 'all' || n.arch === filter) && n.name.toLowerCase().includes(q)).sort((a, b) => b.gdp - a.gdp);
      grid.innerHTML = list.map((n, i) => `<div class="ncard ${sel?.code === n.code ? 'sel' : ''}" data-c="${n.code}" style="--d:${i * 18}ms">${flag(n.iso2, 'nflag')}<div class="nc-name">${esc(n.name)}</div><div class="nc-diff">${'★'.repeat(difficulty(n))}<span>${'★'.repeat(5 - difficulty(n))}</span></div></div>`).join('');
      grid.querySelectorAll('.ncard').forEach(c => {
        const code = (c as HTMLElement).dataset.c!;
        c.addEventListener('mouseenter', () => globe.focus(NATIONS.find(n => n.code === code)!));
        c.addEventListener('click', () => { sfx.click(); sel = NATIONS.find(n => n.code === code)!; showDetail(); grid.querySelectorAll('.ncard').forEach(x => x.classList.toggle('sel', x === c)); });
      });
    };
    const showDetail = () => {
      if (!sel) return;
      globe.focus(sel, true);
      const objs = mode === 'objective' ? objectivesPreview(sel.code) : [];
      detail.className = 'ns-detail';
      detail.innerHTML = `
        <div class="nd-head">${flag(sel.iso2, 'bigflag')}<div><h3>${esc(sel.name)}</h3><div class="nd-sub">${GOV_LABEL[sel.gov]} · ${ARCH_LABEL[sel.arch]}</div></div></div>
        <div class="nd-diff">Difficulty ${'★'.repeat(difficulty(sel))}<span>${'★'.repeat(5 - difficulty(sel))}</span></div>
        <div class="nd-stats">
          <div><label>GDP</label><b>${fmtMoney(sel.gdp)}</b></div><div><label>Population</label><b>${fmtPop(sel.pop)}</b></div>
          <div><label>Growth</label><b>${sel.growth.toFixed(1)}%</b></div><div><label>Army</label><b>${(sel.milK / 1000).toFixed(2)}M</b></div>
          <div><label>Defense</label><b>${fmtMoney(sel.milB)}</b></div><div><label>Warheads</label><b>${sel.nukes || '—'}</b></div>
        </div>
        <div class="nd-blocs">${sel.blocs.map(b => `<span class="chip">${b}</span>`).join('') || '<span class="chip dim">Non-aligned</span>'}</div>
        ${objs.length ? `<div class="nd-obj"><h4>Destiny</h4>${objs.map(o => `<div class="obj-line">◇ ${esc(o)}</div>`).join('')}</div>` : ''}
        <button class="ascend"><span>Shape the world →</span></button>`;
      $('.ascend', detail).onclick = () => { sfx.open(); goSettings(sel!, mode); };
    };
    stage.querySelectorAll('.ns-filters button').forEach(b => b.addEventListener('click', () => { filter = (b as HTMLElement).dataset.f!; stage.querySelectorAll('.ns-filters button').forEach(x => x.classList.toggle('on', x === b)); render(); }));
    search.oninput = render;
    globe.onPick = code => { const s = NATIONS.find(n => n.code === code); if (s) { sel = s; showDetail(); render(); } };
    render();
  };

  const goSettings = (sel: NationSeed, mode: 'sandbox' | 'objective') => {
    let set: Settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('uh_settings') || '{}') };
    stage.className = 'title-stage stage-settings';
    const SL: [keyof Settings, string, string, number, number, number, string][] = [
      ['aggression', '⚔', 'AI aggression', 0, 2.5, 0.1, 'How eager other nations are to start wars'],
      ['crises', '🦠', 'World crises', 0, 3, 0.1, 'Pandemics, recessions, oil shocks, disasters. 0 turns them off'],
      ['climate', '🌡', 'Climate sensitivity', 0, 2.5, 0.1, 'How fast the planet warms from pollution'],
      ['treasury', '🏦', 'Starting treasury', 0.25, 3, 0.25, 'Cash in your national coffers on day one'],
      ['divine', '✨', 'Divine Influence regen', 0.5, 2, 0.1, 'How fast your godly power recharges'],
      ['exposure', '👁', 'Exposure gain', 0.25, 2, 0.05, 'How quickly the world notices your miracles'],
      ['politics', '🎙', 'Political capital gain', 0.5, 2, 0.1, 'How fast you earn capital for laws and appointments'],
    ];
    const fmt = (v: number) => (v === 0 ? 'Off' : v.toFixed(2).replace(/\.?0+$/, '') + '×');
    stage.innerHTML = `
      <div class="set-wrap">
        <div class="set-head">${flag(sel.iso2, 'bigflag')}<div><h2 class="stage-h">Shape the world</h2><div class="nd-sub">${esc(sel.name)} · ${mode === 'objective' ? '🎯 Destiny' : '♾ Eternity'}</div></div></div>
        <div class="presets">${Object.entries(PRESETS).map(([k, p], i) => `<div class="preset" data-p="${k}" style="--d:${i * 70}ms"><div class="pr-i">${p.icon}</div><b>${p.label}</b><small>${p.desc}</small></div>`).join('')}</div>
        <div class="set-grid">
          <div class="sliders">${SL.map(([k, ic, l, mn, mx, st, tip]) => `<div class="srow" data-tip="${tip}"><span class="s-i">${ic}</span><label>${l}<small>${tip}</small></label><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}"/><b data-v="${k}"></b></div>`).join('')}</div>
          <div class="toggles">
            ${mode === 'objective' ? `<div class="trow"><label>Destiny deadline<small>Your goals must be met by then</small></label><div class="seg" data-k="years">${[5, 10, 15, 20].map(y => `<button data-y="${y}">${y} yrs</button>`).join('')}</div></div>` : ''}
            <div class="trow"><label>Historical start<small>Begin with today's ongoing wars (Russia–Ukraine)</small></label><button class="tog" data-t="historical"><i></i></button></div>
            <div class="trow"><label>Nuclear weapons<small>Allow nukes to be used. Retaliation is likely.</small></label><button class="tog" data-t="nukes"><i></i></button></div>
            <div class="diff-meter"><label>World danger</label><div class="dm-track"><i></i></div><b class="dm-label"></b></div>
          </div>
        </div>
        <div class="set-foot"><button class="back">← Back</button><button class="ascend big"><span>Ascend as the hidden god of ${esc(sel.name)}</span></button></div>
      </div>`;
    const sync = () => {
      stage.querySelectorAll<HTMLInputElement>('input[type=range]').forEach(i => { const k = i.dataset.k as keyof Settings; i.value = String(set[k]); ($(`[data-v=${k}]`, stage)).textContent = fmt(set[k] as number); i.style.setProperty('--p', ((+i.value - +i.min) / (+i.max - +i.min)) * 100 + '%'); });
      stage.querySelectorAll<HTMLElement>('.preset').forEach(p => p.classList.toggle('on', p.dataset.p === set.difficulty));
      stage.querySelectorAll<HTMLElement>('[data-y]').forEach(b => b.classList.toggle('on', +b.dataset.y! === set.years));
      stage.querySelectorAll<HTMLElement>('.tog').forEach(b => b.classList.toggle('on', !!set[b.dataset.t as keyof Settings]));
      const danger = (set.aggression / 2.5 + set.crises / 3 + set.climate / 2.5 + (3 - set.treasury) / 2.75 + (2 - set.divine) / 1.5 + set.exposure / 2 + (2 - set.politics) / 1.5) / 7 * 100;
      const dm = $('.dm-track i', stage) as HTMLElement; dm.style.width = danger + '%';
      $('.dm-label', stage).textContent = danger < 30 ? 'Serene' : danger < 50 ? 'Turbulent' : danger < 70 ? 'Perilous' : 'Apocalyptic';
    };
    stage.querySelectorAll<HTMLElement>('.preset').forEach(p => p.onclick = () => { sfx.click(); set = { ...set, ...PRESETS[p.dataset.p!].s, difficulty: p.dataset.p! }; sync(); });
    stage.querySelectorAll<HTMLInputElement>('input[type=range]').forEach(i => i.oninput = () => { (set as any)[i.dataset.k!] = +i.value; set.difficulty = 'custom'; sync(); sfx.tick(); });
    stage.querySelectorAll<HTMLElement>('[data-y]').forEach(b => b.onclick = () => { sfx.click(); set.years = +b.dataset.y!; sync(); });
    stage.querySelectorAll<HTMLElement>('.tog').forEach(b => b.onclick = () => { sfx.click(); const k = b.dataset.t as 'historical' | 'nukes'; set[k] = !set[k]; sync(); });
    $('.back', stage).onclick = () => { sfx.close(); goNation(mode); };
    $('.ascend', stage).onclick = () => {
      localStorage.setItem('uh_settings', JSON.stringify(set));
      sfx.divine();
      root.classList.add('leaving');
      globe.zoomIn();
      setTimeout(() => { globe.stop(); root.remove(); onStart(sel.code, mode, set); }, 1400);
    };
    sync();
  };

  root.querySelector('[data-a=new]')!.addEventListener('click', goMode);
  root.querySelector('[data-a=cont]')?.addEventListener('click', () => { sfx.divine(); root.classList.add('leaving'); setTimeout(() => { globe.stop(); root.remove(); onContinue!(); }, 900); });
  root.querySelector('[data-a=sound]')!.addEventListener('click', e => { setMuted(!muted); (e.currentTarget as HTMLElement).innerHTML = `<span>Sound: ${muted ? 'Off' : 'On'}</span>`; });
}

class Globe {
  c: HTMLCanvasElement; ctx: CanvasRenderingContext2D; proj: GeoProjection;
  rot: [number, number, number] = [-10, -20, 0];
  target: [number, number] | null = null; highlight: string | null = null;
  feats: any[]; stars: { x: number; y: number; r: number; p: number }[] = [];
  arcs: { a: [number, number]; b: [number, number]; t0: number }[] = [];
  running = true; scaleMul = 1; zooming = false; onPick: ((code: string) => void) | null = null;
  dragging = false;
  constructor(c: HTMLCanvasElement) {
    this.c = c; this.ctx = c.getContext('2d')!;
    this.proj = geoOrthographic().clipAngle(90);
    const t: any = topo110;
    this.feats = (feature(t, t.objects.countries) as any).features;
    const iso: Record<string, NationSeed> = {}; NATIONS.forEach(n => (iso[n.iso] = n));
    this.feats.forEach(f => (f.nation = iso[f.id]));
    for (let i = 0; i < 400; i++) this.stars.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.3, p: Math.random() * 6 });
    this.resize(); window.addEventListener('resize', () => this.resize());
    let last: [number, number] | null = null, moved = 0;
    c.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; moved = 0; this.dragging = true; });
    window.addEventListener('pointerup', e => {
      if (this.dragging && moved < 4 && this.onPick) {
        const ll = this.proj.invert!([e.clientX * devicePixelRatio, e.clientY * devicePixelRatio]);
        if (ll) { const f = this.feats.find(f => f.nation && geoContains(f, ll)); if (f) this.onPick(f.nation.code); }
      }
      this.dragging = false; last = null;
    });
    window.addEventListener('pointermove', e => {
      if (!last) return;
      const dx = e.clientX - last[0], dy = e.clientY - last[1]; moved += Math.abs(dx) + Math.abs(dy);
      this.rot[0] += dx * 0.3; this.rot[1] = Math.max(-80, Math.min(80, this.rot[1] - dy * 0.3)); last = [e.clientX, e.clientY]; this.target = null;
    });
    const loop = (t: number) => { if (!this.running) return; this.draw(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  resize() { this.c.width = innerWidth * devicePixelRatio; this.c.height = innerHeight * devicePixelRatio; }
  focus(n: NationSeed, pin = false) { this.target = [-n.cap[0], -n.cap[1]]; this.highlight = n.code; if (pin) this.scaleMul = 1.08; }
  zoomIn() { this.zooming = true; }
  stop() { this.running = false; }
  draw(time: number) {
    const { ctx, c } = this;
    const W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    // stars
    for (const s of this.stars) { ctx.fillStyle = `rgba(220,230,255,${0.3 + 0.5 * Math.abs(Math.sin(time / 1500 + s.p))})`; ctx.fillRect(s.x * W, s.y * H, s.r * devicePixelRatio, s.r * devicePixelRatio); }
    if (this.target) {
      this.rot[0] += (shortAngle(this.target[0] - this.rot[0])) * 0.06;
      this.rot[1] += (this.target[1] - this.rot[1]) * 0.06;
    } else if (!this.dragging) this.rot[0] += 0.08;
    if (this.zooming) this.scaleMul *= 1.035;
    const isNation = document.querySelector('.stage-nation');
    const R = Math.min(W, H) * (isNation ? 0.36 : 0.42) * this.scaleMul;
    const cx = isNation ? W * 0.5 : W * 0.5, cy = H * (isNation ? 0.5 : 0.56);
    this.proj.scale(R).translate([cx, cy]).rotate(this.rot);
    const path = geoPath(this.proj, ctx);
    // atmosphere
    const g = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.25);
    g.addColorStop(0, 'rgba(90,170,255,.35)'); g.addColorStop(1, 'rgba(90,170,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.25, 0, 7); ctx.fill();
    const og = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
    og.addColorStop(0, '#16325c'); og.addColorStop(1, '#050c1c');
    ctx.fillStyle = og; ctx.beginPath(); path({ type: 'Sphere' } as any); ctx.fill();
    ctx.strokeStyle = 'rgba(95,212,255,.08)'; ctx.lineWidth = 1; ctx.beginPath(); path(geoGraticule10()); ctx.stroke();
    for (const f of this.feats) {
      const hl = f.nation && f.nation.code === this.highlight;
      ctx.fillStyle = hl ? '#ffd97a' : f.nation ? shade(f.nation.color, 0.55) : '#24324a';
      ctx.beginPath(); path(f); ctx.fill();
      ctx.strokeStyle = hl ? '#fff3c4' : 'rgba(10,20,40,.8)'; ctx.lineWidth = hl ? 2 : 0.6; ctx.stroke();
    }
    // light
    const lg = ctx.createRadialGradient(cx - R * 0.5, cy - R * 0.5, 0, cx, cy, R * 1.05);
    lg.addColorStop(0, 'rgba(255,255,255,.12)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,10,.55)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    // arcs
    if (Math.random() < 0.04 && this.arcs.length < 10) { const a = NATIONS[Math.floor(Math.random() * NATIONS.length)], b = NATIONS[Math.floor(Math.random() * NATIONS.length)]; if (a !== b) this.arcs.push({ a: a.cap, b: b.cap, t0: time }); }
    this.arcs = this.arcs.filter(a => time - a.t0 < 3000);
    const center: [number, number] = [-this.rot[0], -this.rot[1]];
    for (const a of this.arcs) {
      const p = (time - a.t0) / 3000;
      ctx.strokeStyle = `rgba(255,215,120,${Math.sin(p * Math.PI) * 0.8})`; ctx.lineWidth = 1.5 * devicePixelRatio;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 40 * Math.min(1, p * 2); i++) {
        const t = i / 40;
        const ll: [number, number] = [a.a[0] + (a.b[0] - a.a[0]) * t, a.a[1] + (a.b[1] - a.a[1]) * t];
        if (geoDistance(ll, center) > Math.PI / 2) { started = false; continue; }
        const pt = this.proj(ll)!; const lift = Math.sin(t * Math.PI) * R * 0.08;
        const dx = pt[0] - cx, dy = pt[1] - cy, d = Math.hypot(dx, dy) || 1;
        const x = pt[0] + (dx / d) * lift, y = pt[1] + (dy / d) * lift;
        started ? ctx.lineTo(x, y) : ctx.moveTo(x, y); started = true;
      }
      ctx.stroke();
    }
  }
}
function geoContains(f: any, ll: [number, number]) {
  // cheap: use d3 geoContains via dynamic import is overkill; ray-cast over rings in lon/lat
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) {
    let inside = false;
    const ring = poly[0];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > ll[1]) !== (yj > ll[1]) && ll[0] < ((xj - xi) * (ll[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
const shortAngle = (d: number) => ((d + 540) % 360) - 180;
function shade(hex: string, k: number) {
  if (!hex.startsWith('#')) return hex;
  const h = hex.slice(1);
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgb(${Math.round(r * k + 20)},${Math.round(g * k + 25)},${Math.round(b * k + 40)})`;
}
