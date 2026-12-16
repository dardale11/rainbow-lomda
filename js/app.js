import { STAGES, TIER_NAMES } from './content.js';
import { ART } from './art.js';
import { G1, G2 } from './levels.js';
import { mountBoard } from './board.js';
import { mountGame3, G3_LEVELS } from './game3.js';
import { COLORS, COLOR_NAMES } from './optics.js';
import { sfx, unlock, startMusic, stopMusic, settings as audioSettings } from './audio.js';
import { speak, stop as stopSpeech, wordify, narration, hasVoice } from './speech.js';

const $ = id => document.getElementById(id);
const LEVELS = { g1: G1, g2: G2, g3: G3_LEVELS };

// ---------- persistent state ----------
const KEY = 'rainbow-lomda-v1';
const def = () => ({ done: { g1: [], g2: [], g3: [] }, seen: {}, set: { music: true, sfx: true, narr: true, deep: true, speed: 1 } });
let S;
try { S = Object.assign(def(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = def(); }
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
function applySettings() {
  audioSettings.sfx = S.set.sfx;
  audioSettings.music = S.set.music;
  narration.on = S.set.narr;
  $('slDeep').classList.toggle('hidden', !S.set.deep);
  if (S.set.music) startMusic(); else stopMusic();
}
const stageDone = i => LEVELS[STAGES[i].game].every((_, k) => S.done[STAGES[i].game][k]);
const stageOpen = i => i === 0 || stageDone(i - 1);

// ---------- screens ----------
let current = 'start', game = null;
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  current = id;
}
function toast(txt, ms = 1300) {
  const t = $('toast'); t.textContent = txt; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms);
}
const NS = 'http://www.w3.org/2000/svg';
const bowSVG = (cx, cy, r0, w, frac = [1, 1, 1, 1, 1, 1, 1], op = 1) => COLORS.map((c, i) => {
  const r = r0 - i * w;
  return `<path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}" stroke="${c}" stroke-width="${w - 1}" fill="none" opacity="${op}" pathLength="1" stroke-dasharray="${frac[i]} 1"/>`;
}).join('');

// ---------- start ----------
$('startBow').innerHTML = bowSVG(150, 155, 140, 15);
$('startBtn').onclick = () => {
  unlock(); applySettings(); sfx.tap();
  speak('בוא נגלה איך נוצרת קשת בענן!');
  openMap();
};

