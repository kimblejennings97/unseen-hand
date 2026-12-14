export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll(sel)) as T[];

export function el(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}
export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function flag(iso2: string, cls = '') {
  return iso2 ? `<span class="fi fi-${iso2} ${cls}"></span>` : `<span class="fi-minor ${cls}">◈</span>`;
}

// Animated counter
const counters = new WeakMap<Element, number>();
export function tweenNumber(node: Element, to: number, fmt: (v: number) => string, ms = 600) {
  const from = counters.get(node) ?? to;
  counters.set(node, to);
  if (Math.abs(from - to) < 1e-9) { node.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    node.textContent = fmt(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  if (Math.abs(to - from) / (Math.abs(from) + 1e-6) > 0.002) {
    node.classList.remove('bump-up', 'bump-down');
    void (node as HTMLElement).offsetWidth;
    node.classList.add(to > from ? 'bump-up' : 'bump-down');
  }
}

let toastRoot: HTMLElement;
export function toast(msg: string, kind: 'ok' | 'bad' | 'info' | 'gold' = 'info', icon = '') {
  toastRoot ||= document.getElementById('toasts')!;
  const t = el(`<div class="toast ${kind}"><span class="ti">${icon || (kind === 'ok' ? '✔' : kind === 'bad' ? '✖' : kind === 'gold' ? '✦' : 'ℹ')}</span><span>${msg}</span></div>`);
  toastRoot.appendChild(t);
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3800);
}

export function bar(v: number, max = 100, color = 'var(--cyan)', cls = '') {
  const pct = Math.max(0, Math.min(100, (v / max) * 100));
  return `<div class="bar ${cls}"><i style="width:${pct}%;background:${color}"></i></div>`;
}

export function colorScale(v: number) {
  // -100..100 → red..grey..green
  const t = (v + 100) / 200;
  const r = Math.round(t < 0.5 ? 230 : 230 - (t - 0.5) * 2 * 160);
  const g = Math.round(t < 0.5 ? 70 + t * 2 * 110 : 180 + (t - 0.5) * 2 * 30);
  const b = Math.round(t < 0.5 ? 70 + t * 2 * 70 : 140 - (t - 0.5) * 2 * 40);
  return `rgb(${r},${g},${b})`;
}

export function sparkline(data: number[], w = 160, h = 36, color = '#5fd4ff') {
  if (data.length < 2) return `<svg width="${w}" height="${h}"></svg>`;
  const mn = Math.min(...data), mx = Math.max(...data);
  const sx = (i: number) => (i / (data.length - 1)) * w;
  const sy = (v: number) => h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 6);
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join('');
  const id = 'sg' + Math.random().toString(36).slice(2, 7);
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${w},${h}L0,${h}Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" class="spark-line"/></svg>`;
}
