import { NATIONS, PACTS, RELATIONS, SANCTIONS, START_WARS, type NationSeed } from '../data/nations';
import { TERRITORIES } from './geo';
import { genFactions, genParties, genPolitician, rngFor } from './politics';
import { initObjectives, OBJ_END } from './objectives';
import { calibrate, computeVotes, allocateSeats } from './sim';
import { initCrises } from './crises';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import { setGame } from './query';
import { RES_KEYS, type Game, type Nation, type ResKey } from './types';
import { clamp, dateToDay, hashStr, mulberry, pairKey } from './util';

function hsl(h: number, s: number, l: number) { return `hsl(${h},${s}%,${l}%)`; }

export function seedQuality(milB: number, milK: number, tech: number) {
  const perSoldierK = (milB * 1e6) / Math.max(1, milK * 1000) / 1000 * 1000; // $K per soldier
  return 0.6 + 0.22 * Math.log2(1 + perSoldierK / 40) + tech / 250;
}

function makeNation(s: NationSeed): Nation {
  const rnd = rngFor(s.code);
  const rich = s.gdp / s.pop > 25;
  const mid = s.gdp / s.pop > 8;
  const techLevel = Math.round(18 + s.res[5] * 0.55 + (rich ? 8 : mid ? 3 : 0));
  const budget = {
    military: clamp((s.milB / s.gdp) * 100, 0.5, 30),
    welfare: (rich ? 14 : mid ? 8 : 4) + (s.gov === 'communist' ? 3 : 0),
    education: rich ? 5 : mid ? 4 : 3,
    infrastructure: rich ? 3 : 4,
    research: clamp(s.res[5] / 30, 0.3, 4.5),
  };
  const spend = Object.values(budget).reduce((a, b) => a + b, 0) + 5;
  const interest = s.debtPct * 0.035;
  // tax set so the starting deficit is ~1.5-2.5% of GDP after corruption leakage
  const taxRate = clamp((spend + interest - (rich ? 1.5 : 2.5)) / (1 - s.corruption / 300), 8, 60);
  const parties = genParties(s, rnd);
  const ruling = parties[s.gov === 'democracy' && rnd() < 0.45 ? 1 : 0];
  const res = {} as Record<ResKey, number>;
  RES_KEYS.forEach((k, i) => (res[k] = s.res[i]));
  const divisions = Math.round(s.milK / 10);
  const n: Nation = {
    code: s.code, iso2: s.iso2, name: s.name, adj: s.adj || s.name, gov: s.gov, region: s.region, arch: s.arch,
    color: s.color || hsl(hashStr(s.code) % 360, 55, 50), major: true, alive: true, cap: s.cap,
    pop: s.pop, gdp: s.gdp, gdp0: s.gdp, baseGrowth: s.growth, growth: s.growth, debt: (s.gdp * s.debtPct) / 100, treasury: s.gdp * 0.05,
    taxRate, budget, budget0: { military: budget.military, welfare: budget.welfare, education: budget.education },
    divisions, divisions0: divisions, quality: seedQuality(s.milB, s.milK, techLevel), navy: s.milB, nukes: s.nukes, readiness: 55 + rnd() * 20, mobilized: false,
    res, resBalance: { oil: 0, gas: 0, food: 0, metals: 0, rare: 0, tech: 0, goods: 0 }, tradeIncome: 0,
    stability: 0, approval: 0, corruption: s.corruption, techLevel, pollution: clamp(20 + s.res[6] * 0.35 + (s.res[0] + s.res[1]) * 0.12, 5, 90),
    factions: genFactions(s, rnd), laws: [], leader: ruling.leader, cabinet: {}, candidates: [],
    parties, ruling: ruling.id, nextElection: 0, term: s.gov === 'democracy' ? (['USA', 'AUS', 'NZL'].includes(s.code) ? 4 : 5) : s.gov === 'hybrid' ? 5 : 0, seats: s.gov === 'democracy' || s.gov === 'hybrid' ? 300 : 0,
    pc: 40, warExhaustion: 0, blocs: [...s.blocs], projects: [], ceded: {}, influence: {}, mods: [], lastRevenue: 0, lastExpense: 0,
    history: { gdp: [], approval: [], stability: [] }, campaign: {}, corr0: 0, offsets: {}, divMult0: 1, tax0: 0, popGrowth: 1,
  };
  // Cabinet + candidate pool
  const roles = ['finance', 'foreign', 'defense', 'interior', 'intel'] as const;
  roles.forEach(r => { const p = genPolitician(s.names, rnd, undefined); p.partyId = ruling.id; n.cabinet[r] = p; });
  n.candidates = Array.from({ length: 6 }, () => genPolitician(s.names, rnd));
  // starting laws by government flavor
  const L = n.laws;
  if (rich) L.push('healthcare', 'free_press');
  if (s.gov === 'democracy' && !rich) L.push('free_press');
  if (s.gov === 'communist' || s.gov === 'autocracy' || s.gov === 'theocracy') L.push('censorship', 'surveillance');
  if (s.gov === 'theocracy' || ['SAU', 'IRN', 'AFG', 'PAK', 'EGY', 'MAR', 'ARE', 'QAT'].includes(s.code)) L.push('state_religion');
  if (['RUS', 'UKR', 'PRK', 'KOR', 'ISR', 'TWN', 'IRN', 'EGY', 'SYR', 'CUB', 'VNM', 'CHN', 'TUR', 'GRC', 'FIN', 'CHE', 'NOR', 'SGP', 'THA', 'MMR', 'DZA', 'BLR'].includes(s.code)) L.push('conscription');
  if (['UKR'].includes(s.code)) L.push('martial_law');
  if (['USA', 'GBR', 'ISR', 'FRA', 'RUS', 'CHN', 'DEU', 'KOR', 'TUR', 'SWE'].includes(s.code)) L.push('arms_exports');
  if (['USA', 'CAN', 'ARG'].includes(s.code)) L.push('fracking');
  if (['SWE', 'DNK', 'FIN', 'FRA', 'DEU', 'NLD', 'CHE', 'NOR', 'GBR', 'CAN', 'NZL', 'ESP', 'ITA'].includes(s.code)) L.push('carbon_tax');
  if (['FRA', 'USA', 'CHN', 'KOR', 'JPN', 'FIN', 'GBR', 'IND', 'RUS', 'UKR', 'SWE', 'CAN'].includes(s.code)) L.push('nuclear_power');
  if (['DNK', 'NOR', 'FIN', 'SWE'].includes(s.code)) L.push('free_education');
  if (s.gov === 'democracy' && rich && !['JPN', 'KOR', 'ITA', 'POL', 'GRC'].includes(s.code)) L.push('marriage_equality');
  if (['KAZ', 'ARE', 'QAT', 'SAU', 'SGP', 'GEO'].includes(s.code)) L.push('free_trade');
  if (['USA', 'CHN', 'IND', 'RUS', 'TUR', 'HUN'].includes(s.code)) L.push('protectionism');
  if (['USA', 'DEU', 'CAN', 'AUS', 'IND', 'BRA', 'MEX', 'NGA', 'ARG', 'CHE', 'RUS', 'MYS'].includes(s.code)) L.push('devolution');
  if (['RUS', 'HUN', 'KAZ', 'BLR'].includes(s.code)) L.push('flat_tax');
  n.laws = [...new Set(L)];
  // fudge initial approvals to plausible values
  const appr = { USA: 42, CHN: 68, RUS: 62, IND: 60, UKR: 58, ISR: 40, IRN: 30, PRK: 60, TWN: 50, FRA: 35, GBR: 34, DEU: 40, BRA: 47, JPN: 32, ARG: 48, VEN: 28, CUB: 30, SYR: 35, AFG: 30, MMR: 22 } as any;
  const a = appr[s.code] ?? 45 + rnd() * 15;
  Object.values(n.factions).forEach(f => (f.approval = clamp(a + (rnd() - 0.5) * 30, 10, 90)));
  n.approval = a;
  const stab = { UKR: 45, SYR: 25, AFG: 30, MMR: 18, COD: 25, VEN: 32, PRK: 55, CUB: 38, IRN: 38, PAK: 38, NGA: 35, ETH: 35, ISR: 45, CHE: 88, NOR: 86, DNK: 85, FIN: 85, SWE: 80, NZL: 84, SGP: 85, JPN: 76, DEU: 72, CAN: 74, AUS: 76, NLD: 76, KOR: 70, USA: 60, GBR: 64, FRA: 58, CHN: 66, RUS: 55, IND: 52, BRA: 50, ARG: 45 } as any;
  n.stability = stab[s.code] ?? 50 + rnd() * 15;
  return n;
}

