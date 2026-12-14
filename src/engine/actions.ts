import { LAW_MAP, type Law } from '../data/laws';
import { S } from './settings';
import { BLOCS } from '../data/nations';
import { DIVINE, PROJECT_MAP } from '../data/projects';
import { factionAffinity, genPolitician } from './politics';
import { G, N, addRel, atWar, atWarAny, enemiesOf, getRel, hasNap, hasPact, hasTrade, intelChance, isDem, majors, nearby, player, sanctions, setRel, warsOf } from './query';
import { addExposure, applyFx, news, poolOf, runElection } from './sim';
import type { CabinetRole, Nation, Proposal, War } from './types';
import { bus, chance, clamp, pairKey, uid } from './util';
import { declareWar, joinWar, makePeace, peaceChance, strike, type PeaceTerms } from './war';

export interface Result { ok: boolean; msg: string; data?: any }
const fail = (msg: string): Result => ({ ok: false, msg });
const ok = (msg: string, data?: any): Result => ({ ok: true, msg, data });

// ---------------- Economy ----------------
export function setTax(v: number) { player().taxRate = clamp(v, 5, 65); }
export function setBudget(k: keyof Nation['budget'], v: number) { player().budget[k] = clamp(v, 0, k === 'military' ? 30 : 25); }
export function repayDebt(amount: number): Result {
  const p = player();
  const a = Math.min(amount, p.treasury, p.debt);
  if (a <= 0) return fail('Nothing to repay.');
  p.treasury -= a; p.debt -= a;
  return ok(`Repaid ${a.toFixed(1)}B of debt.`);
}

// ---------------- Laws ----------------
export function lawCost(n: Nation, l: Law, repeal = false) {
  let c = l.cost * (repeal ? 0.6 : 1);
  if (!isDem(n)) c *= 1.3;
  if (Object.values(n.cabinet).some(p => p?.traits.includes('reformer'))) c *= 0.85;
  return Math.round(c);
}
export function partySupport(n: Nation, l: Law, partyIdeo: { econ: number; social: number; nat: number }, repeal: boolean) {
  let s = 0.5;
  for (const [f, v] of Object.entries(l.fx.f || {})) s += ((v as number) / 40) * factionAffinity(f as any, partyIdeo) * (repeal ? -1 : 1);
  return clamp(s, 0.04, 0.96);
}
export function lawSupport(n: Nation, l: Law, repeal = false, whip = false, whisper = false) {
  if (!isDem(n) || !n.seats) return 1;
  let tot = 0;
  n.parties.forEach(p => {
    let s = partySupport(n, l, p.ideology, repeal);
    if (p.id === n.ruling) s = clamp(s + 0.22, 0, 0.98);
    tot += (p.seats / n.seats) * s;
  });
  if (whip) tot += 0.1;
  if (whisper) tot += 0.22;
  return clamp(tot, 0.02, 0.99);
}
export function canEnact(n: Nation, l: Law) {
  if (n.laws.includes(l.id)) return 'Already in force';
  if (l.demOnly && n.gov !== 'democracy') return 'Democracies only';
  const ex = (l.excludes || []).find(x => n.laws.includes(x));
  if (ex) return `Conflicts with ${LAW_MAP[ex].name}`;
  if (l.id === 'nuclear_program' && n.nukes > 0) return 'You already have nuclear weapons';
  return '';
}
export function enactLaw(id: string, repeal = false, whip = false, whisper = false): Result {
  const n = player(), l = LAW_MAP[id];
  if (!repeal) { const why = canEnact(n, l); if (why) return fail(why); }
  let cost = lawCost(n, l, repeal) + (whip ? 15 : 0);
  if (n.pc < cost) return fail('Not enough Political Capital');
  if (whisper) { if (G.divine.influence < 10) return fail('Not enough Divine Influence'); G.divine.influence -= 10; addExposure(3); }
  if (!isDem(n) || !n.seats) {
    n.pc -= cost;
    if (repeal) n.laws = n.laws.filter(x => x !== id); else n.laws.push(id);
    G.stats.lawsPassed++;
    news(`📜 By decree: ${repeal ? 'repealed' : 'enacted'} "${l.name}".`, 'player', n.code);
    return ok('Decreed', { decree: true, passed: true });
  }
  const sup = lawSupport(n, l, repeal, whip, whisper);
  const ayes = clamp(Math.round(n.seats * (sup + (Math.random() - 0.5) * 0.12)), 0, n.seats);
  const abst = Math.round((n.seats - ayes) * Math.random() * 0.15);
  const nays = n.seats - ayes - abst;
  const passed = ayes > nays;
  n.pc -= passed ? cost : Math.round(cost / 2);
  if (passed) {
    if (repeal) n.laws = n.laws.filter(x => x !== id); else n.laws.push(id);
    G.stats.lawsPassed++;
    news(`📜 Parliament ${repeal ? 'repeals' : 'passes'} "${l.name}" (${ayes}–${nays}).`, 'player', n.code);
  } else news(`❌ Parliament rejects "${l.name}" (${ayes}–${nays}).`, 'player', n.code);
  return ok(passed ? 'Passed' : 'Rejected', { decree: false, passed, ayes, nays, abst, seats: n.seats });
}

