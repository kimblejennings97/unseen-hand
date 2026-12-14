import { G, N, addRel, adjacent, atWar, enemiesIn, getRel, hasNap, hasPact, hasProject, living, majors, militaryStrength, occupationOf, setRel, warsOf } from './query';
import { S } from './settings';
import type { Front, Nation, War } from './types';
import { bus, chance, clamp, pairKey, rand, uid } from './util';
import { news } from './sim';
import { TERRITORIES } from './geo';

export type PeaceTerms = 'white' | 'cede' | 'puppet' | 'annex' | 'reparations';

function projection(n: Nation) {
  let p = n.arch === 'superpower' ? 0.4 : n.arch === 'great' ? 0.22 : 0.08;
  if (hasProject(n, 'carriers')) p += 0.35;
  return p;
}

function frontsOf(c: string) {
  const out: Front[] = [];
  for (const w of G.wars) for (const f of w.fronts) if (f.a === c || f.d === c) out.push(f);
  return out;
}

function allocated(n: Nation, f: Front) {
  const fronts = frontsOf(n.code);
  const weight = (x: Front) => (x.stance[n.code] === 'push' ? 1.5 : 1) * (x.naval ? 0.6 : 1);
  const tw = fronts.reduce((s, x) => s + weight(x), 0) || 1;
  return (n.divisions * weight(f)) / tw;
}

function supportFor(w: War, side: string[], f: Front) {
  // Co-belligerents with no fronts of their own project force onto their side's fronts
  let s = 0;
  const sideFronts = w.fronts.filter(x => side.includes(x.a) || side.includes(x.d)).length || 1;
  side.forEach(c => {
    if (c === f.a || c === f.d) return;
    if (frontsOf(c).length) return;
    const n = N(c);
    if (!n?.alive) return;
    s += (militaryStrength(n) * projection(n)) / sideFronts;
  });
  return s;
}

export function frontStrength(w: War, f: Front) {
  const A = N(f.a), D = N(f.d);
  const sideA = w.sideA.includes(f.a) ? w.sideA : w.sideB;
  const sideB = sideA === w.sideA ? w.sideB : w.sideA;
  const rm = (n: Nation) => 0.6 + n.readiness / 250;
  let sa = allocated(A, f) * A.quality * rm(A) + supportFor(w, sideA, f);
  let sd = allocated(D, f) * D.quality * rm(D) + supportFor(w, sideB, f);
  if (f.stance[f.a] === 'push') sa *= 1.12; else sa *= 0.92;
  if (f.stance[f.d] === 'push') sd *= 1.12; else sd *= 0.92;
  // contested land owner defends with a bonus
  if (f.control >= 0) { sd *= 1.3 + (f.control > 50 ? 0.25 : 0); if (f.naval && f.control < 10) sa *= hasProject(A, 'carriers') ? 0.85 : 0.5; }
  else { sa *= 1.3 + (f.control < -50 ? 0.25 : 0); if (f.naval && f.control > -10) sd *= hasProject(D, 'carriers') ? 0.85 : 0.5; }
  return { sa, sd };
}

const roll = (n: number) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6)).sort((a, b) => b - a);

