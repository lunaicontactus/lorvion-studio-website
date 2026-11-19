"""EUNGARAGE 2.0 brand: logo option 06 "Cat & Garage Crew", redrawn as vectors.

The approved board (assets/brand-v2/source/logo_board.png, option 06) is a
~200 px sketch; it cannot be scaled to a 512 px app icon. This draws it again
as SVG — a white cat lying on the roof of a pink garage under a night sky —
in three weights:

  mark.svg        the full mark (moon, stars, bushes, the cat on the roof)
  mark_small.svg  for 48 px and under: tile, roof, door, star, the cat's head
                  and ears only, thicker lines — still reads at 16 px
  wordmark.svg    EUNGARAGE with the cat's head line above it (board 06)
  lockup.svg      mark + wordmark, for the site's bar

Letters are Pretendard Bold (SIL OFL 1.1, assets/brand-v2/fonts), turned into
outlines and given round joins so they match the board's soft lettering.
Writes the SVGs to public/assets/images/brand/v2/; scripts/brand_v2_png.mjs
rasterises the icon sizes.

    python3 scripts/brand_v2.py
"""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/assets/images/brand/v2'
OUT.mkdir(parents=True, exist_ok=True)
FONT = ROOT / 'assets/brand-v2/fonts/Pretendard-Bold.ttf'

PLUM = '#6b3a5a'
PINK = '#ffc2d7'
PINK_DOOR = '#ffadc8'
CREAM = '#fff6ee'
STAR = '#ffd66b'
MOON = '#ffe9a6'
MINT = '#a9dcc6'

SKY = '''<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3f3c86"/><stop offset=".5" stop-color="#7d6cc4"/><stop offset=".82" stop-color="#c9a3dd"/><stop offset="1" stop-color="#eebfe0"/></linearGradient>
    <radialGradient id="glow" cx=".5" cy=".9" r=".6"><stop offset="0" stop-color="#ffd2e6" stop-opacity=".7"/><stop offset="1" stop-color="#ffd2e6" stop-opacity="0"/></radialGradient>'''


def star(cx, cy, r, fill, stroke=PLUM, sw=6):
    import math
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.5
        pts.append(f'{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}')
    return f'<polygon points="{" ".join(pts)}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"/>'


def sparkle(cx, cy, r, fill='#fff6d6'):
    return (f'<path d="M{cx} {cy - r} Q{cx + r * .18} {cy - r * .18} {cx + r} {cy} Q{cx + r * .18} {cy + r * .18} {cx} {cy + r} '
            f'Q{cx - r * .18} {cy + r * .18} {cx - r} {cy} Q{cx - r * .18} {cy - r * .18} {cx} {cy - r}Z" fill="{fill}"/>')


LINE = '#5d4677'   # the board's soft lavender-plum outline


def house(o=LINE, sw=8):
    """Board 06: a wide cream garage, a thick rounded pink roof slab, a wide
    striped pink door, and the yellow star on the gable under the roof."""
    return f'''
    <path d="M104 330 L256 244 L408 330 V444 Q408 452 400 452 H112 Q104 452 104 444Z" fill="{CREAM}" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    <rect x="146" y="336" width="220" height="116" rx="10" fill="#ffb9cf" stroke="{o}" stroke-width="{sw}"/>
    <path d="M150 362 H362 M150 388 H362 M150 414 H362" stroke="#ffe0ea" stroke-width="9" stroke-linecap="round"/>
    <path d="M66 326 L246 220 Q256 214 266 220 L446 326 Q458 334 450 346 L440 356 Q432 364 420 357 L256 264 L92 357 Q80 364 72 356 L62 346 Q54 334 66 326Z" fill="#ffc6d9" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    <path d="M98 330 L256 238 L414 330" fill="none" stroke="#ffe3ec" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>
    {star(256, 300, 34, STAR, '#e39a5a', sw * .7)}'''


