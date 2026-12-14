import { G, N, player, getRel, hasPact, hasTrade, hasNap, sanctions, atWar, occupationOf, militaryStrength, rankOf, isDem, sharedBloc } from '../engine/query';
import { RES_INFO, RES_KEYS, type ResKey } from '../engine/types';
import { bus, fmtDate, fmtMoney, fmtPct, fmtPop } from '../engine/util';
import { $, $$, el, esc, flag, tweenNumber, bar, colorScale, toast } from './dom';
import { sfx } from './audio';
import { portrait } from './portrait';
import type { WorldMap, MapMode } from './map';
import { GOV_LABEL, ARCH_LABEL } from './title';
import * as A from '../engine/actions';
import { openPanel, PANELS } from './panels';
import { buildCrisisBar, climateTip } from './crisisbar';

export const DESK = [
  { id: 'politics', icon: '🏛', name: 'Politics', key: 'Q' },
  { id: 'laws', icon: '📜', name: 'Legislature', key: 'W' },
  { id: 'economy', icon: '💰', name: 'Treasury', key: 'E' },
  { id: 'diplomacy', icon: '🌐', name: 'Diplomacy', key: 'R' },
  { id: 'war', icon: '⚔', name: 'War Room', key: 'T' },
  { id: 'intel', icon: '👁', name: 'Intelligence', key: 'Y' },
  { id: 'projects', icon: '🏗', name: 'Projects', key: 'U' },
  { id: 'divine', icon: '✨', name: 'Divine', key: 'I' },
  { id: 'destiny', icon: '🎯', name: 'Destiny', key: 'O' },
];

export let MAP: WorldMap;

