// Animated SVG illustrations for the explanation slides (viewBox 0 0 300 240).
import { COLORS } from './optics.js';
import { flowerSVG } from './board.js';
import { iconAt } from './icons.js';
const plant = (x, y) => `<path d="M${x} ${y + 0.32} V${y - 0.02}" stroke="#3c9a4d" stroke-width="0.07" stroke-linecap="round"/><path d="M${x} ${y} q-0.28 -0.04 -0.3 -0.26 q0.24 0 0.3 0.26Z M${x} ${y - 0.04} q0.24 -0.08 0.28 -0.3 q-0.26 0.02 -0.28 0.3Z" fill="#7fd36b" stroke="#1f2a44" stroke-width="0.035"/>`;

const sun = (x, y, r = 30) => `<g class="sunpulse" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="${r * 1.45}" fill="#ffd93d" opacity=".28"/><circle cx="${x}" cy="${y}" r="${r}" fill="#ffd93d"/></g>`;
const fan = (x, y, angles, len, extra = '') => angles.map((a, i) => {
  const r = (a * Math.PI) / 180;
  return `<line class="draw" style="animation-delay:${0.15 * i}s" x1="${x}" y1="${y}" x2="${x + Math.cos(r) * len}" y2="${y + Math.sin(r) * len}" stroke="${COLORS[i]}" stroke-width="5" stroke-linecap="round" ${extra}/>`;
}).join('');
const person = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-34" r="12" fill="#2b3b5c"/><path d="M-17 6 Q-17 -20 0 -22 Q17 -20 17 6Z" fill="#3a4d74"/></g>`;
const dropShape = (x, y, h, fill = '#c8ecff', stroke = '#3fa9f5') => {
  const w = h * 0.62;
  return `<path d="M${x} ${y - h / 2} C ${x + w * 0.3} ${y - h * 0.15}, ${x + w / 2} ${y}, ${x + w / 2} ${y + h * 0.15} A${w / 2} ${w / 2} 0 0 1 ${x - w / 2} ${y + h * 0.15} C ${x - w / 2} ${y} ${x - w * 0.3} ${y - h * 0.15} ${x} ${y - h / 2}Z" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`;
};
const bowArcs = (cx, cy, r0, w, op = 1, cls = '') => COLORS.map((c, i) => `<path class="${cls}" style="animation-delay:${i * 0.18}s" d="M${cx - (r0 - i * w)} ${cy} A${r0 - i * w} ${r0 - i * w} 0 0 1 ${cx + (r0 - i * w)} ${cy}" stroke="${c}" stroke-width="${w - 1}" fill="none" opacity="${op}"/>`).join('');

