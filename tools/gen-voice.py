#!/usr/bin/env python3
"""Pre-records all narration into app/audio/<key>.mp3 + app/audio/index.json (word timings for highlighting).
Engine: Gemini TTS (natural Israeli Hebrew; needs GEMINI_API_KEY in the environment or in ../therapist-mvp/.env),
with Edge's he-IL-HilaNeural as a fallback (--engine edge). Only new/changed sentences (or a new voice) are recorded.
Usage: python3 tools/gen-voice.py [--engine gemini|edge] [--voice Leda]"""
import asyncio, base64, json, os, re, subprocess, sys, time, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'app', 'audio')
ENGINE = sys.argv[sys.argv.index('--engine') + 1] if '--engine' in sys.argv else 'gemini'
# each model has its own small free daily quota, so we move down the list when one runs out
MODELS = ['gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts', 'gemini-3.8-flash-lite-tts']
GEMINI_MODEL = MODELS[0]
VOICE = sys.argv[sys.argv.index('--voice') + 1] if '--voice' in sys.argv else ('Leda' if ENGINE == 'gemini' else 'he-IL-HilaNeural')
VOICE_ID = f'gemini:{VOICE}' if ENGINE == 'gemini' else VOICE
class OutOfQuota(Exception): pass

def key(text):  # FNV-1a 32-bit over UTF-8, same as app/js/speech.js
    h = 0x811c9dc5
    for b in text.encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xffffffff
    return format(h, '08x')

def gemini_key():
    k = os.environ.get('GEMINI_API_KEY')
    if k: return k
    env = os.path.join(os.path.dirname(ROOT), 'therapist-mvp', '.env')
    for line in open(env):
        if line.startswith('GEMINI_API_KEY='): return line.split('=', 1)[1].strip()
    raise SystemExit('GEMINI_API_KEY not found')

def gemini(text, path):
    # plain Hebrew text only: a style instruction would be read aloud (Hebrew) or give an accent (English)
    global MODELS
    body = {"contents": [{"parts": [{"text": text}]}],
            "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}}}}
    while MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODELS[0]}:generateContent?key={gemini_key()}"
        for attempt in range(4):
            try:
                req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
                r = json.load(urllib.request.urlopen(req, timeout=300))
                pcm = base64.b64decode(r['candidates'][0]['content']['parts'][0]['inlineData']['data'])
                if pcm[:4] == b'RIFF': pcm = pcm[44:]
                subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', '-', '-b:a', '64k', path], input=pcm, check=True)
                return len(pcm) / 48000
            except urllib.error.HTTPError as e:
                msg = e.read().decode(errors='ignore')
                if e.code == 429 and ('free_tier_requests' in msg or 'PerDay' in msg):
                    print(f'  daily quota used up on {MODELS[0]}', flush=True); break
                time.sleep(15 * (attempt + 1))
            except (urllib.error.URLError, TimeoutError, KeyError) as e:
                time.sleep(15 * (attempt + 1))
        MODELS = MODELS[1:]
    raise OutOfQuota()

def estimate_words(text, dur):
    # no word timestamps from Gemini: spread the words over the clip by length, with pauses at punctuation
    words = text.split()
    w = [len(re.sub(r'[^\w]', '', x)) + 1 + (3 if re.search(r'[.!?,:]$', x) else 0) for x in words]
    start, span = 0.15, max(0.5, dur - 0.4)
    out, acc = [], 0
    for x, wt in zip(words, w):
        out.append([round((start + span * acc / sum(w)) * 1000), re.sub(r'[^\w\-]', '', x)])
        acc += wt
    return out

async def edge(text, path):
    import edge_tts
    words = []
    c = edge_tts.Communicate(text, VOICE, rate='-4%', boundary='WordBoundary')
    with open(path, 'wb') as f:
        async for ch in c.stream():
            if ch['type'] == 'audio': f.write(ch['data'])
            elif ch['type'] == 'WordBoundary': words.append([round(ch['offset'] / 10000), ch['text']])
    return words

def main():
    texts = json.loads(subprocess.check_output(['node', os.path.join(ROOT, 'tools', 'list-texts.mjs')]))
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, 'index.json')
    old = json.load(open(idx_path)) if os.path.exists(idx_path) else {}
    idx, made = {}, 0
    for n, t in enumerate(texts):
        k = key(t)
        mp3 = os.path.join(OUT, k + '.mp3')
        if k in old and os.path.exists(mp3) and (old[k].get('voice') == VOICE_ID or '--missing-only' in sys.argv):
            idx[k] = old[k]; continue
        print(f'[{n + 1}/{len(texts)}] {t[:50]}', flush=True)
        if ENGINE == 'gemini':
            try:
                dur = gemini(t, mp3 + '.tmp.mp3')
            except OutOfQuota:
                print('out of free quota for today; keeping the old recordings for the rest', flush=True)
                for t2 in texts:  # keep whatever exists for sentences not redone yet
                    k2 = key(t2)
                    if k2 not in idx and k2 in old: idx[k2] = old[k2]
                break
            os.replace(mp3 + '.tmp.mp3', mp3)
            idx[k] = {'voice': VOICE_ID, 'words': estimate_words(t, dur)}
        else:
            idx[k] = {'voice': VOICE_ID, 'words': asyncio.run(edge(t, mp3))}
        made += 1
        json.dump({**old, **idx}, open(idx_path, 'w'), ensure_ascii=False)  # save progress as we go
    for f in os.listdir(OUT):
        if f.endswith('.mp3') and f[:-4] not in idx: os.remove(os.path.join(OUT, f))
    json.dump(idx, open(idx_path, 'w'), ensure_ascii=False)
    print(f'{len(texts)} sentences, {made} recorded now, voice {VOICE_ID}')

main()
