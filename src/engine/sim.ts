import { EVENTS, type GameEvent } from '../data/events';
import { PROJECT_MAP } from '../data/projects';
import { factionAffinity, genPolitician, rngFor } from './politics';
import { G, N, addRel, atWarAny, enemiesOf, getRel, hasTrade, isDem, living, majors, occupationOf, player, sanctionersOf, totalFx, tradePartners, warsOf } from './query';
import { FACTIONS, RES_INFO, RES_KEYS, type Fx, type Game, type Nation, type ResKey } from './types';
import { bus, chance, clamp, dayToDate, fmtDate, pick, rand, uid } from './util';
import { dailyWar, monthlyWar } from './war';
import { aiMonthly } from './ai';
import { updateObjectives } from './objectives';
import { crisesMonthly } from './crises';
import { S } from './settings';

export function news(text: string, kind: Game['news'][0]['kind'] = 'world', nation?: string) {
  const item = { day: G.day, text, kind, nation };
  G.news.unshift(item);
  if (G.news.length > 250) G.news.length = 250;
  bus.emit('news', item);
}

// ---------- calibration ----------
export function calibrate() {
  computeResources();
  for (const n of living()) {
    const fx = totalFx(n);
    n.corr0 = n.corruption - fx.corruption * 2;
    // starting laws with a revenue cost (healthcare, carbon tax...) are already paid for by the starting tax rate
    if (fx.revenue < 0) n.taxRate = Math.min(60, n.taxRate + -fx.revenue / (1 - n.corruption / 300));
    n.tax0 = n.taxRate;
    n.popGrowth = { africa: 2.3, sasia: 1.1, mideast: 1.5, seasia: 0.9, samerica: 0.7, namerica: 0.5, casia: 1.2, easia: -0.1, europe: 0, eeurope: -0.4, oceania: 1 }[n.region] ?? 0.8;
    if (n.code === 'CHN') n.popGrowth = -0.1;
    if (n.code === 'USA' || n.code === 'CAN' || n.code === 'AUS') n.popGrowth = 0.6;
    const raw = rawGrowth(n);
    n.baseGrowth = n.growth - raw; // offset so starting growth matches reality
    updatePolitics(n, true);
  }
}

// ---------- resources ----------
let worldProd: Record<ResKey, number> = {} as any;
function effRes(n: Nation, k: ResKey, fx = totalFx(n)) {
  let v = n.res[k] + (fx.res[k] || 0);
  if (k === 'food' && G.nuclearWinter > 0) v *= 0.6;
  // occupation reduces output
  v *= 1 - occupationOf(n.code) / 150;
  return Math.max(0, v);
}
export function computeResources() {
  const L = living();
  const gw: Record<string, number> = {}; let gsum = 0, psum = 0;
  L.forEach(n => { gw[n.code] = Math.pow(n.gdp, 0.8); gsum += gw[n.code]; psum += Math.pow(n.pop, 0.7); });
  RES_KEYS.forEach(k => (worldProd[k] = 0));
  const prods: Record<string, Record<ResKey, number>> = {};
  L.forEach(n => { const fx = totalFx(n); prods[n.code] = {} as any; RES_KEYS.forEach(k => { const v = effRes(n, k, fx); prods[n.code][k] = v; worldProd[k] += v; }); });
  // Prices: supply vs nominal demand (nominal = initial world production)
  const nominal = (G as any)._nominalProd || ((G as any)._nominalProd = { ...worldProd });
  const shock = (G as any).priceShock || {};
  RES_KEYS.forEach(k => { G.prices[k] = clamp(Math.pow(nominal[k] / Math.max(1, worldProd[k]), 1.6) * (shock[k] || 1), 0.4, 4); });
  L.forEach(n => {
    const gShare = gw[n.code] / gsum, pShare = Math.pow(n.pop, 0.7) / psum;
    let income = 0;
    RES_KEYS.forEach(k => {
      const share = k === 'food' ? 0.35 * gShare + 0.65 * pShare : gShare;
      const demand = nominal[k] * share;
      const bal = prods[n.code][k] - demand;
      n.resBalance[k] = bal;
      const unitVal = (RES_INFO[k].market / nominal[k]) * G.prices[k];
      income += bal * unitVal;
    });
    n.tradeIncome = income; // $B per year, net
  });
}

