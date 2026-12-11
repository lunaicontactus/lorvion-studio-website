# EUNGARAGE 2.0 — 서버 (Supabase) 준비와 연결

방명록 · 방문자 수 · 별빛 서버 · 관리자 페이지 · 관리자가 올리는 공지/소식/일기/사진 ·
오늘 상태 · 게임 정보 · 캐릭터 대사는 **사이트 전용 새 Supabase 프로젝트** 하나를 씁니다
(LUNAI 프로젝트와 완전히 분리, 2026-11-19 결정).

지금(2026-11-20)은 실제 프로젝트가 **없습니다**. 그 전까지 모든 기능은 이 컴퓨터 안의
**로컬 대역(stand-in)** 으로 완성 · 검증되어 있습니다. 실제 프로젝트를 만들고 연결하는
일은 아래 「주인이 해야 하는 일」에만 있고, 그 전에는 배포된 사이트가 계속
「준비 중 / 연결 전」이라고 정직하게 말합니다 (가짜 숫자 · 가짜 저장 없음).

---

## 0. 실제 프로젝트 (11-26 연결)

| 항목 | 값 |
|---|---|
| 조직 / 요금제 | `eungarage website` (egbksprmowyjnpefyqmw) · **Free** (API 확인) |
| 프로젝트 | `EUNGARAGE` · ref **`lwmtmdciitqyckzzzwat`** · 서울 `ap-northeast-2` · Postgres 17 · ACTIVE_HEALTHY |
| 주소 | `https://lwmtmdciitqyckzzzwat.supabase.co` |
| 마이그레이션 | 3개 적용(11-26): `20261119000001` · `20261120000001` · **`20261126000001_eungarage_extensions_path`**(새로 추가 — 아래) · 기록 `supabase_migrations.schema_migrations` |
| 보안 감사 12 | **11/12 PASS** (실서버) — #11 관리자 0명은 관리자 지정 뒤 PASS |
| 바깥 점검 | **25/25 PASS** (실서버 · 읽기 전용 · legacy anon / publishable 키 둘 다) |
| GitHub Variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`(= publishable 공개 키) 등록. **비밀 키는 어디에도 저장 안 함** |
| CLI | `~/Developer/supabase-cli` (3.4.0, 새로 설치 — LUNAI 폴더의 옛 CLI 바이너리는 서명 손상으로 macOS 가 실행을 막음). 로그인은 키체인 「Supabase CLI」 |

**발견·수정한 실서버 결함:** Supabase 는 pgcrypto 를 `extensions` 스키마에 둔다. 함수들이 `search_path = public` 으로 고정돼 있어 `digest()` 를 못 찾음(방문자 해시·방명록 주인 확인·방문 집계가 42883 오류). 로컬 대역은 pgcrypto 를 public 에 두어 통과했었다 → 대역(`supabase/local/pg.mjs`)을 Supabase 와 같게 바꿔 시험이 이 결함을 잡게 했고(수정 전 실패 확인), 세 번째 마이그레이션이 pgcrypto 를 쓰는 함수만 `search_path = public, extensions` 로 고정(extensions 는 anon 이 쓸 수 없음). 로컬 35/35.

## 1. 무엇이 어디에 있나

| 파일 | 하는 일 |
|---|---|
| `supabase/migrations/20261119000001_eungarage_2_0.sql` | 방명록 · 방문 · 별 · 관리자 · 감사 기록 (이미 적용된 첫 마이그레이션, 고치지 않음) |
| `supabase/migrations/20261120000001_eungarage_2_0_admin_content.sql` | 글(공지 · 소식 · 일기 · 사진), 오늘 상태, 게임 정보, 캐릭터 대사, 신고 검토, 작성자 삭제 요청, 스팸 검사, 별 모양 · 출처 · 위치 · 발급 기록 |
| `supabase/migrations/20261211000001_eungarage_admin_cms.sql` | **12-11 관리자 CMS**: 사진 저장소(`eg-uploads` 비공개 · `eg-photos` 공개 버킷과 정책), `media` · `post_media`(사진 참조 추적, 쓰는 사진은 못 지움), 글의 중요 공지 · 분류 · 휴지통 · 수정 번호(충돌 방지), 대시보드 한 번 호출. 기존 행은 그대로 (추가만) |
| `supabase/test/run.mjs` | 내장 Postgres 17에서 마이그레이션 전체 시험 (`npm run db:test`, 42개 — 보안 감사 SQL · 12-11 사진/휴지통/대시보드 포함) |
| `supabase/local/qa-cms.mjs` | 12-11 관리자 CMS 종단 시험 (사진 여러 장 · 대표 · 순서 · 위치정보 제거 · 공개 전 비공개 · 사진첩/일기장 표시 · 중요 공지 · 휴지통 · 사진 보관함 · 임시 글 보존 · 비관리자 거절 · 휴대폰 카메라 버튼). 버리는 대역에서만 |
| `src/systems/media.ts` · `src/ui/adminPosts.ts` · `src/render/richText.ts` | 사진 올리기(이 기기에서 크기 맞춤 · 메타데이터 제거 · 중복 확인 · 진행 표시 · 공개 버킷 맞추기) · 글쓰기 책상 · 글 표시(굵게/링크/사진만, HTML 없음) |
| `supabase/checks/security_audit.sql` | 운영 프로젝트에서 돌리는 읽기 전용 보안 감사 12개 (아래 「연결 전후 검증」) |
| `supabase/checks/admin_setup.sql` | 관리자 지정 (이메일 한 곳만 바꿔 실행) |
| `supabase/checks/verify-remote.mjs` | URL + anon 키만으로 바깥에서 점검 (로컬/운영 표시, service_role 거부) |
| `supabase/local/qa-xss.mjs` | 방문자·관리자가 쓰는 모든 글칸(방명록·답글·별·공지/소식/일기/사진·기분·게임 정보·크루 대사)에 태그·스크립트를 넣고 보이는 모든 페이지를 열어 **실행 0 · 요소 생성 0 · 글자로 표시**를 확인 (버리는 대역에서만 — 시험 행을 씀) |
| `supabase/local/server.mjs` | 로컬 대역 서버 (`npm run db:local`) |
| `supabase/local/pg.mjs` | Supabase 흉내(역할 · `auth.uid()` · 기본 권한)와 마이그레이션 적용 — 시험과 대역이 같이 씀 |
| `supabase/local/admins.example.json` | 로컬 로그인 계정 목록의 견본 (처음 실행 때 `supabase/.local/admins.json` 으로 복사) |
| `supabase/local/qa-browser.mjs` | 헤드리스 브라우저 종단 시험 (방명록 쓰기 → 승인 → 답글 → 신고 → 삭제 요청 → 삭제, 비관리자 거절) |
| `src/systems/backend.ts` | 브라우저 쪽 RPC · 인증 호출 |
| `src/systems/content.ts` | 다른 페이지가 쓸 지연 로딩 fetcher (`fetchNotices()` 등). 서버가 없거나 실패하면 `[]`/`null` |

### 접근 방식 (보안)

- 모든 테이블은 RLS 켜짐 + 정책 없음 → 브라우저는 테이블을 **직접 읽거나 쓸 수 없음**.
- 사이트는 `SECURITY DEFINER` RPC 함수만 부름. anon(방문자)이 부를 수 있는 함수는 정확히
  15개이고, 시험이 카탈로그 전체를 훑어 이 목록 밖의 함수가 열려 있으면 실패합니다.
- 관리자 함수(`admin_*`)는 모두 첫 줄에서 `require_admin()` → `public.admins` 에 있는
  `auth.uid()` 만 통과. anon과 **로그인했지만 관리자가 아닌 사용자** 둘 다 모든 관리자 함수에서
  거절되는 것을 시험이 실제 호출로 확인합니다. `/admin.html` 주소를 숨기는 것은 보안이 아닙니다.
- 관리자의 모든 변경은 `audit_log` 에 남습니다 (별은 지운 뒤에도 발급 기록이 남음).
- 저장은 평문만. 화면이 출력할 때 escape 합니다 (XSS 시험 포함).
- 방문자 식별은 브라우저가 만든 무작위 id + 비밀 salt 해시만. IP · 쿠키 · 이름 저장 없음.
  (전달 주소 `x-forwarded-for` 는 속도 제한 해시에만 쓰고 저장하지 않음)
- 방문자가 쓰는 모든 동작에 속도 제한: 편지 3통/10분 (주소별 · 브라우저별 각각), 전체 120통/시간,
  신고 10건/시간, 삭제 요청 10건/시간, 새 방문 200명/시간/주소.
- 스팸 검사: 링크 · 맨 도메인 · 메일 주소 · 전화번호 거절, 같은 글자 20번 이상 거절,
  관리자가 정하는 금지 낱말, 같은 문장을 여러 브라우저가 한 시간에 3번째로 올리면 거절.
- **결제 없음.** 별의 `source` 는 `'admin' | 'support'` 이지만 `support` 는
  `support_verify()` 가 항상 false 를 돌려주는 **스텁**이라 서버가 거절합니다(`0A000`).
  후원 정책 · 사업자 · 결제사가 승인되기 전에는 열지 않습니다.

---

## 2. 로컬에서 쓰기 (지금 바로, 주인 작업 없음)

```bash
npm run db:local            # 첫 실행: supabase/.local/ 에 DB 생성 + 마이그레이션 적용
npm run db:local -- --reset # 빈 DB 로 다시 시작
npm run dev:v2              # 다른 터미널: v2 개발 서버 (같은 Wi-Fi 의 폰에서도 열림)
```

- 대역 서버: `http://127.0.0.1:54330` (Postgres 는 54331). 바꾸려면
  `EG_LOCAL_HTTP_PORT`, `EG_LOCAL_PG_PORT`, 데이터 위치는 `EG_LOCAL_DIR`.
