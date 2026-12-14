import { LAWS } from '../data/laws';
import { S } from './settings';
import { PROJECTS } from '../data/projects';
import { factionAffinity } from './politics';
import { inTruce, G, N, addRel, adjacent, atWar, atWarAny, enemiesOf, getRel, hasPact, hasTrade, living, majors, militaryStrength, nearby, sanctions, setRel, warsOf } from './query';
import type { Nation } from './types';
import { bus, chance, clamp, pairKey, pick, uid } from './util';
import { news } from './sim';
import { declareWar } from './war';

const AGGR: Record<string, number> = { autocracy: 1, communist: 0.9, theocracy: 0.9, hybrid: 0.45, monarchy: 0.35, democracy: 0.1 };

function defensiveStrength(c: string) {
  let s = militaryStrength(N(c));
  living().forEach(n => { if (n.code !== c && (hasPact(n.code, c) || n.overlord === c) && n.major) s += militaryStrength(n) * (n.arch === 'superpower' ? 0.45 : 0.25); });
  return s;
}

function relationDrift() {
  const M = majors();
  for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) {
    const a = M[i], b = M[j];
    const k = pairKey(a.code, b.code);
    let r = getRel(a.code, b.code);
    const base = G.rel0[k] ?? 0;
    if (atWar(a.code, b.code)) { setRel(a.code, b.code, Math.min(r, -70)); continue; }
    r += (base - r) * 0.015;
    if (hasTrade(a.code, b.code)) r += 0.25;
    if (sanctions(a.code, b.code) || sanctions(b.code, a.code)) r -= 0.25;
    const ea = enemiesOf(a.code), eb = enemiesOf(b.code);
    if (ea.some(e => eb.includes(e))) r += 1;
    G.relations[k] = clamp(r, -100, 100);
  }
}

function budgetAutopilot(n: Nation) {
  const deficit = ((n.lastExpense - n.lastRevenue) / n.gdp) * 100;
  const dr = n.debt / n.gdp;
  if (deficit > (dr > 0.9 ? 1.5 : 3)) n.taxRate = Math.min(60, n.taxRate + 0.25);
  else if (deficit < 0 && n.taxRate > n.tax0) n.taxRate -= 0.15;
  const atWarNow = atWarAny(n.code);
  const milTarget = atWarNow ? Math.max(n.budget0.military * 1.4, 4) : n.budget0.military;
  n.budget.military += (milTarget - n.budget.military) * 0.1;
  if (atWarNow) n.mobilized = true;
}

function aiLaws(n: Nation) {
  if (!chance(0.02)) return;
  const ruling = n.parties.find(p => p.id === n.ruling);
  if (!ruling) return;
  const score = (l: typeof LAWS[0]) => Object.entries(l.fx.f || {}).reduce((s, [f, v]) => s + (v as number) * factionAffinity(f as any, ruling.ideology) * n.factions[f as keyof Nation['factions']].size, 0);
  const cands = LAWS.filter(l => !n.laws.includes(l.id) && !(l.excludes || []).some(x => n.laws.includes(x)) && (!l.demOnly || n.gov === 'democracy') && l.id !== 'nuclear_program' && l.id !== 'martial_law');
  const best = cands.map(l => [l, score(l)] as const).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] > 1.5) {
    n.laws.push(best[0].id);
    if (chance(0.3)) news(`📜 ${n.name} passes "${best[0].name}".`, 'politics', n.code);
  }
  // repeal worst
  const worst = n.laws.map(id => LAWS.find(l => l.id === id)!).filter(Boolean).map(l => [l, score(l)] as const).sort((a, b) => a[1] - b[1])[0];
  if (worst && worst[1] < -2.5 && chance(0.5)) n.laws = n.laws.filter(x => x !== worst[0].id);
}

