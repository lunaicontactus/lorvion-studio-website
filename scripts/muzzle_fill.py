"""
The white patch over the mouth, taken off (12-25, the user's direction).

Four of the mochi crew (모모, 누누, 루키, 요미) were drawn with a small white
shape at the mouth — over the mouth line from the front, a white nub on the
profile from the side; it read as a moustache. This removes only that shape
and lets the body's own colour run through it. 포코 and 임레븐 never had one
and are not touched. Nothing is redrawn or generated: each changed pixel is
the picture's own pixel with its share of white replaced by the body colour
found around it, so the mouth line, the tongue, the eyes, the shading, the
outline and every transparent pixel stay the original art.

How it works, in a box round the mouth:
  * every pixel is read as a mix of white, the body colour there and the
    line colour (p = D + a·(W − D) + b·(B − D));
  * seeds are the pixels that are mostly white (a high) — except a group
    ringed by dark, which is an eye's highlight;
  * the white share is taken out of the seeds and of the soft edge round
    them: p ← p + a·(B − W). A soft edge between white and the line becomes
    a soft edge between body and the line.

Where the box is: named once per character and view on the standing frame
(ANCHORS), then followed into every other frame of that view by matching the
standing frame's mouth (the frames are warps of the same picture).

In the illustrations (group pictures, portraits, icons, the character sheets)
the faces are at any size and in any light, so the boxes were chosen by eye,
one face at a time, and are kept in scripts/muzzle_art.json. Under a lamp the
glow below the mouth is light too, so there only the white above the mouth
line is taken (루키's is a soft oval round the whole mouth and is taken whole).

    python3 scripts/muzzle_fill.py sprites [--check]      # the walking, sitting, working ... frames
    python3 scripts/muzzle_fill.py art [--check]          # every picture in scripts/muzzle_art.json
    python3 scripts/muzzle_fill.py box FILE x0 y0 x1 y1 [--out FILE]   # one picture, one box

`--check` writes nothing and fails if any white is still there — after a
regeneration of the frames (scripts/mochi_frames.py) run `sprites` again.
"""
from __future__ import annotations

import sys
from pathlib import Path

import cv2
cv2.setNumThreads(1)
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / 'public/assets/images'
MOCHI = IMAGES / 'crew-mochi'
WHITE = np.array([255.0, 255.0, 255.0])

# The mouth on the standing frame (<id>_idle_<view>_01.webp), frame pixels.
ANCHORS: dict[tuple[str, str], tuple[int, int, int, int]] = {
    ('momo', 'front'): (204, 184, 274, 232),
    ('nunu', 'front'): (230, 186, 304, 234),
    ('ruki', 'front'): (182, 194, 258, 254),
    ('yomi', 'front'): (192, 182, 268, 234),
    ('momo', 'left'): (80, 202, 116, 238),
    ('nunu', 'left'): (104, 190, 140, 226),
    ('ruki', 'left'): (76, 194, 112, 230),
    ('yomi', 'left'): (72, 192, 108, 228),
}


# Fewer changed pixels than this in a sprite's mouth box is not a patch.
PATCH = 100


def lum(rgb: np.ndarray) -> np.ndarray:
    return rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114