// ---------- map ----------
const NODES = [{ x: 150, y: 548 }, { x: 205, y: 395 }, { x: 125, y: 235 }];
function openMap() {
  stopGame();
  show('map');
  const done = STAGES.map((_, i) => stageDone(i));
  const curStage = done.findIndex(d => !d);
  $('mapProg').innerHTML = '🌈 <span class="lvl">' + STAGES.map((_, i) => `<i class="${done[i] ? 'on' : ''}"></i>`).join('') + '</span>';
  const svg = $('mapSvg');
  // bow fills a third per finished stage
  const pieces = done.filter(Boolean).length;
  let h = `<text x="150" y="108" text-anchor="middle" font-size="34" font-weight="800" fill="#fff" stroke="#1f2a44" stroke-width="1.4" paint-order="stroke">איך נוצרת קשת?</text>`;
  h += bowSVG(150, 345, 125, 8, COLORS.map(() => 1), 0.18);
  if (pieces) h += bowSVG(150, 345, 125, 8, COLORS.map(() => pieces / 3), 0.85);
  h += `<path d="M150 548 C 70 515, 90 450, 205 395" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="2 15" stroke-linecap="round" opacity="${stageOpen(1) ? 1 : .45}"/>`;
  h += `<path d="M205 395 C 270 330, 140 300, 125 235" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="2 15" stroke-linecap="round" opacity="${stageOpen(2) ? 1 : .45}"/>`;
  STAGES.forEach((st, i) => {
    const { x, y } = NODES[i];
    const open = stageOpen(i);
    const n = LEVELS[st.game].length;
    const dots = [...Array(n)].map((_, k) => `<circle cx="${x + (k - (n - 1) / 2) * 15}" cy="${y + 62}" r="5.5" fill="${S.done[st.game][k] ? '#1f2a44' : '#fff'}" stroke="#1f2a44" stroke-width="1.6"/>`).join('');
    h += `<g class="node ${open ? '' : 'locked'}" data-i="${i}">
      ${i === curStage ? `<circle cx="${x}" cy="${y}" r="52" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="5 7"/>` : ''}
      <circle class="disc" cx="${x}" cy="${y}" r="42" fill="${open ? st.color : '#b9c2d3'}" stroke="#fff" stroke-width="5"/>
      <text x="${x}" y="${y + 12}" text-anchor="middle" font-size="34" opacity="${open ? 1 : .35}">${st.icon}</text>
      ${open ? '' : `<circle cx="${x + 30}" cy="${y - 28}" r="17" fill="#fff"/><text x="${x + 30}" y="${y - 21}" text-anchor="middle" font-size="18">🔒</text>`}
      <text x="${x}" y="${y - 52}" text-anchor="middle" font-size="16" font-weight="700" fill="#1f2a44">${st.name}</text>
      ${dots}
      <circle cx="${x}" cy="${y}" r="56" fill="transparent"/>
    </g>`;
    if (i === curStage && open) h += `<text x="${x - 48}" y="${y + 34}" font-size="34" class="tapHand">👆</text>`;
  });
  svg.innerHTML = h;
  svg.querySelectorAll('.node').forEach(g => g.addEventListener('click', () => {
    const i = +g.dataset.i;
    if (!stageOpen(i)) {
      sfx.locked(); speak(STAGES[i].locked);
      g.classList.remove('nodeShake'); void g.getBBox(); g.classList.add('nodeShake');
      return;
    }
    sfx.tap(); openSlides(i);
  }));
}

// parent gate: hold the gear for 2.5s
(() => {
  const gear = $('gear'); let t;
  const cancel = () => { gear.classList.remove('holding'); clearTimeout(t); };
  gear.addEventListener('pointerdown', e => { e.preventDefault(); gear.classList.add('holding'); t = setTimeout(() => { cancel(); openParents(); }, 2500); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => gear.addEventListener(ev, cancel));
  gear.addEventListener('click', () => { if (!$('parents').classList.contains('open')) toast('להורים: להחזיק לחוץ'); });
})();

function openParents() {
  stopSpeech();
  $('setMusic').checked = S.set.music; $('setSfx').checked = S.set.sfx; $('setNarr').checked = S.set.narr; $('setDeep').checked = S.set.deep;
  $('setSpeed').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === S.set.speed));
  $('voiceNote').textContent = hasVoice() ? '' : 'לא נמצא קול עברי בדפדפן הזה. ההקראה תעבוד בדפדפן עם קול עברי (למשל Chrome באנדרואיד, Safari באייפון).';
  $('parents').classList.add('open');
}
['setMusic', 'setSfx', 'setNarr', 'setDeep'].forEach(id => $(id).onchange = () => {
  S.set = { ...S.set, music: $('setMusic').checked, sfx: $('setSfx').checked, narr: $('setNarr').checked, deep: $('setDeep').checked };
  save(); applySettings();
});
$('setSpeed').onclick = e => { const v = e.target.dataset.v; if (!v) return; S.set.speed = +v; save(); openParents(); };
let resetArm = 0;
$('setReset').onclick = () => {
  if (Date.now() - resetArm < 1500) { S.done = { g1: [], g2: [], g3: [] }; S.seen = {}; save(); toast('ההתקדמות אופסה'); openMap(); }
  else { resetArm = Date.now(); toast('לחיצה נוספת לאיפוס'); }
};
$('setClose').onclick = () => { $('parents').classList.remove('open'); };