// ---------------- Cabinet ----------------
export function appoint(role: CabinetRole, pid: string): Result {
  const n = player();
  const c = n.candidates.find(p => p.id === pid);
  if (!c) return fail('Unknown candidate');
  if (n.pc < 10) return fail('Not enough Political Capital (10)');
  n.pc -= 10;
  const old = n.cabinet[role];
  n.cabinet[role] = c;
  n.candidates = n.candidates.filter(p => p.id !== pid);
  if (old) { n.candidates.push(old); old.loyalty = Math.max(0, old.loyalty - 20); }
  news(`👔 ${c.name} appointed ${ROLE_NAMES[role]}.`, 'player', n.code);
  return ok('Appointed');
}
export const ROLE_NAMES: Record<CabinetRole, string> = { finance: 'Minister of Finance', foreign: 'Foreign Minister', defense: 'Minister of Defense', interior: 'Minister of Interior', intel: 'Intelligence Chief' };
export function scoutCandidates(): Result {
  const n = player();
  if (n.pc < 8) return fail('Not enough Political Capital (8)');
  n.pc -= 8;
  n.candidates = Array.from({ length: 6 }, () => genPolitician(poolOf(n), Math.random));
  return ok('New candidates found');
}
export function installLeader(pid: string): Result {
  const n = player();
  const c = n.candidates.find(p => p.id === pid);
  if (!c) return fail('Unknown');
  const cost = isDem(n) ? 60 : 40;
  if (G.divine.influence < cost) return fail(`Needs ${cost} Divine Influence`);
  G.divine.influence -= cost;
  addExposure(isDem(n) ? 20 : 10);
  const old = n.leader;
  c.partyId = n.ruling;
  n.leader = c;
  const party = n.parties.find(p => p.id === n.ruling);
  if (party) party.leader = c;
  n.candidates = n.candidates.filter(p => p.id !== pid);
  n.stability -= 5;
  G.stats.divineActs++;
  news(`⚡ ${old.name} resigns suddenly "for health reasons". ${c.name} takes over.`, 'politics', n.code);
  return ok('Installed');
}

