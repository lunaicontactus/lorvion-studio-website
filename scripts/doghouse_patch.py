"""
The doghouse doorway with nobody in it (12-11). The entrance pictures were
painted with REVEN at home; she was taken out of them, which left a blurred,
cat-shaped smudge, two white paw marks on the cushion and the doorway's right
edge rubbed away — seen the moment she walks out to the shutter.

This makes a small cover for each picture from that picture's own pixels:
the smudged inside of the doghouse is re-filled smoothly from the clean wall
round it (a Laplace fill: the warm glow on the left, the brown wall above);
the doorway's right edge is put back as the mirror of its left (the cat-head
cheek), a light rim on the frame side and shade inside; the frame beside it
is filled from the clean frame; the cushion's marked stripe is copied from
the stripe next to it. The base pictures are not changed; the cover is a
layer over them (src/scenes/entrance2.ts).

    python3 scripts/doghouse_patch.py [--debug dir]
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'images', 'entrance')

SPOTS = {
    'desktop': {
        'box': (2512, 1134, 2702, 1242),          # what the cover replaces
        'cushion': 1226,                           # the cushion's top: the fill stops here
        'edge': [(2668, 1134), (2675, 1158), (2679, 1184), (2678, 1208), (2675, 1228), (2676, 1242)],
        'wall': (2648, 1126),                      # a clean brown on the right of the inside
        'marks': {'to': (2584, 1226, 2614, 1238), 'shift': -21},
        'rim': 2.2,
    },
    'mobile': {
        'box': (1790, 2076, 1978, 2178),
        'cushion': 2163,
        'edge': [(1948, 2076), (1954, 2096), (1958, 2120), (1958, 2144), (1956, 2166), (1955, 2178)],
        'wall': (1930, 2066),
        'marks': {'to': (1864, 2163, 1895, 2176), 'shift': -24},
        'rim': 2.0,
    },
}


def edge_x(pts, y):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if y0 <= y <= y1:
            return x0 + (x1 - x0) * (y - y0) / (y1 - y0)
    return pts[-1][0] if y > pts[-1][1] else pts[0][0]


def laplace(img, unknown, iters=4000):
    """Fill the unknown pixels so the colour flows smoothly from the known ones round them."""
    a = img.copy()
    # A good start: the mean of the known pixels.
    a[unknown] = a[~unknown].mean(axis=0)
    for _ in range(iters):
        avg = 0.25 * (np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1))
        a[unknown] = avg[unknown]
    return a


def patch(name, s, debug=None):
    base = Image.open(os.path.join(ROOT, f'base_{name}.webp')).convert('RGB')
    W, H = base.size
    x0, y0, x1, y1 = s['box']
    # A frame of known pixels round the box for the fill to start from.
    M = 2
    region = np.asarray(base.crop((x0 - M, y0 - M, x1 + M, y1 + M)), dtype=np.float64)
    h, w = region.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w]
    gy, gx = ys + y0 - M, xs + x0 - M
    ex = np.vectorize(lambda y: float(edge_x(s['edge'], y)), otypes=[float])(gy)
    inbox = (gx >= x0) & (gx < x1) & (gy >= y0) & (gy < y1)
    d = gx - ex  # signed distance from the doorway's edge (> 0: the frame)
    above = gy < s['cushion']
    # The inside, filled up to just past the edge; on the right and at the floor, the wall's own brown.
    inside = inbox & above & (d < 2)
    wall = np.asarray(base.getpixel(s['wall']), dtype=np.float64)
    a = region.copy()
    a[(d >= 2) & above] = wall * 0.97
    a[(gy >= s['cushion']) & (gy < s['cushion'] + 3) & (d < 2)] = wall * 0.88
    a = laplace(a, inside)
    # The frame, filled from the clean frame round it, from just inside the edge.
    frame = inbox & (d > -2)
    b = region.copy()
    clean = (~inbox) & (gx > ex + 3)
    b[(d <= -2)] = b[clean].mean(axis=0)
    b = laplace(b, frame)
    # Across the edge: a smooth blend from the inside to the frame (no stair steps).
    t = np.clip((d + 1.2) / 2.4, 0, 1)
    t = (t * t * (3 - 2 * t))[..., None]
    mixed = a * (1 - t) + b * t
    out = region.copy()
    zone = inside | frame
    # Below the cushion's top the picture stays as it is, except on the frame side.
    zone = zone & (above | (d > -2))
    out = np.where(zone[..., None], np.where(above[..., None], mixed, b), out)
    # The rim: a soft light line on the frame side, a little shade just inside; it fades in from the ear.
    fade = np.clip((gy - s['edge'][0][1]) / 8, 0, 1)
    light = np.array([255, 244, 228], dtype=np.float64)
    kl = (np.exp(-((d - 0.9) / 1.1) ** 2) * 0.85 * fade)[..., None]
    out = np.where(inbox[..., None], out * (1 - kl) + light * kl, out)
    ks = (np.exp(-((d + 3.5) / 2.6) ** 2) * 0.18 * fade * above)[..., None]
    out = np.where(inbox[..., None], out * (1 - ks), out)
    # The grain of the painting back on the smooth fill.
    rng = np.random.default_rng(7)
    grain = rng.normal(0, 1.3, out.shape)
    out = np.where(zone[..., None], out + grain, out)
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).crop((M, M, M + (x1 - x0), M + (y1 - y0)))
    # The cushion's marked stripe, from the one beside it.
    m = s['marks']
    tx0, ty0, tx1, ty1 = m['to']
    src = base.crop((tx0 + m['shift'], ty0, tx1 + m['shift'], ty1))
    soft = Image.new('L', src.size, 0)
    ImageDraw.Draw(soft).rounded_rectangle([2, 2, src.size[0] - 3, src.size[1] - 3], radius=4, fill=255)
    soft = soft.filter(ImageFilter.GaussianBlur(1.6))
    img.paste(src, (tx0 - x0, ty0 - y0), soft)
    # The cover fades out over its last pixels, where it is the picture anyway.
    alpha = Image.new('L', img.size, 0)
    ImageDraw.Draw(alpha).rectangle([3, 3, img.size[0] - 4, img.size[1] - 4], fill=255)
    alpha = alpha.filter(ImageFilter.GaussianBlur(1.5))
    rgba = img.convert('RGBA')
    rgba.putalpha(alpha)
    path = os.path.join(ROOT, f'doghouse_empty_{name}.webp')
    rgba.save(path, 'WEBP', quality=90, method=6)
    print(name, {'x': round(x0 / W * 100, 4), 'y': round(y0 / H * 100, 4), 'w': round((x1 - x0) / W * 100, 4), 'h': round((y1 - y0) / H * 100, 4)}, os.path.getsize(path), 'bytes')
    if debug:
        pad = (70, 90, 40, 30)
        before = base.crop((x0 - pad[0], y0 - pad[1], x1 + pad[2], y1 + pad[3]))
        after = base.convert('RGBA')
        after.alpha_composite(rgba, (x0, y0))
        after = after.convert('RGB').crop((x0 - pad[0], y0 - pad[1], x1 + pad[2], y1 + pad[3]))
        sheet = Image.new('RGB', (before.size[0] * 2 + 10, before.size[1]), 'white')
        sheet.paste(before, (0, 0))
        sheet.paste(after, (before.size[0] + 10, 0))
        sheet.resize((sheet.size[0] * 2, sheet.size[1] * 2)).save(os.path.join(debug, f'doghouse_{name}.png'))


if __name__ == '__main__':
    dbg = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == '--debug' else None
    for n, s in SPOTS.items():
        patch(n, s, dbg)
