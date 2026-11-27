"""Put the Momo-centre edits back into the user's full-size originals (11-27).

The edits (ElevenLabs Nano Banana Pro, 1K) moved MOMO to the front centre;
everything else in them is meant to be unchanged but is only 1K. So: align
the edit onto the original (ECC, affine), find where it really differs,
and blend only that region (feathered) into the original — the rest of the
picture keeps the user's own pixels at full size.

    python3 scripts/user_art_merge.py u09_hero_sign u04_group_square …
writes assets/user-1127/final/<id>.png (and a _diff.png showing the region).
"""
from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/user-1127/src'
GEN = ROOT / 'assets/brand-v2/generated'
OUT = ROOT / 'assets/user-1127/final'
OUT.mkdir(parents=True, exist_ok=True)


def merge(uid: str) -> None:
    o = np.asarray(Image.open(SRC / f'{uid}.png').convert('RGB')).astype(np.float32)
    e = np.asarray(Image.open(GEN / f'{uid}_momo.png').convert('RGB')).astype(np.float32)
    H, W = o.shape[:2]
    # 1) scale the edit to cover the original (aspect may differ), centred
    s = max(W / e.shape[1], H / e.shape[0])
    e2 = cv2.resize(e, (round(e.shape[1] * s), round(e.shape[0] * s)), interpolation=cv2.INTER_CUBIC)
    y0, x0 = (e2.shape[0] - H) // 2, (e2.shape[1] - W) // 2
    e2 = e2[y0:y0 + H, x0:x0 + W]
    # 2) ECC affine on downscaled grey, ignoring nothing (most of the picture is the same)
    k = 0.25
    g1 = cv2.cvtColor(cv2.resize(o, None, fx=k, fy=k), cv2.COLOR_RGB2GRAY) / 255
    g2 = cv2.cvtColor(cv2.resize(e2, None, fx=k, fy=k), cv2.COLOR_RGB2GRAY) / 255
    # start from a feature match (ORB + RANSAC similarity): handles a different crop/scale
    M = np.eye(2, 3, dtype=np.float32)
    orb = cv2.ORB_create(4000)
    k1, d1 = orb.detectAndCompute((g1 * 255).astype(np.uint8), None)
    k2, d2 = orb.detectAndCompute((g2 * 255).astype(np.uint8), None)
    if d1 is not None and d2 is not None:
        mt = sorted(cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(d1, d2), key=lambda m_: m_.distance)[:600]
        if len(mt) >= 12:
            A, _ = cv2.estimateAffinePartial2D(np.float32([k1[m_.queryIdx].pt for m_ in mt]), np.float32([k2[m_.trainIdx].pt for m_ in mt]), method=cv2.RANSAC, ransacReprojThreshold=2.0)
            if A is not None:
                M = A.astype(np.float32)
    try:
        cc, M = cv2.findTransformECC(g1.astype(np.float32), g2.astype(np.float32), M, cv2.MOTION_AFFINE,
                                     (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 400, 1e-6), None, 5)
    except cv2.error:
        cc = 0.0
    M[:, 2] /= k
    al = cv2.warpAffine(e2, M, (W, H), flags=cv2.INTER_CUBIC + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
    # 3) where they really differ: blurred colour difference, thresholded, closed, grown, feathered
    d = np.linalg.norm(cv2.GaussianBlur(al, (0, 0), 3) - cv2.GaussianBlur(o, (0, 0), 3), axis=2)
    m = (d > 38).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
    keep = np.zeros_like(m)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] > 0.002 * W * H:   # the characters, not specks of noise
            keep[lab == i] = 1
    r = max(12, int(0.025 * max(W, H)))
    keep = cv2.dilate(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
    keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (4 * r + 1, 4 * r + 1)))
    a = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), r * 0.6)[..., None]
    # one global colour correction, measured where nothing changed (never the characters' own colours)
    calm = a[..., 0] < 0.02
    if calm.sum() > 1000:
        for ch in range(3):
            mo, so_ = o[..., ch][calm].mean(), o[..., ch][calm].std() + 1e-3
            me, se = al[..., ch][calm].mean(), al[..., ch][calm].std() + 1e-3
            al[..., ch] = (al[..., ch] - me) * (so_ / se) + mo
        al = np.clip(al, 0, 255)
    out = o * (1 - a) + al * a
    Image.fromarray(out.astype(np.uint8)).save(OUT / f'{uid}.png')
    Image.fromarray((a[..., 0] * 255).astype(np.uint8)).save(OUT / f'_{uid}_region.png')
    print(uid, f'ecc {cc:.3f}', f'region {a.mean() * 100:.1f}% of picture')


for uid in sys.argv[1:]:
    merge(uid)