// ---------------- Elections ----------------
export function campaign(partyId: string, kind: 'fund' | 'sway' | 'rig' | 'smear'): Result {
  const n = player();
  const cur = n.campaign[partyId] || 1;
  if (kind === 'fund') {
    const cost = n.gdp * 0.001;
    if (n.treasury < cost) return fail('Treasury too low');
    n.treasury -= cost; n.campaign[partyId] = cur * 1.12;
  } else if (kind === 'sway') {
    if (G.divine.influence < 15) return fail('Needs 15 DI');
    G.divine.influence -= 15; addExposure(4); n.campaign[partyId] = cur * 1.35;
  } else if (kind === 'rig') {
    if (G.divine.influence < 35) return fail('Needs 35 DI');
    G.divine.influence -= 35; addExposure(14); n.campaign[partyId] = cur * 2.1;
  } else {
    if (G.divine.influence < 10) return fail('Needs 10 DI');
    G.divine.influence -= 10; addExposure(5); n.campaign[partyId] = cur * 0.72;
  }
  G.stats.divineActs += kind === 'fund' ? 0 : 1;
  return ok('Done');
}
export function snapElection(): Result {
  const n = player();
  if (n.gov !== 'democracy' && n.gov !== 'hybrid') return fail('No elections in your system');
  if (n.pc < 40) return fail('Needs 40 Political Capital');
  n.pc -= 40;
  n.nextElection = G.day + 30;
  news(`🗳 Snap election called! Voters go to the polls in 30 days.`, 'player', n.code);
  return ok('Snap election in 30 days');
}

