import { createGame } from '../src/engine/world';
import { tick } from '../src/engine/sim';
import { G, powerRanking, occupationOf } from '../src/engine/query';
import { bus, fmtDate } from '../src/engine/util';
const player = process.argv[2] || 'BRA';
createGame(player, 'objective');
G.mode = 'sandbox';
const crisisLog: string[] = []; bus.on('crisis', (c: any) => crisisLog.push(fmtDate(c.start) + ' ' + c.icon + c.name));
let newsCount = 0; const warNews: string[] = [];
bus.on('news', (n: any) => { newsCount++; if (n.kind === 'war' || n.text.includes('COUP') || n.text.includes('REVOLUTION')) warNews.push(fmtDate(n.day) + ' ' + n.text); });
const show = (label: string) => {
  console.log('== ' + label + ' ' + fmtDate(G.day));
  const r = powerRanking().slice(0, 12).map(n => `${n.code} gdp ${n.gdp.toFixed(0)} g${n.growth.toFixed(1)} st${n.stability.toFixed(0)} ap${n.approval.toFixed(0)} dv${n.divisions.toFixed(0)} q${n.quality.toFixed(2)} debt${(n.debt / n.gdp * 100).toFixed(0)} tech${n.techLevel.toFixed(0)}`);
  console.log(r.join('\n'));
};
show('start');
const t0 = Date.now();
for (let i = 0; i < 365 * 10; i++) { tick(); if (i === 364) show('y1'); }
show('y10');
console.log('ms', Date.now() - t0, 'news', newsCount);
console.log(warNews.slice(-40).join('\n'));
console.log('UKR occ', occupationOf('UKR').toFixed(1), 'wars', G.wars.map(w => w.name + ' ' + w.fronts.map(f => f.a + '>' + f.d + ':' + f.control.toFixed(0)).join(',')));
const p = G.nations[player];
console.log('player', p.code, p.gdp.toFixed(0), p.growth.toFixed(2), JSON.stringify(p.growthParts));
console.log('alive majors', Object.values(G.nations).filter(n => n.major && n.alive).length, 'puppets', Object.values(G.nations).filter(n => n.overlord).map(n => n.name + '->' + n.overlord).join(', '));
const C = (G as any).climate;
console.log('climate', C.temp.toFixed(2), 'tipping', C.tipping, 'disasters', C.disasters, 'accords', C.accords);
console.log('crises', crisisLog.join(' | '));
const P = (G as any).pandemic; if (P) console.log('pandemic', P.name, 'sev', P.severity, 'vacc', P.vaccine.toFixed(0), 'over', !!P.over, 'nations', Object.values(P.infected).filter((v: any) => v > 0.005).length);