export function buildHud(map: WorldMap, onSave: () => void, onQuit: () => void) {
  MAP = map;
  const p = player();
  const hud = el(`<div id="hud">
    <div id="topbar">
      <div class="tb-nation" data-tip="Your nation. Click to inspect.">${flag(p.iso2, 'tbflag')}<div><div class="tb-name">${esc(p.name)}</div><div class="tb-gov"></div></div></div>
      <div class="tb-time">
        <button class="spd" data-s="0" title="Pause (Space)">❚❚</button>
        <div class="tb-date"><div class="d-main"></div><div class="d-prog"><i></i></div></div>
        <button class="spd" data-s="1" title="Speed 1">▶</button><button class="spd" data-s="2" title="Speed 2">▶▶</button><button class="spd" data-s="3" title="Speed 3">▶▶▶</button><button class="spd" data-s="4" title="Speed 4">⏩</button>
      </div>
      <div class="tb-res">
        <div class="chip-r" data-r="treasury" data-tip-fn="treasury"><span class="ri">🏦</span><b></b><small></small></div>
        <div class="chip-r" data-r="gdp" data-tip-fn="gdp"><span class="ri">📈</span><b></b><small></small></div>
        <div class="chip-r" data-r="approval" data-tip-fn="approval"><span class="ri">👥</span><b></b><i class="mini"><u></u></i></div>
        <div class="chip-r" data-r="stability" data-tip-fn="stability"><span class="ri">⚖</span><b></b><i class="mini"><u></u></i></div>
        <div class="chip-r" data-r="pc" data-tip-fn="pc"><span class="ri">🎙</span><b></b></div>
        <div class="chip-r divine" data-r="di" data-tip-fn="di"><div class="orb"><div class="orb-fill"></div></div><b></b></div>
        <div class="chip-r exposure" data-r="exp" data-tip-fn="exp"><div class="eye"><div class="eye-iris"></div></div><b></b></div>
      </div>
      <button class="phone" title="Diplomatic hotline">☎<span class="badge">0</span></button>
      <button class="menu-btn" title="Menu">☰</button>
    </div>
    <div id="mapmodes">
      ${(['political', 'relations', 'alliances', 'economy', 'stability', 'resources', 'war'] as MapMode[]).map((m, i) => `<button data-m="${m}" class="${i ? '' : 'on'}" data-tip="${m[0].toUpperCase() + m.slice(1)} map"><span>${['🗺', '❤', '🛡', '📊', '⚖', '⛏', '⚔'][i]}</span></button>`).join('')}
      <div class="res-pick">${RES_KEYS.map(k => `<button data-res="${k}" title="${RES_INFO[k].name}">${RES_INFO[k].icon}</button>`).join('')}</div>
      <div class="zoom-btns"><button data-z="in">＋</button><button data-z="out">－</button><button data-z="home">⌂</button></div>
    </div>
    <div id="legend"></div>
    <aside id="inspector"></aside>
    <div id="desk"><div class="desk-surface">${DESK.map(d => `<button class="tool" data-p="${d.id}"><div class="medal"><span>${d.icon}</span></div><label>${d.name}</label><kbd>${d.key}</kbd><i class="notif"></i></button>`).join('')}</div></div>
    <div id="ticker"><div class="tk-label">WORLD WIRE</div><div class="tk-track"><div class="tk-inner"></div></div></div>
    <div id="tooltip"></div>
    <div id="phonepanel"></div>
    <div id="menu-pop"><button data-x="save">💾 Save game</button><button data-x="help">❔ How to play</button><button data-x="quit">⏏ Quit to title</button></div>
  </div>`);
  document.getElementById('game')!.appendChild(hud);

  // --- speed controls
  hud.querySelectorAll('.spd').forEach(b => b.addEventListener('click', () => { sfx.click(); setSpeed(+(b as HTMLElement).dataset.s!); }));
  // --- map modes
  $$('#mapmodes [data-m]').forEach(b => b.addEventListener('click', () => {
    sfx.click(); map.mode = (b as HTMLElement).dataset.m as MapMode;
    $$('#mapmodes [data-m]').forEach(x => x.classList.toggle('on', x === b));
    $('#mapmodes').classList.toggle('show-res', map.mode === 'resources');
    map.recolor(); legend();
  }));
  $$('#mapmodes [data-res]').forEach(b => b.addEventListener('click', () => { map.resource = (b as HTMLElement).dataset.res as ResKey; $$('#mapmodes [data-res]').forEach(x => x.classList.toggle('on', x === b)); map.recolor(); legend(); }));
  $$('#mapmodes [data-z]').forEach(b => b.addEventListener('click', () => { const z = (b as HTMLElement).dataset.z; z === 'in' ? map.zoomBy(1.6) : z === 'out' ? map.zoomBy(0.6) : map.resetZoom(); }));
  // --- desk
  hud.querySelectorAll('.tool').forEach(t => {
    t.addEventListener('mouseenter', () => sfx.hover());
    t.addEventListener('mousemove', (e: any) => { const r = t.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; (t as HTMLElement).style.setProperty('--rx', `${-y * 18}deg`); (t as HTMLElement).style.setProperty('--ry', `${x * 22}deg`); });
    t.addEventListener('mouseleave', () => { (t as HTMLElement).style.setProperty('--rx', '0deg'); (t as HTMLElement).style.setProperty('--ry', '0deg'); });
    t.addEventListener('click', () => openPanel((t as HTMLElement).dataset.p!));
  });
  $('.tb-nation').addEventListener('click', () => { map.select(G.player); map.focusNation(G.player); });
  // --- phone
  $('.phone').addEventListener('click', () => { sfx.click(); togglePhone(); });
  // --- menu
  $('.menu-btn').addEventListener('click', () => $('#menu-pop').classList.toggle('open'));
  $('#menu-pop').addEventListener('click', e => {
    const x = (e.target as HTMLElement).dataset.x; $('#menu-pop').classList.remove('open');
    if (x === 'save') onSave(); if (x === 'quit') onQuit(); if (x === 'help') bus.emit('help');
  });
  // --- keyboard
  window.addEventListener('keydown', e => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (document.querySelector('.modal-wrap')) return; // modal open: it owns the keyboard
    if (e.code === 'Space') { e.preventDefault(); setSpeed(G.paused ? (lastSpeed || 1) : 0); }
    if (/^Digit[1-4]$/.test(e.code)) setSpeed(+e.code.slice(5));
    const d = DESK.find(d => d.key === e.key.toUpperCase());
    if (d && !e.ctrlKey) openPanel(d.id);
  });
  // --- tooltips
  // tooltip + hover card live on <body> so they float above panels and dialogs (the HUD is its own lower stacking layer)
  const tip = $('#tooltip');
  document.body.appendChild(tip);
  document.addEventListener('mouseover', e => {
    const t = (e.target as HTMLElement).closest('[data-tip],[data-tip-fn]') as HTMLElement | null;
    if (!t) { tip.classList.remove('on'); return; }
    tip.innerHTML = t.dataset.tipFn ? TIPS[t.dataset.tipFn]() : t.dataset.tip!;
    tip.classList.add('on');
    const r = t.getBoundingClientRect();
    tip.style.left = Math.min(innerWidth - 300, Math.max(8, r.left + r.width / 2 - 140)) + 'px';
    tip.style.top = Math.max(8, r.bottom + 10 + tip.offsetHeight > innerHeight - 8 ? r.top - tip.offsetHeight - 10 : r.bottom + 10) + 'px';
  });
  // hover card for map
  const hc = el(`<div id="hovercard"></div>`); document.body.appendChild(hc);
  bus.on('hover', (h: any) => {
    if (!h) { hc.classList.remove('on'); return; }
    const n = N(h.code); if (!n) return;
    const r = getRel(G.player, n.code);
    hc.innerHTML = `${flag(n.iso2)} <b>${esc(n.name)}</b>${n.overlord ? ` <small>(client of ${esc(N(n.overlord).name)})</small>` : ''}<div class="hc-row">${h.code === G.player ? '<span class="gold">Your nation</span>' : `<span style="color:${colorScale(r)}">Relations ${r.toFixed(0)}</span>`} · ${fmtMoney(n.gdp)} · ${fmtPop(n.pop)}</div>${atWar(G.player, n.code) ? '<div class="hc-war">⚔ AT WAR</div>' : ''}`;
    hc.classList.add('on'); posHc(h);
  });
  bus.on('hovermove', posHc);
  function posHc(h: any) { hc.style.left = h.x + 16 + 'px'; hc.style.top = h.y + 16 + 'px'; }

  bus.on('select', (code: string | null) => renderInspector(code));
  bus.on('news', addTicker);
  bus.on('phone', () => { updatePhone(); sfx.phone(); $('.phone').classList.remove('ring'); void ($('.phone') as HTMLElement).offsetWidth; $('.phone').classList.add('ring'); });
  legend();
  buildCrisisBar();
  G.news.slice(0, 12).reverse().forEach(addTicker);
  updateHud(true);
  updatePhone();
}

