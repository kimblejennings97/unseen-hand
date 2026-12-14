import type { Law } from '../data/laws';
import type { GameEvent } from '../data/events';
import { G, N, player, enemiesIn } from '../engine/query';
import { applyFx } from '../engine/sim';
import { makePeace, type PeaceTerms } from '../engine/war';
import type { Nation } from '../engine/types';
import { bus, fmtDate } from '../engine/util';
import { $, el, esc, flag } from './dom';
import { sfx } from './audio';
import { portrait } from './portrait';
import { hemicycle, partySeats } from './panels';
import { setSpeed, MAP, updateHud } from './hud';

let host: HTMLElement;
const queue: (() => Promise<void>)[] = [];
let busy = false;
function enqueue(fn: () => Promise<void>) { queue.push(fn); pump(); }
async function pump() {
  if (busy) return;
  const f = queue.shift(); if (!f) return;
  busy = true;
  const wasPaused = G.paused;
  setSpeed(0);
  await f();
  busy = false;
  if (!wasPaused && !G.outcome && !queue.length) setSpeed(G.speed || 1);
  pump();
}

function modal(html: string, cls = ''): { root: HTMLElement; close: () => Promise<void> } {
  host ||= document.getElementById('modal-host')!;
  const root = el(`<div class="modal-wrap ${cls}"><div class="modal">${html}</div></div>`);
  host.appendChild(root);
  requestAnimationFrame(() => root.classList.add('in'));
  return { root, close: () => new Promise(r => { root.classList.remove('in'); root.classList.add('out'); setTimeout(() => { root.remove(); r(); }, 350); }) };
}

export function confirmModal(title: string, html: string, okLabel = 'Confirm', danger = false): Promise<boolean> {
  return new Promise(res => {
    const m = modal(`<h3 class="m-title">${title}</h3><div class="m-body">${html}</div><div class="m-btns"><button class="btn ghost" data-n>Cancel</button><button class="btn ${danger ? 'red' : 'gold'}" data-y>${okLabel}</button></div>`, 'confirm');
    $('[data-y]', m.root).onclick = () => { m.close(); res(true); };
    $('[data-n]', m.root).onclick = () => { m.close(); res(false); };
  });
}

// ---------------- Newspaper events ----------------
bus.on('event', (e: GameEvent) => enqueue(() => new Promise(res => {
  const p = player();
  sfx.whoosh();
  const m = modal(`
    <div class="paper">
      <div class="masthead"><span>${fmtDate(G.day, true)}</span><b>${esc(e.paper)}</b><span>${esc(p.name)} Edition</span></div>
      <div class="pp-rule"></div>
      <h1 class="headline">${esc(e.headline)}</h1>
      <div class="pp-body"><div class="pp-img">${e.icon}</div><p>${esc(e.body.replace(/\{name\}/g, p.name))}</p></div>
      <div class="pp-rule"></div>
      <div class="pp-choices">${e.choices.map((c, i) => `<button class="choice" data-i="${i}"><b>${esc(c.label)}</b>${c.hint ? `<small>${esc(c.hint)}</small>` : ''}</button>`).join('')}</div>
    </div>`, 'paper-wrap');
  m.root.querySelectorAll('.choice').forEach(b => b.addEventListener('click', () => {
    const c = e.choices[+(b as HTMLElement).dataset.i!];
    if (c.fx.di && G.divine.influence < -c.fx.di) { sfx.bad(); b.classList.add('shake-x'); return; }
    sfx.stamp();
    applyFx(p, c.fx, c.tempGrowth, e.headline);
    c.run?.();
    b.classList.add('picked');
    m.root.querySelector('.paper')!.insertAdjacentHTML('beforeend', `<div class="stamp">DECIDED</div>`);
    updateHud(true);
    setTimeout(() => m.close().then(res), 900);
  }));
})));

