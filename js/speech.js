// Narration. Plays pre-recorded neural-voice clips (app/audio, made by tools/gen-voice.py) and highlights each
// word as it is spoken. Falls back to the browser's own Hebrew voice for any sentence without a recording.
import { duck } from './audio.js';

export const narration = { on: true };
let voice = null, index = {}, current = null, fallbackDone = null;

fetch('audio/index.json').then(r => r.json()).then(j => { index = j; }).catch(() => {});

function pickVoice() {
  const vs = speechSynthesis.getVoices();
  voice = vs.find(v => /he|iw/i.test(v.lang) && /google/i.test(v.name)) || vs.find(v => /^(he|iw)/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

export const hasVoice = () => true;

// FNV-1a over UTF-8, same as tools/gen-voice.py
function key(text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
const plain = t => t.replace(/[*⟦⟧]/g, '');
const norm = w => w.replace(/[^֐-׿a-zA-Z0-9]/g, '');

// Render text into word spans so we can highlight while speaking.
export function wordify(el, text) {
  el.innerHTML = '';
  const words = [];
  let pos = 0, bold = false;
  // ⟦formula⟧ chunks stay whole and left-to-right
  text.split(/(⟦[^⟧]*⟧|\s+)/).forEach(part => {
    if (!part) return;
    if (part.startsWith('⟦')) {
      const f = part.slice(1, -1);
      const b = document.createElement('bdi'); b.dir = 'ltr'; b.className = 'fx'; b.textContent = f;
      el.append(b); pos += f.length; return;
    }
    if (!part) return;
    if (/^\s+$/.test(part)) { el.append(part); pos += part.length; return; }
    if (part.startsWith('*')) bold = true;
    const isBold = bold;
    if (part.replace(/^\*/, '').includes('*')) bold = false;
    const clean = part.replace(/\*/g, '');
    const s = document.createElement(isBold ? 'b' : 'span');
    s.textContent = clean;
    s.className = 'w';
    words.push({ el: s, start: pos, n: norm(clean) });
    el.append(s);
    pos += clean.length;
  });
  return words;
}

// match each recorded word boundary to a word span, in order
function mapBoundaries(bounds, words) {
  const map = [];
  let j = 0;
  for (const [, w] of bounds) {
    const n = norm(w);
    let k = j;
    while (k < words.length && n && !words[k].n.includes(n) && !n.includes(words[k].n)) k++;
    if (k < words.length) { map.push(k); j = k; } else map.push(Math.min(j, words.length - 1));
  }
  return map;
}

export function speak(text, words = [], onEnd) {
  stop();
  if (!narration.on) { onEnd && onEnd(); return; }
  const t = plain(text);
  const rec = index[key(t)];
  if (rec) {
    const a = new Audio(`audio/${key(t)}.mp3`);
    current = a;
    const map = mapBoundaries(rec.words, words);
    const clear = () => words.forEach(w => w.el.classList.remove('hl'));
    a.ontimeupdate = () => {
      const ms = a.currentTime * 1000;
      let i = -1;
      for (let k = 0; k < rec.words.length; k++) if (rec.words[k][0] <= ms) i = k;
      words.forEach((w, k) => w.el.classList.toggle('hl', i >= 0 && k === map[i]));
    };
    a.onended = a.onerror = () => { if (current === a) current = null; duck(false); clear(); onEnd && onEnd(); };
    duck(true);
    a.play().catch(() => { duck(false); clear(); });
    return;
  }
  if (!('speechSynthesis' in window)) { onEnd && onEnd(); return; }
  const u = new SpeechSynthesisUtterance(t);
  u.lang = 'he-IL';
  if (voice) u.voice = voice;
  u.rate = 0.92;
  u.onstart = () => duck(true);
  u.onboundary = e => {
    if (e.name && e.name !== 'word') return;
    let cur = null;
    for (const w of words) if (w.start <= e.charIndex) cur = w;
    words.forEach(w => w.el.classList.toggle('hl', w === cur));
  };
  u.onend = u.onerror = () => { duck(false); words.forEach(w => w.el.classList.remove('hl')); onEnd && onEnd(); };
  speechSynthesis.speak(u);
}

export function stop() {
  if (current) { current.pause(); current.onended = null; current = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  duck(false);
}
