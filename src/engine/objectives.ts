import { G, N, getRel, gdpRankOf, rankOf, occupationOf, sanctionersOf, atWarAny, majors, tradePartners, hasProject, enemiesOf } from './query';
import type { Nation, ObjectiveState } from './types';
import { clamp, dateToDay } from './util';
export const OBJ_END = { year: 2037 };

interface ObjDef { id: string; text: string; kind: 'reach' | 'maintain'; check: (n: Nation) => number }

const p = (v: number, goal: number) => clamp(v / goal, 0, 1);
const pInv = (v: number, goal: number, worst: number) => clamp((worst - v) / (worst - goal), 0, 1);

const O = {
  rank: (r: number): ObjDef => ({ id: 'rank' + r, text: `Become a Top-${r} world power`, kind: 'maintain', check: n => (rankOf(n.code) <= r ? 1 : clamp(r / rankOf(n.code), 0, 0.95)) }),
  rank1: (): ObjDef => ({ id: 'rank1', text: 'Be the #1 world power', kind: 'maintain', check: n => (rankOf(n.code) === 1 ? 1 : 0.5 / rankOf(n.code) + 0.3) }),
  gdpRank: (r: number): ObjDef => ({ id: 'gdprank' + r, text: `Reach a Top-${r} economy`, kind: 'maintain', check: n => (gdpRankOf(n.code) <= r ? 1 : clamp(r / gdpRankOf(n.code), 0, 0.95)) }),
  gdpX: (x: number): ObjDef => ({ id: 'gdpx' + x, text: `Grow GDP to ${x}× its starting size`, kind: 'reach', check: n => p(n.gdp / n.gdp0 - 1, x - 1) }),
  stab: (v: number): ObjDef => ({ id: 'stab' + v, text: `Stability of ${v}+`, kind: 'maintain', check: n => p(n.stability, v) }),
  appr: (v: number): ObjDef => ({ id: 'appr' + v, text: `Public approval of ${v}%+`, kind: 'maintain', check: n => p(n.approval, v) }),
  debt: (v: number): ObjDef => ({ id: 'debt' + v, text: `Debt below ${v}% of GDP`, kind: 'maintain', check: n => pInv((n.debt / n.gdp) * 100, v, v * 2) }),
  bloc: (b: string, name: string): ObjDef => ({ id: 'bloc' + b, text: `Join ${name}`, kind: 'reach', check: n => (n.blocs.includes(b) ? 1 : 0) }),
  keepBloc: (b: string, count: number, name: string): ObjDef => ({ id: 'keep' + b, text: `Keep ${name} intact (${count}+ members)`, kind: 'maintain', check: () => p(majors().filter(m => m.blocs.includes(b)).length, count) }),
  noOcc: (): ObjDef => ({ id: 'noocc', text: 'Restore full territorial integrity', kind: 'maintain', check: n => 1 - occupationOf(n.code) / 100 >= 0.999 ? 1 : clamp(1 - occupationOf(n.code) / 30, 0, 0.95) }),
  survive: (_year: number): ObjDef => ({ id: 'survive', text: `Survive as an independent nation until ${OBJ_END.year}`, kind: 'reach', check: n => (n.alive && !n.overlord ? p(G.day, G.endDay) : 0) }),
  rel: (c: string, v: number): ObjDef => ({ id: 'rel' + c, text: `Relations of ${v}+ with ${N(c)?.name ?? c}`, kind: 'maintain', check: n => p(getRel(n.code, c) + 100, v + 100) }),
  control: (c: string): ObjDef => ({ id: 'ctrl' + c, text: `Bring ${N(c)?.name ?? c} under your control`, kind: 'reach', check: n => { const t = N(c); return !t || !t.alive || t.overlord === n.code ? 1 : 0; } }),
  sanctionFree: (max: number): ObjDef => ({ id: 'sanc', text: `Reduce sanctions against you to ${max} or fewer nations`, kind: 'maintain', check: n => pInv(sanctionersOf(n.code).length, max, 25) }),
  tech: (v: number): ObjDef => ({ id: 'tech' + v, text: `Reach Tech Level ${v}`, kind: 'reach', check: n => p(n.techLevel, v) }),
  peace: (): ObjDef => ({ id: 'peace', text: 'Be at peace', kind: 'maintain', check: n => (atWarAny(n.code) ? 0 : 1) }),
  trade: (k: number): ObjDef => ({ id: 'trade' + k, text: `Sign ${k} trade agreements`, kind: 'maintain', check: n => p(tradePartners(n.code).length, k) }),
  wonder: (): ObjDef => ({ id: 'wonder', text: 'Complete a World Wonder', kind: 'reach', check: n => (Object.values(G.wonders).includes(n.code) ? 1 : 0) }),
  project: (id: string, name: string): ObjDef => ({ id: 'proj' + id, text: `Complete: ${name}`, kind: 'reach', check: n => (hasProject(n, id) ? 1 : 0) }),
  regionLead: (codes: string[], v: number, label: string): ObjDef => ({ id: 'lead', text: `Lead ${label}: relations ${v}+ with ${codes.map(c => N(c)?.name).join(', ')}`, kind: 'maintain', check: n => codes.reduce((s, c) => s + p(getRel(n.code, c) + 100, v + 100), 0) / codes.length }),
  faction: (f: string, v: number, label: string): ObjDef => ({ id: 'fac' + f, text: `${label} approval ${v}+`, kind: 'maintain', check: n => p((n.factions as any)[f].approval, v) }),
  noNukeEnemy: (c: string): ObjDef => ({ id: 'nonuke' + c, text: `Prevent ${N(c)?.name} from obtaining nuclear weapons`, kind: 'maintain', check: () => (N(c)?.nukes ? 0 : 1) }),
  nukes: (): ObjDef => ({ id: 'nukes', text: 'Acquire a nuclear deterrent', kind: 'reach', check: n => (n.nukes > 0 ? 1 : n.nuclearProgram ? p(n.nuclearProgram, 36) * 0.95 : 0) }),
  winVs: (c: string): ObjDef => ({ id: 'winvs' + c, text: `End the war with ${N(c)?.name} on favorable terms`, kind: 'reach', check: n => (!enemiesOf(n.code).includes(c) && G.victories.includes(n.code + '>' + c) ? 1 : 0) }),
  pollution: (v: number): ObjDef => ({ id: 'poll', text: `Reduce pollution below ${v}`, kind: 'maintain', check: n => pInv(n.pollution, v, 90) }),
  resource: (r: string, v: number, label: string): ObjDef => ({ id: 'res' + r, text: `${label} production of ${v}+`, kind: 'maintain', check: n => p((n.res as any)[r], v) }),
};