- 사이트는 `.env.v2` 의 `VITE_SUPABASE_URL=/__supabase` 로 **개발 서버 자기 주소**를 통해
  대역에 닿습니다 (`vite.config.ts` 의 proxy). 그래서 폰으로 개발 서버를 열어도 그대로 동작.
  대역이 꺼져 있으면 proxy 가 `503 {code:'offline'}` 을 돌려주고 화면은 「서버에 닿지 않았어요」.
- 이 로컬 모드는 **`vite --mode v2` 개발 서버에서만** "서버 연결됨"으로 칩니다.
  어떤 빌드(`npm run build`, `preview:v2` 포함)도 이 분기를 상수 false 로 접어 버리고,
  실제 https Supabase 주소가 있어야만 연결됨으로 봅니다.
- 관리자 로그인: `/admin.html` 에서 `admin@eungarage.local` → 「코드 받기」.
  메일은 보내지 않고, 6자리 코드는 `npm run db:local` 터미널에 찍히고
  `supabase/.local/last-code.txt` 에도 써집니다. 코드는 10분, 5번 틀리면 폐기, 같은 주소는 30초에 한 번.
- 로그인 계정 목록: `supabase/.local/admins.json` (gitignore). `"admin": true` 인 계정만
  `public.admins` 에 들어갑니다. `visitor@eungarage.local` 은 **관리자가 아닌 로그인 사용자**로,
  거절되는지 확인하는 데 씁니다. 목록에 없는 주소는 코드를 받지 못합니다(응답은 같게 해서 누가 등록됐는지 드러내지 않음).