let lastSpeed = 1;
export function setSpeed(s: number) {
  if (G.outcome) return;
  if (s === 0) G.paused = true; else { G.paused = false; G.speed = s; lastSpeed = s; }
  $$('.spd').forEach(b => b.classList.toggle('on', (+(b as HTMLElement).dataset.s! === 0 && G.paused) || (!G.paused && +(b as HTMLElement).dataset.s! === G.speed)));
  document.body.classList.toggle('paused', G.paused);
}

function legend() {
  const m = MAP.mode;
  const L: Record<string, string> = {
    political: '', relations: '<i style="background:#e64646"></i>Hostile <i style="background:#8a9aa0"></i>Neutral <i style="background:#46c27a"></i>Friendly',
    alliances: '<i style="background:#e8c372"></i>You <i style="background:#3d7bdc"></i>Defense pact <i style="background:#4a8ab0"></i>Bloc <i style="background:#3aa08a"></i>Trade <i style="background:#c86a30"></i>Sanctions <i style="background:#e04040"></i>War',
    economy: '<i style="background:#c83c3c"></i>Shrinking <i style="background:#dcaa3c"></i>Slow <i style="background:#46be6e"></i>Booming',
    stability: '<i style="background:#c83c3c"></i>Collapse <i style="background:#dcaa3c"></i>Shaky <i style="background:#46be6e"></i>Stable',
    resources: `${RES_INFO[MAP.resource].icon} ${RES_INFO[MAP.resource].name} production`,
    war: '<i style="background:#e04040"></i>Your enemies <i style="background:#3d7bdc"></i>Co-belligerents <i style="background:#a0503a"></i>Other wars',
  };
  $('#legend').innerHTML = L[m] ? `<div class="lg">${L[m]}</div>` : '';
}