// ---------------- Diplomacy ----------------
function foreignBonus(n: Nation) {
  const f = n.cabinet.foreign;
  return f ? (f.skill - 3) * 0.05 + (f.traits.includes('diplomat') ? 0.1 : 0) : -0.1;
}
export function chances(t: string) {
  const p = player(), T = N(t);
  const r = getRel(p.code, t);
  const fb = foreignBonus(p);
  const san = sanctions(t, p.code) || sanctions(p.code, t);
  return {
    trade: san ? 0 : clamp(0.25 + r / 90 + fb, 0, 0.97),
    pact: atWarAny(t) && !atWarAny(p.code) ? clamp((r - 60) / 50 + fb - 0.2, 0, 0.9) : clamp((r - 45) / 45 + fb, 0, 0.95),
    nap: clamp(0.35 + r / 120 + fb, 0, 0.95),
    puppet: T.major ? 0 : clamp(((T.influence[p.code] || 0) - 60) / 40, 0, 1),
  };
}
export function improveRelations(t: string): Result {
  const p = player();
  if (p.pc < 8) return fail('Needs 8 Political Capital');
  p.pc -= 8;
  const gain = 6 + (p.cabinet.foreign?.skill ?? 2) * 1.5 + (p.cabinet.foreign?.traits.includes('diplomat') ? 4 : 0);
  addRel(p.code, t, gain);
  bus.emit('fx', { type: 'envoy', from: p.cap, to: N(t).cap });
  return ok(`Relations +${gain.toFixed(0)}`);
}
export function denounce(t: string): Result {
  const p = player();
  addRel(p.code, t, -20);
  p.factions.nationalists.approval += 3;
  p.pc = Math.min(100, p.pc + 4);
  news(`📢 ${p.name} publicly denounces ${N(t).name}.`, 'player', p.code);
  return ok('Denounced');
}
export function proposeTrade(t: string): Result {
  const p = player();
  if (hasTrade(p.code, t)) return fail('Already trading');
  if (p.pc < 10) return fail('Needs 10 Political Capital');
  p.pc -= 10;
  const pr = chances(t).trade;
  bus.emit('fx', { type: 'envoy', from: p.cap, to: N(t).cap });
  if (!chance(pr)) { addRel(p.code, t, -2); return fail(`${N(t).name} rejects the trade deal.`); }
  G.trade.push(pairKey(p.code, t)); addRel(p.code, t, 5);
  news(`🤝 Trade agreement signed with ${N(t).name}!`, 'player', p.code);
  bus.emit('fx', { type: 'tradeNew', a: p.code, b: t });
  return ok('Trade agreement signed');
}
export function cancelTrade(t: string): Result {
  const p = player();
  G.trade = G.trade.filter(k => k !== pairKey(p.code, t)); addRel(p.code, t, -15);
  return ok('Trade agreement cancelled');
}
export function toggleSanction(t: string): Result {
  const p = player();
  const k = p.code + '>' + t;
  if (G.sanctions.includes(k)) { G.sanctions = G.sanctions.filter(s => s !== k); addRel(p.code, t, 10); news(`✅ Sanctions on ${N(t).name} lifted.`, 'player', p.code); return ok('Sanctions lifted'); }
  G.sanctions.push(k); G.trade = G.trade.filter(x => x !== pairKey(p.code, t)); addRel(p.code, t, -25);
  news(`🚫 ${p.name} imposes sanctions on ${N(t).name}.`, 'player', p.code);
  return ok('Sanctions imposed');
}
export function proposePact(t: string): Result {
  const p = player();
  if (hasPact(p.code, t)) return fail('Already allied');
  if (p.pc < 20) return fail('Needs 20 Political Capital');
  p.pc -= 20;
  if (!chance(chances(t).pact)) { addRel(p.code, t, -3); return fail(`${N(t).name} declines the alliance.`); }
  G.pacts.push(pairKey(p.code, t)); addRel(p.code, t, 10);
  news(`🛡 Defense pact signed with ${N(t).name}!`, 'player', p.code);
  bus.emit('fx', { type: 'pact', a: p.code, b: t });
  return ok('Alliance formed');
}
export function breakPact(t: string): Result {
  const p = player();
  G.pacts = G.pacts.filter(k => k !== pairKey(p.code, t)); addRel(p.code, t, -35);
  majors().forEach(m => m.code !== t && hasPact(m.code, p.code) && addRel(m.code, p.code, -5));
  return ok('Alliance broken');
}
export function proposeNap(t: string): Result {
  const p = player();
  if (hasNap(p.code, t)) return fail('Already have a non-aggression pact');
  if (p.pc < 10) return fail('Needs 10 Political Capital');
  p.pc -= 10;
  if (!chance(chances(t).nap)) return fail(`${N(t).name} refuses.`);
  G.naps.push(pairKey(p.code, t)); addRel(p.code, t, 8);
  return ok('Non-aggression pact signed');
}
export function foreignAid(t: string, pctGdp: number): Result {
  const p = player();
  const amt = (p.gdp * pctGdp) / 100;
  if (p.treasury < amt) return fail('Treasury too low');
  p.treasury -= amt;
  const T = N(t);
  T.treasury += amt;
  const rel = clamp((amt / T.gdp) * 900, 3, 30);
  addRel(p.code, t, rel);
  if (!T.major) T.influence[p.code] = (T.influence[p.code] || 0) + clamp((amt / T.gdp) * 1500, 4, 40);
  if (atWarAny(t)) T.divisions += (amt / T.gdp) * T.divisions * 2;
  bus.emit('fx', { type: 'aid', from: p.cap, to: T.cap });
  return ok(`Sent $${amt.toFixed(1)}B. Relations +${rel.toFixed(0)}`);
}
export function makePuppet(t: string): Result {
  const p = player(), T = N(t);
  if ((T.influence[p.code] || 0) < 100) return fail('Influence must reach 100');
  if (p.pc < 25) return fail('Needs 25 Political Capital');
  p.pc -= 25;
  T.overlord = p.code; T.puppetSince = G.day;
  news(`🧷 ${T.name} becomes a client state of ${p.name}.`, 'player', p.code);
  bus.emit('mapdirty'); bus.emit('fx', { type: 'pulse', at: T.cap, color: p.color, big: true });
  return ok('Client state established');
}
export function integratePuppet(t: string): Result {
  const p = player(), T = N(t);
  if (T.overlord !== p.code) return fail('Not your client state');
  if (G.day - (T.puppetSince || 0) < 365) return fail('Must be a client state for 1 year');
  if (p.pc < 40) return fail('Needs 40 Political Capital');
  p.pc -= 40;
  import('./war').then(m => m.annex(p.code, t));
  addExposure(0);
  majors().forEach(m => m.code !== p.code && addRel(m.code, p.code, -6));
  return ok('Integration underway');
}
export function blocEligibility(b: string): { ok: boolean; why: string; chance: number } {
  const p = player();
  if (p.blocs.includes(b)) return { ok: false, why: 'Already a member', chance: 0 };
  const members = majors().filter(m => m.blocs.includes(b));
  if (b === 'EU' && !(['europe', 'eeurope'].includes(p.region) || p.code === 'TUR')) return { ok: false, why: 'Must be European', chance: 0 };
  if (b === 'EU' && p.gov !== 'democracy') return { ok: false, why: 'Must be a democracy', chance: 0 };
  if (b === 'EU' && p.corruption > 55) return { ok: false, why: 'Corruption must be under 55', chance: 0 };
  if (b === 'NATO' && atWarAny(p.code)) return { ok: false, why: 'Cannot join while at war', chance: 0 };
  if (b === 'NATO' && !['europe', 'eeurope', 'namerica'].includes(p.region) && p.code !== 'TUR') return { ok: false, why: 'Must be North Atlantic / European', chance: 0 };
  if (b === 'GCC' && p.region !== 'mideast') return { ok: false, why: 'Gulf states only', chance: 0 };
  if (b === 'ASEAN' && p.region !== 'seasia') return { ok: false, why: 'Southeast Asia only', chance: 0 };
  if (b === 'AU' && p.region !== 'africa') return { ok: false, why: 'African states only', chance: 0 };
  if (b === 'MERCOSUR' && p.region !== 'samerica') return { ok: false, why: 'South America only', chance: 0 };
  if (b === 'CSTO' && !['eeurope', 'casia'].includes(p.region)) return { ok: false, why: 'Post-Soviet states only', chance: 0 };
  if (b === 'OPEC' && p.res.oil < 25) return { ok: false, why: 'Need significant oil output (25+)', chance: 0 };
  if (!members.length) return { ok: true, why: '', chance: 0.9 };
  const veto = members.find(m => getRel(m.code, p.code) < -20);
  if (veto) return { ok: false, why: `${veto.name} vetoes (relations ${getRel(veto.code, p.code).toFixed(0)})`, chance: 0 };
  const avg = members.reduce((s, m) => s + getRel(m.code, p.code), 0) / members.length;
  return { ok: true, why: `Average member relations: ${avg.toFixed(0)}`, chance: clamp((avg - 25) / 45 + foreignBonus(p), 0, 0.95) };
}
export function applyBloc(b: string): Result {
  const p = player();
  const e = blocEligibility(b);
  if (!e.ok) return fail(e.why);
  if (p.pc < 30) return fail('Needs 30 Political Capital');
  p.pc -= 30;
  if (!chance(e.chance)) return fail(`${BLOCS[b].name} members vote against your accession.`);
  p.blocs.push(b);
  majors().filter(m => m.blocs.includes(b) && m.code !== p.code).forEach(m => addRel(m.code, p.code, 10));
  news(`🎉 ${p.name} joins ${BLOCS[b].name}!`, 'player', p.code);
  bus.emit('fx', { type: 'pulse', at: p.cap, color: BLOCS[b].color, big: true });
  return ok(`Welcome to ${BLOCS[b].name}!`);
}
export function leaveBloc(b: string): Result {
  const p = player();
  p.blocs = p.blocs.filter(x => x !== b);
  majors().filter(m => m.blocs.includes(b)).forEach(m => addRel(m.code, p.code, -15));
  news(`🚪 ${p.name} leaves ${BLOCS[b].name}.`, 'player', p.code);
  return ok('Left ' + BLOCS[b].name);
}

