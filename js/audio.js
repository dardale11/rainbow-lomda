// All sound is synthesized with WebAudio: no audio files, nothing to license.
let ctx, master, musicBus, sfxBus, musicTimer = null;
export const settings = { music: true, sfx: true };

function ensure() {
  if (ctx) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.0; musicBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
  return ctx;
}

export function unlock() {
  ensure();
  if (ctx.state === 'suspended') ctx.resume();
}

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

function tone({ f, t = 0, dur = 0.2, type = 'sine', vol = 0.3, bus = sfxBus, attack = 0.005, slide = 0, filter = 0 }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + t;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node = o;
  if (filter) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = filter; o.connect(lp); node = lp; }
  node.connect(g); g.connect(bus);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

const can = () => ctx && settings.sfx;

export const sfx = {
  tap() { if (can()) tone({ f: 880, dur: 0.06, type: 'triangle', vol: 0.18 }); },
  rotate() { if (can()) { tone({ f: 520, dur: 0.09, type: 'triangle', vol: 0.2, slide: 1.5 }); } },
  slide() { if (can()) tone({ f: 300, dur: 0.18, type: 'sine', vol: 0.12, slide: 2.2 }); },
  bonk() { if (can()) tone({ f: 180, dur: 0.18, type: 'sine', vol: 0.25, slide: 0.6 }); },
  shake() { if (can()) { tone({ f: 330, dur: 0.08, type: 'triangle', vol: 0.12 }); tone({ f: 300, t: 0.09, dur: 0.08, type: 'triangle', vol: 0.12 }); } },
  // one note per color; a streak adds a little sparkle that climbs higher
  ding(i = 0, streak = 0) {
    if (!can()) return;
    const n = [72, 74, 76, 79, 81, 84, 86][i % 7];
    tone({ f: midi(n), dur: 0.5, type: 'sine', vol: 0.22 });
    tone({ f: midi(n + 12), dur: 0.3, type: 'sine', vol: 0.06 });
    if (streak > 1) tone({ f: midi(84 + Math.min(streak, 12)), t: 0.06, dur: 0.18, type: 'triangle', vol: 0.05 });
  },
  combo() { if (can()) [79, 83, 86, 91].forEach((n, k) => tone({ f: midi(n), t: 0.25 + k * 0.06, dur: 0.35, type: 'triangle', vol: 0.12 })); },
  pop() { if (can()) tone({ f: 600, dur: 0.12, type: 'sine', vol: 0.15, slide: 2.5 }); },
  success() {
    if (!can()) return;
    [72, 76, 79, 84].forEach((n, i) => tone({ f: midi(n), t: i * 0.09, dur: 0.45, type: 'triangle', vol: 0.18 }));
    tone({ f: midi(88), t: 0.36, dur: 0.8, type: 'sine', vol: 0.12 });
  },
  win() {
    if (!can()) return;
    const seq = [72, 74, 76, 79, 81, 84, 86, 88];
    seq.forEach((n, i) => tone({ f: midi(n), t: i * 0.08, dur: 0.6, type: 'triangle', vol: 0.15 }));
    [60, 64, 67, 72].forEach(n => tone({ f: midi(n), t: 0.7, dur: 1.6, type: 'sine', vol: 0.1, attack: 0.05 }));
  },
  locked() { if (can()) { tone({ f: 220, dur: 0.1, type: 'square', vol: 0.05, filter: 900 }); tone({ f: 200, t: 0.12, dur: 0.1, type: 'square', vol: 0.05, filter: 900 }); } },
};

// ---- Background music: slow, soft generative piece (pad chords + sparse pentatonic bells) ----
const CHORDS = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]]; // Cmaj7 Am7 Fmaj7 G6
const PENTA = [72, 74, 76, 79, 81, 84];
let bar = 0;

function playBar() {
  if (!ctx) return;
  const chord = CHORDS[bar % CHORDS.length];
  const BAR = 4.0;
  chord.forEach((n, i) => tone({ f: midi(n - 12), dur: BAR + 0.6, type: 'sine', vol: 0.05, attack: 1.2, bus: musicBus }));
  tone({ f: midi(chord[0] - 24), dur: BAR, type: 'sine', vol: 0.06, attack: 0.4, bus: musicBus });
  const notes = 3 + Math.floor(Math.random() * 3);
  for (let k = 0; k < notes; k++) {
    const n = PENTA[Math.floor(Math.random() * PENTA.length)];
    tone({ f: midi(n), t: (k * BAR) / notes + Math.random() * 0.2, dur: 1.4, type: 'triangle', vol: 0.035, bus: musicBus, filter: 2500 });
  }
  bar++;
}

export function startMusic() {
  ensure();
  if (musicTimer || !settings.music) return;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
  playBar();
  musicTimer = setInterval(playBar, 4000);
}

export function stopMusic() {
  if (!ctx) return;
  musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
  clearInterval(musicTimer); musicTimer = null;
}

// Lower the music while the narrator talks.
export function duck(on) {
  if (!ctx || !musicTimer) return;
  musicBus.gain.setTargetAtTime(on ? 0.35 : 1, ctx.currentTime, 0.3);
}
