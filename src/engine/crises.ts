// World-scale crises: climate change, pandemics, recessions, shocks.
// Designed to be disruptive but survivable: they create problems, never instant game-overs.
import type { GameEvent } from '../data/events';
import { G, N, adjacent, living, majors, player, tradePartners } from './query';
import { applyFx, news } from './sim';
import { S } from './settings';
import type { Nation } from './types';
import { bus, chance, clamp, pick, rand, uid } from './util';

export interface Pandemic { name: string; origin: string; severity: 1 | 2 | 3; start: number; infected: Record<string, number>; vaccine: number; policy: Record<string, number>; over?: boolean }
export interface Crisis { id: string; kind: string; name: string; icon: string; start: number; end: number; desc: string }
export interface Climate { temp: number; tipping: number; accords: number; lastSummit: number; disasters: number }

export function initCrises(g: any) {
  g.climate = { temp: 1.35, tipping: 0, accords: 0, lastSummit: 0, disasters: 0 } as Climate;
  g.crises = [] as Crisis[];
  g.pandemic = null as Pandemic | null;
  g.priceShock = {} as Record<string, number>;
  g.recentDisasters = {} as Record<string, number>;
}

const VIRUS_A = ['Crimson', 'Pale', 'Grey', 'Silent', 'Shivering', 'Black', 'Hollow', 'Northern', 'Delta-9', 'Lotus'];
const VIRUS_B = ['Flu', 'Fever', 'Pox', 'Syndrome', 'Plague', 'Cough', 'Virus'];
const DISASTERS: Record<string, { name: string; icon: string; regions: string[] }> = {
  hurricane: { name: 'Super-Hurricanes', icon: '🌀', regions: ['namerica', 'seasia', 'easia', 'sasia', 'oceania'] },
  flood: { name: 'Catastrophic Floods', icon: '🌊', regions: ['sasia', 'seasia', 'easia', 'europe', 'africa', 'samerica'] },
  wildfire: { name: 'Megafires', icon: '🔥', regions: ['namerica', 'oceania', 'europe', 'eeurope', 'samerica'] },
  drought: { name: 'Mega-Droughts', icon: '🏜', regions: ['africa', 'mideast', 'sasia', 'casia', 'samerica', 'namerica'] },
  heatwave: { name: 'Lethal Heat Waves', icon: '🌡', regions: ['sasia', 'mideast', 'europe', 'africa', 'namerica'] },
};
const COASTAL = ['BGD', 'NLD', 'VNM', 'EGY', 'IDN', 'PHL', 'THA', 'JPN', 'MYS', 'SGP', 'NGA'];

const COOLDOWN: Record<string, number> = { recession: 4, oilshock: 3, solar: 6, locust: 3, volcano: 50, pandemic: 5 };
const last = (): Record<string, number> => ((G as any).crisisLast ||= {});
const active = (kind: string) => (G as any).crises.some((c: Crisis) => c.kind === kind && c.end > G.day) || G.day - (last()[kind] ?? -1e9) < (COOLDOWN[kind] || 0) * 365;
function addCrisis(kind: string, name: string, icon: string, months: number, desc: string) {
  const c: Crisis = { id: uid('c'), kind, name, icon, start: G.day, end: G.day + months * 30, desc };
  (G as any).crises.push(c);
  last()[kind] = G.day;
  bus.emit('crisis', c);
  return c;
}
function modAll(id: string, label: string, growth: number, months: number, filter: (n: Nation) => boolean = () => true) {
  living().forEach(n => { if (filter(n)) { n.mods = n.mods.filter(m => m.id !== id); n.mods.push({ id, label, fx: { growth }, until: G.day + months * 30 }); } });
}
function playerEvent(e: Omit<GameEvent, 'weight' | 'cooldown'>) { bus.emit('event', { weight: 0, cooldown: 0, ...e }); }