// ---------------- War ----------------
export function playerDeclareWar(t: string): Result {
  const p = player();
  if (atWar(p.code, t)) return fail('Already at war');
  if (hasPact(p.code, t)) return fail('Break your alliance first');
  if (hasNap(p.code, t)) { G.naps = G.naps.filter(k => k !== pairKey(p.code, t)); majors().forEach(m => addRel(m.code, p.code, -10)); }
  const w = declareWar(p.code, t);
  return w ? ok('War declared', { war: w.id }) : fail('Could not declare war');
}
export function offerPeace(warId: string, terms: PeaceTerms): Result {
  const w = G.wars.find(x => x.id === warId);
  if (!w) return fail('War not found');
  const p = player();
  const enemy = w.sideA.includes(p.code) ? w.sideB[0] : w.sideA[0];
  const pr = peaceChance(w, p.code, enemy, terms);
  if (!chance(pr)) return fail(`${N(enemy).name} refuses your terms.`);
  const loser = terms === 'white' ? enemy : enemy;
  makePeace(w, p.code, loser, terms);
  return ok('Peace signed');
}
export function surrender(warId: string): Result {
  const w = G.wars.find(x => x.id === warId);
  if (!w) return fail('War not found');
  const p = player();
  const enemy = w.sideA.includes(p.code) ? w.sideB[0] : w.sideA[0];
  makePeace(w, enemy, p.code, 'cede');
  p.stability -= 10; p.factions.nationalists.approval -= 20;
  return ok('Surrendered');
}
export function setStance(warId: string, frontIdx: number, stance: 'push' | 'hold') {
  const w = G.wars.find(x => x.id === warId);
  if (w?.fronts[frontIdx]) w.fronts[frontIdx].stance[G.player] = stance;
}
export function toggleMobilize(): Result {
  const p = player();
  p.mobilized = !p.mobilized;
  if (p.mobilized) { p.factions.military.approval += 6; p.factions.workers.approval -= 4; }
  return ok(p.mobilized ? 'Full mobilization ordered' : 'Demobilized');
}
export function playerStrike(t: string, kind: 'air' | 'missile' | 'nuke'): Result {
  if (!atWar(G.player, t)) return fail('Not at war with them');
  if (kind === 'nuke' && !S().nukes) return fail('Nuclear weapons are disabled in this world');
  const r = strike(G.player, t, kind);
  if (!r.ok) return fail('No warheads available');
  return ok(r.intercepted ? 'Intercepted by missile defense!' : 'Direct hit');
}
export function respondProposal(id: string, accept: boolean): Result {
  const pr = G.proposals.find(x => x.id === id);
  if (!pr) return fail('Expired');
  G.proposals = G.proposals.filter(x => x !== pr);
  const p = player();
  if (!accept) {
    addRel(pr.from, p.code, pr.kind === 'calltoarms' ? -40 : -4);
    if (pr.kind === 'calltoarms') { G.pacts = G.pacts.filter(k => k !== pairKey(p.code, pr.from)); news(`💔 You abandoned ${N(pr.from).name}. The alliance is broken.`, 'player', p.code); }
    return ok('Declined');
  }
  switch (pr.kind) {
    case 'trade': G.trade.push(pairKey(p.code, pr.from)); addRel(p.code, pr.from, 5); bus.emit('fx', { type: 'tradeNew', a: p.code, b: pr.from }); break;
    case 'alliance': G.pacts.push(pairKey(p.code, pr.from)); addRel(p.code, pr.from, 10); break;
    case 'nap': G.naps.push(pairKey(p.code, pr.from)); break;
    case 'aid_request': { const r = foreignAid(pr.from, (pr.data.amount / p.gdp) * 100); if (!r.ok) return r; break; }
    case 'calltoarms': { const w = G.wars.find(x => x.id === pr.data.war); if (w) { const side = w.sideA.includes(pr.from) ? 'A' : 'B'; joinWar(w, p.code, side); news(`⚔ ${p.name} joins the war alongside ${N(pr.from).name}!`, 'player', p.code); addRel(p.code, pr.from, 15); } break; }
    case 'peace': { const w = G.wars.find(x => x.id === pr.data.war); if (w) { if (pr.data.terms === 'cede') makePeace(w, p.code, pr.from, 'cede'); else makePeace(w, p.code, pr.from, 'white'); } break; }
  }
  return ok('Accepted');
}

