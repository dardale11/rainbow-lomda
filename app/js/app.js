import { STAGES, TIER_NAMES } from './content.js';
import { ART } from './art.js';
import { G1, G2 } from './levels.js';
import { mountBoard } from './board.js';
import { mountGame3, G3_LEVELS } from './game3.js';
import { COLORS, COLOR_NAMES } from './optics.js';
import { sfx, unlock, startMusic, stopMusic, settings as audioSettings } from './audio.js';
import { speak, stop as stopSpeech, wordify, narration, hasVoice } from './speech.js';
import { P, QUIZ } from './phrases.js';
import { icon, iconAt, hydrateIcons } from './icons.js';
hydrateIcons();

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
$('startBow').innerHTML = bowSVG(150, 235, 140, 15) + '<image href="img/lep/swing0.png" x="190" y="120" width="120" height="144"/>';
$('startBtn').onclick = () => {
  unlock(); applySettings(); sfx.tap();
  speak(P.welcome);
  openMap();
};

// ---------- map ----------
const NODES = [{ x: 150, y: 548 }, { x: 205, y: 395 }, { x: 125, y: 235 }];
function openMap() {
  stopGame();
  show('map');
  const done = STAGES.map((_, i) => stageDone(i));
  const curStage = done.findIndex(d => !d);
  $('mapProg').innerHTML = `<svg viewBox="0 0 30 16" width="30" height="16">${bowSVG(15, 15, 14, 2)}</svg><span class="lvl">` + STAGES.map((_, i) => `<i class="${done[i] ? 'on' : ''}"></i>`).join('') + '</span>';
  const svg = $('mapSvg');
  // bow fills a third per finished stage
  const pieces = done.filter(Boolean).length;
  let h = `<ellipse cx="60" cy="372" rx="130" ry="40" fill="#9be07f"/><ellipse cx="250" cy="366" rx="140" ry="44" fill="#6cc95a"/>`;
  h += `<text x="150" y="108" class="svgtitle" text-anchor="middle" font-size="34">איך נוצרת קשת?</text>`;
  h += bowSVG(150, 345, 125, 8, COLORS.map(() => 1), 0.18);
  if (pieces) h += bowSVG(150, 345, 125, 8, COLORS.map(() => pieces / 3), 0.85);
  h += `<path d="M150 548 C 70 515, 90 450, 205 395" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="2 15" stroke-linecap="round" opacity="${stageOpen(1) ? 1 : .45}"/>`;
  h += `<path d="M205 395 C 270 330, 140 300, 125 235" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="2 15" stroke-linecap="round" opacity="${stageOpen(2) ? 1 : .45}"/>`;
  STAGES.forEach((st, i) => {
    const { x, y } = NODES[i];
    const open = stageOpen(i);
    const n = LEVELS[st.game].length;
    const dots = [...Array(n)].map((_, k) => `<circle cx="${x + (k - (n - 1) / 2) * 13}" cy="${y + 60}" r="4" fill="${S.done[st.game][k] ? '#1f2a44' : '#d6dbe6'}"/>`).join('');
    h += `<g class="node ${open ? '' : 'locked'}" data-i="${i}">
      ${i === curStage ? `<circle cx="${x}" cy="${y}" r="52" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="5 7"/>` : ''}
      <circle class="disc" cx="${x}" cy="${y}" r="42" fill="${open ? '#fff' : '#dce3ee'}" stroke="${open ? st.color : '#fff'}" stroke-width="6"/>
      ${iconAt(st.icon, x, y, 44, open ? '#1f2a44' : '#8a93a8')}
      ${open ? '' : `<circle cx="${x + 30}" cy="${y - 28}" r="14" fill="#fff" stroke="#c9d3e6" stroke-width="2"/>${iconAt('lock', x + 30, y - 28, 18, '#8a93a8')}`}
      <text x="${x}" y="${y - 52}" text-anchor="middle" font-size="16" font-weight="700" fill="#1f2a44">${st.name}</text>
      ${dots}
      <circle cx="${x}" cy="${y}" r="56" fill="transparent"/>
    </g>`;
    if (i === curStage && open) h += `<g class="tapHand">${iconAt('hand', x - 44, y + 26, 40)}</g>`;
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
  if (Date.now() - resetArm < 1500) { S.done = { g1: [], g2: [], g3: [] }; S.seen = {}; save(); localStorage.removeItem('rainbow-coach-v1'); toast('ההתקדמות אופסה'); openMap(); }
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
  $('slTier').innerHTML = `${icon(st.icon)}<span>${st.name}</span>`;
  $('slArt').innerHTML = ART[sl.art]();
  const words = wordify($('slTxt'), sl.t);
  $('slDots').innerHTML = st.slides.map((_, k) => `<i class="${k === SL.i ? 'on' : k < SL.i ? 'done' : ''}"></i>`).join('');
  $('slPrev').disabled = SL.i === 0;
  const last = SL.i === st.slides.length - 1;
  $('slNext').classList.toggle('play', last);
  $('slNext').innerHTML = last ? `<span>בואו נשחק</span>${icon('play')}` : icon('next');
  closeSheet();
  setTimeout(() => current === 'slides' && speak(sl.t, words), 250);
  // the speaker button turns narration on/off (it remembers the choice)
  $('slSay').innerHTML = icon(S.set.narr ? 'voice' : 'voiceoff');
  $('slSay').onclick = () => {
    S.set.narr = !S.set.narr; save(); applySettings();
    $('slSay').innerHTML = icon(S.set.narr ? 'voice' : 'voiceoff');
    if (S.set.narr) speak(sl.t, words); else { stopSpeech(); toast('ההקראה כבויה'); }
  };
}
$('slNext').onclick = () => {
  const st = STAGES[SL.stage];
  sfx.slide();
  if (SL.i < st.slides.length - 1) { SL.i++; renderSlide(); }
  else { stopSpeech(); S.seen[st.id] = true; save(); startStageGame(SL.stage); }
};
$('slPrev').onclick = () => { if (SL.i > 0) { sfx.slide(); SL.i--; renderSlide(); } };
// swipe between slides (RTL, like turning a Hebrew page): swipe right = next
(() => {
  let x0 = null;
  const art = document.querySelector('#slides');
  art.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  art.addEventListener('touchend', e => {
    if (x0 == null || $('sheet').classList.contains('open')) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (dx > 60) $('slNext').click(); else if (dx < -60 && SL.i > 0) $('slPrev').click();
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
  return `${icon(STAGES[G.stage].icon)} <span class="lvl">${[...Array(n)].map((_, k) => `<i class="${k === level ? 'cur' : S.done[key][k] ? 'on' : ''}"></i>`).join('')}</span>`;
}

function startLevel(stage, level) {
  stopGame();
  G = { stage, level };
  const key = STAGES[stage].game;
  if (key === 'g3') {
    show('g3');
    $('g3Level').innerHTML = levelPill(key, level);
    game = mountGame3($('g3Host'), $('g3Mini'), level, S.set.speed, {
      onSolved: res => levelDone(res),
      onTarget: (c, first) => { if (!first) toast(`עכשיו ${COLOR_NAMES[c]}!`, 1100); },
    });
    if ($('pause').classList.contains('open')) game.pause(true);
    return;
  }
  show('game');
  $('gLevel').innerHTML = levelPill(key, level);
  $('gNext').classList.add('hidden');
  $('gRestart').classList.remove('hidden');
  const lv = LEVELS[key][level];
  game = mountBoard($('boardHost'), lv, { onSolved: () => levelDone() });
  // no in-game narration (Dar: the instructions are clear without it); slides and win screens still speak
}

function levelDone(res) {
  const key = STAGES[G.stage].game;
  S.done[key][G.level] = true;
  if (res && res.stars) { S.stars = S.stars || {}; S.stars[key] = S.stars[key] || []; S.stars[key][G.level] = Math.max(S.stars[key][G.level] || 0, res.stars); }
  save();
  const lastLevel = G.level === LEVELS[key].length - 1;
  // game 3 already showed its own finish (rainbow run + stars), so go straight on
  if (key === 'g3') return lastLevel ? showQuiz(G.stage, () => showWin('final')) : startLevel(G.stage, G.level + 1);
  sfx.success();
  const praise = P.praise(G.level);
  toast(praise);
  if (lastLevel) return setTimeout(() => showQuiz(G.stage, () => showWin('stage')), 1500);
  setTimeout(() => { $('gNext').classList.remove('hidden'); $('gRestart').classList.add('hidden'); }, 800);
}
$('gNext').onclick = () => { sfx.tap(); startLevel(G.stage, G.level + 1); };
$('gRestart').onclick = () => { sfx.tap(); startLevel(G.stage, G.level); };
$('gHint').onclick = () => { sfx.tap(); game && game.hint && game.hint(); };

// ---------- quiz: one prediction question per stage, no penalty ----------
const QART = {
  down: '<line x1="92" y1="30" x2="52" y2="30" stroke="#ffd93d" stroke-width="6" stroke-linecap="round"/><line x1="38" y1="44" x2="62" y2="16" stroke="#1f2a44" stroke-width="5" stroke-linecap="round"/><path d="M50 32 L50 70" stroke="#ffd93d" stroke-width="6" stroke-linecap="round"/><path d="M42 62 L50 74 L58 62" fill="none" stroke="#ffd93d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  up: '<line x1="92" y1="50" x2="52" y2="50" stroke="#ffd93d" stroke-width="6" stroke-linecap="round"/><line x1="38" y1="64" x2="62" y2="36" stroke="#1f2a44" stroke-width="5" stroke-linecap="round"/><path d="M50 48 L50 10" stroke="#ffd93d" stroke-width="6" stroke-linecap="round"/><path d="M42 18 L50 6 L58 18" fill="none" stroke="#ffd93d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  through: '<line x1="92" y1="40" x2="10" y2="40" stroke="#ffd93d" stroke-width="6" stroke-linecap="round"/><line x1="38" y1="54" x2="62" y2="26" stroke="#1f2a44" stroke-width="5" stroke-linecap="round"/><path d="M20 32 L8 40 L20 48" fill="none" stroke="#ffd93d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  c0: '<circle cx="50" cy="40" r="26" fill="#ff4d4d" stroke="#fff" stroke-width="4"/>',
  c3: '<circle cx="50" cy="40" r="26" fill="#4cd97b" stroke="#fff" stroke-width="4"/>',
  c6: '<circle cx="50" cy="40" r="26" fill="#b061f0" stroke="#fff" stroke-width="4"/>',
};
const person = '<circle cx="50" cy="50" r="7" fill="#2b3b5c"/><path d="M40 78 Q40 60 50 59 Q60 60 60 78Z" fill="#3a4d74"/>';
const rain = '<g stroke="#7fb2e0" stroke-width="2">' + [8, 16, 24].map(x => `<line x1="${x}" y1="20" x2="${x - 3}" y2="34"/><line x1="${x + 4}" y1="44" x2="${x + 1}" y2="58"/>`).join('') + '</g>';
QART.front = rain + person + '<circle cx="18" cy="70" r="10" fill="#ffd93d"/>';
QART.behind = rain + person + '<circle cx="84" cy="66" r="10" fill="#ffd93d"/>';
QART.above = rain + person + '<circle cx="50" cy="16" r="10" fill="#ffd93d"/>';

function showQuiz(stage, then) {
  const z = QUIZ[stage];
  const card = $('quizCard');
  card.innerHTML = `<div class="qbadge">🤔 שאלה קטנה</div><div class="qq">${z.q}</div>
    <div class="qopts">${z.opts.map((o, i) => `<button class="qopt" data-i="${i}"><svg viewBox="0 0 100 80">${QART[o]}</svg><span>${z.labels[i]}</span></button>`).join('')}</div>
    <div class="qfb"></div>`;
  $('quiz').classList.add('open');
  speak(z.q);
  card.querySelectorAll('.qopt').forEach(b => b.onclick = () => {
    const i = +b.dataset.i, ok = i === z.ok;
    card.querySelectorAll('.qopt').forEach(x => { x.disabled = true; x.classList.toggle('right', +x.dataset.i === z.ok); });
    if (!ok) b.classList.add('wrong');
    (ok ? sfx.success : sfx.shake)();
    const fb = card.querySelector('.qfb');
    fb.innerHTML = `<p class="${ok ? 'ok' : ''}">${ok ? z.yes : z.no}</p><button class="big wide" id="qNext"><span>המשך</span>${icon('play')}</button>`;
    speak(ok ? z.yes : z.no);
    $('qNext').onclick = () => { sfx.tap(); stopSpeech(); $('quiz').classList.remove('open'); then(); };
  });
}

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
      <text x="150" y="150" class="svgtitle" text-anchor="middle" font-size="30">השלמתם את הקשת!</text>
      <text x="150" y="190" text-anchor="middle" font-size="18" font-weight="600" fill="#1f2a44">כל טיפה שלחה אליכם צבע אחד.</text>
      <text x="150" y="216" text-anchor="middle" font-size="18" fill="#1f2a44">ביחד הן יצרו קשת שלמה 🌈</text>
      <line x1="150" y1="540" x2="150" y2="474" stroke="#000" stroke-width="14" opacity=".13" stroke-linecap="round"/>
      <image class="windance" href="img/lep/dance0.png" x="105" y="440" width="90" height="108"/>
      <circle cx="150" cy="610" r="46" fill="#ffd93d" opacity=".8" class="sunpulse" style="transform-origin:150px 610px"/>
      ${[[40, 260], [255, 250], [60, 350], [240, 340], [150, 90]].map(([x, y], k) => `<g class="popin" style="animation-delay:${0.8 + k * 0.15}s">${iconAt('star', x, y - 8, 26)}</g>`).join('')}`;
    speak(P.final);
    let f = 0; clearInterval(showWin.dance);
    showWin.dance = setInterval(() => { const im = svg.querySelector('.windance'); if (!im || current !== 'win') return clearInterval(showWin.dance); im.setAttribute('href', `img/lep/dance${++f % 2}.png`); }, 320);
  } else {
    const pieces = STAGES.filter((_, i) => stageDone(i)).length;
    svg.innerHTML = `${bowSVG(150, 450, 130, 15, COLORS.map(() => 1), 0.15)}
      ${bowSVG(150, 450, 130, 15, COLORS.map(() => pieces / 3), 1).replace(/<path /g, '<path class="growbow2" ')}
      <circle cx="150" cy="250" r="54" fill="${st.color}" stroke="#fff" stroke-width="6"/>
      ${iconAt(st.icon, 150, 250, 60)}
      <text x="150" y="130" class="svgtitle" text-anchor="middle" font-size="28">סיימתם את שלב ה${st.name}!</text>
      <text x="150" y="166" text-anchor="middle" font-size="18" fill="#1f2a44">חלק חדש נוסף לקשת שלך</text>`;
    speak(P.stageDone(G.stage));
  }
  $('wNext').innerHTML = mode === 'final' || G.stage === STAGES.length - 1 ? `${icon('map')}<span>למפה</span>` : `<span>הבא</span>${icon('play')}`;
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
function openPause() {
  stopSpeech();
  if (game && game.pause) game.pause(true);
  $('pRestart').classList.toggle('hidden', current === 'slides');
  $('pSound').innerHTML = icon(S.set.sfx || S.set.music ? 'sound' : 'mute');
  $('pVoice').innerHTML = icon(S.set.narr ? 'voice' : 'voiceoff');
  $('pause').classList.add('open');
}
document.querySelectorAll('[data-act="pause"]').forEach(b => b.addEventListener('click', () => { sfx.tap(); openPause(); }));
const closePause = () => { $('pause').classList.remove('open'); if (game && game.pause) game.pause(false); };
$('pResume').onclick = () => { sfx.tap(); closePause(); };
$('pMap').onclick = () => { closePause(); openMap(); };
$('pRestart').onclick = () => { closePause(); startLevel(G.stage, G.level); };
$('pVoice').onclick = () => {
  S.set.narr = !S.set.narr; save(); applySettings();
  if (!S.set.narr) stopSpeech();
  $('pVoice').innerHTML = icon(S.set.narr ? 'voice' : 'voiceoff');
  toast(S.set.narr ? 'ההקראה פועלת' : 'ההקראה כבויה');
};
$('pSound').onclick = () => {
  const on = !(S.set.sfx || S.set.music);
  S.set.sfx = on; S.set.music = on; save(); applySettings();
  $('pSound').innerHTML = icon(on ? 'sound' : 'mute');
};

// pause automatically when the app goes to the background
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopSpeech(); stopMusic(); if (game && game.pause) game.pause(true); }
  else {
    if (S.set.music && current !== 'start') startMusic();
    // coming back: a running game waits behind the pause menu instead of continuing by itself
    if (current === 'g3' && game) openPause();
  }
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
if (qp.has('quiz')) showQuiz(+qp.get('quiz'), () => openMap());