// ---------------- Vote ----------------
export function voteModal(law: Law, repeal: boolean, r: any, p: Nation): Promise<void> {
  return new Promise(res => {
    if (r.decree) {
      sfx.stamp();
      const m = modal(`<div class="decree"><div class="dc-seal">${flag(p.iso2)}</div><h3>ROYAL DECREE</h3><p>${repeal ? 'Hereby repealed' : 'Hereby enacted'}:</p><h2>${law.icon} ${esc(law.name)}</h2><div class="stamp big">DECREED</div></div>`, 'vote');
      setTimeout(() => m.close().then(res), 1600);
      return;
    }
    const seats = r.seats as number;
    // Seats ordered left→right by party; votes assigned by party sympathy roughly: color aye/nay at random distribution consistent with totals
    const order = partySeats(p).map(s => s.color);
    const labels: string[] = Array(seats).fill('nay');
    const idx = [...Array(seats).keys()].sort(() => Math.random() - 0.5);
    idx.slice(0, r.ayes).forEach(i => (labels[i] = 'aye'));
    idx.slice(r.ayes, r.ayes + r.abst).forEach(i => (labels[i] = 'abs'));
    const m = modal(`<div class="vote">
      <h3>${repeal ? 'Motion to repeal' : 'Parliament votes on'}</h3><h2>${law.icon} ${esc(law.name)}</h2>
      <div class="vote-hemi">${hemicycle(order.map(c => ({ color: c })), 420, false)}</div>
      <div class="tally"><div class="aye"><b data-ay>0</b><small>AYE</small></div><div class="abs"><b data-ab>0</b><small>ABSTAIN</small></div><div class="nay"><b data-ny>0</b><small>NAY</small></div></div>
      <div class="vote-res"></div></div>`, 'vote');
    const circles = Array.from(m.root.querySelectorAll('.vote-hemi circle')) as SVGCircleElement[];
    let a = 0, n = 0, ab = 0, i = 0;
    const per = Math.max(1, Math.ceil(seats / 90));
    const iv = setInterval(() => {
      for (let k = 0; k < per && i < seats; k++, i++) {
        const c = circles[i]; const l = labels[i];
        c.style.fill = l === 'aye' ? '#46d27a' : l === 'nay' ? '#ff4a4a' : '#777';
        c.classList.add('voted');
        if (l === 'aye') a++; else if (l === 'nay') n++; else ab++;
      }
      $('[data-ay]', m.root).textContent = String(a); $('[data-ny]', m.root).textContent = String(n); $('[data-ab]', m.root).textContent = String(ab);
      if (i % 12 === 0) sfx.tick();
      if (i >= seats) {
        clearInterval(iv);
        setTimeout(() => {
          sfx.stamp(); r.passed ? setTimeout(() => sfx.good(), 200) : setTimeout(() => sfx.bad(), 200);
          $('.vote-res', m.root).innerHTML = `<div class="stamp big ${r.passed ? 'ok' : 'no'}">${r.passed ? (repeal ? 'REPEALED' : 'PASSED') : 'REJECTED'}</div>`;
          m.root.querySelector('.modal')!.classList.add('thud');
          setTimeout(() => m.close().then(res), 1700);
        }, 300);
      }
    }, 22);
  });
}

// ---------------- Election ----------------
bus.on('election', (d: any) => enqueue(() => new Promise(res => {
  const p = player();
  const parties = [...p.parties].sort((a, b) => b.vote - a.vote);
  const winner = p.parties.find(x => x.id === d.winner)!;
  sfx.fanfare();
  const m = modal(`<div class="election">
    <div class="el-kicker">🗳 ELECTION NIGHT · ${fmtDate(G.day, true)}</div>
    <h2>${esc(p.name)} has voted</h2>
    <div class="el-hemi">${hemicycle(partySeats(p), 440, true)}</div>
    <div class="el-bars">${parties.map((pt, i) => `<div class="el-bar"><span>${esc(pt.short)}</span><div class="eb-track"><i style="--w:${(pt.vote * 100).toFixed(1)}%;background:${pt.color};animation-delay:${300 + i * 150}ms"></i></div><b>${(pt.vote * 100).toFixed(1)}%</b><em>${pt.seats}</em></div>`).join('')}</div>
    <div class="el-win" style="--pc:${winner.color}">${portrait(winner.leader, 84, p.region)}<div><small>${d.changed ? 'NEW GOVERNMENT' : 'GOVERNMENT RE-ELECTED'}</small><h3>${esc(winner.name)}</h3><b>${esc(winner.leader.name)}</b> becomes head of government</div></div>
    <div class="m-btns"><button class="btn gold" data-ok>Continue</button></div></div>`, 'elect');
  if (d.changed) setTimeout(() => confetti(m.root), 1200);
  $('[data-ok]', m.root).onclick = () => { m.close().then(res); MAP.recolor(); };
})));

function confetti(root: HTMLElement) {
  const box = el(`<div class="confetti"></div>`); root.appendChild(box);
  for (let i = 0; i < 80; i++) box.insertAdjacentHTML('beforeend', `<i style="left:${Math.random() * 100}%;background:hsl(${Math.random() * 360},80%,60%);animation-delay:${Math.random() * 0.6}s;animation-duration:${1.6 + Math.random() * 1.4}s;--x:${(Math.random() - 0.5) * 200}px"></i>`);
}