function sanctionShare(c: string) {
  const s = sanctionersOf(c);
  if (!s.length) return 0;
  const tot = majors().reduce((a, n) => a + n.gdp, 0);
  return s.reduce((a, x) => a + (N(x)?.gdp || 0), 0) / tot;
}

function rawGrowth(n: Nation) {
  const fx = totalFx(n), b = n.budget;
  const parts: Record<string, number> = {};
  parts.policy = fx.growth;
  parts.budget = (b.infrastructure - 3) * 0.15 + (b.education - 4) * 0.08 + (b.research - 1.5) * 0.12 - Math.max(0, b.military - 4) * 0.06 - (n.taxRate - n.tax0) * 0.04;
  parts.stability = (n.stability - 55) * 0.025;
  parts.corruption = -(n.corruption - 40) * 0.015;
  parts.trade = Math.min(8, tradePartners(n.code).length) * 0.12 + clamp((n.tradeIncome / Math.max(1, n.gdp)) * 4, -1.2, 1.2);
  parts.sanctions = -sanctionShare(n.code) * 2.5;
  const occ = occupationOf(n.code);
  parts.war = (atWarAny(n.code) ? -0.6 - (n.mobilized ? 0.6 : 0) : 0) - occ * 0.03 - n.warExhaustion * 0.01;
  parts.debt = -Math.max(0, n.debt / n.gdp - 1) * 0.8;
  parts.events = n.mods.reduce((s, m) => s, 0);
  n.growthParts = parts;
  return Object.values(parts).reduce((a, b) => a + b, 0);
}

function economy(n: Nation) {
  const fx = totalFx(n);
  const raw = rawGrowth(n);
  const convergence = -Math.max(0, n.gdp / n.gdp0 - 1) * 1.2;
  n.growth = n.baseGrowth + raw + convergence + rand(-0.25, 0.25);
  if (G.nuclearWinter > 0) n.growth -= 2;
  n.growthParts!.base = n.baseGrowth + convergence;
  // revenue / expense (annual $B)
  const petro = n.arch === 'petro' || n.gov === 'monarchy' || n.gov === 'autocracy';
  let resRev = 0;
  RES_KEYS.forEach(k => {
    if (n.resBalance[k] > 0) {
      const take = (k === 'oil' || k === 'gas') ? (petro ? 0.55 : 0.2) : 0.06;
      resRev += n.resBalance[k] * (RES_INFO[k].market / ((G as any)._nominalProd[k])) * G.prices[k] * take * (1 - sanctionShare(n.code) * 0.6);
    }
  });
  let tribute = 0;
  living().forEach(p => { if (p.overlord === n.code) tribute += p.gdp * 0.02; });
  if (n.overlord) tribute -= n.gdp * 0.02;
  const revenue = (n.gdp * (n.taxRate + Math.max(0, fx.revenue))) / 100 * (1 - n.corruption / 300) + resRev + tribute;
  const rate = 0.03 + Math.max(0, n.debt / n.gdp - 1.3) * 0.012 + (n.stability < 40 ? 0.01 : 0);
  const b = n.budget;
  const warCost = warsOf(n.code).length ? n.gdp * 0.01 : 0;
  const expense = (n.gdp * (b.military + b.welfare + b.education + b.infrastructure + b.research + 5 + Math.max(0, -fx.revenue))) / 100 + n.debt * rate + (n.mobilized ? n.gdp * 0.025 : 0) + warCost;
  n.lastRevenue = revenue; n.lastExpense = expense;
  n.treasury += (revenue - expense) / 12;
  if (n.treasury < 0) { n.debt += -n.treasury; n.treasury = 0; }
  n.gdp *= 1 + n.growth / 1200;
  n.pop *= 1 + n.popGrowth / 1200;
  if (n.debt < 0) n.debt = 0;
}