// ---------------- Climate ----------------
function climateMonthly() {
  const C: Climate = (G as any).climate;
  const M = majors();
  const tot = M.reduce((s, n) => s + n.gdp, 0);
  const pol = M.reduce((s, n) => s + n.pollution * n.gdp, 0) / tot;
  C.temp += Math.max(-0.001, (pol - 28) * 0.00011 * (1 - Math.min(0.8, C.accords * 0.12)) * S().climate);
  // tipping points
  const tps = [1.6, 1.8, 2.0, 2.2];
  if (C.tipping < tps.length && C.temp >= tps[C.tipping]) {
    C.tipping++;
    const msgs = ['Arctic summer sea ice has vanished. Weather patterns are destabilizing.', 'The Amazon is turning to savanna. Global food yields are falling.', 'Greenland melt is accelerating. Coastal cities are flooding.', 'Permafrost methane release has begun. The climate is spiralling.'];
    news(`🌡 CLIMATE TIPPING POINT (+${tps[C.tipping - 1]}°C): ${msgs[C.tipping - 1]}`, 'world');
    living().forEach(n => { n.res.food = Math.max(0, n.res.food * 0.96); n.factions.greens.approval = clamp(n.factions.greens.approval - 5, 0, 100); });
    if (C.tipping >= 3) COASTAL.forEach(c => { const n = N(c); if (n?.alive) { n.stability -= 4; n.gdp *= 0.99; } });
    addCrisis('tipping' + C.tipping, `Tipping Point ${C.tipping}`, '🌡', 12, msgs[C.tipping - 1]);
    if (player()) playerEvent({ id: 'tipping', paper: 'Global Climate Bulletin', icon: '🌡', headline: `PLANET PASSES +${tps[C.tipping - 1]}°C`, body: msgs[C.tipping - 1] + ' Citizens of {name} demand to know what the government will do.', choices: [
      { label: 'Emergency green investment', fx: { treasuryPct: -0.8, f: { greens: 15, capitalists: -5 }, pollution: -5 } },
      { label: 'Adapt: sea walls & irrigation', fx: { treasuryPct: -0.5, stability: 3 } },
      { label: 'Blame other nations', fx: { f: { nationalists: 6, greens: -10 }, relationsAll: -2 } },
    ] });
  }
  // disasters scale with temperature
  const p = clamp(0.22 + (C.temp - 1.3) * 0.9, 0.1, 0.9);
  if (chance(p * S().crises)) disaster();
  if (C.temp > 1.7 && chance(0.15 * S().crises)) disaster();
  // climate summit every ~3 years
  if (G.day - C.lastSummit > 365 * 3 && chance(0.15)) {
    C.lastSummit = G.day;
    const host = pick(majors().filter(n => n.gov === 'democracy'));
    news(`🌍 World Climate Summit opens in ${host.name}. Nations debate binding emission cuts.`, 'world', host.code);
    C.accords += 0.5;
    const pl = player();
    if (pl) playerEvent({ id: 'summit', paper: 'Global Climate Bulletin', icon: '🌍', headline: 'WORLD CLIMATE SUMMIT', body: `Leaders gather in ${host.name}. The world is at +${C.temp.toFixed(2)}°C. Will {name} sign the accord and commit to deep emission cuts?`, choices: [
      { label: 'Sign and lead by example', fx: { f: { greens: 14, progressives: 5, capitalists: -8, workers: -3 }, relationsAll: 4, pollution: -4 }, hint: 'Slows global warming', run: () => { C.accords++; news(`✍ ${pl.name} signs the climate accord.`, 'player', pl.code); } },
      { label: 'Sign, but quietly ignore it', fx: { f: { greens: 4 }, relationsAll: 1, exposure: 0 }, hint: 'Looks good, changes nothing' },
      { label: 'Walk out', fx: { f: { greens: -12, capitalists: 6, nationalists: 6 }, relationsAll: -3 } },
    ] } as any);
  }
}

