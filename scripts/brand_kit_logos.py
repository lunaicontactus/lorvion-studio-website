"""EUNGARAGE official logo system (11-26), from the approved board-06 mark.

Every file is real vector: the cat + garage are the paths of scripts/brand_v2.py,
the letters are Pretendard Bold (SIL OFL 1.1) turned into outlines — no font
is needed to open them and no raster is embedded.

    python3 scripts/brand_kit_logos.py   →  ~/Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT/01_공식로고/svg/*.svg
    node scripts/brand_kit_png.mjs       →  …/png/*.png, …/favicon.ico (rasters of the same files)
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brand_v2 as B  # noqa: E402  (re-writes the site's own v2 marks identically)

KIT = Path.home() / 'Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT/01_공식로고/svg'
KIT.mkdir(parents=True, exist_ok=True)

PLUM, CREAM, NIGHT = B.PLUM, '#fff6ee', '#241f4a'
TAG = 'Little Garage, Big Worlds.'


def inner(svg: str) -> str:
    return svg.split('viewBox="0 0 512 512">', 1)[1].rsplit('</svg>', 1)[0]


MARK, MARK_S, MARK_T = inner(B.mark), inner(B.mark_small), inner(B.mark_tiny)
# the small mark's drawing alone (no sky, no glow): for placing on a sky of our own
ART_S = re.sub(r'<rect width="512" height="512" fill="url\(#(sky|glow)\)"/>', '', MARK_S.split('</defs>', 1)[1]).replace('<g clip-path="url(#t)">', '<g>')
LETTERS, LW = B.text_path('EUNGARAGE', 100, 0, 0)
TAGP, TW = B.text_path(TAG, 34, 0, 0, tracking=0.01)
WM, WW, WH = B.wordmark()


def letters(fill: str, sw: float = 8) -> str:
    return f'<path d="{LETTERS}" fill="{fill}" stroke="{fill}" stroke-width="{sw}" stroke-linejoin="round" paint-order="stroke"/>'


def tag(fill: str) -> str:
    return f'<path d="{TAGP}" fill="{fill}"/>'


def svg(w: float, h: float, body: str, bg: str | None = None) -> str:
    back = f'<rect width="{w:.0f}" height="{h:.0f}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}">{back}{body}</svg>\n'


def nested(x, y, size, body, uid):
    # ids inside each copy of the tile must be unique when two sit in one file
    body = body.replace('id="sky"', f'id="sky{uid}"').replace('url(#sky)', f'url(#sky{uid})') \
               .replace('id="glow"', f'id="glow{uid}"').replace('url(#glow)', f'url(#glow{uid})') \
               .replace('id="t"', f'id="t{uid}"').replace('url(#t)', f'url(#t{uid})')
    return f'<svg x="{x}" y="{y}" width="{size}" height="{size}" viewBox="0 0 512 512">{body}</svg>'


def tile_defs(rx=112):
    return f'<defs>{B.SKY}<clipPath id="t"><rect width="512" height="512" rx="{rx}"/></clipPath></defs>'


def mark_full(rx=112):
    return tile_defs(rx) + MARK.split('</defs>', 1)[1]


files: dict[str, str] = {}

# 4 / 14 — symbol only, and the simplified small icons (from the approved board)
files['04_심볼단독.svg'] = B.mark
files['14a_소형아이콘_48px이하.svg'] = B.mark_small
files['14b_소형아이콘_16px.svg'] = B.mark_tiny

# 2 — wordmark (with the cat's head line, board 06) and plain letters
pad = 40
files['02a_워드마크_고양이라인.svg'] = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad - 70} -36 {WW + 2 * pad + 70:.0f} {WH + 46}">{WM}</svg>\n')
files['02b_워드마크_글자만.svg'] = svg(LW + 24, 120, f'<g transform="translate(12 96)">{letters(PLUM)}</g>')

# 3 / 5 — symbol + name, horizontal (the site's header lockup)
H_W, H_H = 128 + 30 + LW + 16, 128


def horizontal(fill=PLUM, bg=None, mark=None, uid='h'):
    m = nested(0, 0, 128, mark or mark_full(), uid)
    return svg(H_W, H_H, m + f'<g transform="translate(158 99)">{letters(fill)}</g>', bg)


files['03_심볼_영문결합.svg'] = horizontal()
files['05_가로형.svg'] = svg(196 + LW + 24, 168, nested(0, 0, 168, mark_full(), 'h5') + f'<g transform="translate(196 104) scale(1)">{letters(PLUM)}</g>'
                          + f'<g transform="translate(200 150)">{tag("#a0708f")}</g>')

# 6 — vertical: mark over the wordmark over the tagline
V_W = max(LW, TW) + 80
V_H = 360 + 30 + 110 + 60


def vertical(fill=PLUM, tagfill='#a0708f', bg=None, uid='v'):
    m = nested((V_W - 360) / 2, 0, 360, mark_full(), uid)
    return svg(V_W, V_H, m + f'<g transform="translate({(V_W - LW) / 2:.1f} 480)">{letters(fill)}</g>'
               + f'<g transform="translate({(V_W - TW) / 2:.1f} 540)">{tag(tagfill)}</g>', bg)


files['06_세로형.svg'] = vertical()

# 1 — main official logo = the vertical lockup with the tagline (the board's own arrangement)
files['01_메인공식로고.svg'] = files['06_세로형.svg']

# 7 — square: cream field, mark and name centred
S = 1024
sq_scale = (S * 0.78) / LW
files['07_정사각형.svg'] = svg(S, S, nested((S - 560) / 2, 120, 560, mark_full(), 'sq')
                            + f'<g transform="translate({(S - LW * sq_scale) / 2:.1f} 830) scale({sq_scale:.4f})">{letters(PLUM)}</g>', CREAM)

# 8 — round profile: the night tile bled to the circle, the small-detail mark in the safe 80 %
files['08_원형프로필.svg'] = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">'
                           f'<defs>{B.SKY}<clipPath id="c"><circle cx="512" cy="512" r="512"/></clipPath></defs>'
                           f'<g clip-path="url(#c)"><rect width="1024" height="1024" fill="url(#sky)"/>'
                           f'<rect width="1024" height="1024" fill="url(#glow)"/>'
                           + f'<svg x="132" y="150" width="760" height="760" viewBox="0 0 512 512">{ART_S}</svg>' + '</g></svg>\n')

# 9 / 10 / 11 — on white, on dark, transparent (horizontal lockup)
files['09_흰배경용.svg'] = horizontal(PLUM, '#ffffff', uid='w')
files['10_어두운배경용.svg'] = horizontal(CREAM, NIGHT, uid='d')
files['11_투명배경.svg'] = horizontal(PLUM, None, uid='tr')
files['11b_투명배경_밝은글자.svg'] = horizontal(CREAM, None, uid='tl')


# 12 / 13 — black-and-white and single colour: the same drawing as line art
def recolor(body: str, stroke: str, fill: str) -> str:
    body = re.sub(r'fill="#[0-9a-fA-F]{3,6}"', f'fill="{fill}"', body)
    body = re.sub(r'stroke="#[0-9a-fA-F]{3,6}"', f'stroke="{stroke}"', body)
    body = re.sub(r' opacity="[.0-9]+"', '', body)
    return body


def line_mark(stroke, fill):
    art = B.house(stroke, 9) + B.cat(stroke, 9)
    return recolor(art, stroke, fill)


def mono_lockup(stroke, fill, bg=None):
    m = f'<svg x="0" y="0" width="128" height="128" viewBox="40 60 432 432">{line_mark(stroke, fill)}</svg>'
    return svg(H_W, H_H, m + f'<g transform="translate(158 99)">{letters(stroke)}</g>', bg)


files['12a_흑백_검정.svg'] = mono_lockup('#000000', '#ffffff')
files['12b_흑백_흰색_어두운배경.svg'] = mono_lockup('#ffffff', '#000000', '#000000')
files['13a_단색_플럼.svg'] = mono_lockup(PLUM, '#ffffff')
files['13b_단색_심볼.svg'] = svg(512, 512, f'<svg x="0" y="0" width="512" height="512" viewBox="40 60 432 432">{line_mark(PLUM, "#ffffff")}</svg>')

for name, s in files.items():
    (KIT / name).write_text(s)
    assert '<image' not in s and '<text' not in s, name
print('\n'.join(sorted(files)))