// ---------- slides ----------
let SL = { stage: 0, i: 0, tier: 0 };
function openSlides(stage) {
  SL = { stage, i: 0, tier: 0 };
  show('slides');
  renderSlide();
}
function renderSlide() {
  const st = STAGES[SL.stage], sl = st.slides[SL.i];
  $('slTier').textContent = `${st.icon} ${st.name}`;
  $('slArt').innerHTML = ART[sl.art]();
  const words = wordify($('slTxt'), sl.t);
  $('slDots').innerHTML = st.slides.map((_, k) => `<i class="${k === SL.i ? 'on' : k < SL.i ? 'done' : ''}"></i>`).join('');
  $('slPrev').disabled = SL.i === 0;
  const last = SL.i === st.slides.length - 1;
  $('slNext').classList.toggle('play', last);
  $('slNext').textContent = last ? '▶ בוא נשחק' : '→';
  closeSheet();
  setTimeout(() => current === 'slides' && speak(sl.t, words), 250);
  $('slSay').onclick = () => speak(sl.t, words);
}
$('slNext').onclick = () => {
  const st = STAGES[SL.stage];
  sfx.slide();
  if (SL.i < st.slides.length - 1) { SL.i++; renderSlide(); }
  else { stopSpeech(); S.seen[st.id] = true; save(); startStageGame(SL.stage); }
};
$('slPrev').onclick = () => { if (SL.i > 0) { sfx.slide(); SL.i--; renderSlide(); } };
// swipe between slides: swipe left = next (the next button is on the right)
(() => {
  let x0 = null;
  const art = document.querySelector('#slides');
  art.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  art.addEventListener('touchend', e => {
    if (x0 == null || $('sheet').classList.contains('open')) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (dx < -60) $('slNext').click(); else if (dx > 60 && SL.i > 0) $('slPrev').click();
  });
})();

function openSheet(tier) {
  SL.tier = tier;
  const sl = STAGES[SL.stage].slides[SL.i];
  const txt = tier === 1 ? sl.d2 : sl.d3;
  $('shTitle').textContent = `רמה ${tier + 1} · ${TIER_NAMES[tier]}`;
  $('shLvl').innerHTML = [0, 1, 2].map(k => `<i class="${k <= tier ? 'on' : ''}"></i>`).join('');
  const words = wordify($('shTxt'), txt);
  $('shDeeper').classList.toggle('hidden', tier >= 2);
  $('sheet').classList.add('open'); $('slides').classList.add('sheetopen');
  speak(txt, words);
  $('shSay').onclick = () => speak(txt, words);
}
function closeSheet() { $('sheet').classList.remove('open'); $('slides').classList.remove('sheetopen'); }
$('slDeep').onclick = () => { sfx.tap(); openSheet(1); };
$('shDeeper').onclick = () => { sfx.tap(); openSheet(2); };
$('shClose').onclick = () => { stopSpeech(); closeSheet(); };

// ---------- games ----------
let G = { stage: 0, level: 0 };
function stopGame() { if (game) { game.destroy(); game = null; } stopSpeech(); }

function startStageGame(stage) {
  const key = STAGES[stage].game;
  const first = LEVELS[key].findIndex((_, k) => !S.done[key][k]);
  startLevel(stage, first < 0 ? 0 : first);
}

function levelPill(key, level) {
  const n = LEVELS[key].length;
  return `${STAGES[G.stage].icon} <span class="lvl">${[...Array(n)].map((_, k) => `<i class="${k === level ? 'cur' : S.done[key][k] ? 'on' : ''}"></i>`).join('')}</span>`;
}

