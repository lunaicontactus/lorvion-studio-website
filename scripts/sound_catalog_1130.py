"""
EUNGARAGE sound catalogue (11-30): every piece of music and every sound the studio made for the site,
gathered in one folder on the Desktop to listen to, with a management table (md + csv) and an HTML
gallery. Copies only — nothing is moved or deleted. Originals over 5 MB (the delivered WAVs) are
copied as 192 kbps AAC listening copies; the disk is nearly full and the Desktop syncs to iCloud.

    python3 scripts/sound_catalog_1130.py ~/Desktop/EUNGARAGE_음악_사운드_정리
"""
import csv, html, os, shutil, subprocess, sys

OUT = os.path.expanduser(sys.argv[1])
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(REPO, 'public/assets/audio')
HOME = os.path.expanduser('~')
NEW = f'{HOME}/Desktop/eungarage-website/assets/new'
DOKKA = f'{HOME}/Desktop/dokka crew/music'
OLD1 = f'{HOME}/Downloads/eungarage-immersive-v1/public/assets/audio'


def dur(p):
    try:
        o = subprocess.run(['afinfo', p], capture_output=True, text=True).stdout
        for line in o.splitlines():
            if 'estimated duration' in line:
                return float(line.split()[2])
    except Exception:
        pass
    return None


