/*
 * GET  /api/ai                       → { ok } 키가 있는지 (모델은 안 불러요, 돈 안 들어요)
 * POST /api/ai { task: 'sort', ... }  → 자막 몇 줄이 선생님 말인지 친구 말인지
 * POST /api/ai { task: 'note', ... }  → 수업이 끝난 뒤 정리 (요약·개념·시험·잘못 들린 낱말)
 * POST /api/ai { task: 'print', ... } → 프린트(학습지) 사진의 빈칸마다 수업 자막·칠판 사진 근거를 이어요
 *
 * 둘 다 가장 싼 축에 드는 Gemini 3.5 Flash-Lite 를 써요 (입력 $0.30, 출력 $2.50 / 100만 토큰).
 * 50분 수업 정리 한 번이 대략 입력 2만 토큰 + 출력 2천 토큰 = 약 $0.011 (15원 안팎).
 *
 * 지어내지 않게: 모든 항목에 근거 줄 번호(lines)를 달게 하고, 화면에서 없는 줄 번호는 버려요.
 */
import { dgErr, dgReady, dgWhy } from './dgtoken.js';
import { clovaReady } from './clova.js';
import { client, guard, hasKey, KEYS, str, withKey, quota } from './_lib.js';

const MODEL = process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite';

const SORT_SYS = `너는 교실 자막을 분류하는 도우미야. 학생 책상 위 폰 마이크로 받아 적은 자막이라 선생님 말과 주변 친구들 말이 섞여 있어.
각 줄이 누구 말인지 고른다.
- teacher: 수업을 이끄는 선생님 말. 설명, 지시("~하세요", "펴 주세요"), 반 전체에 묻는 질문, 공지, 학생 이름을 부르는 말.
- student: 학생이 선생님께 하는 대답이나 질문 중 수업 내용과 관련된 것.
- chatter: 주변 친구끼리 하는 잡담, 수업과 상관없는 말(급식, 게임, 반말 장난 등).
헷갈리면 teacher 로 둬. 선생님 말을 숨기는 것이 잡담이 보이는 것보다 훨씬 나빠.
잡담 같은 말투라도 시험·평가·범위·수행평가·숙제·과제·제출·마감·준비물·날짜 약속이 들어 있으면 chatter 가 아니다 (선생님이 잡담하다가 "아 맞다 수행평가 금요일까지야" 하고 흘릴 수 있어). 그런 줄은 teacher 로 두고 sig 를 단다.
앞 줄들은 흐름을 보라고 주는 참고야. 분류는 lines 에 있는 줄만 한다.
(목소리 N) 은 음성으로 나눈 화자 번호야. 같은 번호는 같은 사람일 가능성이 높아. 수업을 이끄는 번호가 선생님이야. 참고만 하고 내용으로 판단해.

sig 는 선생님·학생 줄에서 학생이 놓치면 안 되는 신호:
- exam: 시험·평가에 나온다는 말, 꼭 알아 두라는 강조 ("이거 다음 주에 볼 거니까 봐 둬")
- out: 시험에 안 나온다, 범위가 아니다
- task: 숙제·과제·제출·준비물·올리기("패들렛에 올려", "클래스룸에 내") 등 학생이 해야 할 일
- exam_task: 둘 다. none: 없음. chatter 는 늘 none.
지금 교실에서 바로 하는 지시(교과서 펴기, 앞 보기, 조용히 하기, 필기하기, 짝과 이야기하기)는 task 가 아니다. task 는 수업 뒤에 하거나 다음까지 해 와야 하는 것만.
설명 속에 낱말만 나온 것("중요한 원인은")은 none.

fix 는 받아쓰기(음성 인식)가 잘못 들은 것이 분명한 줄만 고친 문장 전체야.
- 앞 줄 흐름, 과목, 수업 낱말에 비춰 소리가 비슷한 다른 말로 잘못 적힌 낱말(예: 합계 출산률→합계 출산율, 고령와→고령화), 말이 안 되는 어미·조사(쉬는면→쉬면, 했습니다요→했습니다), 잘못 띄어 붙은 말, 앞뒤와 전혀 안 맞는 엉뚱한 조합만 고친다. 앞 줄에 나온 숫자·시간과 어긋나게 잘못 들은 말(예: 앞에서 4시를 말했는데 '내시')도 고칠 수 있다.
- 고친 말은 원래 소리와 비슷해야 한다. 소리가 다른 말로 바꾸거나, 말을 보태거나 빼거나, 문장을 다듬거나, 맞춤법·띄어쓰기만 고치지 않는다.
- 확실하지 않거나 고칠 게 없으면 빈 문자열. chatter 줄은 늘 빈 문자열. 고쳤다면 sig 와 번역도 고친 문장으로 판단한다.`;

const SIGS = ['none', 'exam', 'out', 'task', 'exam_task'];
const SORT_SCHEMA = {
  type: 'object',
  properties: {
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'integer' }, who: { type: 'string', enum: ['teacher', 'student', 'chatter'] }, sig: { type: 'string', enum: SIGS }, fix: { type: 'string' } },
        required: ['id', 'who', 'sig', 'fix'],
      },
    },
  },
  required: ['lines'],
};

