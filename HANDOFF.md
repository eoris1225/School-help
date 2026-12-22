# 이어받기 메모 (HANDOFF)

다른 계정·세션이 이어받을 때 이 파일부터 읽어요. 작업 단위마다 갱신해요.
마지막 갱신: 2026-12-22 10:40 KST

## 지금 상태
- 앱 이름: **뭐래 (Mworae)**. 단일 `index.html` PWA + `sw.js` + Vercel 함수 `api/`.
- 배포 주소: https://school-help-mauve.vercel.app (Vercel 프로젝트는 사용자가 유료로 올려서 하루 배포 100번 한도가 풀렸어요).
- 브랜치: `claude/vigilant-faraday-tpz65z` (기본 브랜치이자 Vercel 프로덕션). 여기서 작업하고 바로 푸시해요.
  - 푸시: `git -c push.negotiate=true push -q origin HEAD:claude/vigilant-faraday-tpz65z`
  - 배포 확인: `gh api repos/eoris1225/School-help/commits/<sha>/statuses --jq '.[0].state'`
- 판 번호: `sw.js` 의 `VERSION` (지금 `sudo-v165`). 올릴 때마다 바꿔요. 안 바꾸면 폰에 옛 화면이 남아요.
- v164: 로딩 화면은 v162 눈썹(두 번 으쓱)으로 되돌림. 얼굴만 scripts/fill-splash-brow-gaps.py 로 지운 눈썹 자리(왼쪽 머리 윤곽, 오른쪽 눈 위)를 평평하게 메움. 눈 픽셀은 안 바뀜.
- v165: 처음 설정 1번(말)은 로그인 화면에서 언어를 골랐으면(sessionStorage sudo.langPicked) 건너뛰고, 아니면 '이 언어로 쓸까요?' 확인만(맞아요 / 다른 언어 → 목록). 진행 막대는 보이는 단계만 셈. OBK/OBT 72개.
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

## 발표용 숨은 기능 (2026-12-22 새벽, v119~v126)
- 버튼 없음. 주소로만 켜고 기기에 기억해요.
- `?pres=1` 발표 모드 (`?pres=off` 끄기): `assets/pres-script.txt` (T: 선생님 · P: 발표자 · C: 잡담) 와 글자 62% 이상 같으면 대본 문장으로 적어요. 한 문장이 두 조각으로 오면 하나로. 발표자 줄은 중요한 말·이름·AI 정리(teach)에서 빠져요. 1분 시연은 대본 T·C 줄(광합성)로, 과목 '과학'. 대본이 바뀌면 이 txt 만 고쳐요.
- `?cast=코드` (`?cast=off`) 보내기 / `?mirror=코드` 보기: Supabase Realtime 방송(+같은 브라우저면 BroadcastChannel)으로 화면 HTML 을 0.2초 묶음·3초마다 다시 보냄. 보기 쪽은 누를 수 없고 이름 깜빡임만 따라 해요. v125부터 보기 창은 보내는 기기 화면 크기(vw·vh)의 틀(`?mirror=코드&mframe`)을 만들어 노트북·프로젝터에 맞게 키우고 남는 곳은 검게 둬요(패드와 같은 배치, 큰 글자). `&fit=0` 이면 틀 없이 그려요. 검사: `?dev&mirror=x&mirrortest` (화면 밖 틀에서 1분 시연을 보내요). `?autodemo` 는 1분 시연 바로 시작.
- 발표 문서: /mnt/project-files/presentation/ (demo-scenario.md, qa.md, slide-fixes.md, 원본 PDF 2개).
- 엔진 비교(50초 강의 녹음 1개): Gemini 거의 그대로·연결 0.6초 / CLOVA 약 30% 누락·잘게 끊김·첫 자막 7초. CLOVA 총 사용 약 62초.
- 함께 고친 것: 이어진 두 시험 줄은 중요한 말 하나로, AI 정리의 '시험에 나온다고 한 것'에 할 일을 넣지 않음, 칩에서 '스스·이용' 같은 말 뺌.
- 아이콘: 사용자가 지금 로고를 그대로 두기로 했어요(12-22 아침). UI 브랜치의 얼굴 아이콘 커밋(b779dac·c39d805)은 합치지 않아요.
- v150~v163 (12-22 오전, 발표 구조 바꿈):
  - **노트북 중심**: `발표화면` 로그인 = 노트북이 앱 전체(마이크·조작·비상 버튼, `sudo.camrecv=뭐래발표`+`sudo.stage`), `발표패드` 로그인 = 패드는 카메라만 보내는 화면(`sudo.camsend`). 코드: `CAMLINK` IIFE(채널 `mworae-cam-<code>`, WebRTC 'rtc' 이벤트 + JPEG 'cam' 이벤트 가로 960 품질 0.6). 노트북은 받은 영상을 캔버스 하나에 그려 `captureStream(30)`으로 내주고, `toggleCam` 은 그 트랙을 clone 해서 씀. 검사: `?dev&nostore&camrecv=x&camtest&nobc`(숨은 틀에 가짜 칠판 `fakecam` 패드). 서버 경유 1초 9장, 노트북 수업 화면 카메라·찍기 확인. 옛 미러링은 예비(`?camsend=off&cast=` / `?camrecv=off&mirror=`).
  - **언어**: 로그인 화면 맨 위 영어 버튼 'Not Korean? Choose your language'(`#btnLoginLang` → `openLang`, 로그인 중이면 영어 머리말). 로그인·가입·오류·처음 설정·과목 묶음 글자는 `OBK`/`OBT`(9개 언어, 앱에 들어 있음, `obT` 가 Lt/L 보다 먼저). 나머지 화면 글자(UIS)는 AI로 받아 기기에 저장(`loadUI`, v156부터 덩이를 동시에 보냄). `?dev&uicheck` 로 언어별 받은 수 확인(전부 291~292/292). 처음 설정 1번은 고르면 글자만 바뀌고 '다음'으로 넘어감(v153).
  - **로고**: 생각하는 얼굴(Fluent 이모지, UI 브랜치 b779dac 그림)로 아이콘·파비콘. 시작 화면은 `assets/brand/splash-face.png`(눈썹 지운 얼굴) + `splash-brow-l/r.png` 를 따로 움직여요(`scripts/make-splash-brows.py`, opencv 필요). `?splash` 로 미리 보기. 미리보기 GIF: /mnt/project-files/presentation/splash-preview.gif
  - **PWA**: manifest 에서 옛 svg 아이콘 빼고 `display_override: fullscreen`. 새 서비스 워커가 자리 잡으면 한 번 다시 열어요(수업 중·카메라/미러 화면은 안 함), 앱으로 돌아올 때 `reg.update()`.
  - 기술 스택 문서(친구용): https://claude.ai/artifact/2GM12W3zh2vQsJ7jY6w77h · 숙지 안내 문서 https://claude.ai/artifact/MkrpodzPXoKaCX32pRmKLG (guide.md 와 같음)