# ── Music on the site: (file, 구분, 사용 위치, 재생 조건, 출처, 반복, 상태, 중복, 미사용 사유, 수정 전 → 후)
MUSIC = [
    ('music/garage.m4a', '배경음악', '차고 안 · 라디오 GARAGE 88.1', '차고에 들어오면(입구 ENTER) · 게임에서 나오면 다시', 'Garage 메인.wav (09-15 전달) 루프 편집본', '반복', '사용 중', '원본 = 밤의 작은 마법.m4a (같은 곡, 상관 0.989)', '', '차고 + 리듬 게임 노래 → 차고 전용 (리듬 게임은 자기 곡으로)'),
    ('ambient.m4a', '배경음악', '라디오 NIGHT 91.7', '라디오를 켜고 NIGHT 채널', 'dokka crew/music/Felt Lantern.mp3 (07-20) — 같은 곡 (상관 0.943)', '반복', '사용 중', 'Felt Lantern.mp3 와 같은 곡', '', '변경 없음'),
    ('music/tiny_office_tumbles.m4a', '게임 배경음악', '모모의 아이디어 모으기 (순발력)', '게임 고르면 준비 화면부터 · 판 동안 계속 · 나가면 꺼짐', 'dokka crew/music/Tiny Office Tumbles.mp3 (07-20) 루프 편집본', '반복', '사용 중 (새 연결)', '', '', '미사용 → 아이디어 모으기 전용'),
    ('music/parcel.m4a', '게임 배경음악', '김로드의 버그 잡기 (반응) · (첫 판) 택배 배달', '위와 같음', '택배 정리.wav (09-15 전달) 루프 편집본', '반복', '사용 중 (새 연결)', '', '', '2.0 에서 미사용(첫 판 바깥 세계 닫힘) → 버그 잡기 전용'),
    ('music/moon_lantern_drift.m4a', '게임 배경음악', '별똥별 받기', '위와 같음', 'dokka crew/music/Moon Lantern Drift.mp3 (07-20) 루프 편집본', '반복', '사용 중 (새 연결)', '', '', '미사용 → 별똥별 받기 전용'),
    ('music/snack.m4a', '게임 배경음악', '루키의 짝 맞추기 (기억력) · (첫 판) 야식 심부름', '위와 같음', '도깨비 야식 심부름.wav (09-15 전달) 루프 편집본', '반복', '사용 중 (새 연결)', '', '', '2.0 에서 미사용 → 짝 맞추기 전용 (루키의 곡)'),
    ('music/desk_morning.m4a', '게임 배경음악', '모모의 차고 정리 대작전 (12-07, 그전엔 요미의 리듬 게임)', '게임 고르면 준비 화면부터', 'dokka crew/music/Dokkaebi Desk Morning.mp3 (07-20) 원본 그대로 (91.49 BPM, 첫 박 0.295 s)', '반복', '사용 중 (새 연결)', '', '', '리듬 게임 곡 → 12-07 차고 정리 대작전 곡 (리듬 게임 은퇴)'),
    ('music/poko.m4a', '게임 배경음악', '포코의 이야기 퍼즐 · (첫 판) 무궁화', '게임 고르면 준비 화면부터', 'POKO 부장님 몰래 딴짓.wav (09-15 전달) 루프 편집본', '반복', '사용 중 (새 연결)', '', '', '2.0 에서 미사용 → 이야기 퍼즐 전용 (포코의 곡)'),
    ('music/little_drawer_clue.m4a', '게임 배경음악', '임레븐의 간식 찾기 (추리)', '위와 같음', 'dokka crew/music/Little Drawer Clue.mp3 (07-20) 루프 편집본', '반복', '사용 중 (새 연결)', '', '', '미사용 → 간식 찾기 전용'),
    ('music/playground.m4a', '배경음악', '(첫 판) 차고 밖 놀이터 · 라디오 페이지 목록', '2.0 에서는 라디오 페이지에서 직접 누를 때만', 'Dokkaebi Playground.wav (09-15 전달) 루프 편집본', '반복', '라디오 페이지 목록에만', '', '2.0 에는 바깥 세계가 없음 (첫 판 전용)', '변경 없음'),
    ('music/archive.m4a', '배경음악', '(첫 판) 비밀 창고', '2.0 에서는 재생되지 않음', 'Secret Archive.wav (09-15 전달) 루프 편집본', '반복', '2.0 미사용', '', '2.0 에는 비밀 창고가 없음 (첫 판 전용). 어둡고 느린 곡이라 7개 게임 분위기와 맞지 않음', '변경 없음'),
    ('music/music_box.m4a', '배경음악(짧은 선율)', '(첫 판) 비밀 창고 오르골', '2.0 에서는 재생되지 않음', 'archive_music_box_loop_v01.wav (09-19) — 같은 소리 (상관 0.999)', '반복', '2.0 미사용', '', '10 초 짧은 선율, 첫 판 비밀 창고 전용', '변경 없음'),
]
AMB = [
    ('ambience/alley.m4a', '환경음', '입구 골목', 'ENTER 를 누른 뒤 셔터가 올라갈 때까지', 'ambience_entrance_alley.wav (09-19)', '반복', '사용 중', '', '', '변경 없음'),
    ('ambience/night_ambience.m4a', '환경음(야간)', '별 보기 · 망원경 페이지', '페이지에서 처음 누른 뒤 (풀벌레·밤공기)', 'ElevenLabs 효과음 (11-26)', '반복', '사용 중', '', '', '변경 없음'),
    ('ambience/playground_night.m4a', '환경음', '(첫 판) 바깥 놀이터 밤', '2.0 에서는 재생되지 않음', 'ambience_playground_night_v01.wav (09-19)', '반복', '2.0 미사용', '', '첫 판 바깥 세계 전용', '변경 없음'),
]
SFX_KO = {
    'pc_on': '컴퓨터 켜짐', 'pc_click': '컴퓨터 아이콘·버튼', 'tv_channel': 'TV 채널', 'radio_tune': '라디오 다이얼(꺼짐→켜짐 1회)', 'ui_menu': '크루 놀이 메뉴·더보기 메뉴',
    'ui_open': '스티커북 열기', 'notify': '오늘의 방문 도장', 'fridge_open': '냉장고 문', 'drawer_open': '서랍장', 'door_open': '문',
    'paper': '종이(작업대·액자·기록)', 'shutter_open': '셔터 올라감(ENTER)', 'broom': '빗자루', 'crew_step_01': '크루 발소리', 'star_get': '별 얻음·게임 승리',
    'secret_unlock': '(첫 판) 비밀문 열림', 'lantern': '(첫 판) 창고 등불', 'game_start': '게임 시작', 'game_fail': '게임 실패', 'stall_bell': '(첫 판) 야식 가게 종',
    'momo_jump': '(첫 판) 택배 게임 모모 점프', 'momo_run_1': '(첫 판) 모모 달리기 1', 'momo_run_2': '(첫 판) 모모 달리기 2', 'momo_run_3': '(첫 판) 모모 달리기 3',
    'eat': '(첫 판) 몰래 먹기 한 입', 'eat_soft': '(첫 판) 작은 한 입', 'poko_turn': '(첫 판) 포코 뒤돌기', 'poko_step': '(첫 판) 포코 발소리',
    'welcome_chime': '방문 중 처음 차고에 들어올 때', 'keyboard_typing': '크루가 컴퓨터 앞에 앉을 때', 'chair_scoot': '크루가 의자에 앉을 때', 'cup_set': '크루가 소파에 앉을 때',
    'tools_clink': '크루가 작업대에 갈 때', 'cat_meow': '레븐을 누를 때', 'cat_purr': '레븐을 쓰다듬을 때', 'cat_cushion': '레븐이 쿠션에 앉을 때', 'pet_happy': '다른 크루를 쓰다듬을 때',
    'guestbook_post': '방명록 남기기', 'album_open': '사진첩 보기', 'sticker_stick': '스티커 획득', 'star_select': '별 고르기', 'star_twinkle': '후원 별 미리보기 바뀜',
    'message_open': '별 메시지 열기', 'ideas_catch': '아이디어 모으기: 전구 잡기', 'memory_flip': '짝 맞추기: 카드 뒤집기', 'memory_match': '짝 맞추기: 짝 맞음', 'treat_sniff': '간식 찾기: 냄새 맡기',
    'story_place': '이야기 퍼즐: 조각 놓기', 'rhythm_hit': '차고 정리: 카세트 넣음 (12-07 전 리듬 게임 맞힘)', 'starfall_catch': '별똥별 받기: 별 받음', 'bugs_squash': '버그 잡기: 버그 잡음', 'game_clear': '아케이드 게임 승리',
    'round_tick': '게임 3·2·1', 'shutter_close': '(미사용) 셔터 내림 — 2.0 에 차고에서 골목으로 나가는 문이 아직 없음', 'radio_static': '(미사용) radio_static_bed 의 원본, radio_tune 과 같은 녹음(상관 0.995)',
    'radio_static_bed': '라디오 DOKKA NEWS·STATIC 채널(잡음 바탕)',
}
EL_1126 = {'welcome_chime', 'keyboard_typing', 'chair_scoot', 'cup_set', 'tools_clink', 'cat_meow', 'cat_purr', 'cat_cushion', 'pet_happy', 'guestbook_post', 'album_open', 'sticker_stick',
           'star_select', 'star_twinkle', 'message_open', 'ideas_catch', 'memory_flip', 'memory_match', 'treat_sniff', 'story_place', 'rhythm_hit', 'starfall_catch', 'bugs_squash',
           'game_clear', 'round_tick', 'shutter_close', 'notify', 'ui_menu', 'ui_open'}