function military(n: Nation) {
  const fx = totalFx(n);
  const ratio = Math.pow(Math.max(0.1, n.budget.military) / Math.max(0.3, n.budget0.military), 0.6);
  const target = n.divisions0 * ratio * (1 + fx.divisionsPct / 100) / n.divMult0 * (n.mobilized ? 1.5 : 1);
  n.divisions += (target - n.divisions) * (atWarAny(n.code) ? 0.06 : 0.04);
  n.divisions = Math.max(1, n.divisions);
  const spend = n.gdp * n.budget.military / 100;
  const perSoldierK = (spend * 1000) / Math.max(1, n.divisions * 10);
  let q = 0.6 + 0.22 * Math.log2(1 + perSoldierK / 40) + n.techLevel / 250;
  if (n.cabinet.defense) q *= 1 + (n.cabinet.defense.skill - 3) * 0.03;
  n.quality += (q - n.quality) * 0.1;
  const rTarget = clamp(50 + fx.readiness + (ratio - 1) * 25 + (atWarAny(n.code) ? 12 : 0), 5, 100);
  n.readiness += (rTarget - n.readiness) * 0.15;
  // nuclear program
  if (n.laws.includes('nuclear_program') && n.nukes === 0) {
    n.nuclearProgram = (n.nuclearProgram || 0) + 1;
    if (n.nuclearProgram === 18) news(`Satellite images suggest ${n.name} is enriching uranium to weapons grade.`, 'war', n.code);
    if (n.nuclearProgram >= 36) {
      n.nukes = 10;
      news(`☢ ${n.name} has tested its first nuclear weapon! The world reels.`, 'war', n.code);
      majors().forEach(m => { if (m.code !== n.code) addRel(m.code, n.code, m.nukes ? -25 : -12); });
      bus.emit('fx', { type: 'nuketest', at: n.cap });
    }
  }
}

export function updatePolitics(n: Nation, init = false) {
  const fx = totalFx(n);
  const ruling = n.parties.find(p => p.id === n.ruling);
  const growthEff = clamp((n.growth - 2) * 3, -15, 15);
  const b = n.budget;
  const occ = occupationOf(n.code);
  const atWar = atWarAny(n.code);
  const debtR = n.debt / n.gdp;
  let total = 0;
  FACTIONS.forEach(f => {
    let t = 50 + (fx.f[f] || 0);
    if (ruling) t += factionAffinity(f, ruling.ideology) * 12;
    t += factionAffinity(f, n.leader.ideology) * 5;
    if (f === 'capitalists') t += growthEff - (n.taxRate - n.tax0) * 1.5 - Math.max(0, debtR - 1) * 8;
    if (f === 'workers') t += growthEff * 0.6 + (b.welfare - n.budget0.welfare) * 3 - n.warExhaustion * 0.15 - (n.taxRate - n.tax0) * 0.4;
    if (f === 'progressives') t += (b.education - n.budget0.education) * 4 + b.research * 0.6 - n.warExhaustion * 0.2;
    if (f === 'traditionalists') t += (G.divine.influence - 40) * 0.08;
    if (f === 'nationalists') t += (atWar ? 6 : 0) - occ * 0.25 + sanctionersOf(n.code).length * 0.3;
    if (f === 'military') t += clamp((b.military / Math.max(0.3, n.budget0.military) - 1) * 25, -25, 25) + (atWar ? 5 : 0) - occ * 0.3;
    if (f === 'greens') t -= (n.pollution - 35) * 0.5;
    n.mods.forEach(m => { if (m.fx.approvalAll) t += m.fx.approvalAll; });
    const fa = n.factions[f];
    if (init) { n.offsets[f] = fa.approval - t; }
    else { n.offsets[f] *= 0.995; fa.approval = clamp(fa.approval + (clamp(t + n.offsets[f], 3, 97) - fa.approval) * 0.12 + rand(-1, 1), 2, 98); }
    total += fa.approval * fa.size;
  });
  n.approval = total;
  const autoc = n.gov === 'democracy' ? 0 : n.gov === 'hybrid' ? 5 : 12;
  const st = 18 + n.approval * 0.6 + fx.stability + autoc - n.warExhaustion * 0.2 - occ * 0.3 + (50 - n.corruption) * 0.3 + (n.factions.military.approval - 50) * 0.08
    - (n.resBalance.food < -8 ? 6 : 0) - (n.debt / n.gdp > 1.5 ? 5 : 0);
  if (init) n.offsets.stab = n.stability - st;
  else { n.offsets.stab *= 0.995; n.stability = clamp(n.stability + (clamp(st + n.offsets.stab, 0, 100) - n.stability) * 0.1, 0, 100); }
  n.corruption = clamp(n.corruption + (clamp(n.corr0 + fx.corruption * 2, 2, 95) - n.corruption) * 0.04, 1, 99);
  n.pollution = clamp(n.pollution + (clamp(20 + n.res.goods * 0.35 + (n.res.oil + n.res.gas) * 0.12 + fx.pollution * 3, 2, 95) - n.pollution) * 0.03, 1, 99);
  n.techLevel = Math.min(100, n.techLevel + n.budget.research * (1 + fx.research / 100) * 0.15 * (1 - n.techLevel / 130) + (n.mods.some(m => m.id === 'genius') ? 0 : 0));
  n.pc = clamp(n.pc + (1.5 + n.approval / 35) * (n.code === G.player ? S().politics : 1) + fx.pc, 0, 100);
}

