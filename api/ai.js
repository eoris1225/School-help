/*
 * GET  /api/ai                       → { ok } 키가 있는지 (모델은 안 불러요, 돈 안 들어요)
 * POST /api/ai { task: 'sort', ... }  → 자막 몇 줄이 선생님 말인지 친구 말인지
 * POST /api/ai { task: 'note', ... }  → 수업이 끝난 뒤 정리 (요약·개념·시험·잘못 들린 낱말)
 *
 * 둘 다 가장 싼 축에 드는 Gemini 3.5 Flash-Lite 를 써요 (입력 $0.30, 출력 $2.50 / 100만 토큰).
 * 50분 수업 정리 한 번이 대략 입력 2만 토큰 + 출력 2천 토큰 = 약 $0.011 (15원 안팎).
 *
 * 지어내지 않게: 모든 항목에 근거 줄 번호(lines)를 달게 하고, 화면에서 없는 줄 번호는 버려요.
 */
import { ai, guard, hasKey, str } from './_lib.js';

const MODEL = process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite';

const SORT_SYS = `너는 교실 자막을 분류하는 도우미야. 학생 책상 위 폰 마이크로 받아 적은 자막이라 선생님 말과 주변 친구들 말이 섞여 있어.
각 줄이 누구 말인지 고른다.
- teacher: 수업을 이끄는 선생님 말. 설명, 지시("~하세요", "펴 주세요"), 반 전체에 묻는 질문, 공지, 학생 이름을 부르는 말.
- student: 학생이 선생님께 하는 대답이나 질문 중 수업 내용과 관련된 것.
- chatter: 주변 친구끼리 하는 잡담, 수업과 상관없는 말(급식, 게임, 반말 장난 등).
헷갈리면 teacher 로 둬. 선생님 말을 숨기는 것이 잡담이 보이는 것보다 훨씬 나빠.
앞 줄들은 흐름을 보라고 주는 참고야. 분류는 lines 에 있는 줄만 한다.`;

const SORT_SCHEMA = {
  type: 'object',
  properties: {
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'integer' }, who: { type: 'string', enum: ['teacher', 'student', 'chatter'] } },
        required: ['id', 'who'],
      },
    },
  },
  required: ['lines'],
};

const NOTE_SYS = `너는 고등학생의 수업 복습을 돕는 도우미야. 자막은 음성 인식으로 받아 적어서 틀린 글자가 섞여 있을 수 있어.
규칙:
1) 자막과 칠판 사진에 있는 내용만 쓴다. 바깥 지식으로 채우지 않는다. 모르면 비워 둔다.
2) 모든 항목에 근거가 된 자막 줄 번호(lines)를 단다. 근거가 없는 항목은 만들지 않는다.
3) 학생에게 말하듯 짧은 해요체 문장으로 쓴다.
4) summary 는 수업의 큰 흐름 3~5문장.
5) concepts 는 선생님이 뜻을 풀어 준 낱말만. meaning 은 선생님 설명을 다듬은 것.
6) exam 은 선생님이 시험·중요·외우라고 짚은 내용. 무엇을 외워야 하는지 구체적으로.
7) fixes 는 음성 인식이 잘못 들은 것 같은 낱말. 칠판 사진이나 앞뒤 흐름으로 확신할 때만. heard 는 자막에 실제로 있는 글자 그대로.
8) board 는 칠판 사진에서 읽은 글씨를 줄바꿈으로. 사진이 없거나 안 보이면 빈 문자열.
9) questions 는 스스로 풀어 볼 문제 2~3개, 답은 자막에 있는 것만.`;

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
  },
  required: ['summary', 'concepts', 'exam', 'fixes', 'board', 'questions'],
};

const usageOf = (r) => ({
  input: r.usageMetadata?.promptTokenCount || 0,
  output: (r.usageMetadata?.candidatesTokenCount || 0) + (r.usageMetadata?.thoughtsTokenCount || 0),
});

async function ask(system, parts, schema, maxOut) {
  const r = await ai.models.generateContent({
    model: MODEL,
    contents: [{ role: 'user', parts }],
    config: { systemInstruction: system, responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens: maxOut },
  });
  return { data: JSON.parse(r.text), usage: usageOf(r), model: MODEL };
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (!guard(req, res, { perMin: 30, needKey: false })) return;
    res.status(200).json({ ok: hasKey, model: MODEL });
    return;
  }
  if (req.method !== 'POST') { if (guard(req, res, { needKey: false })) res.status(405).end(); return; }
  const task = req.body?.task;
  if (!guard(req, res, { perMin: task === 'note' ? 6 : 40 })) return;
  const subject = str(req.body.subject, 40);
  try {
    if (task === 'sort') {
      const lines = (req.body.lines || []).slice(0, 12).map((l) => ({ id: +l.id, text: str(l.text, 300) }));
      const before = (req.body.before || []).slice(-6).map((l) => `${l.who === 'teacher' ? '선생님' : l.who === 'student' ? '학생' : '잡담'}: ${str(l.text, 200)}`);
      const prompt = `과목: ${subject || '모름'}\n\n앞 줄(참고):\n${before.join('\n') || '없음'}\n\n분류할 줄:\n${lines.map((l) => `[${l.id}] ${l.text}`).join('\n')}`;
      res.status(200).json(await ask(SORT_SYS, [{ text: prompt }], SORT_SCHEMA, 1024));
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
      const parts = [{ text: `과목: ${subject || '모름'}\n\n자막:\n${lines.join('\n')}` }];
      for (const p of (req.body.photos || []).slice(0, 3)) {
        const data = str(p, 600_000).replace(/^data:image\/jpeg;base64,/, '');
        if (data) parts.push({ inlineData: { mimeType: 'image/jpeg', data } });
      }
      res.status(200).json(await ask(NOTE_SYS, parts, NOTE_SCHEMA, 8192));
      return;
    }
    res.status(400).json({ error: 'task' });
  } catch (e) {
    console.error(task, e?.status, e?.message);
    res.status(e?.status === 429 ? 429 : 502).json({ error: e?.status === 429 ? 'quota' : 'ai-failed' });
  }
}
