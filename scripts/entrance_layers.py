"""EUNGARAGE 2.0 entrance: the approved picture, taken apart into layers.

The approved design (assets/brand-v2/source/entrance_approved.png, 1672x941,
the user's own image) is not used as one flat background. It is split into
what moves and what is touched:

  base_desktop.webp   the building, sky, wall, bench, flowers, mailbox,
                      doghouse — with the painted top bar cut off, the painted
                      tagline and button removed (they are real HTML now), the
                      painted sleeping cat removed (REVEN is the real sprite),
                      and the doorway behind the shutter painted as a warm lit
                      interior (what shows as the shutter rolls up)
  base_mobile.webp    the same building on a 9:16 plate: the middle of the
                      picture, with the night sky continued above and the
                      paving continued below (drawn here, not filtered)
  shutter.webp        the pink roll shutter, its own layer (rolls up)
  sign.webp           the EUNGARAGE sign with its bow, its own layer (glows)

Prints the placements (percent of each plate) that src/data/alley.ts uses.

    python3 scripts/entrance_layers.py
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
import os
# 11-26: the 2x remaster (ElevenLabs, aligned to the approved picture and given
# back its colours: assets/brand-v2/source/entrance_hd.png). S scales every
# measurement below, so the layers sit exactly where the 1x ones did.
S = int(os.environ.get('ENTRANCE_SCALE', '2'))
SRC = ROOT / ('assets/brand-v2/source/entrance_hd.png' if S == 2 else 'assets/brand-v2/source/entrance_approved.png')
OUT = ROOT / 'public/assets/images/entrance'
OUT.mkdir(parents=True, exist_ok=True)

TOP = 70 * S  # the painted top bar ends here
src = Image.open(SRC).convert('RGB')
W, H0 = src.size
plate = src.crop((0, TOP, W, H0))
H = plate.height  # 871

# Source rectangles, in plate coordinates (source y - TOP).
SHUTTER = (528 * S, 314 * S - TOP, 1142 * S, 678 * S - TOP)        # x0, y0, x1, y1
SHUTTER_R = 64 * S                                        # arched top corners
SIGN = (606 * S, 0, 1064 * S, 282 * S - TOP)                      # sign + bow
MAILBOX = (1267 * S, 367 * S - TOP, 1380 * S, 487 * S - TOP)
DOGHOUSE_DOOR = (1247 * S, 607 * S - TOP, 1340 * S, 687 * S - TOP)
CAT = (1256 * S, 638 * S - TOP, 1344 * S, 684 * S - TOP)              # the painted sleeping cat
TEXT = (585 * S, 700 * S - TOP, 1090 * S, 895 * S - TOP)              # painted tagline + button
LAMPS = [(453 * S, 322 * S - TOP), (1217 * S, 322 * S - TOP)]
WINDOW = (310 * S, 430 * S - TOP)


def arch_mask(w: int, h: int, r: int, scale: int = 4) -> Image.Image:
    m = Image.new('L', (w * scale, h * scale), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle((0, 0, w * scale - 1, (h + r) * scale), radius=r * scale, fill=255)
    return m.resize((w, h), Image.LANCZOS)


def interior(w: int, h: int) -> Image.Image:
    """A warm, lit doorway: what is behind the shutter."""
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(-1, 1, w)[None, :]
    top = np.array([246, 188, 190]); mid = np.array([255, 216, 204]); low = np.array([255, 232, 214])
    col = np.where(y[..., None] < 0.55, top + (mid - top) * (y[..., None] / 0.55), mid + (low - mid) * ((y[..., None] - 0.55) / 0.45))
    vign = 1 - 0.18 * (x[..., None] ** 2)
    glow = np.exp(-((x[..., None] * 1.1) ** 2 + ((y[..., None] - 0.35) * 2.2) ** 2)) * 22
    a = np.clip(col * vign + glow, 0, 255).astype(np.uint8)
    return Image.fromarray(a, 'RGB')


# ── shutter layer ──────────────────────────────────────────────────────────
x0, y0, x1, y1 = SHUTTER
sw, sh = x1 - x0, y1 - y0
shutter = plate.crop(SHUTTER).convert('RGBA')
shutter.putalpha(arch_mask(sw, sh, SHUTTER_R))
shutter.save(OUT / 'shutter.webp', 'WEBP', quality=90, method=6)

# ── sign layer (feathered, so a glow on it never shows a box) ─────────────
sx0, sy0, sx1, sy1 = SIGN
sign = plate.crop(SIGN).convert('RGBA')
mk = Image.new('L', sign.size, 0)
ImageDraw.Draw(mk).rounded_rectangle((10 * S, 6 * S, sign.width - 10 * S, sign.height - 8 * S), radius=70 * S, fill=255)
sign.putalpha(mk.filter(ImageFilter.GaussianBlur(6 * S)))
sign.save(OUT / 'sign.webp', 'WEBP', quality=90, method=6)

# ── the base ──────────────────────────────────────────────────────────────
base = np.asarray(plate).copy()
# 1) behind the shutter: a lit doorway, under the same arch
inner = Image.fromarray(base[y0:y1, x0:x1].copy())
lit = interior(sw, sh)
inner.paste(lit, (0, 0), arch_mask(sw, sh, SHUTTER_R))
base[y0:y1, x0:x1] = np.asarray(inner)
# 2) the painted tagline, button and sleeping cat: removed by inpainting
mask = np.zeros(base.shape[:2], np.uint8)
for (a, b, c, d) in (TEXT, CAT):
    mask[b:d, a:c] = 255
base = cv2.inpaint(base, mask, 9 * S, cv2.INPAINT_TELEA)
base_img = Image.fromarray(base)
base_img.save(OUT / 'base_desktop.webp', 'WEBP', quality=88, method=6)

# ── the 9:16 plate ─────────────────────────────────────────────────────────
MW, MH = 1080 * S, 1920 * S
CX0 = 360 * S                    # the middle of the picture: window to doghouse
CTOP = 470 * S                   # where the building sits on the tall plate
mob = Image.new('RGB', (MW, MH))
# night sky above: the picture's own top colours, carried up, with stars
# per column: the colour of the picture's own top row (sky where it is sky;
# above the roof, the sky beside it), so the seam has no line in it
toprow = np.asarray(plate.crop((CX0, 0, CX0 + MW, 4 * S))).astype(float).mean(axis=0)
dark = toprow.mean(axis=1) < 150
base_sky = np.median(toprow[dark], axis=0) if dark.any() else np.array([60, 52, 110])
fill = np.where(dark[:, None], toprow, base_sky)
fill = cv2.GaussianBlur(fill[None].astype(np.float32), (0, 0), 40 * S)[0]
sky_top = np.array([30, 27, 68])
yy = np.linspace(0, 1, CTOP + 40 * S)[:, None, None]
sky = sky_top + (fill[None, :, :] - sky_top) * yy ** 1.6
sky_img = Image.fromarray(np.clip(sky, 0, 255).astype(np.uint8), 'RGB')
d = ImageDraw.Draw(sky_img)
rng = np.random.default_rng(7)
for _ in range(90):
    x, y = int(rng.integers(0, MW)), int(rng.integers(0, CTOP))
    r = float(rng.choice([1, 1, 1.5, 2, 3])) * S
    d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 250, 235))
mob.paste(sky_img, (0, 0))
# the building
mid = base_img.crop((CX0, 0, CX0 + MW, H))   # the cleaned base: no painted text, cat or shutter
mob.paste(mid, (0, CTOP))
# feather the sky seam, only in the columns where the picture's top is sky
# (the roof's ribbon reaches the top edge and must stay crisp)
seam = np.asarray(mob).astype(float)
skyarr = np.asarray(sky_img).astype(float)
is_sky = (np.asarray(mid.crop((0, 0, MW, 8 * S))).astype(float).mean(axis=(0, 2)) < 150)[:, None]
for i in range(40 * S):
    t = (i / (40 * S)) ** 0.8
    seam[CTOP + i] = np.where(is_sky, seam[CTOP + i] * t + skyarr[CTOP + i] * (1 - t), seam[CTOP + i])
mob = Image.fromarray(np.clip(seam, 0, 255).astype(np.uint8))
# paving below: the picture's own bottom row colours, continued and softened
# paving below: the paving's own colour (from the clear middle, not the
# flower corners), easing a little pinker, with a soft stone mottle
rows = MH - (CTOP + H)
stone = np.asarray(plate.crop((CX0 + 300 * S, H - 60 * S, CX0 + 780 * S, H))).astype(float).reshape(-1, 3).mean(axis=0)
fade = np.linspace(0, 1, rows)[:, None, None]
pave = stone * (1 - fade * 0.3) + np.array([246, 212, 222]) * fade * 0.3
noise = cv2.GaussianBlur(np.random.default_rng(3).normal(0, 6, (rows, MW)).astype(np.float32), (0, 0), 9 * S)[..., None]
pave = (pave + noise) * np.ones((1, MW, 1))
mob.paste(Image.fromarray(np.clip(pave, 0, 255).astype(np.uint8)), (0, CTOP + H))
# feather the paving seam over 70 px
arr = np.asarray(mob).astype(float)
for i in range(70 * S):
    t = i / (70 * S)
    yv = CTOP + H - 70 * S + i
    arr[yv] = arr[yv] * (1 - t) + pave[0] * t
mob = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
mob.save(OUT / 'base_mobile.webp', 'WEBP', quality=88, method=6)


def pct(v: float, of: float) -> float:
    return round(v / of * 100, 2)


def place(rect, pw, ph, dx=0, dy=0):
    a, b, c, e = rect
    return dict(left=pct(a - dx, pw), top=pct(b + dy, ph), width=pct(c - a, pw), height=pct(e - b, ph))


print('desktop plate', W, H)
print('  shutter', place(SHUTTER, W, H))
print('  sign', place(SIGN, W, H))
print('  mailbox', place(MAILBOX, W, H))
print('  doghouse door', place(DOGHOUSE_DOOR, W, H))
print('  lamps', [(pct(x, W), pct(y, H)) for x, y in LAMPS], 'window', (pct(WINDOW[0], W), pct(WINDOW[1], H)))
print('mobile plate', MW, MH)
print('  shutter', place(SHUTTER, MW, MH, CX0, CTOP))
print('  sign', place(SIGN, MW, MH, CX0, CTOP))
print('  mailbox', place(MAILBOX, MW, MH, CX0, CTOP))
print('  doghouse door', place(DOGHOUSE_DOOR, MW, MH, CX0, CTOP))
print('  lamps', [(pct(x - CX0, MW), pct(y + CTOP, MH)) for x, y in LAMPS], 'window', (pct(WINDOW[0] - CX0, MW), pct(WINDOW[1] + CTOP, MH)))
print('  shutter px', sw, sh, 'sign px', sign.size)