// ---------------- Alerts ----------------
bus.on('alert', (a: any) => {
  if (a.small) { import('./dom').then(d => d.toast(`<b>${a.title}</b> ${a.text}`, 'info', a.icon)); return; }
  enqueue(() => new Promise(res => {
    sfx.war();
    const m = modal(`<div class="alert"><div class="al-icon">${a.icon}</div><h2>${esc(a.title)}</h2><p>${a.text}</p><div class="m-btns"><button class="btn gold" data-ok>Understood</button></div></div>`, 'alert-wrap');
    $('[data-ok]', m.root).onclick = () => m.close().then(res);
  }));
});

// ---------------- Capitulation (player dictates) ----------------
bus.on('capitulation', (d: any) => enqueue(() => new Promise(res => {
  const w = G.wars.find(x => x.id === d.war); if (!w) return res();
  const L = N(d.loser);
  sfx.fanfare();
  const opts: [PeaceTerms, string, string][] = [['annex', '🏴 Annex', 'Absorb the entire nation into yours. The world will be alarmed.'], ['puppet', '🧷 Client state', 'They keep their flag but follow your lead and pay tribute.'], ['cede', '🏳 Take occupied land', 'Keep the territory your armies hold.'], ['reparations', '💰 Reparations', 'They pay 10% of their GDP to you.'], ['white', '🕊 Mercy', 'Return to pre-war borders. The world respects restraint.']];
  const m = modal(`<div class="capit"><div class="cp-flag">${flag(L.iso2, 'bigflag')}</div><h2>${esc(L.name)} CAPITULATES</h2><p>Their armies are broken. Dictate the terms of surrender.</p>
    <div class="terms">${opts.map(([k, t, dsc]) => `<button class="term" data-t="${k}"><b>${t}</b><small>${dsc}</small></button>`).join('')}</div></div>`, 'capit-wrap');
  m.root.querySelectorAll('.term').forEach(b => b.addEventListener('click', () => {
    const t = (b as HTMLElement).dataset.t as PeaceTerms;
    sfx.stamp();
    makePeace(w, G.player, d.loser, t);
    if (t === 'annex') G.nations && Object.values(G.nations).forEach(n => n.major && n.code !== G.player && (G.relations[[n.code, G.player].sort().join('|')] = (G.relations[[n.code, G.player].sort().join('|')] ?? 0) - 15));
    if (t === 'white') Object.values(G.nations).forEach(n => n.major && n.code !== G.player && (G.relations[[n.code, G.player].sort().join('|')] = Math.min(100, (G.relations[[n.code, G.player].sort().join('|')] ?? 0) + 8)));
    MAP.recolor();
    m.close().then(res);
  }));
})));

// ---------------- Unmasked / Game over ----------------
bus.on('unmasked', () => enqueue(() => new Promise(res => {
  sfx.nuke();
  const p = player();
  if (G.mode === 'sandbox') {
    G.divine.influence = 0; G.divine.maxInfluence = 40; p.stability = Math.max(5, p.stability - 30);
    Object.values(p.factions).forEach(f => (f.approval *= 0.6));
  }
  const m = modal(`<div class="unmask"><div class="um-eye"><i></i></div><h1>YOU HAVE BEEN SEEN</h1><p>A whistleblower, a leaked file, a photograph that should not exist. The world now knows that ${esc(p.name)} is steered by something that is not human.</p>${G.mode === 'sandbox' ? '<p class="gold">Your powers are crippled and your nation is in turmoil, but in Eternity mode the game goes on.</p>' : ''}<div class="m-btns"><button class="btn red" data-ok>Face the consequences</button></div></div>`, 'unmask-wrap');
  $('[data-ok]', m.root).onclick = () => m.close().then(res);
})));

bus.on('gameover', (d: any) => enqueue(() => new Promise(() => {
  const p = player();
  d.outcome === 'victory' ? sfx.fanfare() : sfx.bad();
  const m = modal(`<div class="gameover ${d.outcome}"><div class="go-rays"></div><div class="go-flag">${flag(p.iso2, 'bigflag')}</div><h1>${d.outcome === 'victory' ? 'DESTINY FULFILLED' : 'DOMINION LOST'}</h1><p>${esc(d.text)}</p>
    <div class="ledger"><div><label>Date</label><b>${fmtDate(G.day, true)}</b></div><div><label>GDP</label><b>×${(p.gdp / p.gdp0).toFixed(2)}</b></div><div><label>Battles</label><b>${G.stats.battles}</b></div><div><label>Divine acts</label><b>${G.stats.divineActs}</b></div></div>
    <div class="objs">${G.objectives.map(o => `<div class="obj ${o.done ? 'done' : ''}"><div class="ob-check">${o.done ? '✦' : '✗'}</div><div class="ob-b"><b>${esc(o.text)}</b></div></div>`).join('')}</div>
    <div class="m-btns"><button class="btn ghost" data-sb>Keep playing (Eternity)</button><button class="btn gold" data-ok>Return to title</button></div></div>`, 'go-wrap');
  if (d.outcome === 'victory') confetti(m.root);
  $('[data-ok]', m.root).onclick = () => { localStorage.removeItem('uh_save'); location.reload(); };
  $('[data-sb]', m.root).onclick = () => { G.mode = 'sandbox'; G.outcome = undefined; m.close(); busy = false; setSpeed(1); };
})));
bus.on('apocalypse', () => { G.mode = 'objective'; import('../engine/sim').then(s => s.endGame('defeat', 'Nuclear fire has consumed civilization. There is no one left to rule.')); });