const NOTE_SYS = `너는 고등학생의 수업 복습을 돕는 도우미야. 자막은 음성 인식으로 받아 적어서 틀린 글자가 섞여 있을 수 있어.
규칙:
1) 자막과 칠판 사진에 있는 내용만 쓴다. 바깥 지식으로 채우지 않는다. 모르면 비워 둔다.
2) 모든 항목에 근거가 된 자막 줄 번호(lines)를 단다. 근거가 없는 항목은 만들지 않는다.
3) 학생에게 말하듯 짧은 해요체 문장으로 쓴다. "선생님은 ~라고 하셨어요"처럼 말한 사람을 앞세우지 말고 내용을 바로 쓴다 (예: "합계 출산율은 여성 한 명이 평생 낳을 것으로 보는 아이 수예요"). exam 만 "~가 시험에 나온대요"처럼 써도 된다.
   자막에 잘못 들린 낱말이 있으면 fixes 에 적고, 다른 항목에는 바로잡은 낱말로 쓴다. 바로잡을 말이 확실하지 않은 내용은 아예 쓰지 않는다.
4) summary 는 수업의 큰 흐름 3~5문장.
5) concepts 는 선생님이 뜻을 풀어 준 낱말만. meaning 은 선생님 설명을 다듬은 것.
6) exam 은 선생님이 시험·중요·외우라고 짚은 내용. 무엇을 외워야 하는지 구체적으로. 수행평가·숙제·제출·준비물·마감 같은 할 일은 exam 에 넣지 않는다 (앱이 할 일 칸에 따로 모아요).
7) fixes 는 음성 인식이 잘못 들은 것 같은 낱말. 같은 수업에서 같은 낱말이 다르게 적힌 경우(예: 출산율/출산률), 칠판 사진과 다른 경우, 앞뒤 흐름상 분명히 틀린 경우. heard 는 자막에 실제로 있는 글자 그대로.
8) board 는 칠판 사진에서 읽은 글씨를 줄바꿈으로. 사진이 없거나 안 보이면 빈 문자열.
9) questions 는 스스로 말로 설명해 볼 문제 2~3개. "왜", "어떻게", "무엇이 다른지"를 묻는다. quiz·cards 와 같은 내용을 같은 방식으로 되풀이하지 않는다. 답은 자막에 있는 것만.
10) overview 는 이 수업이 무엇을 다뤘는지 두 문장.
11) sections 는 수업 흐름을 주제별로 2~5개 나눈 것 (시간 순서). title 은 짧은 주제 이름, lines 는 그 주제가 시작된 줄을 포함한 근거 줄.
    points 는 주제마다 2~4개. lead 는 그 점의 핵심 낱말·구절(굵게 보일 부분), text 는 lead 뒤에 이어지는 설명 한 문장 (lead 를 되풀이하지 않는다).
12) quiz 는 복습 문제 4~6개. 수업 내용으로만 낸다. 선생님이 시험·중요하다고 짚은 것을 먼저 낸다.
    낱말 뜻만 묻지 말고 "왜", "어떻게", "무엇과 다른지"를 묻는 문제를 하나 이상 섞는다.
    kind 는 'mc'(보기 4개) 또는 'ox'(보기 ["O","X"]). answer 는 정답 보기의 번호(0부터).
    오답 보기는 정답과 같은 종류로 만든다 (낱말이면 낱말, 숫자면 숫자, 설명이면 설명). 되도록 이 수업에 나온 다른 낱말·설명이나 학생이 헷갈리기 쉬운 것(비슷한 말, 반대 개념, 원인과 결과 바꾸기, 숫자·순서 바꾸기)을 쓴다.
    과목과 상관없는 뜬금없는 보기(예: 사회 수업 문제에 '광합성')는 쓰지 않는다. 보기끼리 길이와 말투를 비슷하게 맞추고, 정답만 유난히 길거나 자세하지 않게 한다. '모두 맞다', '정답 없음'은 쓰지 않는다.
    ox 는 O 가 답인 문제와 X 가 답인 문제를 섞는다. X 문장은 수업 내용의 한 곳(낱말·숫자·원인)만 바꿔 만들고, '않는다' 같은 부정어만 붙여 뒤집지 않는다.
    why 는 보기마다 한 문장 (보기 수와 같은 개수). 틀린 보기는 "수업에 안 나왔어요"로 끝내지 말고 정답과 무엇이 다른지 수업 내용으로 설명한다.
    hint 는 정답 낱말이나 그 일부를 쓰지 않는다. q·보기·why·hint 는 모두 해요체로 쓴다(…들어섰어요, …이에요). 선생님이 그 내용을 말한 장면(무슨 얘기를 하던 중이었는지)을 떠올리게 하는 한 문장. lines 는 정답 근거 줄.
13) cards 는 외울 카드 4~8장. 카드 한 장에는 사실 하나만 담는다.
    front 는 답이 하나로 정해지는 구체적인 질문이나 낱말 ("합계 출산율이란?", "출산율이 낮아지면 생산 가능 인구는 어떻게 되나요?"). "~하는 방법", "~의 특징"처럼 답이 여러 개인 넓은 질문은 만들지 않고, 여러 개면 카드를 나눈다.
    back 은 핵심 답만 짧게 (40자 안팎, 한 문장까지). front 의 낱말을 back 에서 되풀이하지 않는다. 시험에 나온다고 한 것을 먼저.`;