function startLevel(stage, level) {
  stopGame();
  G = { stage, level };
  const key = STAGES[stage].game;
  if (key === 'g3') {
    show('g3');
    $('g3Level').innerHTML = levelPill(key, level);
    game = mountGame3($('g3Host'), $('g3Mini'), level, S.set.speed, {
      onSolved: () => levelDone(),
      onFail: () => {
        toast('ננסה שוב! 💪', 1500); speak('אופס, נגמרו הלבבות. ננסה שוב!');
        setTimeout(() => current === 'g3' && startLevel(G.stage, G.level), 1700);
      },
      onTarget: (c, first) => {
        const name = COLOR_NAMES[c];
        if (first && level === 0) speak(`גע למעלה כדי לקפוץ, ולמטה כדי להתכופף. כשהטיפה מנצנצת, קפוץ ותפוס את הצבע ${name}.`);
        else if (first) speak(`תפוס ${name}! זהירות מהמכשולים.`);
        else speak(`עכשיו ${name}!`);
      },
    });
    return;
  }
  show('game');
  $('gLevel').innerHTML = levelPill(key, level);
  $('gNext').classList.add('hidden');
  $('gRestart').classList.remove('hidden');
  const lv = LEVELS[key][level];
  game = mountBoard($('boardHost'), lv, { onSolved: () => levelDone() });
  if (key === 'g1') speak(level === 0 ? 'גע במראה כדי לסובב אותה, ושלח את האור אל הצמח.' : 'תביא את האור אל הצמח.');
  else {
    const c = lv.targets[0].c;
    const the = ['האדום', 'הכתום', 'הצהוב', 'הירוק', 'הכחול', 'הכחול-כהה', 'הסגול'][c];
    const plain = ['אדום', 'כתום', 'צהוב', 'ירוק', 'כחול', 'כחול-כהה', 'סגול'][c];
    speak(lv.targets.length === 1 ? `הפרח ${the} רוצה אור ${plain}. שלח את האור אל הטיפה.` : 'כל פרח רוצה את הצבע שלו. שלח את האור אל הטיפה הנכונה.');
  }
}

function levelDone() {
  const key = STAGES[G.stage].game;
  S.done[key][G.level] = true; save();
  const lastLevel = G.level === LEVELS[key].length - 1;
  if (key === 'g3') { if (lastLevel) return showWin('final'); sfx.success(); toast('כל הכבוד! 🌈'); return setTimeout(() => current === 'g3' && startLevel(G.stage, G.level + 1), 1400); }
  sfx.success();
  const praise = ['יופי!', 'מעולה!', 'כל הכבוד!', 'וואו!'][G.level % 4];
  toast(praise + (key === 'g1' ? ' 🌻' : ' 🌷'));
  speak(key === 'g1' ? praise + ' הצמח קיבל אור.' : praise + ' כל הפרחים קיבלו את הצבע שלהם.');
  if (lastLevel) return setTimeout(() => showWin('stage'), 1500);
  setTimeout(() => { $('gNext').classList.remove('hidden'); $('gRestart').classList.add('hidden'); }, 800);
}
$('gNext').onclick = () => { sfx.tap(); startLevel(G.stage, G.level + 1); };
$('gRestart').onclick = () => { sfx.tap(); startLevel(G.stage, G.level); };
$('gHint').onclick = () => { sfx.tap(); game && game.hint && game.hint(); };

