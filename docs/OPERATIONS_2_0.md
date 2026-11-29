# EUNGARAGE 2.0 운영 매뉴얼

작성 2026-11-26, 고침 2026-11-28(한눈에 보기 · 실서버 검증 · 작품 네 개 · 롤백 기준점). 배포 규칙·롤백 원칙은 [OPERATIONS.md](OPERATIONS.md), 서버 구조는 [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

## 1. 어디서 무엇이 도나

| 무엇 | 어디 |
|---|---|
| 사이트 | GitHub Pages, `eungarage.com`. `main` 에 merge → `verify` + `verify-v2` 통과 → `dist-v2-live` 빌드가 그대로 배포 |
| 서버 | Supabase 프로젝트 `lwmtmdciitqyckzzzwat` (EUNGARAGE, 서울 ap-northeast-2, **Free**) |
| 사이트가 쓰는 키 | publishable(공개용) 키 하나. GitHub repository **Variables** `VITE_SUPABASE_URL` · `VITE_SUPABASE_ANON_KEY` |
| 서버 키 (secret / service_role) | 사이트·저장소·CI 어디에도 없음. 배포 빌드마다 `scripts/secret-scan.mjs` 가 확인 |
| 관리 페이지 | `https://eungarage.com/admin.html` (메뉴에 없음, 검색 제외) |

Free 프로젝트는 **일주일 동안 요청이 없으면 일시 정지**될 수 있어요. 방문이 있으면 괜찮고, 정지되면 Supabase 대시보드에서 「Restore」 한 번이면 데이터 그대로 돌아와요.

## 2. 처음 한 번: 관리자 등록

관리자는 서버의 `admins` 표에 있는 이메일만. 가입은 꺼져 있어요(`disable_signup`), 아무나 계정을 만들 수 없어요.

1. Supabase 대시보드 → EUNGARAGE → **SQL Editor**
2. [`supabase/checks/admin_setup.sql`](../supabase/checks/admin_setup.sql) 내용을 붙여 넣고, 안의 이메일 자리를 **본인 이메일**로 바꿔 실행
3. 확인: `supabase/checks/security_audit.sql` 실행 → 12/12 PASS (관리자가 생기면 #11 도 통과)

## 3. 로그인

`https://eungarage.com/admin.html` → 관리자 이메일(eungarage@gmail.com) 입력 → **로그인 메일 받기** → 메일의 **Sign in** 버튼을 누르면 관리자 페이지가 바로 열려요(11-29부터 링크 하나로만 로그인, 숫자 코드 없음).

- 링크는 **10분 동안, 한 번만** 쓸 수 있어요. 늦거나 이미 쓴 링크면 「로그인 링크가 맞지 않거나 시간이 지났어요. 다시 받아 주세요.」가 떠요 → 다시 받기.
- 메일이 안 오면 1분 뒤 「로그인 메일 다시 받기」. 관리자 이메일이 아니면 「이 이메일로는 로그인할 수 없어요…」.
- 로그인은 **그 탭에서만** 유지돼요. 새로고침해도 유지되고, 탭을 닫거나 「로그아웃」을 누르면 끝나요.
- 로그인 메일은 Gmail SMTP(eungarage@gmail.com)로 나가요. Google 앱 비밀번호를 바꾸면 Supabase → Authentication → SMTP Settings 의 Password 도 같이 바꿔야 해요.

- 로그인 메일은 Supabase 기본 메일러라 **프로젝트 전체에서 한 시간에 2통**만 보내요(`rate_limit_email_sent: 2`, 11-28 확인). 세 번째부터는 「로그인 메일은 한 시간에 2통까지만…」이라고 떠요.
  - 그래서 **메일을 받으면 바로(10분 안에) 링크를 누르세요.** 늦으면 한 시간쯤 기다려야 다시 보낼 수 있어요.
  - 안 오면 스팸함을 먼저 보세요(다시 보내면 한 통을 더 써요).
  - 이 한도를 없애려면 Supabase → Authentication → SMTP Settings 에 자체 메일 서버(SMTP)를 연결해야 해요(계정·비밀번호가 필요해서 직접 하셔야 해요).
- 허용된 돌아올 주소: `https://eungarage.com/admin.html`, `http://localhost:4321/admin.html`. 도메인을 바꾸면 Supabase → Authentication → URL Configuration 도 같이.

## 4. 평소 할 일

로그인하면 맨 위에 **한눈에 보기** 줄이 있어요. 누르면 그 메뉴로 바로 가요.

| 칸 | 뜻 |
|---|---|
| 승인 기다리는 방명록 | 0이 아니면 분홍 테두리. 방명록 → 「승인 대기」에서 공개/숨기기 |
| 처리 안 한 신고 | 0이 아니면 분홍 테두리. 신고 → 「문제 없음」 또는 「숨기기」 |
| 오늘 · 전체 방문 | 서버 숫자 그대로(한 브라우저 하루 한 번) |
| 밤하늘의 별 | 발급된 별 수 |

권장 순서: 한눈에 보기 → 신고 → 방명록 승인 → (필요할 때) 공지·소식 → 운영 기록으로 확인.

| 메뉴 | 하는 일 |
|---|---|
| 방명록 | 새 편지는 **승인 전엔 안 보여요**. 「공개」/「숨기기」/「삭제」, 모모 답글(비우고 저장하면 답글 삭제). 「새 글을 승인 없이 바로 공개」는 기본 꺼짐 |
| 신고 | 방명록·별 신고 목록. 「문제 없음 (되돌리기)」 또는 숨기기 |
| 막을 낱말 | 쉼표로. 들어간 편지는 자동 대기 |
| 공지 · 소식 · 일기 · 사진 | 새 글은 **초안**. 「공개」를 눌러야 사이트에 보여요. 「맨 위에 고정」. 사진은 사이트에 이미 있는 `/assets/…` 경로나 https 주소만(업로드 기능 없음) |
| 게임 정보 | 비운 칸은 사이트 기록 그대로(2.0 의 네 작품은 `src/data/projects2.ts`, LUMIORA·RUBATO 는 `src/data/projects.ts`). 저장 뒤 「공개하기」 |
| 상태 한 줄 | 홈 「TODAY IS..」 문구 |
| 크루 대사 | 초안 → 공개 |
| 별 | 별빛 서버의 별 숨기기/공개, **별 발급**(관리자가 직접). 후원 결제는 연결돼 있지 않아요 — 결제 정책이 정해지기 전에는 켜지 않아요 |
| 방문 | 서버에 기록된 숫자 그대로. 한 브라우저 하루 한 번 |

모든 관리 동작은 `audit_log` 에 남아요.

## 5. 소리

- 방문자가 처음 누르기 전에는 아무 소리도 안 나요(자동 재생 없음).
- 설정 페이지: 소리 켜기/끄기 + **배경음악**·**효과음** 크기 따로(0–100, 0 = 꺼짐). 이 브라우저에 저장.
- 파일 목록과 쓰이는 곳: `src/data/audioRoles.ts`. 11-26 새 효과음 29개 + 밤 공기 1개는 ElevenLabs Sound Effects 로 제작(`scripts/sfx_gen.mjs`, 기록 `assets/sfx-src/sound_ledger.jsonl`, 원본 PCM 은 `~/Developer/eungarage-backups/sfx-src-1126/`).

## 6. 백업과 복구

Free 플랜은 내려받을 수 있는 자동 백업이 없어요. 그래서:

```bash
node supabase/checks/backup.mjs
```

- 읽기만 해요(SELECT). `~/Developer/eungarage-backups/db-<날짜>/<표>.json` 로 저장.
- Supabase CLI 로그인(키체인의 「Supabase CLI」)이 필요해요. CLI: `~/Developer/supabase-cli/node_modules/.bin/supabase login`.
- 권장: 방명록이 쌓이기 시작하면 **주 1회**, 그리고 큰 변경 전.
- 백업에는 방문자 해시용 비밀값(`site_settings.hash_salt`)과 방명록 원문이 들어 있어요. **저장소·클라우드 공유 폴더에 올리지 마세요.**

복구(프로젝트를 잃었을 때):
1. 새 프로젝트(서울)에 `supabase/migrations/*.sql` 을 순서대로 적용
2. JSON 행을 표마다 다시 넣기(`admins` → 나머지, `audit_log` 는 선택)
3. 새 URL·publishable 키로 GitHub Variables 교체 → `main` 재배포
4. `node supabase/checks/verify-remote.mjs <URL> <publishable 키>` 25/25 확인

## 7. 사이트 되돌리기 (롤백)

2.0 이 문제면 2.0 merge commit 을 revert 하는 PR 을 만들어 merge 해요(OPERATIONS.md §3). 그러면 `main` 이 1.x 상태로 돌아가고, 그 시점의 workflow 가 1.x `dist` 를 다시 배포해요. 서버 데이터는 그대로 남아요.

기준점: tag **`prod-before-2.0-1127`** (= 2.0 배포 직전의 공개 `main`, `a0beae3`). 그보다 예전은 `prod-2026-10-12-final`. 2.0 배포 뒤 새 tag 는 OPERATIONS.md §1 표.

## 8. 하지 않는 것 (승인 전)

- 후원 결제 연결, `support_verify()` 실구현
- 사진 업로드(Storage)
- 서버 키(secret / service_role)를 쓰는 기능, Edge Function
- 가짜 방문자 글·가짜 후원자·꾸민 방문 수

## 9. 실서버 점검 (11-28 추가)

- 관리자·방문자 기능 전체(26항목)를 **실서버에서 돌리고 통째로 되돌리는** 점검: `node supabase/checks/remote-sql.mjs supabase/checks/admin_check.sql`
  - 결과는 오류 문구 `QA_RESULT {...}` 로 돌아와요(일부러 오류를 내서 되돌리는 방식). 모든 값이 `true` 면 통과.
  - 실제 표에 아무것도 남지 않아요. 점검 뒤 `select count(*)` 로 확인한 행 수가 점검 전과 같아야 해요.
  - Supabase CLI 로그인(키체인)이 필요하고, EUNGARAGE 프로젝트(`lwmtmdciitqyckzzzwat`) 말고는 거부해요.
