"""Board 06 "Cat & Garage Crew" — the user's chosen logo (11-27), finished for use.

From the ElevenLabs masters (assets/brand-v2/generated/b06_*_v1.png, made from
the approved board's panel 06):
  icon      → transparent PNGs (the white around the rounded tile removed)
  wordmark  → real vector SVG (two inks traced: plum letters + cat line, pink ticks)
  small     → real vector SVG (the pixel cat + pixel letters snapped to their grid, one <rect> per pixel run)
and PNGs of both SVGs are rendered by scripts/brand_kit_png.mjs.

    python3 scripts/b06_finalize.py
"""
from __future__ import annotations

from collections import deque
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
G = ROOT / 'assets/brand-v2/generated'
OUT = Path.home() / 'Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT/01_공식로고/06_최종선택_CatGarageCrew'
(OUT / 'svg').mkdir(parents=True, exist_ok=True)
(OUT / 'png').mkdir(parents=True, exist_ok=True)

PLUM = '#6B2A57'
PINK = '#E9809F'

# ── icon: flood the white in from the corners → transparent ─────────────────
ic = np.asarray(Image.open(G / 'b06_icon_v1.png').convert('RGB')).astype(np.int16)
H, W, _ = ic.shape
white = (ic.min(axis=2) > 236) & (np.abs(ic.max(axis=2) - ic.min(axis=2)) < 14)
outside = np.zeros((H, W), bool)
q = deque([(0, 0), (0, W - 1), (H - 1, 0), (H - 1, W - 1)])
for y, x in q:
    outside[y, x] = True
while q:
    y, x = q.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < H and 0 <= nx < W and not outside[ny, nx] and white[ny, nx]:
            outside[ny, nx] = True
            q.append((ny, nx))
alpha = (~outside).astype(np.float32)
alpha = cv2.GaussianBlur(alpha, (0, 0), 1.1)            # a soft 1 px edge, no halo
ys, xs = np.nonzero(alpha > 0.5)
pad = 24
y0, y1, x0, x1 = max(ys.min() - pad, 0), min(ys.max() + pad, H), max(xs.min() - pad, 0), min(xs.max() + pad, W)
rgba = np.dstack([ic.astype(np.uint8), (alpha * 255).astype(np.uint8)])[y0:y1, x0:x1]
s = max(rgba.shape[:2])
sq = np.zeros((s, s, 4), np.uint8)
oy, ox = (s - rgba.shape[0]) // 2, (s - rgba.shape[1]) // 2
sq[oy:oy + rgba.shape[0], ox:ox + rgba.shape[1]] = rgba
icon = Image.fromarray(sq, 'RGBA')
for px in (2048, 1024, 512, 256, 180, 128, 64, 48, 32, 16):
    icon.resize((px, px), Image.LANCZOS).save(OUT / 'png' / f'b06_아이콘_투명_{px}.png')
bg = Image.new('RGBA', icon.size, (255, 255, 255, 255))
Image.alpha_composite(bg, icon).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(OUT / 'png' / 'b06_아이콘_흰배경_1024.png')


# ── wordmark: trace the two inks into paths ────────────────────────────────
def trace(mask: np.ndarray, scale: float, eps: float = 0.7, k: int = 3) -> str:
    """Binary mask (upsampled) → SVG path data with holes (even-odd)."""
    cs, hier = cv2.findContours(mask.astype(np.uint8) * 255, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    d = []
    for c in cs:
        if cv2.contourArea(c) < 6:
            continue
        pts = c[:, 0, :].astype(np.float32)
        # smooth the staircase, keep corners reasonably crisp
        if k and len(pts) > 2 * k + 2:
            pad_ = np.concatenate([pts[-k:], pts, pts[:k]])
            ker = np.ones(2 * k + 1) / (2 * k + 1)
            pts = np.stack([np.convolve(pad_[:, i], ker, 'valid') for i in (0, 1)], axis=1)
        ap = cv2.approxPolyDP(pts.astype(np.float32).reshape(-1, 1, 2), eps, True)[:, 0, :]
        if len(ap) < 3:
            continue
        d.append('M' + ' L'.join(f'{x / scale:.2f} {y / scale:.2f}' for x, y in ap) + ' Z')
    return ' '.join(d)


def wordmark_svg(src: str, name: str, inks: dict[str, tuple[int, int, int]], k: int = 3, eps: float = 0.7, crisp: bool = False) -> None:
    im = Image.open(G / src).convert('RGB')
    up = 4
    big = np.asarray(im.resize((im.width * up, im.height * up), Image.NEAREST if crisp else Image.LANCZOS)).astype(np.float32)
    dist_white = np.linalg.norm(255 - big, axis=2)
    paths, boxes = [], []
    for fill, ref in inks.items():
        ref = np.array(ref, np.float32)
        d_ref = np.linalg.norm(big - ref, axis=2)
        # a pixel is this ink when it is nearer this ink than white and than the other inks
        others = [np.linalg.norm(big - np.array(o, np.float32), axis=2) for f, o in inks.items() if f != fill]
        m = (d_ref < dist_white) & (dist_white > 60)
        if fill != PLUM:  # an accent ink only where the pixel is really that colour (not a plum edge's blend)
            m &= d_ref < 55
        for o in others:
            m &= d_ref <= o
        m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(bool)
        ys, xs = np.nonzero(m)
        if len(xs):
            boxes.append((xs.min(), ys.min(), xs.max(), ys.max()))
        paths.append(f'<path fill="{fill}" fill-rule="evenodd" d="{trace(m, up, eps, k)}"/>')
    bx0 = min(b[0] for b in boxes) / up - 24
    by0 = min(b[1] for b in boxes) / up - 24
    bx1 = max(b[2] for b in boxes) / up + 24
    by1 = max(b[3] for b in boxes) / up + 24
    vb = f'{bx0:.1f} {by0:.1f} {bx1 - bx0:.1f} {by1 - by0:.1f}'
    (OUT / 'svg' / name).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{"".join(paths)}</svg>\n')


wordmark_svg('b06_wordmark_v1.png', 'b06_워드마크_고양이라인.svg', {PLUM: (107, 42, 87), PINK: (233, 128, 159)})


# ── small lockup: the pixel cat + pixel letters, traced as exact shapes ────
# (snapping to one grid misread the letters: G as 8, N as H). No smoothing,
# so every pixel edge stays square.
wordmark_svg('b06_small_v1.png', 'b06_소형_픽셀고양이_로고.svg', {PLUM: (107, 42, 87), PINK: (238, 150, 178)}, k=0, eps=1.2, crisp=True)
print('icon', icon.size, 'ok')
