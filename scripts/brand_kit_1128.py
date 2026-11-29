"""EUNGARAGE brand kit — the 11-28 official pictures (posters, banner, crew profiles, the four works).

  python3 scripts/brand_kit_1128.py    then  python3 scripts/brand_kit_docs.py && node scripts/brand_kit_pdf.mjs

Adds to ~/Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT, never deletes: what it replaces is moved to a
`_이전판_1127_보관` folder beside it. Every picture comes from assets/brand-v2/final (scripts/final_art_1128.py).
"""
from __future__ import annotations
from pathlib import Path
import shutil
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
FIN = ROOT / 'assets/brand-v2/final'
K = Path.home() / 'Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT'
LOGO = K / '01_공식로고/06_최종선택_CatGarageCrew/png'
LOCK_H = Image.open(LOGO / 'b06_공식로고_가로형_투명.png').convert('RGBA')
LOCK_H = LOCK_H.crop(LOCK_H.getbbox())
BAN = Image.open(FIN / 'eungarage_banner_art.png').convert('RGB')     # 3840×1280, crew in the middle 40%, calm sky left


def keep_old(folder: Path, names: list[str]) -> None:
    old = folder / '_이전판_1127_보관'
    for n in names:
        if (folder / n).exists():
            old.mkdir(exist_ok=True)
            shutil.move(str(folder / n), str(old / n))


def cover(im: Image.Image, w: int, h: int, cx: float = .5, cy: float = .5) -> Image.Image:
    r = w / h
    cw, ch = (round(im.height * r), im.height) if im.width / im.height > r else (im.width, round(im.width / r))
    x = min(max(round(im.width * cx - cw / 2), 0), im.width - cw)
    y = min(max(round(im.height * cy - ch / 2), 0), im.height - ch)
    return im.crop((x, y, x + cw, y + ch)).resize((w, h), Image.LANCZOS)