const TIPS: Record<string, () => string> = {
  climate: climateTip,
  treasury: () => { const p = player(); return `<h5>Treasury</h5>Cash reserves: <b>${fmtMoney(p.treasury)}</b><br>Debt: <b>${fmtMoney(p.debt)}</b> (${(p.debt / p.gdp * 100).toFixed(0)}% of GDP)<br>Revenue: <span class="pos">${fmtMoney(p.lastRevenue)}/yr</span><br>Spending: <span class="neg">${fmtMoney(p.lastExpense)}/yr</span><br><i>Deficits are borrowed automatically.</i>`; },
  gdp: () => { const p = player(); const gp = p.growthParts || {}; return `<h5>Economy</h5>GDP <b>${fmtMoney(p.gdp)}</b> · growth <b>${fmtPct(p.growth)}</b><br>${Object.entries(gp).map(([k, v]) => `<div class="tip-row"><span>${k}</span><span class="${v >= 0 ? 'pos' : 'neg'}">${fmtPct(v as number, 2)}</span></div>`).join('')}`; },
  approval: () => { const p = player(); return `<h5>Approval</h5>How the people feel about the government.<br>${Object.entries(p.factions).map(([k, f]) => `<div class="tip-row"><span>${k}</span><span>${f.approval.toFixed(0)}%</span></div>`).join('')}`; },
  stability: () => `<h5>Stability</h5><b>${player().stability.toFixed(0)}</b>/100. Below 35: coups & unrest. Below 15: revolution.`,
  pc: () => `<h5>Political Capital</h5>Spent on laws, appointments and diplomacy. Regenerates with approval and charismatic leaders.`,
  di: () => `<h5>Divine Influence</h5><b>${G.divine.influence.toFixed(0)}</b>/${G.divine.maxInfluence}. Your godly power. Grows from faith — Traditionalists and a State Faith help.`,
  exp: () => `<h5>Exposure</h5><b>${G.divine.exposure.toFixed(0)}</b>/100. How close mortals are to discovering you. Free press raises it, censorship hides it. At 100 you are <b>unmasked</b>.`,
};

let lastHud = 0;
export function updateHud(force = false) {
  const now = performance.now();
  if (!force && now - lastHud < 200) return;
  lastHud = now;
  const p = player();
  if (!p) return;
  $('.d-main').textContent = fmtDate(G.day, true);
  ($('.d-prog i') as HTMLElement).style.width = ((G.day % 30) / 30) * 100 + '%';
  $('.tb-gov').textContent = `${GOV_LABEL[p.gov]} · ${p.leader.name}`;
  const set = (r: string, v: number, f: (v: number) => string, sub?: string) => { const c = $(`[data-r=${r}]`); tweenNumber($('b', c), v, f); if (sub !== undefined) $('small', c).textContent = sub; };
  set('treasury', p.treasury, fmtMoney, p.lastRevenue >= p.lastExpense ? `+${fmtMoney((p.lastRevenue - p.lastExpense) / 12)}/mo` : `${fmtMoney((p.lastRevenue - p.lastExpense) / 12)}/mo`);
  set('gdp', p.gdp, fmtMoney, fmtPct(p.growth));
  $('[data-r=gdp] small').className = p.growth >= 0 ? 'pos' : 'neg';
  $('[data-r=treasury] small').className = p.lastRevenue >= p.lastExpense ? 'pos' : 'neg';
  set('approval', p.approval, v => v.toFixed(0) + '%');
  set('stability', p.stability, v => v.toFixed(0));
  ($('[data-r=approval] u') as HTMLElement).style.width = p.approval + '%';
  ($('[data-r=stability] u') as HTMLElement).style.width = p.stability + '%';
  ($('[data-r=stability] u') as HTMLElement).style.background = p.stability < 35 ? '#ff5a5a' : p.stability < 55 ? '#e8b04a' : '#46c27a';
  set('pc', p.pc, v => v.toFixed(0));
  set('di', G.divine.influence, v => v.toFixed(0));
  ($('.orb-fill') as HTMLElement).style.height = (G.divine.influence / G.divine.maxInfluence) * 100 + '%';
  set('exp', G.divine.exposure, v => v.toFixed(0) + '%');
  const ex = $('.exposure');
  ex.classList.toggle('warn', G.divine.exposure > 50); ex.classList.toggle('danger', G.divine.exposure > 75);
  ($('.eye-iris') as HTMLElement).style.transform = `scale(${0.4 + G.divine.exposure / 160})`;
  // desk notifications
  const notif = (id: string, on: boolean) => $(`.tool[data-p=${id}] .notif`)?.classList.toggle('on', on);
  notif('war', A.playerWars().length > 0);
  notif('politics', !!p.term && p.nextElection - G.day < 90 && p.nextElection > G.day);
  notif('divine', G.divine.influence >= 50);
  if (MAP.selected) refreshInspector();
}

