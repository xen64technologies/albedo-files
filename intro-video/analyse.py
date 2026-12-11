"""Step 1: beats/onsets (librosa) + word-timed lyrics (faster-whisper) for public/audio/intro.mp3."""
import json, sys
import numpy as np, librosa
from faster_whisper import WhisperModel

SRC = 'public/audio/intro.mp3'
y, sr = librosa.load(SRC, sr=22050, mono=True)
dur = len(y) / sr
tempo, beats = librosa.beat.beat_track(y=y, sr=sr, units='time')
env = librosa.onset.onset_strength(y=y, sr=sr)
times = librosa.times_like(env, sr=sr)
on = librosa.onset.onset_detect(onset_envelope=env, sr=sr, units='time', backtrack=False)
z = (env - env.mean()) / env.std()
strength = {round(float(t), 3): round(float(z[np.argmin(abs(times - t))]), 2) for t in on}
strong = [t for t, s in strength.items() if s > 2.2]
expected = [2.72, 4.32, 7.52, 10.52, 13.12, 17.11, 20.32, 21.92]
matched = []
for e in expected:
    near = [(abs(t - e), t) for t in strength if abs(t - e) < 0.25]
    best = max(near, key=lambda p: strength[p[1]])[1] if near else None
    matched.append({'expected': e, 'onset': best, 'frame': round(best * 30) if best else None, 'strength': strength.get(best)})
rms = librosa.feature.rms(y=y)[0]; rt = librosa.times_like(rms, sr=sr)
loud = 20 * np.log10(rms + 1e-9)
fade = next((float(t) for t, l in zip(rt, loud) if t > 20 and l < loud.max() - 18), None)
json.dump({'duration': dur, 'frames': round(dur * 30), 'tempo': float(np.atleast_1d(tempo)[0]), 'beats': [round(float(b), 3) for b in beats],
           'onsets': strength, 'strong': strong, 'hits': matched, 'fade_from': fade}, open('public/audio/beats.json', 'w'), indent=1)
print(f'duration {dur:.3f}s  ({round(dur*30)} frames)  tempo {float(np.atleast_1d(tempo)[0]):.1f} bpm  fade from ~{fade:.2f}s')
for m in matched: print(f"  hit {m['expected']:5.2f} -> {m['onset']}  (frame {m['frame']}, strength {m['strength']})")

model = WhisperModel('medium.en', device='cpu', compute_type='int8')
y16, _ = librosa.load(SRC, sr=16000, mono=True)
segs, info = model.transcribe(y16.astype('float32'), language='en', word_timestamps=True, vad_filter=False, beam_size=5,
                              initial_prompt='Close the curtains, dim the light, the moon is only half tonight. One side sleeping, one side sees, a little red eye between the trees. Come and open the files with me, every secret wants to be free. This is Albedo Files.')
out = []
for s in segs:
    out.append({'start': round(s.start, 2), 'end': round(s.end, 2), 'text': s.text.strip(),
                'words': [{'w': w.word.strip(), 'start': round(w.start, 2), 'end': round(w.end, 2), 'p': round(w.probability, 2)} for w in (s.words or [])]})
json.dump(out, open('public/audio/lyrics.json', 'w'), indent=1)
print('\nLYRICS')
for s in out:
    print(f"  {s['start']:6.2f} - {s['end']:6.2f}  {s['text']}")
    print('      ' + '  '.join(f"{w['w']}@{w['start']:.2f}{'?' if w['p'] < 0.5 else ''}" for w in s['words']))
