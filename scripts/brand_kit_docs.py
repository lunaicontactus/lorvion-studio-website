"""EUNGARAGE brand kit documents (11-27): the guide, the gallery, the READMEs.

    python3 scripts/brand_kit_docs.py      → 15_브랜드가이드/브랜드가이드.html, 16_전체미리보기/갤러리.html, 00_README, 18_…
    node scripts/brand_kit_pdf.mjs         → the two PDFs (Chromium print)
"""
from __future__ import annotations

import html
from pathlib import Path

from PIL import Image

K = Path.home() / 'Desktop/EUNGARAGE_OFFICIAL_BRAND_KIT'

COLORS = [
    ('플럼 Plum', '#6B2A57', '메인 — 워드마크·제목 글자'),
    ('체리 핑크 Pink', '#FF8FB1', '강조 — 버튼·선·하이라이트'),
    ('크림 Cream', '#FFF6EC', '배경 — 밝은 바탕'),
    ('밤 Night', '#241F4A', '배경 — 어두운 바탕·스플래시'),
    ('라벤더 Lavender', '#C8AAEB', '서브 — 밤하늘·그라데이션'),
    ('별 노랑 Star', '#FFD45C', '포인트 — 별·작은 강조'),
    ('민트 Mint', '#A9DCC6', '서브 — 루키·덤불'),
]


def cmyk(hex_: str) -> str:
    r, g, b = (int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5))
    k = 1 - max(r, g, b)
    if k >= 1:
        return '0 0 0 100'
    c, m, y = ((1 - v - k) / (1 - k) for v in (r, g, b))
    return ' '.join(str(round(v * 100)) for v in (c, m, y, k))


def rgb(hex_: str) -> str:
    return ', '.join(str(int(hex_[i:i + 2], 16)) for i in (1, 3, 5))


CSS = """
@page{size:A4;margin:14mm}
*{box-sizing:border-box}
body{font-family:'Pretendard','Apple SD Gothic Neo',sans-serif;color:#3d2235;margin:0;background:#fff}
h1{font-size:30px;color:#6B2A57;margin:0 0 6px}h2{font-size:20px;color:#6B2A57;border-bottom:3px solid #FF8FB1;padding-bottom:4px;margin:28px 0 12px}
h3{font-size:15px;color:#6B2A57;margin:16px 0 6px}p,li{font-size:12.5px;line-height:1.65}
.sec{page-break-inside:avoid}.page{page-break-after:always}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}
.card{border:1px solid #f0dbe6;border-radius:12px;padding:8px;background:#fffafc;page-break-inside:avoid}
.card img{width:100%;height:auto;display:block;border-radius:8px;background:repeating-conic-gradient(#f3eef6 0 25%,#fff 0 50%) 0 0/16px 16px}
.card .t{font-size:11px;margin-top:6px;word-break:break-all}.card .s{font-size:10px;color:#9a7a90}
.sw{display:flex;gap:10px;flex-wrap:wrap}.sw div{width:150px;border-radius:10px;overflow:hidden;border:1px solid #eee;font-size:11px}
.sw b{display:block;height:60px}.sw span{display:block;padding:6px}
.bad{position:relative}.bad:after{content:'✕';position:absolute;right:10px;top:6px;color:#e0245e;font-size:22px;font-weight:900}
.wide{grid-column:1/-1}.cover{text-align:center;padding-top:40px}.cover img{max-width:80%}
.note{background:#fff4f8;border-left:4px solid #FF8FB1;padding:8px 12px;font-size:12px}
table{border-collapse:collapse;font-size:12px}td,th{border:1px solid #f0dbe6;padding:5px 8px;text-align:left}
"""


THUMBS = K / '16_전체미리보기/_미리보기작은그림'


def thumb(rel: str) -> str:
    """A small copy for the documents (the PDFs stay light); SVGs are used as they are."""
    src = K / rel
    if src.suffix.lower() == '.svg' or not src.exists():
        return rel
    dst = THUMBS / (rel.replace('/', '__').rsplit('.', 1)[0] + ('.png' if src.suffix.lower() == '.png' else '.jpg'))
    if not dst.exists():
        THUMBS.mkdir(parents=True, exist_ok=True)
        im = Image.open(src)
        im.thumbnail((700, 700))
        if dst.suffix == '.png':
            im.save(dst, optimize=True)
        else:
            im.convert('RGB').save(dst, 'JPEG', quality=82)
    return dst.relative_to(K).as_posix()