export function dailyWar() {
  for (const w of [...G.wars]) {
    for (const f of w.fronts) {
      const A = N(f.a), D = N(f.d);
      if (!A?.alive || !D?.alive) continue;
      const { sa, sd } = frontStrength(w, f);
      const tot = sa + sd || 1;
      const ratio = sa / tot;
      f.control = clamp(f.control + (ratio - 0.5) * 0.05 + rand(-0.03, 0.03), -100, 100);
      const allocA = allocated(A, f), allocD = allocated(D, f);
      const lossA = allocA * 0.0009 * (sd / tot) * 2, lossD = allocD * 0.0009 * (sa / tot) * 2;
      A.divisions = Math.max(1, A.divisions - lossA); D.divisions = Math.max(1, D.divisions - lossD);
      w.casualties[f.a] = (w.casualties[f.a] || 0) + lossA; w.casualties[f.d] = (w.casualties[f.d] || 0) + lossD;
      // Risk-style dice battle every 3 days
      if (G.day % 3 === 0) {
        const aDice = ratio > 0.56 ? 3 : ratio > 0.42 ? 2 : 1;
        const dDice = ratio > 0.75 ? 1 : 2;
        const ar = roll(aDice), dr = roll(dDice);
        if (A.quality > D.quality * 1.2) ar[0] = Math.min(6, ar[0] + 1);
        if (D.quality > A.quality * 1.2) dr[0] = Math.min(6, dr[0] + 1);
        let aL = 0, dL = 0;
        for (let i = 0; i < Math.min(ar.length, dr.length); i++) { if (ar[i] > dr[i]) dL++; else aL++; }
        f.control = clamp(f.control + (dL - aL) * 0.35, -100, 100);
        A.divisions = Math.max(1, A.divisions - aL * allocA * 0.004);
        D.divisions = Math.max(1, D.divisions - dL * allocD * 0.004);
        f.lastBattle = { day: G.day, aRolls: ar, dRolls: dr, aLoss: aL, dLoss: dL };
        if (f.a === G.player || f.d === G.player) { G.stats.battles++; bus.emit('battle', { front: f, war: w }); }
        bus.emit('fx', { type: 'battle', a: f.a, d: f.d, control: f.control });
      }
    }
    checkCapitulation(w);
  }
}

function checkCapitulation(w: War) {
  for (const c of [...w.sideA, ...w.sideB]) {
    const n = N(c);
    if (!n?.alive) continue;
    const occ = occupationOf(c);
    if (occ < 85) continue;
    const enemies = enemiesIn(w, c);
    // main occupier
    let best = '', bestCtl = 0;
    w.fronts.forEach(f => {
      if (f.d === c && f.control > bestCtl) { bestCtl = f.control; best = f.a; }
      if (f.a === c && -f.control > bestCtl) { bestCtl = -f.control; best = f.d; }
    });
    if (!best) best = enemies[0];
    if (best === G.player) {
      G.paused = true;
      bus.emit('capitulation', { war: w.id, loser: c });
      return;
    }
    const winner = N(best);
    let terms: PeaceTerms = 'cede';
    if (adjacent(best, c) && bestCtl >= 85) terms = (winner.gov === 'democracy' ? 'puppet' : chance(0.6) ? 'annex' : 'puppet');
    if (c === G.player) bus.emit('alert', { title: 'CAPITULATION', text: `${n.name} has been overrun. ${winner.name} dictates the terms: ${terms.toUpperCase()}.`, icon: '🏳' });
    makePeace(w, best, c, terms);
    return;
  }
}

export function rebuildFronts(w: War) {
  for (const a of w.sideA) for (const d of w.sideB) {
    if (w.fronts.some(f => (f.a === a && f.d === d) || (f.a === d && f.d === a))) continue;
    const land = adjacent(a, d);
    const leaders = a === w.sideA[0] && d === w.sideB[0];
    if (land || leaders) w.fronts.push({ a, d, control: 0, naval: !land, stance: { [a]: 'push', [d]: 'hold' } });
  }
}

