/** audio.ts —— 纯 Web Audio API 合成的武侠音效（零音频文件） */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let noiseBuf: AudioBuffer | null = null;
let bgmTimer: number | null = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ac();
  if (c.state === 'suspended') void c.resume();
}

let pausedDuck = false;

function syncMasterGain() {
  if (!master || !ctx) return;
  const target = muted ? 0 : pausedDuck ? 0.14 : 0.55;
  master.gain.setTargetAtTime(target, ctx.currentTime, 0.06);
}

export function setMuted(m: boolean) {
  muted = m;
  syncMasterGain();
}

export function setPausedDuck(p: boolean) {
  pausedDuck = p;
  syncMasterGain();
}

export function setTabSuspended(hidden: boolean) {
  if (!ctx) return;
  if (hidden) {
    if (ctx.state === 'running') void ctx.suspend();
  } else if (ctx.state === 'suspended') {
    void ctx.resume();
  }
}

function env(g: GainNode, t0: number, a: number, peak: number, d: number) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, slideTo?: number, delay = 0) {
  if (muted) return;
  const c = ac();
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  env(g, t0, 0.005, vol, dur);
  o.connect(g).connect(master!);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function noise(dur: number, vol: number, filterType: BiquadFilterType, f0: number, f1?: number, q = 1, delay = 0) {
  if (muted) return;
  const c = ac();
  const t0 = c.currentTime + delay;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = filterType;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  const g = c.createGain();
  env(g, t0, 0.004, vol, dur);
  s.connect(f).connect(g).connect(master!);
  s.start(t0, Math.random() * 0.5);
  s.stop(t0 + dur + 0.05);
}

export const sfx = {
  swing() {
    noise(0.14, 0.18, 'bandpass', 900, 3200, 2);
  },
  hit(heavy = false) {
    tone(heavy ? 90 : 140, heavy ? 0.22 : 0.12, 'sine', 0.55, 45);
    noise(heavy ? 0.16 : 0.09, heavy ? 0.45 : 0.3, 'lowpass', 2400, 400);
  },
  wood() {
    for (let i = 0; i < 4; i++) noise(0.05, 0.35, 'bandpass', 1400 + Math.random() * 1600, undefined, 4, i * 0.035);
    tone(180, 0.15, 'triangle', 0.25, 70);
  },
  jar() {
    for (let i = 0; i < 5; i++) tone(1800 + Math.random() * 2200, 0.08, 'square', 0.06, undefined, i * 0.025);
    noise(0.25, 0.3, 'highpass', 2500);
  },
  coin() {
    tone(1568, 0.08, 'square', 0.07);
    tone(2093, 0.18, 'square', 0.07, undefined, 0.06);
  },
  dian() {
    // 点穴：清脆“叮”
    tone(2637, 0.4, 'sine', 0.3);
    tone(3951, 0.25, 'sine', 0.12, undefined, 0.02);
  },
  wave() {
    noise(0.7, 0.55, 'lowpass', 300, 2600, 1);
    tone(70, 0.6, 'sawtooth', 0.15, 40);
  },
  gong() {
    if (muted) return;
    [110, 166, 247, 311].forEach((f, i) => tone(f, 2.2 - i * 0.3, 'sine', 0.22 / (i + 1)));
    noise(0.4, 0.15, 'bandpass', 600, 200, 1);
  },
  drum() {
    tone(120, 0.25, 'sine', 0.6, 50);
    noise(0.05, 0.2, 'lowpass', 900);
  },
  jump() {
    tone(420, 0.12, 'triangle', 0.08, 880);
  },
  roll() {
    noise(0.22, 0.15, 'bandpass', 500, 1800, 1.5);
  },
  hurt() {
    tone(330, 0.18, 'sawtooth', 0.12, 160);
  },
  chant() {
    // 吕秀才古文阵
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, undefined, i * 0.07));
  },
  slam() {
    tone(55, 0.8, 'sine', 0.8, 30);
    noise(0.9, 0.6, 'lowpass', 800, 80);
  },
  warn() {
    tone(660, 0.1, 'square', 0.05);
    tone(660, 0.1, 'square', 0.05, undefined, 0.15);
  },
  pickup() {
    tone(880, 0.1, 'triangle', 0.15, 1320);
  },
  victory() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.18, undefined, i * 0.16));
    this.gong();
  },
  defeat() {
    [392, 349, 311, 262].forEach((f, i) => tone(f, 0.45, 'triangle', 0.16, undefined, i * 0.25));
  },
};

/** 轻量锣鼓点背景：五声音阶琵琶拨弦 + 小鼓 */
export function startBgm() {
  if (bgmTimer !== null) return;
  const scale = [392, 440, 523, 587, 659, 784];
  let step = 0;
  bgmTimer = window.setInterval(() => {
    if (muted) return;
    if (step % 8 === 0) tone(98, 0.3, 'sine', 0.12, 60);
    if (step % 4 === 2) noise(0.04, 0.05, 'highpass', 4000);
    if (Math.random() < 0.55) tone(scale[Math.floor(Math.random() * scale.length)], 0.35, 'triangle', 0.035);
    step++;
  }, 260);
}

export function stopBgm() {
  if (bgmTimer !== null) window.clearInterval(bgmTimer);
  bgmTimer = null;
}