// ---------- win ----------
let winMode = 'stage';
function showWin(mode) {
  stopGame();
  winMode = mode;
  show('win');
  $('win').classList.remove('ready');
  sfx.win();
  const svg = $('winSvg');
  const st = STAGES[G.stage];
  if (mode === 'final') {
    svg.innerHTML = `${bowSVG(150, 470, 140, 17).replace(/stroke-dasharray="1 1"/g, 'stroke-dasharray="0 1" class="growbow"')}
      <text x="150" y="150" text-anchor="middle" font-size="30" font-weight="800" fill="#1f2a44">השלמת את הקשת!</text>
      <text x="150" y="190" text-anchor="middle" font-size="18" fill="#1f2a44">כל טיפה שלחה לך צבע אחד.</text>
      <text x="150" y="216" text-anchor="middle" font-size="18" fill="#1f2a44">ביחד הן יצרו קשת שלמה 🌈</text>
      <circle cx="150" cy="500" r="13" fill="#2b3b5c"/><path d="M131 545 Q131 516 150 514 Q169 516 169 545Z" fill="#3a4d74"/>
      ${[[40, 260], [255, 250], [60, 350], [240, 340], [150, 90]].map(([x, y], k) => `<text x="${x}" y="${y}" font-size="22" text-anchor="middle" class="popin" style="animation-delay:${0.8 + k * 0.15}s">✨</text>`).join('')}`;
    speak('השלמת את הקשת! כל טיפה שלחה לך צבע אחד, וביחד הן יצרו קשת שלמה.');
  } else {
    const pieces = STAGES.filter((_, i) => stageDone(i)).length;
    svg.innerHTML = `${bowSVG(150, 450, 130, 15, COLORS.map(() => 1), 0.15)}
      ${bowSVG(150, 450, 130, 15, COLORS.map(() => pieces / 3), 1).replace(/<path /g, '<path class="growbow2" ')}
      <circle cx="150" cy="250" r="54" fill="${st.color}" stroke="#fff" stroke-width="6"/>
      <text x="150" y="266" text-anchor="middle" font-size="46">${st.icon}</text>
      <text x="150" y="130" text-anchor="middle" font-size="28" font-weight="800" fill="#1f2a44">סיימת את שלב ה${st.name}!</text>
      <text x="150" y="166" text-anchor="middle" font-size="18" fill="#1f2a44">חלק חדש נוסף לקשת שלך</text>`;
    speak(`כל הכבוד! סיימת את שלב ה${st.name}. חלק חדש נוסף לקשת שלך.`);
  }
  $('wNext').textContent = mode === 'final' || G.stage === STAGES.length - 1 ? '🗺 למפה' : 'הבא ▶';
  setTimeout(() => $('win').classList.add('ready'), 1600);
}
$('wNext').onclick = () => {
  sfx.tap();
  if (winMode === 'final' || G.stage === STAGES.length - 1) return openMap();
  openSlides(G.stage + 1);
};
$('wAgain').onclick = () => { sfx.tap(); startLevel(G.stage, 0); };
$('wMap').onclick = () => { sfx.tap(); openMap(); };

// ---------- pause ----------
document.querySelectorAll('[data-act="pause"]').forEach(b => b.addEventListener('click', () => {
  sfx.tap(); stopSpeech();
  if (game && game.pause) game.pause(true);
  $('pRestart').classList.toggle('hidden', current === 'slides');
  $('pSound').textContent = S.set.sfx || S.set.music ? '🔊' : '🔇';
  $('pause').classList.add('open');
}));
const closePause = () => { $('pause').classList.remove('open'); if (game && game.pause) game.pause(false); };
$('pResume').onclick = () => { sfx.tap(); closePause(); };
$('pMap').onclick = () => { closePause(); openMap(); };
$('pRestart').onclick = () => { closePause(); startLevel(G.stage, G.level); };
$('pSound').onclick = () => {
  const on = !(S.set.sfx || S.set.music);
  S.set.sfx = on; S.set.music = on; save(); applySettings();
  $('pSound').textContent = on ? '🔊' : '🔇';
};

// pause automatically when the app goes to the background
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopSpeech(); stopMusic(); if (game && game.pause) game.pause(true); }
  else { if (S.set.music && current !== 'start') startMusic(); if (game && game.pause && !$('pause').classList.contains('open')) game.pause(false); }
});

// direct links skip the start screen, so start sound on the first touch anywhere
document.addEventListener('pointerdown', () => { unlock(); applySettings(); }, { once: true, capture: true });

// dev helper: ?stage=2&level=0 jumps straight in
const qp = new URLSearchParams(location.search);
if (qp.has('stage')) {
  const st = +qp.get('stage');
  if (qp.has('level')) startLevel(st, +qp.get('level')); else openSlides(st);
}
if (qp.has('win')) { G.stage = +qp.get('win') || 0; showWin(qp.get('mode') || 'stage'); }
if (qp.has('map')) openMap();