export function declareWar(att: string, def: string, opts: { name?: string; silent?: boolean } = {}) {
  if (atWar(att, def) || att === def) return null;
  const A = N(att), D = N(def);
  const cbIdx = G.casusBelli.findIndex(x => x.startsWith(att + '>' + def + ':'));
  const justified = getRel(att, def) <= -60 || cbIdx >= 0;
  if (cbIdx >= 0) G.casusBelli.splice(cbIdx, 1);
  const w: War = { id: uid('w'), name: opts.name || `${A.adj}–${D.adj} War`, sideA: [att], sideB: [def], start: G.day, fronts: [], casualties: {} };
  G.wars.push(w);
  setRel(att, def, Math.min(getRel(att, def) - 60, -80));
  G.trade = G.trade.filter(k => k !== pairKey(att, def));
  G.naps = G.naps.filter(k => k !== pairKey(att, def));
  majors().forEach(m => {
    if (m.code === att || m.code === def) return;
    const fr = getRel(m.code, def);
    addRel(m.code, att, justified ? -3 : fr > 40 ? -25 : -8);
    // democracies that like the victim sanction the aggressor
    if (!justified && fr > 35 && m.gov === 'democracy' && getRel(m.code, att) < 30 && chance(0.6) && !G.sanctions.includes(m.code + '>' + att)) G.sanctions.push(m.code + '>' + att);
  });
  // Defensive allies of the victim
  const callers: string[] = [];
  living().forEach(n => {
    if (n.code === att || n.code === def) return;
    const isPuppet = n.overlord === def;
    if (!isPuppet && !hasPact(n.code, def)) return;
    if (hasPact(n.code, att) && !isPuppet) return; // conflicted ally stays out
    if (hasNap(n.code, att)) return;
    if (n.code === G.player) { callers.push(def); return; }
    if (isPuppet || getRel(n.code, att) < 40) { w.sideB.push(n.code); news(`⚔ ${n.name} honors its alliance and declares war on ${A.name}!`, 'war', n.code); }
  });
  // attacker puppets join
  living().forEach(n => { if (n.overlord === att && !w.sideA.includes(n.code)) w.sideA.push(n.code); });
  rebuildFronts(w);
  A.mobilized = A.mobilized || A.code !== G.player;
  if (def !== G.player) D.mobilized = true;
  if (!opts.silent) {
    news(`⚔ WAR! ${A.name} declares war on ${D.name}!`, 'war', att);
    bus.emit('fx', { type: 'war', a: att, d: def });
  }
  if (att === G.player) {
    const p = N(att);
    if (!justified) { p.factions.progressives.approval -= 15; p.factions.workers.approval -= 6; p.stability -= 6; }
    p.factions.nationalists.approval += 8; p.factions.military.approval += 6;
  }
  if (def === G.player) bus.emit('alert', { title: 'WAR DECLARED ON YOU', text: `${A.name} has declared war on ${D.name}! Mobilize your forces in the War Room.`, icon: '⚔' });
  callers.forEach(c => G.proposals.push({ id: uid('pr'), from: c, kind: 'calltoarms', text: `${N(c).name} invokes your alliance! ${A.name} has attacked them. Will you join the war?`, data: { war: w.id, enemy: att }, expires: G.day + 30 }));
  if (callers.length) bus.emit('phone');
  return w;
}

export function joinWar(w: War, c: string, side: 'A' | 'B') {
  const arr = side === 'A' ? w.sideA : w.sideB;
  if (!arr.includes(c)) arr.push(c);
  rebuildFronts(w);
  const enemies = side === 'A' ? w.sideB : w.sideA;
  enemies.forEach(e => setRel(c, e, Math.min(getRel(c, e), -60)));
  N(c).mobilized = c !== G.player ? true : N(c).mobilized;
}

export function peaceChance(w: War, proposer: string, target: string, terms: PeaceTerms) {
  const T = N(target);
  const occT = occupationOf(target);
  const occP = occupationOf(proposer);
  const ex = T.warExhaustion;
  const dur = (G.day - w.start) / 365;
  let p = 0;
  if (terms === 'white') p = 0.15 + ex / 100 + occT / 120 - occP / 100 + (dur > 2 ? 0.15 : 0);
  if (terms === 'cede') p = -0.25 + ex / 90 + occT / 70 - occP / 80;
  if (terms === 'reparations') p = -0.1 + ex / 90 + occT / 90 - occP / 80;
  if (terms === 'puppet') p = -0.7 + occT / 70 + ex / 150;
  if (terms === 'annex') p = occT >= 85 ? 1 : 0;
  return clamp(p, 0, 0.98);
}

