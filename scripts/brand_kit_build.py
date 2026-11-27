"""EUNGARAGE official brand kit (11-27) — built from the user's own pictures and the v3 logo.

No new AI images: every file here is cropped / composed from
  - the user's 14 pictures (assets/user-1127/{src,final}; MOMO-centre fixes in final/)
  - the v3 logo: icon = the user's REVEN-on-the-garage picture, wordmark = board 06 (traced SVG)
  - the 6 plush photos (11-26) and the site's crew frames
with Pretendard (SIL OFL 1.1) for any added text. Only verified facts are printed
(eungarage@gmail.com, eungarage.com, Seoul) — no phone, no address, no business number.

    python3 scripts/brand_kit_build.py
"""
from __future__ import annotations

import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
K = Path.home() / 'Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT'
U_SRC, U_FIN = ROOT / 'assets/user-1127/src', ROOT / 'assets/user-1127/final'
LOGO = K / '01_공식로고/06_최종선택_CatGarageCrew'
V3 = ROOT / 'public/assets/images/brand/v3'
FONT = str(ROOT / 'assets/brand-v2/fonts/Pretendard-Bold.ttf')

PLUM = (107, 42, 87)
PINK = (255, 143, 177)
CREAM = (255, 246, 236)
NIGHT = (36, 31, 74)
LAV = (200, 170, 235)


def art(n: str) -> Image.Image:
    p = U_FIN / f'{n}.png'
    return Image.open(p if p.exists() else U_SRC / f'{n}.png').convert('RGB')


ICON = art('u02_reven_garage_icon')
WORD = Image.open(max((LOGO / 'png').glob('b06_워드마크*'), key=lambda f: Image.open(f).width)).convert('RGBA')
LOCK_H = Image.open(LOGO / 'png/b06_공식로고_가로형_투명.png').convert('RGBA')
LOCK_V = Image.open(LOGO / 'png/b06_공식로고_세로형_투명.png').convert('RGBA')
PATCH = art('u03_patch')


def font(px: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT, px)


def cover(im: Image.Image, w: int, h: int, cx: float = .5, cy: float = .5) -> Image.Image:
    s = max(w / im.width, h / im.height)
    r = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = min(max(round(r.width * cx - w / 2), 0), r.width - w)
    y = min(max(round(r.height * cy - h / 2), 0), r.height - h)
    return r.crop((x, y, x + w, y + h))


def fit(im: Image.Image, w: int, h: int) -> Image.Image:
    s = min(w / im.width, h / im.height)
    return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)


def paste_c(bg: Image.Image, fg: Image.Image, cx: float, cy: float) -> None:
    bg.paste(fg, (round(cx - fg.width / 2), round(cy - fg.height / 2)), fg if fg.mode == 'RGBA' else None)


def rounded(im: Image.Image, px: int, r: float = .22) -> Image.Image:
    big = im.resize((px * 3, px * 3), Image.LANCZOS).convert('RGBA')
    m = Image.new('L', big.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, big.width - 1, big.height - 1), radius=int(big.width * r), fill=255)
    big.putalpha(m)
    return big.resize((px, px), Image.LANCZOS)


def circle(im: Image.Image, px: int) -> Image.Image:
    big = cover(im, px * 3, px * 3).convert('RGBA')
    m = Image.new('L', big.size, 0)
    ImageDraw.Draw(m).ellipse((0, 0, big.width - 1, big.height - 1), fill=255)
    big.putalpha(m)
    return big.resize((px, px), Image.LANCZOS)


def tinted(im: Image.Image, rgb: tuple[int, int, int], alpha: float = 1) -> Image.Image:
    a = im.split()[3].point(lambda v: int(v * alpha))
    out = Image.new('RGBA', im.size, rgb + (0,))
    out.putalpha(a)
    return out