// ---------------- Dice ----------------
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const face = (v: number) => `<div class="face">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[v].includes(i) ? 'pip' : ''}"></i>`).join('')}</div>`;
export function diceHtml(mine: number[], theirs: number[], roll: boolean) {
  const n = Math.min(mine.length, theirs.length);
  const die = (v: number, cls: string, i: number, win: boolean) => `<div class="die ${cls} ${roll ? 'roll' : ''} ${i < n ? (win ? 'win' : 'lose') : 'idle'}" style="animation-delay:${i * 90}ms">${face(v)}</div>`;
  return `<div class="dice"><div class="dice-side me">${mine.map((v, i) => die(v, 'mine', i, i < n && v > theirs[i] === (true))).join('')}</div><span class="vs">⚔</span><div class="dice-side them">${theirs.map((v, i) => die(v, 'theirs', i, i < n && v >= mine[i])).join('')}</div></div>`;
}
let lastDiceToast = 0;
bus.on('battle', (d: any) => {
  if (performance.now() - lastDiceToast < 7000 || document.querySelector('.p-war')) return;
  lastDiceToast = performance.now();
  const f = d.front, lb = f.lastBattle;
  const meA = f.a === G.player; const enemy = meA ? f.d : f.a;
  const box = $('#dicetoast');
  box.innerHTML = `<div class="dt-h">⚔ Battle vs ${flag(N(enemy).iso2)} ${esc(N(enemy).name)}</div>${diceHtml(meA ? lb.aRolls : lb.dRolls, meA ? lb.dRolls : lb.aRolls, true)}<div class="dt-r ${(meA ? lb.dLoss - lb.aLoss : lb.aLoss - lb.dLoss) >= 0 ? 'pos' : 'neg'}">${(meA ? lb.dLoss - lb.aLoss : lb.aLoss - lb.dLoss) >= 0 ? 'Victory on the field' : 'Our lines fall back'}</div>`;
  box.classList.remove('on'); void box.offsetWidth; box.classList.add('on');
  sfx.dice();
  clearTimeout((box as any)._t); (box as any)._t = setTimeout(() => box.classList.remove('on'), 4200);
});

// ---------------- Help ----------------
bus.on('help', () => enqueue(() => new Promise(res => {
  const m = modal(`<div class="help"><h2>How to rule unseen</h2>
  <div class="help-grid">
   <div><b>⏯ Time</b><p>Space pauses. 1–4 set speed. Events, elections and wars happen on the calendar.</p></div>
   <div><b>🗺 The Map</b><p>Click a nation to inspect it and act on it. Double-click zooms. Switch map modes on the left.</p></div>
   <div><b>🏛 The Desk</b><p>Q–O open your tools: Politics, Laws, Treasury, Diplomacy, War, Intel, Projects, Divine, Destiny.</p></div>
   <div><b>🎙 Political Capital</b><p>Spend it to pass laws, appoint ministers and make deals. It refills with approval.</p></div>
   <div><b>✦ Divine Influence</b><p>Your godly power: rig elections, force laws, work miracles, smite armies.</p></div>
   <div><b>👁 Exposure</b><p>Every miracle risks discovery. At 100% you are unmasked. Censorship hides you; a free press hunts you.</p></div>
   <div><b>⚔ War</b><p>Fronts move with strength and Risk-style dice. Occupy 85% of a nation and it capitulates.</p></div>
   <div><b>☎ Hotline</b><p>Foreign leaders call with deals, alliance requests and peace offers. Answer before they expire.</p></div>
  </div><div class="m-btns"><button class="btn gold" data-ok>Begin</button></div></div>`, 'help-wrap');
  $('[data-ok]', m.root).onclick = () => m.close().then(res);
})));

bus.on('project', () => sfx.fanfare());
export { enemiesIn };