function addTicker(n: any) {
  const inner = $('.tk-inner');
  if (!inner) return;
  const item = el(`<span class="tk-item k-${n.kind}"><em>${fmtDate(n.day)}</em> ${esc(n.text)}</span>`);
  inner.prepend(item);
  while (inner.children.length > 14) inner.lastElementChild!.remove();
  if (n.kind === 'player' || n.kind === 'war') { item.classList.add('hot'); }
  if (n.kind === 'war' && n.text.includes('WAR!')) toast(n.text, 'bad', '⚔');
}

// --- Phone (proposals)
function updatePhone() {
  const b = $('.phone .badge');
  b.textContent = String(G.proposals.length);
  $('.phone').classList.toggle('has', G.proposals.length > 0);
  if ($('#phonepanel').classList.contains('open')) renderPhone();
}
function togglePhone() { const pp = $('#phonepanel'); pp.classList.toggle('open'); if (pp.classList.contains('open')) renderPhone(); }
function renderPhone() {
  const pp = $('#phonepanel');
  pp.innerHTML = `<h4>☎ Diplomatic Hotline</h4>` + (G.proposals.length ? G.proposals.map(pr => {
    const n = N(pr.from);
    return `<div class="call" data-id="${pr.id}">${portrait(n.leader, 44, n.region)}<div class="call-b"><div class="call-from">${flag(n.iso2)} ${esc(n.leader.name)} <small>${esc(n.name)}</small></div><div class="call-t">${esc(pr.text)}</div><div class="call-a"><button class="btn ok" data-y="1">Accept</button><button class="btn ghost" data-y="0">Decline</button><small>expires in ${pr.expires - G.day}d</small></div></div></div>`;
  }).join('') : '<div class="empty">The line is quiet.</div>');
  pp.querySelectorAll('.call button').forEach(b => b.addEventListener('click', () => {
    const id = (b.closest('.call') as HTMLElement).dataset.id!;
    const r = A.respondProposal(id, (b as HTMLElement).dataset.y === '1');
    toast(r.msg, r.ok ? 'ok' : 'bad'); r.ok ? sfx.good() : sfx.bad();
    updatePhone(); MAP.recolor(); updateHud(true);
  }));
}
bus.on('tick', () => { const b = document.querySelector('.phone .badge'); if (b && +b.textContent! !== G.proposals.length) updatePhone(); });