function disaster() {
  const C: Climate = (G as any).climate;
  const kind = pick(Object.keys(DISASTERS));
  const d = DISASTERS[kind];
  const cands = majors().filter(n => d.regions.includes(n.region));
  if (!cands.length) return;
  const n = pick(cands);
  const sev = clamp(rand(0.5, 1.2) * (1 + (C.temp - 1.3) * 0.8), 0.4, 2.5);
  C.disasters++;
  (G as any).recentDisasters[n.code] = G.day;
  bus.emit('fx', { type: 'disaster', kind, at: n.cap });
  if (n.code === G.player) {
    playerEvent({ id: 'dis_' + kind, paper: 'Emergency Broadcast', icon: d.icon, headline: d.name.toUpperCase() + ' STRIKE ' + n.name.toUpperCase(), body: `A climate-driven ${d.name.toLowerCase()} has devastated parts of {name}. Scientists say such events are now ${(1 + (C.temp - 1.3) * 2).toFixed(1)}× more likely than in the last century.`, choices: [
      { label: 'Full national emergency response', fx: { treasuryPct: -0.6 * sev, stability: 2, approvalAll: 3 } },
      { label: 'Ask allies for aid', fx: { relationsAll: 1, f: { nationalists: -6 }, stability: -2 }, tempGrowth: { v: -0.6 * sev, months: 6 } },
      { label: 'Divine intervention (15 DI)', fx: { di: -15, exposure: 3, f: { traditionalists: 8 } }, hint: 'The storm parts' },
      { label: 'Minimal response', fx: { stability: -6 * sev, approvalAll: -6 }, tempGrowth: { v: -1.2 * sev, months: 6 } },
    ] });
  } else {
    n.gdp *= 1 - 0.006 * sev; n.stability = Math.max(0, n.stability - 4 * sev);
    if (kind === 'drought') n.mods.push({ id: uid('m'), label: d.name, fx: { res: { food: -8 * sev } }, until: G.day + 270 });
    news(`${d.icon} ${d.name} strike ${n.name}${sev > 1.3 ? ' — the worst on record' : ''}.`, 'world', n.code);
  }
}

// ---------------- Pandemics ----------------
function startPandemic(severe: boolean) {
  const origin = pick(majors().filter(n => n.pop > 40));
  const P: Pandemic = { name: `${pick(VIRUS_A)} ${pick(VIRUS_B)}`, origin: origin.code, severity: severe ? 3 : chance(0.5) ? 2 : 1, start: G.day, infected: { [origin.code]: 0.05 }, vaccine: 0, policy: {} };
  (G as any).pandemic = P;
  addCrisis('pandemic', P.name, '🦠', 30, `A ${['mild', 'serious', 'deadly'][P.severity - 1]} pandemic that began in ${origin.name}.`);
  news(`🦠 OUTBREAK: a novel pathogen, the "${P.name}", has been identified in ${origin.name}.`, 'world', origin.code);
  bus.emit('fx', { type: 'pulse', at: origin.cap, color: '#b4ff5a', big: true });
}