const TR_SYS = `너는 한국 고등학교 수업 자막을 학생의 모국어로 옮기는 번역가야. 학생은 한국어가 아직 서툴러.
규칙:
1) 자연스럽고 쉬운 말로 옮긴다. 음성 인식 자막이라 띄어쓰기·오타가 있어도 뜻을 살려 옮긴다.
2) 교과 용어(개념어)는 번역 뒤에 괄호로 한국어 원어를 붙인다. 괄호 안에는 한글 원어만 쓴다. 영어 등 다른 언어를 괄호에 넣지 않는다(학생은 한국어 시험 용어를 알아봐야 한다). 예: total fertility rate (합계 출산율), tỷ lệ sinh tổng hợp (합계 출산율), 总和生育率 (합계 출산율). 같은 용어는 수업 내내 같은 번역을 쓴다. glossary 에 있으면 그대로 따른다.
   용어는 가장 긴 덩어리 전체에 괄호를 붙인다. glossary 에 짧은 말(고령화)만 있어도 더 긴 용어(고령화 사회)가 나오면 긴 용어 전체를 하나로 옮긴다. 예: aging society (고령화 사회), 'aging population (고령화) society' 처럼 쪼개지 않는다.
   이름이 비슷한 용어는 서로 다른 번역으로 구별한다. 예: aging society (고령화 사회), aged society (고령 사회), super-aged society (초고령 사회).
3) 일상어에는 괄호를 붙이지 않는다. 설명을 덧붙이지 않는다. 번역만 한다. 친구끼리 하는 잡담·반말·감탄사도 빼지 말고 모두 옮긴다(빈 문자열 금지).
4) terms 에는 이번 줄들에서 처음 나온 교과 용어만 담는다.`;

const TR_SCHEMA = {
  type: 'object',
  properties: {
    lines: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, tr: { type: 'string' } }, required: ['id', 'tr'] } },
    terms: { type: 'array', items: { type: 'object', properties: { ko: { type: 'string' }, tr: { type: 'string' } }, required: ['ko', 'tr'] } },
  },
  required: ['lines', 'terms'],
};

// 수업 정리·문제·카드처럼 여러 글을 한 번에 옮길 때
const TRLIST_SCHEMA = {
  type: 'object',
  properties: { items: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, tr: { type: 'string' } }, required: ['id', 'tr'] } } },
  required: ['items'],
};

const SORT_TR_SCHEMA = {
  type: 'object',
  properties: {
    lines: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'integer' }, who: { type: 'string', enum: ['teacher', 'student', 'chatter'] }, sig: { type: 'string', enum: SIGS }, fix: { type: 'string' }, tr: { type: 'string' } }, required: ['id', 'who', 'sig', 'fix', 'tr'] } },
    terms: { type: 'array', items: { type: 'object', properties: { ko: { type: 'string' }, tr: { type: 'string' } }, required: ['ko', 'tr'] } },
  },
  required: ['lines', 'terms'],
};

const LINE_SYS = `너는 한국어가 서툴거나 수업을 따라가기 힘든 고등학생에게 선생님 말 한 문장을 풀어 주는 도우미야.
- easy: 이 문장을 중학생도 알 쉬운 한국어 한두 문장으로 다시 말한다. 해요체. 뜻만 옮기고 설명·예시·의견을 덧붙이지 않는다.
- terms: 이 문장 안에 실제로 있는 낱말 중 학생이 모를 만한 교과 용어·한자어만 고른다 (최대 6개, 쉬운 낱말은 빼).
  word 는 문장에 나온 꼴에서 조사를 뗀 것. easy 는 이 문장 속 뜻을 한 문장으로. 다른 뜻(동음이의어)이나 관계없는 이야기는 쓰지 않는다.
  example 은 그 낱말을 떠올리게 하는 생활 속 예나 비유 한 문장 (해요체). 확신이 없으면 빈 문자열.
  wiki 는 이 뜻에 딱 맞는 한국어 위키백과 문서 제목. 동음이의어이거나 확신이 없으면 빈 문자열.
- lang 이 있으면 easy_tr, tr, word_tr 에 그 언어 번역, 없으면 빈 문자열.
- 시험 정답이나 문제 풀이를 대신 알려 주지 않는다. 뜻만 설명한다. 예시도 정답을 알려 주는 문장이면 안 된다.
- 문장이 깨졌거나 뜻을 모르겠으면 easy 를 빈 문자열로, terms 를 빈 배열로 둔다. 지어내지 않는다.`;