def img(rel: str, cap: str = '', sub: str = '', cls: str = 'card') -> str:
    p = K / rel
    size = ''
    if p.exists() and p.suffix.lower() in ('.png', '.jpg', '.webp'):
        try:
            w, h = Image.open(p).size
            size = f'{w}×{h}'
        except Exception:
            pass
    return (f'<div class="{cls}"><img src="../{html.escape(thumb(rel))}" alt="" loading="lazy">'
            f'<div class="t">{html.escape(cap or rel.split("/")[-1])}</div><div class="s">{html.escape(sub or size)}</div></div>')


L = '01_공식로고/06_최종선택_CatGarageCrew'
WM_PNG = min((K / L / 'png').glob('b06_워드마크*.png'), key=lambda f: Image.open(f).width).relative_to(K).as_posix()
guide = f"""<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>EUNGARAGE 공식 브랜드 가이드</title><style>{CSS}</style></head><body>
<div class="page cover"><img src="../{thumb(L + '/png/b06_공식로고_세로형_투명.png')}" style="max-width:55%">
<h1 style="margin-top:30px">EUNGARAGE 공식 브랜드 가이드</h1><p>v3 · 2026-11-27 · Little Garage, Big Worlds.</p>
<img src="../{thumb('20_공식포스터_작품포스터/EUNGARAGE_공식포스터_세로.png')}" style="max-width:52%;border-radius:16px;margin-top:20px"></div>

<div class="sec"><h2>1. 브랜드 콘셉트</h2>
<p><b>밤의 차고 × 갸루 × 키치.</b> 낮에는 평범한 크림색 차고, 밤이 되면 분홍 셔터 안에서 여섯 크루가 게임과 앱을 만드는 서울의 독립 창작 스튜디오.
따뜻한 불빛, 밤하늘의 별, 고양이, 2000년대 미니홈피의 다정함 — 귀엽지만 진지하게 만든다.</p>
<h3>소개 문구</h3>
<p><b>한국어</b> — EUNGARAGE(은가라지)는 여섯 크루가 사는 작은 차고에서 게임과 앱을 만드는 독립 스튜디오예요. 낮에는 평범한 차고, 밤에는 게임 세계를 만드는 곳.</p>
<p><b>English</b> — EUNGARAGE is an independent studio in Seoul where a crew of six makes games and apps in a little garage. A plain garage by day; by night, where worlds get made.</p>
<p><b>슬로건</b> — Little Garage, Big Worlds. (모든 로고에 넣지 않아도 돼요. 슬로건 없는 판이 기본.)</p></div>

<div class="sec page"><h2>2. 로고</h2>
<div class="grid">{img(L + '/png/b06_공식로고_가로형_투명.png', '메인 로고 · 가로형')}{img(L + '/png/b06_공식로고_세로형_투명.png', '메인 로고 · 세로형')}
{img(L + '/png/b06_아이콘_투명_512.png', '심볼(아이콘)', '사용자 그림 2번: 차고 지붕 위의 레븐')}{img(WM_PNG, '워드마크(벡터 SVG 있음)')}
{img(L + '/png/b06_소형_픽셀고양이_로고_1200x253.png', '보조 · 작은 자리용 픽셀 로고(벡터)')}</div>
<h3>최소 크기</h3><p>아이콘 화면 24px·인쇄 8mm 이상 / 가로형 로고 화면 높이 32px·인쇄 높이 10mm 이상 / 워드마크 화면 가로 120px 이상. 그보다 작으면 아이콘만 쓰거나 16·32px 전용 파비콘(고양이 클로즈업)을 써요.</p>
<h3>여백</h3><p>로고 둘레에 <b>아이콘 높이의 1/4</b> 이상을 비워 두세요. 다른 글자·그림이 그 안에 들어오지 않게.</p>
<h3>잘못된 사용</h3><div class="grid">
<div class="card bad"><img src="../{thumb(L + '/png/b06_공식로고_가로형_투명.png')}" style="transform:scaleX(1.5) scaleY(.7)"><div class="t">비율 바꾸기 금지</div></div>
<div class="card bad"><img src="../{thumb(L + '/png/b06_공식로고_가로형_투명.png')}" style="filter:hue-rotate(140deg)"><div class="t">색 바꾸기 금지</div></div>
<div class="card bad"><img src="../{thumb(L + '/png/b06_공식로고_가로형_투명.png')}" style="transform:rotate(-12deg)"><div class="t">기울이기 금지</div></div>
<div class="card bad" style="background:url('../{thumb("03_홈페이지이미지/작업실.webp")}') center/cover"><img src="../{thumb(L + '/png/b06_공식로고_가로형_투명.png')}" style="background:none"><div class="t" style="background:#fff">복잡한 그림 위에 바로 올리기 금지(크림 판 위에)</div></div>
</div><p class="note">워드마크 글자는 글꼴로 다시 치지 마세요 — 고양이 선과 글자 모양이 직접 다듬은 것이에요. 반드시 SVG/PNG 파일을 쓰세요.</p></div>

<div class="sec"><h2>3. 색</h2><div class="sw">{''.join(f'<div><b style="background:{h}"></b><span><strong>{n}</strong><br>HEX {h}<br>RGB {rgb(h)}<br>CMYK {cmyk(h)}<br>{u}</span></div>' for n, h, u in COLORS)}</div>
<p class="note">CMYK 값은 RGB 에서 계산한 근사값이에요. 인쇄 전 인쇄소 교정(색 견본)으로 확인하세요.</p></div>

<div class="sec"><h2>4. 글꼴</h2>
<table><tr><th>쓰임</th><th>글꼴</th><th>라이선스</th></tr>
<tr><td>로고 워드마크</td><td>직접 다듬은 레터링(파일로만 사용)</td><td>EUNGARAGE 소유</td></tr>
<tr><td>제목·본문(한글·영문)</td><td>Pretendard (Bold·Regular)</td><td>SIL Open Font License 1.1 — 상업 이용·임베딩 가능, 글꼴 파일 단독 판매 금지</td></tr></table></div>

<div class="sec page"><h2>5. 캐릭터 사용 규칙</h2>
<div class="grid">{img('03_홈페이지이미지/단체_스튜디오.webp', '공식 단체 — 모모 가운데')}{img('03_홈페이지이미지/작업실.webp', '작업실')}{img('03_홈페이지이미지/밤휴식.webp', '밤 휴식')}</div>
<ul><li><b>모모(핑크)가 주인공</b> — 단체 그림에서는 모모가 가운데·앞.</li>
<li>여섯 명(모모·누누·루키·포코·요미·레븐)의 모양·색·얼굴·소품을 바꾸지 않기. 새 캐릭터를 끼워 넣지 않기(같은 캐릭터 두 번도 금지).</li>
<li>레븐은 스튜디오 고양이 — 공식 아이콘의 주인공(지붕 위).</li>
<li>인형 그림은 <b>콘셉트</b> — 실제 판매 굿즈처럼 표시하지 않기.</li></ul></div>

<div class="sec page"><h2>5-1. 공식 포스터 · 배너 · 크루 프로필 (11-28)</h2>
<div class="grid">{img('20_공식포스터_작품포스터/EUNGARAGE_공식포스터_세로.png', '공식 포스터(세로)', '모모 가운데 · 여섯 명 각각 한 번')}{img('20_공식포스터_작품포스터/EUNGARAGE_공식배너.png', '공식 와이드 배너', '왼쪽 하늘에 로고 · 크루는 가운데')}</div>
<div class="grid">{''.join(img(f'05_SNS프로필/크루프로필_6종/{n}_원형_1024.png', n.upper()) for n in ('momo', 'nunu', 'ruki', 'poko', 'yomi', 'reven'))}</div>
<ul><li>포스터·배너의 그림에는 글자를 생성하지 않았어요. 로고와 문구는 공식 파일을 얹은 것이에요(로고를 다시 그리지 않기).</li>
<li>배너를 자를 때 크루 여섯이 잘리거나 로고 판에 가리면 안 돼요 — 06 SNS배너는 그 규칙으로 만들었어요.</li></ul></div>

<div class="sec page"><h2>5-2. 작품 공식 포스터 (11-28)</h2>
<div class="grid">{''.join(img(f'20_공식포스터_작품포스터/{n}_공식포스터.png', t, u) for n, t, u in (('LUNAI', 'LUNAI', '홍보용 그림 · 앱의 반려먼지 렌더 기준'), ('WORM_UP', 'WORM UP!', '게임 공식 도트 원화'), ('CODETTA', 'CODETTA', '게임 공식 도트 원화'), ('LIMINAL_3D', 'LIMINAL 3D', '홍보용 그림 · 실제 3D 공간 기준')))}</div>
<ul><li>작품마다 그 작품의 그림체를 지켜요. EUNGARAGE 크루나 분홍색을 억지로 넣지 않아요.</li>
<li>홍보용 그림을 게임 화면이라고 소개하지 않아요. 실제 화면은 작품 페이지의 ‘게임 화면’에 따로 있어요.</li></ul></div>

<div class="sec"><h2>6. 그림체 · 이미지 기준</h2>
<ul><li>부드러운 파스텔 3D 일러스트, 밤의 보랏빛 하늘과 분홍 차고, 따뜻한 전구 불빛, 별.</li>
<li>SNS: 프로필은 원형으로 잘려도 핵심이 가운데 80% 안. 배너는 플랫폼 안전 영역 안에 로고·캐릭터. 글자는 최소로.</li>
<li>홈페이지: 크림 체크 바탕 + 둥근 카드 + 분홍 스티치. 헤더는 가로형 로고, 푸터는 워드마크.</li>
<li>새 그림은 사용자 제작 그림과 같은 그림체로만 추가.</li></ul></div>

<div class="sec"><h2>7. 파일 위치</h2><p>01 공식로고 · 02 이메일프로필(8안) · 03 홈페이지이미지 · 04 링크공유이미지 · 05 SNS프로필 · 06 SNS배너 · 07 개발사프로필 · 08 게임스플래시 · 12 명함·이메일서명 · 13 사업용이미지 · 14 프레스킷 · 16 전체미리보기 · 19 최종선택본</p></div>
</body></html>"""
(K / '15_브랜드가이드').mkdir(exist_ok=True)
(K / '15_브랜드가이드/브랜드가이드.html').write_text(guide)

