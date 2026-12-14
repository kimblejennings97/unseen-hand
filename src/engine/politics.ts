import { NAME_POOLS, TRAITS } from '../data/names';
import type { NationSeed } from '../data/nations';
import { FACTIONS, type Faction, type Nation, type Party, type Politician } from './types';
import { clamp, hashStr, mulberry } from './util';

const TRAIT_KEYS = Object.keys(TRAITS);

export function genPolitician(pool: string, rnd: () => number, ideo?: Partial<Politician['ideology']>): Politician {
  const p = NAME_POOLS[pool] || NAME_POOLS.anglo;
  const female = rnd() < 0.38;
  const first = (female ? p.f : p.m)[Math.floor(rnd() * (female ? p.f : p.m).length)];
  const last = p.l[Math.floor(rnd() * p.l.length)];
  const traits: string[] = [];
  const nT = rnd() < 0.55 ? 1 : 2;
  while (traits.length < nT) {
    const t = TRAIT_KEYS[Math.floor(rnd() * TRAIT_KEYS.length)];
    if (!traits.includes(t) && !(t === 'hawk' && traits.includes('dove')) && !(t === 'dove' && traits.includes('hawk')) && !(t === 'reformer' && traits.includes('corrupt')) && !(t === 'corrupt' && traits.includes('reformer'))) traits.push(t);
  }
  const seed = Math.floor(rnd() * 1e9);
  return {
    id: 'p' + seed.toString(36), name: `${first} ${last}`, female, age: 38 + Math.floor(rnd() * 34), traits,
    skill: traits.includes('incompetent') ? 1 : 2 + Math.floor(rnd() * 4),
    ideology: {
      econ: ideo?.econ ?? rnd() * 2 - 1, social: ideo?.social ?? rnd() * 2 - 1, nat: ideo?.nat ?? rnd() * 2 - 1,
    },
    seed, loyalty: Math.floor(20 + rnd() * 50),
  };
}

// faction affinity to an ideology (how much a faction likes a party/leader with this ideology), -1..1
export function factionAffinity(f: Faction, i: Politician['ideology']) {
  switch (f) {
    case 'capitalists': return i.econ;
    case 'workers': return -i.econ * 0.9 + i.nat * 0.1;
    case 'progressives': return -i.social * 0.8 - i.nat * 0.2;
    case 'traditionalists': return i.social * 0.9 + i.nat * 0.1;
    case 'nationalists': return i.nat * 0.85 + i.social * 0.15;
    case 'military': return i.nat * 0.6 + i.social * 0.2 + i.econ * 0.1;
    case 'greens': return -i.econ * 0.4 - i.social * 0.5 - i.nat * 0.1;
  }
}

const PARTY_TEMPLATES = [
  { name: 'Social Democratic Party', short: 'SDP', color: '#e0505a', i: { econ: -0.6, social: -0.4, nat: -0.2 } },
  { name: 'Conservative Union', short: 'CU', color: '#3a6fd8', i: { econ: 0.6, social: 0.5, nat: 0.3 } },
  { name: 'Liberal Alliance', short: 'LIB', color: '#f0c040', i: { econ: 0.5, social: -0.6, nat: -0.4 } },
  { name: 'Green Future', short: 'GRN', color: '#4ac27a', i: { econ: -0.5, social: -0.7, nat: -0.5 } },
  { name: 'Patriotic Front', short: 'PF', color: '#7a4a2a', i: { econ: 0.1, social: 0.6, nat: 0.9 } },
  { name: 'Workers\' Movement', short: 'WM', color: '#b02a3a', i: { econ: -0.9, social: 0.1, nat: 0.2 } },
  { name: 'Centrist Renewal', short: 'REN', color: '#9a6ae0', i: { econ: 0.2, social: -0.1, nat: 0 } },
  { name: 'Christian Democrats', short: 'CD', color: '#e08a3a', i: { econ: 0.3, social: 0.7, nat: 0.2 } },
];

const REGIME_PARTY: Record<string, { name: string; short: string; color: string; i: Politician['ideology'] }> = {
  communist: { name: 'Communist Party', short: 'CP', color: '#c0282a', i: { econ: -0.7, social: 0.4, nat: 0.6 } },
  autocracy: { name: 'Ruling Coalition', short: 'RC', color: '#6a4a8a', i: { econ: 0.2, social: 0.6, nat: 0.8 } },
  monarchy: { name: 'Royal Court', short: 'RCT', color: '#c0a040', i: { econ: 0.4, social: 0.8, nat: 0.5 } },
  theocracy: { name: 'Guardian Council', short: 'GC', color: '#2a7a4a', i: { econ: -0.2, social: 1, nat: 0.7 } },
};

export function genFactions(s: NationSeed, rnd: () => number): Nation['factions'] {
  const rich = s.gdp / s.pop > 25; // $K per capita
  const base: Record<Faction, number> = {
    capitalists: rich ? 14 : 9, workers: rich ? 18 : 26, progressives: rich ? 20 : 8, traditionalists: rich ? 13 : 24,
    nationalists: 12, military: 6, greens: rich ? 12 : 4,
  };
  if (s.gov === 'theocracy' || s.region === 'mideast') base.traditionalists += 12;
  if (s.gov === 'communist') { base.workers += 10; base.capitalists -= 4; }
  if (s.gov === 'autocracy' || s.gov === 'monarchy') { base.military += 5; base.nationalists += 6; base.progressives -= 4; }
  if (s.arch === 'embattled') { base.military += 5; base.nationalists += 8; }
  if (s.region === 'europe') base.greens += 4;
  const out: any = {};
  let sum = 0;
  FACTIONS.forEach(f => { base[f] = Math.max(2, base[f] * (0.75 + rnd() * 0.5)); sum += base[f]; });
  FACTIONS.forEach(f => (out[f] = { size: base[f] / sum, approval: 45 + rnd() * 20 }));
  return out;
}

export function genParties(s: NationSeed, rnd: () => number): Party[] {
  const regime = REGIME_PARTY[s.gov];
  const mk = (t: typeof PARTY_TEMPLATES[0], idx: number): Party => {
    const i = { econ: clamp(t.i.econ + (rnd() - 0.5) * 0.3, -1, 1), social: clamp(t.i.social + (rnd() - 0.5) * 0.3, -1, 1), nat: clamp(t.i.nat + (rnd() - 0.5) * 0.3, -1, 1) };
    const leader = genPolitician(s.names, rnd, i);
    const p: Party = { id: s.code + '_p' + idx, name: t.name, short: t.short, color: t.color, ideology: i, leader, seats: 0, vote: 0 };
    leader.partyId = p.id;
    return p;
  };
  if (regime && s.gov !== 'hybrid') {
    const parties = [mk(regime as any, 0)];
    // token opposition
    parties.push(mk(PARTY_TEMPLATES[Math.floor(rnd() * 3)], 1));
    return parties;
  }
  const n = s.gov === 'hybrid' ? 3 : 4 + (rnd() < 0.4 ? 1 : 0);
  const idxs = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => rnd() - 0.5);
  // ensure a left and right major party
  const chosen = [0, 1, ...idxs.filter(i => i > 1)].slice(0, n);
  return chosen.map((t, k) => mk(PARTY_TEMPLATES[t], k));
}

export function rngFor(code: string, salt = '') { return mulberry(hashStr(code + salt)); }
