// One icon set for the whole app: ink outline, 24×24, stroke 2.5, round caps (matches the leprechaun's line).
const INK = '#1f2a44';
const P = {
  pause: '<rect x="6.5" y="5" width="3.6" height="14" rx="1.4" fill="currentColor" stroke="none"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.4" fill="currentColor" stroke="none"/>',
  hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" fill="#ffd93d"/>',
  sound: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none"/>',
  mute: '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none"/>',
  search: '<circle cx="10.5" cy="10.5" r="6" fill="#fff"/><path d="M15 15l5.5 5.5" fill="none"/>',
  gear: '<circle cx="12" cy="12" r="3.2" fill="none"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M5.5 18.5l1.9-1.9M16.6 7.4l1.9-1.9" fill="none"/><circle cx="12" cy="12" r="6.4" fill="none"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="#ffd93d"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none"/>',
  map: '<path d="M3.5 6.5l5.5-2.5 6 2.5 5.5-2.5v13.5L15 20l-6-2.5-5.5 2.5Z" fill="#bfe6ff"/><path d="M9 4v13.5M15 6.5V20" fill="none"/>',
  restart: '<path d="M5 12a7 7 0 1 0 2.1-5" fill="none"/><path d="M4.5 3.5v4h4" fill="none"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" fill="none"/>',
  rotate: '<path d="M18.5 9A7 7 0 0 0 5.6 8M5.5 15a7 7 0 0 0 12.9 1" fill="none"/><path d="M5 4v4h4M19 20v-4h-4" fill="none"/>',
  next: '<path d="M14.5 5.5L8 12l6.5 6.5" fill="none"/>',      // RTL "next" points left
  prev: '<path d="M9.5 5.5L16 12l-6.5 6.5" fill="none"/>',
  play: '<path d="M16 5.5v13L6.5 12Z" fill="currentColor"/>',  // RTL play triangle points left
  deeper: '<circle cx="10.5" cy="10.5" r="6" fill="#fff"/><path d="M15 15l5.5 5.5M10.5 8v5M8 10.5h5" fill="none"/>',
  sun: '<circle cx="12" cy="12" r="5.2" fill="#ffd93d"/><path d="M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8M4.8 19.2l1.8-1.8M17.4 6.6l1.8-1.8" fill="none"/>',
  drop: '<path d="M12 2.8C15 7 18 10 18 14a6 6 0 0 1-12 0c0-4 3-7 6-11.2Z" fill="#3fa9f5"/><path d="M9.5 14.5a2.6 2.6 0 0 0 2 2.4" fill="none" stroke="#fff"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" fill="#fff"/><circle cx="12" cy="12" r="3.4" fill="#b061f0"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  coin: '<circle cx="12" cy="12" r="8.5" fill="#ffd24a" stroke="#b8860b"/><path d="M12 8.5v7M9.5 12h5" stroke="#b8860b" fill="none"/>',
  hand: '<path d="M10 13V5.5a1.6 1.6 0 0 1 3.2 0V11l4.3.9c1 .2 1.6 1.1 1.5 2.1l-.6 4.3A2.4 2.4 0 0 1 16 20.4h-4.6a2.4 2.4 0 0 1-2-1.1L6.3 14.6a1.4 1.4 0 0 1 2.1-1.8L10 14" fill="#ffe0c2"/>',
  voice: '<path d="M4 5.5h16v10H11l-4.5 3.5v-3.5H4Z" fill="#fff"/><path d="M8 9.5h8M8 12.5h5" fill="none"/>',
  voiceoff: '<path d="M4 5.5h16v10H11l-4.5 3.5v-3.5H4Z" fill="#eef1f6"/><path d="M3 3l18 18" fill="none"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1-4.5-4.2 6.1-.8Z" fill="#ffc928"/>',
};
export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:${INK}">${P[name] || ''}</svg>`;
}
// Fill every element with data-icon="name" (static markup in index.html).
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon) + (el.dataset.label ? `<span>${el.dataset.label}</span>` : ''); });
}

// The same icon, placed inside an outer SVG at (x, y) with a size, for map nodes and art.
export function iconAt(name, x, y, size, color = INK, sw = 2.5) {
  return `<svg x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" style="color:${color}">${P[name] || ''}</svg>`;
}
