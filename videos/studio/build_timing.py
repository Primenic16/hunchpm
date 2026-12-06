# Lays every voice line on a timeline from its real length -> src/timing.json (the videos follow it).
# Pitch starts after the 10 s logo intro; the technical video starts straight away.
import json, os, wave

HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 30
GAP = 9          # frames between two lines
SCENE_GAP = 18   # extra breath when the scene changes
TAIL = 75        # end card hold after the last line
START = {"pitch": 300, "technical": 20}

L = json.load(open(os.path.join(HERE, "lines.json")))
out = {"fps": FPS}
for vid, lines in L.items():
    f = START[vid]
    rows, scenes, prev = [], {}, None
    for lid, who, sc, text in lines:
        p = os.path.join(HERE, "public", "voice", f"{lid}.wav")
        with wave.open(p) as w:
            dur = int(round(w.getnframes() / w.getframerate() * FPS)) + 3
        if prev is not None and sc != prev:
            f += SCENE_GAP
        rows.append({"id": lid, "speaker": who, "scene": sc, "text": text, "start": f, "dur": dur})
        s = scenes.setdefault(sc, {"scene": sc, "start": f, "end": f + dur})
        s["end"] = f + dur
        f += dur + GAP
        prev = sc
    total = f + TAIL
    sc_list = sorted(scenes.values(), key=lambda s: s["start"])
    for i, s in enumerate(sc_list):  # each scene runs until the next one starts
        s["end"] = sc_list[i + 1]["start"] if i + 1 < len(sc_list) else total
    out[vid] = {"total": total, "lines": rows, "scenes": sc_list}
    print(vid, f"{total / FPS:.1f}s", len(rows), "lines")
json.dump(out, open(os.path.join(HERE, "src", "timing.json"), "w"), indent=1)