export function makePeace(w: War, winner: string, loser: string, terms: PeaceTerms) {
  const W = N(winner), L = N(loser);
  // which fronts are affected
  const between = w.fronts.filter(f => (f.a === winner && f.d === loser) || (f.a === loser && f.d === winner));
  if (terms === 'cede' || terms === 'puppet' || terms === 'reparations') {
    between.forEach(f => {
      const loserLand = f.a === winner ? f.control : -f.control; // % of loser land held by winner
      if (loserLand > 0 && terms !== 'reparations') {
        L.ceded[winner] = Math.min(95, (L.ceded[winner] || 0) + loserLand);
        const share = loserLand / 100 * 0.8;
        W.gdp += L.gdp * share * 0.6; W.pop += L.pop * share;
        L.gdp *= 1 - share; L.pop *= 1 - share; L.divisions *= 1 - share * 0.5;
      }
    });
  }
  if (terms === 'reparations') { const amt = L.gdp * 0.1; L.debt += amt; W.treasury += amt; }
  if (terms === 'puppet') { L.overlord = winner; L.puppetSince = G.day; setRel(winner, loser, 50); }
  // remove the loser (and its side if it was the leader) from the war
  const loserSide = w.sideA.includes(loser) ? w.sideA : w.sideB;
  const leaderLost = loserSide[0] === loser;
  const leaving = leaderLost ? [...loserSide] : [loser];
  if (terms === 'annex') annex(winner, loser);
  if (leaderLost) {
    // whole war ends
    G.wars = G.wars.filter(x => x !== w);
  } else {
    w.fronts = w.fronts.filter(f => !leaving.includes(f.a) && !leaving.includes(f.d));
    leaving.forEach(c => { const i = loserSide.indexOf(c); if (i >= 0) loserSide.splice(i, 1); });
  }
  leaving.forEach(c => { const n = N(c); if (n) { n.mobilized = false; } });
  if (terms !== 'white') G.victories.push(winner + '>' + loser);
  G.truces.push(pairKey(winner, loser) + ':' + (G.day + 365 * 4));
  if (terms === 'white') {
    setRel(winner, loser, Math.max(getRel(winner, loser), -50));
  }
  const tname: Record<PeaceTerms, string> = { white: 'a white peace', cede: 'the cession of occupied land', puppet: 'vassalage', annex: 'total annexation', reparations: 'war reparations' };
  news(`🕊 PEACE: ${L.name} and ${W.name} sign a treaty: ${tname[terms]}.`, 'war', loser);
  bus.emit('fx', { type: 'peace', a: winner, d: loser });
  bus.emit('mapdirty');
}

export function annex(winner: string, loser: string) {
  const W = N(winner), L = N(loser);
  TERRITORIES.forEach(t => { if (G.owner[t.key] === loser) G.owner[t.key] = winner; });
  W.gdp += L.gdp * 0.7; W.pop += L.pop; W.divisions += L.divisions * 0.2;
  L.alive = false;
  // Lands other nations held from the loser stay theirs (transfer ceded % into ownership: keep as ceded on winner)
  for (const k in L.ceded) if (k !== winner) W.ceded[k] = (W.ceded[k] || 0) + L.ceded[k] * 0.2;
  G.trade = G.trade.filter(k => !k.split('|').includes(loser));
  G.pacts = G.pacts.filter(k => !k.split('|').includes(loser));
  G.naps = G.naps.filter(k => !k.split('|').includes(loser));
  G.sanctions = G.sanctions.filter(s => !s.split('>').includes(loser));
  G.wars.forEach(w => { w.sideA = w.sideA.filter(c => c !== loser); w.sideB = w.sideB.filter(c => c !== loser); w.fronts = w.fronts.filter(f => f.a !== loser && f.d !== loser); });
  G.wars = G.wars.filter(w => w.sideA.length && w.sideB.length);
  living().forEach(n => { if (n.overlord === loser) n.overlord = winner; });
  news(`🏴 ${L.name} has been annexed by ${W.name}. A nation is erased from the map.`, 'war', winner);
  bus.emit('fx', { type: 'annex', a: winner, d: loser });
  bus.emit('mapdirty');
}

