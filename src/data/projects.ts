import type { Fx } from '../engine/types';

export interface Project {
  id: string; name: string; icon: string; desc: string; costPct: number; months: number; tech: number;
  world?: boolean; // world wonder: only first nation to finish gets it
  fx: Fx; oneTime?: Fx; flavor: string;
}

export const PROJECTS: Project[] = [
  { id: 'rail', name: 'High-Speed Rail Network', icon: '🚄', desc: 'Bullet trains linking every major city.', costPct: 2, months: 18, tech: 0, fx: { growth: 0.4, stability: 2 }, flavor: 'Coast to coast before lunch.' },
  { id: 'grid', name: 'Smart Energy Grid', icon: '⚡', desc: 'A continental smart grid. Cuts energy demand.', costPct: 1.5, months: 12, tech: 20, fx: { growth: 0.2, res: { oil: 6, gas: 6 } }, flavor: 'Every watt, accounted for.' },
  { id: 'university', name: 'Elite University System', icon: '🏛', desc: 'World-class research universities.', costPct: 1.5, months: 24, tech: 0, fx: { research: 25 }, flavor: 'The brightest minds, all in one place.' },
  { id: 'port', name: 'Mega Port Complex', icon: '⚓', desc: 'Automated deep-water ports. Boosts trade income.', costPct: 1, months: 12, tech: 0, fx: { growth: 0.2, revenue: 0.3 }, flavor: 'Gateway to the world.' },
  { id: 'cyber', name: 'Cyber Command', icon: '🖥', desc: 'Elite hackers. Greatly improves intelligence operations.', costPct: 1, months: 12, tech: 25, fx: {}, flavor: 'The next war is already being fought.' },
  { id: 'shield', name: 'Missile Defense Shield', icon: '🛡', desc: 'Intercepts 50% of incoming missiles and warheads.', costPct: 2.5, months: 24, tech: 40, fx: { stability: 2 }, flavor: 'An umbrella over the nation.' },
  { id: 'carriers', name: 'Supercarrier Fleet', icon: '🚢', desc: 'Project power anywhere. Overseas fronts fight at full strength.', costPct: 3, months: 30, tech: 30, fx: { readiness: 5 }, flavor: 'Four and a half acres of sovereign territory.' },
  { id: 'desal', name: 'Great Desalination Works', icon: '💧', desc: 'Turn seawater into farmland.', costPct: 1.5, months: 18, tech: 15, fx: { res: { food: 15 } }, flavor: 'Make the desert bloom.' },
  { id: 'olympics', name: 'Host the Olympics', icon: '🏅', desc: 'Two weeks of global spotlight.', costPct: 1, months: 18, tech: 0, fx: {}, oneTime: { approvalAll: 12, relationsAll: 8, stability: 5 }, flavor: 'Citius, Altius, Fortius.' },
  { id: 'space', name: 'National Space Program', icon: '🛰', desc: 'Satellites, launchers and prestige.', costPct: 2, months: 24, tech: 35, fx: { research: 10 }, oneTime: { approvalAll: 6 }, flavor: 'We choose to go.' },
  // World wonders
  { id: 'quantum', name: 'Quantum Internet', icon: '🔮', world: true, desc: 'WORLD WONDER. Unbreakable encryption. Intel +50%, research +20%.', costPct: 3, months: 24, tech: 55, fx: { research: 20 }, flavor: 'Spooky action at a distance.' },
  { id: 'fusion', name: 'Commercial Fusion Power', icon: '☀', world: true, desc: 'WORLD WONDER. Limitless clean energy. Oil & gas needs vanish.', costPct: 4, months: 36, tech: 65, fx: { growth: 0.8, res: { oil: 40, gas: 40 }, pollution: -5 }, flavor: 'A star in a bottle.' },
  { id: 'agi', name: 'Artificial General Intelligence', icon: '🧠', world: true, desc: 'WORLD WONDER. Research doubles, growth soars.', costPct: 5, months: 36, tech: 75, fx: { research: 100, growth: 1.0 }, flavor: 'The last invention humanity will need to make.' },
  { id: 'mars', name: 'Mars Colony', icon: '🪐', world: true, desc: 'WORLD WONDER. Humanity becomes multi-planetary. Immense prestige.', costPct: 6, months: 48, tech: 80, fx: { stability: 5 }, oneTime: { approvalAll: 25, relationsAll: 15 }, flavor: 'One small step, again.' },
  { id: 'greenwall', name: 'Great Green Wall', icon: '🌳', world: true, desc: 'WORLD WONDER. Reverse desertification. Food +25, Greens adore you.', costPct: 2, months: 36, tech: 20, fx: { res: { food: 25 }, pollution: -4, f: { greens: 20 } }, flavor: 'A forest across a continent.' },
];

export const PROJECT_MAP = Object.fromEntries(PROJECTS.map(p => [p.id, p]));

export interface DivinePower {
  id: string; name: string; icon: string; desc: string; cost: number; exposure: number; target?: 'enemy' | 'any' | 'war';
}

export const DIVINE: DivinePower[] = [
  { id: 'calm', name: 'Calm the Masses', icon: '🕊', desc: 'A wave of serenity. Stability +12, all factions +5.', cost: 15, exposure: 2 },
  { id: 'harvest', name: 'Bless the Harvest', icon: '🌾', desc: 'Bountiful crops for a year. Food +30, Workers +6.', cost: 15, exposure: 2 },
  { id: 'genius', name: 'Inspire Genius', icon: '💡', desc: 'Your scientists dream of breakthroughs. Tech level +6.', cost: 25, exposure: 3 },
  { id: 'prosperity', name: 'Golden Age', icon: '✨', desc: 'Growth +1.5% for 12 months.', cost: 35, exposure: 4 },
  { id: 'dream', name: 'Prophetic Dream', icon: '👁', desc: 'See the hidden plans of every nation for 12 months.', cost: 10, exposure: 1 },
  { id: 'cover', name: 'Erase the Evidence', icon: '🌫', desc: 'Make inconvenient witnesses forget. Exposure -15.', cost: 20, exposure: -15 },
  { id: 'storm', name: 'Divine Storm', icon: '🌪', desc: 'Strike a nation with catastrophe. GDP -3%, stability -12.', cost: 35, exposure: 12, target: 'any' },
  { id: 'possess', name: 'Possess a Leader', icon: '🎭', desc: "Bend a foreign leader's mind. Relations with you +45.", cost: 45, exposure: 15, target: 'any' },
  { id: 'smite', name: 'Smite the Army', icon: '⚡', desc: 'Lightning from a clear sky. Enemy loses 20% of divisions.', cost: 40, exposure: 18, target: 'war' },
  { id: 'miracle', name: 'Public Miracle', icon: '🌟', desc: 'An undeniable miracle. Approval +20, stability +20, Traditionalists ecstatic. Very risky.', cost: 50, exposure: 25 },
];