function regimeChecks(n: Nation) {
  // Coups in non-democracies
  if (n.gov !== 'democracy' && n.factions.military.approval < 28 && n.stability < 35 && chance(0.05)) {
    const old = n.leader.name;
    const junta = genPolitician('anglo', Math.random, { nat: 0.9, social: 0.6 });
    junta.name = 'Gen. ' + genPolitician(poolOf(n), Math.random).name;
    junta.traits = ['hawk'];
    n.leader = junta; n.gov = 'autocracy'; n.stability = Math.max(n.stability, 40);
    n.factions.military.approval = 70; n.factions.progressives.approval *= 0.6;
    news(`🎖 MILITARY COUP in ${n.name}! ${old} has been overthrown by ${junta.name}.`, 'politics', n.code);
    bus.emit('fx', { type: 'pulse', at: n.cap, color: '#ff5050', big: true });
    if (n.code === G.player) bus.emit('alert', { title: 'COUP D\'ÉTAT', text: `The army has seized power. ${junta.name} now rules by decree. Elections are suspended.`, icon: '🎖' });
  }
  // Revolutions
  if (n.stability < 14 && chance(0.04) && G.day - ((n as any).lastRev || -9999) > 730) {
    (n as any).lastRev = G.day; n.offsets.stab = (n.offsets.stab || 0) + 15;
    const was = n.gov;
    n.gov = was === 'democracy' ? 'hybrid' : 'democracy';
    n.stability = 42; n.warExhaustion *= 0.5;
    FACTIONS.forEach(f => (n.factions[f].approval = 50));
    if (!n.term) { n.term = 5; n.seats = 300; n.nextElection = G.day + 180; }
    if (n.parties.length < 3) {
      const r = rngFor(n.code, 'rev' + G.day);
      const { genParties } = require_parties();
      n.parties = genParties({ code: n.code, gov: 'democracy', names: poolOf(n) } as any, r);
      n.ruling = n.parties[0].id; n.leader = n.parties[0].leader;
    }
    news(`🔥 REVOLUTION in ${n.name}! The old regime has collapsed.`, 'politics', n.code);
    bus.emit('fx', { type: 'pulse', at: n.cap, color: '#ffa030', big: true });
    if (n.code === G.player) bus.emit('alert', { title: 'REVOLUTION', text: `The people have risen up. ${n.name} is now a ${n.gov}. Your mortal instruments have changed.`, icon: '🔥' });
  }
}
import { genParties as _gp } from './politics';
const require_parties = () => ({ genParties: _gp });
import { NATIONS } from '../data/nations';
export const poolOf = (n: Nation) => NATIONS.find(s => s.code === n.code)?.names || 'anglo';

