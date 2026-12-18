// Prints every narrated sentence as JSON (used by tools/gen-voice.py).
import { STAGES } from '../app/js/content.js';
import { ALL_PHRASES } from '../app/js/phrases.js';
const out = new Set();
for (const st of STAGES) {
  out.add(st.locked);
  for (const sl of st.slides) [sl.t, sl.d2, sl.d3].forEach(t => out.add(t));
}
ALL_PHRASES.forEach(t => out.add(t));
console.log(JSON.stringify([...out].map(t => t.replace(/[*⟦⟧]/g, ''))));