const SPECIFIC: Record<string, () => ObjDef[]> = {
  USA: () => [O.rank1(), O.keepBloc('NATO', 15, 'NATO'), O.rel('TWN', 40), O.debt(110), O.stab(60), O.survive(2037)],
  CHN: () => [O.rank1(), O.control('TWN'), O.gdpRank(1), O.stab(60), O.wonder()],
  RUS: () => [O.winVs('UKR'), O.sanctionFree(6), O.rank(3), O.stab(50), O.rel('CHN', 60)],
  IND: () => [O.rank(3), O.gdpX(1.8), O.tech(70), O.stab(60), O.rel('PAK', 0)],
  UKR: () => [O.survive(2037), O.noOcc(), O.bloc('EU', 'the European Union'), O.bloc('NATO', 'NATO'), O.gdpX(1.5)],
  BRA: () => [O.gdpRank(6), O.regionLead(['ARG', 'COL', 'CHL', 'PER', 'VEN'], 50, 'South America'), O.faction('workers', 65, 'Workers'), O.project('greenwall', 'Great Green Wall'), O.stab(60)],
  ISR: () => [O.survive(2037), O.rel('SAU', 40), O.noNukeEnemy('IRN'), O.tech(85), O.stab(55)],
  IRN: () => [O.sanctionFree(3), O.rank(10), O.stab(50), O.rel('SAU', 30), O.nukes()],
  TWN: () => [O.survive(2037), O.tech(95), O.rel('USA', 75), O.rel('JPN', 70), O.stab(60)],
  PRK: () => [O.survive(2037), O.sanctionFree(3), O.gdpX(2), O.stab(50)],
  DEU: () => [O.rank(5), O.gdpX(1.3), O.keepBloc('EU', 12, 'the EU'), O.pollution(30), O.stab(65)],
  JPN: () => [O.rank(5), O.debt(180), O.tech(85), O.rel('KOR', 50), O.stab(65)],
  GBR: () => [O.rank(6), O.gdpX(1.3), O.trade(8), O.rel('USA', 80), O.stab(60)],
  FRA: () => [O.rank(6), O.debt(100), O.wonder(), O.stab(60), O.keepBloc('EU', 12, 'the EU')],
  SAU: () => [O.gdpX(1.6), O.resource('goods', 35, 'Manufacturing'), O.rel('ISR', 30), O.rank(10), O.stab(65)],
  TUR: () => [O.rank(8), O.gdpX(1.6), O.bloc('EU', 'the European Union'), O.stab(55)],
  KOR: () => [O.rank(8), O.tech(85), O.rel('PRK', 0), O.stab(60)],
  POL: () => [O.rank(10), O.gdpX(1.6), O.stab(65), O.rel('UKR', 70)],
  MEX: () => [O.gdpRank(10), O.stab(60), O.rel('USA', 60), O.faction('workers', 60, 'Workers')],
  EGY: () => [O.gdpX(1.8), O.stab(55), O.debt(70), O.rel('ETH', 20)],
  NGA: () => [O.gdpX(2), O.stab(55), O.resource('goods', 30, 'Manufacturing'), O.rank(15)],
  CUB: () => [O.survive(2037), O.sanctionFree(0), O.gdpX(1.8), O.rel('USA', 30)],
  VEN: () => [O.gdpX(2), O.sanctionFree(0), O.stab(50), O.debt(100)],
};

