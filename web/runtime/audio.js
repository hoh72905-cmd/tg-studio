// Âm thanh tổng hợp bằng Web Audio: hiệu ứng (chém, trúng đòn, nhặt đồ...) và nhạc nền tự sinh theo vùng đất.
// Không cần file âm thanh nào.

import { project } from './project.js';

let ctx = null;
let master;
let sfxBus;
let musicBus;
let noiseBuffer;
const settings = { sfx: 0.7, music: 0.35 };

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.connect(ctx.destination);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = settings.sfx;
  sfxBus.connect(master);
  musicBus = ctx.createGain();
  musicBus.gain.value = settings.music;
  musicBus.connect(master);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  setTimeout(() => loadSamples(), 0);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

export function setVolumes({ sfx, music }) {
  if (sfx !== undefined) settings.sfx = sfx;
  if (music !== undefined) settings.music = music;
  if (!ctx) return;
  sfxBus.gain.setTargetAtTime(settings.sfx, ctx.currentTime, 0.05);
  musicBus.gain.setTargetAtTime(settings.music, ctx.currentTime, 0.05);
}

function env(gainNode, t, attack, decay, peak) {
  gainNode.gain.setValueAtTime(0.0001, t);
  gainNode.gain.exponentialRampToValueAtTime(peak, t + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone({ type = 'square', freq = 440, to = null, dur = 0.12, vol = 0.2, delay = 0, bus = sfxBus }) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  env(g, t, 0.005, dur, vol);
  osc.connect(g).connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise({ dur = 0.15, vol = 0.25, filter = 'bandpass', freq = 1200, to = null, q = 1, delay = 0 }) {
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t, 0.004, dur, vol);
  src.connect(f).connect(g).connect(sfxBus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

const SOUNDS = {
  swing: () => noise({ dur: 0.12, vol: 0.18, freq: 2400, to: 700, q: 2 }),
  heavy: () => {
    noise({ dur: 0.22, vol: 0.25, freq: 900, to: 250, q: 1.5 });
    tone({ type: 'sawtooth', freq: 110, to: 60, dur: 0.18, vol: 0.12 });
  },
  hit: () => {
    tone({ type: 'square', freq: 180, to: 70, dur: 0.09, vol: 0.18 });
    noise({ dur: 0.07, vol: 0.2, freq: 3000, filter: 'highpass' });
  },
  crit: () => {
    tone({ type: 'square', freq: 520, to: 260, dur: 0.1, vol: 0.14 });
    tone({ type: 'square', freq: 220, to: 80, dur: 0.12, vol: 0.18, delay: 0.02 });
  },
  clank: () => {
    tone({ type: 'triangle', freq: 1500, to: 1200, dur: 0.12, vol: 0.12 });
    tone({ type: 'square', freq: 2300, to: 1900, dur: 0.06, vol: 0.06 });
  },
  hurt: () => {
    tone({ type: 'sawtooth', freq: 300, to: 90, dur: 0.22, vol: 0.2 });
    noise({ dur: 0.12, vol: 0.18, freq: 800 });
  },
  jump: () => tone({ type: 'square', freq: 260, to: 520, dur: 0.08, vol: 0.08 }),
  // âm thanh cho kỹ năng tự tạo (Xưởng kỹ năng)
  zap: () => {
    tone({ type: 'sawtooth', freq: 1800, to: 200, dur: 0.16, vol: 0.12 });
    noise({ dur: 0.14, vol: 0.18, freq: 5000, filter: 'highpass' });
  },
  whoosh: () => noise({ dur: 0.28, vol: 0.2, freq: 600, to: 2600, q: 0.8 }),
  fire: () => {
    noise({ dur: 0.35, vol: 0.22, freq: 900, to: 300, q: 0.7 });
    tone({ type: 'sawtooth', freq: 90, to: 60, dur: 0.3, vol: 0.06 });
  },
  ice: () => {
    tone({ type: 'triangle', freq: 2200, to: 2600, dur: 0.12, vol: 0.1 });
    tone({ type: 'triangle', freq: 3100, to: 2800, dur: 0.16, vol: 0.07, delay: 0.05 });
  },
  laser: () => tone({ type: 'square', freq: 1400, to: 300, dur: 0.22, vol: 0.09 }),
  charge: () => tone({ type: 'sine', freq: 200, to: 900, dur: 0.35, vol: 0.12 }),
  roll: () => noise({ dur: 0.18, vol: 0.12, freq: 600, to: 1800, q: 0.8 }),
  coin: () => {
    tone({ type: 'square', freq: 988, dur: 0.05, vol: 0.08 });
    tone({ type: 'square', freq: 1319, dur: 0.08, vol: 0.08, delay: 0.05 });
  },
  ash: () => tone({ type: 'sine', freq: 660, to: 1320, dur: 0.14, vol: 0.12 }),
  arrow: () => noise({ dur: 0.1, vol: 0.12, freq: 3500, to: 1500, q: 3 }),
  shoot: () => tone({ type: 'triangle', freq: 700, to: 300, dur: 0.1, vol: 0.12 }),
  explode: () => {
    noise({ dur: 0.5, vol: 0.35, freq: 600, to: 80, filter: 'lowpass' });
    tone({ type: 'sine', freq: 90, to: 35, dur: 0.4, vol: 0.3 });
  },
  die: () => {
    noise({ dur: 0.3, vol: 0.2, freq: 1200, to: 200 });
    tone({ type: 'square', freq: 240, to: 50, dur: 0.3, vol: 0.12 });
  },
  pickup: () => {
    [523, 659, 784].forEach((f, i) => tone({ type: 'square', freq: f, dur: 0.07, vol: 0.09, delay: i * 0.06 }));
  },
  chest: () => {
    tone({ type: 'triangle', freq: 330, to: 660, dur: 0.2, vol: 0.14 });
    [784, 988, 1175].forEach((f, i) => tone({ type: 'square', freq: f, dur: 0.06, vol: 0.06, delay: 0.15 + i * 0.05 }));
  },
  heal: () => [392, 523, 659, 784].forEach((f, i) => tone({ type: 'sine', freq: f, dur: 0.18, vol: 0.12, delay: i * 0.07 })),
  door: () => {
    tone({ type: 'sawtooth', freq: 80, to: 160, dur: 0.6, vol: 0.12 });
    noise({ dur: 0.5, vol: 0.08, freq: 300 });
  },
  warn: () => tone({ type: 'square', freq: 880, dur: 0.05, vol: 0.05 }),
  roar: () => {
    tone({ type: 'sawtooth', freq: 140, to: 55, dur: 0.9, vol: 0.25 });
    noise({ dur: 0.8, vol: 0.2, freq: 400, to: 150, filter: 'lowpass' });
  },
  select: () => tone({ type: 'square', freq: 660, dur: 0.05, vol: 0.06 }),
  crate: () => noise({ dur: 0.15, vol: 0.2, freq: 900 }),
  magic: () => tone({ type: 'sine', freq: 500, to: 1500, dur: 0.25, vol: 0.12 }),
};

// Âm thanh thật (CC0, xem assets/CREDITS.md). Có file thì phát file, không thì dùng âm tổng hợp ở trên.
const SAMPLE_FILES = { swing: 0.4, hit: 0.35, die: 0.7, explode: 1.2, coin: 0.5, chest: 1, arrow: 0.6, pickup: 0.7, door: 1.4, roar: 1.3, crate: 0.6, heavy: 0.7, jump: 0.35, magic: 0.8 };
const samples = {};
const customs = {}; // âm thanh người dùng nhập vào (tab Tài nguyên), thay âm cùng tên
let samplesRequested = false;

/** Tên các âm thanh trong game, để trình biên tập cho chọn âm cần thay. */
export const SOUND_NAMES = {
  swing: 'Vung vũ khí', heavy: 'Đòn nặng', hit: 'Đánh trúng', crit: 'Chí mạng', hurt: 'Nhân vật bị đánh', die: 'Kẻ địch chết',
  jump: 'Nhảy', roll: 'Lăn / lướt', coin: 'Nhặt vàng', ash: 'Nhặt Tro', pickup: 'Nhặt vật phẩm', chest: 'Mở rương', crate: 'Vỡ thùng',
  arrow: 'Bắn tên / dao', shoot: 'Kẻ địch bắn', explode: 'Nổ', heal: 'Uống bình máu', door: 'Qua cổng', roar: 'Trùm gầm', magic: 'Phép thuật',
  clank: 'Đỡ đòn (khiên)', warn: 'Báo hiệu đòn đánh', select: 'Chọn trong menu',
  zap: 'Sét / điện', whoosh: 'Gió / kiếm khí', fire: 'Lửa cháy', ice: 'Băng', laser: 'Tia laze', charge: 'Tụ lực',
};

export function loadSamples(base = 'assets/sfx/') {
  if (!ctx || samplesRequested) return;
  samplesRequested = true;
  for (const name of Object.keys(SAMPLE_FILES)) {
    fetch(`${base}${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => (samples[name] = buffer))
      .catch(() => {});
  }
  for (const [id, a] of Object.entries(project().assets ?? {})) {
    if (a.kind !== 'sound') continue;
    fetch(a.src)
      .then((r) => r.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        customs[`asset:${id}`] = { buffer, volume: a.volume ?? 1 }; // sfx('asset:<mã>') phát đúng âm này (kỹ năng tự tạo)
        if (a.replaces) customs[a.replaces] = customs[`asset:${id}`];
      })
      .catch((err) => console.error(`Không đọc được âm thanh ${a.name}`, err));
  }
}

function playSample(name) {
  const custom = customs[name];
  const buffer = custom?.buffer ?? samples[name];
  if (!buffer) return false;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = 0.94 + Math.random() * 0.12; // đổi cao độ nhẹ để không bị lặp
  const g = ctx.createGain();
  const dur = custom ? Math.min(4, buffer.duration) : Math.min(SAMPLE_FILES[name], buffer.duration);
  const vol = custom ? 0.6 * custom.volume : 0.55;
  if (custom) src.playbackRate.value = 1;
  g.gain.setValueAtTime(vol, t);
  g.gain.setValueAtTime(vol, t + dur * 0.85);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(g).connect(sfxBus);
  src.start(t);
  src.stop(t + dur + 0.02);
  return true;
}

export function sfx(name) {
  if (!ctx || ctx.state !== 'running' || settings.sfx <= 0) return;
  if (!playSample(name)) SOUNDS[name]?.();
}

// ---------------------------------------------------------------- nhạc nền tự sinh
const MODES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
};
let musicTimer = null;
let step = 0;
let nextTime = 0;
let theme = null;
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

function scheduleStep(t) {
  const scale = MODES[theme.mode];
  const deg = (i) => theme.root + scale[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7);
  const bar = Math.floor(step / 16) % 4;
  const chord = [0, 5, 3, 4][bar];
  const s = step % 16;
  const beat = 60 / theme.bpm / 4;
  if (s % 8 === 0) playNote(midi(deg(chord) - 12), t, beat * 7, 'triangle', 0.16);
  if (s % 2 === 0) {
    const arp = [0, 2, 4, 7, 4, 2, 0, 2][(s / 2) % 8];
    playNote(midi(deg(chord + arp) + 12), t, beat * 1.6, 'square', 0.035);
  }
  if (s % 4 === 2) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = ctx.createGain();
    env(g, t, 0.002, 0.04, 0.05);
    src.connect(f).connect(g).connect(musicBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.08);
  }
}

function playNote(freq, t, dur, type, vol) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(musicBus);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function playMusic(next) {
  if (!ctx) return;
  theme = { bpm: 96, ...next };
  if (musicTimer) return;
  step = 0;
  nextTime = ctx.currentTime + 0.1;
  musicTimer = setInterval(() => {
    if (!theme || ctx.state !== 'running') return;
    const beat = 60 / theme.bpm / 4;
    while (nextTime < ctx.currentTime + 0.25) {
      scheduleStep(nextTime);
      nextTime += beat;
      step++;
    }
  }, 60);
}

export function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = null;
  theme = null;
}
