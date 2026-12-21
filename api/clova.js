/*
 * POST /api/clova?w=낱말1,낱말2  (body: 16kHz 모노 16비트 WAV, 한 번 말한 덩어리)  → { text, ms }
 * CLOVA Speech 장문 인식 API 를 동기(sync)로 불러요. 키는 서버에만 있어요.
 *   CLOVA_SPEECH_INVOKE_URL  : 콘솔 › CLOVA Speech › 도메인 › Builder › 설정 › 연동 정보 의 Invoke URL
 *   CLOVA_SPEECH_SECRET_KEY  : 같은 곳의 Secret Key (X-CLOVASPEECH-API-KEY 헤더로 보내요)
 * 문서: https://api.ncloud-docs.com/docs/en/ai-application-service-clovaspeech-longsentence-local
 */
import { guard, quota } from './_lib.js';

const INVOKE = () => String(process.env.CLOVA_SPEECH_INVOKE_URL || '').trim().replace(/\/+$/, '');
const SECRET = () => String(process.env.CLOVA_SPEECH_SECRET_KEY || '').trim();
export const clovaReady = () => /^https:\/\//.test(INVOKE()) && !!SECRET();

const MAX = 1_500_000; // 약 45초 분량. 폰은 12초 안쪽으로 잘라 보내요

/* 크레딧만 쓰고 요금이 나오지 않게 막는 안전장치 (README 「CLOVA 안전장치」)
   - CLOVA_DAILY_SEC : 하루(한국 시간)에 보낼 수 있는 소리 초. 기본 1800초 (30분)
   - CLOVA_PIECE_SEC : 한 번에 보낼 수 있는 소리 길이. 기본 15초
   넘으면 CLOVA 를 부르지 않고 429 'clova-cap' 을 돌려줘요. 폰은 세 번 실패하면 Gemini 로 넘어가요.
   서버 함수가 여러 개 동시에 뜨면 각자 세요. 그래서 하루 값은 넉넉히 낮게 잡아요 */
const DAILY = () => Math.max(0, Number(process.env.CLOVA_DAILY_SEC ?? 1800) || 0);
const PIECE = () => Math.max(1, Number(process.env.CLOVA_PIECE_SEC ?? 15) || 15);
let used = { day: '', sec: 0 };
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

async function body(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > MAX) throw Object.assign(new Error('too-big'), { status: 413 }); parts.push(c); }
  return Buffer.concat(parts);
}

export default async function handler(req, res) {
  if (!guard(req, res, { perMin: 240, needKey: false, bucket: 'clova' })) return;
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!(await quota(req, res, 'clova'))) return; // 사용자(로그인)·IP 마다 하루 한도
  if (!clovaReady()) { res.status(503).json({ error: 'no-key' }); return; }
  let wav;
  try { wav = await body(req); } catch (e) { res.status(e.status || 400).json({ error: 'body' }); return; }
  if (wav.length < 44 || wav.length > MAX || wav.toString('ascii', 0, 4) !== 'RIFF') { res.status(400).json({ error: 'wav' }); return; }
  const sec = (wav.length - 44) / 32000; // 16kHz 모노 16비트
  if (used.day !== today()) used = { day: today(), sec: 0 };
  if (sec > PIECE() || used.sec + sec > DAILY()) {
    console.warn('clova cap', Math.round(used.sec), '/', DAILY(), 'piece', sec.toFixed(1));
    res.status(429).json({ error: 'clova-cap', why: `오늘 ${Math.round(used.sec)}초 / ${DAILY()}초` });
    return;
  }
  used.sec += sec;
  // 과목 낱말을 키워드 부스팅으로 넘겨요 (한국어·영어만, 쉼표로)
  const words = String(new URL(req.url, 'http://x').searchParams.get('w') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 100).join(',');
  const params = { language: 'ko-KR', completion: 'sync', wordAlignment: false, fullText: true, noiseFiltering: true, diarization: { enable: false },
    ...(words ? { boostings: [{ words, weight: 2 }] } : {}) };
  const fd = new FormData();
  fd.append('media', new Blob([wav], { type: 'audio/wav' }), 'a.wav');
  fd.append('params', JSON.stringify(params)); // 파일 칸이 아니라 글자 칸이어야 해요 (파일로 보내면 400 Invalid params)
  const t0 = Date.now();
  try {
    const r = await fetch(INVOKE() + '/recognizer/upload', { method: 'POST', headers: { 'X-CLOVASPEECH-API-KEY': SECRET() }, body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || (j.result && j.result !== 'COMPLETED')) {
      console.error('clova', r.status, j.result, String(j.message || '').slice(0, 120));
      res.status(r.status === 401 || r.status === 403 ? 502 : r.status === 429 ? 429 : 502).json({ error: r.status === 429 ? 'quota' : 'clova-failed', why: `${r.status} ${String(j.message || j.result || '').slice(0, 80)}` });
      return;
    }
    const text = String(j.text || (j.segments || []).map((s) => s.text).join(' ') || '').trim();
    res.status(200).json({ text, ms: Date.now() - t0 });
  } catch (e) {
    console.error('clova', e?.message);
    res.status(502).json({ error: 'clova-failed', why: String(e?.message || '').slice(0, 80) });
  }
}