function aiDiplomacy(n: Nation) {
  const M = majors().filter(m => m.code !== n.code);
  // trade deals
  if (chance(0.06)) {
    const cands = M.filter(m => getRel(n.code, m.code) > 20 && !hasTrade(n.code, m.code) && !sanctions(n.code, m.code) && !sanctions(m.code, n.code));
    if (cands.length) {
      const t = pick(cands);
      if (t.code === G.player) {
        if (!G.proposals.some(p => p.from === n.code && p.kind === 'trade')) {
          G.proposals.push({ id: uid('pr'), from: n.code, kind: 'trade', text: `${n.name} proposes a free trade agreement. Both economies would grow.`, expires: G.day + 40 });
          bus.emit('phone');
        }
      } else if (getRel(t.code, n.code) > 15) {
        G.trade.push(pairKey(n.code, t.code));
        if (chance(0.25)) news(`🤝 ${n.name} and ${t.name} sign a trade agreement.`, 'econ', n.code);
      }
    }
  }
  // cancel trade with hated partners
  M.forEach(m => { if (hasTrade(n.code, m.code) && getRel(n.code, m.code) < -30 && chance(0.2)) { G.trade = G.trade.filter(k => k !== pairKey(n.code, m.code)); if (m.code === G.player) news(`✂ ${n.name} cancels its trade agreement with you.`, 'econ', n.code); } });
  // sanctions
  M.forEach(m => {
    const r = getRel(n.code, m.code);
    const has = sanctions(n.code, m.code);
    if (!has && r < -55 && chance(0.03)) { G.sanctions.push(n.code + '>' + m.code); news(`🚫 ${n.name} imposes sanctions on ${m.name}.`, 'econ', n.code); }
    if (has && r > -15 && chance(0.05)) { G.sanctions = G.sanctions.filter(s => s !== n.code + '>' + m.code); news(`✅ ${n.name} lifts sanctions on ${m.name}.`, 'econ', n.code); }
  });
  // proposals to the player
  const p = N(G.player);
  if (p?.alive && n.code !== G.player) {
    const r = getRel(n.code, p.code);
    if (r > 70 && !hasPact(n.code, p.code) && chance(0.01) && !G.proposals.some(x => x.from === n.code)) {
      G.proposals.push({ id: uid('pr'), from: n.code, kind: 'alliance', text: `${n.name} offers a mutual defense pact. An attack on one will be an attack on both.`, expires: G.day + 45 });
      bus.emit('phone');
    }
    if (atWarAny(n.code) && r > 45 && chance(0.04) && !G.proposals.some(x => x.from === n.code)) {
      const amt = Math.round(p.gdp * 0.003 * 10) / 10;
      G.proposals.push({ id: uid('pr'), from: n.code, kind: 'aid_request', text: `${n.name} is at war and begs for military aid: $${amt}B.`, data: { amount: amt }, expires: G.day + 30 });
      bus.emit('phone');
    }
  }
}