def cat(o=LINE, sw=8):
    """The studio cat lying along the roof: head on the left, body and tail to
    the right, two front paws over the edge, eyes shut, cheeks pink."""
    return f'''
    <path d="M318 226 Q356 214 372 184 Q384 158 372 136 Q364 120 378 112 Q404 106 414 140 Q426 196 380 236 Q358 252 330 250" fill="#fffdfb" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M150 236 Q170 168 250 160 Q330 156 360 210 Q366 236 340 246 Q256 262 160 250Z" fill="#fffdfb" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    <path d="M80 214 Q70 152 110 124 L118 88 Q122 78 132 82 L170 104 Q210 94 250 102 L288 80 Q298 76 300 86 L306 124 Q340 156 332 212 Q322 252 206 254 Q90 256 80 214Z" fill="#fffdfb" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    <path d="M130 96 L156 110 L134 120Z M286 96 L262 110 L284 120Z" fill="#ffc4d6"/>
    <path d="M150 170 Q166 182 182 170 M228 170 Q244 182 260 170" fill="none" stroke="{o}" stroke-width="{sw * .85}" stroke-linecap="round"/>
    <path d="M196 190 Q205 200 205 188 Q205 200 214 190" fill="none" stroke="{o}" stroke-width="{sw * .7}" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="136" cy="196" rx="18" ry="10" fill="#ffb8cf" opacity=".85"/><ellipse cx="274" cy="196" rx="18" ry="10" fill="#ffb8cf" opacity=".85"/>
    <path d="M118 236 Q112 268 142 268 Q172 268 166 238" fill="#fffdfb" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    <path d="M220 238 Q214 270 244 270 Q274 270 268 240" fill="#fffdfb" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    <path d="M134 268 V258 M150 268 V258 M236 270 V260 M252 270 V260" stroke="{o}" stroke-width="{sw * .5}" stroke-linecap="round" opacity=".6"/>'''


def tile(inner: str, rx=112) -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>{SKY}<clipPath id="t"><rect width="512" height="512" rx="{rx}"/></clipPath></defs>
  <g clip-path="url(#t)"><rect width="512" height="512" fill="url(#sky)"/>{inner}</g>
