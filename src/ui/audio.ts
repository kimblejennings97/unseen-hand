// Tiny synthesized sound kit (no audio files)
let ctx: AudioContext | null = null;
let master: GainNode;
export let muted = localStorage.getItem('uh_muted') === '1';
export function setMuted(v: boolean) { muted = v; localStorage.setItem('uh_muted', v ? '1' : '0'); if (master) master.gain.value = v ? 0 : 0.5; }

function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slide = 0, delay = 0) {
  const c = ac();
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur: number, vol = 0.3, filter = 800, delay = 0) {
  const c = ac();
  const t = c.currentTime + delay;
  const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
  const s = c.createBufferSource(); s.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter;
  const g = c.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master); s.start(t);
}

export const sfx = {
  hover() { if (!muted) tone(1800, 0.04, 'sine', 0.025); },
  click() { if (!muted) { tone(880, 0.06, 'triangle', 0.08); tone(1320, 0.05, 'sine', 0.04, 0, 0.02); } },
  open() { if (!muted) { tone(320, 0.25, 'sine', 0.08, 380); noise(0.25, 0.05, 2500); } },
  close() { if (!muted) tone(600, 0.18, 'sine', 0.06, -350); },
  stamp() { if (!muted) { noise(0.25, 0.7, 300); tone(90, 0.3, 'sine', 0.4, -40); } },
  good() { if (!muted) [523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, 0, i * 0.07)); },
  bad() { if (!muted) [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.04, 0, i * 0.09)); },
  divine() { if (!muted) [523, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 1.4, 'sine', 0.05, 0, i * 0.08)); },
  boom() { if (!muted) { noise(1.2, 0.8, 200); tone(60, 1, 'sine', 0.5, -30); } },
  nuke() { if (!muted) { noise(3.5, 1, 140); tone(40, 3, 'sine', 0.6, -20); tone(2000, 0.15, 'sine', 0.2, -1800); } },
  dice() { if (!muted) for (let i = 0; i < 6; i++) noise(0.04, 0.25, 3000, i * 0.07 + Math.random() * 0.03); },
  phone() { if (!muted) for (let i = 0; i < 4; i++) { tone(1400, 0.08, 'square', 0.03, 0, i * 0.12); tone(1100, 0.08, 'square', 0.03, 0, i * 0.12 + 0.06); } },
  tick() { if (!muted) tone(2400, 0.02, 'square', 0.015); },
  coin() { if (!muted) { tone(988, 0.08, 'square', 0.04); tone(1319, 0.25, 'square', 0.04, 0, 0.08); } },
  war() { if (!muted) { [110, 110, 147, 110].forEach((f, i) => tone(f, 0.35, 'sawtooth', 0.09, 0, i * 0.22)); noise(0.6, 0.3, 400, 0.1); } },
  fanfare() { if (!muted) [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, 0, i * 0.12)); },
  whoosh() { if (!muted) noise(0.5, 0.15, 1800); },
};