function makeMinor(code: string, terrName: string, area: number, rnd: () => number): Nation {
  const pop = clamp(0.3 + area * 900 * (0.5 + rnd()), 0.05, 60);
  const gdpPer = 2 + rnd() * 14;
  const gdp = Math.max(1, pop * gdpPer);
  const iso2 = '';
  const n: Nation = {
    code, iso2, name: terrName, adj: terrName, gov: rnd() < 0.5 ? 'democracy' : 'hybrid', region: 'africa', arch: 'developing',
    color: hsl(200 + rnd() * 40, 10, 30 + rnd() * 8), major: false, alive: true, cap: [0, 0],
    pop, gdp, gdp0: gdp, baseGrowth: 2.5, growth: 2.5, debt: gdp * 0.5, treasury: gdp * 0.05, taxRate: 20,
    budget: { military: 2, welfare: 5, education: 4, infrastructure: 4, research: 0.5 }, budget0: { military: 2, welfare: 5, education: 4 },
    divisions: Math.max(1, Math.round(pop * 0.4)), divisions0: Math.max(1, Math.round(pop * 0.4)), quality: 0.75, navy: 1, nukes: 0, readiness: 40, mobilized: false,
    res: { oil: 0, gas: 0, food: 5, metals: 3, rare: 1, tech: 0, goods: 2 }, resBalance: { oil: 0, gas: 0, food: 0, metals: 0, rare: 0, tech: 0, goods: 0 }, tradeIncome: 0,
    stability: 50, approval: 50, corruption: 55, techLevel: 20, pollution: 20,
    factions: { capitalists: { size: 0.1, approval: 50 }, workers: { size: 0.3, approval: 50 }, progressives: { size: 0.1, approval: 50 }, traditionalists: { size: 0.25, approval: 50 }, nationalists: { size: 0.15, approval: 50 }, military: { size: 0.05, approval: 50 }, greens: { size: 0.05, approval: 50 } },
    laws: [], leader: genPolitician('anglo', rnd), cabinet: {}, candidates: [], parties: [], ruling: '', nextElection: 0, term: 0, seats: 0,
    pc: 0, warExhaustion: 0, blocs: [], projects: [], ceded: {}, influence: {}, mods: [], lastRevenue: 0, lastExpense: 0,
    history: { gdp: [], approval: [], stability: [] }, campaign: {}, corr0: 0, offsets: {}, divMult0: 1, tax0: 0, popGrowth: 1,
  };
  return n;
}

