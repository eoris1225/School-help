# 이어받기 메모 (HANDOFF)

다른 계정·세션이 이어받을 때 이 파일부터 읽어요. 작업 단위마다 갱신해요.
마지막 갱신: 2026-12-22 07:40 KST

## 지금 상태
- 앱 이름: **뭐래 (Mworae)**. 단일 `index.html` PWA + `sw.js` + Vercel 함수 `api/`.
- 배포 주소: https://school-help-mauve.vercel.app (Vercel 프로젝트는 사용자가 유료로 올려서 하루 배포 100번 한도가 풀렸어요).
- 브랜치: `claude/vigilant-faraday-tpz65z` (기본 브랜치이자 Vercel 프로덕션). 여기서 작업하고 바로 푸시해요.
  - 푸시: `git -c push.negotiate=true push -q origin HEAD:claude/vigilant-faraday-tpz65z`
  - 배포 확인: `gh api repos/eoris1225/School-help/commits/<sha>/statuses --jq '.[0].state'`
- 판 번호: `sw.js` 의 `VERSION` (지금 `sudo-v124`). 올릴 때마다 바꿔요. 안 바꾸면 폰에 옛 화면이 남아요.
- 다른 계정 세션 브랜치 `claude/nice-einstein-hz0xpq`: 아직 원격에 없음. 아이콘과 UI 는 그쪽이 더 낫다고 사용자가 판단 → 푸시되면 화면별로 비교해서 나은 쪽을 고르기로 함 (우리 쪽 로직·번역·받아쓰기는 유지).

## 처음 쓰는 사람 테스트 브랜치 `claude/first-user-fixes` (2026-12-21 23:35 KST)
- 기본 브랜치에서 갈라서 v106 으로 올림. 기본 브랜치에 합치지 않았고 프로덕션 배포도 안 함 (사용자가 합칠지 정해요).
- 고친 것: 뒤로 가기(앱 안에서 처리), 수업 중 새로 고침 대비(`sudo.draft` 에 몇 초마다 적고 다음에 열 때 노트로), 마이크 막힘 안내+다시 듣기 버튼, 첫 설정 안내 글, 번역 끄기 버튼·언어 바꾼 뒤 다시 그리기, 설정에서 빈 이름 막기, 로그아웃 때 노트 남길지 묻기.
- 화면 글자를 UIS·UIEN 끝에 덧붙임 (지금 252개).
- 노트 지우기(노트 화면 맨 아래, 계정이면 서버에서도), 시연 노트는 하나만 남김, "오늘 꼭 나올 낱말"은 진짜 수업이 끝나면 비움.
- 시연 노트는 "예시" 표시를 달고 지난 수업 맨 아래에 하나만 둬요(예전에 쌓인 것도 앱을 열 때 정리). 안 푼 빈칸 수·복습 권하기에서는 빼요.
- 회색 칸 위 작은 글자는 --sub2 (모든 글자색·배경색 짝 4.5:1 이상). 쉬운 말 창은 낱말을 누르기 전 빈 칸이 없어요. 글자 272개.
- 디테일 점검(/mnt/project-files/mworae/detail-audit.md 1~3차) 반영: 개인정보 문장(로그인 여부), 로그인 옛 이메일 문구, 번역 괄호는 한글 원어만(api TR_SYS), 화면 글자 번역은 새 글자만 받음(uiMap·loadUI), 체크인 남은 빈칸 수·풀기는 빈칸으로, AI 정리 지운 줄 되돌리기, # 낱말 칩 누르면 뜻, 길이 'N분', 시연 과목 '사회'+예시 딱지, 자막 크기 이름(32=보통), 창 aria-labelledby·inert·맨 위부터, 알림 polite(이름만 alert), 설정 고른 칸 연한 초록, 할 일 머리말 줄 알림 아낌, 정리 요청에 수업 중 잡은 시험·할 일(marks) 같이 보냄, 힌트가 정답 말하면 뺌, 낱말 카드 뒷면 낱말·버튼 자리 고정, O·X 이름·풀이 한 줄, 가입 비밀번호 보기·잊으면 못 찾는다는 안내, 400px 아래 위 막대 줄임, 글 파일에 AI 정리, 날짜 '12월 21일 (월)', 규칙 밖 숫자.
- 안 한 것: 빈칸/문제 이름 통일(30), 숨은 파일 입력(55, 사진 찍기 깨질까 봐), 닉네임 칸 40자(예전 이메일 계정 때문), 360px 실제 폰 확인.
- 보안·비용 (mworae/toss-security-audit.md B): 횟수 제한은 주소 뒤 ?글자 를 빼고 세요. 로그인하면 요청에 Supabase 토큰이 가고 서버가 확인해서 사용자마다 하루 한도(DB 함수 `bump_usage`, supabase/schema.sql 끝. 아직 DB 에 안 넣었으면 서버 메모리로 세요), 로그인 없이는 IP 마다 하루 한도(서버 메모리라 완전하진 않음). 한도는 api/_lib.js 의 DAILY. Deepgram 연결은 30분마다 새 토큰으로 다시 이어요. 가입은 닉네임만('@' 막음). Supabase·Gemini SDK 는 CDN 대신 assets/vendor 번들(scripts/make-vendor.sh). Gemini·Deepgram·CLOVA 콘솔 결제 한도는 직접 걸어야 해요.
- 검사: 이 환경은 브라우저를 못 받아서 `scripts/check.mjs` 를 못 돌렸어요. 합치기 전에 꼭 돌려요.
- `claude/nice-einstein-hz0xpq` 가 오면 화면별로 비교해서 합쳐요 (나은 쪽 유지).
- 로그인: 이메일 대신 닉네임(한글·영어·숫자 2~12자) + 비밀번호(6자 이상). 닉네임 → UTF-8 → base32 → `n…@nick.school-help-mauve.vercel.app` 로 바꿔 Supabase 에 넘겨요 (`nickMail`). 이 도메인 이름은 바꾸면 안 돼요 (바꾸면 기존 계정이 로그인 못 해요). Supabase 는 새 프로젝트 mworae (School-escape 에서 옮김), Confirm email 꺼짐.
- 가입할 때 이 기기에 노트·설정이 있으면 "가져오기 / 지우고 새로 시작"을 한 번 물어요 (`askCarry`, `SB.carry`). 로그인할 때도 이 기기에 노트가 있으면 이 계정으로 가져올지 물어요.

