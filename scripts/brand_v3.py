"""EUNGARAGE brand v3 (11-27): the logo and site art from the user's own pictures.

- icon: the user's "REVEN on the pink garage" (assets/user-1127/src/u02_reven_garage_icon.png)
- wordmark: board 06's cat-line wordmark, traced to vector (scripts/b06_finalize.py)
- the crew pictures: the user's set, with MOMO moved to the centre where she was not
  (assets/user-1127/final/*, scripts/user_art_merge.py)

Writes public/assets/images/brand/v3/* and public/assets/images/crew-art/*.

    python3 scripts/brand_v3.py
"""
from __future__ import annotations

import base64
import io
import re
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/user-1127/src'
FIN = ROOT / 'assets/user-1127/final'
KIT = Path.home() / 'Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT/01_공식로고/06_최종선택_CatGarageCrew/svg'
B = ROOT / 'public/assets/images/brand/v3'
A = ROOT / 'public/assets/images/crew-art'
B.mkdir(parents=True, exist_ok=True)
A.mkdir(parents=True, exist_ok=True)


def art(name: str) -> Image.Image:
    p = FIN / f'{name}.png'
    return Image.open(p if p.exists() else SRC / f'{name}.png').convert('RGB')


def rounded(im: Image.Image, px: int, r: float = 0.22) -> Image.Image:
    big = im.resize((px * 4, px * 4), Image.LANCZOS).convert('RGBA')
    m = Image.new('L', big.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, big.width - 1, big.height - 1), radius=int(big.width * r), fill=255)
    big.putalpha(m)
    return big.resize((px, px), Image.LANCZOS)


def webp(im: Image.Image, path: Path, w: int | None = None, q: int = 84) -> None:
    if w and im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(path, 'WEBP', quality=q, method=6)


def crop_ratio(im: Image.Image, ratio: float, cy: float = 0.5) -> Image.Image:
    W, H = im.size
    if W / H > ratio:
        nw = round(H * ratio)
        x0 = (W - nw) // 2
        return im.crop((x0, 0, x0 + nw, H))
    nh = round(W / ratio)
    y0 = min(max(round(H * cy - nh / 2), 0), H - nh)
    return im.crop((0, y0, W, y0 + nh))


# ── the icon ────────────────────────────────────────────────────────────────
icon = art('u02_reven_garage_icon')
s = min(icon.size)
icon = icon.crop(((icon.width - s) // 2, (icon.height - s) // 2, (icon.width + s) // 2, (icon.height + s) // 2))
# at 16 / 32 px the whole picture is mush: the cat on the roof, closer
face = icon.crop((int(s * .14), int(s * .06), int(s * .86), int(s * .78)))
for px in (1024, 512, 256, 192, 128, 64, 48):
    rounded(icon, px).save(B / f'icon-{px}.png')
for px in (32, 16):
    rounded(face, px, .2).save(B / f'icon-{px}.png')
rounded(icon, 512).save(B / 'pwa-512.png')
rounded(icon, 192).save(B / 'pwa-192.png')
icon.resize((180, 180), Image.LANCZOS).save(B / 'apple-touch-icon-180.png')        # iOS rounds it
mask = Image.new('RGB', (512, 512), icon.resize((1, 1)).getpixel((0, 0)))           # maskable: art in the safe 80 %
mask.paste(icon.resize((410, 410), Image.LANCZOS), (51, 51))
mask.save(B / 'pwa-maskable-512.png')
ico = [rounded(face, 16, .2), rounded(face, 32, .2), rounded(icon, 48), rounded(icon, 64)]
ico[2].save(B / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64)], append_images=ico)

# ── wordmark (vector) and the bar's lockup ─────────────────────────────────
wm = (KIT / 'b06_워드마크_고양이라인.svg').read_text()
(B / 'wordmark.svg').write_text(wm)
vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', wm).group(1).split()]
paths = re.search(r'<svg[^>]*>(.*)</svg>', wm, re.S).group(1)
buf = io.BytesIO()
rounded(icon, 256).save(buf, 'WEBP', quality=88)
data = base64.b64encode(buf.getvalue()).decode()
H = 128
k = (H * 0.92) / vb[3]
ww = vb[2] * k
W = H + 22 + ww
(B / 'lockup.svg').write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 {W:.1f} {H}" width="{W:.0f}" height="{H}">'
    f'<image href="data:image/webp;base64,{data}" x="0" y="0" width="{H}" height="{H}"/>'
    f'<g transform="translate({H + 22} {H * 0.04:.1f}) scale({k:.5f}) translate({-vb[0]} {-vb[1]})">{paths}</g></svg>\n')
print('lockup', round(W), 'x', H)

# ── link previews ──────────────────────────────────────────────────────────
crop_ratio(art('u09_hero_sign'), 1200 / 630, .5).resize((1200, 630), Image.LANCZOS).save(B / 'og-image-v3.jpg', quality=88)
art('u04_group_square').resize((1080, 1080), Image.LANCZOS).save(B / 'share-square-1080.jpg', quality=88)
crop_ratio(art('u12_mobile'), 1080 / 1920).resize((1080, 1920), Image.LANCZOS).save(B / 'share-story-1080x1920.jpg', quality=88)

# ── the crew pictures for the pages ─────────────────────────────────────────
pics = {
    'hero_sign': 'u09_hero_sign', 'group_square': 'u04_group_square', 'group_studio': 'u05_group_studio',
    'garage_wide': 'u06_garage_wide', 'workspace': 'u07_workspace', 'night_rest': 'u08_night_rest',
    'loading': 'u10_loading', 'mobile': 'u12_mobile', 'plush': 'u13_plush', 'patch': 'u03_patch', 'poko_icon': 'u01_poko_icon',
}
for out, src in pics.items():
    im = art(src)
    webp(im, A / f'{out}.webp', 1680)
    webp(im, A / f'{out}_sm.webp', 820, 80)
# the home profile polaroid (480×348): the square group, framed on the crew
crop_ratio(art('u04_group_square'), 480 / 348, .62).resize((960, 696), Image.LANCZOS).save(
    ROOT / 'public/assets/images/minihompy/profile_crew_v3.webp', 'WEBP', quality=84, method=6)
print('ok', sorted(p.name for p in B.iterdir()))
