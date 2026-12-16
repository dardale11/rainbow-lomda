#!/usr/bin/env python3
"""Pre-records all narration with a natural Hebrew neural voice (Microsoft Edge read-aloud voices, via edge-tts).
Writes app/audio/<key>.mp3 and app/audio/index.json with word timings for highlighting.
Only new or changed sentences are generated. Usage: python3 tools/gen-voice.py [--voice he-IL-HilaNeural]"""
import asyncio, json, os, subprocess, sys
import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'app', 'audio')
VOICE = sys.argv[sys.argv.index('--voice') + 1] if '--voice' in sys.argv else 'he-IL-HilaNeural'
RATE = '-4%'

def key(text):  # FNV-1a 32-bit over UTF-8, same as app/js/speech.js
    h = 0x811c9dc5
    for b in text.encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xffffffff
    return format(h, '08x')

async def gen(text, path):
    words = []
    c = edge_tts.Communicate(text, VOICE, rate=RATE, boundary='WordBoundary')
    with open(path, 'wb') as f:
        async for ch in c.stream():
            if ch['type'] == 'audio':
                f.write(ch['data'])
            elif ch['type'] == 'WordBoundary':
                words.append([round(ch['offset'] / 10000), ch['text']])
    return words

async def main():
    texts = json.loads(subprocess.check_output(['node', os.path.join(ROOT, 'tools', 'list-texts.mjs')]))
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, 'index.json')
    old = json.load(open(idx_path)) if os.path.exists(idx_path) else {}
    idx, made = {}, 0
    for t in texts:
        k = key(t)
        mp3 = os.path.join(OUT, k + '.mp3')
        if k in old and os.path.exists(mp3) and old[k].get('voice') == VOICE:
            idx[k] = old[k]; continue
        idx[k] = {'voice': VOICE, 'words': await gen(t, mp3)}
        made += 1
    for f in os.listdir(OUT):  # drop recordings of sentences that no longer exist
        if f.endswith('.mp3') and f[:-4] not in idx:
            os.remove(os.path.join(OUT, f))
    json.dump(idx, open(idx_path, 'w'), ensure_ascii=False)
    print(f'{len(texts)} sentences, {made} recorded now, voice {VOICE}')

asyncio.run(main())