## 발표용 숨은 기능 (2026-12-22 새벽, v119~v124)
- 버튼 없음. 주소로만 켜고 기기에 기억해요.
- `?pres=1` 발표 모드 (`?pres=off` 끄기): `assets/pres-script.txt` (T: 선생님 · P: 발표자 · C: 잡담) 와 글자 62% 이상 같으면 대본 문장으로 적어요. 한 문장이 두 조각으로 오면 하나로. 발표자 줄은 중요한 말·이름·AI 정리(teach)에서 빠져요. 1분 시연은 대본 T·C 줄(광합성)로, 과목 '과학'. 대본이 바뀌면 이 txt 만 고쳐요.
- `?cast=코드` (`?cast=off`) 보내기 / `?mirror=코드` 보기: Supabase Realtime 방송(+같은 브라우저면 BroadcastChannel)으로 화면 HTML 을 0.2초 묶음·3초마다 다시 보냄. 보기 쪽은 누를 수 없고 이름 깜빡임만 따라 해요. 검사: `?dev&mirror=x&mirrortest` (화면 밖 틀에서 1분 시연을 보내요). `?autodemo` 는 1분 시연 바로 시작.
- 발표 문서: /mnt/project-files/presentation/ (demo-scenario.md, qa.md, slide-fixes.md, 원본 PDF 2개).
- 엔진 비교(50초 강의 녹음 1개): Gemini 거의 그대로·연결 0.6초 / CLOVA 약 30% 누락·잘게 끊김·첫 자막 7초. CLOVA 총 사용 약 62초.
- 함께 고친 것: 이어진 두 시험 줄은 중요한 말 하나로, AI 정리의 '시험에 나온다고 한 것'에 할 일을 넣지 않음, 칩에서 '스스·이용' 같은 말 뺌.
- 사용자 결정 대기: 얼굴 아이콘(UI 브랜치 커밋 b779dac·c39d805, 기본 브랜치는 make-brand.py 로고를 골라 make-icon.py 를 뺐음), 발표 모드 쓸지, Supabase 로그인 실제 시험(계정 만들기는 사용자 몫).

## 결정 사항 (바꾸려면 사용자에게 먼저 물어요)
- 받아쓰기 기본은 **Gemini** (`gemini-transcribe-live-1`). 글자가 12초 넘게 안 오면 **Deepgram 으로만** 자동 전환하고 놓친 15초를 다시 보내요.
- **CLOVA 는 설정에서 직접 고를 때만**. 사용자가 받은 크레딧(10만 원, Basic)으로 쓰는 거라 **요금이 나오면 안 돼요**. 서버 상한 `CLOVA_DAILY_SEC`(기본 1800초/일), `CLOVA_PIECE_SEC`(기본 15초/조각). 시험은 짧은 녹음 한두 번만.
- Gemini 하루 무료 한도는 태평양 자정(한국 17:00)에 풀려요. 시연용으로 아껴요: 화면 다듬기는 1분 시연(demo)·Deepgram 으로 확인.
- 테스트 녹음·받아쓴 글·학생(다른 사람) 말소리는 **레포에 커밋 금지**. 필요하면 합성 예시만.
- 디자인 수치는 출처 있는 것만 쓰고 출처는 `DESIGN.md` 에만 적어요 (화면에는 안 적어요). 유니브 HTML/CSS/에셋 복사 금지.
- 낱말 도우미는 뜻만 설명하고 학습지 빈칸 답을 채워 주지 않아요. 퀴즈 답은 학생이 먼저 풀어 본 뒤에만.
- 키는 Vercel 에만. 채팅·코드에 키 값을 적지 않아요.
- 배포·프로덕션 설정(vercel.json 등)은 사용자 허락 없이 바꾸지 않아요.

