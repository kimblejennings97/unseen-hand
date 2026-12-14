import { BLOCS } from '../data/nations';
import { LAW_MAP } from '../data/laws';
import { PROJECT_MAP } from '../data/projects';
import { TERR, TERRITORIES, distKm } from './geo';
import type { Fx, Game, Nation, War } from './types';
import { clamp, pairKey } from './util';

export let G: Game = null as any;
export const setGame = (g: Game) => (G = g);

export const N = (c: string) => G.nations[c];
export const player = () => G.nations[G.player];
export const majors = () => Object.values(G.nations).filter(n => n.major && n.alive);
export const living = () => Object.values(G.nations).filter(n => n.alive);

export const getRel = (a: string, b: string) => (a === b ? 100 : G.relations[pairKey(a, b)] ?? defaultRel(a, b));
function defaultRel(a: string, b: string) {
  const na = G.nations[a], nb = G.nations[b];
  if (!na || !nb) return 0;
  return na.region === nb.region ? 10 : 0;
}
export const setRel = (a: string, b: string, v: number) => { if (a !== b) G.relations[pairKey(a, b)] = clamp(v, -100, 100); };
export const addRel = (a: string, b: string, d: number) => setRel(a, b, getRel(a, b) + d);

export const sharedBloc = (a: string, b: string, defenseOnly = false) => {
  const na = N(a), nb = N(b);
  return na.blocs.filter(x => nb.blocs.includes(x) && (!defenseOnly || BLOCS[x]?.defense));
};
export const hasPact = (a: string, b: string) => G.pacts.includes(pairKey(a, b)) || sharedBloc(a, b, true).length > 0;
export const hasTrade = (a: string, b: string) => G.trade.includes(pairKey(a, b));
export const hasNap = (a: string, b: string) => G.naps.includes(pairKey(a, b));
export const sanctions = (from: string, to: string) => G.sanctions.includes(from + '>' + to);
export const sanctionersOf = (c: string) => G.sanctions.filter(s => s.endsWith('>' + c)).map(s => s.split('>')[0]);
export const tradePartners = (c: string) => G.trade.filter(k => k.split('|').includes(c)).map(k => k.split('|').find(x => x !== c)!);

export const warsOf = (c: string) => G.wars.filter(w => w.sideA.includes(c) || w.sideB.includes(c));
export const enemiesIn = (w: War, c: string) => (w.sideA.includes(c) ? w.sideB : w.sideA);
export const atWar = (a: string, b: string) => G.wars.some(w => (w.sideA.includes(a) && w.sideB.includes(b)) || (w.sideB.includes(a) && w.sideA.includes(b)));
export const atWarAny = (c: string) => warsOf(c).length > 0;
export const enemiesOf = (c: string) => [...new Set(warsOf(c).flatMap(w => enemiesIn(w, c)))];

export function territoriesOf(c: string) { return TERRITORIES.filter(t => G.owner[t.key] === c); }

// % of a nation's land held by others (wartime occupation + ceded)
export function occupationOf(c: string) {
  let occ = 0;
  for (const w of G.wars) for (const f of w.fronts) {
    if (f.d === c && f.control > 0) occ += f.control;
    if (f.a === c && f.control < 0) occ += -f.control;
  }
  const n = N(c);
  if (n) occ += Object.values(n.ceded).reduce((s, v) => s + v, 0);
  return Math.min(100, occ);
}

export function adjacent(a: string, b: string) {
  const ta = territoriesOf(a);
  return ta.some(t => t.neighbors.some(k => G.owner[k] === b));
}
export function nearby(a: string, b: string, km = 1600) {
  if (adjacent(a, b)) return true;
  const na = N(a), nb = N(b);
  return distKm(na.cap, nb.cap) < km;
}

export function militaryStrength(n: Nation) {
  return n.divisions * n.quality * (0.6 + n.readiness / 250);
}
export function econPower(n: Nation) { return Math.pow(Math.max(1, n.gdp), 0.72); }
export function power(n: Nation) {
  // Compressed so the USA & China don't dwarf everyone
  const nuke = n.nukes > 0 ? 12 + Math.log10(n.nukes + 1) * 8 : 0;
  return econPower(n) * (0.55 + n.techLevel / 160) * 0.25 + militaryStrength(n) * 0.6 + nuke + n.stability * 0.4;
}
export function powerRanking() {
  return majors().sort((a, b) => power(b) - power(a));
}
export function rankOf(c: string) { return powerRanking().findIndex(n => n.code === c) + 1; }
export function gdpRanking() { return majors().sort((a, b) => b.gdp - a.gdp); }
export function gdpRankOf(c: string) { return gdpRanking().findIndex(n => n.code === c) + 1; }

