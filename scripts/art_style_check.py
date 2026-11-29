"""Does a new painting match the approved EUNGARAGE 2.0 style? (no cost, local)

Run it on every generated picture BEFORE it goes into the site
(docs/ART_PLAN_1124.md). It compares the picture with the approved entrance
art (assets/brand-v2/source/entrance_approved.png) — the one the user signed
off — and checks the things the plan fixes for each kind of picture:

  palette   the picture's main colours, each matched to the nearest approved
            colour in CIE Lab; the weighted mean distance (ΔE) must stay small.
            The old brown garage scores far off — that is the point.
  light     mean / dark / bright luminance in the approved range (not murky,
            not washed out).
  size      at least the planned resolution, the planned aspect.
  alpha     transparent background where the plan says so (Reven poses, the
            scope ring), none where it must be a full plate.
  floor     room only: the walking band (y 990–1200 of 1260) evenly lit, so
            the crew stay readable on it.

    python3 scripts/art_style_check.py <image> --kind room|entrance-pc|entrance-mobile|sky|reven|scope

Prints PASS / WARN / FAIL per line, exit 1 on any FAIL. A WARN is for a person
to look at; it is not a reason to regenerate on its own.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / 'assets/brand-v2/source/entrance_approved.png'

# kind -> (min width, min height, aspect w/h or None, needs alpha, full plate)
PLAN = {
    'room': (2940, 1260, 2940 / 1260, False, True),
    'entrance-pc': (2560, 1334, 16 / 9, False, True),
    'entrance-mobile': (1170, 2080, 9 / 16, False, True),
    'sky': (3840, 2160, 16 / 9, False, True),
    'reven': (1024, 1024, None, True, False),
    'scope': (1024, 1024, 1.0, True, False),
}


def srgb_to_lab(rgb: np.ndarray) -> np.ndarray:
    c = rgb / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])], axis=1)


def palette(im: Image.Image, k: int = 10) -> tuple[np.ndarray, np.ndarray]:
    """k main colours (RGB) and their shares, opaque pixels only."""
    small = im.convert('RGBA').resize((400, max(1, int(400 * im.height / im.width))))
    a = np.asarray(small).reshape(-1, 4).astype(float)
    a = a[a[:, 3] > 200][:, :3]
    rng = np.random.default_rng(1)
    c = a[rng.choice(len(a), k, replace=False)]
    for _ in range(25):
        lab = ((a[:, None, :] - c[None]) ** 2).sum(2).argmin(1)
        c = np.array([a[lab == j].mean(0) if (lab == j).any() else c[j] for j in range(k)])
    share = np.bincount(lab, minlength=k) / len(a)
    return c, share


def lum(im: Image.Image) -> np.ndarray:
    a = np.asarray(im.convert('RGB')).astype(float)
    return 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('image')
    ap.add_argument('--kind', required=True, choices=sorted(PLAN))
    args = ap.parse_args()
    im = Image.open(args.image)
    # What to compare with: the approved entrance; for a sky, only the
    # entrance's own sky (its top third); for Reven, the user's turnaround.
    ref = Image.open(REF)
    if args.kind == 'sky':
        ref = ref.crop((0, 0, ref.width, int(ref.height * 0.3)))
    elif args.kind == 'reven':
        ref = Image.open(ROOT / 'assets/crew-mochi/source/reven_turnaround.png')
    min_w, min_h, aspect, need_alpha, plate = PLAN[args.kind]
    fails = 0

    def say(level: str, msg: str) -> None:
        nonlocal fails
        fails += level == 'FAIL'
        print(f'{level:4}  {msg}')

    print(f'{args.image} — {args.kind} — {im.width}×{im.height} {im.mode}')
    # size and aspect
    big = im.width >= min_w and im.height >= min_h
    say('PASS' if big else 'FAIL', f'size ≥ {min_w}×{min_h}' + ('' if big else ' (upscale is not a fix: regenerate at 2K–4K)'))
    if aspect:
        off = abs(im.width / im.height - aspect) / aspect
        say('PASS' if off < 0.02 else ('WARN' if off < 0.08 else 'FAIL'), f'aspect {im.width / im.height:.3f} vs planned {aspect:.3f}')
    # alpha
    has_alpha = im.mode in ('RGBA', 'LA') and np.asarray(im.convert('RGBA'))[..., 3].min() < 250
    if need_alpha:
        say('PASS' if has_alpha else 'FAIL', 'transparent background' if has_alpha else 'needs a transparent background (cut it out: scripts/mochi_cutout.py)')
    elif plate:
        say('PASS' if not has_alpha else 'WARN', 'full plate, no holes' if not has_alpha else 'has transparent pixels — a plate should be solid')
    # palette against the approved art
    rc, _ = palette(ref)
    ic, ish = palette(im)
    rl, il = srgb_to_lab(rc), srgb_to_lab(ic)
    d = np.sqrt(((il[:, None, :] - rl[None]) ** 2).sum(2)).min(1)
    de = float((d * ish).sum())
    level = 'PASS' if de < 12 else ('WARN' if de < 18 else 'FAIL')
    say(level, f'palette ΔE {de:.1f} from the approved {"turnaround" if args.kind == "reven" else "entrance sky" if args.kind == "sky" else "entrance"} (PASS < 12, WARN < 18; the old brown garage is 21.8)')
    worst = np.argsort(-(d * ish))[:3]
    print('      furthest colours: ' + ', '.join(f'#{int(ic[j][0]):02x}{int(ic[j][1]):02x}{int(ic[j][2]):02x} ({ish[j] * 100:.0f} %, ΔE {d[j]:.0f})' for j in worst))
    # light (skies are meant to be dark; everything else matches the entrance)
    L = lum(im)
    if args.kind == 'sky':
        say('PASS' if 40 <= L.mean() <= 170 else 'WARN', f'night sky mean luminance {L.mean():.0f} (40–170: the entrance sky is 158; stars need it under ~170)')
    elif plate:
        ok = 140 <= L.mean() <= 205 and np.percentile(L, 10) >= 60
        say('PASS' if ok else 'WARN', f'luminance mean {L.mean():.0f} (entrance 174; 140–205), dark 10 % {np.percentile(L, 10):.0f} (≥ 60)')
    # the floor the crew walk on
    if args.kind == 'room':
        h = im.height
        band = L[int(h * 990 / 1260):int(h * 1200 / 1260)]
        cols = band.mean(0)
        spread = float(cols.std())
        say('PASS' if spread < 18 and band.mean() > 120 else 'WARN', f'floor band evenly lit: mean {band.mean():.0f} (> 120), left-to-right spread {spread:.1f} (< 18)')
    print('FAIL' if fails else 'OK', '— see docs/ART_PLAN_1124.md for what to do with a WARN')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
