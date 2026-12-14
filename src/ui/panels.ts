import { LAWS, LAW_MAP } from '../data/laws';
import { BLOCS } from '../data/nations';
import { DIVINE, PROJECTS } from '../data/projects';
import { TRAITS } from '../data/names';
import * as A from '../engine/actions';
import { G, N, player, getRel, majors, living, powerRanking, power, rankOf, intelChance, isDem, enemiesIn, occupationOf, militaryStrength, tradePartners, hasPact, atWar } from '../engine/query';
import { computeVotes } from '../engine/sim';
import { frontStrength, peaceChance } from '../engine/war';
import { FACTIONS, FACTION_INFO, RES_INFO, RES_KEYS, type CabinetRole, type Nation, type Party } from '../engine/types';
import { bus, clamp, fmtDate, fmtMoney, fmtPct, dayToDate } from '../engine/util';
import { $, $$, el, esc, flag, bar, toast, sparkline, colorScale } from './dom';
import { portrait } from './portrait';
import { sfx } from './audio';
import { MAP, updateHud } from './hud';
import { voteModal, diceHtml, confirmModal } from './modals';

interface Panel { id: string; title: string; icon: string; sub?: string; render: (root: HTMLElement) => void }
let current: Panel | null = null;
let host: HTMLElement;
const state: Record<string, any> = { lawTab: 'Economy', dipTab: 'nations', intelTarget: '', divineTarget: '', warTarget: '' };

export function openPanel(id: string) {
  host ||= document.getElementById('panel-host')!;
  if (current?.id === id) { closePanel(); return; }
  const p = PANELS[id];
  current = p;
  sfx.open();
  host.innerHTML = '';
  const shell = el(`<div class="panel p-${id}">
    <div class="panel-head"><div class="ph-icon">${p.icon}</div><div><h2>${p.title}</h2><div class="ph-sub">${p.sub || ''}</div></div><button class="panel-x">✕</button></div>
    <div class="panel-body"></div>
    <i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i>
  </div>`);
  host.appendChild(shell);
  host.classList.add('open');
  $$('.tool').forEach(t => t.classList.toggle('active', (t as HTMLElement).dataset.p === id));
  $('.panel-x', shell).onclick = closePanel;
  rerender(true);
}
export function closePanel() {
  if (!current) return;
  sfx.close();
  current = null;
  host.classList.remove('open');
  $$('.tool').forEach(t => t.classList.remove('active'));
  setTimeout(() => { if (!current) host.innerHTML = ''; }, 300);
}
export function rerender(anim = false) {
  if (!current) return;
  const body = $('.panel-body', host);
  const scroll = body.scrollTop;
  body.classList.toggle('static', !anim);
  current.render(body);
  body.scrollTop = scroll;
  if (!anim) $$('.panel-body .anim-in', host).forEach(e => e.classList.remove('anim-in'));
}
window.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });
bus.on('month', () => { if (current && !['laws', 'diplomacy'].includes(current.id)) rerender(); });

function act(r: A.Result, after?: () => void) {
  toast(r.msg, r.ok ? 'ok' : 'bad'); r.ok ? sfx.good() : sfx.bad();
  updateHud(true); MAP?.recolor(); after?.(); rerender();
}
const on = (root: HTMLElement, sel: string, ev: string, fn: (el: HTMLElement, e: Event) => void) => root.querySelectorAll(sel).forEach(x => x.addEventListener(ev, e => fn(x as HTMLElement, e)));