def save(im: Image.Image, folder: str, name: str, jpg: bool = False) -> Path:
    p = K / folder / name
    p.parent.mkdir(parents=True, exist_ok=True)
    if jpg:
        im.convert('RGB').save(p, 'JPEG', quality=92)
    else:
        im.save(p)
    return p


def readme(folder: str, title: str, rows: list[tuple[str, str, str]], notes: str = '') -> None:
    t = f'# {title}\n\n| 파일 | 크기 | 쓰는 곳 |\n|---|---|---|\n' + ''.join(f'| `{a}` | {b} | {c} |\n' for a, b, c in rows)
    (K / folder / '안내.md').write_text(t + ('\n' + notes + '\n' if notes else ''))


# ── 02 이메일 프로필: 8 candidates, every one tested in a circle ─────────────
# The core of each must sit in the circle's middle 80 % (Gmail shows a circle).
def prof_icon() -> Image.Image:          # A: the v3 icon itself
    return cover(ICON, 1024, 1024)


def prof_icon_cream() -> Image.Image:    # B: the icon on cream, smaller, with breathing room
    bg = Image.new('RGB', (1024, 1024), CREAM)
    paste_c(bg, rounded(ICON, 700), 512, 512)
    return bg


def prof_patch() -> Image.Image:         # C: the embroidered patch (the user's picture 3)
    bg = Image.new('RGB', (1024, 1024), CREAM)
    p = cover(PATCH, 900, 900)
    m = Image.new('L', p.size, 0)
    ImageDraw.Draw(m).ellipse((40, 40, 860, 860), fill=255)
    bg.paste(p, (62, 62), m.filter(ImageFilter.GaussianBlur(2)))
    return bg


def prof_cat_close() -> Image.Image:     # D: the cat on the roof, close
    return cover(ICON.crop((int(ICON.width * .12), int(ICON.height * .04), int(ICON.width * .88), int(ICON.height * .8))), 1024, 1024)


def prof_night_word() -> Image.Image:    # E: night plate, icon + small wordmark
    bg = Image.new('RGB', (1024, 1024), NIGHT)
    g = Image.new('RGB', (1024, 1024), (90, 70, 150))
    m = Image.new('L', (1024, 1024), 0)
    ImageDraw.Draw(m).ellipse((60, 60, 964, 964), fill=200)
    bg = Image.composite(g, bg, m.filter(ImageFilter.GaussianBlur(160)))
    paste_c(bg, rounded(ICON, 520), 512, 430)
    w = tinted(fit(WORD, 560, 240), CREAM)
    paste_c(bg, w, 512, 790)
    return bg


def prof_momo() -> Image.Image:          # F: MOMO, the main character (plush photo)
    p = K / '17_생성원본/인형사진/plush_momo_원본_2048.png'
    return cover(Image.open(p).convert('RGB'), 1024, 1024, .45, .42)


def prof_poko() -> Image.Image:          # G: POKO's icon (the user's picture 1)
    return cover(art('u01_poko_icon'), 1024, 1024)


def prof_word_only() -> Image.Image:     # H: wordmark only on cream (letters, no picture)
    bg = Image.new('RGB', (1024, 1024), CREAM)
    paste_c(bg, fit(WORD, 760, 420), 512, 512)
    return bg


PROFILES = [
    ('A_아이콘', prof_icon, '공식 아이콘 그대로 — 추천(회사 메일·개발자 계정)'),
    ('B_아이콘_크림여백', prof_icon_cream, '크림 바탕에 여백 — 원형으로 잘려도 모서리까지 보임'),
    ('C_자수패치', prof_patch, '자수 패치 — 굿즈·SNS용으로 좋음'),
    ('D_고양이클로즈업', prof_cat_close, '작은 크기에서 얼굴이 가장 잘 보임'),
    ('E_밤하늘_워드마크', prof_night_word, '어두운 바탕 + 이름 — 이름이 32px 이하에서는 읽기 어려움'),
    ('F_모모_인형', prof_momo, '대표 캐릭터 모모 — 개인 계정처럼 보일 수 있음'),
    ('G_포코', prof_poko, '포코 — 공식 메일보다 팬·커뮤니티용'),
    ('H_워드마크만', prof_word_only, '글자만 — 48px 이하에서 읽기 어려움(비추천)'),
]
rows = []
for name, fn, note in PROFILES:
    im = fn()
    for px in (1024, 512, 256, 128, 48, 32):
        save(im.resize((px, px), Image.LANCZOS), '02_이메일프로필', f'{name}/{name}_{px}.png')
    save(circle(im, 1024), '02_이메일프로필', f'{name}/{name}_원형_투명_1024.png')
    rows.append((f'{name}/', '1024·512·256·128·48·32 PNG + 원형 투명', note))
