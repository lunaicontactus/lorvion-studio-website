# EUNGARAGE 2.0 — 11월 24일 그림 제작·적용 계획서 (최종, 11-21 · 11-22 보강)

크레딧이 들어오는 날 바로 실행할 수 있도록 그림마다 **프롬프트 · 참고 이미지 · 해상도 · 레이어 · 수량 · 예상 크레딧 · 적용 파일 · 클릭 영역 · 이동 경로 · 모바일 적용**을 정해 둔다.

## 원칙 (사용자 지시)

- 유료 생성은 사용자가 크레딧 한도를 **숫자로** 승인한 뒤에만 한다. `scripts/room_art_gen.mjs` 는 `assets/brand-v2/PAID_CALLS_LOCKED` 가 있으면 멈추고, `ART_BUDGET.json` 의 한도를 넘길 호출은 하지 않으며, 호출마다 전후 사용량 차이를 `assets/brand-v2/art_ledger.jsonl` 에 남긴다.
- **기존 차고를 재색칠·필터 처리하지 않는다.** 새 그림은 입구 원본(크림 건물·분홍 셔터)과 같은 화풍으로 새로 그린다.
- 배경에 **캐릭터를 그려 넣지 않는다**(크루는 코드로 움직인다). 글자·로고도 넣지 않는다(간판 글씨는 코드).
- 한 번에 한 장씩 생성 → 결과를 사용자에게 보여 주고 → 다음.

## 스타일 고정 (11-22) — 네 묶음 모두 같은 그림체

차고 내부 · 입구 고해상도 · 임레븐 추가 자세 · 별빛 서버를 **같은 그림체**로 맞추는 장치 세 가지:

1. **공통 스타일 문단** `assets/brand-v2/prompts/_style_lock.txt` — 여섯 프롬프트 파일 끝에 **똑같이** 붙어 있음(부드러운 3D 파스텔 · 크림/핑크 주도 · 승인 입구 색 7개 hex · 진한 갈색 금지 · 글자 금지). 프롬프트를 고칠 때 이 문단은 건드리지 않는다.
2. **스타일 보드** `assets/brand-v2/source/style_board.png` (2400×2088, 로컬 합성 · 비용 0) — 승인 입구(옛 사이트 머리줄 잘라냄) + 크루 종합 시트 + 임레븐 턴어라운드 + 색 7칸. 모든 생성에 **두 번째 참고 이미지**로 첨부.
3. **생성 직후 자동 판정** `python3 scripts/art_style_check.py <그림> --kind room|entrance-pc|entrance-mobile|sky|reven|scope` — 승인 그림과의 색 거리(ΔE, Lab) · 밝기 · 해상도 · 비율 · 투명 배경 · (차고) 바닥 띠 균일도. 기준값 확인: 승인 입구 0.0 PASS · 새 차고 배치도 8.9 PASS · **옛 갈색 차고 21.8 FAIL** (= 재색칠·갈색 회귀를 잡아냄). FAIL 이면 적용하지 않고 사용자에게 보여 준 뒤 다음 시도 여부를 묻는다.

## 단가 근거

공식 장당 단가표 없음(생성 직전 화면에 표시). LUNAI 기록 Gemini 1K ≈ 610 크레딧/장, 제3자 보고 Nano Banana Pro 4K ≈ 1,818 크레딧/장 → **보수적으로 장당 1,800 크레딧**.

## 0. 이미 해결 (생성 0)

| 항목 | 상태 |
|---|---|
| 임레븐 정본 | 사용자 제공 턴어라운드(11-20, `assets/crew-mochi/source/reven_turnaround.png`)로 해결. 정면·좌·우·후면 + 앉기·걷기·식빵·기지개·두드리기·잠자기. 우측은 좌측 반전이 아닌 시트의 우측 그림(얼룩 위치 고정). `scripts/mochi_cutout.py reven` → `scripts/mochi_frames.py reven` |
| 로고·파비콘·PWA·SNS·공유 이미지·로딩 화면 | 코드로 완료(`public/assets/images/brand/v2/`) |
| 입구 레이어 | 사용자 승인 원본에서 분리 완료(`scripts/entrance_layers.py`). 고양이 집 안 예전 고양이 자국 제거(11-20) |

## A. 차고 외관 고해상도화 (권장)