</svg>
'''


mark = tile(f'''
    <rect width="512" height="512" fill="url(#glow)"/>
    <path d="M76 44 A40 40 0 1 0 126 100 A31 31 0 1 1 76 44Z" fill="{MOON}"/>
    {sparkle(250, 64, 13)}{sparkle(330, 100, 18)}{sparkle(420, 70, 9)}{sparkle(446, 146, 12)}{sparkle(66, 196, 12)}
    <ellipse cx="256" cy="476" rx="320" ry="44" fill="#c7a4e6"/>
    <path d="M-10 466 Q8 396 58 410 Q76 368 116 392 Q142 386 144 426 L144 476 L-10 476Z" fill="#b5e2cf" stroke="{LINE}" stroke-width="7" stroke-linejoin="round"/>
    <path d="M522 466 Q504 396 454 410 Q436 368 396 392 Q370 386 368 426 L368 476 L522 476Z" fill="#b5e2cf" stroke="{LINE}" stroke-width="7" stroke-linejoin="round"/>
    <circle cx="44" cy="440" r="5" fill="#fff4b8"/><circle cx="90" cy="420" r="4" fill="#fff4b8"/><circle cx="430" cy="430" r="5" fill="#fff4b8"/><circle cx="470" cy="446" r="4" fill="#fff4b8"/>
    {house()}{cat()}''')

# Small: no moon, no sparkles, no bushes; the cat is a head with ears on the roof.
mark_small = tile(f'''
    <rect width="512" height="512" fill="url(#glow)"/>
    <path d="M94 344 L256 254 L418 344 V458 H94Z" fill="{CREAM}" stroke="{LINE}" stroke-width="20" stroke-linejoin="round"/>
    <rect x="150" y="352" width="212" height="110" rx="12" fill="#ffb9cf" stroke="{LINE}" stroke-width="20"/>
    <path d="M60 344 L256 236 L452 344" fill="none" stroke="{LINE}" stroke-width="92" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M60 344 L256 236 L452 344" fill="none" stroke="#ffc6d9" stroke-width="58" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M90 214 Q80 146 120 112 L118 46 L188 90 Q240 80 292 90 L362 46 L360 112 Q400 146 390 214 Q380 254 240 256 Q100 254 90 214Z" fill="#fffdfb" stroke="{LINE}" stroke-width="22" stroke-linejoin="round"/>
    <path d="M160 174 Q180 190 200 174 M280 174 Q300 190 320 174" fill="none" stroke="{LINE}" stroke-width="18" stroke-linecap="round"/>
    <ellipse cx="148" cy="206" rx="22" ry="13" fill="#ffb8cf"/><ellipse cx="332" cy="206" rx="22" ry="13" fill="#ffb8cf"/>
    {star(256, 316, 38, STAR, '#e39a5a', 14)}''', rx=120)


def text_path(text: str, size: float, x0: float, y0: float, tracking: float = 0.02) -> tuple[str, float]:
    f = TTFont(FONT)
    gs = f.getGlyphSet()
    cmap = f.getBestCmap()
    upm = f['head'].unitsPerEm
    s = size / upm
    x = x0
    d = []
    for ch in text:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (s, 0, 0, -s, x, y0)))
        d.append(pen.getCommands())
        x += gs[g].width * s + size * tracking
    return ' '.join(d), x - x0 - size * tracking


def wordmark(face=True) -> tuple[str, float, float]:
    """The letters with the cat's head line above (board 06). Returns svg body, width, height."""
    d, w = text_path('EUNGARAGE', 100, 0, 170)
    h = 190
    body = f'<path d="{d}" fill="{PLUM}" stroke="{PLUM}" stroke-width="10" stroke-linejoin="round" paint-order="stroke"/>'
    if face:
        mid = w / 2
        body += (f'<path d="M{mid - 330} 96 Q{mid - 300} 52 {mid - 196} 36 L{mid - 160} -14 Q{mid - 154} -22 {mid - 146} -16 L{mid - 92} 22 Q{mid} 8 {mid + 92} 22 '
                 f'L{mid + 146} -16 Q{mid + 154} -22 {mid + 160} -14 L{mid + 196} 36 Q{mid + 300} 52 {mid + 330} 96" fill="none" stroke="{PLUM}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'
                 f'<path d="M{mid - 64} 58 H{mid - 34} M{mid + 34} 58 H{mid + 64}" stroke="{PLUM}" stroke-width="9" stroke-linecap="round"/>'
                 f'<path d="M{mid - 12} 70 Q{mid} 80 {mid} 68 Q{mid} 80 {mid + 12} 70" fill="none" stroke="{PLUM}" stroke-width="7" stroke-linecap="round"/>'
                 f'<path d="M{mid - 392} 22 L{mid - 368} 50 M{mid - 414} 60 L{mid - 382} 70" stroke="#e3779f" stroke-width="8" stroke-linecap="round"/>')
    return body, w, h


wm, ww, wh = wordmark()
pad = 40
(OUT / 'wordmark.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad - 70} -36 {ww + 2 * pad + 70} {wh + 46}">{wm}</svg>\n')
(OUT / 'mark.svg').write_text(mark)
(OUT / 'mark_small.svg').write_text(mark_small)
# 16 px: the cat's head over a pink roof, nothing else — the door and the star
# are under a pixel there.
mark_tiny = tile(f'''
    <path d="M30 486 L256 316 L482 486" fill="none" stroke="{LINE}" stroke-width="130" stroke-linejoin="round"/>
    <path d="M30 486 L256 316 L482 486" fill="none" stroke="#ffc6d9" stroke-width="80" stroke-linejoin="round"/>
    <path d="M84 300 Q66 186 118 136 L108 30 L206 92 Q256 82 306 92 L404 30 L394 136 Q446 186 428 300 Q410 350 256 352 Q102 350 84 300Z" fill="#fffdfb" stroke="{LINE}" stroke-width="34" stroke-linejoin="round"/>
    <path d="M156 222 Q186 250 216 222 M296 222 Q326 250 356 222" fill="none" stroke="{LINE}" stroke-width="30" stroke-linecap="round"/>
    <ellipse cx="140" cy="276" rx="30" ry="18" fill="#ff9fc0"/><ellipse cx="372" cy="276" rx="30" ry="18" fill="#ff9fc0"/>''', rx=120)
(OUT / 'mark_tiny.svg').write_text(mark_tiny)

# Lockup for the bar: the small mark (it is 34 px tall there) + the letters
# without the cat line (the mark already has the cat), one line.
d, w = text_path('EUNGARAGE', 100, 0, 0)
inner = mark_small.split('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">', 1)[1].rsplit('</svg>', 1)[0]
lock_h = 128
lock = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {128 + 26 + w + 12:.0f} {lock_h}">'
        f'<svg x="0" y="0" width="128" height="128" viewBox="0 0 512 512">{inner}</svg>'
        f'<g transform="translate(154 99)"><path d="{d}" fill="{PLUM}" stroke="{PLUM}" stroke-width="8" stroke-linejoin="round" paint-order="stroke"/></g>'
        f'</svg>\n')
(OUT / 'lockup.svg').write_text(lock)
print('wrote', sorted(p.name for p in OUT.iterdir()))