## 환경 변수 이름 (값은 Vercel 에만)
`GEMINI_API_KEY`, `GEMINI_API_KEY_2` … `GEMINI_API_KEY_9`, `DEEPGRAM_API_KEY`(Member 권한 키),
`CLOVA_SPEECH_INVOKE_URL`, `CLOVA_SPEECH_SECRET_KEY`, `CLOVA_DAILY_SEC`(선택), `CLOVA_PIECE_SEC`(선택),
`ALLOWED_ORIGINS`(선택), `GEMINI_TEXT_MODEL`(선택), `GEMINI_LIVE_API_VERSION`(선택),
`SUPABASE_URL`, `SUPABASE_ANON_KEY` (로그인, README 참고).
- 2026-12-21 23:05 확인: Gemini 키 6개 모두 살아 있음, Deepgram 연결됨, CLOVA 키 들어옴.

## 개발용 도구
- `?dev`: 탭 제목에 엔진·보낸 초·받은 수·연결 수·오류. 설정(톱니)에 Deepgram/Gemini 키 확인/CLOVA 상태.
- `?dev` 시작 화면에 "마이크 대신 녹음 파일" 칸 (16kHz WAV 바로 읽음). 고른 녹음은 브라우저 IndexedDB 에 남아요 → `?dev&noaudio` 로 지워요.
- `?nosplash`, `?speed=3`(시연 빠르게), `?dev&board`(기울어진 칠판 그림).
- 검사: `node --check api/*.js`, UIS·UIEN 배열 길이 같은지 (한국어 화면 글자와 영어 번역, 끝에만 덧붙여요).

## 끝난 것 (최근)
- v98–v101: Gemini 무응답 → Deepgram 자동 전환+다시 보내기, CLOVA 엔진·서버 상한, 짧은 수업 엉뚱한 키워드 칩 제거.
- v102: 설정 DEV "키 확인" (`GET /api/ai?keys=1`, 키마다 1토큰 한 번, 10분 기억).
- v103: 수업 중 설정은 자막 크기·밝기·번역 먼저. 시연 끝나면 초록 버튼이 끝내기로, 시간 멈춤, "시연 끝". 방금 1분·중요한 말 시트 번역.
- v104: 노트 정리가 한국어로 먼저 나올 때 "내 언어로 옮기고 있어요" 표시. 시연 길이 고정.
- v105: CLOVA 요청의 params 를 글자 칸으로 (파일 칸으로 보내서 `400 Invalid params` 났음). **아직 실제 확인 전.**

## 남은 할 일 (순서대로)
1. CLOVA 비교: v105 배포 뒤 50초 녹음 한 구간을 CLOVA·Gemini·(Deepgram) 으로 한 번씩. 정확도·지연·줄 잇기 비교, 시연 기본 추천. CLOVA 쓴 총 초도 보고. 녹음 조각은 `/mnt/project-files/cmp-tmp/` (레포 밖), 끝나면 지워요.
2. 수업 중 화면·설정 다듬기 계속.
3. 정리·문제 품질 다듬기.
4. 로그인부터 복습까지 전체 시연 점검 (패드 1180×820 기준).
5. `claude/nice-einstein-hz0xpq` 푸시되면 화면별 비교.

## 알려진 문제
- 잡담+시험 한 줄("쌤도 돈가스 좋아하는데 아 맞다 이번 시험 범위는…")이 중요한 말에 통째로 남아요 (AI 정리에서는 깔끔하게 나옴).
- 고친 줄(문맥 고침) 번역이 "aging population (고령화) society" 처럼 긴 용어를 덜 잡을 때가 있어요.
- 과목 이름(통합사회 등)은 번역 안 됨. 일부 aria-label 은 한국어로만.
- 수업 밖에서 번역 언어를 바꾸면 열린 설정 시트 글자는 닫았다 열어야 바뀌어요.

## 일정
- 작업 마감 2026-12-22 13:00 KST, 대회(심사) 14:00 KST.

### AI 한도 (2026-12-22)
- 하루 사용 한도(사용자·IP)는 기본으로 꺼져 있어요. Vercel 환경 변수 `DAILY_LIMITS=on` 일 때만 켜져요 (시연·발표 때 막히지 않게).
- Gemini 키는 `GEMINI_API_KEY`, `GEMINI_API_KEY_2`…`_9` 를 돌아가며 써요. 한 키가 막히면 다음 키로, 모든 키가 1분 한도면 2초 쉬고 한 번 더.
- 제공사가 '하루 한도'로 막은 키는 30분 동안 뒤로 미뤄요. 화면의 '오늘 AI 사용량을 다 썼어요'는 모든 키가 하루 한도일 때만 떠요.
- 키 상태는 `/api/ai?keys=1` 에서 개수만 볼 수 있어요 (전체·ok·quota·other). 키마다 상태나 값은 안 나와요.