// ---------- elections ----------
export function computeVotes(n: Nation) {
  const votes: Record<string, number> = {};
  n.parties.forEach(p => (votes[p.id] = 0));
  FACTIONS.forEach(f => {
    const fa = n.factions[f];
    const w = n.parties.map(p => {
      let x = Math.exp(3 * factionAffinity(f, p.ideology));
      if (p.id === n.ruling) x *= Math.pow(clamp(fa.approval, 5, 95) / 50, 1.4) * (n.gov === 'hybrid' ? 1.6 : 1);
      x *= n.campaign[p.id] || 1;
      if (p.leader.traits.includes('charismatic')) x *= 1.15;
      if (p.leader.traits.includes('populist')) x *= 1.08;
      return x;
    });
    const s = w.reduce((a, b) => a + b, 0);
    n.parties.forEach((p, i) => (votes[p.id] += (fa.size * w[i]) / s));
  });
  return votes;
}

export function allocateSeats(n: Nation, votes: Record<string, number>) {
  const tot = Object.values(votes).reduce((a, b) => a + b, 0);
  n.parties.forEach(p => (p.vote = votes[p.id] / tot));
  // seats by largest remainder (5% threshold)
  const elig = n.parties.filter(p => p.vote >= 0.05);
  const et = elig.reduce((a, p) => a + p.vote, 0);
  let assigned = 0;
  const rems: [string, number][] = [];
  n.parties.forEach(p => (p.seats = 0));
  elig.forEach(p => { const q = (p.vote / et) * n.seats; p.seats = Math.floor(q); assigned += p.seats; rems.push([p.id, q - p.seats]); });
  rems.sort((a, b) => b[1] - a[1]);
  for (let i = 0; assigned < n.seats; i++, assigned++) n.parties.find(p => p.id === rems[i % rems.length][0])!.seats++;
}

export function runElection(n: Nation) {
  const votes = computeVotes(n);
  // noise
  for (const k in votes) votes[k] *= rand(0.88, 1.12);
  allocateSeats(n, votes);
  const winner = [...n.parties].sort((a, b) => b.seats - a.seats)[0];
  const prev = n.ruling;
  const changed = winner.id !== prev;
  n.ruling = winner.id;
  n.leader = winner.leader;
  if (changed) {
    // new government: reshuffle some ministers
    (['finance', 'foreign', 'interior'] as const).forEach(r => { const p = genPolitician(poolOf(n), Math.random, winner.ideology); p.partyId = winner.id; n.cabinet[r] = p; });
    n.pc = Math.max(n.pc, 50);
  }
  n.nextElection = G.day + n.term * 365;
  n.campaign = {};
  // new leaders for losing parties sometimes
  n.parties.forEach(p => { if (p.id !== winner.id && chance(0.4)) { p.leader = genPolitician(poolOf(n), Math.random, p.ideology); p.leader.partyId = p.id; } });
  if (n.code === G.player) {
    bus.emit('election', { code: n.code, changed, prev, winner: winner.id });
  } else if (n.major) {
    news(`🗳 ${n.name} election: ${winner.name} ${changed ? 'takes power' : 'holds on'}. ${winner.leader.name} leads the government.`, 'politics', n.code);
  }
  return { winner, changed };
}

