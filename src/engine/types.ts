import type { Gov, Region, Archetype } from '../data/nations';

export type ResKey = 'oil' | 'gas' | 'food' | 'metals' | 'rare' | 'tech' | 'goods';
export const RES_KEYS: ResKey[] = ['oil', 'gas', 'food', 'metals', 'rare', 'tech', 'goods'];
export const RES_INFO: Record<ResKey, { name: string; icon: string; market: number; color: string }> = {
  oil: { name: 'Oil', icon: '🛢', market: 3000, color: '#c9a23a' },
  gas: { name: 'Natural Gas', icon: '🔥', market: 1200, color: '#5ac8e0' },
  food: { name: 'Food', icon: '🌾', market: 3500, color: '#7cc24a' },
  metals: { name: 'Metals', icon: '⛏', market: 1800, color: '#b0a49a' },
  rare: { name: 'Critical Minerals', icon: '💎', market: 500, color: '#c56ae0' },
  tech: { name: 'Semiconductors', icon: '💾', market: 1400, color: '#4ae0b0' },
  goods: { name: 'Manufactured Goods', icon: '🏭', market: 6000, color: '#e07a4a' },
};

export type Faction = 'capitalists' | 'workers' | 'progressives' | 'traditionalists' | 'nationalists' | 'military' | 'greens';
export const FACTIONS: Faction[] = ['capitalists', 'workers', 'progressives', 'traditionalists', 'nationalists', 'military', 'greens'];
export const FACTION_INFO: Record<Faction, { name: string; icon: string; color: string; desc: string }> = {
  capitalists: { name: 'Capitalists', icon: '💼', color: '#e0b84a', desc: 'Business owners & investors. Want low taxes, free trade, privatization.' },
  workers: { name: 'Workers', icon: '🔧', color: '#e0624a', desc: 'Labor & unions. Want welfare, wages, job security.' },
  progressives: { name: 'Progressives', icon: '✊', color: '#b06ae0', desc: 'Liberal reformers. Want civil liberties, open society, education.' },
  traditionalists: { name: 'Traditionalists', icon: '⛪', color: '#8a7a5a', desc: 'Religious & conservative. Want order, faith and family values. Most receptive to divine signs.' },
  nationalists: { name: 'Nationalists', icon: '🦅', color: '#d04a4a', desc: 'Patriots. Want strong borders, sovereignty, national glory.' },
  military: { name: 'Military', icon: '🎖', color: '#6a8a5a', desc: 'The armed forces. Want funding, respect and victories. Can launch coups.' },
  greens: { name: 'Environmentalists', icon: '🌿', color: '#4ac27a', desc: 'Climate & nature advocates. Want clean energy and conservation.' },
};

export interface Fx {
  growth?: number; stability?: number; corruption?: number; research?: number; readiness?: number; pollution?: number;
  revenue?: number; // % of GDP per year
  pc?: number; di?: number; exposure?: number;
  treasuryPct?: number; // one-time % of GDP
  relationsAll?: number;
  f?: Partial<Record<Faction, number>>;
  res?: Partial<Record<ResKey, number>>;
  divisionsPct?: number; techLevel?: number; approvalAll?: number;
}

export interface Politician {
  id: string; name: string; female: boolean; age: number; traits: string[]; skill: number; // 1-5
  ideology: { econ: number; social: number; nat: number }; // -1..1
  partyId?: string; seed: number; loyalty: number; // 0-100 loyalty to the deity's will
}

export interface Party {
  id: string; name: string; short: string; color: string; ideology: { econ: number; social: number; nat: number }; leader: Politician; seats: number; vote: number;
}

export type CabinetRole = 'finance' | 'foreign' | 'defense' | 'interior' | 'intel';

export interface TempMod { id: string; label: string; fx: Fx; until: number }

export interface Nation {
  code: string; iso2: string; name: string; adj: string; gov: Gov; region: Region; arch: Archetype; color: string;
  major: boolean; alive: boolean; cap: [number, number];
  pop: number; gdp: number; gdp0: number; baseGrowth: number; growth: number; debt: number; treasury: number;
  taxRate: number; budget: { military: number; welfare: number; education: number; infrastructure: number; research: number };
  budget0: { military: number; welfare: number; education: number };
  divisions: number; divisions0: number; quality: number; navy: number; nukes: number; readiness: number; mobilized: boolean;
  res: Record<ResKey, number>; resBalance: Record<ResKey, number>; tradeIncome: number;
  stability: number; approval: number; corruption: number; techLevel: number; pollution: number;
  factions: Record<Faction, { size: number; approval: number }>;
  laws: string[]; leader: Politician; cabinet: Partial<Record<CabinetRole, Politician>>; candidates: Politician[];
  parties: Party[]; ruling: string; nextElection: number; term: number; seats: number;
  pc: number; warExhaustion: number; blocs: string[];
  projects: { id: string; progress: number; done: boolean }[];
  ceded: Record<string, number>; // % of this nation's land permanently held by others
  overlord?: string; influence: Record<string, number>; // influence other majors hold over this (minor) nation
  mods: TempMod[]; lastRevenue: number; lastExpense: number; history: { gdp: number[]; approval: number[]; stability: number[] };
  aiPlan?: { kind: 'war'; target: string; at: number };
  nuclearProgram?: number; // months progress
  campaign: Record<string, number>; puppetSince?: number; lastLawDay?: number;
  corr0: number; offsets: Record<string, number>; divMult0: number; tax0: number; popGrowth: number; growthParts?: Record<string, number>; spyCooldown?: number;
}

export interface Front {
  a: string; d: string; control: number; // +: a holds % of d's land; -: d holds % of a's land
  naval: boolean; stance: Record<string, 'push' | 'hold'>;
  lastBattle?: { day: number; aRolls: number[]; dRolls: number[]; aLoss: number; dLoss: number };
}

export interface War {
  id: string; name: string; sideA: string[]; sideB: string[]; start: number; fronts: Front[]; casualties: Record<string, number>;
}

export interface Proposal {
  id: string; from: string; kind: 'trade' | 'alliance' | 'peace' | 'calltoarms' | 'aid_request' | 'nap' | 'bloc_invite';
  text: string; data?: any; expires: number;
}

export interface NewsItem { day: number; text: string; kind: 'world' | 'war' | 'econ' | 'politics' | 'divine' | 'player'; nation?: string }

export interface Game {
  version: number; day: number; startYear: number; speed: number; paused: boolean; player: string; mode: 'sandbox' | 'objective';
  nations: Record<string, Nation>; owner: Record<string, string>; // territory key -> nation code
  relations: Record<string, number>; pacts: string[]; sanctions: string[]; trade: string[]; naps: string[];
  wars: War[]; prices: Record<ResKey, number>; divine: { influence: number; exposure: number; maxInfluence: number; unmasked: boolean };
  news: NewsItem[]; wonders: Record<string, string>; proposals: Proposal[]; nukesUsed: number; nuclearWinter: number;
  objectives: ObjectiveState[]; outcome?: 'victory' | 'defeat'; outcomeText?: string; eventCooldown: number; firedEvents: Record<string, number>;
  intelReveal: number; doomsday: number; endDay: number; victories: string[]; casusBelli: string[]; rel0: Record<string, number>; truces: string[]; nominal?: Record<string, number>; stats: { battles: number; lawsPassed: number; electionsWon: number; divineActs: number };
}

export interface ObjectiveState { id: string; text: string; done: boolean; progress: number; kind: 'reach' | 'maintain' }