// ---------------- Intelligence ----------------
export const INTEL_OPS = [
  { id: 'steal', name: 'Steal Technology', icon: '💾', desc: 'Exfiltrate research. +3 tech (more if they are ahead).', pc: 12 },
  { id: 'destabilize', name: 'Destabilize', icon: '🧨', desc: 'Stoke unrest. Target stability -10.', pc: 15 },
  { id: 'sabotage', name: 'Sabotage Industry', icon: '🔥', desc: 'Hit factories and pipelines. Target growth -1.5% for 6 months.', pc: 15 },
  { id: 'opposition', name: 'Fund the Opposition', icon: '🗳', desc: 'Back their opposition. Ruling party loses support at the next election.', pc: 12 },
  { id: 'coup', name: 'Incite a Coup', icon: '🎖', desc: 'Only if their stability < 40. A friendly regime takes over (+40 relations).', pc: 30 },
  { id: 'casus', name: 'Fabricate Casus Belli', icon: '📜', desc: 'Manufacture a justified pretext for war (12 months). Avoids world outrage.', pc: 15 },
  { id: 'propaganda', name: 'Propaganda Blitz', icon: '📻', desc: 'Improve how their public sees you. Relations +12.', pc: 8 },
];
export function runIntel(op: string, t: string): Result {
  const p = player(), T = N(t);
  const def = INTEL_OPS.find(o => o.id === op)!;
  if ((p.spyCooldown || 0) > G.day) return fail(`Agents regrouping (${p.spyCooldown! - G.day} days)`);
  if (p.pc < def.pc) return fail(`Needs ${def.pc} Political Capital`);
  if (op === 'coup' && T.stability >= 40) return fail('Target too stable for a coup');
  p.pc -= def.pc;
  p.spyCooldown = G.day + 30;
  const pr = intelChance(p, T);
  if (!chance(pr)) {
    addRel(t, p.code, -25);
    news(`🕵 ${N(t).name} arrests ${p.adj} spies! Diplomatic crisis.`, 'player', p.code);
    return fail('Operation blown! Agents captured. Relations -25.');
  }
  switch (op) {
    case 'steal': p.techLevel = Math.min(100, p.techLevel + 3 + Math.max(0, (T.techLevel - p.techLevel) * 0.08)); break;
    case 'destabilize': T.stability = Math.max(0, T.stability - 10); break;
    case 'sabotage': T.mods.push({ id: uid('m'), label: 'Sabotage', fx: { growth: -1.5 }, until: G.day + 180 }); break;
    case 'opposition': { const r = T.parties.find(x => x.id === T.ruling); if (r) T.campaign[r.id] = (T.campaign[r.id] || 1) * 0.7; T.stability -= 3; break; }
    case 'coup': {
      T.leader = genPolitician(poolOf(T), Math.random, { econ: p.leader.ideology.econ, social: p.leader.ideology.social, nat: 0 });
      T.leader.name = 'Gen. ' + T.leader.name;
      if (T.gov === 'democracy') T.gov = 'hybrid';
      setRel(p.code, t, Math.max(getRel(p.code, t) + 40, 30));
      news(`🎖 Coup in ${T.name}! A new regime seizes power.`, 'politics', t);
      bus.emit('fx', { type: 'pulse', at: T.cap, color: '#ff5050', big: true });
      break;
    }
    case 'casus': G.casusBelli.push(`${p.code}>${t}:${G.day + 365}`); break;
    case 'propaganda': addRel(p.code, t, 12); break;
  }
  return ok(`Success (${Math.round(pr * 100)}% odds)`);
}