// ---------------- Hemicycle ----------------
export function hemicycle(seats: { color: string; cls?: string }[], w = 360, anim = true) {
  const S = seats.length;
  const rows = Math.max(3, Math.round(Math.sqrt(S / 4)));
  const r0 = w * 0.18, r1 = w * 0.47;
  const radii = Array.from({ length: rows }, (_, i) => r0 + ((r1 - r0) * i) / (rows - 1));
  const tot = radii.reduce((a, b) => a + b, 0);
  const pts: { x: number; y: number; a: number }[] = [];
  let given = 0;
  radii.forEach((r, i) => {
    const n = i === rows - 1 ? S - given : Math.round((S * r) / tot);
    given += n;
    for (let j = 0; j < n; j++) { const a = Math.PI - (Math.PI * (j + 0.5)) / n; pts.push({ x: w / 2 + Math.cos(a) * r, y: w / 2 - Math.sin(a) * r, a }); }
  });
  pts.sort((p, q) => q.a - p.a);
  const rad = Math.max(1.6, (r1 - r0) / rows / 2.3);
  return `<svg class="hemi" viewBox="0 0 ${w} ${w / 2 + 8}" width="${w}">${pts.map((p, i) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${rad.toFixed(1)}" fill="${seats[i]?.color || '#333'}" class="${seats[i]?.cls || ''}" style="${anim ? `animation-delay:${i * 3}ms` : 'animation:none'}"/>`).join('')}</svg>`;
}
export function partySeats(n: Nation) {
  const ps = [...n.parties].sort((a, b) => a.ideology.econ - b.ideology.econ);
  const out: { color: string }[] = [];
  ps.forEach(p => { for (let i = 0; i < p.seats; i++) out.push({ color: p.color }); });
  while (out.length < n.seats) out.push({ color: '#333' });
  return out;
}

const ideoBar = (label: string, v: number, l: string, r: string) => `<div class="ideo"><span>${l}</span><div class="ideo-track"><i style="left:${(v + 1) * 50}%"></i></div><span>${r}</span></div>`;
const traitChips = (ts: string[]) => ts.map(t => `<span class="trait" data-tip="<b>${TRAITS[t]?.name}</b><br>${TRAITS[t]?.desc}">${TRAITS[t]?.icon || ''} ${TRAITS[t]?.name || t}</span>`).join('');
const skill = (s: number) => `<span class="skill">${'●'.repeat(s)}<i>${'●'.repeat(5 - s)}</i></span>`;

// ---------------- Politics ----------------
const ROLES: CabinetRole[] = ['finance', 'foreign', 'defense', 'interior', 'intel'];
const ROLE_FX: Record<CabinetRole, string> = { finance: 'Growth & revenue', foreign: 'Deal acceptance & envoys', defense: 'Army quality & readiness', interior: 'Stability & corruption', intel: 'Spy operation success' };
function politics(root: HTMLElement) {
  const p = player();
  const ruling = p.parties.find(x => x.id === p.ruling);
  const dem = isDem(p) && p.seats > 0;
  const daysToElec = p.nextElection - G.day;
  const votes = dem ? computeVotes(p) : {};
  const vt = Object.values(votes).reduce((a: number, b: any) => a + b, 0) as number;
  root.innerHTML = `
  <div class="grid-2">
    <section class="card leader-card anim-in">
      <div class="lc-portrait">${portrait(p.leader, 120, p.region)}<div class="lc-glow"></div></div>
      <div class="lc-info">
        <small>${p.gov === 'monarchy' ? 'Monarch' : p.gov === 'theocracy' ? 'Supreme Leader' : 'Head of Government'}</small>
        <h3>${esc(p.leader.name)}</h3>
        <div class="lc-party">${ruling ? `<i style="background:${ruling.color}"></i>${esc(ruling.name)}` : ''} · Age ${p.leader.age}</div>
        <div class="traits">${traitChips(p.leader.traits)}</div>
        ${ideoBar('econ', p.leader.ideology.econ, 'Left', 'Right')}${ideoBar('social', p.leader.ideology.social, 'Liberal', 'Traditional')}${ideoBar('nat', p.leader.ideology.nat, 'Globalist', 'Nationalist')}
        <div class="lc-meta">Loyalty to your will: ${bar(p.leader.loyalty, 100, 'var(--gold)')}</div>
      </div>
    </section>
    <section class="card anim-in">
      <h4>${dem ? 'Parliament' : 'Power Structure'}</h4>
      ${dem ? `${hemicycle(partySeats(p), 340)}
      <div class="parties">${p.parties.map(pt => `<div class="party ${pt.id === p.ruling ? 'ruling' : ''}">
        <i style="background:${pt.color}"></i><div class="pt-name"><b>${esc(pt.name)}</b><small>${esc(pt.leader.name)}</small></div>
        <div class="pt-seats">${pt.seats}<small>seats</small></div>
        <div class="pt-poll" data-tip="Projected vote if the election were held today">${((votes[pt.id] / vt) * 100).toFixed(0)}%<small>poll</small></div>
        <div class="pt-camp">
          <button class="mini-btn" data-c="fund" data-p="${pt.id}" data-tip="Fund campaign: 0.1% GDP. ×1.12 votes">💵</button>
          <button class="mini-btn gold" data-c="sway" data-p="${pt.id}" data-tip="Divine sway: 15 DI, +4 exposure. ×1.35 votes">✨</button>
          <button class="mini-btn gold" data-c="rig" data-p="${pt.id}" data-tip="Rig the ballots: 35 DI, +14 exposure. ×2.1 votes">🗳</button>
          <button class="mini-btn red" data-c="smear" data-p="${pt.id}" data-tip="Smear: 10 DI, +5 exposure. ×0.72 votes">🐍</button>
          ${p.campaign[pt.id] && p.campaign[pt.id] !== 1 ? `<span class="camp-mult">×${p.campaign[pt.id].toFixed(2)}</span>` : ''}
        </div></div>`).join('')}</div>
      <div class="elec-row"><div class="elec-count"><b>${daysToElec}</b> days until the next election<small>${fmtDate(p.nextElection, true)}</small></div><button class="btn" data-snap>Call snap election <small>40 PC</small></button></div>`
      : `<div class="autocrat">No elections. ${esc(p.leader.name)} rules by ${p.gov === 'monarchy' ? 'birthright' : p.gov === 'theocracy' ? 'divine mandate (ironic)' : 'decree'}. Keep the <b>Military</b> happy or risk a coup.</div>${hemicycle(Array.from({ length: 120 }, () => ({ color: ruling?.color || '#888' })), 300)}`}
    </section>
  </div>
  <section class="card anim-in"><h4>Cabinet <small>Appointments cost 10 PC</small></h4>
    <div class="cabinet">${ROLES.map(r => { const m = p.cabinet[r]; return `<div class="minister" data-role="${r}">
      <div class="m-role">${A.ROLE_NAMES[r]}</div>${m ? portrait(m, 72, p.region) : '<div class="vacant">VACANT</div>'}
      <b>${m ? esc(m.name) : '—'}</b>${m ? skill(m.skill) : ''}<div class="traits">${m ? traitChips(m.traits) : ''}</div><small class="dim">${ROLE_FX[r]}</small>
      <button class="btn small" data-replace="${r}">Replace</button></div>`; }).join('')}</div>
    <div class="cand-pool ${state.replaceRole ? 'open' : ''}">
      <div class="cp-head">Candidates for <b>${state.replaceRole ? A.ROLE_NAMES[state.replaceRole as CabinetRole] : ''}</b> <button class="btn small ghost" data-scout>🔍 Scout new talent (8 PC)</button><button class="btn small ghost" data-cpclose>✕</button></div>
      <div class="cands">${p.candidates.map(c => `<div class="cand">${portrait(c, 56, p.region)}<div><b>${esc(c.name)}</b> ${skill(c.skill)}<div class="traits">${traitChips(c.traits)}</div></div>
        <div class="cand-btns"><button class="btn small" data-appoint="${c.id}">Appoint</button><button class="btn small gold" data-install="${c.id}" data-tip="Make them head of government through divine intervention. ${isDem(p) ? '60' : '40'} DI, big exposure.">✨ Install as leader</button></div></div>`).join('')}</div>
    </div>
  </section>
  <section class="card anim-in"><h4>Factions <small>What your people want</small></h4>
    <div class="factions">${FACTIONS.map(f => { const fa = p.factions[f], fi = FACTION_INFO[f]; return `<div class="faction" data-tip="${fi.desc}">
      <div class="f-icon" style="--fc:${fi.color}">${fi.icon}</div><div class="f-b"><div class="f-name">${fi.name} <small>${(fa.size * 100).toFixed(0)}% of pop.</small></div>${bar(fa.approval, 100, fa.approval < 30 ? '#ff5a5a' : fa.approval < 50 ? '#e8b04a' : fi.color)}</div><b>${fa.approval.toFixed(0)}</b></div>`; }).join('')}</div>
  </section>`;
  on(root, '[data-c]', 'click', b => act(A.campaign(b.dataset.p!, b.dataset.c as any)));
  on(root, '[data-snap]', 'click', () => act(A.snapElection()));
  on(root, '[data-replace]', 'click', b => { state.replaceRole = b.dataset.replace; sfx.click(); rerender(); });
  on(root, '[data-cpclose]', 'click', () => { state.replaceRole = null; rerender(); });
  on(root, '[data-scout]', 'click', () => act(A.scoutCandidates()));
  on(root, '[data-appoint]', 'click', b => { if (!state.replaceRole) return toast('Pick a cabinet seat to fill first', 'info'); act(A.appoint(state.replaceRole, b.dataset.appoint!)); state.replaceRole = null; });
  on(root, '[data-install]', 'click', async b => { if (await confirmModal('Divine Coup', 'Replace the head of government with this candidate? Mortals will find the timing suspicious.', 'Install', true)) act(A.installLeader(b.dataset.install!)); });
}

// ---------------- Laws ----------------
function fxChips(l: typeof LAWS[0]) {
  const fx = l.fx; const c: string[] = [];
  const add = (v: number | undefined, label: string, good = true, unit = '') => { if (v) c.push(`<span class="fx ${(v > 0) === good ? 'pos' : 'neg'}">${v > 0 ? '+' : ''}${v}${unit} ${label}</span>`); };
  add(fx.growth, 'growth', true, '%'); add(fx.revenue, 'revenue', true, '%'); add(fx.stability, 'stability'); add(fx.research, 'research', true, '%');
  add(fx.corruption, 'corruption', false); add(fx.readiness, 'readiness'); add(fx.divisionsPct, 'army', true, '%'); add(fx.pollution, 'pollution', false); add(fx.di, 'divine/mo'); add(fx.exposure, 'exposure/mo', false); add(fx.pc, 'PC/mo');
  if (fx.res) for (const k in fx.res) add((fx.res as any)[k], RES_INFO[k as keyof typeof RES_INFO].name);
  for (const f in fx.f || {}) { const v = (fx.f as any)[f]; c.push(`<span class="fx f ${v > 0 ? 'pos' : 'neg'}" style="--fc:${FACTION_INFO[f as keyof typeof FACTION_INFO].color}">${FACTION_INFO[f as keyof typeof FACTION_INFO].icon} ${v > 0 ? '+' : ''}${v}</span>`); }
  return c.join('');
}
function laws(root: HTMLElement) {
  const p = player();
  const tabs = ['Active', 'Economy', 'Society', 'Security', 'Environment', 'Governance'];
  const dem = isDem(p) && p.seats > 0;
  const list = state.lawTab === 'Active' ? LAWS.filter(l => p.laws.includes(l.id)) : LAWS.filter(l => l.cat === state.lawTab);
  root.innerHTML = `
  <div class="tabs">${tabs.map(t => `<button class="${t === state.lawTab ? 'on' : ''}" data-tab="${t}">${t}${t === 'Active' ? ` <b>${p.laws.length}</b>` : ''}</button>`).join('')}<div class="tabs-r">🎙 <b>${p.pc.toFixed(0)}</b> PC ${dem ? '· Laws go to a parliamentary vote' : '· You rule by decree (+30% cost)'}</div></div>
  <div class="laws">${list.map((l, i) => {
    const active = p.laws.includes(l.id);
    const why = active ? '' : A.canEnact(p, l);
    const sup = dem ? A.lawSupport(p, l, active) : 1;
    const cost = A.lawCost(p, l, active);
    return `<div class="law ${active ? 'active' : ''} ${why ? 'blocked' : ''} anim-in" style="--d:${i * 35}ms">
      <div class="law-icon">${l.icon}</div>
      <div class="law-b"><div class="law-name">${esc(l.name)} ${active ? '<span class="chip gold">IN FORCE</span>' : ''}</div><div class="law-desc">${esc(l.desc)}</div><div class="law-fx">${fxChips(l)}</div><div class="law-flavor">“${esc(l.flavor)}”</div></div>
      <div class="law-act">
        ${dem ? `<div class="support" data-tip="Projected support in parliament"><div class="sup-ring" style="--v:${sup * 100}"><span>${(sup * 100).toFixed(0)}%</span></div><small>support</small></div>` : ''}
        ${why ? `<div class="why">${esc(why)}</div>` : `<button class="btn ${active ? 'ghost' : ''}" data-law="${l.id}">${active ? 'Repeal' : dem ? 'Bring to vote' : 'Decree'} <small>${cost} PC</small></button>
        ${dem ? `<div class="law-mods"><button class="mini-btn" data-law="${l.id}" data-whip="1" data-tip="Whip the vote: +15 PC, +10% support">📣</button><button class="mini-btn gold" data-law="${l.id}" data-whisper="1" data-tip="Divine whisper: 10 DI, +3 exposure, +22% support">✨</button></div>` : ''}`}
      </div></div>`;
  }).join('') || '<div class="empty">No laws here.</div>'}</div>`;
  on(root, '[data-tab]', 'click', b => { state.lawTab = b.dataset.tab; sfx.click(); rerender(true); });
  on(root, 'button[data-law]', 'click', b => {
    const id = b.dataset.law!, active = p.laws.includes(id);
    const r = A.enactLaw(id, active, !!b.dataset.whip, !!b.dataset.whisper);
    if (!r.ok) { toast(r.msg, 'bad'); sfx.bad(); return; }
    voteModal(LAW_MAP[id], active, r.data, p).then(() => { updateHud(true); rerender(); });
  });
}

// ---------------- Economy ----------------
function economy(root: HTMLElement) {
  const p = player();
  const b = p.budget;
  const spend = b.military + b.welfare + b.education + b.infrastructure + b.research + 5;
  const interest = (p.debt / p.gdp) * 100 * 0.03;
  const bal = p.lastRevenue - p.lastExpense;
  const gp = p.growthParts || {};
  const maxG = Math.max(0.5, ...Object.values(gp).map(v => Math.abs(v as number)));
  const slider = (k: string, label: string, v: number, max: number, hint: string, icon: string) => `<div class="slider-row"><label>${icon} ${label}<small>${hint}</small></label><input type="range" min="0" max="${max}" step="0.1" value="${v}" data-b="${k}"/><b data-bv="${k}">${v.toFixed(1)}%</b><em>${fmtMoney((p.gdp * v) / 100)}</em></div>`;
  root.innerHTML = `
  <div class="grid-3">
    <div class="stat-big anim-in"><label>GDP</label><b>${fmtMoney(p.gdp)}</b><small class="${p.growth >= 0 ? 'pos' : 'neg'}">${fmtPct(p.growth)} / yr</small>${sparkline(p.history.gdp, 220, 46, '#5fd4ff')}</div>
    <div class="stat-big anim-in"><label>Budget balance</label><b class="${bal >= 0 ? 'pos' : 'neg'}">${fmtMoney(bal)}</b><small>${((bal / p.gdp) * 100).toFixed(1)}% of GDP per year</small><div class="rev-exp"><div><i class="pos">▲</i> ${fmtMoney(p.lastRevenue)}</div><div><i class="neg">▼</i> ${fmtMoney(p.lastExpense)}</div></div></div>
    <div class="stat-big anim-in"><label>National debt</label><b>${fmtMoney(p.debt)}</b><small>${((p.debt / p.gdp) * 100).toFixed(0)}% of GDP · reserves ${fmtMoney(p.treasury)}</small><div class="row-btns"><button class="btn small" data-repay="0.01">Repay 1% GDP</button><button class="btn small" data-repay="all">Repay max</button></div></div>
  </div>
  <div class="grid-2">
    <section class="card anim-in"><h4>The Budget <small>% of GDP per year</small></h4>
      ${slider('tax', 'Tax take', p.taxRate, 65, 'Higher = more revenue, angrier Capitalists, slower growth', '🏦')}
      <div class="divider"></div>
      ${slider('military', 'Military', b.military, 30, 'Army size, quality, Military faction', '🎖')}
      ${slider('welfare', 'Welfare', b.welfare, 25, 'Workers love it', '🫴')}
      ${slider('education', 'Education', b.education, 25, 'Progressives, growth', '🎓')}
      ${slider('infrastructure', 'Infrastructure', b.infrastructure, 25, 'Growth', '🏗')}
      ${slider('research', 'Research', b.research, 25, 'Tech level, wonders', '🔬')}
      <div class="budget-sum">Spending ${spend.toFixed(1)}% (incl. 5% admin) + interest ~${interest.toFixed(1)}% vs tax ${p.taxRate.toFixed(1)}%
        <div class="proj ${p.taxRate - spend - interest >= 0 ? 'pos' : 'neg'}">Projected: ${fmtPct(p.taxRate - spend - interest)} of GDP</div></div>
    </section>
    <section class="card anim-in"><h4>Why the economy moves <small>annual growth contributions</small></h4>
      <div class="waterfall">${Object.entries(gp).map(([k, v]) => `<div class="wf-row"><span>${k}</span><div class="wf-bar"><i class="${(v as number) >= 0 ? 'pos' : 'neg'}" style="${(v as number) >= 0 ? 'left:50%' : `right:50%`};width:${(Math.abs(v as number) / maxG) * 50}%"></i></div><b class="${(v as number) >= 0 ? 'pos' : 'neg'}">${fmtPct(v as number, 2)}</b></div>`).join('')}</div>
      <div class="hist-row"><div><label>Approval</label>${sparkline(p.history.approval, 150, 34, '#e8c372')}</div><div><label>Stability</label>${sparkline(p.history.stability, 150, 34, '#46c27a')}</div></div>
    </section>
  </div>
  <section class="card anim-in"><h4>Resources & World Market <small>production vs. demand · world price</small></h4>
    <div class="resources">${RES_KEYS.map(k => { const r = RES_INFO[k], bl = p.resBalance[k]; return `<div class="res-card" style="--rc:${r.color}"><div class="rc-i">${r.icon}</div><div class="rc-n">${r.name}</div><div class="rc-prod">${p.res[k].toFixed(0)}<small>output</small></div><div class="rc-bal ${bl >= 0 ? 'pos' : 'neg'}">${bl >= 0 ? 'Surplus' : 'Deficit'} ${Math.abs(bl).toFixed(1)}</div><div class="rc-price ${G.prices[k] > 1.1 ? 'neg' : G.prices[k] < 0.9 ? 'pos' : ''}">price ×${G.prices[k].toFixed(2)}</div></div>`; }).join('')}</div>
    <div class="dim">Net resource trade: <b class="${p.tradeIncome >= 0 ? 'pos' : 'neg'}">${fmtMoney(p.tradeIncome)}/yr</b>. Exports earn money and growth; shortages of food hurt stability.</div>
  </section>`;
  on(root, 'input[data-b]', 'input', (inp) => {
    const k = inp.dataset.b!, v = +(inp as HTMLInputElement).value;
    if (k === 'tax') A.setTax(v); else A.setBudget(k as any, v);
    $(`[data-bv=${k}]`, root).textContent = v.toFixed(1) + '%';
    sfx.tick();
  });
  on(root, 'input[data-b]', 'change', () => rerender());
  on(root, '[data-repay]', 'click', b => act(A.repayDebt(b.dataset.repay === 'all' ? Infinity : p.gdp * 0.01)));
}

// ---------------- Diplomacy ----------------
function diplomacy(root: HTMLElement) {
  const p = player();
  const tab = state.dipTab;
  const nations = majors().filter(n => n.code !== p.code).sort((a, b) => getRel(p.code, b.code) - getRel(p.code, a.code));
  let body = '';
  if (tab === 'nations') {
    body = `<div class="nlist">${nations.map((n, i) => { const r = getRel(p.code, n.code); const ch: string[] = [];
      if (atWar(p.code, n.code)) ch.push('⚔'); if (hasPact(p.code, n.code)) ch.push('🛡'); if (tradePartners(p.code).includes(n.code)) ch.push('🤝'); if (G.sanctions.includes(p.code + '>' + n.code)) ch.push('🚫');
      return `<div class="nrow anim-in" style="--d:${i * 12}ms" data-sel="${n.code}">${flag(n.iso2)}<b>${esc(n.name)}</b><span class="nr-ch">${ch.join(' ')}</span><div class="relbar sm"><i style="left:${(r + 100) / 2}%;background:${colorScale(r)}"></i></div><em style="color:${colorScale(r)}">${r.toFixed(0)}</em><small>#${rankOf(n.code)}</small></div>`; }).join('')}</div>`;
  } else if (tab === 'blocs') {
    body = `<div class="blocs">${Object.entries(BLOCS).map(([k, b]) => { const mem = majors().filter(m => m.blocs.includes(k)); const e = A.blocEligibility(k); const mine = p.blocs.includes(k);
      return `<div class="bloc ${mine ? 'mine' : ''} anim-in" style="--bc:${b.color}"><div class="bl-h"><b>${b.name}</b>${b.defense ? '<span class="chip blue">Collective defense</span>' : ''}</div><div class="bl-d">${b.desc}</div>
      <div class="bl-m">${mem.map(m => flag(m.iso2)).join('')}</div>
      ${mine ? `<button class="btn small ghost" data-leave="${k}">Leave</button>` : e.ok ? `<button class="btn small" data-join="${k}">Apply to join · ${Math.round(e.chance * 100)}% <small>30 PC</small></button><small class="dim">${e.why}</small>` : `<small class="neg">✖ ${e.why}</small>`}</div>`; }).join('')}</div>`;
  } else {
    const partners = tradePartners(p.code);
    body = `<div class="grid-2"><section class="card"><h4>Your trade partners (${partners.length})</h4>${partners.map(c => `<div class="nrow" data-sel="${c}">${flag(N(c).iso2)}<b>${esc(N(c).name)}</b><button class="btn small ghost" data-cancel="${c}">Cancel</button></div>`).join('') || '<div class="empty">None yet. Each agreement adds ~0.12% growth.</div>'}</section>
      <section class="card"><h4>Best prospects</h4>${nations.filter(n => !partners.includes(n.code)).map(n => ({ n, c: A.chances(n.code).trade })).sort((a, b) => b.c - a.c).slice(0, 10).map(({ n, c }) => `<div class="nrow">${flag(n.iso2)}<b>${esc(n.name)}</b><em>${Math.round(c * 100)}%</em><button class="btn small" data-trade="${n.code}">Propose</button></div>`).join('')}</section></div>
      <section class="card"><h4>Sanctions in force against you</h4>${G.sanctions.filter(s => s.endsWith('>' + p.code)).map(s => `<span class="chip orange">${flag(N(s.split('>')[0]).iso2)} ${esc(N(s.split('>')[0]).name)}</span>`).join(' ') || '<span class="dim">None. The world trades with you freely.</span>'}</section>`;
  }
  root.innerHTML = `<div class="tabs">${[['nations', 'Nations'], ['blocs', 'Blocs & Alliances'], ['trade', 'Trade & Sanctions']].map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}<div class="tabs-r">Click a nation to open it on the map</div></div>${body}`;
  on(root, '[data-tab]', 'click', b => { state.dipTab = b.dataset.tab; sfx.click(); rerender(true); });
  on(root, '[data-sel]', 'click', (b, e) => { if ((e.target as HTMLElement).closest('button')) return; MAP.select(b.dataset.sel!); MAP.focusNation(b.dataset.sel!); });
  on(root, '[data-join]', 'click', b => act(A.applyBloc(b.dataset.join!)));
  on(root, '[data-leave]', 'click', b => act(A.leaveBloc(b.dataset.leave!)));
  on(root, '[data-trade]', 'click', b => act(A.proposeTrade(b.dataset.trade!)));
  on(root, '[data-cancel]', 'click', b => act(A.cancelTrade(b.dataset.cancel!)));
}

// ---------------- War Room ----------------
function war(root: HTMLElement) {
  const p = player();
  const wars = A.playerWars();
  const targets = living().filter(n => n.code !== p.code && !atWar(p.code, n.code)).sort((a, b) => getRel(p.code, a.code) - getRel(p.code, b.code));
  root.innerHTML = `
  <div class="grid-3">
    <div class="stat-big anim-in"><label>Army</label><b>${p.divisions.toFixed(0)} <small>divisions</small></b><small>Quality ${p.quality.toFixed(2)} · Strength ${militaryStrength(p).toFixed(0)}</small>${bar(p.readiness, 100, '#e8b04a')}<small>Readiness ${p.readiness.toFixed(0)}%</small></div>
    <div class="stat-big anim-in"><label>Mobilization</label><b class="${p.mobilized ? 'neg' : ''}">${p.mobilized ? 'FULL' : 'Peacetime'}</b><small>${p.mobilized ? '+50% army over time · -2.5% GDP/yr upkeep' : 'Mobilize to expand the army for war'}</small><button class="btn ${p.mobilized ? 'ghost' : 'red'}" data-mob>${p.mobilized ? 'Demobilize' : 'Mobilize'}</button></div>
    <div class="stat-big anim-in"><label>Arsenal</label><b>${p.nukes ? '☢ ' + p.nukes : '—'}</b><small>${p.nukes ? 'Nuclear warheads' : p.nuclearProgram ? `Program ${p.nuclearProgram}/36 months` : 'No nuclear deterrent'}</small><small>War exhaustion ${p.warExhaustion.toFixed(0)}%</small>${bar(p.warExhaustion, 100, '#ff5a5a')}</div>
  </div>
  ${wars.map(w => {
    const mySide = w.sideA.includes(p.code) ? w.sideA : w.sideB, them = enemiesIn(w, p.code);
    const days = G.day - w.start;
    return `<section class="card war-card anim-in"><div class="war-h"><div class="war-sides"><div>${mySide.map(c => flag(N(c).iso2)).join('')}</div><b>VS</b><div>${them.map(c => flag(N(c).iso2)).join('')}</div></div><h3>${esc(w.name)}</h3><small>${Math.floor(days / 30)} months · your losses ${(w.casualties[p.code] || 0).toFixed(1)} div · theirs ${them.reduce((s, c) => s + (w.casualties[c] || 0), 0).toFixed(1)} div</small></div>
      <div class="fronts">${w.fronts.map((f, i) => {
        if (f.a !== p.code && f.d !== p.code) return '';
        const meA = f.a === p.code; const enemy = meA ? f.d : f.a;
        const myCtl = meA ? f.control : -f.control;
        const { sa, sd } = frontStrength(w, f);
        const mine = meA ? sa : sd, theirs = meA ? sd : sa;
        const lb = f.lastBattle;
        return `<div class="front"><div class="fr-h">${f.naval ? '⚓ Naval front' : '⛰ Land front'} vs ${flag(N(enemy).iso2)} <b>${esc(N(enemy).name)}</b><div class="stance"><button class="${f.stance[p.code] === 'push' ? 'on' : ''}" data-stance="push" data-w="${w.id}" data-f="${i}">⚔ Push</button><button class="${f.stance[p.code] !== 'push' ? 'on' : ''}" data-stance="hold" data-w="${w.id}" data-f="${i}">🛡 Hold</button></div></div>
          <div class="tug"><div class="tug-l">${myCtl < 0 ? `They hold ${(-myCtl).toFixed(0)}% of your land` : 'Your land secure'}</div><div class="tug-bar"><i style="left:${50 + myCtl / 2}%"></i><span class="t-me" style="width:${50 + myCtl / 2}%"></span></div><div class="tug-r">${myCtl > 0 ? `You hold ${myCtl.toFixed(0)}% of their land` : 'Their land intact'}</div></div>
          <div class="fr-str">Strength <b class="pos">${mine.toFixed(0)}</b> vs <b class="neg">${theirs.toFixed(0)}</b> · odds ${((mine / (mine + theirs)) * 100).toFixed(0)}%</div>
          <div class="dice-zone" data-dz="${w.id}-${i}">${lb ? diceHtml(meA ? lb.aRolls : lb.dRolls, meA ? lb.dRolls : lb.aRolls, false) : '<small class="dim">Awaiting battle…</small>'}</div>
        </div>`;
      }).join('')}</div>
      <div class="war-actions">
        <div class="strikes">${them.map(t => `<div class="strike-row">${flag(N(t).iso2)} <button class="btn small" data-strike="air" data-t="${t}" data-tip="Air raid: 0.05% GDP, -3 readiness. Destroys enemy divisions.">✈ Air raid</button><button class="btn small" data-strike="missile" data-t="${t}" data-tip="Missile barrage: 0.15% GDP. Hurts army, economy & stability. World disapproves.">🚀 Missiles</button>${p.nukes ? `<button class="btn small nuke" data-strike="nuke" data-t="${t}">☢ NUCLEAR</button>` : ''}</div>`).join('')}</div>
        <div class="peace"><h5>Negotiate</h5>${(['white', 'reparations', 'cede', 'puppet', 'annex'] as const).map(t => { const c = peaceChance(w, p.code, them[0], t); return `<button class="btn small ${t === 'annex' ? 'gold' : 'ghost'}" data-peace="${t}" data-w="${w.id}" ${c <= 0 ? 'disabled' : ''}>${{ white: '🕊 White peace', reparations: '💰 Reparations', cede: '🏳 Take occupied land', puppet: '🧷 Make them a client', annex: '🏴 Annex' }[t]} <em>${Math.round(c * 100)}%</em></button>`; }).join('')}<button class="btn small red ghost" data-surrender="${w.id}">Surrender</button></div>
      </div></section>`;
  }).join('') || '<section class="card anim-in"><div class="empty big">🕊 Your nation is at peace.</div></section>'}
  <section class="card anim-in"><h4>Declare war</h4><div class="row"><select data-wt>${targets.map(n => `<option value="${n.code}" ${state.warTarget === n.code ? 'selected' : ''}>${esc(n.name)} (rel ${getRel(p.code, n.code).toFixed(0)}${G.casusBelli.some(c => c.startsWith(p.code + '>' + n.code)) ? ', casus belli' : ''})</option>`).join('')}</select><button class="btn red" data-declare>⚔ Declare War</button></div><small class="dim">Tip: use Intelligence to fabricate a casus belli first, or the world will condemn you.</small></section>`;
  on(root, '[data-mob]', 'click', () => act(A.toggleMobilize()));
  on(root, '[data-stance]', 'click', b => { A.setStance(b.dataset.w!, +b.dataset.f!, b.dataset.stance as any); sfx.click(); rerender(); });
  on(root, '[data-strike]', 'click', async b => {
    const k = b.dataset.strike as any;
    if (k === 'nuke' && !(await confirmModal('☢ NUCLEAR LAUNCH', `<div class="nuke-warn">Launch a nuclear weapon at <b>${esc(N(b.dataset.t!).name)}</b>?<br><br>Every nation will turn against you. They may retaliate. Three detonations bring nuclear winter.</div>`, 'LAUNCH', true))) return;
    act(A.playerStrike(b.dataset.t!, k));
  });
  on(root, '[data-peace]', 'click', b => act(A.offerPeace(b.dataset.w!, b.dataset.peace as any)));
  on(root, '[data-surrender]', 'click', async b => { if (await confirmModal('Surrender', 'Accept defeat and cede the land the enemy occupies?', 'Surrender', true)) act(A.surrender(b.dataset.surrender!)); });
  on(root, '[data-wt]', 'change', b => (state.warTarget = (b as HTMLSelectElement).value));
  on(root, '[data-declare]', 'click', async () => {
    const t = ($('[data-wt]', root) as HTMLSelectElement).value; if (!t) return;
    if (await confirmModal('Declare War', `Declare war on <b>${esc(N(t).name)}</b>? Their allies may join against you.`, 'Declare War', true)) act(A.playerDeclareWar(t));
  });
}
bus.on('battle', (d: any) => {
  if (current?.id !== 'war') return;
  const w = d.war, f = d.front; const i = w.fronts.indexOf(f);
  const dz = document.querySelector(`[data-dz="${w.id}-${i}"]`); if (!dz) return;
  const meA = f.a === G.player; const lb = f.lastBattle;
  dz.innerHTML = diceHtml(meA ? lb.aRolls : lb.dRolls, meA ? lb.dRolls : lb.aRolls, true);
});

// ---------------- Intelligence ----------------
function intel(root: HTMLElement) {
  const p = player();
  const targets = majors().filter(n => n.code !== p.code).sort((a, b) => a.name.localeCompare(b.name));
  state.intelTarget ||= targets.sort((a, b) => getRel(p.code, a.code) - getRel(p.code, b.code))[0]?.code;
  const T = N(state.intelTarget);
  const cd = (p.spyCooldown || 0) - G.day;
  root.innerHTML = `
  <div class="intel-top anim-in">
    <div class="radar"><div class="sweep"></div>${flag(T.iso2, 'radar-flag')}</div>
    <div><label>Target</label><select data-it>${targets.map(n => `<option value="${n.code}" ${n.code === T.code ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select>
    <div class="intel-dossier"><b>${esc(T.leader.name)}</b> · stability ${T.stability.toFixed(0)} · tech ${T.techLevel.toFixed(0)} · relations ${getRel(p.code, T.code).toFixed(0)}
    ${G.intelReveal > 0 && T.aiPlan ? `<div class="neg">👁 Prophetic vision: ${esc(T.name)} plans war on ${esc(N(T.aiPlan.target).name)} around ${fmtDate(T.aiPlan.at)}</div>` : ''}</div>
    <div class="dim">Intelligence chief: ${p.cabinet.intel ? esc(p.cabinet.intel.name) + ' ' + skill(p.cabinet.intel.skill) : 'vacant'} ${cd > 0 ? `· <span class="neg">Agents regrouping: ${cd} days</span>` : '· <span class="pos">Agents ready</span>'}</div></div>
  </div>
  <div class="ops">${A.INTEL_OPS.map((o, i) => `<div class="op anim-in" style="--d:${i * 40}ms"><div class="op-i">${o.icon}</div><b>${o.name}</b><p>${o.desc}</p><div class="op-f"><span class="odds">${Math.round(intelChance(p, T) * 100)}% success</span><button class="btn small" data-op="${o.id}" ${cd > 0 ? 'disabled' : ''}>Execute · ${o.pc} PC</button></div></div>`).join('')}</div>
  ${G.intelReveal > 0 ? `<section class="card anim-in"><h4>👁 Prophetic Dream: all war plans</h4>${majors().filter(n => n.aiPlan).map(n => `<div>${flag(n.iso2)} ${esc(n.name)} → ${esc(N(n.aiPlan!.target).name)} (${fmtDate(n.aiPlan!.at)})</div>`).join('') || '<div class="dim">No nation plans war right now.</div>'}</section>` : ''}`;
  on(root, '[data-it]', 'change', b => { state.intelTarget = (b as HTMLSelectElement).value; rerender(); });
  on(root, '[data-op]', 'click', b => act(A.runIntel(b.dataset.op!, state.intelTarget)));
}

// ---------------- Projects ----------------
function projects(root: HTMLElement) {
  const p = player();
  root.innerHTML = `<div class="tabs-r">Tech level <b>${p.techLevel.toFixed(1)}</b> · Projects are paid upfront (% of GDP). World Wonders go only to the first nation to finish.</div>
  <div class="projects">${PROJECTS.map((d, i) => {
    const mine = p.projects.find(x => x.id === d.id);
    const owner = G.wonders[d.id];
    const rivals = d.world ? living().filter(n => n.code !== p.code && n.projects.some(x => x.id === d.id && !x.done)) : [];
    const pct = mine ? (mine.done ? 100 : (mine.progress / d.months) * 100) : 0;
    const locked = p.techLevel < d.tech;
    return `<div class="proj ${d.world ? 'wonder' : ''} ${mine?.done ? 'done' : ''} ${locked ? 'locked' : ''} anim-in" style="--d:${i * 30}ms">
      <div class="pj-ring" style="--v:${pct}"><span>${d.icon}</span></div>
      <div class="pj-b"><b>${d.name}</b>${d.world ? '<span class="chip gold">WORLD WONDER</span>' : ''}<p>${d.desc}</p>
      <small>${fmtMoney((p.gdp * d.costPct) / 100)} · ${d.months} months · tech ${d.tech}</small>
      ${owner ? `<div class="${owner === p.code ? 'pos' : 'neg'}">Built by ${esc(N(owner).name)}</div>` : rivals.length ? `<div class="neg">Rivals building: ${rivals.map(r => flag(r.iso2)).join(' ')}</div>` : ''}
      </div>
      <div class="pj-a">${mine?.done ? '<span class="chip gold">✔ Complete</span>' : mine ? `<div>${mine.progress}/${d.months} mo</div><button class="btn small" data-rush="${d.id}">⚡ Rush (25%)</button>` : owner ? '' : `<button class="btn small" data-start="${d.id}" ${locked ? 'disabled' : ''}>${locked ? '🔒 Tech ' + d.tech : 'Build'}</button>`}</div>
    </div>`;
  }).join('')}</div>`;
  on(root, '[data-start]', 'click', b => act(A.startProject(b.dataset.start!)));
  on(root, '[data-rush]', 'click', b => act(A.rushProject(b.dataset.rush!)));
}

// ---------------- Divine ----------------
function divine(root: HTMLElement) {
  const p = player();
  const others = majors().filter(n => n.code !== p.code).sort((a, b) => a.name.localeCompare(b.name));
  const enemies = A.enemyList();
  root.innerHTML = `
  <div class="divine-top anim-in">
    <div class="big-orb"><div class="bo-fill" style="height:${(G.divine.influence / G.divine.maxInfluence) * 100}%"></div><div class="bo-v">${G.divine.influence.toFixed(0)}<small>Divine Influence</small></div></div>
    <div class="div-text"><h3>You are the unseen hand.</h3><p>The faithful feed your power. Every miracle risks discovery. Keep <b>Exposure</b> low: free presses dig and censorship hides. At 100%, the mortals learn what you are${G.mode === 'objective' ? ' and your reign ends' : ''}.</p>
      <div class="exp-meter"><label>Exposure</label><div class="em-track"><i style="width:${G.divine.exposure}%"></i><span style="left:50%">Rumors</span><span style="left:75%">Investigations</span></div><b>${G.divine.exposure.toFixed(0)}%</b></div>
      <div class="row"><label>Target nation:</label><select data-dt><option value="">—</option>${others.map(n => `<option value="${n.code}" ${state.divineTarget === n.code ? 'selected' : ''}>${enemies.includes(n.code) ? '⚔ ' : ''}${esc(n.name)}</option>`).join('')}</select></div>
    </div>
    <div class="big-eye ${G.divine.exposure > 75 ? 'danger' : G.divine.exposure > 50 ? 'warn' : ''}"><div class="be-iris" style="transform:scale(${0.4 + G.divine.exposure / 140})"></div></div>
  </div>
  <div class="tarot">${DIVINE.map((d, i) => `<div class="card-t ${G.divine.influence < d.cost ? 'poor' : ''} anim-in" style="--d:${i * 60}ms"><div class="ct-inner"><div class="ct-num">${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][i]}</div><div class="ct-icon">${d.icon}</div><b>${d.name}</b><p>${d.desc}</p><div class="ct-cost"><span class="gold">✦ ${d.cost}</span><span class="${d.exposure > 0 ? 'neg' : 'pos'}">👁 ${d.exposure > 0 ? '+' : ''}${d.exposure}</span></div>${d.target ? `<small>${d.target === 'war' ? 'Target: an enemy at war' : 'Needs a target'}</small>` : ''}<button class="btn gold small" data-dv="${d.id}">Invoke</button></div></div>`).join('')}</div>`;
  on(root, '[data-dt]', 'change', b => (state.divineTarget = (b as HTMLSelectElement).value));
  on(root, '[data-dv]', 'click', b => {
    const d = DIVINE.find(x => x.id === b.dataset.dv)!;
    const r = A.divine(d.id, d.target ? state.divineTarget || undefined : undefined);
    if (r.ok) { sfx.divine(); document.body.classList.remove('divine-flash'); void document.body.offsetWidth; document.body.classList.add('divine-flash'); toast(r.msg, 'gold', d.icon); if (d.target) MAP.focusNation(state.divineTarget, 1000); else MAP.focusNation(G.player, 1000); updateHud(true); rerender(); }
    else { toast(r.msg, 'bad'); sfx.bad(); }
  });
}