# ── gallery: every picture in the kit, by folder ────────────────────────────
parts = [f'<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>EUNGARAGE 공식 브랜드 — 전체 미리보기</title><style>{CSS}</style></head><body><h1>EUNGARAGE 공식 브랜드 — 전체 미리보기</h1><p>폴더별 모든 이미지와 크기. 이미지를 누르면 원본이 열려요.</p>']
for d in sorted(p for p in K.iterdir() if p.is_dir() and p.name[:2].isdigit() and p.name[:2] not in ('16', '17')):
    files = sorted(f for f in d.rglob('*') if '_이전판' not in f.as_posix())
    files = sorted(f for f in files if f.suffix.lower() in ('.png', '.jpg', '.webp', '.svg') and '/png/' not in f.as_posix().replace(str(d), '') or (f.suffix.lower() in ('.png',) and ('_512' in f.name or '1024' in f.name or 'x' in f.stem)))
    files = [f for f in files if f.suffix.lower() in ('.png', '.jpg', '.webp', '.svg')]
    if not files:
        continue
    # keep the gallery readable: at most 40 per folder, smallest size variants skipped
    files = [f for f in files if not any(f.stem.endswith(f'_{s}') for s in ('16', '32', '48', '64', '128', '256'))][:40]
    parts.append(f'<h2>{html.escape(d.name)}</h2><div class="grid">')
    for f in files:
        rel = f.relative_to(K).as_posix()
        parts.append(f'<a href="../{html.escape(rel)}" style="color:inherit;text-decoration:none">{img(rel, f.name)}</a>')
    parts.append('</div>')
