"""Generate every line in lines.json with Chatterbox, cloned from the trailer voices. Loads the model once.
   ../../../pudgy-moves/voice/.venv-clone/bin/python gen_voice.py [ids...]"""
import json, os, sys, torch, torchaudio
from chatterbox.tts import ChatterboxTTS
HERE = os.path.dirname(os.path.abspath(__file__))
REF = {w: os.path.join(HERE, f"../work/ref/{w}_ref.wav") for w in ("haiko", "iiena")}
EXAG = {"haiko": 0.6, "iiena": 0.45}
L = json.load(open(os.path.join(HERE, "lines.json")))
want = set(sys.argv[1:])
out = os.path.join(HERE, "public/voice"); os.makedirs(out, exist_ok=True)
m = ChatterboxTTS.from_pretrained(device="mps" if torch.backends.mps.is_available() else "cpu")
for vid in L.values():
    for lid, who, _, text in vid:
        if want and lid not in want: continue
        p = os.path.join(out, f"{lid}.wav")
        if not want and os.path.exists(p): continue
        torch.manual_seed(7)
        w = m.generate(text, audio_prompt_path=REF[who], cfg_weight=0.5, exaggeration=EXAG[who])
        torchaudio.save(p, w.cpu(), m.sr); print(lid, f"{w.shape[-1]/m.sr:.1f}s", flush=True)
