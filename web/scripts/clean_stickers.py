# Precise cut for the HD stickers: strip the white sticker band (and the thin line outside it),
# leave the character's own black line art as the edge, then wrap her in a 2px solid black edge so no
# light pixel ever touches the background. Originals in brand/ are not touched.
import os, glob, re
import numpy as np
from PIL import Image
from scipy import ndimage as nd

root = r"C:\Users\USER\Claude x Blender\hunch\web"
src = open(os.path.join(root, "src/Mascot.tsx"), encoding="utf8").read()
block = src[src.index("const STICKERS"):src.index("export type SlipMascot")]

def used(who):
    part = block[block.index(who + ":"):]
    return re.findall(r'"(\d\d-[a-z-]+)"', part[:part.index("},") + 2])

BAND = 26      # widest the white band can be (px at ~500px): the cut never reaches further in than this
EDGE = 2       # solid black edge width

def clean(path):
    im = np.array(Image.open(path).convert("RGBA")).astype(np.int16)
    rgb, a = im[..., :3], im[..., 3]
    mx, mn = rgb.max(-1), rgb.min(-1)
    outside = a < 128
    whiteish = (mn > 165) & (mx - mn < 45)                       # the sticker band: bright and grey/white
    near_out = nd.binary_dilation(outside, iterations=5)          # thin dark line hugging the outside
    allowed = outside | whiteish | (near_out & (mx < 120))
    # grow from the outside through band pixels only, at most BAND steps in
    cut = outside.copy()
    st = nd.generate_binary_structure(2, 1)
    for _ in range(BAND):
        nxt = nd.binary_dilation(cut, structure=st) & allowed
        if (nxt == cut).all(): break
        cut = nxt
    # pockets of band deeper in (hair loops, round sparkles): only the band's own pure white may be eaten there
    pure = (mn > 238) & (mx - mn < 12)
    for _ in range(140):
        nxt = nd.binary_dilation(cut, structure=st) & (allowed & (pure | outside | (near_out & (mx < 120))) | cut)
        if (nxt == cut).all(): break
        cut = nxt
    # white gaps between hair strands, closed in by line art: big pure-white blobs near her outline, in the hair area
    near_cut = nd.binary_dilation(cut, iterations=17)
    lab, n = nd.label(pure & ~cut)
    H = pure.shape[0]
    for i in range(1, n + 1):
        blob = lab == i
        if blob.sum() < 120: continue
        if nd.distance_transform_edt(blob).max() < 4: continue          # thin rings (earrings, highlights) stay
        ys = np.nonzero(blob)[0]
        if ys.mean() > H * 0.5: continue                               # clothes / hands live lower down
        xs = np.nonzero(blob)[1]; W = pure.shape[1]
        if 0.3 * W < xs.mean() < 0.65 * W and ys.mean() > H * 0.12: continue   # her white hair clip sits mid-head
        if not (blob & near_cut).any(): continue                        # clips, teeth, eyes sit deeper inside
        cut |= nd.binary_dilation(blob, iterations=1) & (mn > 200)      # take its soft rim too
    keep = ~cut
    keep = nd.binary_opening(keep, iterations=1)                  # drop 1px crumbs left on the rim
    lab, n = nd.label(keep)                                        # keep the character + nearby pieces (sparkles), drop specks
    if n:
        sizes = nd.sum(keep, lab, range(1, n + 1))
        keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 150])
    # pixels on her new edge that are still light get painted dark: zero white fringe
    inner_edge = keep & ~nd.binary_erosion(keep, iterations=1)
    out = im.copy()
    light = inner_edge & (mn > 120)
    out[light, :3] = 20
    # a solid black edge outside her
    ring = nd.binary_dilation(keep, iterations=EDGE) & ~keep
    out[ring, :3] = 12
    out[..., 3] = np.where(keep | ring, 255, 0)
    # soften only the outermost pixel so it isn't jaggy (black on black, so no colour fringe)
    soft = nd.binary_dilation(keep | ring, iterations=1) & ~(keep | ring)
    out[soft, :3] = 12
    out[soft, 3] = 110
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGBA")

total = 0
for who in ("haiko", "iiena"):
    od = os.path.join(root, "public/mascots/stickers-hd", who)
    for n in used(who):
        img = clean(os.path.join(root, f"brand/mascots/stickers-hd/{who}/{who}-{n}.png"))
        bb = img.getbbox(); img = img.crop(bb)
        dst = os.path.join(od, f"{who}-{n}.webp")
        img.save(dst, "WEBP", quality=90, method=6)
        total += os.path.getsize(dst)
print("done, KB", total // 1024)