# comparison sheet: each at 1024 (circle), 128, 48, 32 + a Gmail-like inbox row
W = 1600
sheet = Image.new('RGB', (W, 140 + len(PROFILES) * 170), (250, 248, 252))
d = ImageDraw.Draw(sheet)
d.text((40, 36), 'EUNGARAGE 이메일 프로필 시안 8종 — 원형 크롭 · 128 · 48 · 32px · 받은편지함 미리보기', fill=PLUM, font=font(30))
for i, (name, fn, note) in enumerate(PROFILES):
    y = 120 + i * 170
    im = fn()
    sheet.paste(circle(im, 140), (40, y), circle(im, 140))
    for j, px in enumerate((128, 48, 32)):
        c = circle(im, px)
        sheet.paste(c, (220 + j * 150, y + (140 - px) // 2), c)
    # inbox row
    ix = 720
    d.rounded_rectangle((ix, y + 30, W - 40, y + 110), radius=14, fill=(255, 255, 255), outline=(230, 225, 236))
    c = circle(im, 40)
    sheet.paste(c, (ix + 18, y + 50), c)
    d.text((ix + 76, y + 46), 'EUNGARAGE', fill=(32, 33, 36), font=font(22))
    d.text((ix + 230, y + 48), '[EUNGARAGE] 문의 주셔서 감사합니다 — 차고에서 답장을 보내요', fill=(95, 99, 104), font=font(19))
    d.text((ix + 76, y + 80), note, fill=(150, 110, 140), font=font(16))
    d.text((40, y + 146), name, fill=PLUM, font=font(18))
save(sheet, '02_이메일프로필', '_8종_비교.png')
readme('02_이메일프로필', '공식 이메일 프로필 — 8가지 시안', rows,
       '모두 원형으로 잘렸을 때 핵심이 가운데 80% 안에 오도록 만들었어요. 추천: **A(아이콘)**, 작은 크기 가독성은 **D(고양이 클로즈업)**.\n'
       'Gmail 적용: Google 계정 → 개인 정보 → 프로필 사진 → `*_1024.png` 업로드(정사각형, 원형으로 자동 표시).')

# ── 05 SNS 공통 프로필 ─────────────────────────────────────────────────────
for px in (1080, 800, 400, 320, 180, 110):
    save(prof_icon().resize((px, px), Image.LANCZOS), '05_SNS프로필', f'SNS_프로필_{px}.png')
save(circle(prof_icon(), 1080), '05_SNS프로필', 'SNS_프로필_원형미리보기_1080.png')
readme('05_SNS프로필', 'SNS 공통 프로필', [
    ('SNS_프로필_1080.png', '1080×1080', 'Instagram(320 이상), TikTok(200 이상), X(400 권장)'),
    ('SNS_프로필_800.png', '800×800', 'YouTube 채널 아이콘(800 권장)'),
    ('SNS_프로필_400.png', '400×400', 'X, LinkedIn 회사 로고(300 이상)'),
    ('SNS_프로필_320.png', '320×320', 'Instagram'),
    ('SNS_프로필_180.png / 110', '180 / 110', '작은 자리 확인용'),
], '모든 플랫폼이 원형으로 잘라 보여 줘요(LinkedIn 회사 로고만 정사각형). 그림이 원형 안에서 잘리지 않는지 `원형미리보기`로 확인했어요.\n규격은 2026-11 기준 각 플랫폼 도움말의 권장값이며, 플랫폼이 바꿀 수 있어요.')


# ── 06 SNS 배너 (safe zones marked in a preview, the banner itself clean) ────
def banner(w: int, h: int, src: str, cx: float, cy: float, logo: bool, safe: tuple[int, int] | None = None, logo_pos: str = 'left', xmin: float = 0) -> tuple[Image.Image, Image.Image]:
    a = art(src)
    # xmin: start right of the logo picture 6 has painted in its sky (no second logo beside ours)
    a = a.crop((int(a.width * xmin), 0, a.width, a.height))
    im = cover(a, w, h, cx, cy).convert('RGBA')
    if logo:
        lk = fit(LOCK_H, int((safe or (w, h))[0] * .22), int((safe or (w, h))[1] * .42))
        pad = Image.new('RGBA', (lk.width + 60, lk.height + 40), (0, 0, 0, 0))
        ImageDraw.Draw(pad).rounded_rectangle((0, 0, pad.width - 1, pad.height - 1), radius=26, fill=(255, 250, 244, 225))
        pad.paste(lk, (30, 20), lk)
        sw, sh = safe or (w, h)
        x = (w - sw) // 2 + int(sw * .04) if logo_pos == 'left' else (w - pad.width) // 2
        y = (h - pad.height) // 2 if safe else int(h * .1)
        im.paste(pad, (x, y), pad)
    prev = im.copy()
    if safe:
        dd = ImageDraw.Draw(prev)
        sw, sh = safe
        dd.rectangle(((w - sw) // 2, (h - sh) // 2, (w + sw) // 2, (h + sh) // 2), outline=(255, 60, 120), width=max(3, w // 500))
    return im.convert('RGB'), prev.convert('RGB')


BANNERS = [
    ('YouTube_채널배너_2560x1440', 2560, 1440, 'u09_hero_sign', .5, .5, (1546, 423), '휴대폰은 가운데 안전 영역 1546×423(빨간 상자)만 보여요 — 그 안은 크루(모모 가운데). 로고 판은 크루를 가려서 넣지 않았고, 그림 속 간판은 PC·TV 에서 보여요(채널 아이콘이 로고 역할)', 0),
    ('X_헤더_1500x500', 1500, 500, 'u06_garage_wide', .5, .575, None, '프로필 사진이 왼쪽 아래를 가려요 — 로고는 왼쪽 위', 0),
    ('Discord_서버배너_960x540', 960, 540, 'u09_hero_sign', .5, .5, None, '그림 자체에 로고가 있어 추가 로고 없음', 0),
    ('LinkedIn_회사배너_1128x191', 1128, 191, 'u06_garage_wide', .5, .6, None, '아주 납작해요 — 로고는 왼쪽', 0),
    ('Steam_개발사페이지_헤더_1920x622', 1920, 622, 'u06_garage_wide', .5, .575, None, 'Steam 개발사/퍼블리셔 홈페이지 헤더용 — 규격은 Steamworks 문서로 최종 확인 필요', 0),
    ('Google_Play_개발자헤더_4096x2304', 4096, 2304, 'u09_hero_sign', .5, .5, None, 'Google Play 개발자 페이지 헤더(4096×2304) — 그림에 로고 포함(원본 1672px 를 늘린 것이라 약간 부드러움)', 0),
    ('스튜디오소개_배너_1920x640', 1920, 640, 'u07_workspace', .5, .55, None, '홈페이지·소개서용 — 그림 속 간판 로고 사용', 0),
]
rows = []
for name, w, h, src, cx, cy, safe, note, xmin in BANNERS:
    # a logo plate unless the picture's own sign shows (YouTube: the sign is outside its safe area, so a plate)
    has_logo_in_art = src in ('u09_hero_sign', 'u07_workspace')
    im, prev = banner(w, h, src, cx, cy, not has_logo_in_art, safe, 'left', xmin)
    save(im, '06_SNS배너', f'{name}.jpg', jpg=True)
    if safe:
        save(prev, '06_SNS배너', f'{name}_안전영역표시.jpg', jpg=True)
    rows.append((f'{name}.jpg', f'{w}×{h}', note))
readme('06_SNS배너', 'SNS · 개발사 배너', rows, '배경 그림은 모두 사용자 제작 그림(모모 가운데 수정본 포함). 로고 판은 v3 가로형 로고.')

# ── 07 개발사 프로필 (only places that take a picture) ─────────────────────
DEV = [
    ('Steam_개발사_아바타_184.png', 184, 'Steam 커뮤니티 그룹/개발사 아바타(184×184)'),
    ('Google_Play_개발자아이콘_512.png', 512, 'Google Play 개발자 페이지 아이콘(512×512)'),
    ('itch_io_프로필_512.png', 512, 'itch.io 프로필 사진'),
    ('GitHub_조직_500.png', 500, 'GitHub 조직 프로필(정사각, 500 이상 권장)'),
    ('Apple_개발자_1024.png', 1024, 'App Store 에는 개발사 프로필 사진 칸이 없어요 — 각 앱 아이콘을 따로 씁니다. 개발자 웹사이트·문서용으로만'),
]
for n, px, _ in DEV:
    save(prof_icon().resize((px, px), Image.LANCZOS), '07_개발사프로필', n)
readme('07_개발사프로필', '개발사 프로필 이미지', [(n, f'{px}×{px}', u) for n, px, u in DEV],
       '게임마다의 앱 아이콘(LUNAI·WORM UP! 등)과 EUNGARAGE 개발사 로고는 다른 것이에요. 여기는 개발사 것만.')


# ── 08 게임 스플래시 ───────────────────────────────────────────────────────
def splash(w: int, h: int, dark: bool) -> Image.Image:
    bg = Image.new('RGB', (w, h), NIGHT if dark else CREAM)
    if dark:
        glow = Image.new('L', (w, h), 0)
        ImageDraw.Draw(glow).ellipse((w * .2, h * .15, w * .8, h * .85), fill=110)
        bg = Image.composite(Image.new('RGB', (w, h), (88, 68, 150)), bg, glow.filter(ImageFilter.GaussianBlur(min(w, h) * .18)))
    lock = LOCK_V if h > w else LOCK_H
    lk = fit(lock, int(w * (.62 if h > w else .46)), int(h * (.36 if h > w else .4)))
    if dark:
        r, g, b, a = lk.split()
        # light letters on the night: recolour only the plum ink, keep the icon's own colours
        px = lk.load()
        for yy in range(lk.height):
            for xx in range(lk.width):
                pr, pg, pb, pa = px[xx, yy]
                if pa and pr < 140 and pg < 90 and pb < 130 and abs(pr - 107) < 60:
                    px[xx, yy] = (255, 246, 236, pa)
    bg.paste(lk, ((w - lk.width) // 2, (h - lk.height) // 2), lk)
    return bg


for dark in (False, True):
    t = '어두운' if dark else '밝은'
    save(splash(1920, 1080, dark), '08_게임스플래시', f'PC_16x9_{t}배경_1920x1080.png')
    save(splash(1080, 1920, dark), '08_게임스플래시', f'모바일_세로_{t}배경_1080x1920.png')
save(LOCK_H, '08_게임스플래시', '개발사로고_투명_가로형.png')
save(LOCK_V, '08_게임스플래시', '개발사로고_투명_세로형.png')
readme('08_게임스플래시', '게임 시작 화면(개발사 로고)', [
    ('PC_16x9_밝은배경 / 어두운배경', '1920×1080', 'PC·Steam 게임 시작 화면'),
    ('모바일_세로_밝은/어두운', '1080×1920', '모바일 앱 시작 화면'),
    ('개발사로고_투명_가로/세로', '원본', '게임 엔진에 직접 넣어 쓰는 투명 로고'),
], '권장: 1.5~2초만 보여 주고 바로 넘기기(긴 인트로 강제 금지). 어두운 판은 글자만 크림색으로 바꿨어요.')

# ── 03 / 04 홈페이지 · 공유 이미지 ───────────────────────────────────────────
for n, src in [('대표이미지_차고간판_모모가운데', 'u09_hero_sign'), ('차고와이드', 'u06_garage_wide'), ('작업실', 'u07_workspace'),
               ('단체_정사각', 'u04_group_square'), ('단체_스튜디오', 'u05_group_studio'), ('밤휴식', 'u08_night_rest'),
               ('로딩', 'u10_loading'), ('모바일세로', 'u12_mobile'), ('인형컬렉션_콘셉트', 'u13_plush')]:
    im = art(src)
    save(im, '03_홈페이지이미지', f'원본크기/{n}.png')
    w = min(1680, im.width)
    im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(K / '03_홈페이지이미지' / f'{n}.webp', 'WEBP', quality=84)
readme('03_홈페이지이미지', '홈페이지 이미지', [('원본크기/*.png', '사용자 원본 크기', '보관·인쇄'), ('*.webp', '가로 최대 1680', '웹사이트')],
       '사이트에 실제로 쓰는 곳: 로딩(PC=로딩, 휴대폰=모바일세로) · 홈 미니홈피 사진(단체_정사각) · 크루(단체_스튜디오) · 스튜디오(작업실) · 작품(차고와이드).\n'
       '인형컬렉션_콘셉트: **실제 판매 굿즈가 아닌 콘셉트 그림** — 쓸 때 "콘셉트"라고 표시하세요.')
for n in ('og-image-v3.jpg', 'share-square-1080.jpg', 'share-story-1080x1920.jpg'):
    shutil.copy(V3 / n, K / '04_링크공유이미지' / n)
og = Image.open(V3 / 'og-image-v3.jpg')
for n, (w, h) in [('X_카드_1200x628.jpg', (1200, 628)), ('카카오톡_800x400.jpg', (800, 400)), ('Discord_미리보기_1200x630.jpg', (1200, 630))]:
    cover(og, w, h).save(K / '04_링크공유이미지' / n, 'JPEG', quality=90)
readme('04_링크공유이미지', '링크 공유 이미지', [
    ('og-image-v3.jpg', '1200×630', '사이트에 연결됨(og:image, twitter:image) — 카카오톡·Discord·X·Slack 모두 이것을 읽어요'),
    ('share-square-1080.jpg', '1080×1080', '인스타그램 게시물 등 정사각'),
    ('share-story-1080x1920.jpg', '1080×1920', '스토리·릴스·쇼츠 세로'),
    ('X_카드_1200x628 / 카카오톡_800x400 / Discord_1200x630', '각 규격', '직접 올릴 때 쓰는 잘라 둔 판'),
])

# ── 12 명함 · 이메일 서명 ────────────────────────────────────────────────────
DPI = 300
cw, ch = round(90 / 25.4 * DPI), round(50 / 25.4 * DPI)   # 90 × 50 mm
front = Image.new('RGB', (cw, ch), CREAM)
lk = fit(LOCK_H, int(cw * .62), int(ch * .32))
front.paste(lk, (int(cw * .08), int(ch * .14)), lk)
d = ImageDraw.Draw(front)
d.text((int(cw * .08), int(ch * .58)), 'Independent Game & App Studio', fill=PLUM, font=font(34))
d.text((int(cw * .08), int(ch * .70)), 'eungarage@gmail.com', fill=(120, 80, 110), font=font(32))
d.text((int(cw * .08), int(ch * .80)), 'eungarage.com  ·  Seoul, Korea', fill=(120, 80, 110), font=font(32))
d.rectangle((0, ch - 18, cw, ch), fill=PINK)
back = cover(art('u04_group_square'), cw, ch, .5, .62)
save(front, '12_명함_이메일서명', '명함_앞면_90x50mm_300dpi.png')
save(back, '12_명함_이메일서명', '명함_뒷면_90x50mm_300dpi.png')
sig = Image.new('RGBA', (600, 120), (0, 0, 0, 0))
sig.paste(fit(LOCK_H, 360, 110), (0, 5), fit(LOCK_H, 360, 110))
save(sig, '12_명함_이메일서명', '이메일서명_로고_600x120.png')
save(rounded(ICON, 96), '12_명함_이메일서명', '이메일서명_소형아이콘_96.png')
(K / '12_명함_이메일서명' / '이메일서명.html').write_text('''<!-- EUNGARAGE email signature. Paste into Gmail: Settings → General → Signature (open this file in a browser, select all, copy, paste).
     The images are loaded from eungarage.com: they work once the 2.0 site is live (until then use the PNG files in this folder). -->
<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#5a3550;font-size:13px;line-height:1.5">
  <tr>
    <td style="padding-right:14px;vertical-align:middle"><img src="https://eungarage.com/assets/images/brand/v3/icon-128.png" width="56" height="56" alt="EUNGARAGE" style="display:block;border-radius:12px"></td>
    <td style="border-left:2px solid #ff8fb1;padding-left:14px;vertical-align:middle">
      <div style="font-weight:700;font-size:15px;color:#6b2a57">EUNGARAGE</div>
      <div>Independent Game &amp; App Studio · Little Garage, Big Worlds.</div>
      <div><a href="mailto:eungarage@gmail.com" style="color:#c0457e;text-decoration:none">eungarage@gmail.com</a> · <a href="https://eungarage.com" style="color:#c0457e;text-decoration:none">eungarage.com</a></div>
    </td>
  </tr>
</table>
''')
readme('12_명함_이메일서명', '명함 · 이메일 서명', [
    ('명함_앞면/뒷면', '1063×591 (90×50mm, 300dpi)', '인쇄소 업로드용(재단 여백 필요하면 인쇄소 규격에 맞춰 늘리기)'),
    ('이메일서명.html', 'HTML', 'Gmail 서명 — 브라우저로 열어 전체 복사 → 붙여넣기'),
    ('이메일서명_로고 / 소형아이콘', 'PNG', '이미지만 넣는 서명용'),
], '이름·전화·주소·사업자 번호는 확인되지 않아 넣지 않았어요. 필요하면 직접 추가하세요.')


# ── 13 사업용 이미지 ────────────────────────────────────────────────────────
def a4(cover_src: str, title: str, sub: str) -> Image.Image:
    W_, H_ = 2480, 3508
    pg = Image.new('RGB', (W_, H_), CREAM)
    top = cover(art(cover_src), W_, int(H_ * .58), .5, .5)
    pg.paste(top, (0, 0))
    lk = fit(LOCK_H, int(W_ * .62), 400)
    pg.paste(lk, ((W_ - lk.width) // 2, int(H_ * .64)), lk)
    d_ = ImageDraw.Draw(pg)
    for txt, y, sz, col in [(title, .78, 110, PLUM), (sub, .83, 60, (150, 100, 135)), ('eungarage.com · eungarage@gmail.com', .93, 52, (150, 100, 135))]:
        tw = d_.textlength(txt, font=font(sz))
        d_.text(((W_ - tw) / 2, H_ * y), txt, fill=col, font=font(sz))
    return pg


save(a4('u09_hero_sign', '제안서', 'Proposal'), '13_사업용이미지', '제안서_표지_A4_300dpi.png')
save(a4('u07_workspace', '회사 소개서', 'Studio Introduction'), '13_사업용이미지', '회사소개서_표지_A4_300dpi.png')
hdr = Image.new('RGB', (2480, 300), (255, 255, 255))
hdr.paste(fit(LOCK_H, 900, 200), (120, 50), fit(LOCK_H, 900, 200))
ImageDraw.Draw(hdr).rectangle((0, 286, 2480, 300), fill=PINK)
save(hdr, '13_사업용이미지', '공식문서_머리글_A4폭_2480x300.png')
wm = Image.new('RGBA', LOCK_H.size, (0, 0, 0, 0))
wm.paste(LOCK_H, (0, 0), LOCK_H)
wm.putalpha(wm.split()[3].point(lambda v: int(v * .35)))
save(fit(wm, 1200, 600), '13_사업용이미지', '워터마크_투명_35퍼센트.png')
save(tinted(fit(LOCK_H, 800, 400), (255, 255, 255), .6), '13_사업용이미지', '게임홍보용_워터마크_흰색_60퍼센트.png')
readme('13_사업용이미지', '사업용 이미지', [
    ('제안서_표지 / 회사소개서_표지', 'A4 2480×3508 (300dpi)', '문서 첫 장'),
    ('공식문서_머리글', '2480×300', 'A4 문서 머리글'),
    ('워터마크_투명_35퍼센트', 'PNG 투명', '사진·자료 구석'),
    ('게임홍보용_워터마크_흰색', 'PNG 투명', '게임 스크린샷 위(어두운 화면용)'),
])

# ── 14 프레스킷 ─────────────────────────────────────────────────────────────
pk = K / '14_프레스킷'
for n in ('대표이미지_차고간판_모모가운데', '작업실', '차고와이드', '단체_정사각', '밤휴식'):
    shutil.copy(K / '03_홈페이지이미지' / f'원본크기/{n}.png', pk / f'{n}.png')
for n in ('eungarage_logo_horizontal.png', 'eungarage_logo_vertical.png', 'wordmark.svg', 'logo_small_pixel.svg', 'icon-1024.png'):
    shutil.copy(V3 / n, pk / n)
(pk / '팩트시트.md').write_text('''# EUNGARAGE — 프레스 팩트시트

- **이름**: EUNGARAGE (은가라지)
- **소개**: 여섯 크루가 사는 작은 차고에서 게임과 앱을 만드는 서울의 독립 스튜디오. 낮에는 평범한 차고, 밤에는 게임 세계를 만드는 곳.
- **슬로건**: Little Garage, Big Worlds.
- **크루**: 모모(대표·기획·총괄, 핑크) · 누누(개발) · 루키(리서치·자료) · 포코(스토리·세계관) · 요미(음악·사운드) · 임레븐(스튜디오 고양이)
- **작품**: LUNAI · LIMINAL · WORM UP! · LUMIORA · RUBATO (모두 개발 중, 자세한 내용은 eungarage.com/press.html)
- **웹사이트**: https://eungarage.com · **연락**: eungarage@gmail.com
- **위치**: 대한민국 서울

이미지는 기사·소개 목적으로 자유롭게 쓸 수 있어요. 로고의 비율·색을 바꾸지 말아 주세요.
''')

# ── 19 최종선택본 ───────────────────────────────────────────────────────────
fs = K / '19_최종선택본'
for src, dst in [(LOGO / 'png/b06_공식로고_가로형_투명.png', '공식로고_가로형.png'), (LOGO / 'png/b06_공식로고_세로형_투명.png', '공식로고_세로형.png'),
                 (V3 / 'icon-1024.png', '공식아이콘_1024.png'), (V3 / 'wordmark.svg', '워드마크.svg'), (V3 / 'favicon.ico', 'favicon.ico'),
                 (K / '02_이메일프로필/A_아이콘/A_아이콘_1024.png', '이메일프로필_추천_A.png'), (V3 / 'og-image-v3.jpg', '공유이미지_1200x630.jpg')]:
    shutil.copy(src, fs / dst)
print('built')
