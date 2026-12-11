"""
REVEN's entrance puppet (12-11): the studio cat's own side-view frame
(public/assets/images/crew-mochi/reven/idle/left/reven_idle_left_01.webp)
cut into the parts that move — body, four legs, tail, near ear — so the
entrance can walk her on four feet, swing the tail, twitch the ear and tap
the shutter with a front paw. Nothing is drawn or generated: every pixel is
the original frame's, only separated.

Each moving part keeps a strip of overlap with the body so no gap opens when
it turns a few degrees round its pivot. Writes the parts as WebP into
public/assets/images/crew-mochi/reven/rig/ and prints the TypeScript table
(frame coordinates, 468 x 420) for src/scenes/revenRig.ts.

    python3 scripts/reven_rig.py [--debug out.png]
"""
import json
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'images', 'crew-mochi', 'reven')
SRC = os.path.join(ROOT, 'idle', 'left', 'reven_idle_left_01.webp')
OUT = os.path.join(ROOT, 'rig')


def side(p, a, b):
    """> 0 when p is right of the line a→b (screen coordinates)."""
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])


def lerp_y(x, pts):
    """y of a polyline at x (flat beyond its ends)."""
    if x <= pts[0][0]:
        return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]


# The back's outline under the tail, left to right (the tail is above it).
BACK = [(304, 244), (312, 247), (330, 256), (345, 268), (357, 283), (365, 298), (369, 312), (372, 330)]
# The near ear: its base line, and the outer edge of its left outline (the far ear is beyond it).
EAR_BASE = ((134, 100), (252, 120))
EAR_LEFT = ((132, 100), (166, 44))
EAR_BAND = 14

# name: (x0, x1, overlap top, body cut, pivot) — a leg is everything in its columns below
# "overlap top"; the body loses what is below "body cut" there.
LEGS = {
    'leg_ff': (102, 141, 360, 376, (124, 366)),
    'leg_nf': (141, 214, 360, 374, (177, 366)),
    'leg_fr': (252, 286, 378, 388, (268, 382)),
    'leg_nr': (286, 368, 370, 382, (324, 374)),
}


def build(debug=None):
    im = Image.open(SRC).convert('RGBA')
    W, H = im.size
    px = im.load()
    parts = {k: Image.new('RGBA', (W, H)) for k in [*LEGS, 'tail', 'ear', 'body']}
    pp = {k: v.load() for k, v in parts.items()}
    for y in range(H):
        for x in range(W):
            c = px[x, y]
            if c[3] == 0:
                continue
            body = True
            for name, (x0, x1, top, cut, _) in LEGS.items():
                if x0 <= x < x1:
                    if y >= top:
                        pp[name][x, y] = c
                    if y >= cut:
                        body = False
            if x >= 304 and y < lerp_y(x, BACK):
                pp['tail'][x, y] = c
                body = False
            above = side((x, y), *EAR_BASE) < 0  # above the base line
            if above and side((x, y), *EAR_LEFT) > 0 and 130 <= x <= 256:
                pp['ear'][x, y] = c
                # The body keeps a band of the ear above its base, for the turn.
                band = side((x, y), EAR_BASE[0], EAR_BASE[1]) > -EAR_BAND * ((EAR_BASE[1][0] - EAR_BASE[0][0]) ** 2 + (EAR_BASE[1][1] - EAR_BASE[0][1]) ** 2) ** 0.5
                if not band:
                    body = False
            if body:
                pp['body'][x, y] = c
    os.makedirs(OUT, exist_ok=True)
    table = {}
    pivots = {**{k: v[4] for k, v in LEGS.items()}, 'tail': (320, 262), 'ear': (196, 108), 'body': (W / 2, H)}
    for name, img in parts.items():
        bb = img.getbbox()
        img.crop(bb).save(os.path.join(OUT, f'reven_rig_{name}.webp'), 'WEBP', lossless=True, quality=100, method=6)
        table[name] = {'x': bb[0], 'y': bb[1], 'w': bb[2] - bb[0], 'h': bb[3] - bb[1], 'px': pivots[name][0], 'py': pivots[name][1]}
    print(json.dumps(table))
    if debug:
        tint = {'leg_ff': (255, 0, 0), 'leg_nf': (255, 140, 0), 'leg_fr': (0, 160, 255), 'leg_nr': (0, 200, 120), 'tail': (170, 0, 255), 'ear': (255, 0, 160)}
        sheet = Image.new('RGBA', (W * 3, H), (235, 240, 255, 255))
        sheet.alpha_composite(parts['body'], (0, 0))
        over = Image.new('RGBA', (W, H), (235, 240, 255, 255))
        over.alpha_composite(im)
        d = ImageDraw.Draw(over)
        for name, col in tint.items():
            m = parts[name].split()[3].point(lambda a: 110 if a else 0)
            over.paste(Image.new('RGBA', (W, H), col + (255,)), (0, 0), m)
            p = table[name]
            d.ellipse([p['px'] - 4, p['py'] - 4, p['px'] + 4, p['py'] + 4], fill=(0, 0, 0))
        sheet.alpha_composite(over, (W, 0))
        # Re-assembled from the parts: must match the frame.
        re = Image.new('RGBA', (W, H), (235, 240, 255, 255))
        for name in ['leg_ff', 'leg_fr', 'leg_nf', 'leg_nr', 'tail', 'body', 'ear']:
            re.alpha_composite(parts[name])
        sheet.alpha_composite(re, (W * 2, 0))
        sheet.save(debug)


if __name__ == '__main__':
    build(sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == '--debug' else None)
