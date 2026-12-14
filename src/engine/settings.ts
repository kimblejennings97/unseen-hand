// Game setup options chosen on the main menu. Stored on the Game so saves keep them.
import { G } from './query';

export interface Settings {
  difficulty: string;     // preset name or 'custom'
  aggression: number;     // AI war appetite multiplier
  crises: number;         // world crisis frequency multiplier (0 = off)
  climate: number;        // warming speed multiplier
  treasury: number;       // player starting treasury multiplier
  divine: number;         // Divine Influence regen multiplier
  exposure: number;       // exposure gain multiplier
  politics: number;       // political capital gain multiplier
  years: number;          // Destiny mode length in years
  historical: boolean;    // start with today's ongoing wars
  nukes: boolean;         // allow nuclear weapons use
}

export const DEFAULT_SETTINGS: Settings = { difficulty: 'ascendant', aggression: 1, crises: 1, climate: 1, treasury: 1, divine: 1, exposure: 1, politics: 1, years: 10, historical: true, nukes: true };

export const PRESETS: Record<string, { label: string; icon: string; desc: string; s: Partial<Settings> }> = {
  mortal: { label: 'Mortal', icon: '🕊', desc: 'A gentle world. Fewer wars and crises, plentiful divine power.', s: { aggression: 0.5, crises: 0.5, climate: 0.6, treasury: 2, divine: 1.5, exposure: 0.6, politics: 1.4 } },
  ascendant: { label: 'Ascendant', icon: '☀', desc: 'The intended experience. The world as it is.', s: { aggression: 1, crises: 1, climate: 1, treasury: 1, divine: 1, exposure: 1, politics: 1 } },
  divine: { label: 'Divine Trial', icon: '⚡', desc: 'A hungrier, angrier world. Miracles are noticed.', s: { aggression: 1.5, crises: 1.6, climate: 1.4, treasury: 0.6, divine: 0.8, exposure: 1.4, politics: 0.8 } },
  apocalypse: { label: 'Apocalypse', icon: '☠', desc: 'Everything burns. Good luck, little god.', s: { aggression: 2.2, crises: 2.5, climate: 2, treasury: 0.3, divine: 0.6, exposure: 1.8, politics: 0.6 } },
};

export const S = (): Settings => ({ ...DEFAULT_SETTINGS, ...((G as any)?.settings || {}) });