function aiWar(n: Nation) {
  const aggr = AGGR[n.gov] ?? 0.3;
  if (warsOf(n.code).length >= 2) return;
  // execute plans
  if (n.aiPlan && G.day >= n.aiPlan.at) {
    const t = N(n.aiPlan.target);
    n.aiPlan = undefined;
    if (t?.alive && !atWar(n.code, t.code) && getRel(n.code, t.code) < (t.major ? -40 : 15)) {
      declareWar(n.code, t.code);
    }
    return;
  }
  if (n.aiPlan) return;
  const my = militaryStrength(n);
  const FL: Record<string, [string, number][]> = { CHN: [['TWN', 0.014]], PRK: [['KOR', 0.002]], PAK: [['IND', 0.003]], IND: [['PAK', 0.002]], ISR: [['IRN', 0.004]], IRN: [['ISR', 0.002]], EGY: [['ETH', 0.002]], DZA: [['MAR', 0.002]], VEN: [['M_GUYANA', 0.004]], ETH: [['M_ERITREA', 0.003]], SRB: [['M_KOSOVO', 0.002]], RUS: [['UKR', 0.004], ['M_GEORGIA', 0.002], ['M_MOLDOVA', 0.002]], TUR: [['SYR', 0.002]], SAU: [['M_YEMEN', 0.003]] };
  const flashes = G.day > 300 ? (FL[n.code] || []) : [];
  const flash = flashes.map(f => f[0]);
  for (const t of living()) {
    if (t.code === n.code || atWar(n.code, t.code) || t.overlord === n.code || inTruce(n.code, t.code)) continue;
    const r = getRel(n.code, t.code);
    const isFlash = flash.includes(t.code);
    if (r > -65 && !isFlash) continue;
    if (isFlash && r > 20) continue;
    if (!isFlash && !(t.major ? adjacent(n.code, t.code) : adjacent(n.code, t.code) && aggr >= 0.9)) continue;
    const ratio = my / Math.max(1, defensiveStrength(t.code));
    let p = isFlash ? flashes.find(f => f[0] === t.code)![1] * (r < -60 ? 1.3 : 0.7) * clamp(ratio, 0.5, 2) : 0.012 * aggr * clamp(ratio - 1.6, 0, 3);
    if (!t.major) p = 0.0015 * aggr * (ratio > 5 ? 1 : 0);
    p *= S().aggression;
    if (n.warExhaustion > 20 || n.stability < 30) p *= 0.2;
    if (chance(p)) {
      n.aiPlan = { kind: 'war', target: t.code, at: G.day + 45 + Math.floor(Math.random() * 45) };
      const known = G.intelReveal > 0 || t.code === G.player || chance(0.35);
      if (known) news(`🛰 Intelligence: ${n.name} is massing troops near ${t.name}.`, 'war', n.code);
      if (t.code === G.player) bus.emit('alert', { title: 'TROOPS MASSING', text: `Satellite imagery shows ${n.name} preparing an invasion of ${t.name}. Strengthen your defenses or seek allies!`, icon: '🛰' });
      bus.emit('fx', { type: 'pulse', at: t.cap, color: '#ff4040' });
      return;
    }
  }
}

function aiInfluence(n: Nation) {
  if (!(n.arch === 'superpower' || n.arch === 'great' || n.arch === 'regional')) return;
  if (!chance(0.3)) return;
  const minors = living().filter(m => !m.major && !m.overlord && nearby(n.code, m.code, n.arch === 'superpower' ? 4000 : 2200));
  if (!minors.length) return;
  const m = pick(minors);
  m.influence[n.code] = (m.influence[n.code] || 0) + (n.arch === 'superpower' ? 4 : 2.5);
  // influence races decay rivals
  for (const k in m.influence) if (k !== n.code) m.influence[k] = Math.max(0, m.influence[k] - 1);
  if (m.influence[n.code] >= 100) {
    m.overlord = n.code; m.puppetSince = G.day;
    news(`🧷 ${m.name} has fallen into ${n.name}'s sphere of influence.`, 'politics', n.code);
    bus.emit('mapdirty');
  }
}

function aiProjects(n: Nation) {
  if (n.projects.filter(p => !p.done).length >= 1 || !chance(0.03)) return;
  const opts = PROJECTS.filter(p => n.techLevel >= p.tech && !n.projects.some(x => x.id === p.id) && !(p.world && G.wonders[p.id]));
  if (!opts.length) return;
  const p = opts.find(o => o.world) && chance(0.6) ? opts.find(o => o.world)! : pick(opts);
  const cost = (n.gdp * p.costPct) / 100;
  n.treasury -= cost; if (n.treasury < 0) { n.debt -= n.treasury; n.treasury = 0; }
  n.projects.push({ id: p.id, progress: 0, done: false });
  if (p.world) news(`🏗 ${n.name} begins construction of the world wonder: ${p.name}.`, 'world', n.code);
}

export function aiMonthly() {
  relationDrift();
  for (const n of majors()) {
    if (n.code === G.player) continue;
    budgetAutopilot(n);
    aiLaws(n);
    aiDiplomacy(n);
    aiWar(n);
    aiInfluence(n);
    aiProjects(n);
  }
  // puppets drift toward independence if overlord weak
  for (const n of living()) {
    if (n.overlord && !N(n.overlord)?.alive) n.overlord = undefined;
  }
}

export { addRel };
