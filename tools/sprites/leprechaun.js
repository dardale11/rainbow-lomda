// "Color catcher" leprechaun. Draws one pose as SVG (viewBox 0 0 100 120, feet on y=116, facing left).
// Used to pre-render sprite frames; the game only swaps finished images.
(() => {
  const INK = '#1f2a44', OUT = 1.7;
  const C = { coat: '#2a9d66', coatD: '#1d7a4e', vest: '#ffd25e', pants: '#3b4d74', pantsD: '#2c3a5a', boot: '#4a2f1f', skin: '#f7d0ab', skinD: '#e8b68d', hair: '#e0662a', hat: '#1e8a55', hatD: '#166b42', gold: '#f2c230' };
  const RAIN = ['#ff4d4d', '#ff9a3c', '#ffd93d', '#4cd97b', '#3fa9f5', '#5b5bd6', '#b061f0'];
  const rad = d => (d * Math.PI) / 180;
  // positive angle swings a limb forward (to the left)
  const end = (x, y, ang, len) => [x - Math.sin(rad(ang)) * len, y + Math.cos(rad(ang)) * len];

  function limb(x, y, a1, a2, l1, l2, color, w) {
    const [kx, ky] = end(x, y, a1, l1);
    const [fx, fy] = end(kx, ky, a2, l2);
    return { d: `M${x} ${y} L${kx} ${ky} L${fx} ${fy}`, knee: [kx, ky], foot: [fx, fy], color, w };
  }
  const stroke = (l, extra = 0) => `<path d="${l.d}" stroke="${INK}" stroke-width="${l.w + OUT * 2 + extra}" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${l.d}" stroke="${l.color}" stroke-width="${l.w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

  function boot([x, y], ang) {
    return `<g transform="translate(${x} ${y}) rotate(${-ang * 0.35})">
      <path d="M4 -3 Q5 4 -2 4 L-12 4 Q-17 4 -17 -1 Q-15 -4 -11 -2 Q-6 -1 -4 -4Z" fill="${C.boot}" stroke="${INK}" stroke-width="${OUT}" stroke-linejoin="round"/>
      <rect x="-5" y="-3.5" width="5" height="4" rx="1" fill="none" stroke="${C.gold}" stroke-width="1.5"/></g>`;
  }

  function draw(p) {
    const sq = p.squash || 1;
    const hipY = 116 - 25 * sq + (p.bob || 0) - (p.lift || 0);
    const hx = 52 + (p.lean || 0) * 0.15;
    const torso = 19 * sq;
    const shY = hipY - torso;
    const lean = p.lean || 6;
    const shX = hx - lean * 0.35;
    const headR = 13.5;
    const headX = shX - 2, headY = shY - headR + 1;

    const legB = limb(hx + 2, hipY, p.legB[0], p.legB[1], 12.5 * (p.legScale || 1), 12 * (p.legScale || 1), C.pantsD, 6.5);
    const legF = limb(hx - 1, hipY, p.legF[0], p.legF[1], 12.5 * (p.legScale || 1), 12 * (p.legScale || 1), C.pants, 6.5);
    const armB = limb(shX + 3, shY + 3, p.armB[0], p.armB[1], 9, 9, C.coatD, 5.5);
    const armF = limb(shX - 2, shY + 3, p.armF[0], p.armF[1], 9, 9, C.coat, 5.5);
    const wave = p.wave || 0;

    // rainbow scarf tails streaming behind (to the right)
    const scarf = RAIN.map((col, i) => {
      const y0 = shY + 1 + i * 0.85;
      return `<path d="M${shX + 4} ${y0} C ${shX + 14} ${y0 - 3 + wave}, ${shX + 22} ${y0 + 4 - wave}, ${shX + 32} ${y0 + 1 + wave * 1.5 + (p.scarfLift || 0)}" stroke="${col}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    }).join('');
    const scarfOutline = `<path d="M${shX + 4} ${shY + 3.5} C ${shX + 14} ${shY + 0.5 + wave}, ${shX + 22} ${shY + 7.5 - wave}, ${shX + 32} ${shY + 4.5 + wave * 1.5 + (p.scarfLift || 0)}" stroke="${INK}" stroke-width="9.5" fill="none" stroke-linecap="round"/>`;

    // coat with tails
    const tail = p.tail || 0;
    const coat = `<path d="M${shX - 9} ${shY + 2} Q${shX - 11} ${hipY - 4} ${hx - 9} ${hipY + 3} L${hx + 4} ${hipY + 3} Q${hx + 12} ${hipY + 7 + tail} ${hx + 15} ${hipY + 4 + tail} Q${hx + 12} ${shY + 8} ${shX + 8} ${shY + 1} Q${shX} ${shY - 3} ${shX - 9} ${shY + 2}Z" fill="${C.coat}" stroke="${INK}" stroke-width="${OUT}" stroke-linejoin="round"/>
      <path d="M${shX - 6} ${shY + 3} Q${shX - 7} ${hipY - 6} ${hx - 5} ${hipY - 1} L${hx + 1} ${hipY - 1} Q${shX + 2} ${shY + 8} ${shX - 1} ${shY + 2}Z" fill="${C.vest}" stroke="${INK}" stroke-width="1.2"/>
      <rect x="${hx - 10}" y="${hipY - 4}" width="20" height="4" rx="1" fill="${INK}"/>
      <rect x="${hx - 4.5}" y="${hipY - 5}" width="7" height="6" rx="1" fill="none" stroke="${C.gold}" stroke-width="1.8"/>
      <circle cx="${shX - 3.5}" cy="${shY + 8}" r="1" fill="${C.gold}"/><circle cx="${shX - 3}" cy="${shY + 12}" r="1" fill="${C.gold}"/>`;

    // net in the front hand
    const [hxF, hyF] = armF.foot;
    const na = p.net ?? -55; // handle angle
    const [nx, ny] = end(hxF, hyF, na + 180, 20);
    const net = `<line x1="${hxF + 2}" y1="${hyF + 3}" x2="${nx}" y2="${ny}" stroke="${INK}" stroke-width="4.4" stroke-linecap="round"/><line x1="${hxF + 2}" y1="${hyF + 3}" x2="${nx}" y2="${ny}" stroke="#9a6a3c" stroke-width="2.4" stroke-linecap="round"/>
      <g transform="translate(${nx} ${ny}) rotate(${-na - 90})">
        <path d="M0 0 Q-4 16 6 22 Q14 16 12 0Z" fill="rgba(255,255,255,.55)" stroke="${INK}" stroke-width="1.1"/>
        <path d="M2 4 L10 4 M1.5 9 L11 9 M3 14 L9.5 14 M4 2 L5 19 M8 2 L7.5 19" stroke="#b9c2d3" stroke-width=".8"/>
        <ellipse cx="6" cy="0" rx="7.4" ry="2.6" fill="none" stroke="${INK}" stroke-width="3.6"/><ellipse cx="6" cy="0" rx="7.4" ry="2.6" fill="none" stroke="${C.gold}" stroke-width="1.8"/>
      </g>`;

    const face = `
      <ellipse cx="${headX + headR - 2}" cy="${headY + 1}" rx="3.2" ry="4.2" fill="${C.skin}" stroke="${INK}" stroke-width="${OUT}"/>
      <circle cx="${headX}" cy="${headY}" r="${headR}" fill="${C.skin}" stroke="${INK}" stroke-width="${OUT}"/>
      <path d="M${headX + headR - 3} ${headY - 6} Q${headX + headR + 2} ${headY + 2} ${headX + headR - 5} ${headY + 9} Q${headX + 3} ${headY + headR + 7} ${headX - headR + 4} ${headY + 7} Q${headX - 4} ${headY + 10} ${headX + 3} ${headY + 6} Q${headX + 9} ${headY + 3} ${headX + headR - 3} ${headY - 6}Z" fill="${C.hair}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M${headX - 9} ${headY - 7} q4 -3 8 -1" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      ${p.blink ? `<path d="M${headX - 8} ${headY - 1.5} q2.5 2 5 0" stroke="${INK}" stroke-width="1.7" fill="none" stroke-linecap="round"/>`
        : `<ellipse cx="${headX - 5.5}" cy="${headY - 1.5}" rx="3.1" ry="3.9" fill="${INK}"/><circle cx="${headX - 6.6}" cy="${headY - 3.1}" r="1.3" fill="#fff"/><circle cx="${headX - 4.6}" cy="${headY - 0.2}" r="0.6" fill="#fff"/>`}
      <circle cx="${headX - headR + 1.5}" cy="${headY + 2}" r="3.4" fill="#f2a08a" stroke="${INK}" stroke-width="1.3"/>
      ${p.ouch || p.open ? `<ellipse cx="${headX - 6}" cy="${headY + 7.5}" rx="2.2" ry="2.8" fill="${INK}"/><ellipse cx="${headX - 6}" cy="${headY + 8.8}" rx="1.3" ry="0.9" fill="#ff8a8a"/>` : `<path d="M${headX - 9.5} ${headY + 6.5} q4.5 4.5 9 0.5" stroke="${INK}" stroke-width="1.6" fill="#fff" stroke-linecap="round"/>`}
      <circle cx="${headX + 2}" cy="${headY + 3}" r="2.6" fill="#ff9aa2" opacity=".55"/>`;

    const ht = p.hatTilt ?? -8;
    const hatY = headY - headR + 2.6; // sits a little higher so the eyes show
    const hat = `<g transform="rotate(${ht} ${headX} ${hatY})">
      <path d="M${headX - 9} ${hatY} L${headX - 6} ${hatY - 17} Q${headX + 2} ${hatY - 20} ${headX + 9} ${hatY - 16} L${headX + 11} ${hatY}Z" fill="${C.hat}" stroke="${INK}" stroke-width="${OUT}" stroke-linejoin="round"/>
      <ellipse cx="${headX + 1}" cy="${hatY + 0.5}" rx="${headR + 5}" ry="3.6" fill="${C.hatD}" stroke="${INK}" stroke-width="${OUT}"/>
      <path d="M${headX - 8.4} ${hatY - 2.5} L${headX + 10.6} ${hatY - 2.5} L${headX + 10.2} ${hatY - 6.5} L${headX - 7.6} ${hatY - 6.5}Z" fill="${INK}"/>
      <rect x="${headX - 2}" y="${hatY - 7.5}" width="6" height="6" rx="1" fill="none" stroke="${C.gold}" stroke-width="1.6"/>
      <path d="M${headX + 9} ${hatY - 5} q12 -9 7 -21 q-8 9 -7 21Z" fill="#ff4d4d" stroke="${INK}" stroke-width="1.2"/>
      <path d="M${headX + 10} ${hatY - 6} q4 -8 5 -17" stroke="#ffd0d0" stroke-width=".9" fill="none"/></g>`;

    const shadowW = 17 - (p.lift || 0) / 2.5;
    const stars = p.ouch ? `<g font-size="9" fill="${C.gold}"><text x="${headX - 20}" y="${headY - 12}">✦</text><text x="${headX + 12}" y="${headY - 16}">✦</text></g>` : '';
    return `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      ${p.noShadow ? '' : `<ellipse cx="${hx}" cy="117" rx="${Math.max(6, shadowW)}" ry="2.6" fill="#000" opacity=".16"/>`}
      ${scarfOutline}${scarf}
      ${stroke(armB)}${stroke(legB)}${boot(legB.foot, p.legB[0] + p.legB[1])}
      ${coat}
      ${stroke(legF)}${boot(legF.foot, p.legF[0] + p.legF[1])}
      <g transform="translate(${headX} ${headY}) scale(1.27) translate(${-headX} ${-headY})">${face}${hat}</g>
      ${net}${stroke(armF)}<circle cx="${hxF}" cy="${hyF}" r="3.3" fill="${C.skin}" stroke="${INK}" stroke-width="1.3"/>
      ${stars}
    </svg>`;
  }

  // 8-frame run. legF/legB = [thigh angle, shin angle]; forward is positive.
  const TH = [34, 22, 4, -16, -30, -18, 8, 26];
  const SH = [30, 10, -12, -38, -62, -78, -40, 8];
  const RUN = TH.map((t, i) => {
    const j = (i + 4) % 8;
    return {
      legF: [t, SH[i]], legB: [TH[j], SH[j]],
      armB: [-t * 0.9, -t * 0.9 + 55], armF: [22 + t * 0.15, 78], net: -48 + t * 0.2,
      bob: [0, -1.2, -2.6, -1.2, 0, -1.2, -2.6, -1.2][i], wave: [0, 1.5, 3, 1.5, 0, -1.5, -3, -1.5][i], tail: [0, 1, 2, 1, 0, -1, -2, -1][i],
    };
  });
  const POSES = {
    jump: { open: true, legF: [55, -20], legB: [-15, -70], armB: [-130, -100], armF: [95, 140], net: -95, lift: 9, wave: 4, scarfLift: 6, tail: 4, hatTilt: -16, legScale: 0.95 },
    jump2: { open: true, legF: [70, 0], legB: [40, -60], armB: [-160, -150], armF: [150, 175], net: -150, lift: 12, wave: -3, scarfLift: 9, tail: 5, hatTilt: -22, blink: true },
    duck: { legF: [70, -60], legB: [20, -100], armB: [-30, 30], armF: [70, 110], net: -30, squash: 0.55, bob: 5, lean: 22, wave: 1, tail: -2, hatTilt: -4, legScale: 0.85 },
    hurt: { legF: [10, -20], legB: [-10, -30], armB: [-120, -80], armF: [130, 150], net: -120, bob: -2, wave: 3, hatTilt: 14, ouch: true },
    // swinging the net up to catch a drop (shown for a moment after each catch)
    swing0: { legF: [20, 10], legB: [-16, -38], armB: [-40, 10], armF: [150, 170], net: -170, bob: -2, wave: 2, tail: 1, hatTilt: -12 },
    swing1: { legF: [-16, -38], legB: [20, 10], armB: [-20, 30], armF: [120, 150], net: -140, bob: -1, wave: -1, tail: -1, hatTilt: -10 },
    // a little happy dance for the finish
    dance0: { legF: [25, 40], legB: [-25, -40], armB: [-150, -120], armF: [150, 120], net: -160, bob: -3, wave: 3, tail: 2, hatTilt: -18, blink: true },
    dance1: { legF: [-10, 15], legB: [10, -15], armB: [-120, -160], armF: [120, 160], net: -120, bob: 0, wave: -3, tail: -2, hatTilt: 6 },
  };
  window.LEP = { draw, RUN, POSES };
})();