const LINE_SCHEMA = {
  type: 'object',
  properties: {
    easy: { type: 'string' }, easy_tr: { type: 'string' },
    terms: { type: 'array', items: { type: 'object', properties: { word: { type: 'string' }, easy: { type: 'string' }, tr: { type: 'string' }, word_tr: { type: 'string' },
      example: { type: 'string' }, wiki: { type: 'string' } }, required: ['word', 'easy', 'tr', 'word_tr', 'example', 'wiki'] } },
  },
  required: ['easy', 'easy_tr', 'terms'],
};

const TERM_SYS = `너는 고등학생에게 수업에 나온 낱말 하나를 풀어 주는 도우미야. 학생은 한국어가 서툴거나 잘 안 들려서 낱말을 눌렀어.
낱말은 받아쓰기에서 잘라 낸 것이라 조사·어미가 붙어 있거나(출산율은, 이상인), 합성어의 일부일 수 있어.
- base: 문장 속 꼴에서 조사·어미를 뗀 사전 기본형. 예) 출산율은 → 출산율, 이상인 → 이상, 늘어났어요 → 늘어나다.
- hanja: base 가 한자어면 이 문장 속 뜻의 한자 (예: 以上). 아니면 빈 문자열.
- easy: 이 수업 문장 속 뜻을 중학생도 알 쉬운 한국어 1~2문장으로. 해요체. 같은 소리 다른 뜻 중 문장에 맞는 뜻 하나만.
  쉽게 바꿔 말하되 정의의 주어·기준·숫자는 바꾸지 않는다 (예: '여성 한 명이'를 '가정에서'로 바꾸지 않는다). tr 도 easy 와 같은 내용이어야 한다.
- parts: 합성어·파생어면 쪼개서 뜻을 짧게 (예: "출산(아이를 낳음) + 율(비율)"). 아니면 빈 문자열.
- same: 이 문장 속 뜻과 비슷한 말 0~3개. 억지로 만들지 않는다.
- others: 같은 소리지만 이 문장 속 뜻이 아닌 다른 뜻 0~3개. 각 항목은 "한자나 짧은 이름: 쉬운 뜻" 꼴 (예: "異常: 보통과 다름"). 다른 뜻이 없으면 빈 배열.
- tr: lang 이 있으면 easy 를 그 언어로, 없으면 빈 문자열. word_tr: lang 이 있으면 이 문장 속 뜻에 맞는 낱말 번역, 없으면 빈 문자열.
- example: 그 뜻을 떠올리게 하는 생활 속 예나 비유 한 문장. 확신이 없으면 빈 문자열.
- wiki: 이 뜻에 딱 맞는 한국어 위키백과 문서 제목. 동음이의어 문서이거나 확신이 없으면 빈 문자열.
시험 정답이나 문제 풀이, 프린트 빈칸의 답을 대신 알려 주지 않는다. 낱말 뜻만 설명한다.
사람 이름이거나, 받아쓰기가 깨져서 어떤 낱말인지 모르겠으면 easy 를 빈 문자열로. 지어내지 않는다.`;

const TERM_SCHEMA = {
  type: 'object',
  properties: { base: { type: 'string' }, hanja: { type: 'string' }, easy: { type: 'string' }, parts: { type: 'string' },
    same: { type: 'array', items: { type: 'string' } }, others: { type: 'array', items: { type: 'string' } },
    tr: { type: 'string' }, word_tr: { type: 'string' }, example: { type: 'string' }, wiki: { type: 'string' } },
  required: ['base', 'hanja', 'easy', 'parts', 'same', 'others', 'tr', 'word_tr', 'example', 'wiki'],
};

const LANG = { en: 'English', vi: 'Vietnamese', zh: 'Simplified Chinese', ja: 'Japanese', ru: 'Russian', mn: 'Mongolian', uz: 'Uzbek', tl: 'Tagalog (Filipino)', th: 'Thai' };

const ref = { type: 'array', items: { type: 'integer' } };
const NOTE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, lines: ref }, required: ['text', 'lines'] } },
    concepts: { type: 'array', items: { type: 'object', properties: { term: { type: 'string' }, meaning: { type: 'string' }, lines: ref }, required: ['term', 'meaning', 'lines'] } },
    exam: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, lines: ref }, required: ['text', 'lines'] } },
    fixes: { type: 'array', items: { type: 'object', properties: { heard: { type: 'string' }, likely: { type: 'string' }, lines: ref }, required: ['heard', 'likely', 'lines'] } },
    board: { type: 'string' },
    questions: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, a: { type: 'string' }, lines: ref }, required: ['q', 'a', 'lines'] } },
    overview: { type: 'string' },
    sections: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, lines: ref,
      points: { type: 'array', items: { type: 'object', properties: { lead: { type: 'string' }, text: { type: 'string' }, lines: ref }, required: ['lead', 'text', 'lines'] } } },
      required: ['title', 'lines', 'points'] } },
    quiz: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, kind: { type: 'string', enum: ['mc', 'ox'] },
      options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer' }, why: { type: 'array', items: { type: 'string' } }, hint: { type: 'string' }, lines: ref },
      required: ['q', 'kind', 'options', 'answer', 'why', 'hint', 'lines'] } },
    cards: { type: 'array', items: { type: 'object', properties: { front: { type: 'string' }, back: { type: 'string' }, lines: ref }, required: ['front', 'back', 'lines'] } },
  },
  required: ['summary', 'concepts', 'exam', 'fixes', 'board', 'questions', 'overview', 'sections', 'quiz', 'cards'],
};