FIRST_ONLY = {'secret_unlock', 'lantern', 'stall_bell', 'momo_jump', 'momo_run_1', 'momo_run_2', 'momo_run_3', 'eat', 'eat_soft', 'poko_turn', 'poko_step'}
ORIGINALS = [
    (f'{NEW}/Garage 메인.wav', '원본 음악', 'music/garage.m4a 의 원본', '09-15 전달'),
    (f'{NEW}/밤의 작은 마법.m4a', '원본 음악 (중복)', 'Garage 메인 과 같은 곡 (상관 0.989, 같은 길이 146.4 s) — 형식만 다름', '09-15 전달'),
    (f'{NEW}/택배 정리.wav', '원본 음악', 'music/parcel.m4a 의 원본 → 버그 잡기', '09-15 전달'),
    (f'{NEW}/도깨비 야식 심부름.wav', '원본 음악', 'music/snack.m4a 의 원본 → 짝 맞추기', '09-15 전달'),
    (f'{NEW}/POKO 부장님 몰래 딴짓.wav', '원본 음악', 'music/poko.m4a 의 원본 → 이야기 퍼즐', '09-15 전달'),
    (f'{NEW}/Dokkaebi Playground.wav', '원본 음악', 'music/playground.m4a 의 원본 (첫 판 바깥)', '09-15 전달'),
    (f'{NEW}/Secret Archive.wav', '원본 음악', 'music/archive.m4a 의 원본 (첫 판 비밀 창고)', '09-15 전달'),
    (f'{DOKKA}/Tiny Office Tumbles.mp3', '원본 음악', '→ 아이디어 모으기 (11-30 처음 사용)', '07-20, dokka crew'),
    (f'{DOKKA}/Moon Lantern Drift.mp3', '원본 음악', '→ 별똥별 받기 (11-30 처음 사용)', '07-20, dokka crew'),
    (f'{DOKKA}/Dokkaebi Desk Morning.mp3', '원본 음악', '→ 차고 정리 대작전 (11-30 리듬 게임으로 처음 사용, 12-07 교체)', '07-20, dokka crew'),
    (f'{DOKKA}/Little Drawer Clue.mp3', '원본 음악', '→ 간식 찾기 (11-30 처음 사용)', '07-20, dokka crew'),
    (f'{DOKKA}/Felt Lantern.mp3', '원본 음악', 'ambient.m4a (라디오 NIGHT) 와 같은 곡', '07-20, dokka crew'),
    (f'{DOKKA}/Tiny Worm Climb.mp3', '원본 음악 (미사용)', '미사용 예비곡 — 29.6 s 로 짧고, 이름이 지렁이 등반이라 다른 작품용일 수 있어 보류', '07-20, dokka crew'),
]
OLD_SFX = ['bell', 'click', 'discovery', 'door', 'drawer', 'keyboard', 'surprise', 'wrapper']