// ---------------- Destiny ----------------
function destiny(root: HTMLElement) {
  const p = player();
  const ranking = powerRanking().slice(0, 15);
  const maxP = power(ranking[0]);
  const left = G.endDay - G.day;
  root.innerHTML = `
  <div class="grid-2">
    <section class="card anim-in"><h4>${G.mode === 'objective' ? `Destiny of ${esc(p.name)}` : 'Suggested ambitions'} ${G.mode === 'objective' ? `<small>${Math.max(0, Math.floor(left / 365))}y ${Math.floor((Math.max(0, left) % 365) / 30)}m remaining</small>` : '<small>Eternity mode: no deadline</small>'}</h4>
      <div class="objs">${G.objectives.map((o, i) => `<div class="obj ${o.done ? 'done' : ''} anim-in" style="--d:${i * 70}ms"><div class="ob-check">${o.done ? '✦' : '◇'}</div><div class="ob-b"><b>${esc(o.text)}</b><small>${o.kind === 'maintain' ? 'Must hold true' : 'Achieve once'}</small>${bar(o.progress * 100, 100, o.done ? 'var(--gold)' : 'var(--cyan)')}</div><em>${Math.round(o.progress * 100)}%</em></div>`).join('')}</div>
      <div class="ledger"><div><label>Battles</label><b>${G.stats.battles}</b></div><div><label>Laws passed</label><b>${G.stats.lawsPassed}</b></div><div><label>Divine acts</label><b>${G.stats.divineActs}</b></div><div><label>Power rank</label><b>#${rankOf(p.code)}</b></div></div>
    </section>
    <section class="card anim-in"><h4>World Power Rankings</h4>
      <div class="ranks">${ranking.map((n, i) => `<div class="rank ${n.code === p.code ? 'me' : ''}" data-sel="${n.code}"><span class="rk">${i + 1}</span>${flag(n.iso2)}<b>${esc(n.name)}</b><div class="rk-bar"><i style="width:${(power(n) / maxP) * 100}%;background:${n.color}"></i></div><em>${power(n).toFixed(0)}</em></div>`).join('')}</div>
      ${rankOf(p.code) > 15 ? `<div class="rank me"><span class="rk">${rankOf(p.code)}</span>${flag(p.iso2)}<b>${esc(p.name)}</b><em>${power(p).toFixed(0)}</em></div>` : ''}
      <h4 style="margin-top:14px">World Wonders</h4>${PROJECTS.filter(x => x.world).map(w => `<div class="wonder-row">${w.icon} ${w.name}: ${G.wonders[w.id] ? `${flag(N(G.wonders[w.id]).iso2)} <b>${esc(N(G.wonders[w.id]).name)}</b>` : '<span class="dim">unclaimed</span>'}</div>`).join('')}
    </section>
  </div>`;
  on(root, '[data-sel]', 'click', b => { MAP.select(b.dataset.sel!); MAP.focusNation(b.dataset.sel!); });
}