- 시험:
  ```bash
  npm run db:test                                   # SQL 35개 (임시 DB, 54329)
  npx vite --mode v2 --port 4333 --strictPort &     # + npm run db:local -- --reset
  node supabase/local/qa-browser.mjs                # 헤드리스 종단 시험, 결과는 ~/Developer/eungarage-qa/backend
  ```

대역은 Supabase 가 아닙니다: JWT 대신 불투명 토큰, 테이블 REST · Storage · 실제 메일 없음,
`/rest/v1/rpc/*` 와 `/auth/v1/{otp,verify,logout,user}` 만. 오류 모양(`{code, message}`)과
결과 모양(집합 → 배열, 스칼라 → 값, void → null)은 PostgREST 와 같게 맞췄습니다.

---

## 3. 주인이 해야 하는 일 (실제 서버 연결)

아래는 Supabase 계정 · 이메일 · 저장소 설정 권한이 필요해서 **사람이** 해야 합니다.
순서대로 하면 됩니다. 비용: 무료 요금제로 충분 (결제 수단 등록 불필요).

1. **새 프로젝트 만들기** — supabase.com → New project. 이름 예: `eungarage-site`.
   지역은 Seoul(ap-northeast-2). **LUNAI 프로젝트에 넣지 말 것.**
   DB 비밀번호는 비밀번호 관리자에 보관 (사이트 · 저장소 어디에도 넣지 않음).
2. **마이그레이션 적용** — 대시보드 SQL Editor 에서 두 파일을 **이름 순서대로** 각각 통째로 실행:
   1. `supabase/migrations/20261119000001_eungarage_2_0.sql`
   2. `supabase/migrations/20261120000001_eungarage_2_0_admin_content.sql`
   (Supabase CLI 를 쓴다면 `supabase link` 뒤 `supabase db push` 도 같은 결과.)
   적용 확인: SQL Editor 에서 `select public.visit_counts();` → `(0,0)`.