def main():
    for d in ('01_사이트_음악', '02_원본_음악', '03_환경음', '04_효과음', '05_이전버전_효과음'):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    rows = []  # for md/csv: dict

    def add(folder, src, name, cols):
        dst = os.path.join(OUT, folder, name)
        if not os.path.exists(dst):
            if os.path.getsize(src) > 5_000_000 and src.endswith('.wav'):
                dst = dst[:-4] + '.m4a'
                if not os.path.exists(dst):
                    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '192000', src, dst], check=True)
            else:
                shutil.copy2(src, dst)
        d = dur(src) or dur(dst)
        rows.append({**cols, '길이': f'{d:.1f} s' if d else '—', '_href': os.path.relpath(dst, OUT)})

    for f, kind, where, when, origin, loop, state, dup, why, change in MUSIC:
        add('01_사이트_음악', os.path.join(A, f), os.path.basename(f), dict(파일=f'/assets/audio/{f}', 구분=kind, 사용위치=where, 재생조건=when, 출처=origin, 반복=loop, 연결상태=state, 중복=dup, 미사용사유=why, 수정전후=change))
    for f, kind, where, when, origin, loop, state, dup, why, change in AMB:
        add('03_환경음', os.path.join(A, f), os.path.basename(f), dict(파일=f'/assets/audio/{f}', 구분=kind, 사용위치=where, 재생조건=when, 출처=origin, 반복=loop, 연결상태=state, 중복=dup, 미사용사유=why, 수정전후=change))
    for name in sorted(os.listdir(os.path.join(A, 'sfx'))):
        k = name[:-4]
        unused = k in ('shutter_close', 'radio_static')
        first = k in FIRST_ONLY
        kind = 'UI 효과음' if k in ('pc_on', 'pc_click', 'tv_channel', 'radio_tune', 'ui_menu', 'ui_open', 'notify') else ('라디오 바탕(음악 자리)' if k == 'radio_static_bed' else '효과음')
        add('04_효과음', os.path.join(A, 'sfx', name), name, dict(
            파일=f'/assets/audio/sfx/{name}', 구분=kind, 사용위치=SFX_KO.get(k, k), 재생조건='해당 동작 때 1회' if k != 'radio_static_bed' else '라디오 채널',
            출처='ElevenLabs 효과음 (11-26)' if k in EL_1126 else '사용자 전달 효과음 (09-16~09-26)', 반복='반복' if k == 'radio_static_bed' else '1회',
            연결상태='미사용(보관)' if unused else ('2.0 미사용(첫 판 전용)' if first else '사용 중'), 중복='radio_tune 과 같은 녹음' if k == 'radio_static' else '',
            미사용사유=('2.0 에 나가는 문 없음' if k == 'shutter_close' else '배경 잡음의 원본 파일' if k == 'radio_static' else '첫 판 바깥 세계·비밀 창고 전용' if first else ''), 수정전후='변경 없음'))
    for f, kind, note, when in ORIGINALS:
        if os.path.exists(f):
            add('02_원본_음악', f, os.path.basename(f), dict(파일=f.replace(HOME, '~'), 구분=kind, 사용위치=note, 재생조건='—', 출처=when, 반복='—', 연결상태='원본(사이트 파일은 루프 편집본)' if '→' in note or '의 원본' in note or 'ambient' in note else '보관', 중복='Garage 메인' if '중복' in kind else ('ambient.m4a' if 'Felt' in f else ''), 미사용사유='' if '→' in note or '의 원본' in note else note, 수정전후=''))
    for k in OLD_SFX:
        f = f'{OLD1}/{k}.m4a'
        if os.path.exists(f):
            add('05_이전버전_효과음', f, f'{k}.m4a', dict(파일=f.replace(HOME, '~'), 구분='효과음 (이전 버전)', 사용위치='1.0 이전 시안의 효과음', 재생조건='—', 출처='eungarage-immersive-v1 (09-10)', 반복='1회', 연결상태='미사용', 중복='', 미사용사유='09-19 「스튜디오 자체 소리만」 결정으로 교체됨', 수정전후='변경 없음'))

    cols = ['파일', '구분', '사용위치', '재생조건', '길이', '출처', '반복', '연결상태', '중복', '미사용사유', '수정전후']
    with open(os.path.join(OUT, '사운드관리표.csv'), 'w', newline='', encoding='utf-8-sig') as fh:
        w = csv.DictWriter(fh, fieldnames=cols, extrasaction='ignore'); w.writeheader(); w.writerows(rows)
    with open(os.path.join(OUT, '사운드관리표.md'), 'w', encoding='utf-8') as fh:
        fh.write('# EUNGARAGE 사운드 관리표 (2026-11-30)\n\n같은 곡인지 다른 곡인지는 파일 이름이 아니라 소리 자체(음높이 흐름의 상관)로 비교했어요. 같은 곡은 0.85~0.99, 다른 곡끼리는 0.23 이하였어요.\n\n')
        fh.write('| ' + ' | '.join(cols) + ' |\n|' + '---|' * len(cols) + '\n')
        for r in rows:
            fh.write('| ' + ' | '.join(str(r.get(c, '')).replace('|', '/') for c in cols) + ' |\n')

    sections = [('01_사이트_음악', '사이트 음악 (게임별 배경음악 포함)'), ('02_원본_음악', '원본 음악 (전달·제작된 원곡)'), ('03_환경음', '환경음'), ('04_효과음', '효과음'), ('05_이전버전_효과음', '이전 버전 효과음 (미사용)')]
    parts = []
    for folder, title in sections:
        items = [r for r in rows if r['_href'].startswith(folder)]
        cards = ''.join(f'''<li class="card"><div class="top"><b>{html.escape(os.path.basename(r['_href']))}</b><span class="tag {'on' if r['연결상태'].startswith('사용') else 'off'}">{html.escape(r['연결상태'])}</span></div>
<p class="where">{html.escape(r['사용위치'])}</p><p class="meta">{html.escape(r['구분'])} · {html.escape(r['길이'])} · {html.escape(r['반복'])}</p>
<p class="meta">{html.escape(r['출처'])}</p>{f'<p class="meta">중복: {html.escape(r["중복"])}</p>' if r['중복'] else ''}{f'<p class="meta">미사용 이유: {html.escape(r["미사용사유"])}</p>' if r['미사용사유'] and not r['연결상태'].startswith('사용') else ''}
<audio controls preload="none" src="{html.escape(r['_href'])}"></audio></li>''' for r in items)
        parts.append(f'<section><h2>{html.escape(title)} <small>{len(items)}</small></h2><ul class="grid">{cards}</ul></section>')
    page = f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EUNGARAGE 사운드</title>