// ---------------- Projects ----------------
export function startProject(id: string): Result {
  const p = player(), def = PROJECT_MAP[id];
  if (p.projects.some(x => x.id === id)) return fail('Already started');
  if (p.techLevel < def.tech) return fail(`Requires Tech Level ${def.tech}`);
  if (def.world && G.wonders[id]) return fail('Already built by ' + N(G.wonders[id]).name);
  const cost = (p.gdp * def.costPct) / 100;
  p.treasury -= cost;
  if (p.treasury < 0) { p.debt -= p.treasury; p.treasury = 0; }
  p.projects.push({ id, progress: 0, done: false });
  news(`🏗 Construction begins: ${def.name}.`, 'player', p.code);
  return ok('Construction started');
}
export function rushProject(id: string): Result {
  const p = player(), def = PROJECT_MAP[id];
  const pr = p.projects.find(x => x.id === id && !x.done);
  if (!pr) return fail('Not under construction');
  const cost = (p.gdp * def.costPct) / 100 * 0.25;
  if (p.treasury < cost) return fail('Treasury too low');
  p.treasury -= cost; pr.progress = Math.min(def.months - 1, pr.progress + Math.ceil(def.months * 0.2));
  return ok('Construction accelerated');
}

// ---------------- Divine ----------------
export function divine(id: string, target?: string): Result {
  const d = DIVINE.find(x => x.id === id)!;
  const p = player();
  if (G.divine.unmasked) return fail('Your powers are lost: you have been unmasked');
  if (G.divine.influence < d.cost) return fail(`Needs ${d.cost} Divine Influence`);
  if (d.target && !target) return fail('Choose a target nation');
  if (d.target === 'war' && (!target || !atWar(p.code, target))) return fail('Target must be an enemy at war');
  G.divine.influence -= d.cost;
  addExposure(d.exposure);
  G.stats.divineActs++;
  const T = target ? N(target) : p;
  switch (id) {
    case 'calm': applyFx(p, { stability: 12, approvalAll: 5 }); break;
    case 'harvest': p.mods.push({ id: 'harvest', label: 'Blessed Harvest', fx: { res: { food: 30 } }, until: G.day + 365 }); applyFx(p, { f: { workers: 6, traditionalists: 4 } }); break;
    case 'genius': p.techLevel = Math.min(100, p.techLevel + 6); break;
    case 'prosperity': p.mods.push({ id: 'golden', label: 'Golden Age', fx: { growth: 1.5 }, until: G.day + 365 }); break;
    case 'dream': G.intelReveal = 12; break;
    case 'cover': break;
    case 'storm': T.gdp *= 0.97; T.stability = Math.max(0, T.stability - 12); news(`🌪 A freak catastrophe devastates ${T.name}.`, 'world', T.code); break;
    case 'possess': addRel(p.code, T.code, 45); news(`🎭 ${T.leader.name} of ${T.name} makes a surprising pivot toward ${p.name}.`, 'world', T.code); break;
    case 'smite': T.divisions *= 0.8; news(`⚡ Lightning from a clear sky strikes ${T.adj} forces. Witnesses speak of divine wrath.`, 'war', T.code); break;
    case 'miracle': applyFx(p, { stability: 20, approvalAll: 20, f: { traditionalists: 30 } }); news(`🌟 MIRACLE in ${p.name}! Millions witness the impossible.`, 'divine', p.code); break;
  }
  bus.emit('divine', { id, target: T.code });
  bus.emit('fx', { type: 'divine', id, at: T.cap });
  return ok(d.name);
}

export function enemyList() { return enemiesOf(G.player); }
export function playerWars(): War[] { return warsOf(G.player); }
export function nearbyCheck(t: string) { return nearby(G.player, t, 2500); }
export type { Proposal };
