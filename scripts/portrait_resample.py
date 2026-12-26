"""임레븐's front picture at the size of the other five (EUNGARAGE, 12-26).

The other five have a large original (~1250 px) and their page pictures are
640 px tall. 임레븐's only original is the front view on its turnaround sheet,
324 px tall — on a phone at 3x it is stretched almost twice by the browser,
which blurs it. This writes the same drawing at twice the size:

* nothing is drawn or generated — every output pixel is an interpolation of
  the original's pixels (Lanczos, colour premultiplied by alpha);
* the outline is tightened by an unsharp mask whose result is clamped between
  the darkest and lightest original pixel nearby, so it cannot ring or add a
  halo that the drawing does not have.

It is still a 324 px drawing: sharper edges, no new detail. When a larger
original arrives, replace assets/crew-mochi/cut/reven_portrait.png, run
scripts/mochi_portraits.py for it and delete this step.

    python3 scripts/portrait_resample.py            # write
    python3 scripts/portrait_resample.py --check    # the file on disk is what this makes
"""
from __future__ import annotations

import io
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/crew-mochi/cut/reven_portrait.png'
OUT = ROOT / 'public/assets/images/crew-mochi/reven/reven_portrait.webp'
SCALE = 2          # the size written
WORK = 4           # the size the edges are tightened at
SIGMA = 1.5        # of the unsharp mask, in work pixels
AMOUNT = 0.85


def resize(plane: np.ndarray, size: tuple[int, int]) -> np.ndarray:
    return np.asarray(Image.fromarray(plane.astype(np.float32)).resize(size, Image.LANCZOS), dtype=np.float32)


def resample(rgba: np.ndarray) -> np.ndarray:
    h, w = rgba.shape[:2]
    a = rgba[..., 3].astype(np.float32) / 255.0
    planes = [rgba[..., c].astype(np.float32) * a for c in range(3)] + [a * 255.0]   # premultiplied
    big = (w * WORK, h * WORK)
    out = []
    for p in planes:
        up = resize(p, big)
        # what the original holds around each place: the result may not leave it
        lo = ndimage.minimum_filter(up, size=2 * WORK + 1)
        hi = ndimage.maximum_filter(up, size=2 * WORK + 1)
        sharp = up + AMOUNT * (up - ndimage.gaussian_filter(up, SIGMA))
        out.append(resize(np.clip(sharp, lo, hi), (w * SCALE, h * SCALE)))
    alpha = np.clip(out[3], 0, 255)
    safe = np.maximum(alpha / 255.0, 1e-4)
    rgb = [np.clip(c / safe, 0, 255) for c in out[:3]]
    res = np.dstack(rgb + [alpha])
    res[alpha < 0.5] = 0
    return np.rint(res).astype(np.uint8)


def encode(rgba: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(rgba).save(buf, 'WEBP', quality=92, method=6)
    return buf.getvalue()


def main() -> None:
    src = np.asarray(Image.open(SRC).convert('RGBA'))
    data = encode(resample(src))
    if '--check' in sys.argv:
        same = OUT.read_bytes() == data
        print(f'{OUT.relative_to(ROOT)}: {"as made" if same else "DIFFERENT from what this script makes"}')
        sys.exit(0 if same else 1)
    OUT.write_bytes(data)
    w, h = src.shape[1] * SCALE, src.shape[0] * SCALE
    print(f'{OUT.relative_to(ROOT)}  {w}x{h}  {len(data) // 1024} KB  (from {src.shape[1]}x{src.shape[0]})')


if __name__ == '__main__':
    main()