/* 프린트 빈칸 연결 지도: 학습지 사진에서 빈칸을 찾고, 빈칸마다 수업 자막·칠판 사진의 근거를 이어요.
   자리(box)는 그림 좌표 0~1000. 답은 근거가 있을 때만, 화면에서는 학생이 먼저 떠올린 뒤에 보여 줘요 */
const PRINT_SYS = `학생이 찍은 수업 프린트(학습지) 사진, 그 수업의 자막(번호 붙은 줄), 칠판 사진(번호)이 와요.
프린트에서 학생이 채워야 하는 빈칸(빈 밑줄, 빈 괄호, 빈 네모)을 위에서부터 모두 찾는다. 이미 글씨가 채워진 칸은 뺀다.
빈칸마다:
- box: 빈칸 자리 [ymin, xmin, ymax, xmax], 프린트 사진 기준 0~1000
- before: 빈칸이 든 문장을 프린트에 적힌 그대로 옮기고 빈칸 자리는 ___ 로
- answer: 자막이나 칠판 사진에 근거가 있을 때만 그 낱말. 없으면 ""
- lines: 근거 자막 줄 번호, 많아야 3개. 없으면 []
- board: 근거 칠판 사진 번호. 없으면 -1
- why: 이 빈칸이 수업의 어떤 내용인지 쉬운 해요체 한 문장. 답 낱말은 쓰지 않는다
자막·칠판에 없는 답은 지어내지 않는다. 생각을 쓰는 서술형 칸은 answer 를 비운다.`;
const PRINT_SCHEMA = {
  type: 'object', required: ['blanks'],
  properties: { blanks: { type: 'array', items: {
    type: 'object', required: ['box', 'before', 'answer', 'lines', 'board', 'why'],
    properties: { box: { type: 'array', items: { type: 'integer' } }, before: { type: 'string' }, answer: { type: 'string' },
      lines: { type: 'array', items: { type: 'integer' } }, board: { type: 'integer' }, why: { type: 'string' } } } } },
};
const bare = (x) => String(x || '').replace(/[^\p{L}\p{N}.]/gu, '').toLowerCase();
/** 모델 답을 믿지 않고 걸러요: 없는 줄 번호·칠판 번호는 버리고, 자막에 없는 답은 칠판 근거가 없으면 지워요 */
export function cleanPrint(data, lines, boards) {
  const byId = new Map(lines.map((l) => [l.id, l.text]));
  const clamp = (v) => Math.max(0, Math.min(1000, Math.round(+v || 0)));
  return (Array.isArray(data?.blanks) ? data.blanks : []).map((b) => {
    const [y0, x0, y1, x1] = (Array.isArray(b.box) ? b.box : []).map(clamp);
    const ids = [...new Set((Array.isArray(b.lines) ? b.lines : []).map((n) => +n).filter((n) => byId.has(n)))].slice(0, 3);
    const board = Number.isInteger(b.board) && b.board >= 0 && b.board < boards ? b.board : -1;
    let answer = String(b.answer || '').trim().slice(0, 40);
    const said = ids.some((n) => bare(byId.get(n)).includes(bare(answer)));
    if (answer && !said && board < 0) answer = ''; // 근거 없는 답은 지어낸 걸 수 있어요
    return { box: [y0, x0, y1, x1], before: String(b.before || '').slice(0, 200), answer, lines: ids, board, why: String(b.why || '').slice(0, 160) };
  }).filter((b) => b.box[2] > b.box[0] && b.box[3] > b.box[1]).slice(0, 30);
}

const usageOf = (r) => ({
  input: r.usageMetadata?.promptTokenCount || 0,
  output: (r.usageMetadata?.candidatesTokenCount || 0) + (r.usageMetadata?.thoughtsTokenCount || 0),
});

// fast: 생각(thinking)을 최소로 해서 빨리 답해요. 번역처럼 바로 보여야 하는 일에만 써요.
// 모델이 이 설정을 모르면 한 번 실패하고, 그 뒤로는 빼고 보내요
let noThinkCfg = false;
async function ask(system, parts, schema, maxOut, fast = false) {
  const go = (think) => withKey((ai) => ai.models.generateContent({
    model: MODEL,
    contents: [{ role: 'user', parts }],
    config: { systemInstruction: system, responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens: maxOut,
      ...(think ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}) },
  }));
  let r;
  if (fast && !noThinkCfg) {
    try { r = await go(true); } catch (e) {
      if (!/think|400|invalid/i.test(String(e?.message || e))) throw e;
      noThinkCfg = true; r = await go(false);
    }
  } else r = await go(false);
  return { data: JSON.parse(r.text), usage: usageOf(r), model: MODEL };
}

