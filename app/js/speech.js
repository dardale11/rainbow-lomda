// Narration with the browser's Hebrew voice. Highlights the spoken word when the browser reports word boundaries.
import { duck } from './audio.js';

export const narration = { on: true };
let voice = null;

function pickVoice() {
  const vs = speechSynthesis.getVoices();
  voice = vs.find(v => /he|iw/i.test(v.lang) && /google/i.test(v.name)) || vs.find(v => /^(he|iw)/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

export const hasVoice = () => 'speechSynthesis' in window && !!voice;

// Render text into word spans so we can highlight while speaking.
export function wordify(el, text) {
  el.innerHTML = '';
  const words = [];
  let pos = 0, bold = false;
  text.split(/(\s+)/).forEach(part => {
    if (!part) return;
    if (/^\s+$/.test(part)) { el.append(part); pos += part.length; return; }
    const startsB = part.startsWith('*');
    if (startsB) bold = true;
    const isBold = bold;
    if (part.replace(/^\*/, '').includes('*')) bold = false;
    const clean = part.replace(/\*/g, '');
    const s = document.createElement(isBold ? 'b' : 'span');
    s.textContent = clean;
    s.className = 'w';
    words.push({ el: s, start: pos });
    el.append(s);
    pos += clean.length;
  });
  return words;
}

const plain = t => t.replace(/\*/g, '');

export function speak(text, words = [], onEnd) {
  stop();
  if (!narration.on || !('speechSynthesis' in window)) { onEnd && onEnd(); return; }
  const u = new SpeechSynthesisUtterance(plain(text));
  u.lang = 'he-IL';
  if (voice) u.voice = voice;
  u.rate = 0.92;
  u.pitch = 1.05;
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
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  duck(false);
}
