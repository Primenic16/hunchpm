# Lays the voice lines on a timeline from their real lengths -> src/timing.json (the video follows it).
# Missing voice files get a reading-speed estimate, so the animation can be built before the voices exist.
import json, os, wave

FPS = 30
GAP_SAME = 0.25    # pause between the two lines of one scene (s)
GAP_SCENE = 0.6    # extra pause when the scene changes
LEAD = 1.6         # logo moment before the first line
TAIL = 3.0         # end card after the last line
SCENE_OF = {"t01": 1, "t02": 1, "t03": 2, "t04": 2, "t05": 3, "t06": 3, "t07": 4, "t08": 4, "t09": 5, "t10": 5, "h01": 6, "h02": 6}  # 6 = "we help with every bet", plays after scene 2

here = os.path.dirname(os.path.abspath(__file__))
cfg = json.load(open(os.path.join(here, "voices.json"), encoding="utf8"))
t, lines, scenes, prev = LEAD, [], {}, None
for lid, line in cfg["lines"].items():
    wav = os.path.join(here, "public", "voice", lid + ".wav")
    if os.path.exists(wav):
        with wave.open(wav) as w: dur = w.getnframes() / w.getframerate()
    else:
        dur = 0.6 + len(line["text"].split()) * 0.33
    sc = SCENE_OF[lid]
    if prev is not None: t += GAP_SCENE if sc != prev else GAP_SAME
    lines.append({"id": lid, "speaker": line["voice"], "text": line["text"], "scene": sc,
                  "start": round(t * FPS), "dur": round(dur * FPS), "audio": os.path.exists(wav)})
    scenes.setdefault(sc, [round(t * FPS), 0])
    t += dur
    scenes[sc][1] = round(t * FPS)
    prev = sc
total = round((t + TAIL) * FPS)
# each scene runs from its first line (scene 1 from 0) to the next scene's first line
order = list(scenes)          # play order = script order (scene 6 sits between 2 and 3)
out_scenes = []
for i, sc in enumerate(order):
    a = 0 if i == 0 else scenes[sc][0] - round(0.35 * FPS)
    b = total if i == len(order) - 1 else scenes[order[i + 1]][0] - round(0.35 * FPS)
    out_scenes.append({"scene": sc, "from": a, "to": b})
json.dump({"fps": FPS, "total": total, "lines": lines, "scenes": out_scenes},
          open(os.path.join(here, "src", "timing.json"), "w"), indent=1)
print("total s", round(total / FPS, 1), "voiced", sum(l["audio"] for l in lines), "/", len(lines))