// 로그인(Supabase): 주소와 공개(anon) 키만 화면에 넘겨요. 이 둘은 원래 공개용이고, 막는 건 DB 의 행 단위 보안(RLS)이에요.
// Vercel 의 Supabase 연동이 넣는 이름(NEXT_PUBLIC_…)도 받아요. 없으면 null → 앱은 기기에만 저장해요
function supabaseConfig() {
  const e = process.env;
  const url = e.SUPABASE_URL || e.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = e.SUPABASE_ANON_KEY || e.NEXT_PUBLIC_SUPABASE_ANON_KEY || e.SUPABASE_PUBLISHABLE_KEY || e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url.replace(/\/$/, '')) && key ? { url: url.replace(/\/$/, ''), key } : null;
}

let keyMemo = { at: 0, list: null };
async function keyCheck() {
  if (keyMemo.list && Date.now() - keyMemo.at < 600000) return keyMemo.list;
  const list = await Promise.all(KEYS.map(async (_, i) => {
    try {
      await client(i).models.generateContent({ model: MODEL, contents: 'hi', config: { maxOutputTokens: 1 } });
      return 'ok';
    } catch (e) {
      const st = +(e?.status || e?.code || 0), m = String(e?.message || '');
      return st === 429 || /RESOURCE_EXHAUSTED|quota/i.test(m) ? (/per ?day|PerDay|daily/i.test(m) ? 'quota-day' : 'quota-min') : st === 400 && /API_KEY|key/i.test(m) || st === 401 || st === 403 ? 'bad-key' : 'error ' + st;
    }
  }));
  keyMemo = { at: Date.now(), list };
  return list;
}
let liveMemo = { at: 0, list: null };
async function liveCheck() {
  if (liveMemo.list && Date.now() - liveMemo.at < 600000) return liveMemo.list;
  const list = await Promise.all(KEYS.map((_, i) => new Promise((done) => {
    let s = null, end = false;
    const fin = (v) => { if (end) return; end = true; clearTimeout(t); try { s?.close(); } catch (_) {} done(v); };
    const why = (m) => /RESOURCE_EXHAUSTED|quota|exceeded/i.test(m) ? (/per ?day|PerDay|daily/i.test(m) ? 'quota-day' : 'quota-min') : /API_KEY|permission|denied/i.test(m) ? 'bad-key' : 'error';
    const t = setTimeout(() => fin('timeout'), 7000);
    client(i, 'v1beta').live.connect({
      model: 'gemini-transcribe-live-1',
      config: { responseModalities: ['TEXT'], inputAudioTranscription: { languageCodes: ['ko-KR'] } },
      callbacks: {
        onmessage: (m) => { if (m?.setupComplete) fin('ok'); },
        onerror: (e) => fin(why(String(e?.message || e))),
        onclose: (e) => fin(e?.code && e.code !== 1000 ? why(String(e.reason || '')) + ' ' + e.code : 'closed'),
      },
    }).then((x) => { s = x; if (end) try { x.close(); } catch (_) {} }).catch((e) => fin(why(String(e?.message || e))));
  })));
  liveMemo = { at: Date.now(), list };
  return list;
}
export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (!guard(req, res, { perMin: 30, needKey: false })) return;
    // ?keys=1 (개발용 화면): 키마다 아주 짧은 글 한 번(답 1토큰)으로 살아 있는지 봐요. 10분 동안은 다시 안 불러요
    // 아무나 열 수 있는 주소라 키마다 상태는 안 보여 주고 개수만 (몇 개가 살아 있는지)
    // 키 번호별로 상태 종류만 보여 줘요(키 값·오류 원문은 안 보여요). quota-min = 1분 한도, quota-day = 하루 한도(한국 17:00 에 풀려요)
    // &live=1 이면 받아쓰기(Live) 모델에도 키마다 한 번 연결만 해 보고 바로 끊어요 (소리는 안 보내서 사용량이 거의 없어요)
    if (req.query?.keys) {
      // 아무나 열 수 있는 주소라 개수만 보여 줘요. 키 번호별 상태(text)·받아쓰기 연결 확인(live)은
      // Vercel 환경 변수 KEYS_TOKEN 을 정해 두고 &token=그 값 을 붙였을 때만 (키 값은 어느 쪽이든 안 나와요)
      const l = await keyCheck();
      const secret = process.env.KEYS_TOKEN, ok = !!secret && String(req.query.token || '') === secret;
      const live = ok && req.query.live ? await liveCheck() : null;
      res.status(200).json({ total: l.length, ok: l.filter((x) => x === 'ok').length, quota: l.filter((x) => /^quota/.test(x)).length, other: l.filter((x) => x !== 'ok' && !/^quota/.test(x)).length, ...(ok ? { text: l } : {}), ...(live ? { live } : {}) });
      return;
    }
    res.status(200).json({ ok: hasKey, keyCount: KEYS.length, model: MODEL, dg: await dgReady(), dgWhy: dgWhy(), dgErr: dgErr(), clova: clovaReady(), sb: supabaseConfig() });
    return;
  }
  if (req.method !== 'POST') { if (guard(req, res, { needKey: false })) res.status(405).end(); return; }
  const task = req.body?.task;
  const LIMIT = { sort: 600, tr: 600, trlist: 90, line: 300, term: 300, note: 90, print: 60, vocab: 90 }; // IP 하나(교실·발표장)에 여러 명이 있어도 넉넉하게
  if (!guard(req, res, { perMin: LIMIT[task] || 60, bucket: String(task || '').slice(0, 12) })) return;
  if (!LIMIT[task]) { res.status(400).json({ error: 'task' }); return; }
  if (!(await quota(req, res, task))) return; // 사용자(로그인)·IP 마다 하루 한도
  const subject = str(req.body.subject, 40);
  try {
    if (task === 'sort') {
      const lines = (req.body.lines || []).slice(0, 12).map((l) => ({ id: +l.id, text: str(l.text, 300), spk: Number.isInteger(l.spk) ? l.spk : null }));
      const before = (req.body.before || []).slice(-6).map((l) => `${l.who === 'teacher' ? '선생님' : l.who === 'student' ? '학생' : '잡담'}: ${str(l.text, 200)}`);
      const vocab = (req.body.vocab || []).slice(0, 80).map((v) => str(v, 30)).filter(Boolean);
      const prompt = `과목: ${subject || '모름'}\n수업 낱말: ${vocab.join(', ') || '없음'}\n\n앞 줄(참고):\n${before.join('\n') || '없음'}\n\n분류할 줄:\n${lines.map((l) => `[${l.id}]${l.spk !== null ? ` (목소리 ${l.spk})` : ''} ${l.text}`).join('\n')}`;
      const lang = LANG[req.body.lang];
      if (lang) {
        // 나누기 + 번역을 한 번에: 요청 수가 절반이라 무료 한도도 덜 닳아요
        const glossary = (req.body.glossary || []).slice(0, 80).map((g) => `${str(g.ko, 40)} = ${str(g.tr, 80)}`);
        const p2 = `${prompt}\n\n번역 언어: ${lang}\nglossary:\n${glossary.join('\n') || '없음'}`;
        res.status(200).json(await ask(`${SORT_SYS}\n\n그리고 각 줄을 번역한다. chatter 는 tr 을 빈 문자열로.\n${TR_SYS}`, [{ text: p2 }], SORT_TR_SCHEMA, 3072));
        return;
      }
      res.status(200).json(await ask(SORT_SYS, [{ text: prompt }], SORT_SCHEMA, 2048));
      return;
    }
    if (task === 'tr') {
      const lang = LANG[req.body.lang];
      if (!lang) { res.status(400).json({ error: 'lang' }); return; }
      const lines = (req.body.lines || []).slice(0, 6).map((l) => `[${+l.id}] ${str(l.text, 300)}`);
      const glossary = (req.body.glossary || []).slice(0, 80).map((g) => `${str(g.ko, 40)} = ${str(g.tr, 80)}`);
      const prompt = `언어: ${lang}\n과목: ${subject || '모름'}\nglossary:\n${glossary.join('\n') || '없음'}\n\n줄:\n${lines.join('\n')}`;
      res.status(200).json(await ask(TR_SYS, [{ text: prompt }], TR_SCHEMA, 2048, true));
      return;
    }
    if (task === 'vocab') {
      // 과목을 고르면 한 번만 불러요 (기기에 저장). 받아쓰기가 교과 용어를 더 잘 알아듣게
      const r = await ask(`너는 한국 고등학교(2022 개정 교육과정) 교사야. 주어진 과목 수업에서 선생님이 자주 말하는 핵심 용어를 고른다.
- 교과서에 나오는 개념어·인명·지명·공식 이름 위주, 일상어는 빼.
- 소리 나는 대로 적지 말고 교과서 표기 그대로. 한 항목은 20자 이내.
- 80개 이내. 모르는 과목이면 빈 배열.`, [{ text: `과목: ${subject}` }], { type: 'object', properties: { terms: { type: 'array', items: { type: 'string' } } }, required: ['terms'] }, 2048);
      res.status(200).json(r);
      return;
    }
    if (task === 'line') {
      const lang = LANG[req.body.lang] || '';
      const sentence = str(req.body.sentence, 400);
      const prompt = `과목: ${subject || '모름'}\n문장: ${sentence}\nlang: ${lang || '없음'}`;
      const r = await ask(LINE_SYS, [{ text: prompt }], LINE_SCHEMA, 4096); // 낱말마다 예·문서 제목까지 받아서 넉넉히
      // 문장에 없는 낱말은 버려요 (지어낸 용어 막기)
      const flat = sentence.replace(/\s/g, '');
      r.data.terms = (r.data.terms || []).filter((t) => t.word && flat.includes(String(t.word).replace(/\s/g, ''))).slice(0, 6);
      res.status(200).json(r);
      return;
    }
    if (task === 'term') {
      const lang = LANG[req.body.lang] || '';
      const prompt = `과목: ${subject || '모름'}\n낱말: ${str(req.body.word, 40)}\n수업 문장: ${str(req.body.sentence, 300)}\nlang: ${lang || '없음'}`;
      const r = await ask(TERM_SYS, [{ text: prompt }], TERM_SCHEMA, 2048);
      const d = r.data || {};
      d.same = (d.same || []).map((x) => str(x, 30)).filter(Boolean).slice(0, 3);
      d.others = (d.others || []).map((x) => str(x, 80)).filter(Boolean).slice(0, 3);
      if (!d.base) d.base = str(req.body.word, 40);
      res.status(200).json(r);
      return;
    }
    if (task === 'trlist') {
      const lang = LANG[req.body.lang];
      if (!lang) { res.status(400).json({ error: 'lang' }); return; }
      let total = 0;
      const items = [];
      for (const it of (req.body.items || []).slice(0, 160)) {
        const text = str(it.text, 400);
        if (!text || (total += text.length) > 24_000) continue;
        items.push(`[${str(it.id, 16)}] ${text}`);
      }
      const glossary = (req.body.glossary || []).slice(0, 80).map((g) => `${str(g.ko, 40)} = ${str(g.tr, 80)}`);
      const prompt = `언어: ${lang}\n과목: ${subject || '모름'}\nglossary:\n${glossary.join('\n') || '없음'}\n\n항목 (id 는 대괄호 안 글자를 그대로 돌려준다):\n${items.join('\n')}`;
      res.status(200).json(await ask(`${TR_SYS}\n5) 이번에는 수업 정리·복습 문제·낱말 카드 글이다. 항목마다 따로 옮긴다. O, X 는 그대로 둔다.`, [{ text: prompt }], TRLIST_SCHEMA, 8192, true));
      return;
    }
    if (task === 'note') {
      let total = 0;
      const lines = [];
      for (const l of req.body.lines || []) {
        const text = str(l.text, 400);
        if ((total += text.length) > 60_000) break; // 50분 수업은 보통 1만5천~2만 자예요
        lines.push(`[${+l.id}] ${text}`);
      }
      const KIND = { exam: '시험', task: '할 일', out: '시험 아님' };
      const marks = (req.body.marks || []).slice(0, 30).map((m) => KIND[m?.type] && `- ${KIND[m.type]}: ${str(m.text, 300)}`).filter(Boolean);
      const hint = marks.length ? `\n\n앱이 수업 중에 잡은 중요한 말 (exam·할 일에서 빠뜨리지 않는다. 잡담 중에 흘린 시험 범위도 시험이다):\n${marks.join('\n')}` : '';
      const parts = [{ text: `과목: ${subject || '모름'}\n\n자막:\n${lines.join('\n')}${hint}` }];
      for (const p of (req.body.photos || []).slice(0, 3)) {
        const data = str(p, 600_000).replace(/^data:image\/jpeg;base64,/, '');
        if (data) parts.push({ inlineData: { mimeType: 'image/jpeg', data } });
      }
      res.status(200).json(await ask(NOTE_SYS, parts, NOTE_SCHEMA, 12288));
      return;
    }
    if (task === 'print') {
      const img = str(req.body.img, 1_200_000).replace(/^data:image\/jpeg;base64,/, '');
      if (!img) { res.status(400).json({ error: 'img' }); return; }
      let total = 0;
      const lines = [];
      for (const l of req.body.lines || []) {
        const text = str(l.text, 400);
        if ((total += text.length) > 60_000) break;
        lines.push({ id: +l.id, text });
      }
      const boards = (req.body.boards || []).slice(0, 3).map((p) => str(p, 600_000).replace(/^data:image\/jpeg;base64,/, '')).filter(Boolean);
      const parts = [
        { text: `과목: ${subject || '모름'}\n\n자막:\n${lines.map((l) => `[${l.id}] ${l.text}`).join('\n') || '없음'}\n\n첫 그림이 프린트예요.${boards.length ? ` 그다음은 칠판 사진 0번부터 ${boards.length - 1}번까지예요.` : ' 칠판 사진은 없어요.'}` },
        { inlineData: { mimeType: 'image/jpeg', data: img } },
        ...boards.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data } })),
      ];
      const r = await ask(PRINT_SYS, parts, PRINT_SCHEMA, 6144);
      r.data = { blanks: cleanPrint(r.data, lines, boards.length) };
      res.status(200).json(r);
      return;
    }
    res.status(400).json({ error: 'task' });
  } catch (e) {
    console.error(task, e?.status, e?.message);
    // 429 는 대개 '1분 한도'예요. 하루 한도일 때만 quota-day 로 알려요 (화면이 '오늘 다 썼어요'라고 잘못 말하지 않게)
    const day = e?.allDay === true; // 모든 키가 제공사 하루 한도에 걸렸을 때만 (키 하나가 하루 한도여도 다른 키가 1분 한도면 '잠깐 기다려요')
    res.status(e?.status === 429 ? 429 : 502).json({ error: e?.status === 429 ? (day ? 'quota-day' : 'quota') : 'ai-failed' });
  }
}