export const PANELS: Record<string, Panel> = {
  politics: { id: 'politics', title: 'Politics', icon: '🏛', sub: 'Leaders, cabinet, parliament & factions', render: politics },
  laws: { id: 'laws', title: 'Legislature', icon: '📜', sub: 'Enact and repeal the laws of the land', render: laws },
  economy: { id: 'economy', title: 'Treasury', icon: '💰', sub: 'Budget, taxes, growth and resources', render: economy },
  diplomacy: { id: 'diplomacy', title: 'Diplomacy', icon: '🌐', sub: 'Nations, blocs, trade and sanctions', render: diplomacy },
  war: { id: 'war', title: 'War Room', icon: '⚔', sub: 'Fronts, strikes and peace terms', render: war },
  intel: { id: 'intel', title: 'Intelligence', icon: '👁', sub: 'Covert operations abroad', render: intel },
  projects: { id: 'projects', title: 'Great Projects', icon: '🏗', sub: 'National projects and World Wonders', render: projects },
  divine: { id: 'divine', title: 'Divine Powers', icon: '✨', sub: 'Miracles, curses and the art of not getting caught', render: divine },
  destiny: { id: 'destiny', title: 'Destiny', icon: '🎯', sub: 'Objectives and the world order', render: destiny },
};
export { clamp, dayToDate, occupationOf, majors, Party };