export const ART = {
  sunRays: () => `${sun(150, 120, 34)}${[...Array(12)].map((_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    return `<line class="ray" style="animation-delay:${(i % 4) * 0.25}s" x1="${150 + Math.cos(a) * 55}" y1="${120 + Math.sin(a) * 55}" x2="${150 + Math.cos(a) * 112}" y2="${120 + Math.sin(a) * 112}" stroke="#ffc400" stroke-opacity=".75" stroke-width="7" stroke-linecap="round"/>`;
  }).join('')}`,

  whiteLight: () => `${sun(55, 60, 30)}
    <path d="M85 80 L280 200" stroke="#fff" stroke-width="26" stroke-linecap="round"/>
    <clipPath id="mclip"><circle cx="185" cy="142" r="44"/></clipPath>
    <circle cx="185" cy="142" r="47" fill="#fff" stroke="#1f2a44" stroke-width="5"/>
    <g clip-path="url(#mclip)" class="fadein">${COLORS.map((c, i) => `<line x1="120" y1="${102 + (i - 3) * 7}" x2="260" y2="${188 + (i - 3) * 7}" stroke="${c}" stroke-width="5"/>`).join('')}</g>
    <line x1="219" y1="176" x2="246" y2="205" stroke="#1f2a44" stroke-width="10" stroke-linecap="round"/>`,

  mirror: () => `${sun(50, 50, 26)}
    <rect x="70" y="190" width="160" height="12" rx="4" fill="#9fd5ff" stroke="#1f2a44" stroke-width="3"/>
    <path class="draw" d="M70 70 L150 188 L230 70" stroke="#fff6b0" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <circle class="ball" r="10" fill="#ff9a3c"/>
    <line x1="150" y1="188" x2="150" y2="110" stroke="#1f2a44" stroke-dasharray="4 5" stroke-width="2"/>`,

  goPlant: () => `${sun(250, 50, 26)}
    <path class="draw" d="M224 50 H70 V180" stroke="#fff6b0" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="52" y1="32" x2="88" y2="68" stroke="#1f2a44" stroke-width="7" stroke-linecap="round" transform="rotate(90 70 50)"/>
    <g transform="translate(70 196) scale(48)">${plant(0, 0)}</g><g class="tapHand">${iconAt('hand', 104, 92, 40)}</g>`,

  bend: () => `<rect x="0" y="120" width="300" height="120" fill="#7fc8f5" opacity=".7"/>
    <text x="270" y="112" font-size="15" font-weight="700" text-anchor="end" fill="#1f2a44">אוויר</text><text x="270" y="142" font-size="15" font-weight="700" text-anchor="end" fill="#1f2a44">מים</text>
    <path class="draw" d="M60 20 L150 120 L190 230" stroke="#ffc400" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M150 120 L240 220" stroke="#1f2a44" stroke-width="2.5" stroke-dasharray="5 6" opacity=".55"/>
    <g transform="rotate(-18 120 120)"><rect x="112" y="40" width="9" height="80" rx="4" fill="#b9c2d3"/></g><g transform="rotate(-36 116 140)"><rect x="112" y="120" width="9" height="70" rx="4" fill="#b9c2d3" opacity=".9"/></g>`,

  split: () => `<polygon points="150,40 230,190 70,190" fill="#c8ecff" stroke="#3fa9f5" stroke-width="3" opacity=".9"/>
    <path d="M0 140 L118 112" stroke="#fff" stroke-width="12" stroke-linecap="round"/>
    ${COLORS.map((c, i) => `<path class="draw" style="animation-delay:${0.1 * i}s" d="M118 112 L178 ${108 + i * 4} L300 ${120 + i * 16}" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/>`).join('')}`,

  drop: () => `${sun(40, 50, 24)}
    ${dropShape(185, 120, 150)}
    <path class="draw" d="M62 70 L150 102 L222 138 L160 170" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    ${COLORS.map((c, i) => `<line class="draw" style="animation-delay:${0.45 + 0.07 * i}s" x1="160" y1="170" x2="${20 + i * 14}" y2="${232 - i * 4}" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`).join('')}`,

  goFlowers: () => `${sun(40, 50, 24)}${dropShape(200, 70, 46)}
    <line x1="62" y1="56" x2="186" y2="70" stroke="#fff" stroke-width="9" stroke-linecap="round"/>
    ${fan(196, 84, [128, 120, 112, 104, 96, 90, 84], 150)}
    <g class="wiggle">${flowerSVG(100, 214, COLORS[0], 36)}</g>${flowerSVG(205, 214, COLORS[4], 36)}`,

  behind: () => `<rect x="0" y="170" width="300" height="70" fill="#9be07f"/>
    <g stroke="#9fb6d4" stroke-width="2" opacity=".8">${[...Array(16)].map((_, i) => `<line class="rain" style="animation-delay:${(i % 5) * 0.2}s" x1="${20 + i * 17}" y1="10" x2="${14 + i * 17}" y2="28"/>`).join('')}</g>
    ${bowArcs(150, 185, 120, 8, 0.85, 'fadein')}
    <line x1="150" y1="226" x2="150" y2="186" stroke="#000" stroke-width="12" opacity=".15" stroke-linecap="round"/>
    ${person(150, 232, 1.1)}
    <g transform="translate(150 290)">${sun(0, 0, 40)}</g>
    <text x="150" y="236" font-size="13" text-anchor="middle" dy="0" fill="#1f2a44"></text>`,

  oneColor: () => {
    const eye = [58, 176];
    const drops = [[240, 46, 0], [250, 106, 3], [238, 160, 6]];
    return `<rect x="0" y="0" width="300" height="240" fill="#e7f3ff"/>
    ${sun(8, 120, 26)}
    ${person(48, 222, 0.9)}
    ${drops.map(([x, y, c], k) => {
      const fanLines = COLORS.map((col, i) => {
        const a = Math.atan2(eye[1] - y, eye[0] - x) + (i - c) * 0.07;
        return `<line x1="${x - 4}" y1="${y + 6}" x2="${x - 4 + Math.cos(a) * 40}" y2="${y + 6 + Math.sin(a) * 40}" stroke="${col}" stroke-width="2.5" opacity=".55"/>`;
      }).join('');
      return `${dropShape(x, y, 30, '#f4fbff', '#8fb2dc')}${fanLines}
        <line class="draw" style="animation-delay:${0.3 + k * 0.4}s" x1="${x - 4}" y1="${y + 6}" x2="${eye[0]}" y2="${eye[1]}" stroke="${COLORS[c]}" stroke-width="5" stroke-linecap="round"/>`;
    }).join('')}`;
  },

  manyDrops: () => `<rect x="0" y="0" width="300" height="240" fill="#dff0ff"/>
    ${COLORS.map((c, i) => {
      const r = 125 - i * 13;
      return [...Array(9)].map((_, k) => {
        const a = Math.PI * (k + 0.5) / 9;
        return `<circle class="popin" style="animation-delay:${(i * 9 + k) * 0.02}s" cx="${150 - r * Math.cos(a)}" cy="${215 - r * Math.sin(a)}" r="5.5" fill="${c}"/>`;
      }).join('');
    }).join('')}
    ${person(150, 240, 0.8)}`,

  goDrops: () => `<rect x="0" y="0" width="300" height="240" fill="#a9cdef"/>
    <rect x="0" y="200" width="300" height="40" fill="#6cc95a"/>
    <circle cx="315" cy="150" r="46" fill="#ffd93d" opacity=".6"/>
    <ellipse cx="90" cy="38" rx="34" ry="15" fill="#eef3f9"/>${dropShape(90, 66, 26, '#e6f5ff')}
    ${COLORS.map((c, i) => `<line class="draw" style="animation-delay:${0.12 * i}s" x1="92" y1="72" x2="232" y2="${196 - i * 13}" stroke="${c}" stroke-width="4" stroke-linecap="round" opacity=".9"/>`).join('')}
    <g class="hop"><image href="img/lep/jump.png" x="200" y="128" width="72" height="86"/></g>`,
};
