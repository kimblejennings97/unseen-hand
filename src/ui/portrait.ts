import type { Politician } from '../engine/types';
import { mulberry } from '../engine/util';

const SKIN = ['#f3d2b8', '#e8b994', '#d49a6a', '#b97a4c', '#8d5a3a', '#6a4028', '#f0c8a0', '#c8946a'];
const HAIR = ['#1a1410', '#3a2618', '#6a4a2a', '#a07040', '#d8b070', '#8a8a8a', '#c8c8c8', '#2a1a10', '#7a2a1a'];
const SUIT = ['#1c2433', '#2a2f3a', '#232a20', '#3a2a2a', '#1a2a3a', '#2c2c34', '#40362a'];
const TIE = ['#a8323a', '#2a4a9a', '#c8a040', '#3a7a4a', '#6a3a8a', '#1a1a1a'];

// Procedural vector portrait, deterministic by politician seed
export function portrait(p: Politician, size = 64, region = '') {
  const r = mulberry(p.seed);
  const pickR = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  let skinIdx = Math.floor(r() * SKIN.length);
  if (/easia|seasia/.test(region)) skinIdx = [0, 1, 6][Math.floor(r() * 3)];
  if (region === 'africa') skinIdx = [3, 4, 5][Math.floor(r() * 3)];
  if (region === 'europe' || region === 'eeurope') skinIdx = [0, 1, 6][Math.floor(r() * 3)];
  if (/sasia|mideast|samerica/.test(region)) skinIdx = [1, 2, 3, 7][Math.floor(r() * 4)];
  const skin = SKIN[skinIdx];
  const old = p.age > 62;
  const hair = old && r() < 0.6 ? pickR(HAIR.slice(5, 7)) : pickR(HAIR);
  const suit = pickR(SUIT), tie = pickR(TIE);
  const faceW = 15 + r() * 4, faceH = 19 + r() * 3;
  const eyeY = 30 + r() * 2, eyeDx = 5.5 + r() * 1.5;
  const bald = !p.female && old && r() < 0.35;
  const glasses = r() < 0.3;
  const beard = !p.female && r() < 0.18;
  const smile = r();
  const hairStyle = Math.floor(r() * 4);
  const id = 'pc' + p.seed;
  let hairBack = '', hairFront = '';
  if (p.female) {
    hairBack = hairStyle < 2 ? `<path d="M${32 - faceW - 3},30 Q${32 - faceW - 5},${56} ${32 - faceW + 2},62 L${32 + faceW - 2},62 Q${32 + faceW + 5},56 ${32 + faceW + 3},30 Z" fill="${hair}"/>` : `<ellipse cx="32" cy="22" rx="${faceW + 4}" ry="${faceH - 2}" fill="${hair}"/>`;
    hairFront = `<path d="M${32 - faceW - 1},28 Q32,${4 + r() * 4} ${32 + faceW + 1},28 Q${32 + 6},${14} ${32 - faceW - 1},28Z" fill="${hair}"/>`;
  } else if (!bald) {
    hairFront = [
      `<path d="M${32 - faceW},27 Q32,${6} ${32 + faceW},27 Q${32 + faceW - 2},17 32,15 Q${32 - faceW + 2},17 ${32 - faceW},27Z" fill="${hair}"/>`,
      `<path d="M${32 - faceW},26 Q${30},5 ${32 + faceW},24 L${32 + faceW - 3},18 Q32,12 ${32 - faceW + 3},20Z" fill="${hair}"/>`,
      `<path d="M${32 - faceW - 1},29 Q${32 - faceW},10 32,10 Q${32 + faceW},10 ${32 + faceW + 1},29 L${32 + faceW - 2},20 Q32,16 ${32 - faceW + 2},20Z" fill="${hair}"/>`,
      `<path d="M${32 - faceW + 1},24 Q32,9 ${32 + faceW - 1},24 Q32,15 ${32 - faceW + 1},24Z" fill="${hair}"/>`,
    ][hairStyle];
  } else hairFront = `<path d="M${32 - faceW},30 Q${32 - faceW},24 ${32 - faceW + 3},22 M${32 + faceW},30 Q${32 + faceW},24 ${32 + faceW - 3},22" stroke="${hair}" stroke-width="3" fill="none"/>`;
  const mouth = smile > 0.6 ? `<path d="M28,${eyeY + 13} Q32,${eyeY + 16} 36,${eyeY + 13}" stroke="#6a2a2a" stroke-width="1.3" fill="none"/>` : smile > 0.25 ? `<path d="M28.5,${eyeY + 14} L35.5,${eyeY + 14}" stroke="#6a2a2a" stroke-width="1.3"/>` : `<path d="M28,${eyeY + 15} Q32,${eyeY + 13} 36,${eyeY + 15}" stroke="#6a2a2a" stroke-width="1.3" fill="none"/>`;
  const collar = p.female ? `<path d="M10,64 Q14,50 26,48 L32,56 L38,48 Q50,50 54,64Z" fill="${suit}"/><path d="M26,48 L32,56 L38,48" fill="${pickR(['#e8e0d0', '#c84a5a', '#4a6ac8'])}"/>` : `<path d="M8,64 Q12,50 25,47 L32,58 L39,47 Q52,50 56,64Z" fill="${suit}"/><path d="M27,47 L32,54 L37,47Z" fill="#eee"/><path d="M31,52 L33,52 L34,62 L32,64 L30,62Z" fill="${tie}"/>`;
  return `<svg class="portrait" width="${size}" height="${size}" viewBox="0 0 64 64"><defs><radialGradient id="${id}" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#2a3a5a"/><stop offset="1" stop-color="#0c1220"/></radialGradient></defs>
  <rect width="64" height="64" fill="url(#${id})"/>${hairBack}
  <rect x="28" y="${eyeY + 14}" width="8" height="10" fill="${skin}"/>${collar}
  <ellipse cx="32" cy="${eyeY - 2}" rx="${faceW}" ry="${faceH}" fill="${skin}"/>
  <ellipse cx="${32 - faceW}" cy="${eyeY + 1}" rx="2" ry="3" fill="${skin}"/><ellipse cx="${32 + faceW}" cy="${eyeY + 1}" rx="2" ry="3" fill="${skin}"/>
  ${beard ? `<path d="M${32 - faceW + 2},${eyeY + 6} Q32,${eyeY + 26} ${32 + faceW - 2},${eyeY + 6} Q32,${eyeY + 18} ${32 - faceW + 2},${eyeY + 6}Z" fill="${hair}" opacity=".9"/>` : ''}
  ${hairFront}
  <path d="M${32 - eyeDx - 3},${eyeY - 4} l5,-1" stroke="${hair}" stroke-width="1.4"/><path d="M${32 + eyeDx + 3},${eyeY - 4} l-5,-1" stroke="${hair}" stroke-width="1.4"/>
  <ellipse cx="${32 - eyeDx}" cy="${eyeY}" rx="1.6" ry="1.2" fill="#1a1a22"/><ellipse cx="${32 + eyeDx}" cy="${eyeY}" rx="1.6" ry="1.2" fill="#1a1a22"/>
  <path d="M32,${eyeY + 2} L30.5,${eyeY + 8} L33,${eyeY + 8.5}" stroke="rgba(0,0,0,.25)" stroke-width="1" fill="none"/>
  ${glasses ? `<g stroke="#222" stroke-width="1" fill="rgba(200,230,255,.12)"><circle cx="${32 - eyeDx}" cy="${eyeY}" r="4"/><circle cx="${32 + eyeDx}" cy="${eyeY}" r="4"/><path d="M${32 - eyeDx + 4},${eyeY} L${32 + eyeDx - 4},${eyeY}"/></g>` : ''}
  ${mouth}</svg>`;
}
