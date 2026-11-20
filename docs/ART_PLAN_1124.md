# EUNGARAGE 2.0 — 11월 24일 그림 제작·적용 계획서

크레딧이 들어오는 날 바로 실행할 수 있도록, 그려야 할 그림마다 **파일 경로 · 크기 · 참고 이미지 · 프롬프트 · 시도 수 · 예상 크레딧 · 후처리 · 연결할 좌표 파일 · 검증**을 미리 정해 둔다.
유료 생성은 사용자가 크레딧 한도를 숫자로 승인한 뒤에만 한다(`scripts/room_art_gen.mjs`: `PAID_CALLS_LOCKED` 와 `ART_BUDGET.json`).

단가 근거: 공식 장당 단가표 없음(생성 직전 화면에 표시). LUNAI 기록 Gemini 1K ≈ 610 크레딧/장, 제3자 보고 Nano Banana Pro 4K ≈ 1,818 크레딧/장 → **보수적으로 장당 1,800 크레딧**으로 계산.

## 0. 이미 해결된 것 (생성 불필요)

| 항목 | 상태 |
|---|---|
| 임레븐 정본 원화 | **사용자 제공 턴어라운드 시트**(11-20, `assets/crew-mochi/source/reven_turnaround.png`, 정면·좌·우·후면 + 앉기·걷기·식빵·기지개·두드리기·잠자기)로 해결. 유료 생성 0. 누끼·프레임은 `scripts/mochi_cutout.py reven` → `scripts/mochi_frames.py reven` |
| 로고 · 파비콘 · PWA · SNS · 공유 이미지 | 코드로 완료(`public/assets/images/brand/v2/`) |
| 입구 레이어(건물·셔터·간판·조명·임레븐 집·우편함) | 사용자 승인 원본에서 분리 완료(`scripts/entrance_layers.py`). 고해상도 재생성은 아래 A(선택) |

## A. 차고 외관 (선택 · 권장)

| | PC 16:9 | 모바일 9:16 |
|---|---|---|
| 출력 | `assets/brand-v2/generated/entrance_pc_v2.png` → `public/assets/images/entrance/base_desktop.webp` (2560×1334 이상) | `…/entrance_mobile_v2.png` → `base_mobile.webp` (1170×2080 이상) |
| 참고 | `assets/brand-v2/source/entrance_approved.png` (같은 구도·같은 화풍) | 같은 원본 + 세로 구도 메모 |
| 프롬프트 | `assets/brand-v2/prompts/entrance_pc.txt` | `assets/brand-v2/prompts/entrance_mobile.txt` |
| 시도 | 최대 2 | 최대 2 |
| 크레딧 | ≤ 3,600 | ≤ 3,600 |
| 분리 레이어 | 셔터 · 간판 · 조명 · 고양이 집 · 우편함: `scripts/entrance_layers.py` 를 새 원본 좌표로 다시 실행(레이어 위치는 `src/data/alley.ts` `ENTRANCE_LANDSCAPE / ENTRANCE_PORTRAIT`) | 같음 |
| 검증 | 입장 녹화(PC·모바일)에서 셔터가 원래 자리에서 말려 올라가는지, 임레븐 정지점(`v2.reven.stop`)이 셔터 앞인지 | 같음 |

## B. 차고 내부 (필수)

