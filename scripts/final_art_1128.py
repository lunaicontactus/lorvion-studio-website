"""EUNGARAGE 2.0 — the 11-28 official pictures, from their originals to the site's copies.

  python3 scripts/final_art_1128.py

In : assets/brand-v2/generated/*.png   (text-free art made with ElevenLabs, one call each)
     assets/brand-v2/final/r01_poster_art.png (the same, with the stray toy in the kennel painted out)
     assets/works-ref/<work>/…         (each work's OWN official art, copied read-only from its repository)
     the confirmed V3 logo (brand kit, never redrawn — only placed)
Out: assets/brand-v2/final/…           masters (PNG, full size)
     public/assets/images/key/…        the site's copies (WebP)
     public/assets/images/crew-icons/… the six profile icons
     public/assets/images/artwork/…    the wall prints of the 2.0 garage
     public/assets/images/social/v2/…  link-preview pictures

Text is never generated: logos are the works' own files, titles are set in Pretendard.
Pixel art (CODETTA, WORM UP!) is enlarged by whole pixels only (nearest), never smoothed.
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GEN, FIN, REF = f'{R}/assets/brand-v2/generated', f'{R}/assets/brand-v2/final', f'{R}/assets/works-ref'
PUB = f'{R}/public/assets/images'
KIT = os.path.expanduser('~/Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT/01_공식로고/06_최종선택_CatGarageCrew/png')
FONT = f'{R}/assets/brand-v2/fonts/Pretendard-Bold.ttf'
for d in (FIN, f'{PUB}/key', f'{PUB}/crew-icons', f'{PUB}/artwork', f'{PUB}/social/v2'): os.makedirs(d, exist_ok=True)
CREAM = (255, 246, 232)

def webp(im, path, w=None, q=84):
    if w and im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.convert('RGB').save(path, 'WEBP', quality=q, method=6)

def cover(im, w, h, cx=0.5, cy=0.5, resample=Image.LANCZOS):
    """Crop to w:h around (cx, cy), then scale to w×h."""
    r = w / h
    if im.width / im.height > r: cw, ch = round(im.height * r), im.height
    else: cw, ch = im.width, round(im.width / r)
    x = min(max(round(im.width * cx - cw / 2), 0), im.width - cw); y = min(max(round(im.height * cy - ch / 2), 0), im.height - ch)
    return im.crop((x, y, x + cw, y + ch)).resize((w, h), resample)

def halo(logo, colour=CREAM, spread=10, blur=14, strength=0.92):
    """A soft light backing behind an unmodified logo, so plum letters read on a night sky."""
    a = logo.split()[3]
    grown = a.filter(ImageFilter.MaxFilter(spread * 2 + 1)).filter(ImageFilter.GaussianBlur(blur))
    grown = grown.point(lambda v: min(255, int(v * 1.6 * strength)))
    back = Image.new('RGBA', logo.size, colour + (0,)); back.putalpha(grown)
    return Image.alpha_composite(back, logo)

def place(base, layer, cx, top, width):
    layer = layer.resize((width, round(layer.height * width / layer.width)), Image.LANCZOS)
    base.alpha_composite(layer, (round(base.width * cx - width / 2), top))
    return top + layer.height

def text(base, s, cx, top, size, fill, tracking=0.0, shadow=None):
    f = ImageFont.truetype(FONT, size)
    d = ImageDraw.Draw(base)
    widths = [d.textlength(ch, font=f) for ch in s]
    total = sum(widths) + tracking * size * (len(s) - 1)
    x = base.width * cx - total / 2
    for ch, w in zip(s, widths):
        if shadow: d.text((x + size * 0.03, top + size * 0.05), ch, font=f, fill=shadow)
        d.text((x, top), ch, font=f, fill=fill)
        x += w + tracking * size
    return top + round(size * 1.25)

def pad_logo(path, pad):
    im = Image.open(path).convert('RGBA'); box = im.getbbox(); im = im.crop(box)
    out = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0)); out.alpha_composite(im, (pad, pad)); return out

used = []   # (file, what it is, made from)

# ── 1. EUNGARAGE official poster (R-01) ────────────────────────────────────────
art = Image.open(f'{FIN}/r01_poster_art.png').convert('RGBA')
wm = pad_logo(f'{KIT}/b06_워드마크_고양이라인_2544x1103.png', 60)
poster = art.copy()
place(poster, halo(wm, spread=12, blur=18), 0.5, round(art.height * 0.03), round(art.width * 0.54))
text(poster, 'Little Garage, Big Worlds.', 0.5, round(art.height * 0.928), round(art.width * 0.036), (110, 42, 92), 0.04, shadow=(255, 246, 232, 235))
text(poster, 'GAME  ·  DESIGN  ·  ILLUSTRATION  ·  AUDIO', 0.5, round(art.height * 0.963), round(art.width * 0.017), (122, 84, 140), 0.12)
poster.convert('RGB').save(f'{FIN}/eungarage_poster.png'); art.convert('RGB').save(f'{FIN}/eungarage_poster_art.png')
webp(poster, f'{PUB}/key/eungarage_poster.webp', 1400); webp(poster, f'{PUB}/key/eungarage_poster_sm.webp', 640)
webp(art, f'{PUB}/key/eungarage_poster_art.webp', 1400)
webp(poster, f'{PUB}/artwork/eungarage-poster-full.webp', 1200); webp(poster, f'{PUB}/artwork/eungarage-poster-wall.webp', 360, 82)
used += [('eungarage_poster.png', 'EUNGARAGE 공식 세로 포스터 2352×3520 (로고·문구 합성)', 'r01_poster_v1 + V3 워드마크'), ('eungarage_poster_art.png', '같은 그림, 글자 없는 원화', 'r01_poster_v1')]

# ── 2. EUNGARAGE wide banner (R-02) ───────────────────────────────────────────
ban = Image.open(f'{GEN}/r02_banner_v1.png').convert('RGBA')
ban.convert('RGB').save(f'{FIN}/eungarage_banner_art.png')
b = ban.copy()
lw = round(ban.width * 0.215)
y = place(b, halo(wm, spread=10, blur=16), 0.145, round(ban.height * 0.16), lw)
text(b, 'Little Garage, Big Worlds.', 0.145, y - 14, round(ban.width * 0.0118), CREAM, 0.04, shadow=(63, 50, 110, 150))
b.convert('RGB').save(f'{FIN}/eungarage_banner.png')
webp(ban, f'{PUB}/key/eungarage_banner_art.webp', 2400); webp(ban, f'{PUB}/key/eungarage_banner_art_sm.webp', 1200)
webp(b, f'{PUB}/key/eungarage_banner.webp', 2400); webp(b, f'{PUB}/key/eungarage_banner_sm.webp', 1200)
# phones: the crew are in the middle of the banner, so the middle is the phone's picture
mob = cover(ban, 1600, 1200, 0.5, 0.5); webp(mob, f'{PUB}/key/eungarage_banner_mobile.webp', 1200); mob.convert('RGB').save(f'{FIN}/eungarage_banner_mobile_4x3.png')
sq = cover(ban, 1280, 1280, 0.5, 0.5); sq.convert('RGB').save(f'{FIN}/eungarage_banner_square.png')
used += [('eungarage_banner.png', 'EUNGARAGE 와이드 배너 3840×1280 (왼쪽 로고)', 'r02_banner_v1 + V3 워드마크'), ('eungarage_banner_art.png', '같은 그림, 글자 없는 원화', 'r02_banner_v1'), ('eungarage_banner_mobile_4x3.png', '모바일용 가운데 4:3', 'r02_banner_v1'), ('eungarage_banner_square.png', '정사각 가운데', 'r02_banner_v1')]

# ── 3. Six crew profile icons (R-03): one sheet → six tiles ────────────────────
sheet = Image.open(f'{GEN}/r03_profiles_v1.png').convert('RGB')
g = np.asarray(sheet.convert('L')).astype(np.int16)
def gutters(profile, n):
    """The white lines between tiles: runs of near-white columns/rows, away from the edges."""
    white = profile > 236; runs = []; i = 0
    while i < len(white):
        if white[i]:
            j = i
            while j < len(white) and white[j]: j += 1
            runs.append((i, j)); i = j
        else: i += 1
    mid = [r for r in runs if r[0] > len(white) * 0.1 and r[1] < len(white) * 0.9]
    mid.sort(key=lambda r: r[0] - r[1]); return sorted(mid[:n])
gx, gy = gutters(g.mean(axis=0), 2), gutters(g.mean(axis=1), 1)
xs = [0, *[v for r in gx for v in r], sheet.width]; ys = [0, *[v for r in gy for v in r], sheet.height]
ORDER = [['momo', 'nunu', 'ruki'], ['poko', 'yomi', 'reven']]
for r in range(2):
    for c in range(3):
        x0, x1, y0, y1 = xs[c * 2], xs[c * 2 + 1], ys[r * 2], ys[r * 2 + 1]
        tile = sheet.crop((x0 + 4, y0 + 4, x1 - 4, y1 - 4))
        s = min(tile.size); tile = cover(tile, s, s).resize((1024, 1024), Image.LANCZOS)
        name = ORDER[r][c]
        tile.save(f'{FIN}/profile_{name}_square.png')
        m = Image.new('L', (4096, 4096), 0); ImageDraw.Draw(m).ellipse((0, 0, 4095, 4095), fill=255); m = m.resize((1024, 1024), Image.LANCZOS)
        circ = tile.convert('RGBA'); circ.putalpha(m); circ.save(f'{FIN}/profile_{name}_circle.png')
        webp(tile, f'{PUB}/crew-icons/{name}.webp', 512, 86); webp(tile, f'{PUB}/crew-icons/{name}_sm.webp', 192, 84)
        used.append((f'profile_{name}_square.png / _circle.png', f'{name} 프로필 아이콘 1024 (정사각·원형)', 'r03_profiles_v1'))

# ── 4. The four works: poster 2:3 (2400×3600), hero 16:9 (3840×2160) ───────────
PW, PH, HW, HH = 2400, 3600, 3840, 2160
def finish(work, poster, hero, poster_art=None, note=''):
    poster.convert('RGB').save(f'{FIN}/{work}_poster.png'); hero.convert('RGB').save(f'{FIN}/{work}_hero.png')
    if poster_art is not None: poster_art.convert('RGB').save(f'{FIN}/{work}_poster_art.png')
    webp(poster, f'{PUB}/key/{work}_poster.webp', 1200); webp(poster, f'{PUB}/key/{work}_poster_sm.webp', 480)
    webp(hero, f'{PUB}/key/{work}_hero.webp', 1920); webp(hero, f'{PUB}/key/{work}_hero_sm.webp', 960)
    webp(cover(hero, 1200, 900), f'{PUB}/key/{work}_thumb.webp', 720)                    # the list's 4:3
    webp(poster, f'{PUB}/artwork/{work}-poster-full.webp', 1200); webp(poster, f'{PUB}/artwork/{work}-poster-wall.webp', 360, 82)
    used.append((f'{work}_poster.png', f'{work} 공식 포스터 {PW}×{PH}', note)); used.append((f'{work}_hero.png', f'{work} 가로 대표 이미지 {HW}×{HH}', note))

# LUNAI — generated from the app's own renders; the name is set in type (the app has no wordmark file)
la = Image.open(f'{GEN}/lunai_poster_v1.png').convert('RGBA'); la = cover(la, PW, PH)
lp = la.copy()
y = text(lp, 'LUNAI', 0.5, round(PH * 0.115), round(PW * 0.135), CREAM, 0.16, shadow=(69, 49, 111, 140))
text(lp, '감정일기와 반려먼지', 0.5, y + 6, round(PW * 0.034), CREAM, 0.10, shadow=(69, 49, 111, 150))
lh = cover(Image.open(f'{GEN}/lunai_hero_v1.png').convert('RGBA'), HW, HH)
finish('lunai', lp, lh, la, 'ElevenLabs 생성(앱의 공식 모찌 렌더·화면 참고) + 제목은 글꼴 조판')

# LIMINAL 3D — generated from the game's own 3D spaces; the logo is the project's own file, in its light form
ga = cover(Image.open(f'{GEN}/liminal_poster_v1.png').convert('RGBA'), PW, PH)
lg = Image.open(f'{REF}/liminal/liminal_logo_main_v01.png').convert('RGBA'); lg = lg.crop(lg.getbbox())
px = np.array(lg); rgb = px[..., :3].astype(int); dark = (rgb.max(axis=2) < 70)      # the black letters → bone white; the brown threshold bar stays
px[dark, 0], px[dark, 1], px[dark, 2] = 237, 230, 218
lgl = Image.fromarray(px)
gp = ga.copy()
sh = Image.new('RGBA', gp.size, (0, 0, 0, 0)); grad = Image.new('L', (1, PH), 0)
for i in range(PH): grad.putpixel((0, i), max(0, int(120 * (1 - i / (PH * 0.30)))))
sh.putalpha(grad.resize((PW, PH))); gp = Image.alpha_composite(gp, sh)                # a little more night behind the title
y = place(gp, lgl, 0.5, round(PH * 0.085), round(PW * 0.56))
text(gp, '3D  NARRATIVE  MYSTERY', 0.5, y + 44, round(PW * 0.021), (214, 190, 150), 0.22)
gh = cover(Image.open(f'{GEN}/liminal_hero_v1.png').convert('RGBA'), HW, HH)
finish('liminal', gp, gh, ga, 'ElevenLabs 생성(실제 3D 공간 캡처 참고) + 프로젝트 공식 로고(밝은 판)')
lgl.save(f'{FIN}/liminal_logo_light.png')

# CODETTA — the game's own official pixel art, enlarged by whole pixels (no generation)
cp = Image.open(f'{REF}/codetta/vertical_capsule_600x900.png').convert('RGBA').resize((PW, PH), Image.NEAREST)
ch = Image.open(f'{REF}/codetta/keyvisual_v82.png').convert('RGBA').resize((HW, HH), Image.NEAREST)
finish('codetta', cp, ch, None, '게임 공식 원화 그대로(세로 캡슐 600×900 ×4, 키 비주얼 640×360 ×6, 정수 배율)')

# WORM UP! — the game's own official pixel art, enlarged by whole pixels (no generation)
wp = Image.open(f'{REF}/wormup/library_capsule_ko.png').convert('RGBA').resize((PW, PH), Image.NEAREST)
wh_src = Image.open(f'{REF}/wormup/library_hero_ko.png').convert('RGBA')            # 3840×1240, no lettering
wh = wh_src.crop((0, 0, 2204, 1240)).resize((HW, HH), Image.NEAREST) if False else cover(wh_src.crop((0, 0, 2205, 1240)), HW, HH, resample=Image.NEAREST)
finish('wormup', wp, wh, None, '게임 공식 원화 그대로(라이브러리 캡슐 600×900 ×4, 라이브러리 히어로 왼쪽 16:9)')
# the English posters, for the English site and the kit
Image.open(f'{REF}/wormup/library_capsule_en.png').convert('RGB').resize((PW, PH), Image.NEAREST).save(f'{FIN}/wormup_poster_en.png')
webp(Image.open(f'{FIN}/wormup_poster_en.png'), f'{PUB}/key/wormup_poster_en.webp', 1200); webp(Image.open(f'{FIN}/wormup_poster_en.png'), f'{PUB}/key/wormup_poster_en_sm.webp', 480)

# ── 5. Link-preview pictures (1200×630) ───────────────────────────────────────
def share(name, im, logo=None, lw=0.34, cx=0.5, top=0.1):
    s = cover(im.convert('RGBA'), 1200, 630)
    if logo is not None: place(s, logo, cx, round(630 * top), round(1200 * lw))
    s.convert('RGB').save(f'{PUB}/social/v2/{name}.jpg', quality=88); s.convert('RGB').save(f'{FIN}/share_{name}_1200x630.jpg', quality=92)
share('eungarage', b)
share('lunai', lh); share('liminal', gh, lgl, 0.3, 0.26, 0.12)
share('codetta', Image.open(f'{REF}/codetta/keyart_v82.png').resize((3840, 2160), Image.NEAREST))
share('wormup', Image.open(f'{REF}/wormup/main_capsule_ko.png').resize((2464, 1412), Image.NEAREST))

with open(f'{FIN}/_MADE_1128.tsv', 'w') as f:
    f.write('file\twhat\tfrom\n'); [f.write('\t'.join(u) + '\n') for u in used]
print('ok', len(used), 'masters; tiles x', xs, 'y', ys)