- v149 처음 설정(onboard) 은 한 화면에 질문 하나: ① 쓰는 말(한국어+10개, 누르면 `setLang` 후 다음) ② 필요한 도움(#needs) ③ 자주 듣는 수업(교과 → 과목 창, `pickSubj` 가 다음으로) ④ 선생님께 말씀(#inConsent, '다 됐어요'). 위 진행 막대, 이전/건너뛰기(②③). `OB`·`obGo`·`obDraw`. 새 글자는 UIS 끝에 덧붙였어요. 발표패드 로그인은 onboarded·consent 를 켜서 건너뛰어요. 검사: `?dev&onboard` 로 이미 설정한 기기에서도 한 번 보여 줘요.
- v146~v148 미러링 가볍게: 보내는 쪽 복사본은 `<template>` 안에서 만들어요(그냥 cloneNode 하면 칠판 사진 data URL 을 매번 다시 읽어 패드가 버벅였음). 손가락이 닿거나 스크롤하는 동안(`busy`)은 복사를 미루되 2초에 한 번은 맞추고, 복사는 requestIdleCallback 으로. 누른 곳은 'sc' 이벤트의 `tap` 으로 바로. 카메라 JPEG 는 toBlob(화면 그리는 일과 따로) + 만지는 동안 1초 2장. 보는 쪽은 innerHTML 대신 `patch`/`morph` 로 바뀐 칸만 고쳐요(data-id·id 로 짝 맞춤, 같은 사진 src·카메라 video 유지). `?dev&perf` 는 5초마다 탭 제목에 fps·끊김(50ms 넘는 멈춤)·미러 복사 횟수/ms. 검사 브라우저: 미러링 켜고 설정 창을 계속 스크롤해도 60fps 끊김 0, 복사 2ms. 사용자는 발표패드 로그인에서 미러링 보내기를 계속 켜 두기로 함(12-22 09:43). 더 부드럽게는 USB+scrcpy 를 권했어요(안드로이드 크롬은 getDisplayMedia 가 없어 앱이 화면을 영상으로 못 보냄).
- v145 비상 버튼: 시계(#rec)를 빠르게 세 번 톡(900ms 안 3번) 또는 2초 꾹. 그 칸은 글자 선택·복사 메뉴를 꺼요(안드로이드에서 길게 누르면 글자가 선택돼서 안 됐음). 실제 사이트에서 세 번 톡으로 대본 90줄 채움 확인.
- v143·v144: 보는 쪽 화면/창을 HTML 이 바뀐 때만 다시 그림, 스크롤은 가벼운 'sc' 메시지로. `?dev&mirror=x&mirrortest&autosheet` 는 보내는 쪽에서 설정 창을 열고 계속 스크롤해요.
- v142 미러링: 화면 속 사진(data:/blob: — 고정한 칠판, 노트 칠판 사진)은 'img' 이벤트로 따로(가로 900 JPEG) 보내고 화면 HTML 에는 `data-mimg` 번호만. 보는 쪽이 새로 열리면(hello) 다시 보내요. 자막 칸 스크롤은 맨 위에 보이는 줄(data-id)+어긋난 픽셀로 맞추고(맨 아래면 맨 아래), 다른 스크롤 칸은 보이는 화면·열린 창 안의 칸만 같은 순서로 보내요. v141: 발표패드 로그인 시 과목 '과학'.
- v140 발표용 숨은 계정(서버 계정 아님, 로그인 칸에서만 알아봄 `stageLogin`): 닉네임 `발표패드` → 이 기기에 `sudo.cast=뭐래발표`·`sudo.stage=1`, 이름 '서일', 계정 없이 이 기기에만 저장. 닉네임 `발표화면` → `?mirror=뭐래발표` 로 이동. 비밀번호는 `stageLogin` 코드에 있어요. 패드 계정에서 로그아웃하면 둘 다 꺼짐. v139: 미러링 코드에 한글 가능.
- v138 Gemini 키: Gemini 는 하루 한도가 차도 연결은 되고 글자만 안 와요. 12초 동안 소리는 큰데 글자가 없으면 그 키 번호를 기기에 적고(`sudo.badkeys`, 태평양 날짜가 바뀌면 지움) 다른 키로 Gemini 를 한 번 더 열어요. 그래도 없으면 Deepgram. `/api/token` 은 `avoid`(키 번호들)를 받고 `key`(번호)를 돌려줘요. `/api/ai?keys=1` 은 키 번호별 종류(text: ok/quota-min/quota-day/error), `&live=1` 은 받아쓰기 모델 연결만 시험(연결은 하루 한도여도 될 수 있어서 참고용).
- 12-22 08:15 KST 키 상태: 글 모델(gemini-3.5-flash-lite) 1·2번 하루 한도, 3번 잠깐 503, 4~7번 정상. 받아쓰기는 1번 키로도 정상(모델마다 한도가 따로). 하루 한도는 한국 17:00 에 풀려서 발표(14:00) 전에는 안 풀려요.
- v132~v137 카메라 미러링 두 길: ① 직접 연결(WebRTC, STUN 구글, 연결 약속만 미러 채널 'rtc' 이벤트로 · 후보를 다 모아 한 번에 보냄 · 보는 쪽은 숨은 video 로 실제 그림이 흐르는 걸 2.5초 안에 본 뒤에만 바꿈) ② 안 되면 JPEG(가로 720, 품질 0.55, 앞 사진이 다 가는 대로 최대 1초 8장쯤). 직접 연결 중엔 JPEG 는 3초에 한 장. 검사 브라우저는 WebRTC 후보가 0개라 ①은 못 봤고 ②는 서버 거쳐 8~10장/초 확인. `?dev` 미러 제목에 길·장수·상태가 나와요.
- v131 비상 버튼 뒤 '다시 듣기': 들고 있던 조각을 버리고 멈춘 뒤, 시계는 대본 끝 시간부터 이어 가요. 실제 사이트에서 녹음 파일로 이어 받아쓰기·잡담 나누기·시험 말 잡기 확인.
- v133: AI 가 시험 말로 고른 줄은 앞 시험 말에 묶지 않아요(규칙으로 잡은 이어진 두 줄만 묶음).
- v129 미러링 칠판 카메라: 보내는 쪽이 #cam 영상을 0.33초마다 가로 800 JPEG(품질 0.6)로 'cam' 이벤트에 실어 보내요(앞 사진 보내는 중이면 건너뜀). 보는 쪽은 받은 사진을 캔버스에 그리고 canvas.captureStream 을 <video id=cam> 에 틀어요. 패드의 video 칸 class·style 을 그대로 복사해서 펴기(matrix3d)도 같게 보여요. 검사: `?dev&mirror=x&mirrortest&board` (가짜 칠판 사진), `&nobc` 를 붙이면 서버(Realtime)로만 받아요. 둘 다 실제 사이트에서 확인.
- v128 숨은 비상 버튼: 수업 화면 위 '듣는 중 00:00'(#rec)을 2초 꾹 누르면 `presFill()`: 받아쓰기를 멈추고 지금까지 자막을 지운 뒤 대본 전체(T·P·C)를 채워요(1초 6글자로 시간 나눔, 발표자 줄은 pres 표시라 노트·중요한 말에서 빠짐, 알림·깜빡임 없음). `?cast` · `?pres=1` · `?stage=1` 을 연 기기에서만 켜져요. 발표 모드의 '앞 설명'은 발표자 줄을 건너뛴 앞 수업 줄이에요. 미러링은 누른 곳을 파란 동그라미로, 입력 칸 글자도 보여 줘요.
- v127: 자막 한 줄 '쉬운 말' 풀이를 기기에 80개까지 남겨요(`sudo.linecache`). 번역(`TRC`)·낱말 뜻(`sudo.termcache`)은 원래 남았어요. 그래서 발표 기기로 리허설을 한 번 하면 발표 때 번역·풀이·뜻이 AI 를 안 기다리고 바로 나와요.
- v126: 발표 모드 1분 시연은 과목이 늘 '과학', 빈칸 문제는 묶인 중요한 말 중 답이 든 문장만 써요.
- 사용자 결정 대기: 발표 모드 쓸지, Supabase 로그인 실제 시험(계정 만들기는 사용자 몫).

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