// ---------- one-time fx ----------
export function applyFx(n: Nation, fx: Fx, tempGrowth?: { v: number; months: number }, label = 'Event') {
  if (fx.stability) n.stability = clamp(n.stability + fx.stability, 0, 100);
  if (fx.treasuryPct) { n.treasury += (n.gdp * fx.treasuryPct) / 100; if (n.treasury < 0) { n.debt -= n.treasury; n.treasury = 0; } }
  if (fx.f) for (const k in fx.f) { const fa = (n.factions as any)[k]; fa.approval = clamp(fa.approval + (fx.f as any)[k], 0, 100); }
  if (fx.approvalAll) FACTIONS.forEach(f => (n.factions[f].approval = clamp(n.factions[f].approval + fx.approvalAll!, 0, 100)));
  if (fx.corruption) n.corruption = clamp(n.corruption + fx.corruption, 0, 100), (n.corr0 += fx.corruption * 0.5);
  if (fx.techLevel) n.techLevel = Math.min(100, n.techLevel + fx.techLevel);
  if (fx.res) for (const k in fx.res) (n.res as any)[k] = Math.max(0, (n.res as any)[k] + (fx.res as any)[k]);
  if (fx.pc) n.pc = clamp(n.pc + fx.pc, 0, 100);
  if (fx.readiness) n.readiness = clamp(n.readiness + fx.readiness, 0, 100);
  if (fx.pollution) n.pollution = clamp(n.pollution + fx.pollution, 0, 100);
  if (fx.divisionsPct) n.divisions *= 1 + fx.divisionsPct / 100;
  if (fx.relationsAll) majors().forEach(m => m.code !== n.code && addRel(m.code, n.code, fx.relationsAll!));
  if (n.code === G.player) {
    if (fx.di) G.divine.influence = clamp(G.divine.influence + fx.di, 0, G.divine.maxInfluence);
    if (fx.exposure) addExposure(fx.exposure);
  }
  if (tempGrowth) n.mods.push({ id: uid('m'), label, fx: { growth: tempGrowth.v }, until: G.day + tempGrowth.months * 30 });
}

export function addExposure(v: number) {
  const n = player();
  let mult = 1;
  if (v > 0) {
    if (n.laws.includes('free_press')) mult += 0.3;
    if (n.laws.includes('censorship')) mult -= 0.3;
    if (n.gov !== 'democracy') mult -= 0.15;
  }
  G.divine.exposure = clamp(G.divine.exposure + v * mult * (v > 0 ? S().exposure : 1), 0, 100);
  if (G.divine.exposure >= 100 && !G.divine.unmasked) {
    G.divine.unmasked = true;
    bus.emit('unmasked');
  }
}

// ---------- events ----------
function pickEvent(n: Nation): GameEvent | null {
  const elig = EVENTS.filter(e => (!e.cond || e.cond(G, n)) && (G.firedEvents[e.id] === undefined || G.day - G.firedEvents[e.id] > e.cooldown));
  if (!elig.length) return null;
  const tot = elig.reduce((a, e) => a + e.weight, 0);
  let r = Math.random() * tot;
  for (const e of elig) { r -= e.weight; if (r <= 0) return e; }
  return elig[0];
}

// ---------- main tick ----------
let lastMonth = -1;
export function tick() {
  if (G.outcome) return;
  G.day++;
  const { m, d } = dayToDate(G.day);
  dailyWar();
  // Divine influence regen
  const p = player();
  if (p && !G.divine.unmasked) {
    const fx = totalFx(p);
    const regen = 0.11 + fx.di / 30 + (p.factions.traditionalists.approval - 50) / 3000 + p.factions.traditionalists.size * 0.1;
    G.divine.influence = clamp(G.divine.influence + regen * S().divine, 0, G.divine.maxInfluence);
  }
  // elections
  for (const n of living()) if (n.term && n.nextElection && G.day >= n.nextElection && n.gov !== 'autocracy') runElection(n);
  if (p && p.term && p.nextElection - G.day === 60) bus.emit('alert', { title: 'ELECTION APPROACHING', text: `General election in ${p.name} in 60 days. Visit the Politics desk to tip the scales.`, icon: '🗳', small: true });
  // proposals expiry
  G.proposals = G.proposals.filter(pr => pr.expires > G.day);
  if (d === 1 && m !== lastMonth) { lastMonth = m; monthly(); }
  if (G.mode === 'objective' && G.day >= G.endDay && !G.outcome) {
    const done = G.objectives.filter(o => o.done).length;
    endGame(done === G.objectives.length ? 'victory' : 'defeat', done === G.objectives.length ? 'All objectives achieved by the deadline.' : `Time's up. You completed ${done} of ${G.objectives.length} objectives.`);
  }
  bus.emit('tick');
}

export function endGame(o: 'victory' | 'defeat', text: string) {
  G.outcome = o; G.outcomeText = text; G.paused = true;
  bus.emit('gameover', { outcome: o, text });
}