- 출력: `assets/brand-v2/generated/room_v2.png` → `public/assets/images/garage2/room_landscape.webp` (가로 2940×1260 기준, 21:9; 생성 해상도가 다르면 비율 유지 후 좌표 배율 적용)
- 모바일: 같은 그림의 세로 크롭 규칙(`src/data/roomArt.ts` `mobileCrop`) — 별도 세로 그림은 선택(+1,800~3,600)
- 참고 이미지: ① 입구 원본(화풍) ② 배치 가이드 `assets/brand-v2/room_layout_reference_2940x1260.png`(가구 자리·바닥 띠) ③ 크루 종합 시트(크기 비교용; **캐릭터를 그려 넣지 않음**)
- 프롬프트: `assets/brand-v2/prompts/room.txt` (크림 벽 · 연핑크 소파 · 파스텔 가구 · 레트로 PC · 아케이드 · 망원경 · 냉장고 · 책장 · 라디오 · TV · 작업대 · 캐비닛 · 우편함 · 큰 밤하늘 창 · 작품 액자 5 · 캐릭터 작업 자리; 글자·캐릭터 금지)
- 시도: 최대 4 → **≤ 7,200 크레딧**
- 전경 레이어(캐릭터가 뒤로 지나가는 것): 소파 등받이 · 작업대 앞판 · 화분 · 아케이드 옆면 — 생성 그림에서 마스크로 잘라 `public/assets/images/garage2/fg_*.webp` (후처리, 비용 0). 좌표는 `occluders`.
- 연결할 데이터(교체만): `src/data/roomArt.ts` 의 `room-v2` 항목 —
  에셋 경로 · 원본 해상도 · 렌더 크기 · 클릭 영역(objects) · 이동 영역(floor) · 가구 충돌(blocks) · 발바닥 기준점(크루 공통: 프레임 아래 가장자리) · 깊이 순서(occluders.behindAbove) · 애니메이션 타이밍(입장 문틈 그림) · 모바일 크롭 · 대체 이미지(room-v1)
- 검증: `?room=v2&roomdebug=1` 로 그림 위에 클릭 영역·바닥 띠·충돌 상자·대기 지점을 겹쳐 보고 실측 수정 → `npm test`(roomArt 검사: 영역이 그림 안·바닥 띠 위·서로 안 겹침·44px 이상) → 크루 이동 녹화(가구 통과 0·공중 0·묻힘 0)

## C. 임레븐 (해결됨 · 추가 동작만 선택)

정본 시트로 해결. 시트에 없는 동작은 두 가지 길:
1. 코드로(비용 0): 꼬리 흔들기·달리기(걷기 빠르게)·쓰다듬기 반응(앉기 + 말랑 눌림 + 하트)·따라다니기(걷기) — 구현 중
2. 그림 필요(선택): **몸 핥기 · 하품 · 장난감(털실) 놀이** — 시트와 같은 화풍으로 3포즈 한 장, 참고=턴어라운드 시트, 최대 2회 **≤ 3,600 크레딧**. 사용자가 직접 그려 줄 수도 있음.

## D. 별빛 서버 하늘 (선택)

- 출력: `public/assets/images/stars/sky_v2.webp` (3840×2160, 이음매 없는 가로 파노라마 권장) — 별자리 · 부드러운 구름 · 초승달, **후원자 별·이름 없음**(별은 코드가 서버 좌표로 그린다)
- 망원경 테두리: `public/assets/images/stars/scope_ring.webp` (투명 PNG)
- 시도: 하늘 2 + 테두리 1 → **≤ 5,400 크레딧**

## 합계

| 묶음 | 시도 | 크레딧 상한 |
|---|---|---|
| 필수(B 차고 내부) | 4 | **≤ 7,200** |
| + 권장(A 입구 PC·모바일) | 8 | ≤ 14,400 |
| + 선택(C 추가 동작, D 하늘·테두리) | 13 | ≤ 23,400 |

실제 사용량은 호출 전후 계정 사용량 차이로 `assets/brand-v2/art_ledger.jsonl` 에 남는다. 한도를 넘길 호출은 스크립트가 하지 않는다.

## 24일 작업 순서

1. 사용자 한도 확인 → `ART_BUDGET.json` 작성, `PAID_CALLS_LOCKED` 삭제
2. B 생성(1장씩, 결과 보고 다음) → 사용자에게 시안 확인
3. 승인된 그림 → `garage2/` 배치, 전경 레이어 분리
4. `roomArt.ts` room-v2 좌표 실측 → 디버그 겹쳐 보기 → 테스트
5. 입장 연출 문틈 그림·미니홈피 프로필 사진·사진첩 "차고 일상" 교체(경로 한 곳)
6. PC·모바일 녹화 → 사용자 검수 → 승인 후 기본값 전환