<style>:root{{--bg:#fffaf3;--ink:#3b2a4a;--soft:#7a6a86;--card:#fff;--line:#f0dfe6;--on:#2f8f6b;--off:#b5577a}}
@media (prefers-color-scheme:dark){{:root{{--bg:#1d1824;--ink:#f3ecf7;--soft:#b9adc4;--card:#2a2333;--line:#3a3046;--on:#7fd1ad;--off:#f09bbb}}}}
body{{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,system-ui,"Apple SD Gothic Neo",sans-serif}}main{{max-width:1100px;margin:0 auto;padding:24px 16px 64px}}
h1{{font-size:26px;margin:0 0 6px}}h2{{margin:32px 0 12px;font-size:19px}}h2 small{{color:var(--soft);font-weight:400}}p.lead{{color:var(--soft);margin:0}}
.grid{{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}}
.card{{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px}}.top{{display:flex;justify-content:space-between;gap:8px;align-items:baseline}}
.top b{{word-break:break-all}}.tag{{font-size:12px;white-space:nowrap;border-radius:99px;padding:1px 8px;border:1px solid currentColor}}.tag.on{{color:var(--on)}}.tag.off{{color:var(--off)}}
.where{{margin:6px 0 2px;font-weight:600}}.meta{{margin:0;color:var(--soft);font-size:13px}}audio{{width:100%;margin-top:8px}}
table{{border-collapse:collapse;width:100%;font-size:14px}}td,th{{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left}}</style></head><body><main>
<h1>EUNGARAGE 사운드 갤러리</h1><p class="lead">2026-11-30 · 사이트에 있는 모든 음악·환경음·효과음과 원곡. 파일은 복사본이고 원본은 그대로예요. 큰 WAV 원곡은 듣기용 AAC(192 kbps)로 담았어요.</p>
<h2>미니게임 7종 배경음악</h2><table><tr><th>게임</th><th>곡</th><th>이전</th></tr>
<tr><td>모모의 아이디어 모으기</td><td>Tiny Office Tumbles</td><td>차고 노래</td></tr><tr><td>김로드의 버그 잡기</td><td>택배 정리</td><td>차고 노래</td></tr>
<tr><td>별똥별 받기</td><td>Moon Lantern Drift</td><td>차고 노래</td></tr><tr><td>루키의 짝 맞추기</td><td>도깨비 야식 심부름</td><td>차고 노래</td></tr>
<tr><td>모모의 차고 정리 대작전</td><td>Dokkaebi Desk Morning</td><td>차고 노래</td></tr><tr><td>포코의 이야기 퍼즐</td><td>POKO 부장님 몰래 딴짓</td><td>차고 노래</td></tr>
<tr><td>임레븐의 간식 찾기</td><td>Little Drawer Clue</td><td>차고 노래</td></tr></table>
{''.join(parts)}</main></body></html>'''
    with open(os.path.join(OUT, '사운드_갤러리.html'), 'w', encoding='utf-8') as fh:
        fh.write(page)
    print(f'{len(rows)} entries → {OUT}')


main()
