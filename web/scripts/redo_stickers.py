# Turns ChatGPT's redrawn no-background stickers (brand/mascots/redo/<who>/*.png) into:
#   brand/mascots/svg-v2/<who>/*.svg          true vector, traced, no background
#   public/mascots/stickers-v2/<who>/*.webp   what the app shows (512 px, full-quality alpha: no speckles on the edge)
# Usage: python scripts/redo_stickers.py haiko [iiena]
import os, sys
import numpy as np
from PIL import Image
import vtracer

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for who in sys.argv[1:]:
    src = os.path.join(root, "brand/mascots/redo", who)
    svg_dir = os.path.join(root, "brand/mascots/svg-v2", who)
    web_dir = os.path.join(root, "public/mascots/stickers-v2", who)
    os.makedirs(svg_dir, exist_ok=True); os.makedirs(web_dir, exist_ok=True)
    kb = 0
    for f in sorted(os.listdir(src)):
        if not (f.startswith(who + "-") and f.endswith(".png")): continue
        name = f[:-4]
        im = np.array(Image.open(os.path.join(src, f)).convert("RGBA")).astype(np.float32)
        a = im[..., 3]
        # the generator leaves her ~98% opaque: make the body fully solid, keep a soft 1-2 px edge
        a = np.clip((a - 40) * 255 / 170, 0, 255)
        im[..., 3] = a
        im[a == 0, :3] = 0
        img = Image.fromarray(im.astype(np.uint8), "RGBA")
        img = img.crop(img.getbbox())
        png = os.path.join(svg_dir, name + "_solid.png")
        img.save(png)
        vtracer.convert_image_to_svg_py(png, os.path.join(svg_dir, name + ".svg"), colormode="color", hierarchical="stacked",
                                        mode="spline", filter_speckle=4, color_precision=7, layer_difference=12,
                                        corner_threshold=60, length_threshold=4.0, splice_threshold=45, path_precision=2)
        os.remove(png)
        web = img.copy(); web.thumbnail((1024, 1024) if who == "duo" else (512, 512), Image.LANCZOS)
        dst = os.path.join(web_dir, name + ".webp")
        web.save(dst, "WEBP", quality=90, alpha_quality=100, method=6)
        kb += os.path.getsize(dst) // 1024
    print(who, "webp KB", kb)
