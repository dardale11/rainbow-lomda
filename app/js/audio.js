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
  coin() { if (can()) { tone({ f: midi(88), dur: 0.12, type: 'square', vol: 0.06, filter: 4000 }); tone({ f: midi(95), t: 0.08, dur: 0.35, type: 'square', vol: 0.06, filter: 4000 }); } },
  spring() { if (can()) tone({ f: 200, dur: 0.35, type: 'triangle', vol: 0.2, slide: 4 }); },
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

// ---- Background music: slow, soft generative piece. In game 3 every completed color adds an instrument
// (layers 0..7), so a full rainbow = the full song.
const CHORDS = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]]; // Cmaj7 Am7 Fmaj7 G6
const PENTA = [72, 74, 76, 79, 81, 84];
let bar = 0, layers = 0;
export function setMusicLayers(n) { layers = n; }

let noiseBuf = null;
function noise(t, dur, vol, hp = 6000) {
  if (!ctx) return;
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = ctx.createGain(); const t0 = ctx.currentTime + t;
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(musicBus); src.start(t0); src.stop(t0 + dur + 0.02);
}

function playBar() {
  if (!ctx) return;
  const chord = CHORDS[bar % CHORDS.length];
  const BAR = 4.0, BEAT = BAR / 8;
  chord.forEach(n => tone({ f: midi(n - 12), dur: BAR + 0.6, type: 'sine', vol: 0.05, attack: 1.2, bus: musicBus }));
  tone({ f: midi(chord[0] - 24), dur: BAR, type: 'sine', vol: 0.06, attack: 0.4, bus: musicBus });
  const notes = 3 + Math.floor(Math.random() * 3);
  for (let k = 0; k < notes; k++) {
    const n = PENTA[Math.floor(Math.random() * PENTA.length)];
    tone({ f: midi(n), t: (k * BAR) / notes + Math.random() * 0.2, dur: 1.4, type: 'triangle', vol: 0.035, bus: musicBus, filter: 2500 });
  }
  // 1: walking bass
  if (layers >= 1) [0, 2, 4, 6].forEach((b, i) => tone({ f: midi(chord[i % 2 ? 2 : 0] - 24), t: b * BEAT, dur: BEAT * 1.6, type: 'triangle', vol: 0.09, bus: musicBus, filter: 600 }));
  // 2: soft kick
  if (layers >= 2) [0, 4].forEach(b => tone({ f: 110, t: b * BEAT, dur: 0.25, type: 'sine', vol: 0.18, slide: 0.35, bus: musicBus }));
  // 3: arpeggio
  if (layers >= 3) [...Array(8)].forEach((_, i) => tone({ f: midi(chord[i % 4] + 12), t: i * BEAT, dur: 0.3, type: 'triangle', vol: 0.03, bus: musicBus, filter: 3000 }));
  // 4: hi-hat
  if (layers >= 4) [...Array(8)].forEach((_, i) => noise(i * BEAT + BEAT / 2, 0.05, 0.03));
  // 5: melody
  if (layers >= 5) [0, 3, 5, 6].forEach((b, i) => tone({ f: midi(chord[(i + bar) % 4] + 24), t: b * BEAT, dur: 0.5, type: 'sine', vol: 0.045, bus: musicBus }));
  // 6: snare
  if (layers >= 6) [2, 6].forEach(b => noise(b * BEAT, 0.14, 0.06, 1500));
  // 7: sparkle counter-melody
  if (layers >= 7) [1, 2, 5, 7].forEach((b, i) => tone({ f: midi(PENTA[(i * 2 + bar) % PENTA.length] + 12), t: b * BEAT, dur: 0.35, type: 'triangle', vol: 0.03, bus: musicBus }));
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
