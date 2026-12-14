export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const chance = (p: number) => Math.random() < p;
export const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const pairKey = (a: string, b: string) => (a < b ? a + '|' + b : b + '|' + a);

export function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const START_YEAR = 2027;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Calendar: day 0 = Jan 1 START_YEAR, real calendar
export function dayToDate(day: number) {
  const d = new Date(Date.UTC(START_YEAR, 0, 1) + day * 86400000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
}
export function fmtDate(day: number, long = false) {
  const { y, m, d } = dayToDate(day);
  return long ? `${d} ${MONTHS[m]} ${y}` : `${MONTHS[m]} ${y}`;
}
export const MONTH_NAMES = MONTHS;
export const dateToDay = (y: number, m = 0, d = 1) => Math.round((Date.UTC(y, m, d) - Date.UTC(START_YEAR, 0, 1)) / 86400000);

export function fmtMoney(b: number) {
  const s = b < 0 ? '-' : '';
  b = Math.abs(b);
  if (b >= 1000) return `${s}$${(b / 1000).toFixed(b >= 10000 ? 1 : 2)}T`;
  if (b >= 1) return `${s}$${b.toFixed(b >= 100 ? 0 : 1)}B`;
  return `${s}$${(b * 1000).toFixed(0)}M`;
}
export const fmtPct = (v: number, d = 1) => `${v >= 0 ? '+' : ''}${v.toFixed(d)}%`;
export const fmtPop = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)}B` : m >= 1 ? `${m.toFixed(m >= 100 ? 0 : 1)}M` : `${(m * 1000).toFixed(0)}K`);

type Handler = (data: any) => void;
const handlers: Record<string, Handler[]> = {};
export const bus = {
  on(ev: string, h: Handler) { (handlers[ev] ||= []).push(h); },
  emit(ev: string, data?: any) { (handlers[ev] || []).forEach(h => h(data)); },
};

let idc = 0;
export const uid = (p = 'id') => `${p}${Date.now().toString(36)}${(idc++).toString(36)}`;