export function monthlyWar() {
  for (const n of living()) {
    if (warsOf(n.code).length) n.warExhaustion = clamp(n.warExhaustion + 0.7 + occupationOf(n.code) * 0.02 + (n.mobilized ? 0.4 : 0), 0, 100);
    else { n.warExhaustion = Math.max(0, n.warExhaustion - 2.5); if (n.code !== G.player && n.mobilized) n.mobilized = false; }
  }
  // AI peace between AI leaders
  for (const w of [...G.wars]) {
    const a = w.sideA[0], b = w.sideB[0];
    if (!a || !b) { G.wars = G.wars.filter(x => x !== w); continue; }
    if (a === G.player || b === G.player) {
      // AI may offer peace to the player
      const ai = a === G.player ? b : a;
      const AI = N(ai);
      if (AI.warExhaustion > 55 && chance(0.12) && !G.proposals.some(p => p.kind === 'peace' && p.from === ai)) {
        const losing = occupationOf(ai) > occupationOf(G.player) + 10;
        G.proposals.push({ id: uid('pr'), from: ai, kind: 'peace', text: losing ? `${AI.name} sues for peace and offers to cede the land you occupy.` : `${AI.name} proposes a white peace — return to pre-war borders.`, data: { war: w.id, terms: losing ? 'cede' : 'white' }, expires: G.day + 45 });
        bus.emit('phone');
      }
      continue;
    }
    const A = N(a), B = N(b);
    const occA = occupationOf(a), occB = occupationOf(b);
    if (A.warExhaustion > 60 && B.warExhaustion > 60 && chance(0.15)) {
      if (occB > occA + 10) makePeace(w, a, b, 'cede');
      else if (occA > occB + 10) makePeace(w, b, a, 'cede');
      else makePeace(w, a, b, 'white');
    } else if ((A.warExhaustion > 85 || B.warExhaustion > 85) && chance(0.25)) {
      if (occB >= occA) makePeace(w, a, b, occB > 15 ? 'cede' : 'white'); else makePeace(w, b, a, occA > 15 ? 'cede' : 'white');
    }
  }
}

// ---------- strikes ----------
export function strike(att: string, target: string, kind: 'air' | 'missile' | 'nuke', retaliation = false) {
  const A = N(att), T = N(target);
  const intercepted = hasProject(T, 'shield') && chance(0.5);
  if (kind === 'air') {
    A.treasury -= A.gdp * 0.0005; A.readiness = Math.max(0, A.readiness - 3);
    if (!intercepted) T.divisions *= 1 - 0.015 * clamp(A.quality / T.quality, 0.5, 2);
  } else if (kind === 'missile') {
    A.treasury -= A.gdp * 0.0015;
    if (!intercepted) { T.divisions *= 0.97; T.gdp *= 0.997; T.stability -= 2; }
    majors().forEach(m => m.code !== att && m.code !== target && addRel(m.code, att, -2));
  } else {
    if (A.nukes <= 0) return { ok: false };
    A.nukes--; G.nukesUsed++;
    G.doomsday = Math.max(0, G.doomsday - 30);
    if (!intercepted) {
      T.gdp *= 0.88; T.pop *= 0.98; T.divisions *= 0.75; T.stability = Math.max(0, T.stability - 30);
    }
    majors().forEach(m => { if (m.code !== att) { addRel(m.code, att, -45); if (!G.sanctions.includes(m.code + '>' + att) && m.code !== target) G.sanctions.push(m.code + '>' + att); } });
    A.factions.progressives.approval = 0; A.factions.greens.approval = 0; A.stability -= 20;
    news(`☢☢☢ NUCLEAR DETONATION: ${A.name} has used a nuclear weapon against ${T.name}. The world holds its breath.`, 'war', att);
    if (G.nukesUsed >= 3 && !G.nuclearWinter) { G.nuclearWinter = 48; news('🌫 NUCLEAR WINTER: ash blots out the sun. Harvests fail worldwide.', 'world'); }
    // retaliation
    if (!retaliation && S().nukes && T.nukes > 0 && T.alive && chance(0.85)) setTimeout0(() => { news(`☢ ${T.name} RETALIATES!`, 'war', target); strike(target, att, 'nuke', true); });
    if (G.nukesUsed >= 10) bus.emit('apocalypse');
  }
  bus.emit('fx', { type: kind, from: A.cap, to: T.cap, intercepted });
  return { ok: true, intercepted };
}
const setTimeout0 = (f: () => void) => setTimeout(f, 1600);