def plate(w_max: int, h_max: int) -> Image.Image:
    lk = LOCK_H.copy()
    lk.thumbnail((w_max, h_max), Image.LANCZOS)
    pad = Image.new('RGBA', (lk.width + 48, lk.height + 32), (0, 0, 0, 0))
    ImageDraw.Draw(pad).rounded_rectangle((0, 0, pad.width - 1, pad.height - 1), radius=min(26, pad.height // 3), fill=(255, 250, 244, 228))
    pad.alpha_composite(lk, (24, 16))
    return pad


BAND = (.22, .97)      # the crew's vertical extent in the banner (roof of POKO's horns → the rug)
CREW_X = (.29, .71)    # …and horizontal


def banner(w: int, h: int, logo: str, safe: tuple[int, int] | None = None, cy: float = .5) -> tuple[Image.Image, Image.Image | None]:
    """The six crew are always whole: where a plain crop would cut them (a very flat banner, a phone's
    safe area), the banner is fitted instead and the canvas around it is the same scene, softly blurred.
    The logo plate goes in the calm sky on the left, and only where it touches no one."""
    sw, sh = safe or (w, h)
    im = cover(BAN, w, h, .5, cy)
    # how much of the crew a plain crop keeps
    sc = max(w / BAN.width, h / BAN.height)
    vis_h = h / (BAN.height * sc)
    need = (BAND[1] - BAND[0]) * BAN.height * sc
    if need > sh * .98 or vis_h < 1 and (BAND[1] - BAND[0]) > vis_h:
        s2 = sh * .96 / ((BAND[1] - BAND[0]) * BAN.height)
        fg = BAN.resize((round(BAN.width * s2), round(BAN.height * s2)), Image.LANCZOS)
        # the canvas around it: the banner's own calm left side (sky, wall, hydrangeas), mirrored — no second crew
        side = BAN.crop((0, 0, round(BAN.width * .27), BAN.height))
        calm = Image.new('RGB', (side.width * 2, side.height))
        calm.paste(side, (0, 0)); calm.paste(side.transpose(Image.FLIP_LEFT_RIGHT), (side.width, 0))
        back = cover(calm, w, h).filter(ImageFilter.GaussianBlur(max(6, w // 160)))
        x = (w - fg.width) // 2
        y = round(h / 2 - (BAND[0] + BAND[1]) / 2 * fg.height)
        m = Image.new('L', fg.size, 255)
        f = max(12, fg.width // 40)
        d = ImageDraw.Draw(m)
        for i in range(f):
            a = round(255 * (i + 1) / f)
            d.rectangle((i, i, fg.width - 1 - i, fg.height - 1 - i), outline=a)
        back.paste(fg, (x, y), m)
        im, crew_l = back, x + CREW_X[0] * fg.width
    else:
        crew_l = w / 2 - (.5 - CREW_X[0]) * BAN.width * sc
    im = im.convert('RGBA')
    if logo == 'left':
        p = plate(int(sw * .2), int(sh * .34))
        x0 = (w - sw) // 2 + int(sw * .035)
        if x0 + p.width + 12 <= crew_l:   # never on a character
            y = (h - p.height) // 2 if safe else max(int(h * .1), (h - p.height) // 2 - int(h * .18))
            im.alpha_composite(p, (x0, y))
    prev = None
    if safe:
        prev = im.copy()
        ImageDraw.Draw(prev).rectangle(((w - sw) // 2, (h - sh) // 2, (w + sw) // 2, (h + sh) // 2), outline=(255, 60, 120), width=max(3, w // 500))
    return im.convert('RGB'), (prev.convert('RGB') if prev else None)


def readme(folder: Path, title: str, rows: list[tuple[str, str, str]], note: str = '') -> None:
    with open(folder / '안내.md', 'w') as f:
        f.write(f'# {title}\n\n| 파일 | 크기 | 쓰는 곳 |\n|---|---|---|\n')
        for r in rows: f.write(f'| `{r[0]}` | {r[1]} | {r[2]} |\n')
        if note: f.write(f'\n{note}\n')


# ── 06 SNS 배너: the official banner (R-02), MOMO in the middle ─────────────────
D = K / '06_SNS배너'
SPECS = [
    ('X_헤더_1500x500', 1500, 500, 'left', None, '프로필 사진이 왼쪽 아래를 가려요 — 로고는 왼쪽 위, 크루는 가운데'),
    ('Steam_개발사페이지_헤더_1920x622', 1920, 622, 'left', None, 'Steam 개발사/퍼블리셔 페이지 헤더 — 규격은 Steamworks 문서로 최종 확인'),
    ('LinkedIn_회사배너_1128x191', 1128, 191, 'left', None, '아주 납작해요 — 로고 왼쪽, 크루 가운데'),
    ('YouTube_채널배너_2560x1440', 2560, 1440, 'none', (1546, 423), '휴대폰은 가운데 1546×423(빨간 상자)만 보여요 — 그 안은 크루 여섯(모모 가운데). 채널 아이콘이 로고 역할'),
    ('Discord_서버배너_960x540', 960, 540, 'left', None, '서버 배너 — 로고 판이 크루에 닿으면 넣지 않아요(서버 아이콘이 로고 역할)'),
    ('Google_Play_개발자헤더_4096x2304', 4096, 2304, 'none', None, 'Google Play 개발자 페이지 헤더 — 크루가 가운데, 글자 없음'),
    ('스튜디오소개_배너_1920x640', 1920, 640, 'left', None, '홈페이지·소개서용'),
]
if not (D / '_이전판_1127_보관').exists():
    keep_old(D, [f'{n}.jpg' for n, *_ in SPECS] + ['YouTube_채널배너_2560x1440_안전영역표시.jpg'])
rows = []
for n, w, h, logo, safe, note in SPECS:
    im, prev = banner(w, h, logo, safe)
    im.save(D / f'{n}.jpg', quality=92)
    if prev: prev.save(D / f'{n}_안전영역표시.jpg', quality=88)
    rows.append((f'{n}.jpg', f'{w}×{h}', note))
shutil.copy(FIN / 'eungarage_banner.png', D / 'EUNGARAGE_공식배너_원본_3840x1280.png')
shutil.copy(FIN / 'eungarage_banner_art.png', D / 'EUNGARAGE_공식배너_글자없음_3840x1280.png')
rows += [('EUNGARAGE_공식배너_원본_3840x1280.png', '3840×1280', '원본(로고 포함)'), ('EUNGARAGE_공식배너_글자없음_3840x1280.png', '3840×1280', '로고를 직접 얹을 때')]
readme(D, 'SNS · 개발사 배너 (11-28 공식 배너)', rows, '배경은 11-28 공식 와이드 배너(모모 가운데, 크루 여섯이 각각 한 번씩, 아무도 잘리지 않음). 로고 판은 v3 가로형 로고 그대로. 11-27 판은 `_이전판_1127_보관/`.')

# ── 05 SNS 프로필: + the six crew profile icons ──────────────────────────────────
D = K / '05_SNS프로필/크루프로필_6종'
D.mkdir(parents=True, exist_ok=True)
for n in ('momo', 'nunu', 'ruki', 'poko', 'yomi', 'reven'):
    shutil.copy(FIN / f'profile_{n}_square.png', D / f'{n}_정사각_1024.png')
    shutil.copy(FIN / f'profile_{n}_circle.png', D / f'{n}_원형_1024.png')
    Image.open(FIN / f'profile_{n}_square.png').resize((400, 400), Image.LANCZOS).save(D / f'{n}_400.png')
readme(D, '크루 프로필 6종', [('<이름>_정사각_1024.png', '1024×1024', '정사각 프로필'), ('<이름>_원형_1024.png', '1024×1024 투명', '원형으로 자른 것(얼굴·소품 잘림 없음)'), ('<이름>_400.png', '400×400', 'SNS 업로드용')],
       '여섯 모두 같은 구도·빛·배경(보랏빛 밤하늘, 초승달, 분홍 구름). 포코=검은 박쥐 날개, 레븐=흰 고양이.')

# ── 20 공식 포스터 · 작품 포스터 (new folder) ───────────────────────────────────
D = K / '20_공식포스터_작품포스터'
D.mkdir(exist_ok=True)
rows = []
for src, dst, size, use in [
    ('eungarage_poster.png', 'EUNGARAGE_공식포스터_세로.png', '2352×3520', '프레스킷·소개서 표지·SNS 세로 게시물'),
    ('eungarage_poster_art.png', 'EUNGARAGE_공식포스터_글자없음.png', '2352×3520', '로고를 직접 얹을 때'),
    ('eungarage_banner.png', 'EUNGARAGE_공식배너.png', '3840×1280', '와이드 배너'),
    ('lunai_poster.png', 'LUNAI_공식포스터.png', '2400×3600', 'LUNAI'), ('lunai_hero.png', 'LUNAI_가로대표이미지.png', '3840×2160', 'LUNAI 홍보용 키 비주얼'),
    ('wormup_poster.png', 'WORM_UP_공식포스터.png', '2400×3600', 'WORM UP! (게임 공식 도트 원화)'), ('wormup_poster_en.png', 'WORM_UP_공식포스터_영문.png', '2400×3600', 'WORM UP! 영문'),
    ('wormup_hero.png', 'WORM_UP_가로대표이미지.png', '3840×2160', 'WORM UP! (게임 공식 도트 원화)'),
    ('codetta_poster.png', 'CODETTA_공식포스터.png', '2400×3600', 'CODETTA (게임 공식 도트 원화)'), ('codetta_hero.png', 'CODETTA_가로대표이미지.png', '3840×2160', 'CODETTA (게임 공식 도트 원화)'),
    ('liminal_poster.png', 'LIMINAL_3D_공식포스터.png', '2400×3600', 'LIMINAL 3D'), ('liminal_hero.png', 'LIMINAL_3D_가로대표이미지.png', '3840×2160', 'LIMINAL 3D 홍보용 키 비주얼'),
]:
    shutil.copy(FIN / src, D / dst)
    rows.append((dst, size, use))
readme(D, '공식 포스터 · 작품 포스터 (11-28)', rows,
       'LUNAI·LIMINAL 3D의 포스터·키 비주얼은 홍보용으로 만든 그림이에요(게임/앱 화면이 아님). CODETTA·WORM UP!은 게임의 공식 도트 원화를 그대로 키운 것이에요. 실제 화면은 각 작품 페이지의 ‘게임 화면’에 있어요.')

# ── 04 링크 공유: + each work's card ──────────────────────────────────────────
D = K / '04_링크공유이미지'
for n in ('eungarage', 'lunai', 'wormup', 'codetta', 'liminal'):
    shutil.copy(FIN / f'share_{n}_1200x630.jpg', D / f'작품공유_{n}_1200x630.jpg')
with open(D / '안내.md', 'a') as f:
    f.write('\n## 11-28 추가\n| `작품공유_<작품>_1200x630.jpg` | 1200×630 | 각 작품 페이지의 링크 미리보기(사이트에 연결됨) |\n')

# ── 14 프레스킷 · 19 최종선택본: + the poster and the banner ─────────────────────
for d in ('14_프레스킷', '19_최종선택본'):
    shutil.copy(FIN / 'eungarage_poster.png', K / d / '공식포스터_세로.png')
    shutil.copy(FIN / 'eungarage_banner.png', K / d / '공식배너_와이드.png')
P = K / '14_프레스킷/작품'
P.mkdir(exist_ok=True)
for n in ('lunai', 'wormup', 'codetta', 'liminal'):
    shutil.copy(FIN / f'{n}_poster.png', P / f'{n}_공식포스터.png')
    shutil.copy(FIN / f'{n}_hero.png', P / f'{n}_가로대표이미지.png')
print('kit updated')
