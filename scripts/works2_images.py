"""EUNGARAGE 2.0 — each work's real screens, from its own latest build, as the site's copies.

  python3 scripts/works2_images.py

In : assets/works-ref/<work>/…  (copied read-only from each work's repository, 11-28)
Out: public/assets/images/works2/<work>/<name>-thumb.webp, -full.webp
     and the sizes, printed as the `gallery` rows src/data/projects2.ts carries.

Pixel art is only ever scaled by whole pixels (nearest); 3D captures and app screens use Lanczos.
`keyvisual` is the promotional key visual (assets/brand-v2/final/<work>_hero.png), not a game screen.
"""
import os
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF, FIN, OUT = f'{R}/assets/works-ref', f'{R}/assets/brand-v2/final', f'{R}/public/assets/images/works2'
SETS = {
  'lunai': ('smooth', [('home', 'screens/home.jpg'), ('planet', 'screens/planet.jpg'), ('songs', 'screens/song_collection.jpg'), ('decorate', 'screens/decorate.jpg'), ('emotion', 'screens/emotion_select.jpg'), ('diary', 'screens/diary_input.jpg')]),
  'wormup': ('pixel', [('cafe', 'shots/05_cafe_job.png'), ('village-spring', 'shots/02_village_spring.png'), ('kitchen', 'shots/04_cooking.png'), ('paddy-summer', 'shots/06_paddy_summer.png'), ('stream', 'shots/07_forest_stream.png'), ('harbor', 'shots/11_harbor.png'), ('autumn', 'shots/10_autumn_entrance.png'), ('home-night', 'shots/13_bed_night.png')]),
  'codetta': ('pixel', [('island-spring', 'shots/2_walk_spring.png'), ('post', 'shots/3_npc_talk.png'), ('letter', 'shots/4_letter_read.png'), ('campfire', 'shots/5_cooking.png'), ('fishing', 'shots/6_fishing.png'), ('sailing', 'shots/7_sailing.png'), ('winter', 'shots/8_winter_walk.png')]),
  'liminal': ('smooth', [('bureau-yard', 'shots/u02_yard_house.png'), ('gate', 'shots/b07_gate.png'), ('bridge', 'shots/b12_bridge.png'), ('street', 'shots/s23a_bigroad.png'), ('subway', 'shots/v4_01_subway_car.png'), ('counsel', 'shots/u07_counsel.png')]),
}
for work, (mode, items) in SETS.items():
    os.makedirs(f'{OUT}/{work}', exist_ok=True)
    rows = []
    hero = Image.open(f'{FIN}/{work}_hero.png').convert('RGB')
    all_items = [('keyvisual', None)] + items
    for name, src in all_items:
        im = hero if src is None else Image.open(f'{REF}/{work}/{src}').convert('RGB')
        pixel = mode == 'pixel'
        if src is None:
            full = im.resize((1920, 1080), Image.NEAREST if pixel else Image.LANCZOS); thumb = im.resize((960, 540), Image.NEAREST if pixel else Image.LANCZOS)
        elif pixel:
            full = im; thumb = im.resize((im.width // 2, im.height // 2), Image.NEAREST)
        else:
            full = im; tw = 480 if im.height > im.width else 640; thumb = im.resize((tw, round(im.height * tw / im.width)), Image.LANCZOS)
        full.save(f'{OUT}/{work}/{name}-full.webp', 'WEBP', quality=92 if pixel else 86, method=6)
        thumb.save(f'{OUT}/{work}/{name}-thumb.webp', 'WEBP', quality=90 if pixel else 82, method=6)
        rows.append(f"{{ name: '{name}', w: {full.width}, h: {full.height} }}")
    print(work, ', '.join(rows))
# the picture in the wooden frame over the desk: the crew, MOMO in the middle
b = Image.open(f'{FIN}/eungarage_banner_mobile_4x3.png').convert('RGB')
b.resize((1200, 900), Image.LANCZOS).save(f'{R}/public/assets/images/artwork/eungarage-crew-full.webp', 'WEBP', quality=86, method=6)
b.resize((480, 360), Image.LANCZOS).save(f'{R}/public/assets/images/artwork/eungarage-crew-wall.webp', 'WEBP', quality=84, method=6)
