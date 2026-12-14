// Global-crisis strip: world temperature gauge, active crises, pandemic controls.
import { activeCrises, climate, pandemic, setPandemicPolicy } from '../engine/crises';
import { G } from '../engine/query';
import { bus } from '../engine/util';
import { $, el, esc, toast } from './dom';
import { sfx } from './audio';

const POLICIES: [number, string, string][] = [
  [0.4, '🔒 Lockdown', 'Spread ×0.4 — heavy economic cost'],
  [0.7, '😷 Measures', 'Spread ×0.7 — moderate cost'],
  [1.15, '🎉 Open', 'Spread ×1.15 — no lockdown cost'],
];

export function buildCrisisBar() {
  const bar = el(`<div id="crisisbar"><div class="cb-temp" data-tip-fn="climate"><div class="cb-therm"><i></i></div><b></b></div><div class="cb-list"></div></div>`);
  $('#hud').appendChild(bar);
  render();
  bus.on('month', render);
  bus.on('crisis', (c: any) => {
    render();
    toast(`${c.icon} WORLD CRISIS: ${c.name}`, 'bad');
    sfx.war();
    const chip = document.querySelector(`.cb-chip[data-id="${c.id}"]`);
    chip?.classList.add('fresh');
  });
}

function render() {
  const C = climate(); if (!C) return;
  const t = C.temp;
  const pct = Math.min(100, Math.max(0, ((t - 1.2) / 1.2) * 100));
  const therm = document.querySelector('.cb-therm i') as HTMLElement;
  therm.style.height = pct + '%';
  therm.style.background = t < 1.5 ? '#46d27a' : t < 1.8 ? '#e8b04a' : '#ff5a5a';
  (document.querySelector('.cb-temp b') as HTMLElement).textContent = `+${t.toFixed(2)}°C`;
  document.querySelector('.cb-temp')!.classList.toggle('hot', t >= 1.8);

  const P = pandemic();
  const list = document.querySelector('.cb-list') as HTMLElement;
  list.innerHTML = activeCrises().map(c => {
    const left = Math.max(0, Math.round((c.end - G.day) / 30));
    if (c.kind === 'pandemic' && P && !P.over) {
      const mine = P.infected[G.player] || 0;
      const pol = P.policy[G.player] ?? 1;
      return `<div class="cb-chip pandemic" data-id="${c.id}">
        <span class="cb-i">🦠</span><div class="cb-t"><b>${esc(c.name)}</b><small>${Object.values(P.infected).filter(v => v > 0.005).length} nations · home ${(mine * 100).toFixed(1)}% · 💉${P.vaccine.toFixed(0)}%</small>
        <div class="cb-vax"><i style="width:${P.vaccine}%"></i></div></div>
        <div class="cb-pol">${POLICIES.map(([v, l, d]) => `<button class="${Math.abs(pol - v) < 0.01 ? 'on' : ''}" data-pol="${v}" data-tip="${d}">${l}</button>`).join('')}</div></div>`;
    }
    return `<div class="cb-chip" data-id="${c.id}" data-tip="${esc(c.desc)}"><span class="cb-i">${c.icon}</span><div class="cb-t"><b>${esc(c.name)}</b><small>${left ? `~${left} mo left` : 'ending'}</small></div></div>`;
  }).join('');
  list.querySelectorAll<HTMLButtonElement>('[data-pol]').forEach(b => b.onclick = () => {
    setPandemicPolicy(+b.dataset.pol!); sfx.click(); toast(`Pandemic policy set: ${b.textContent}`, 'ok'); render();
  });
}

export function climateTip() {
  const C = climate(); const P = pandemic();
  return `<h5>World Climate</h5>Global warming: <b>+${C.temp.toFixed(2)}°C</b><br>Tipping points crossed: ${C.tipping}/4 (next at +${[1.6, 1.8, 2.0, 2.2][C.tipping] ?? '—'}°C)<br>Climate disasters so far: ${C.disasters}<br>Accords signed: ${C.accords}<br><br>Pollution from big economies drives warming. Hotter world → more hurricanes, droughts, floods and failed harvests.${P && !P.over ? `<br><br>🦠 ${esc(P.name)} pandemic active.` : ''}`;
}