// --- Inspector
export function renderInspector(code: string | null) {
  const ins = $('#inspector');
  if (!code) { ins.classList.remove('open'); return; }
  const n = N(code);
  if (!n) return;
  sfx.whoosh();
  ins.classList.remove('open'); void ins.offsetWidth; ins.classList.add('open');
  const me = code === G.player;
  ins.innerHTML = `
    <button class="ins-close">✕</button>
    <div class="ins-head" style="--nc:${n.color}">
      ${flag(n.iso2, 'insflag')}
      <div><h3>${esc(n.name)}</h3><div class="ins-sub">${n.major ? `${GOV_LABEL[n.gov]} · ${ARCH_LABEL[n.arch]}` : 'Minor state'}${n.overlord ? ` · <span class="gold">Client of ${esc(N(n.overlord).name)}</span>` : ''}</div></div>
    </div>
    ${n.major ? `<div class="ins-leader">${portrait(n.leader, 52, n.region)}<div><small>Head of government</small><b>${esc(n.leader.name)}</b><div class="traits">${n.leader.traits.map(t => `<span class="trait">${t}</span>`).join('')}</div></div><div class="ins-rank"><small>Power</small><b>#${rankOf(code)}</b></div></div>` : ''}
    <div class="ins-stats"></div>
    ${!me ? `<div class="ins-rel"></div><div class="ins-treaties"></div><div class="ins-actions"></div>` : `<div class="ins-me">This is your dominion. Use the desk below to rule it.</div>`}
    <div class="ins-res"></div>`;
  $('.ins-close', ins).onclick = () => MAP.select(null);
  if (!me) renderInsActions(n.code);
  refreshInspector();
}
function refreshInspector() {
  const code = MAP.selected; if (!code) return;
  const n = N(code); if (!n) return;
  const ins = $('#inspector');
  const st = $('.ins-stats', ins); if (!st) return;
  st.innerHTML = `
    <div><label>GDP</label><b>${fmtMoney(n.gdp)}</b><small class="${n.growth >= 0 ? 'pos' : 'neg'}">${fmtPct(n.growth)}</small></div>
    <div><label>Population</label><b>${fmtPop(n.pop)}</b></div>
    <div><label>Stability</label><b>${n.stability.toFixed(0)}</b>${bar(n.stability, 100, n.stability < 35 ? '#ff5a5a' : '#46c27a')}</div>
    <div><label>Approval</label><b>${n.approval.toFixed(0)}%</b>${bar(n.approval)}</div>
    <div><label>Military</label><b>${militaryStrength(n).toFixed(0)}</b><small>${n.divisions.toFixed(0)} div · q${n.quality.toFixed(2)}</small></div>
    <div><label>Tech</label><b>${n.techLevel.toFixed(0)}</b>${n.nukes ? `<small>☢ ${n.nukes}</small>` : ''}</div>
    ${occupationOf(code) > 0.5 ? `<div class="wide"><label>Occupied / lost land</label><b class="neg">${occupationOf(code).toFixed(0)}%</b></div>` : ''}`;
  const rel = $('.ins-rel', ins);
  if (rel) {
    const r = getRel(G.player, code);
    rel.innerHTML = `<label>Relations with you</label><div class="relbar"><i style="left:${(r + 100) / 2}%;background:${colorScale(r)}"></i></div><b style="color:${colorScale(r)}">${r.toFixed(0)}</b>`;
    const tr = $('.ins-treaties', ins);
    const chips: string[] = [];
    if (atWar(G.player, code)) chips.push('<span class="chip red">⚔ At war</span>');
    if (hasPact(G.player, code)) chips.push('<span class="chip blue">🛡 Defense pact</span>');
    if (hasTrade(G.player, code)) chips.push('<span class="chip teal">🤝 Trade</span>');
    if (hasNap(G.player, code)) chips.push('<span class="chip">🕊 Non-aggression</span>');
    if (sanctions(G.player, code)) chips.push('<span class="chip orange">🚫 You sanction</span>');
    if (sanctions(code, G.player)) chips.push('<span class="chip orange">🚫 Sanctions you</span>');
    sharedBloc(G.player, code).forEach(b => chips.push(`<span class="chip dim">${b}</span>`));
    if (!N(code).major) chips.push(`<span class="chip gold">Your influence ${(N(code).influence[G.player] || 0).toFixed(0)}/100</span>`);
    tr.innerHTML = chips.join('');
  }
  const rs = $('.ins-res', ins);
  if (rs && n.major) rs.innerHTML = `<label>Resources</label>` + RES_KEYS.map(k => `<div class="res-row" title="${RES_INFO[k].name}"><span>${RES_INFO[k].icon}</span>${bar(n.res[k], 100, RES_INFO[k].color)}<em class="${n.resBalance[k] >= 0 ? 'pos' : 'neg'}">${n.resBalance[k] >= 0 ? '▲' : '▼'}</em></div>`).join('');
}

function renderInsActions(code: string) {
  const box = $('#inspector .ins-actions'); if (!box) return;
  const n = N(code);
  const c = A.chances(code);
  const war = atWar(G.player, code);
  const pct = (v: number) => `<em>${Math.round(v * 100)}%</em>`;
  const btns: [string, string, string, boolean?][] = [
    ['improve', '✉ Send Envoy', '8 PC · +relations'],
    [hasTrade(G.player, code) ? 'canceltrade' : 'trade', hasTrade(G.player, code) ? '✂ Cancel Trade' : '🤝 Trade Deal ' + pct(c.trade), '10 PC'],
    [hasPact(G.player, code) ? 'breakpact' : 'pact', hasPact(G.player, code) ? '💔 Break Alliance' : '🛡 Alliance ' + pct(c.pact), '20 PC'],
    ['nap', '🕊 Non-Aggression ' + pct(c.nap), '10 PC', hasNap(G.player, code)],
    ['aid', '🎁 Foreign Aid', '0.1% GDP'],
    ['sanction', sanctions(G.player, code) ? '✅ Lift Sanctions' : '🚫 Sanction', ''],
    ['denounce', '📢 Denounce', '+4 PC'],
  ];
  if (!n.major) {
    if (n.overlord === G.player) btns.push(['integrate', '🏴 Integrate', '40 PC · 1yr as client']);
    else btns.push(['puppet', '🧷 Make Client State', '25 PC · 100 influence']);
  }
  btns.push(war ? ['warroom', '⚔ Open War Room', ''] : ['war', '⚔ Declare War', 'Grave consequences']);
  box.innerHTML = btns.map(([a, label, sub, dis]) => `<button class="act ${a === 'war' ? 'danger' : ''}" data-a="${a}" ${dis ? 'disabled' : ''}><span>${label}</span><small>${sub}</small></button>`).join('');
  box.querySelectorAll('.act').forEach(b => b.addEventListener('click', async () => {
    const a = (b as HTMLElement).dataset.a!;
    let r: A.Result | null = null;
    sfx.click();
    switch (a) {
      case 'improve': r = A.improveRelations(code); break;
      case 'trade': r = A.proposeTrade(code); break;
      case 'canceltrade': r = A.cancelTrade(code); break;
      case 'pact': r = A.proposePact(code); break;
      case 'breakpact': r = A.breakPact(code); break;
      case 'nap': r = A.proposeNap(code); break;
      case 'aid': r = A.foreignAid(code, 0.1); break;
      case 'sanction': r = A.toggleSanction(code); break;
      case 'denounce': r = A.denounce(code); break;
      case 'puppet': r = A.makePuppet(code); break;
      case 'integrate': r = A.integratePuppet(code); break;
      case 'warroom': openPanel('war'); return;
      case 'war': {
        const { confirmModal } = await import('./modals');
        if (await confirmModal('Declare War', `Declare war on <b>${esc(n.name)}</b>?<br><br>Their allies may join. ${getRel(G.player, code) > -60 ? '<span class="neg">Without a casus belli, the world will condemn you and your people will be uneasy.</span>' : 'Your grievances justify this war.'}`, 'Declare War', true)) r = A.playerDeclareWar(code);
        break;
      }
    }
    if (r) { toast(r.msg, r.ok ? 'ok' : 'bad'); r.ok ? sfx.good() : sfx.bad(); }
    MAP.recolor(); renderInsActions(code); refreshInspector(); updateHud(true);
  }));
}
export { PANELS, isDem };