parts.append('</body></html>')
(K / '16_전체미리보기').mkdir(exist_ok=True)
(K / '16_전체미리보기/갤러리.html').write_text(''.join(parts))

# ── READMEs ─────────────────────────────────────────────────────────────────
(K / '00_README/README.md').write_text("""# EUNGARAGE 공식 브랜드 키트 (v3.1 · 2026-11-28)

처음 볼 것: `16_전체미리보기/갤러리.html`(브라우저로 열기) 또는 `EUNGARAGE_공식브랜드_전체미리보기.pdf`, 그리고 `15_브랜드가이드/EUNGARAGE_공식브랜드가이드.pdf`.
바로 쓸 파일만 모은 곳: `19_최종선택본/`.

| 폴더 | 내용 |
|---|---|
| 01_공식로고 | **06_최종선택_CatGarageCrew** = 확정 로고(v3). 바깥의 svg/png 14종은 이전 시안(보관) |
| 02_이메일프로필 | 8가지 시안 + 비교표(추천 A) |
| 03_홈페이지이미지 | 사이트 그림(사용자 제작, 모모 가운데 수정본 포함) |
| 04_링크공유이미지 | 공유 카드(사이트에 연결된 og-image-v3 포함) |
| 05_SNS프로필 · 06_SNS배너 · 07_개발사프로필 | 플랫폼별 규격 |
| 08_게임스플래시 | 게임 시작 화면(개발사 로고) |
| 09_로고애니메이션 · 10_브랜드사운드 | **이번에 만들지 않음**(이번 지시 범위 밖) |
| 11_크루단체이미지 | 크루 인형 사진 6종 |
| 12_명함_이메일서명 | 명함 앞·뒤, HTML 서명 |
| 13_사업용이미지 | 제안서·소개서 표지, 문서 머리글, 워터마크 |
| 14_프레스킷 | 대표 그림·로고·팩트시트 |
| 15_브랜드가이드 | 가이드 PDF/HTML |
| 16_전체미리보기 | 갤러리 HTML/PDF |
| 17_생성원본 | 원본(로고 마스터, 인형 사진, 12종 로고 초안) |
| 18_라이선스_제작기록 | 라이선스·제작 기록 |
| 19_최종선택본 | 바로 쓰는 최종 파일 (11-28: 공식 포스터·와이드 배너 추가) |
| 20_공식포스터_작품포스터 | **11-28 새로 만든 공식 그림**: EUNGARAGE 포스터·배너, LUNAI·WORM UP!·CODETTA·LIMINAL 3D 포스터와 가로 대표 이미지 |

11-28 바뀐 것: 06 SNS배너를 새 공식 배너(모모 가운데)로 다시 만들었고, 11-27 판은 `06_SNS배너/_이전판_1127_보관/` 에 있어요. 05 SNS프로필에 `크루프로필_6종`, 04 링크공유이미지에 작품별 공유 카드, 14 프레스킷에 포스터·배너·`작품/` 을 더했어요.

이메일·SNS 계정의 실제 프로필 변경은 직접 해 주세요(02·05 폴더 안내 참고).
""")
for n, t in [('09_로고애니메이션', '로고 애니메이션 — 이번 범위에서 제작하지 않았어요(추가 AI 생성 없이 진행하라는 지시). 필요하면 다음 작업으로.'),
             ('10_브랜드사운드', '브랜드 사운드 — 이번 범위에서 제작하지 않았어요. 사이트 효과음 29종은 사이트 저장소 public/assets/audio/sfx 에 있어요.')]:
    (K / n / '안내.md').write_text(f'# {n}\n\n{t}\n')
