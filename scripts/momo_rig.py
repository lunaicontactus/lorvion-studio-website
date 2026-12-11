"""
MOMO at the guestbook mailbox, in parts (12-11).

The guestbook showed MOMO as wave/front frame 01 — the squashed end of that
set's squash-and-stretch bounce (content 1.25 wide for 1 tall; MOMO herself
is about 0.98) — so as a still she looked pressed flat. She is now drawn from
her reference idle frame (idle/front 01), and so she can act when a letter
goes in, that frame is cut into the parts that move:

  body   — everything else; under the letter, the paws and the star the body is
           filled smoothly from the pink round it, so a part can lift a little
  hold   — the letter she holds and the two paws holding it
  star   — the star on her head
  happy  — her eyes closed in a smile (^ ^): the eyes painted over with her own
           pink and two arcs in her own eye colour

Nothing here is generated or redrawn from outside: every pixel is from the
idle frame, except the two arcs of the smile.

    python3 scripts/momo_rig.py [--debug dir]
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(__file__)
MOMO = os.path.join(HERE, '..', 'public', 'assets', 'images', 'crew-mochi', 'momo')
SRC = os.path.join(MOMO, 'idle', 'front', 'momo_idle_front_01.webp')
OUT = os.path.join(MOMO, 'rig')

# Measured on the 468 x 420 frame.
LETTER = (156, 246, 319, 364)          # the letter (with its base) — a rounded box
PAWS = [((134, 311), 42), ((340, 311), 41)]
STAR_BOX = (84, 72, 202, 172)
EYES = [((176, 202), 18), ((300, 202), 18)]
LEFT_PIVOT = (237, 300)                 # hold: rotates about the middle of the letter


def laplace(a, unknown, iters=3000):
    a = a.copy()
    a[unknown] = a[~unknown].mean(axis=0)
    for _ in range(iters):
        avg = 0.25 * (np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1))
        a[unknown] = avg[unknown]
    return a


def soft(mask_img, grow=2, blur=0.8):
    m = mask_img.filter(ImageFilter.MaxFilter(grow * 2 + 1)) if grow else mask_img
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


def save(img, name):
    os.makedirs(OUT, exist_ok=True)
    bb = img.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
    part = img.crop(bb)
    path = os.path.join(OUT, f'momo_rig_{name}.webp')
    part.save(path, 'WEBP', lossless=True, quality=100, method=6)
    print(f"  {name}: {{ x: {bb[0]}, y: {bb[1]}, w: {bb[2] - bb[0]}, h: {bb[3] - bb[1]} }}", os.path.getsize(path), 'bytes')
    return bb


def main(debug=None):
    src = Image.open(SRC).convert('RGBA')
    W, H = src.size
    arr = np.asarray(src, dtype=np.float64)

    # hold: the letter and the paws
    hold_m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(hold_m)
    d.rounded_rectangle(LETTER, radius=16, fill=255)
    for (cx, cy), r in PAWS:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    hold_m = soft(hold_m, 1, 0.7)

    # star: its yellow and orange, inside its box
    rgb = arr[..., :3]
    yellow = (rgb[..., 0] > 190) & (rgb[..., 1] > 120) & (rgb[..., 2] < 175) & (rgb[..., 1] - rgb[..., 2] > 45)
    box = np.zeros((H, W), bool)
    x0, y0, x1, y1 = STAR_BOX
    box[y0:y1, x0:x1] = True
    star_m = Image.fromarray(((yellow & box) * 255).astype(np.uint8))
    star_m = star_m.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(3))  # close the gaps
    # and its warm glow round the edge
    star_m = soft(star_m, 8, 1.2)

    def part(mask):
        out = src.copy()
        a = np.asarray(out).copy()
        a[..., 3] = (a[..., 3].astype(np.float64) * np.asarray(mask, dtype=np.float64) / 255).astype(np.uint8)
        return Image.fromarray(a)

    hold = part(hold_m)
    star = part(star_m)

    # body: holes filled from the pink round them. The colour comes only from pixels she covers fully
    # (the transparent ones round her are black and would grey the fill); the cover is filled on its own.
    holes = (np.asarray(hold_m) > 8) | (np.asarray(star_m) > 8)
    solid = arr[..., 3] > 230
    col = laplace(arr[..., :3], holes | ~solid)
    cov = laplace(arr[..., 3:], holes)
    filled = np.concatenate([np.where((holes | ~solid)[..., None], col, arr[..., :3]), np.where(holes[..., None], cov, arr[..., 3:])], axis=2)
    body = Image.fromarray(np.clip(filled, 0, 255).astype(np.uint8))

    # happy: the eyes painted over with her pink, then ^ ^ in her eye colour
    eye_col = tuple(int(v) for v in arr[202, 170, :3])  # the dark of her left eye
    eyes_m = np.zeros((H, W), bool)
    yy, xx = np.mgrid[0:H, 0:W]
    for (cx, cy), r in EYES:
        eyes_m |= (xx - cx) ** 2 + (yy - cy) ** 2 <= (r + 6) ** 2
    skin = laplace(arr[..., :3], eyes_m)
    happy = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    cover = np.zeros((H, W, 4), np.float64)
    cover[..., :3] = skin
    cover[..., 3] = np.where(eyes_m, 255, 0)
    happy = Image.fromarray(np.clip(cover, 0, 255).astype(np.uint8))
    # soft edge on the cover
    a = happy.getchannel('A').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.5))
    happy.putalpha(a)
    S = 4  # draw the arcs at 4x and bring them down, for smooth edges
    big = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    g = ImageDraw.Draw(big)
    for (cx, cy), r in EYES:
        g.arc([(cx - 14) * S, (cy - 8) * S, (cx + 14) * S, (cy + 16) * S], start=200, end=340, fill=eye_col + (255,), width=6 * S)
    arcs = big.resize((W, H), Image.LANCZOS)
    happy.alpha_composite(arcs)

    print('PARTS (frame 468 x 420)')
    boxes = {}
    for name, img in (('body', body), ('hold', hold), ('star', star), ('happy', happy)):
        boxes[name] = save(img, name)

    if debug:
        sheet = Image.new('RGBA', (W * 4, H), (205, 232, 255, 255))
        whole = body.copy()
        whole.alpha_composite(hold)
        whole.alpha_composite(star)
        lifted = body.copy()
        lifted.alpha_composite(hold, (0, -6))
        lifted.alpha_composite(star.rotate(8, center=(140, 150)))
        joy = lifted.copy()
        joy.alpha_composite(happy)
        for i, im in enumerate((src, whole, lifted, joy)):
            sheet.alpha_composite(im, (i * W, 0))
        sheet.convert('RGB').save(os.path.join(debug, 'momo_rig.png'))


if __name__ == '__main__':
    main(sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == '--debug' else None)