3. **salt 확인** — 첫 마이그레이션이 무작위 32바이트 salt 를 스스로 만듭니다. 할 일 없음.
   새로 만들고 싶을 때만 (예: 유출 의심):
   `update public.site_settings set value = encode(gen_random_bytes(32), 'hex'), updated_at = now() where key = 'hash_salt';`
   — 바꾸면 오늘 방문자 중복 판정과 방문자의 「내가 보낸 편지」 연결이 끊깁니다. 값은 어디에도 복사하지 말 것.
4. **로그인 설정** — Authentication →
   - Providers → Email: 켜기. **Sign-ups 끄기** ("Allow new users to sign up" off). 관리자만 쓰니까.
   - Email Templates → **Magic Link** 템플릿 본문에 `{{ .Token }}` 을 넣기
     (예: `관리자 로그인 코드: {{ .Token }}`). 관리자 페이지는 링크가 아니라 6자리 코드를 입력합니다.
   - (선택) 기본 메일 발송은 시간당 몇 통 제한이 있음. 관리자 로그인 용도로는 충분.
5. **관리자 계정 만들기** — Authentication → Users → Add user → 관리자 이메일 (Auto Confirm).
   그다음 `supabase/checks/admin_setup.sql` 을 SQL Editor 에 붙여 넣고 **맨 위 이메일 한 곳만** 바꿔 실행
   (UUID 복사 불필요 · 두 번 실행해도 안전 · 로그인이 없는 주소면 멈추고 알려 줌 · 끝에 관리자 목록 출력).
6. **사이트에 주소와 anon 키 넣기** — Project Settings → API 에서 Project URL 과 **anon public** 키.
   (**service_role 키는 절대 사이트 · 저장소 · Actions 에 넣지 않음.**)
   GitHub 저장소 → Settings → Secrets and variables → Actions → **Variables** 에
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 등록.
   그리고 `.github/workflows/deploy-pages.yml` 의 `npx vite build` 단계에 env 로 넘겨야 합니다
   (현재 워크플로는 넘기지 않음 — 리드가 배포 승인 때 함께 바꿀 일):
   ```yaml
   - run: npx vite build
     env:
       VITE_SUPABASE_URL: ${{ vars.VITE_SUPABASE_URL }}
       VITE_SUPABASE_ANON_KEY: ${{ vars.VITE_SUPABASE_ANON_KEY }}
   ```
   주의: 그러면 CI 의 e2e 빌드도 "서버 연결됨"이 됩니다. `e2e/preview-v2.spec.ts` 의
   「준비 중」 확인은 서버 없는 빌드를 전제로 하므로, 그 단계는 env 없이 빌드하거나 시험을 나눠야 합니다.
7. **배포 뒤 실제 확인** (사람이 브라우저로):
   방명록 쓰기 → 「관리자 확인 뒤에 보여요」 → `/admin.html` 코드 로그인 → 승인 → 공개 확인 →
   답글이 모모 말풍선 → 신고 → 삭제 요청 → 관리자 삭제. 방문자 수가 숫자로 뜨는지.
   다른 기기(폰)에서 같은 별이 같은 자리에 보이는지.

### 연결 전후 검증 (11-22 준비 완료)

| 순서 | 무엇을 | 어디서 | 통과 기준 |
|---|---|---|---|
| A | `supabase/checks/security_audit.sql` (읽기 전용 12개 점검) | 실제 프로젝트 SQL Editor, 마이그레이션 + 관리자 설정 **뒤** | 12줄 모두 `ok = true`. 하나라도 false 면 사이트 연결 중지 |
| B | `node supabase/checks/verify-remote.mjs <Project URL> <anon key> --out report.json` | 아무 컴퓨터(바깥에서 사이트처럼 접근) | 전부 PASS. **service_role 키를 넣으면 실행을 거부**하고 키 교체를 안내 |
| C | 같은 명령 + `--write` | 〃 | 방문자 편지 1통(「[verify-remote]」)이 **비공개 대기**로 들어감 → `/admin.html` 에서 삭제 |
| D | 7번 사람 확인(방명록 → 승인 → 답글 → 신고 → 삭제, 방문자 수, 폰에서 같은 별) | 배포 사이트, 사람 | 전부 확인 |

A 의 12개: 모든 테이블 RLS · 정책 0개 · anon/로그인 사용자 테이블 직접 권한 0 · anon 실행 함수 정확히 15개 ·
관리자 함수 30개 이상 + anon 차단 · SECURITY DEFINER 함수 search_path 고정 · salt 64자 + 사이트에서 못 읽음 ·
방명록 승인제 켜짐 · 유료 별(support) 스텁 거절 · 관리자 1명 이상 · 관리자가 실제 auth 사용자.

**결과는 장소를 붙여 기록합니다.** 지금까지의 결과는 전부 **로컬**입니다:

| 검증 | 로컬 대역 / 내장 Postgres (11-22) | 운영(Supabase) |
|---|---|---|
| SQL 시험 `npm run db:test` | 35/35 (A 감사 포함, 테이블을 일부러 열면 A 가 잡는 것까지 확인) | 해당 없음 |
| A 보안 감사 | 12/12 ok (내장 Postgres) | **미실행 — 프로젝트 없음** |
| B 바깥 점검 | 25/25 (`--write` 27/27). 주의: 대역은 테이블 REST 자체가 없어 「테이블 직접 읽기 불가」는 운영에서만 의미 있음 | **미실행** |
| 헤드리스 종단(방명록·별·방문·관리자, 두 브라우저) | 11/11 · 11/11 (11-21) | **미실행** |
| XSS (모든 글칸 → 모든 페이지, `qa-xss.mjs`) | 11/11 (11-22) · `javascript:` 링크·마크업 태그 서버 거절 · 방명록 10분 3통 제한 작동 | **미실행** — 운영 데이터가 아닌 별도 시험 프로젝트에서 |
| D 사람 확인 | — | **미실행** |

### 배포 승인 때 함께 바꿀 것 — **11-26 적용** (deploy 가 `verify-v2` 의 `dist-v2-live` 를 배포, Variables 없으면 main 에서 실패). 운영은 [OPERATIONS_2_0.md](OPERATIONS_2_0.md)

(아래는 11-22 계획 원문)

`.github/workflows/deploy-pages.yml` 은 지금 **운영 모드(옛 사이트) 빌드** `npx vite build` 를 검사하고 그대로 배포합니다. 2.0 공개 = 아래를 한 번에:

1. 빌드를 2.0 으로: `npx vite build --mode v2` (또는 2.0 을 기본값으로 바꾸는 커밋) — 최종 디자인 승인 뒤
2. 그 빌드 단계에 `env: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY` (Actions **Variables**, Secrets 아님 — anon 키는 공개용)
3. e2e 를 둘로: 「서버 없음 = 준비 중」 시험은 env 없는 빌드로, 서버 연결 시험은 연결된 빌드로
4. 배포 뒤 확인: `node supabase/checks/verify-remote.mjs <URL> <anon> --out report.json` (사람이 한 번, 결과 보관)
5. LUNAI 지원·개인정보·계정 삭제 주소가 그대로인지 `scripts/check-frozen.sh` 가 이미 확인 (유지)

### 하지 않는 것 (승인 전)

- 후원 · 결제 연결, `support_verify()` 실구현.
- Storage 업로드 (사진은 지금 사이트에 이미 있는 `/assets/...` 경로나 https 주소만).
- service_role 키 사용, 서버 쪽 Edge Function.

---

## 4. RPC 목록

방문자(anon, authenticated 공통):
`guestbook_list`, `guestbook_submit`, `guestbook_report`, `guestbook_mine`, `guestbook_delete_request`,
`visit_counts`, `visit_hit`, `stars_list`, `star_find`, `star_report`,
`posts_list(p_kind)` (kind: notice · update · diary · photo, 공개된 것만), `status_current`,
`game_overrides_list`, `character_lines_list`, `clean_text`.

관리자(authenticated + `admins`):
`is_admin`, `admin_guestbook`, `admin_guestbook_set`, `admin_guestbook_reply`, `admin_guestbook_delete`,
`admin_reports`, `admin_report_resolve` (dismiss · hide · delete), `admin_setting` (guestbook_moderation · spam_words),
`admin_settings`, `admin_visits`, `admin_star_issue`, `admin_star_update`, `admin_star_style`, `admin_star_move`,
`admin_star_delete`, `admin_stars`, `admin_star_history`, `admin_audit`,
`admin_posts`, `admin_post_save`, `admin_post_status`, `admin_post_delete`,
`admin_status_set`, `admin_status_history`, `admin_status_visibility`,
`admin_game_overrides`, `admin_game_override_save`, `admin_game_override_publish`, `admin_game_override_delete`,
`admin_character_lines`, `admin_character_line_save`, `admin_character_line_status`, `admin_character_line_delete`.

### 다른 페이지에서 쓰기 (`src/systems/content.ts`)

```ts
const { fetchNotices, fetchStatus, pick } = await import('@/systems/content')
const notices = await fetchNotices()      // [] 이면 페이지의 정적 데이터 그대로
const status = await fetchStatus()        // null 이면 src/data/status.ts
```
전부 throw 하지 않고, 공개된 행만, 평문입니다 (출력할 때 `esc`).