const ARCH: Record<string, (n: Nation) => ObjDef[]> = {
  superpower: () => [O.rank1(), O.stab(60), O.debt(110), O.wonder()],
  great: () => [O.rank(4), O.gdpX(1.4), O.stab(60), O.tech(75)],
  regional: () => [O.rank(10), O.gdpX(1.6), O.stab(60), O.trade(5)],
  developing: () => [O.gdpX(2), O.stab(60), O.appr(60), O.debt(60)],
  petro: n => [O.gdpX(1.6), O.resource('goods', Math.max(25, n.res.goods + 15), 'Manufacturing'), O.stab(60), O.trade(5)],
  richsmall: () => [O.gdpX(1.4), O.tech(80), O.appr(65), O.pollution(25)],
  embattled: () => [O.survive(2037), O.noOcc(), O.gdpX(1.5), O.stab(50)],
};

export function initObjectives(n: Nation): ObjectiveState[] {
  const defs = (SPECIFIC[n.code] ?? (() => ARCH[n.arch](n)))();
  return defs.map(d => ({ id: d.id, text: d.text, kind: d.kind, done: false, progress: 0 }));
}

let DEF_CACHE: Record<string, ObjDef> = {};
function defsFor(n: Nation) {
  const defs = (SPECIFIC[n.code] ?? (() => ARCH[n.arch](n)))();
  DEF_CACHE = Object.fromEntries(defs.map(d => [d.id, d]));
}

export function updateObjectives(): 'victory' | null {
  const n = N(G.player);
  if (!n) return null;
  defsFor(n);
  let all = true;
  for (const o of G.objectives) {
    const d = DEF_CACHE[o.id];
    if (!d) continue;
    const v = d.check(n);
    o.progress = v;
    if (o.kind === 'reach') { if (v >= 1) o.done = true; }
    else o.done = v >= 1;
    if (!o.done) all = false;
  }
  return all ? 'victory' : null;
}
