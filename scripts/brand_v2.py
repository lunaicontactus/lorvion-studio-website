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
      <stop offset="0" stop-color="#3a3786"/><stop offset=".55" stop-color="#7a69c6"/><stop offset="1" stop-color="#d8b4ea"/></linearGradient>'''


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


def house(o=PLUM, sw=9):
    """Garage: cream wall, pink roof slab, striped pink door, star on the gable."""
    return f'''
    <path d="M122 318 L122 446 Q122 452 128 452 L384 452 Q390 452 390 446 L390 318" fill="{CREAM}" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    <rect x="170" y="344" width="172" height="108" rx="10" fill="{PINK_DOOR}" stroke="{o}" stroke-width="{sw}"/>
    <path d="M172 380 H340 M172 414 H340" stroke="{o}" stroke-width="{sw * .7}" stroke-linecap="round" opacity=".55"/>
    <path d="M78 330 Q70 316 84 306 L246 232 Q256 228 266 232 L428 306 Q442 316 434 330 Q428 340 414 336 L256 268 L98 336 Q84 340 78 330Z" fill="{PINK}" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    {star(256, 306, 32, STAR, o, sw * .75)}'''


def cat(o=PLUM, sw=8):
    """The studio cat, lying on the roof, eyes shut, paws over the edge."""
    return f'''
    <path d="M352 236 Q404 214 392 160 Q388 140 372 146 Q362 150 368 168 Q376 200 340 214" fill="#fffdfb" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M128 258 Q118 196 152 160 L146 112 Q146 100 158 106 L196 132 Q232 120 268 132 L306 106 Q318 100 318 112 L312 162 Q352 198 344 258 Q306 270 236 270 Q166 270 128 258Z" fill="#fffdfb" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    <path d="M160 118 L188 138 L166 150Z M304 118 L276 138 L298 150Z" fill="#ffc6d8"/>
    <path d="M178 196 Q192 206 206 196 M258 196 Q272 206 286 196" fill="none" stroke="{o}" stroke-width="{sw * .8}" stroke-linecap="round"/>
    <path d="M222 216 Q232 226 232 214 Q232 226 242 216" fill="none" stroke="{o}" stroke-width="{sw * .65}" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="166" cy="220" rx="17" ry="10" fill="#ffb8cf" opacity=".8"/><ellipse cx="298" cy="220" rx="17" ry="10" fill="#ffb8cf" opacity=".8"/>
    <path d="M150 248 Q148 278 176 278 Q204 278 202 250" fill="#fffdfb" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>
    <path d="M262 250 Q260 280 288 280 Q316 280 314 252" fill="#fffdfb" stroke="{o}" stroke-width="{sw}" stroke-linejoin="round"/>'''


def tile(inner: str, rx=112) -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>{SKY}<clipPath id="t"><rect width="512" height="512" rx="{rx}"/></clipPath></defs>
  <g clip-path="url(#t)"><rect width="512" height="512" fill="url(#sky)"/>{inner}</g>
</svg>
'''


mark = tile(f'''
    <path d="M126 92 A44 44 0 1 0 170 150 A34 34 0 1 1 126 92Z" fill="{MOON}"/>
    {sparkle(262, 70, 13)}{sparkle(372, 92, 17)}{sparkle(430, 168, 11)}{sparkle(70, 208, 12)}{sparkle(440, 60, 8)}
    <ellipse cx="256" cy="470" rx="300" ry="44" fill="#c9a8ea"/>
    <path d="M-10 460 Q10 392 60 404 Q78 362 118 386 Q148 380 150 420 L150 470 L-10 470Z" fill="{MINT}" stroke="{PLUM}" stroke-width="7" stroke-linejoin="round"/>
    <path d="M522 460 Q502 392 452 404 Q434 362 394 386 Q364 380 362 420 L362 470 L522 470Z" fill="{MINT}" stroke="{PLUM}" stroke-width="7" stroke-linejoin="round"/>
    {house()}{cat()}''')

# Small: no moon, no sparkles, no bushes; the cat is a head with ears on the roof.
mark_small = tile(f'''
    <path d="M98 452 L98 318 L414 318 L414 452Z" fill="{CREAM}" stroke="{PLUM}" stroke-width="22" stroke-linejoin="round"/>
    <rect x="166" y="350" width="180" height="110" rx="12" fill="{PINK_DOOR}" stroke="{PLUM}" stroke-width="22"/>
    <path d="M70 330 L256 232 L442 330" fill="none" stroke="{PLUM}" stroke-width="86" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M70 330 L256 232 L442 330" fill="none" stroke="{PINK}" stroke-width="56" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M150 230 Q140 166 168 134 L160 76 L214 112 Q256 100 298 112 L352 76 L344 134 Q372 166 362 230Z" fill="#fffdfb" stroke="{PLUM}" stroke-width="22" stroke-linejoin="round"/>
    <path d="M208 176 H228 M284 176 H304" stroke="{PLUM}" stroke-width="20" stroke-linecap="round"/>
    {star(256, 296, 40, STAR, PLUM, 16)}''', rx=120)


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
    body = f'<path d="{d}" fill="{PLUM}" stroke="{PLUM}" stroke-width="9" stroke-linejoin="round" paint-order="stroke"/>'
    if face:
        mid = w / 2
        body += (f'<g transform="translate(0 -12)"><path d="M{mid - 300} 92 Q{mid - 250} 52 {mid - 180} 46 L{mid - 150} 4 L{mid - 96} 36 Q{mid} 24 {mid + 96} 36 '
                 f'L{mid + 150} 4 L{mid + 180} 46 Q{mid + 250} 52 {mid + 300} 92" fill="none" stroke="{PLUM}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>'
                 f'<path d="M{mid - 56} 58 H{mid - 30} M{mid + 30} 58 H{mid + 56}" stroke="{PLUM}" stroke-width="8" stroke-linecap="round"/>'
                 f'<path d="M{mid - 10} 72 Q{mid} 80 {mid} 70 Q{mid} 80 {mid + 10} 72" fill="none" stroke="{PLUM}" stroke-width="6" stroke-linecap="round"/>'
                 f'<path d="M{mid - 360} 50 L{mid - 340} 72 M{mid - 380} 78 L{mid - 352} 86" stroke="#e3779f" stroke-width="7" stroke-linecap="round"/></g>')
    return body, w, h


wm, ww, wh = wordmark()
pad = 40
(OUT / 'wordmark.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-pad - 60} -10 {ww + 2 * pad + 60} {wh + 20}">{wm}</svg>\n')
(OUT / 'mark.svg').write_text(mark)
(OUT / 'mark_small.svg').write_text(mark_small)
# 16 px: the cat's head over a pink roof, nothing else — the door and the star
# are under a pixel there.
mark_tiny = tile(f'''
    <path d="M40 470 L256 300 L472 470" fill="none" stroke="{PLUM}" stroke-width="120" stroke-linejoin="round"/>
    <path d="M40 470 L256 300 L472 470" fill="none" stroke="{PINK}" stroke-width="70" stroke-linejoin="round"/>
    <path d="M96 330 Q80 200 130 150 L118 40 L216 104 Q256 94 296 104 L394 40 L382 150 Q432 200 416 330Z" fill="#fffdfb" stroke="{PLUM}" stroke-width="30" stroke-linejoin="round"/>
    <path d="M178 226 H222 M290 226 H334" stroke="{PLUM}" stroke-width="34" stroke-linecap="round"/>''', rx=120)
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
