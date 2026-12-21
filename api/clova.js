/*
 * POST /api/clova?w=낱말1,낱말2  (body: 16kHz 모노 16비트 WAV, 한 번 말한 덩어리)  → { text, ms }
 * CLOVA Speech 장문 인식 API 를 동기(sync)로 불러요. 키는 서버에만 있어요.
 *   CLOVA_SPEECH_INVOKE_URL  : 콘솔 › CLOVA Speech › 도메인 › Builder › 설정 › 연동 정보 의 Invoke URL
 *   CLOVA_SPEECH_SECRET_KEY  : 같은 곳의 Secret Key (X-CLOVASPEECH-API-KEY 헤더로 보내요)
 * 문서: https://api.ncloud-docs.com/docs/en/ai-application-service-clovaspeech-longsentence-local
 */
import { guard } from './_lib.js';

const INVOKE = () => String(process.env.CLOVA_SPEECH_INVOKE_URL || '').trim().replace(/\/+$/, '');
const SECRET = () => String(process.env.CLOVA_SPEECH_SECRET_KEY || '').trim();
export const clovaReady = () => /^https:\/\//.test(INVOKE()) && !!SECRET();

const MAX = 1_500_000; // 약 45초 분량. 폰은 12초 안쪽으로 잘라 보내요

async function body(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > MAX) throw Object.assign(new Error('too-big'), { status: 413 }); parts.push(c); }
  return Buffer.concat(parts);
}

export default async function handler(req, res) {
  if (!guard(req, res, { perMin: 240, needKey: false, bucket: 'clova' })) return;
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!clovaReady()) { res.status(503).json({ error: 'no-key' }); return; }
  let wav;
  try { wav = await body(req); } catch (e) { res.status(e.status || 400).json({ error: 'body' }); return; }
  if (wav.length < 44 || wav.length > MAX || wav.toString('ascii', 0, 4) !== 'RIFF') { res.status(400).json({ error: 'wav' }); return; }
  // 과목 낱말을 키워드 부스팅으로 넘겨요 (한국어·영어만, 쉼표로)
  const words = String(new URL(req.url, 'http://x').searchParams.get('w') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 100).join(',');
  const params = { language: 'ko-KR', completion: 'sync', wordAlignment: false, fullText: true, noiseFiltering: true, diarization: { enable: false },
    ...(words ? { boostings: [{ words, weight: 2 }] } : {}) };
  const fd = new FormData();
  fd.append('media', new Blob([wav], { type: 'audio/wav' }), 'a.wav');
  fd.append('params', new Blob([JSON.stringify(params)], { type: 'application/json' }));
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