function pandemicMonthly() {
  const P: Pandemic | null = (G as any).pandemic;
  if (!P || P.over) return;
  const months = (G.day - P.start) / 30;
  // vaccine race: high-tech economies drive it
  const tech = majors().filter(n => n.techLevel > 55).reduce((s, n) => s + (n.techLevel - 55) / 45, 0);
  P.vaccine = Math.min(100, P.vaccine + 1.5 + tech * 0.35 + (months > 12 ? 2 : 0));
  const R = [1.5, 1.9, 2.2][P.severity - 1];
  const next: Record<string, number> = { ...P.infected };
  for (const code in P.infected) {
    const n = N(code); if (!n?.alive) continue;
    const lvl = P.infected[code];
    const pol = P.policy[code] ?? (n.code === G.player ? 1 : n.gov === 'democracy' ? 0.75 : 0.65);
    const vacc = P.vaccine >= 100 ? 0.45 : 1;
    // logistic growth inside the nation
    const imm = ((P as any).immune ||= {} as Record<string, number>);
    imm[code] = Math.min(0.95, (imm[code] || 0) + lvl * 0.35); // herd immunity builds as people recover
    next[code] = clamp(lvl + lvl * (R * pol * vacc * (1 - imm[code]) - 1) * (1 - lvl / 0.4), 0, 0.4);
    if (P.vaccine >= 100) next[code] *= 0.7;
    // spread to neighbors and trade partners
    if (lvl > 0.03) {
      const targets = new Set([...tradePartners(code), ...majors().filter(m => adjacent(code, m.code)).map(m => m.code)]);
      for (let a = 0; a < 3; a++) if (chance(0.5 * pol)) targets.add(pick(majors()).code); // air travel
      targets.forEach(t => {
        if ((next[t] || 0) < 0.002 && chance(clamp(lvl * 7 * pol, 0, 0.85))) {
          next[t] = 0.01;
          if (t === G.player) pandemicArrives(P);
        }
      });
    }
  }
  P.infected = next;
  // effects
  for (const code in P.infected) {
    const n = N(code); const lvl = P.infected[code];
    if (!n?.alive || lvl < 0.005) continue;
    const pol = P.policy[code] ?? 0.7;
    const lockdownCost = (1.2 - pol) * 1.6; // stricter policy = bigger economic hit, smaller spread
    n.mods = n.mods.filter(m => m.id !== 'pandemic');
    n.mods.push({ id: 'pandemic', label: P.name, fx: { growth: -(lvl * 4 * P.severity) - lockdownCost * Math.min(1, lvl * 10), stability: -lvl * 8 * P.severity }, until: G.day + 35 });
    if (P.severity === 3) n.pop *= 1 - lvl * 0.004;
  }
  const total = Object.values(P.infected).filter(v => v > 0.005).length;
  if (months > 2 && total > 0 && Math.round(months) % 4 === 0) news(`🦠 ${P.name}: ${total} nations affected. Vaccine progress ${P.vaccine.toFixed(0)}%.`, 'world');
  if (P.vaccine >= 100 && !(P as any).vaccAnnounced) { (P as any).vaccAnnounced = true; news(`💉 BREAKTHROUGH: a vaccine for the ${P.name} is approved! Global rollout begins.`, 'world'); bus.emit('fx', { type: 'pulse', at: player()?.cap || [0, 0], color: '#5affc8', big: true }); }
  const maxLvl = Math.max(0, ...Object.values(P.infected));
  if ((P.vaccine >= 100 && maxLvl < 0.01) || months > 36) {
    P.over = true;
    living().forEach(n => (n.mods = n.mods.filter(m => m.id !== 'pandemic')));
    (G as any).crises.forEach((c: Crisis) => { if (c.kind === 'pandemic') c.end = G.day; });
    news(`🎉 The ${P.name} pandemic is declared over after ${Math.round(months)} months.`, 'world');
  }
}

function pandemicArrives(P: Pandemic) {
  const pl = player(); if (!pl) return;
  const sevTxt = ['spreads easily but rarely kills', 'is filling hospitals', 'kills as many as one in fifty of those infected, like the 1918 flu'][P.severity - 1];
  playerEvent({ id: 'pandemic_arrives', paper: 'Ministry of Health', icon: '🦠', headline: `${P.name.toUpperCase()} REACHES ${pl.name.toUpperCase()}`, body: `The first cases of the ${P.name} have been confirmed in {name}. The virus ${sevTxt}. Global vaccine progress: ${P.vaccine.toFixed(0)}%.`, choices: [
    { label: 'Strict lockdown', fx: { f: { capitalists: -12, workers: -4, progressives: 4 }, stability: -2 }, hint: 'Spread ×0.4, heavy economic cost', run: () => (P.policy[pl.code] = 0.4) },
    { label: 'Masks & targeted measures', fx: { f: { capitalists: -4 } }, hint: 'Spread ×0.7, moderate cost', run: () => (P.policy[pl.code] = 0.7) },
    { label: 'Keep everything open', fx: { f: { capitalists: 8, progressives: -10 } }, hint: 'Spread ×1.15, no lockdown cost', run: () => (P.policy[pl.code] = 1.15) },
    { label: 'Fund the global vaccine effort', fx: { treasuryPct: -0.6, relationsAll: 4, f: { progressives: 6 } }, hint: 'Vaccine +20%, spread ×0.8', run: () => { P.policy[pl.code] = 0.8; P.vaccine = Math.min(100, P.vaccine + 20); } },
  ] } as any);
}

export const _forcePandemic = (s: boolean) => startPandemic(s);
export function setPandemicPolicy(v: number) { const P: Pandemic | null = (G as any).pandemic; if (P && !P.over) P.policy[G.player] = v; }

