// Prints every narrated sentence as JSON (used by tools/gen-voice.py).
import { STAGES } from '../app/js/content.js';
import { ALL_PHRASES } from '../app/js/phrases.js';
const out = new Set();
// most important first: kid-level slides, the quiz and screens, then the deeper levels
for (const st of STAGES) for (const sl of st.slides) out.add(sl.t);
ALL_PHRASES.forEach(t => out.add(t));
for (const st of STAGES) out.add(st.locked);
for (const st of STAGES) for (const sl of st.slides) out.add(sl.d2);
for (const st of STAGES) for (const sl of st.slides) out.add(sl.d3);
console.log(JSON.stringify([...out].map(t => t.replace(/[*⟦⟧]/g, ''))));