export const isDem = (n: Nation) => n.gov === 'democracy' || n.gov === 'hybrid';

export function hasProject(n: Nation, id: string) { return n.projects.some(p => p.id === id && p.done); }

export function addFx(t: Required<Pick<Fx, 'growth' | 'stability' | 'corruption' | 'research' | 'readiness' | 'pollution' | 'revenue' | 'pc' | 'di' | 'exposure' | 'relationsAll' | 'divisionsPct'>> & { f: any; res: any }, fx: Fx, mult = 1) {
  for (const k of ['growth', 'stability', 'corruption', 'research', 'readiness', 'pollution', 'revenue', 'pc', 'di', 'exposure', 'relationsAll', 'divisionsPct'] as const)
    if (fx[k]) (t as any)[k] += (fx[k] as number) * mult;
  if (fx.f) for (const k in fx.f) t.f[k] = (t.f[k] || 0) + (fx.f as any)[k] * mult;
  if (fx.res) for (const k in fx.res) t.res[k] = (t.res[k] || 0) + (fx.res as any)[k] * mult;
}

export function totalFx(n: Nation) {
  const t = { growth: 0, stability: 0, corruption: 0, research: 0, readiness: 0, pollution: 0, revenue: 0, pc: 0, di: 0, exposure: 0, relationsAll: 0, divisionsPct: 0, f: {} as any, res: {} as any };
  n.laws.forEach(id => LAW_MAP[id] && addFx(t, LAW_MAP[id].fx));
  n.projects.forEach(p => p.done && PROJECT_MAP[p.id] && addFx(t, PROJECT_MAP[p.id].fx));
  n.mods.forEach(m => addFx(t, m.fx));
  // cabinet
  const c = n.cabinet;
  const sk = (r: keyof typeof c) => (c[r] ? c[r]!.skill - 3 : -1);
  t.growth += sk('finance') * 0.12; t.revenue += sk('finance') * 0.25;
  t.stability += sk('interior') * 1.5; t.corruption -= sk('interior') * 0.6;
  t.readiness += sk('defense') * 3;
  Object.values(c).forEach(p => {
    if (!p) return;
    if (p.traits.includes('technocrat')) { t.growth += 0.15; t.research += 5; }
    if (p.traits.includes('populist')) { t.growth -= 0.1; t.f.workers = (t.f.workers || 0) + 4; }
    if (p.traits.includes('corrupt')) t.corruption += 2;
    if (p.traits.includes('reformer')) t.corruption -= 1.5;
    if (p.traits.includes('charismatic')) t.pc += 0.8;
    if (p.traits.includes('incompetent')) { t.growth -= 0.15; t.stability -= 1; }
    if (p.traits.includes('hawk')) { t.readiness += 3; t.f.military = (t.f.military || 0) + 3; }
    if (p.traits.includes('pious')) t.di += 0.3;
  });
  const L = n.leader;
  if (L.traits.includes('charismatic')) t.pc += 1.5;
  if (L.traits.includes('populist')) t.f.workers = (t.f.workers || 0) + 5;
  if (L.traits.includes('pious')) t.di += 0.5;
  return t;
}

export function intelChance(n: Nation, target: Nation) {
  let p = 0.42 + ((n.cabinet.intel?.skill ?? 2) - 3) * 0.06;
  if (n.cabinet.intel?.traits.includes('spymaster')) p += 0.12;
  if (n.laws.includes('surveillance')) p += 0.05;
  if (hasProject(n, 'cyber')) p += 0.15;
  if (hasProject(n, 'quantum')) p += 0.25;
  if (n.blocs.includes('FIVEEYES')) p += 0.05;
  if (hasProject(target, 'cyber')) p -= 0.12;
  if (hasProject(target, 'quantum')) p -= 0.3;
  p += (n.techLevel - target.techLevel) * 0.004;
  return clamp(p, 0.05, 0.92);
}

export function capitalOf(c: string): [number, number] {
  const n = N(c);
  return n ? n.cap : [0, 0];
}

export function terrCentroid(key: string) { return TERR[key]?.centroid; }

export const inTruce = (a: string, b: string) => G.truces.some(t => { const [k, d] = t.split(':'); return k === pairKey(a, b) && +d > G.day; });