// ---------------- Other shocks ----------------
function shocks() {
  const pl = player();
  // Global recession (~5%/yr)
  if (!active('recession') && G.day > 365 && chance(S().crises * 0.008)) {
    const months = 10 + Math.floor(Math.random() * 8);
    addCrisis('recession', 'Global Recession', '📉', months, 'Credit markets froze worldwide. Growth is collapsing everywhere.');
    modAll('recession', 'Global Recession', -rand(1.5, 2.8), months);
    news('📉 GLOBAL RECESSION: stock markets crash on every continent.', 'econ');
    if (pl) playerEvent({ id: 'recession', paper: 'The Financial Ledger', icon: '📉', headline: 'THE WORLD ECONOMY CRASHES', body: 'A cascade of defaults has frozen global credit. Factories in {name} are laying off workers. Economists call it the worst downturn in a generation.', choices: [
      { label: 'Massive stimulus package', fx: { treasuryPct: -2.5, f: { workers: 10, capitalists: 4 } }, tempGrowth: { v: 1.8, months: 12 }, hint: 'Offsets most of the damage' },
      { label: 'Cut rates and hope', fx: { f: { capitalists: 4 } }, tempGrowth: { v: 0.6, months: 8 } },
      { label: 'Balance the budget', fx: { treasuryPct: 0.5, f: { workers: -10 }, stability: -4 } },
    ] });
  }
  // Oil shock (~5%/yr)
  if (!active('oilshock') && chance(S().crises * 0.006)) {
    const m = 6 + Math.floor(Math.random() * 6);
    addCrisis('oilshock', 'Oil Shock', '🛢', m, 'OPEC+ has slashed output. Oil prices have doubled.');
    (G as any).priceShock = { oil: 2, gas: 1.5, until: G.day + m * 30 };
    news('🛢 OIL SHOCK: OPEC+ slashes output. Prices double overnight.', 'econ');
    if (pl && pl.resBalance.oil < 0) playerEvent({ id: 'oilshock', paper: 'Energy Weekly', icon: '🛢', headline: 'OIL PRICES DOUBLE', body: 'Petrol queues stretch for miles across {name}. Truckers threaten to blockade the capital.', choices: [
      { label: 'Fuel subsidies', fx: { treasuryPct: -0.7, f: { workers: 8 } } },
      { label: 'Release strategic reserves', fx: { stability: 2 }, tempGrowth: { v: -0.4, months: 4 } },
      { label: 'Let prices rise', fx: { f: { workers: -10, greens: 6 }, stability: -4 } },
    ] });
  }
  // Solar storm (~1%/yr)
  if (!active('solar') && chance(S().crises * 0.0009)) {
    addCrisis('solar', 'Carrington Event', '☀', 5, 'A colossal solar storm fried satellites and power grids.');
    modAll('solar', 'Solar Storm', -1.6, 5, n => n.techLevel > 45);
    news('☀ CARRINGTON EVENT: a massive solar storm knocks out satellites and grids across the northern hemisphere.', 'world');
    if (pl && pl.techLevel > 45) playerEvent({ id: 'solar', paper: 'The Wire', icon: '☀', headline: 'THE SKY BURNED GREEN', body: 'Auroras were visible at the equator last night as a solar superstorm overloaded transformers across {name}. Millions are without power.', choices: [
      { label: 'Emergency grid rebuild', fx: { treasuryPct: -0.8, stability: 3 } },
      { label: 'Ration electricity', fx: { stability: -5, f: { capitalists: -6 } } },
    ] });
  }
  // Locust plague (regional, ~6%/yr)
  if (!active('locust') && chance(S().crises * 0.005)) {
    const zone = pick([['africa', 'mideast'], ['sasia', 'mideast']]);
    addCrisis('locust', 'Locust Plague', '🦗', 6, 'Biblical swarms are stripping crops across ' + (zone[0] === 'africa' ? 'Africa and the Middle East' : 'South Asia') + '.');
    living().forEach(n => { if (zone.includes(n.region)) n.mods.push({ id: uid('m'), label: 'Locusts', fx: { res: { food: -12 }, stability: -3 }, until: G.day + 180 }); });
    news('🦗 Locust swarms the size of cities sweep across ' + (zone[0] === 'africa' ? 'East Africa and Arabia.' : 'South Asia.'), 'world');
    if (pl && zone.includes(pl.region)) playerEvent({ id: 'locust', paper: 'Farm Gazette', icon: '🦗', headline: 'THE SWARM HAS COME', body: 'Billions of locusts are devouring the harvest in {name}. Some are calling it a sign from the heavens.', choices: [
      { label: 'Aerial pesticide campaign', fx: { treasuryPct: -0.4, f: { greens: -6 } } },
      { label: '"A sign!" Lead national prayer', fx: { f: { traditionalists: 10 }, di: 5, exposure: 1 } },
      { label: 'Banish them (20 DI)', fx: { di: -20, exposure: 5, f: { traditionalists: 14 }, stability: 4 }, hint: 'The swarm turns away' },
    ] });
  }
  // Supervolcano (~0.4%/yr, very rare)
  if (!active('volcano') && chance(S().crises * 0.00035)) {
    addCrisis('volcano', 'Volcanic Winter', '🌋', 24, 'A supervolcano has erupted. Ash dims the sun worldwide.');
    G.nuclearWinter = Math.max(G.nuclearWinter, 18);
    modAll('volcano', 'Volcanic Winter', -1.2, 18);
    news('🌋 SUPERVOLCANO ERUPTS: ash is spreading across the stratosphere. A "year without summer" is coming.', 'world');
    bus.emit('fx', { type: 'nuketest', at: [pick([-110.5, 140.8, 14.1]), pick([44.4, 38.5, 40.8])] });
    if (pl) playerEvent({ id: 'volcano', paper: 'World Dispatch', icon: '🌋', headline: 'THE YEAR WITHOUT SUMMER', body: 'Ash from a supervolcanic eruption has dimmed the sun. Harvests in {name} will fail. Food prices are exploding.', choices: [
      { label: 'Ration food nationally', fx: { stability: -6, f: { workers: -6 } } },
      { label: 'Buy grain at any price', fx: { treasuryPct: -1.5, stability: 2 } },
      { label: 'Bless the remaining harvest (25 DI)', fx: { di: -25, exposure: 4, f: { traditionalists: 12 }, stability: 4 } },
    ] });
  }
  // Pandemics: rare (~2.4%/yr), one in three is a severe 1918-style strain. Regional epidemics more common.
  const P: Pandemic | null = (G as any).pandemic;
  if ((!P || P.over) && !active('pandemic') && G.day > 180 && chance(S().crises * 0.0045)) startPandemic(chance(0.33));
  else if (chance(S().crises * 0.006)) {
    const n = pick(majors().filter(m => ['africa', 'sasia', 'seasia', 'samerica'].includes(m.region)));
    const dname = pick(['cholera', 'dengue', 'Ebola-like fever', 'measles', 'avian flu']);
    n.mods.push({ id: uid('m'), label: 'Epidemic', fx: { growth: -0.8, stability: -4 }, until: G.day + 150 });
    news(`🏥 A ${dname} epidemic breaks out in ${n.name}.`, 'world', n.code);
    if (n.code === G.player) playerEvent({ id: 'epidemic', paper: 'Ministry of Health', icon: '🏥', headline: `${dname.toUpperCase()} OUTBREAK`, body: `Hospitals in {name} are overwhelmed by a ${dname} epidemic.`, choices: [
      { label: 'Field hospitals and vaccination drive', fx: { treasuryPct: -0.3, stability: 4 } },
      { label: 'Request WHO assistance', fx: { relationsAll: 1, f: { nationalists: -4 } } },
    ] });
  }
}

export function crisesMonthly() {
  if (!(G as any).climate) initCrises(G);
  climateMonthly();
  pandemicMonthly();
  shocks();
  const ps = (G as any).priceShock;
  if (ps?.until && ps.until < G.day) (G as any).priceShock = {};
  (G as any).crises = (G as any).crises.filter((c: Crisis) => c.end > G.day - 30);
}

export const activeCrises = (): Crisis[] => ((G as any).crises || []).filter((c: Crisis) => c.end > G.day);
export const pandemic = (): Pandemic | null => (G as any).pandemic;
export const climate = (): Climate => (G as any).climate;
export { applyFx };