(K / '18_라이선스_제작기록/라이선스.md').write_text("""# 라이선스 · 제작 기록

| 자산 | 만든 곳 | 상업 이용 |
|---|---|---|
| 크루 그림 14장(사용자 제작) | 사용자가 ChatGPT 이미지로 제작 | OpenAI 약관상 출력물 권리는 사용자에게 — 최종 확인은 OpenAI 이용약관 |
| 모모 가운데 수정 5장 | ElevenLabs Image(Nano Banana Pro)로 자리만 바꾼 뒤 원본에 합성 | ElevenLabs 유료 플랜 약관 기준 — 최종 확인은 ElevenLabs 이용약관 |
| 로고 아이콘 | 사용자 그림 2번 | 위와 같음 |
| 워드마크·픽셀 로고 | 승인 로고 보드 06 → ElevenLabs 로 고해상도 재제작 → 윤곽 추출 SVG | 위와 같음 |
| 인형 사진 6장, 사이트 배경(입구 4K·하늘·망원경 링·404·카드 뒷면) | ElevenLabs Image | 위와 같음 |
| Pretendard 글꼴 | Orioncactus | SIL OFL 1.1 — 상업 이용 가능 |

크레딧(ElevenLabs 모델별 실제 사용량): 이미지 51,669 / 승인 50,000 (**약 1,669 초과**, 11-27 사용자에게 보고), 효과음 470 / 30,000.
Meshy·Higgsfield 사용 0.
""")
print('docs ok')