const REGION_GUESS: [string, number, number, number, number][] = [
  // region, lonMin, lonMax, latMin, latMax
  ['europe', -25, 30, 35, 72], ['mideast', 30, 63, 12, 42], ['africa', -20, 52, -36, 37], ['casia', 46, 90, 35, 56], ['sasia', 60, 98, 5, 36],
  ['easia', 98, 150, 20, 55], ['seasia', 92, 155, -12, 22], ['oceania', 110, 180, -50, -10], ['namerica', -170, -50, 7, 85], ['samerica', -95, -30, -60, 13],
];

export function createGame(playerCode: string, mode: 'sandbox' | 'objective', settings: Partial<Settings> = {}): Game {
  const set: Settings = { ...DEFAULT_SETTINGS, ...settings };
  OBJ_END.year = 2027 + set.years;
  const g: Game = {
    version: 1, day: 0, startYear: 2027, speed: 1, paused: true, player: playerCode, mode, nations: {}, owner: {}, relations: {}, pacts: [], sanctions: [], trade: [], naps: [],
    wars: [], prices: { oil: 1, gas: 1, food: 1, metals: 1, rare: 1, tech: 1, goods: 1 }, divine: { influence: 40, exposure: 5, maxInfluence: 100, unmasked: false },
    news: [], wonders: {}, proposals: [], nukesUsed: 0, nuclearWinter: 0, objectives: [], eventCooldown: 60, firedEvents: {}, intelReveal: 0, doomsday: 90,
    endDay: dateToDay(2027 + set.years, 0, 1), rel0: {}, truces: [], victories: [], casusBelli: [], stats: { battles: 0, lawsPassed: 0, electionsWon: 0, divineActs: 0 },
  };
  setGame(g);
  NATIONS.forEach(s => (g.nations[s.code] = makeNation(s)));
  const rnd = mulberry(1234);
  TERRITORIES.forEach(t => {
    g.owner[t.key] = t.homeOf;
    if (!g.nations[t.homeOf]) {
      const m = makeMinor(t.homeOf, t.name, t.area, rnd);
      m.cap = t.centroid;
      const reg = REGION_GUESS.find(r => t.centroid[0] >= r[1] && t.centroid[0] <= r[2] && t.centroid[1] >= r[3] && t.centroid[1] <= r[4]);
      m.region = (reg?.[0] as any) || 'oceania';
      g.nations[t.homeOf] = m;
    }
  });
  // elections staggered
  Object.values(g.nations).forEach(n => {
    if (n.term) n.nextElection = Math.floor(rnd() * n.term * 365) + 60;
  });
  // Relations among majors
  const majors = NATIONS.map(s => s.code);
  for (let i = 0; i < majors.length; i++) for (let j = i + 1; j < majors.length; j++) {
    const a = g.nations[majors[i]], b = g.nations[majors[j]];
    let r = 0;
    const shared = a.blocs.filter(x => b.blocs.includes(x));
    const w: Record<string, number> = { NATO: 35, EU: 25, CSTO: 40, GCC: 30, ASEAN: 15, BRICS: 10, SCO: 10, AU: 8, MERCOSUR: 15, G7: 20, QUAD: 15, FIVEEYES: 20, AUKUS: 15, OPEC: 8 };
    shared.forEach(x => (r += w[x] || 5));
    r = Math.min(70, r);
    if (a.region === b.region) r += 8;
    const dA = a.gov === 'democracy', dB = b.gov === 'democracy';
    if (dA && dB) r += 10; else if (!dA && !dB) r += 6; else r -= 6;
    g.relations[pairKey(a.code, b.code)] = clamp(r, -100, 100);
  }
  RELATIONS.forEach(([a, b, v]) => { if (g.nations[a] && g.nations[b]) g.relations[pairKey(a, b)] = v; });
  PACTS.forEach(([a, b]) => g.pacts.push(pairKey(a, b)));
  SANCTIONS.forEach(([target, froms]) => froms.forEach(f => g.sanctions.push(f + '>' + target)));
  // Starting trade deals between friendly majors with complementary economies
  for (let i = 0; i < majors.length; i++) for (let j = i + 1; j < majors.length; j++) {
    const a = majors[i], b = majors[j];
    const r = g.relations[pairKey(a, b)];
    if (r >= 45 && rnd() < 0.35) g.trade.push(pairKey(a, b));
  }
  ['USA|CHN', 'CHN|DEU', 'CHN|KOR', 'CHN|JPN', 'CHN|BRA', 'CHN|AUS', 'CHN|SAU', 'CHN|RUS', 'IND|RUS', 'MEX|USA', 'CAN|USA'].forEach(k => {
    const [a, b] = k.split('|');
    const pk = pairKey(a, b);
    if (!g.trade.includes(pk)) g.trade.push(pk);
  });
  (g as any).settings = set;
  if (set.historical) START_WARS.forEach((w, i) => {
    g.wars.push({ id: 'w' + i, name: w.name, sideA: [w.a], sideB: [w.d], start: -1050, casualties: { [w.a]: 0, [w.d]: 0 },
      fronts: [{ a: w.a, d: w.d, control: w.control, naval: false, stance: { [w.a]: 'push', [w.d]: 'hold' } }] });
    g.nations[w.a].warExhaustion = 35; g.nations[w.d].warExhaustion = 45;
  });
  if (set.historical) { g.nations.RUS.mobilized = true; g.nations.UKR.mobilized = true; }
  g.rel0 = { ...g.relations };
  initCrises(g);
  g.objectives = initObjectives(g.nations[playerCode]);
  // Player begins with more PC
  g.nations[playerCode].pc = 60;
  g.nations[playerCode].treasury *= set.treasury;
  calibrate();
  // starting parliaments: seat the current electorate (the ruling party gets its incumbency edge)
  Object.values(g.nations).forEach((n: any) => { if (n.seats > 0 && n.parties.length) { const v = computeVotes(n); v[n.ruling] *= 1.35; allocateSeats(n, v); if (n.gov === 'democracy') { const top = [...n.parties].sort((a: any, b: any) => b.seats - a.seats)[0]; n.ruling = top.id; n.leader = top.leader; } } });
  return g;
}