| | PC 16:9 | 모바일 9:16 |
|---|---|---|
| 프롬프트 | `assets/brand-v2/prompts/entrance_pc.txt` | `assets/brand-v2/prompts/entrance_mobile.txt` |
| 참고 이미지 | `assets/brand-v2/source/entrance_approved.png` (같은 구도·화풍) | 같은 원본 |
| 해상도 | 생성 2K~4K → 2560×1334 이상 | 1170×2080 이상 |
| 필요한 레이어 | 바탕(셔터 자리 비움) · 셔터 · 간판 · 조명 2 · 창 빛 · 고양이 집(빈 집) · 우편함 — `scripts/entrance_layers.py` 를 새 좌표로 다시 실행 | 같음 |
| 수량 | 최대 2회 | 최대 2회 |
| 예상 크레딧 | ≤ 3,600 | ≤ 3,600 |
| 적용 파일 | `public/assets/images/entrance/base_desktop.webp`, `shutter.webp`, `sign.webp` | `base_mobile.webp` |
| 클릭 영역 | 우편함(→ 문의) · OPEN 버튼 — `src/data/alley.ts` `ENTRANCE_LANDSCAPE.mailbox` | `ENTRANCE_PORTRAIT.mailbox` |
| 이동 경로 | 임레븐: 고양이 집 `v2.reven {x,y}` → 셔터 앞 `v2.reven.stop` (같은 파일) | 같음 |
| 모바일 적용 | 세로 그림 별도 → `<picture>` portrait source(이미 연결됨) | — |
| 검증 | 입장 녹화 PC·모바일: 셔터가 제자리에서 말려 올라가는지, 임레븐 정지점이 셔터 앞인지, 빈 화면·베이지 단색 없음 | 같음 |

## B. 차고 내부 (필수)

- **프롬프트**: `assets/brand-v2/prompts/room.txt` — 크림 벽 · 연핑크 소파 · 파스텔 가구 · 레트로 PC · 아케이드 · 망원경 · 냉장고 · 책장 · 라디오 · TV · 작업대 · 캐비닛 · 택배 · 큰 밤하늘 창 · 작품 액자 5 · 캐릭터 작업 자리; 캐릭터·글자 금지; 크림 50 / 핑크 25 / 민트·하늘·라벤더 15 / 밤 10
- **참고 이미지**: ① 입구 원본(화풍) ② 배치 가이드 `assets/brand-v2/room_layout_reference_2940x1260.png`(가구 자리·바닥 띠) ③ 스타일 보드 `assets/brand-v2/source/style_board.png`(크루 크기 비교 포함)
- **해상도**: 21:9, 생성 2K~4K → 가로 2940×1260 기준(다르면 비율 유지 후 좌표 배율)
- **수량**: 최대 4회 → **≤ 7,200 크레딧**
- **필요한 레이어**(후처리, 비용 0): 바탕 1장 + 전경 컷아웃(크루가 뒤로 지나가는 것) — 소파 등받이 · 작업대 앞판 · 화분 · 아케이드 옆면 → `public/assets/images/garage2/fg_*.webp`, `src/data/roomArt.ts` `foreground` / `occluders`
- **적용 파일**: `public/assets/images/garage2/room_landscape.webp` → `src/data/roomArt.ts` `ROOM_V2.plate.src` 한 줄, `status: 'painted'`; 입장 문틈 그림(`doorway`)도 같은 파일
- **지금 상태**: `?room=v2` 로 이 배치의 **블록아웃**에서 이미 전부 동작(클릭 17개 · 바닥 이동 · 앉을 자리 · 망원경→별빛 서버 · 아케이드→게임 메뉴). `?room=v2&roomdebug=1` 로 그림 위에 클릭 영역·충돌·대기 지점을 겹쳐 본다.

### B-1. 오브젝트 클릭 영역 (그림 좌표 2940×1260, 생성 후 실측 수정)

| id | x, y, w×h | 동작 |
|---|---|---|
| outside-door | 40, 520, 200×440 | 바깥문 패널 |
| parcel | 250, 860, 110×100 | 택배 |
| arcade | 370, 470, 190×490 | 게임 메뉴(7종) |
| shelf | 580, 250, 280×710 | 진열장·작업 기록 |
| secret-door | 885, 600, 120×360 | 비밀 기록실 |
| poster-lunai / liminal / wormup / lumiora | x 1000 · 1118 · 1236 · 1354, y 236/256, 각 110×140 (11-22: 휴대폰에서 41px → 44px 이상이 되도록 키움) | 작품 소개 |
| cabinet | 1060, 720, 290×240 | 기록 서랍 |
| workbench | 1460, 620, 280×340 | 만드는 중 |
| pc | 1770, 560, 290×400 | 작품 라이브러리 |
| picture-rubato | 1820, 330, 170×110 | RUBATO |
| telescope | 2505, 520, 95×440 | 별빛 서버(망원경 열림) |
| tv | 2620, 420, 170×150 | TV |
| radio | 2630, 720, 150×150 | 라디오 |
| fridge | 2800, 340, 130×620 | 냉장고 |

### B-2. 캐릭터 이동 경로