function monthly() {
  computeResources();
  for (const n of living()) {
    n.mods = n.mods.filter(m => m.until > G.day);
    economy(n);
    military(n);
    updatePolitics(n);
    if (n.major) regimeChecks(n);
    // projects
    n.projects.forEach(pr => {
      if (pr.done) return;
      const def = PROJECT_MAP[pr.id];
      if (def.world && G.wonders[pr.id] && G.wonders[pr.id] !== n.code) { pr.done = false; return; }
      pr.progress += 1;
      if (pr.progress >= def.months) {
        pr.done = true;
        if (def.world) {
          G.wonders[pr.id] = n.code;
          news(`🏛 WORLD WONDER: ${n.name} completes ${def.name}!`, 'world', n.code);
          bus.emit('fx', { type: 'wonder', at: n.cap });
          // others lose progress
          living().forEach(o => { if (o.code !== n.code) { const op = o.projects.find(x => x.id === pr.id); if (op && !op.done) { o.projects = o.projects.filter(x => x !== op); if (o.code === G.player) bus.emit('alert', { title: 'WONDER LOST', text: `${n.name} completed ${def.name} first. Your investment is lost.`, icon: '💔' }); } } });
        } else if (n.code === G.player) news(`🏗 Project complete: ${def.name}`, 'player', n.code);
        if (def.oneTime) applyFx(n, def.oneTime);
        if (n.code === G.player) bus.emit('project', { id: pr.id });
      }
    });
    if (n.major) {
      const h = n.history;
      h.gdp.push(n.gdp); h.approval.push(n.approval); h.stability.push(n.stability);
      if (h.gdp.length > 240) { h.gdp.shift(); h.approval.shift(); h.stability.shift(); }
    }
  }
  monthlyWar();
  aiMonthly();
  crisesMonthly();
  // Exposure slowly fades
  G.divine.exposure = Math.max(0, G.divine.exposure - 0.8);
  if (G.nuclearWinter > 0) G.nuclearWinter--;
  if (G.intelReveal > 0) G.intelReveal--;
  // events for player
  G.eventCooldown -= 30;
  const p = player();
  if (p && G.eventCooldown <= 0 && chance(0.45)) {
    const e = pickEvent(p);
    if (e) { G.firedEvents[e.id] = G.day; G.eventCooldown = 75 + Math.random() * 60; bus.emit('event', e); }
  }
  // world flavor news
  if (chance(0.5)) flavorNews();
  // objectives
  if (G.mode === 'objective') {
    const r = updateObjectives();
    if (r === 'victory') endGame('victory', 'Every objective achieved. Your nation fulfils its destiny under your unseen hand.');
  } else updateObjectives();
  if (p && !p.alive) endGame('defeat', `${p.name} has ceased to exist. Your divine dominion is gone.`);
  if (G.divine.unmasked && G.mode === 'objective') endGame('defeat', 'You have been unmasked. The mortals know a god pulls the strings, and they have turned against you.');
  bus.emit('month');
}

function flavorNews() {
  const M = majors();
  const a = pick(M);
  const items = [
    () => `📈 ${a.name} posts ${a.growth.toFixed(1)}% annualized growth.`,
    () => `🏛 ${a.leader.name} of ${a.name} addresses parliament on ${pick(['inflation', 'energy security', 'AI regulation', 'housing', 'defense spending', 'climate policy'])}.`,
    () => { const b = pick(M); const r = getRel(a.code, b.code); return r > 40 ? `🤝 ${a.name} and ${b.name} hold a friendly summit.` : r < -40 ? `⚠ Tensions rise between ${a.name} and ${b.name}.` : `🗣 Diplomats from ${a.name} and ${b.name} meet in Geneva.`; },
    () => `🛢 Oil now trades at ${(G.prices.oil * 80).toFixed(0)}$/bbl.`,
    () => (a.stability < 35 ? `🔥 Unrest continues in ${a.name}.` : `🎉 ${a.name} celebrates a national holiday.`),
  ];
  news(pick(items)(), 'world', a.code);
}

export { hasTrade, enemiesOf };