def fill_box(rgba: np.ndarray, box: tuple[int, int, int, int], scale: float = 1.0, above: bool = False) -> tuple[np.ndarray, int]:
    """(rgba with the white in the box replaced by body colour, how many pixels changed)."""
    H, W = rgba.shape[:2]
    pad = round(22 * scale)
    bx0, by0, bx1, by1 = box
    x0, y0, x1, y1 = max(0, bx0 - pad), max(0, by0 - pad), min(W, bx1 + pad), min(H, by1 + pad)
    sub = rgba[y0:y1, x0:x1, :3].astype(np.float64)
    a = rgba[y0:y1, x0:x1, 3]
    inbox = np.zeros(a.shape, bool)
    inbox[by0 - y0:by1 - y0, bx0 - x0:bx1 - x0] = True
    opaque = a > 40
    mx, mn = sub.max(-1), sub.min(-1)
    y = lum(sub)
    dark = (y < 150) & opaque
    light = opaque & ~dark & (a > 200)
    if light.sum() < 30:
        return rgba, 0
    # The body is the commonest colour here (a pale body is nearly white itself,
    # so "not white" cannot be how it is told from the patch).
    q = (sub[light] // 12).astype(np.int64)
    keys = q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2]
    vals, counts = np.unique(keys, return_counts=True)
    top = vals[counts.argmax()]
    ref = np.median(sub[light][keys == top], axis=0)
    for _ in range(2):
        body = light & (np.abs(sub - ref).max(-1) < 22)
        if body.sum() < 30:
            return rgba, 0
        ref = np.median(sub[body], axis=0)
    # Is white a different colour from this body at all? (Not for a cream cat.)
    if np.linalg.norm(WHITE - ref) < 14:
        return rgba, 0
    # Whiter than the body by half the way to white: never body, however pale the body.
    toward = ((sub - ref) @ (WHITE - ref)) / float((WHITE - ref) @ (WHITE - ref))
    body &= toward < 0.3
    body &= ~ndimage.binary_dilation(inbox & opaque & (toward > 0.55), iterations=max(2, round(3 * scale)))
    sigma = 6.0 * scale
    wgt = ndimage.gaussian_filter(body.astype(np.float64), sigma)
    B = np.stack([ndimage.gaussian_filter(sub[..., c] * body, sigma) for c in range(3)], -1) / np.maximum(wgt, 1e-6)[..., None]
    B[wgt < 1e-3] = ref
    D = np.median(sub[dark & inbox], axis=0) if (dark & inbox).sum() >= 4 else ref * 0.4
    # Unmix every pixel: p − D = wa·(W − D) + wb·(B − D).
    u = WHITE - D
    v = B - D
    p = sub - D
    uu = float(u @ u)
    uv = v @ u
    vv = (v * v).sum(-1)
    pu = p @ u
    pv = (p * v).sum(-1)
    det = np.maximum(uu * vv - uv * uv, 1e-6)
    wa = (pu * vv - pv * uv) / det
    wb = (pv * uu - pu * uv) / det
    fit = D + wa[..., None] * u + wb[..., None] * v
    resid = np.abs(fit - sub).max(-1)
    wa = np.clip(wa, 0.0, 1.0)
    # Seeds: mostly white, on the white–body–line plane, in the box.
    seed = inbox & opaque & (wa > 0.5) & (resid < 26) & (lum(sub) > lum(B) + 4)
    # Inside the open mouth (the tongue, its shine) nothing is touched: whatever the line closes round.
    line = ndimage.binary_dilation(dark, iterations=1)
    mouth = ndimage.binary_dilation(ndimage.binary_fill_holes(line) & ~line, iterations=1)
    seed &= ~mouth
    # The line, soft edge and all: anything clearly darker than the body here. White is never
    # followed across it (so not into the mouth either, when the line is too pale to count as dark).
    barrier = opaque & (lum(sub) < lum(B) - 30)
    line_y = None
    if above:
        # A lit picture: the face below the mouth glows nearly white too, and that is light, not
        # a patch. Only the white over the mouth line is taken.
        mid = barrier & inbox
        mid[:, : (bx0 - x0) + (bx1 - bx0) // 5] = False
        mid[:, (bx1 - x0) - (bx1 - bx0) // 5:] = False
        if mid.sum() >= 3:
            line_y = float(np.median(np.nonzero(mid)[0]))
    labels, n = ndimage.label(seed, structure=np.ones((3, 3)))
    keep = np.zeros(seed.shape, bool)
    r = max(2, round(2.5 * scale))
    for i in range(1, n + 1):
        comp = labels == i
        if comp.sum() < max(3, 4 * scale * scale):
            continue
        if line_y is not None and np.nonzero(comp)[0].mean() > line_y:
            continue
        ring = ndimage.binary_dilation(comp, iterations=r) & ~comp
        if ring.sum() and (ring & dark).sum() / ring.sum() > 0.66:
            continue  # an eye's highlight
        keep |= comp
    if not keep.any():
        return rgba, 0
    grow = ndimage.binary_dilation(keep, iterations=max(3, round(5 * scale))) & opaque & (wa > 0.05) & (resid < 60) & ~mouth & ~barrier
    if line_y is not None:
        grow[int(line_y) + 1:, :] = False
    # Only what is connected to a seed (edge to edge, so nothing slips diagonally past the line).
    gl, _ = ndimage.label(grow | keep)
    ids = np.unique(gl[keep])
    region = np.isin(gl, ids[ids > 0])
    out = sub.copy()
    out[region] = sub[region] + wa[region][:, None] * (B[region] - WHITE)
    # Whatever is still lighter than the body here was white.
    lighter = region & (lum(out) > lum(B) + 1.5)
    out[lighter] = B[lighter]
    # The patch was drawn with a faint rim of its own, a shade off the body.
    # With the white gone that rim would be a ghost of the shape: let the body
    # run through it too — but never through the mouth line or its soft edge.
    rim = ndimage.binary_dilation(region, iterations=max(5, round(8 * scale))) & ~region & opaque & (a > 200)
    near_line = ndimage.binary_dilation(dark, iterations=1)
    off = np.abs(out - B).max(-1)
    rim &= ~near_line & ~mouth & ~barrier & (off < 40) & (resid < 34)
    if line_y is not None:
        rim[int(line_y) + 1:, :] = False
    rl, _ = ndimage.label(rim | region)
    rid = np.unique(rl[region])
    rim &= np.isin(rl, rid[rid > 0])
    # ...and the same shade inside the soft edge of the patch itself.
    inner = region & ~near_line & (off < 40)
    out[inner] = B[inner]
    if rim.any():
        dist = ndimage.distance_transform_edt(~region)
        k = np.clip(1.0 - (dist - 5.0 * scale) / max(3.0, 3.0 * scale), 0.0, 1.0)[..., None]
        blend = out * (1 - k) + B * k
        out[rim] = blend[rim]
    res = rgba.copy()
    res[y0:y1, x0:x1, :3] = np.clip(np.round(out), 0, 255).astype(np.uint8)
    return res, int(region.sum())


def fill_nub(rgba: np.ndarray, box: tuple[int, int, int, int]) -> tuple[np.ndarray, int]:
    """A profile's white nub drawn on a white page (the side view on a character
    sheet). The page is white too, so `fill_box` cannot tell them apart; here the
    nub is the white group that the outline closes off from the page — a white
    group that reaches the edge of the box is the page and is left alone."""
    x0, y0, x1, y1 = box
    sub = rgba[y0:y1, x0:x1, :3].astype(np.float64)
    chroma = sub.max(-1) - sub.min(-1)
    dark = lum(sub) < 150
    body = ~dark & (chroma >= 28)
    if body.sum() < 8:
        return rgba, 0
    colour = np.median(sub[body], axis=0)
    full = float(colour.max() - colour.min())
    labels, n = ndimage.label(~dark & ~body)
    # The profile looks left, so the page is whatever white reaches the left edge.
    # A pale body can run on from the nub along the outline: only the part round
    # the middle of the box, where the nub was pointed at, is taken.
    page = set(np.unique(labels[:, 0]))
    yy, xx = np.mgrid[0:labels.shape[0], 0:labels.shape[1]]
    near = (yy - labels.shape[0] / 2) ** 2 + (xx - labels.shape[1] / 2) ** 2 <= (min(labels.shape) * 0.36) ** 2
    nub = np.zeros(labels.shape, bool)
    for i in range(1, n + 1):
        if i not in page:
            nub |= (labels == i) & near
    if not nub.any():
        return rgba, 0
    soft = ndimage.binary_dilation(nub, iterations=2) & ~dark & ~np.isin(labels, [i for i in page if i]) & ndimage.binary_dilation(near, iterations=2)
    share = np.clip(1.0 - chroma / max(full, 1.0), 0.0, 1.0)
    share[nub] = np.maximum(share[nub], 0.9)
    fixed = sub + share[..., None] * (colour - 255.0)
    out = rgba.copy()
    region = out[y0:y1, x0:x1, :3]
    region[soft] = np.clip(fixed[soft], 0, 255).astype(np.uint8)
    return out, int(soft.sum())


def white_left(rgba: np.ndarray, box: tuple[int, int, int, int]) -> int:
    """Near-white pixels in the box that are not an eye's highlight — for --check."""
    x0, y0, x1, y1 = box
    sub = rgba[y0:y1, x0:x1, :3].astype(np.int32)
    a = rgba[y0:y1, x0:x1, 3]
    w = (sub.min(-1) > 232) & (sub.max(-1) - sub.min(-1) < 22) & (a > 200)
    dark = lum(sub.astype(np.float64)) < 150
    labels, n = ndimage.label(w)
    left = 0
    for i in range(1, n + 1):
        comp = labels == i
        ring = ndimage.binary_dilation(comp, iterations=2) & ~comp
        if ring.sum() and (ring & dark).sum() / ring.sum() > 0.66:
            continue
        left += int(comp.sum())
    return left


def grey(rgba: np.ndarray) -> np.ndarray:
    a = rgba[..., 3:4].astype(np.float64) / 255
    return lum(rgba[..., :3].astype(np.float64) * a + 128 * (1 - a)).astype(np.uint8)


def track(ref: np.ndarray, frame: np.ndarray, box: tuple[int, int, int, int]) -> tuple[tuple[int, int, int, int], float]:
    """Where the standing frame's mouth box is in this frame."""
    x0, y0, x1, y1 = box
    m = 10
    tx0, ty0, tx1, ty1 = max(0, x0 - m), max(0, y0 - m), x1 + m, y1 + m
    tpl = grey(ref)[ty0:ty1, tx0:tx1]
    g = grey(frame)
    reach = 70
    sx0, sy0 = max(0, tx0 - reach), max(0, ty0 - reach)
    sx1, sy1 = min(g.shape[1], tx1 + reach), min(g.shape[0], ty1 + reach)
    best = (-1.0, 0, 0, 1.0, 1.0)
    for fx in (1.0, 0.94, 1.06, 1.12, 1.2):
        for fy in (1.0, 0.94, 0.88, 0.8, 1.06):
            t = cv2.resize(tpl, None, fx=fx, fy=fy, interpolation=cv2.INTER_AREA) if (fx, fy) != (1.0, 1.0) else tpl
            if t.shape[0] >= sy1 - sy0 or t.shape[1] >= sx1 - sx0:
                continue
            res = cv2.matchTemplate(g[sy0:sy1, sx0:sx1], t, cv2.TM_CCOEFF_NORMED)
            _, score, _, loc = cv2.minMaxLoc(res)
            if score > best[0]:
                best = (score, sx0 + loc[0], sy0 + loc[1], fx, fy)
    score, px, py, fx, fy = best
    w, h = (x1 - x0) * fx, (y1 - y0) * fy
    nx0, ny0 = px + m * fx, py + m * fy
    e = 4
    return (int(nx0 - e), int(ny0 - e), int(nx0 + w + e), int(ny0 + h + e)), float(score)


def family(c: np.ndarray) -> str | None:
    """Which of the four bodies a colour is, if any."""
    r, g, bl = (float(v) for v in c)
    if r > 225 and r - g > 28 and bl > g and bl > 170:
        return 'momo'
    if r > 228 and g > 200 and bl < 205 and g - bl > 22:
        return 'nunu'
    if g > r + 8 and g >= bl and g > 205 and r > 150:
        return 'ruki'
    if bl > r + 12 and bl > 222 and g > 195 and r > 165:
        return 'yomi'
    return None


def candidates(rgba: np.ndarray) -> list[dict]:
    """White shapes that sit over a mouth line on one of the four bodies — to be looked at, then filled."""
    rgb = rgba[..., :3].astype(np.float64)
    alpha = rgba[..., 3]
    H, W = alpha.shape
    mx, mn = rgb.max(-1), rgb.min(-1)
    opaque = alpha > 128
    white = (mn > 222) & (mx - mn < 34) & opaque
    dark = (lum(rgb) < 150) & opaque
    labels, n = ndimage.label(white, structure=np.ones((3, 3)))
    out: list[dict] = []
    for i, box in enumerate(ndimage.find_objects(labels), 1):
        ys, xs = box
        h, w = ys.stop - ys.start, xs.stop - xs.start
        if w < 3 or h < 2 or w < h * 0.8 or w > W * 0.2 or w * h > W * H * 0.01:
            continue
        r = max(2, round(w * 0.22))
        y0, y1 = max(0, ys.start - r - 1), min(H, ys.stop + r + 1)
        x0, x1 = max(0, xs.start - r - 1), min(W, xs.stop + r + 1)
        comp = labels[y0:y1, x0:x1] == i
        if comp.sum() < 5:
            continue
        ring = ndimage.binary_dilation(comp, iterations=r) & ~comp & opaque[y0:y1, x0:x1]
        if ring.sum() < 8:
            continue
        d = ring & dark[y0:y1, x0:x1]
        fd = d.sum() / ring.sum()
        # 루키's is an oval with the mouth line running through it: white with a dark line inside.
        yy0, yy1, xx0, xx1 = ys.start - y0, ys.stop - y0, xs.start - x0, xs.stop - x0
        inner = dark[y0:y1, x0:x1][yy0:yy1, xx0:xx1] & ~comp[yy0:yy1, xx0:xx1]
        if 0.03 <= inner.sum() / (w * h) <= 0.4 and 0.85 <= w / h <= 2.2 and fd < 0.3 and w >= 8:
            skin = ring & ~dark[y0:y1, x0:x1] & ~white[y0:y1, x0:x1]
            if skin.sum() >= ring.sum() * 0.55:
                med = np.median(rgb[y0:y1, x0:x1][skin], axis=0)
                who = family(med)
                if who and (np.abs(rgb[y0:y1, x0:x1][skin] - med).max(-1) < 34).mean() >= 0.8:
                    out.append({'who': who, 'box': [max(0, int(xs.start - w * 0.3)), max(0, int(ys.start - h * 0.3)), min(W, int(xs.stop + w * 0.3)), min(H, int(ys.stop + h * 0.3))], 'scale': round(max(0.25, w / 55.0), 2)})
                    continue
        if not (0.05 <= fd <= 0.6):
            continue
        cy = np.nonzero(comp)[0].mean()
        if np.nonzero(d)[0].mean() <= cy:
            continue
        top = ring & (np.arange(comp.shape[0])[:, None] < cy - h * 0.2)
        if top.sum() and (top & dark[y0:y1, x0:x1]).sum() / top.sum() > 0.2:
            continue
        skin = ring & ~dark[y0:y1, x0:x1] & ~white[y0:y1, x0:x1]
        if skin.sum() < ring.sum() * 0.3:
            continue
        # One colour round it (a body), not a prop's several.
        med = np.median(rgb[y0:y1, x0:x1][skin], axis=0)
        if (np.abs(rgb[y0:y1, x0:x1][skin] - med).max(-1) < 34).mean() < 0.72:
            continue
        # The mouth is a "ω": the white's lower edge rises in the middle. (Too small to tell under 9 px.)
        if w >= 9:
            cols = np.nonzero(comp.any(axis=0))[0]
            low = np.array([np.nonzero(comp[:, c])[0].max() for c in cols], dtype=np.float64)
            k = len(low)
            mid = low[int(k * 0.42):max(int(k * 0.58), int(k * 0.42) + 1)].mean()
            lobes = min(low[int(k * 0.15):int(k * 0.36) + 1].max(), low[int(k * 0.64):int(k * 0.85) + 1].max())
            if lobes - mid < max(1.0, h * 0.1):
                continue
        who = family(np.median(rgb[y0:y1, x0:x1][skin], axis=0))
        if not who:
            continue
        out.append({
            'who': who,
            'box': [max(0, int(xs.start - w * 0.4)), max(0, int(ys.start - h * 0.4)), min(W, int(xs.stop + w * 0.4)), min(H, int(ys.stop + h * 1.4))],
            'scale': round(max(0.25, w / 40.0), 2),
        })
    return out


def save_webp(arr: np.ndarray, path: Path, lossless: bool = False) -> None:
    im = Image.fromarray(arr)
    if lossless:
        im.save(path, 'WEBP', lossless=True, quality=100, method=6)
    else:
        im.save(path, 'WEBP', quality=90, method=4)


def sprites(check: bool) -> int:
    bad = 0
    total = 0
    done = 0
    for (cid, view), box in ANCHORS.items():
        ref_path = MOCHI / cid / 'idle' / view / f'{cid}_idle_{view}_01.webp'
        ref = np.asarray(Image.open(ref_path).convert('RGBA'))
        views = [view] if view == 'front' else ['left', 'right']
        for v in views:
            for f in sorted((MOCHI / cid).glob(f'*/{v}/*.webp')):
                arr = np.asarray(Image.open(f).convert('RGBA'))
                if v == 'right':
                    arr = arr[:, ::-1]
                b, score = track(ref, arr, box)
                res, n = fill_box(arr, b)
                total += 1
                # A patch is several hundred pixels; over a frame that is already
                # fixed a second pass moves a few dozen at most (measured: 43).
                patch = n > PATCH
                flag = ''
                if score <= 0.55:
                    flag = '  <-- LOOK (mouth not found)'
                elif check and patch:
                    flag = '  <-- WHITE'
                if flag:
                    bad += 1
                    print(f'{f.relative_to(MOCHI)}  match={score:.2f} changed={n}{flag}')
                if not check and patch and score > 0.55:
                    save_webp(res[:, ::-1] if v == 'right' else res, f)
                    done += 1
    if not check:
        print(f'{done} frames rewritten')
    print(f'{total} frames, {bad} flagged')
    return bad


# Pictures that are a plain resize of another one: redrawn from the fixed picture
# so every copy stays the same drawing.
DERIVED = {
    'artwork/eungarage-crew-full.webp': 'key/eungarage_banner_mobile.webp',
    'artwork/eungarage-crew-wall.webp': 'key/eungarage_banner_mobile.webp',
    'artwork/eungarage-crew-card.webp': 'key/eungarage_banner_mobile.webp',
    'artwork/eungarage-poster-full.webp': 'key/eungarage_poster.webp',
    'artwork/eungarage-poster-wall.webp': 'key/eungarage_poster.webp',
    'artwork/eungarage-poster-card.webp': 'key/eungarage_poster.webp',
}


def save_like(arr: np.ndarray, path: Path, original: Image.Image, raw: bytes) -> None:
    """Write `arr` in the format the picture already had."""
    im = Image.fromarray(arr)
    if original.mode != 'RGBA':
        im = im.convert('RGB')
    if path.suffix in ('.jpg', '.jpeg'):
        im.save(path, quality=92, subsampling=0, optimize=True)
    elif path.suffix == '.png':
        im.save(path, optimize=True)
    elif b'VP8L' in raw[:64]:
        im.save(path, 'WEBP', lossless=True, method=4)
    else:
        im.save(path, 'WEBP', quality=90, method=4)


def art(check: bool) -> int:
    """Apply scripts/muzzle_art.json to the illustrations (group pictures,
    portraits, icons, sheets). Running it twice changes nothing the second time."""
    import json
    manifest = json.loads((ROOT / 'scripts' / 'muzzle_art.json').read_text())
    changed: set[str] = set()
    bad = 0
    for rel, boxes in manifest.items():
        f = IMAGES / rel
        raw = f.read_bytes()
        original = Image.open(f)
        arr = np.asarray(original.convert('RGBA'))
        alpha = arr[..., 3].copy()
        total = 0
        area = 0
        for c in boxes:
            box = tuple(c['box'])
            area += (box[2] - box[0]) * (box[3] - box[1])
            if c.get('mode') == 'nub':
                arr, n = fill_nub(arr, box)
            else:
                arr, n = fill_box(arr, box, c.get('scale', 1.0), above=c['who'] != 'ruki')
            total += n
        if not (arr[..., 3] == alpha).all():
            bad += 1
            print(f'{rel}  ALPHA CHANGED  <-- LOOK')
            continue
        # A fixed picture still moves a few pixels on a second pass (measured:
        # under 2% of the boxes); a patch that is still there is far more.
        if total > 60 + 0.03 * area:
            print(f'{rel}  boxes={len(boxes)} changed={total}' + ('  <-- WHITE' if check else ''))
            if check:
                bad += 1
            else:
                save_like(arr, f, original, raw)
                changed.add(rel)
    if not check:
        small = {str(p.relative_to(IMAGES)): str(p.relative_to(IMAGES)).replace('_sm.', '.')
                 for d in ('crew-art', 'crew-icons') for p in sorted((IMAGES / d).glob('*_sm.*'))}
        for dst, src in {**DERIVED, **small}.items():
            if src not in changed:
                continue
            target = IMAGES / dst
            raw = target.read_bytes()
            original = Image.open(target)
            source = Image.open(IMAGES / src).convert(original.mode if original.mode in ('RGB', 'RGBA') else 'RGB')
            if abs(source.width / source.height - original.width / original.height) > 0.01:
                bad += 1
                print(f'{dst}  not the same shape as {src}  <-- LOOK')
                continue
            save_like(np.asarray(source.resize(original.size, Image.LANCZOS)), target, original, raw)
            print(f'{dst}  redrawn from {src}')
    print(f'{len(manifest)} pictures, {len(changed)} rewritten, {bad} flagged')
    return bad


def main() -> None:
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        return
    if args[0] == 'sprites':
        sys.exit(1 if sprites('--check' in args) else 0)
    if args[0] == 'art':
        sys.exit(1 if art('--check' in args) else 0)
    if args[0] == 'box':
        f = Path(args[1])
        box = tuple(int(v) for v in args[2:6])
        scale = float(args[args.index('--scale') + 1]) if '--scale' in args else 1.0
        out = Path(args[args.index('--out') + 1]) if '--out' in args else f
        im = Image.open(f)
        arr = np.asarray(im.convert('RGBA'))
        res, n = fill_box(arr, box, scale)  # type: ignore[arg-type]
        print(f'{f}  changed={n}')
        if n:
            r = Image.fromarray(res)
            if im.mode != 'RGBA':
                r = r.convert(im.mode)
            if out.suffix == '.png':
                r.save(out, optimize=True)
            elif out.suffix in ('.jpg', '.jpeg'):
                r.convert('RGB').save(out, quality=92)
            else:
                r.save(out, 'WEBP', quality=90, method=4)


if __name__ == '__main__':
    main()
