import 'flag-icons/css/flag-icons.min.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/800.css';
import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import './styles.css';
import { createGame } from './engine/world';
import { G, setGame } from './engine/query';
import { tick } from './engine/sim';
import { initObjectives } from './engine/objectives';
import { NATIONS } from './data/nations';
import { bus, fmtDate } from './engine/util';
import { showTitle } from './ui/title';
import { WorldMap } from './ui/map';
import { buildHud, setSpeed, updateHud } from './ui/hud';
import { toast, el, flag, esc } from './ui/dom';
import { sfx } from './ui/audio';
import './ui/modals';
import type { Game } from './engine/types';

const SAVE = 'uh_save';
const MS_PER_DAY = [0, 650, 280, 110, 35];

function objectivesPreview(code: string) {
  // build a throwaway game just to read objective texts
  const g = createGame(code, 'objective');
  const txt = initObjectives(g.nations[code]).map(o => o.text);
  return txt;
}

function start(game: Game, fresh: boolean) {
  setGame(game);
  const root = el(`<div id="game"><div id="map"></div><div id="panel-host"></div><div id="modal-host"></div><div id="toasts"></div><div id="dicetoast"></div><div class="vignette"></div></div>`);
  document.body.appendChild(root);
  const map = new WorldMap(document.getElementById('map')!);
  map.recolor();
  buildHud(map, save, () => { save(); location.reload(); });
  setSpeed(0);
  // intro cinematic
  if (fresh) {
    const p = G.nations[G.player];
    const intro = el(`<div class="intro"><div class="in-flag">${flag(p.iso2, 'bigflag')}</div><div class="in-k">${fmtDate(G.day, true)}</div><h1>${esc(p.name)}</h1><div class="in-s">A nation of ${p.pop.toFixed(0)} million souls. None of them know you exist.</div></div>`);
    root.appendChild(intro);
    setTimeout(() => map.focusNation(G.player, 2600), 600);
    setTimeout(() => { intro.classList.add('out'); setTimeout(() => intro.remove(), 1200); map.select(G.player); if (!localStorage.getItem('uh_seen_help')) { localStorage.setItem('uh_seen_help', '1'); bus.emit('help'); } }, 3800);
  } else { map.focusNation(G.player, 1500); toast('Dominion restored', 'gold', '✦'); }

  // game loop
  let acc = 0, last = performance.now();
  const loop = (t: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(250, t - last); last = t;
    if (!G.paused && !G.outcome) {
      acc += dt;
      const per = MS_PER_DAY[G.speed] || 650;
      let n = 0;
      while (acc >= per && n < 6) { acc -= per; tick(); n++; }
      if (n) updateHud();
    }
  };
  requestAnimationFrame(loop);
  // autosave each January
  bus.on('month', () => { if (new Date(Date.UTC(2027, 0, 1) + G.day * 864e5).getUTCMonth() === 0) save(true); });
  window.addEventListener('beforeunload', () => save(true));
}

function save(silent = false) {
  if (!G || G.outcome) return;
  try { localStorage.setItem(SAVE, JSON.stringify(G)); if (!silent) { toast('Game saved', 'ok', '💾'); sfx.good(); } }
  catch { if (!silent) toast('Save failed (storage full?)', 'bad'); }
}

const saved = localStorage.getItem(SAVE);
showTitle(
  (code, mode, settings) => start(createGame(code, mode, settings), true),
  saved ? () => { const g = JSON.parse(saved) as Game; g.paused = true; start(g, false); } : null,
  objectivesPreview,
);
void NATIONS; void updateHud;