- 바닥 띠: y 990–1200 (가구 바닥선 960). 충돌 상자: 각 가구 앞 y 900–960.
- 서 있는 자리(이름 유지 — 일과·상호작용이 이름으로 찾음): secret-front (140,1010) · parcel-side (330,1040) · arcade-front (465,1010) · shelf-front (720,1010) · cabinet-front (1205,1010) · workbench-a (1560,1012) · workbench-b (1660,1012) · pc-front (1915,1010) · mid-floor (1400,1110) · telescope-side (2470,1030) · tv-left (2660,1030) · radio-side (2600,1060) · fridge-front (2850,1020) · right-floor (2380,1150) · behind-left (1000,1000)
- 앉을 자리: sofa-left (2200,1000) · sofa-right (2400,1000) · rug (1300,1140) · big-cushion (880,1080, 임레븐 방석 — 지금 차고와 같은 이름)
- 검증: `npm test`(`test/roomArt.test.ts` — 그림 안·바닥 위·가구 밖·44px) → **`node scripts/verify-room.mjs --room v2 --secs 90`** (11-22 추가, 헤드리스·창 안 열림): ① 17개 클릭 영역이 데이터 자리에 있고 PC·휴대폰 모두 44×44px 이상 ② 각 물건이 맞는 패널/페이지를 엶(비밀문은 별 3개 전엔 잠김이 정상) ③ 크루 90초: 바닥 띠 밖 0 · 가구 안 0 · 같은 자리에 1초 이상 겹쳐 서 있기 0 ④ 끌어서 옮기기: 가구 위 빨강 거절 → 바닥 착지 ⑤ PC·휴대폰 그림+디버그 겹침 화면 저장. 지금 결과(블록아웃·**로컬**): v2 11/11, 현재 차고 11/11 → 새 그림 넣은 뒤 같은 명령으로 다시.

### B-3. 모바일 적용

- 같은 가로 그림을 휴대폰에서 좌우로 밀어 둘러본다(미니홈피 슬롯 `orientationLock: landscape`, `mobileCrop.focusX 0.5`, 최소 42% 노출).
- 세로 전용 그림은 선택(+1,800~3,600) — 필요하면 `roomArt` 에 portrait 판을 추가.

## C. 임레븐 추가 동작 (선택)

시트에 없는 동작 중 **코드로 된 것**(비용 0): 꼬리·몸 흔들기, 달리기(걷기 빠르게), 쓰다듬기 반응, 따라다니기, 식빵→잠자기 전환, 기지개, 두드리기.
**그림이 필요한 것**: 몸 핥기 · 하품 · 털실 놀이 — 프롬프트 `assets/brand-v2/prompts/reven_extra.txt`, 참고 = 턴어라운드 시트, 해상도 2K(투명 배경), 1장에 3포즈, 최대 2회 **≤ 3,600 크레딧**, 적용: 누끼 `scripts/mochi_cutout.py`(박스 추가) → `scripts/mochi_frames.py`(`REVEN_POSES` 에 `lick/yawn/play` 추가) → `public/assets/images/crew-mochi/reven/<act>/front/`. 사용자가 직접 그려 주면 0.

## D. 별빛 서버 하늘 (선택)

| | 하늘 | 망원경 테두리 |
|---|---|---|
| 프롬프트 | `assets/brand-v2/prompts/sky.txt` | `assets/brand-v2/prompts/scope_ring.txt` |
| 참고 | 입구 원본(화풍) | 같음 |
| 해상도 | 3840×2160 가로 파노라마 | 1024×1024 투명 |
| 레이어 | 하늘 1장(후원자 별·이름 없음 — 별은 코드가 서버 좌표로) | 테두리 1장 |
| 수량·크레딧 | 최대 2회 ≤ 3,600 | 1회 ≤ 1,800 |
| 적용 | `public/assets/images/stars/sky_v2.webp` → `src/ui/stars.ts` 하늘 배경 | `scope_ring.webp` → 망원경 열림 연출 |
| 클릭 영역 | 없음(별은 코드) | 없음 |
| 모바일 | 같은 그림을 확대·이동으로 | 같음 |

## 합계

| 묶음 | 시도 | 크레딧 상한 |
|---|---|---|
| 필수(B 차고 내부) | 4 | **≤ 7,200** |
| + 권장(A 입구 PC·모바일) | 8 | ≤ 14,400 |
| + 선택(C 임레븐 3포즈, D 하늘·테두리) | 13 | ≤ 23,400 |

## 24일 작업 순서

1. 사용자 한도(숫자) 확인 → `assets/brand-v2/ART_BUDGET.json` 작성, `PAID_CALLS_LOCKED` 삭제
2. B 생성 1장 → 사용자 확인 → 필요하면 다음 시도
3. 승인된 그림 → `public/assets/images/garage2/room_landscape.webp`, 전경 레이어 분리
4. `python3 scripts/art_style_check.py … --kind room` PASS 확인 → `roomArt.ts` 좌표 실측(`?room=v2&roomdebug=1`) → `npm test` → `node scripts/verify-room.mjs --room v2` 전부 PASS → 크루 이동·옮기기 녹화
5. 입장 문틈·미니홈피 프로필 사진·사진첩 "차고 일상" 교체(경로 한 곳씩)
6. PC·모바일 녹화 → 사용자 검수 → 승인 후 기본값을 room-v2 로 전환(`VITE_ROOM=v2` 또는 기본값 변경)
7. 남은 한도 안에서 A → C/D
