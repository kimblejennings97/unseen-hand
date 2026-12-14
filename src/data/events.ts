import type { Fx, Game, Nation } from '../engine/types';

export interface EventChoice { label: string; fx: Fx; hint?: string; tempGrowth?: { v: number; months: number }; run?: () => void }
export interface GameEvent {
  id: string; paper: string; headline: string; body: string; icon: string; weight: number; cooldown: number;
  cond?: (g: Game, n: Nation) => boolean; choices: EventChoice[];
}

const dem = (n: Nation) => n.gov === 'democracy' || n.gov === 'hybrid';

export const EVENTS: GameEvent[] = [
  { id: 'crash', paper: 'The Financial Ledger', icon: '📉', headline: 'MARKETS IN FREEFALL', body: 'A major bank in {name} has collapsed overnight. Panic is spreading through the exchanges. Investors demand action.', weight: 3, cooldown: 900,
    choices: [
      { label: 'Bail out the banks', fx: { treasuryPct: -2, f: { capitalists: 10, workers: -10, progressives: -6 } }, hint: '-2% GDP from treasury' },
      { label: 'Let them fail', fx: { stability: -8, f: { capitalists: -15, workers: 5 } }, tempGrowth: { v: -2.5, months: 8 }, hint: 'Recession for 8 months' },
      { label: 'Nationalize the bank', fx: { treasuryPct: -1, f: { capitalists: -12, workers: 10 } }, tempGrowth: { v: -0.8, months: 6 } },
    ] },
  { id: 'tech_boom', paper: 'Silicon Times', icon: '🚀', headline: 'STARTUP UNICORN STAMPEDE', body: 'A wave of AI startups from {name} is drawing billions in foreign investment.', weight: 3, cooldown: 700,
    choices: [
      { label: 'Cut red tape for founders', fx: { f: { capitalists: 10 } }, tempGrowth: { v: 1.2, months: 12 } },
      { label: 'Tax the windfall', fx: { treasuryPct: 0.8, f: { workers: 6, capitalists: -6 } } },
    ] },
  { id: 'earthquake', paper: 'World Dispatch', icon: '🌋', headline: 'DEVASTATING EARTHQUAKE', body: 'A magnitude 7.8 earthquake has struck a densely populated region of {name}. Thousands are feared dead.', weight: 2, cooldown: 900,
    choices: [
      { label: 'Massive relief effort', fx: { treasuryPct: -1.2, stability: 3, approvalAll: 5 } },
      { label: 'Accept foreign aid', fx: { relationsAll: 3, f: { nationalists: -8 }, stability: -2 } },
      { label: 'Minimal response', fx: { stability: -10, approvalAll: -8 } },
    ] },
  { id: 'scandal', paper: 'The Daily Inquirer', icon: '🕵', headline: 'MINISTER IN BRIBERY SCANDAL', body: 'Leaked documents show a senior minister in {name} accepted millions from a foreign conglomerate.', weight: 4, cooldown: 500,
    choices: [
      { label: 'Fire and prosecute', fx: { corruption: -4, pc: -10, f: { progressives: 8 } } },
      { label: 'Defend the minister', fx: { corruption: 3, approvalAll: -6, f: { progressives: -10 } } },
      { label: 'Divine amnesia (12 DI)', fx: { di: -12, exposure: 3 }, hint: 'Make everyone forget' },
    ] },
  { id: 'protests', paper: 'The People\'s Voice', icon: '✊', headline: 'MILLIONS MARCH IN THE CAPITAL', body: 'Mass protests have erupted across {name} over the cost of living. Barricades are going up.', weight: 4, cooldown: 400, cond: (_g, n) => n.approval < 50,
    choices: [
      { label: 'Negotiate with leaders', fx: { treasuryPct: -0.6, stability: 4, f: { workers: 10, capitalists: -4 } } },
      { label: 'Deploy riot police', fx: { stability: 6, f: { progressives: -15, workers: -8, military: 5 } } },
      { label: 'Ignore them', fx: { stability: -8 } },
    ] },
  { id: 'oil_find', paper: 'Energy Weekly', icon: '🛢', headline: 'GIANT OIL FIELD DISCOVERED', body: 'Geologists have confirmed a massive offshore oil field within the waters of {name}.', weight: 1.5, cooldown: 1500,
    choices: [
      { label: 'Drill immediately', fx: { res: { oil: 12 }, f: { capitalists: 8, greens: -12 } } },
      { label: 'Create a sovereign wealth fund', fx: { res: { oil: 8 }, treasuryPct: 1, f: { workers: 4 } } },
      { label: 'Leave it in the ground', fx: { f: { greens: 15, capitalists: -10 }, relationsAll: 2 } },
    ] },
  { id: 'pandemic', paper: 'Global Health Herald', icon: '🦠', headline: 'NOVEL VIRUS DETECTED', body: 'A new respiratory virus is spreading in {name}. Doctors warn of exponential growth.', weight: 1, cooldown: 2500,
    choices: [
      { label: 'Strict lockdown', fx: { stability: -4, f: { capitalists: -12, progressives: 4 } }, tempGrowth: { v: -3, months: 6 } },
      { label: 'Targeted measures', fx: { stability: -6 }, tempGrowth: { v: -1.5, months: 8 } },
      { label: 'Keep the economy open', fx: { stability: -12, approvalAll: -8, f: { capitalists: 8 } }, tempGrowth: { v: -0.5, months: 6 } },
    ] },
  { id: 'cyberattack', paper: 'The Wire', icon: '💻', headline: 'POWER GRID HACKED', body: 'A sophisticated cyberattack has blacked out half of {name}. Experts suspect a foreign state.', weight: 2.5, cooldown: 700,
    choices: [
      { label: 'Retaliate in kind', fx: { relationsAll: -2, f: { nationalists: 10, military: 6 } } },
      { label: 'Invest in cyber defense', fx: { treasuryPct: -0.5, techLevel: 1 } },
    ] },
  { id: 'refugees', paper: 'Border Report', icon: '🧳', headline: 'REFUGEE WAVE AT THE BORDER', body: 'Hundreds of thousands fleeing conflict are massing at the borders of {name}.', weight: 2, cooldown: 800,
    choices: [
      { label: 'Open the gates', fx: { relationsAll: 4, f: { progressives: 12, nationalists: -15 } }, tempGrowth: { v: 0.4, months: 12 } },
      { label: 'Close the border', fx: { relationsAll: -3, f: { nationalists: 12, progressives: -12 } } },
      { label: 'Pay neighbors to host them', fx: { treasuryPct: -0.5 } },
    ] },
  { id: 'drought', paper: 'Farm Gazette', icon: '☀', headline: 'WORST DROUGHT IN A CENTURY', body: 'Crops are withering across {name}. Food prices are soaring.', weight: 2, cooldown: 900,
    choices: [
      { label: 'Emergency food imports', fx: { treasuryPct: -0.8, stability: 2 } },
      { label: 'Ration food', fx: { stability: -8, f: { workers: -8 } } },
      { label: 'Pray for rain (10 DI)', fx: { di: -10, exposure: 1, f: { traditionalists: 8 } }, hint: 'The heavens answer' },
    ] },
  { id: 'general_strike', paper: 'Labor Tribune', icon: '🔧', headline: 'GENERAL STRIKE PARALYZES NATION', body: 'Unions across {name} have walked out, demanding higher wages.', weight: 3, cooldown: 600, cond: (_g, n) => n.factions.workers.approval < 45,
    choices: [
      { label: 'Meet their demands', fx: { treasuryPct: -0.6, f: { workers: 15, capitalists: -10 } } },
      { label: 'Break the strike', fx: { stability: -5, f: { workers: -15, capitalists: 8 } } },
    ] },
  { id: 'coup_plot', paper: 'Classified Brief', icon: '🎖', headline: 'GENERALS PLOTTING A COUP', body: 'Your agents report that senior officers in {name} are meeting in secret. They are unhappy.', weight: 3, cooldown: 700, cond: (_g, n) => n.factions.military.approval < 38 && n.gov !== 'democracy',
    choices: [
      { label: 'Purge the officer corps', fx: { readiness: -15, f: { military: -10 }, stability: 3 } },
      { label: 'Buy their loyalty', fx: { treasuryPct: -0.8, corruption: 2, f: { military: 18 } } },
      { label: 'Haunt their dreams (15 DI)', fx: { di: -15, exposure: 4, f: { military: 12 } } },
    ] },
  { id: 'prophet', paper: 'Evening Herald', icon: '🔮', headline: 'STREET PROPHET CLAIMS "A GOD WALKS AMONG US"', body: 'A charismatic preacher in {name} says an unseen hand is guiding the nation. Crowds are growing. Some journalists are listening.', weight: 3, cooldown: 900, cond: (g) => g.divine.exposure > 30,
    choices: [
      { label: 'Embrace the message', fx: { exposure: 8, f: { traditionalists: 15, progressives: -6 }, di: 10 } },
      { label: 'Discredit him', fx: { exposure: -6, f: { traditionalists: -8 } } },
      { label: 'Make him vanish', fx: { exposure: -12, stability: -4, corruption: 2 } },
    ] },
  { id: 'journalist', paper: 'The Investigator', icon: '🗞', headline: 'REPORTER CONNECTS THE DOTS', body: 'An award-winning journalist in {name} is writing an exposé on "statistically impossible" government luck. It runs in a week.', weight: 4, cooldown: 600, cond: (g) => g.divine.exposure > 50,
    choices: [
      { label: 'Let it run', fx: { exposure: 12 } },
      { label: 'Pressure the editor', fx: { exposure: 3, f: { progressives: -10 }, corruption: 2 } },
      { label: 'Gift them a better story (15 DI)', fx: { di: -15, exposure: -8 } },
    ] },
  { id: 'breakthrough', paper: 'Science Today', icon: '🧪', headline: 'BATTERY BREAKTHROUGH', body: 'Researchers in {name} have built a solid-state battery with triple the density of lithium-ion.', weight: 2, cooldown: 900, cond: (_g, n) => n.techLevel > 35,
    choices: [
      { label: 'Fund mass production', fx: { treasuryPct: -0.5, techLevel: 3, res: { tech: 5 } } },
      { label: 'License it abroad', fx: { treasuryPct: 0.6, relationsAll: 2 } },
    ] },
  { id: 'corruption_ring', paper: 'The Daily Inquirer', icon: '💰', headline: 'CUSTOMS SMUGGLING RING EXPOSED', body: 'Port officials across {name} have been waving through contraband for bribes.', weight: 3, cooldown: 600, cond: (_g, n) => n.corruption > 45,
    choices: [
      { label: 'Mass arrests', fx: { corruption: -5, pc: -8 } },
      { label: 'Quietly reshuffle', fx: { corruption: -1 } },
    ] },
  { id: 'heatwave', paper: 'Climate Watch', icon: '🔥', headline: 'RECORD HEATWAVE KILLS HUNDREDS', body: 'Temperatures above 48°C have overwhelmed hospitals in {name}.', weight: 2, cooldown: 700,
    choices: [
      { label: 'Climate emergency declaration', fx: { f: { greens: 12, capitalists: -5 }, pollution: -1 } },
      { label: 'Build cooling centers', fx: { treasuryPct: -0.3, stability: 2 } },
    ] },
  { id: 'sports', paper: 'Sports Daily', icon: '🏆', headline: 'NATIONAL TEAM WINS WORLD CUP!', body: 'Wild celebrations erupt across {name} after a last-minute winner in the final.', weight: 1.5, cooldown: 1400,
    choices: [
      { label: 'Declare a national holiday', fx: { approvalAll: 8, stability: 4, f: { nationalists: 6 } }, tempGrowth: { v: -0.2, months: 1 } },
      { label: 'Parade with the team', fx: { approvalAll: 5, pc: 10 } },
    ] },
  { id: 'election_meddling', paper: 'The Wire', icon: '🗳', headline: 'FOREIGN BOTS FLOOD SOCIAL MEDIA', body: 'Thousands of fake accounts are spreading disinformation ahead of elections in {name}.', weight: 2.5, cooldown: 900, cond: (_g, n) => dem(n),
    choices: [
      { label: 'Regulate social media', fx: { stability: 3, f: { progressives: -4, capitalists: -6 } } },
      { label: 'Expel suspect diplomats', fx: { relationsAll: -2, f: { nationalists: 8 } } },
    ] },
  { id: 'housing', paper: 'Metro Times', icon: '🏠', headline: 'HOUSING PRICES HIT RECORD', body: 'Young people in {name} say they will never afford a home.', weight: 3, cooldown: 700,
    choices: [
      { label: 'Massive public housing program', fx: { treasuryPct: -1, f: { workers: 10, progressives: 8, capitalists: -6 } } },
      { label: 'Deregulate zoning', fx: { f: { capitalists: 8, traditionalists: -6 } }, tempGrowth: { v: 0.4, months: 12 } },
      { label: 'Do nothing', fx: { f: { workers: -6, progressives: -6 } } },
    ] },
  { id: 'rare_find', paper: 'Mining Journal', icon: '💎', headline: 'RARE EARTH DEPOSIT FOUND', body: 'A huge deposit of critical minerals has been found in {name}. Foreign powers are already calling.', weight: 1.5, cooldown: 1500,
    choices: [
      { label: 'Develop it ourselves', fx: { res: { rare: 15 }, treasuryPct: -0.4 } },
      { label: 'Sell rights to the highest bidder', fx: { res: { rare: 8 }, treasuryPct: 1.2, corruption: 1 } },
    ] },
  { id: 'migration_ai', paper: 'Silicon Times', icon: '🤖', headline: 'AI AUTOMATION WIPES OUT JOBS', body: 'Factories across {name} are replacing workers with robots at record pace.', weight: 2, cooldown: 1200, cond: (_g, n) => n.techLevel > 45,
    choices: [
      { label: 'Robot tax', fx: { revenue: 0, treasuryPct: 0.4, f: { workers: 10, capitalists: -10 } } },
      { label: 'Embrace automation', fx: { f: { workers: -12, capitalists: 10 } }, tempGrowth: { v: 1, months: 18 } },
      { label: 'Retraining programs', fx: { treasuryPct: -0.6, f: { workers: 6 }, techLevel: 1 } },
    ] },
  { id: 'miracle_sighting', paper: 'Evening Herald', icon: '✨', headline: 'MYSTERIOUS LIGHTS OVER CAPITAL', body: 'Thousands in {name} report golden lights in the night sky. Churches are packed.', weight: 2, cooldown: 1000, cond: (g) => g.divine.influence > 50,
    choices: [
      { label: 'Let the faithful believe', fx: { di: 8, exposure: 4, f: { traditionalists: 10 } } },
      { label: 'Official explanation: weather balloon', fx: { exposure: -3, f: { traditionalists: -4 } } },
    ] },
  { id: 'debt_crisis', paper: 'The Financial Ledger', icon: '🏦', headline: 'BOND YIELDS EXPLODE', body: 'Lenders fear {name} cannot repay its debt. Borrowing costs have doubled.', weight: 5, cooldown: 700, cond: (_g, n) => n.debt / n.gdp > 1.3,
    choices: [
      { label: 'Emergency austerity', fx: { stability: -8, f: { workers: -14 } }, tempGrowth: { v: -1, months: 12 } },
      { label: 'Print money', fx: { stability: -4, f: { capitalists: -10 } }, tempGrowth: { v: -0.5, months: 12 } },
      { label: 'Seek IMF bailout', fx: { f: { nationalists: -12 }, relationsAll: 2, treasuryPct: 3 } },
    ] },
];
