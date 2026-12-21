/*
 * POST /api/bench?speed=1&vocab=낱말,낱말   (본문: 16kHz 모노 16비트 PCM, 최대 100초)
 * → { events: [{ at, sent, text, final }], audioSec, wallSec }
 *
 * 받아쓰기 성능 검사용이에요. 폰 대신 서버가 Gemini Live 에 녹음을 0.1초씩 흘려 넣고,
 * 글자가 언제 돌아왔는지 기록해요. 앱과 같은 모델·같은 설정이에요.
 * 비밀 머리글(x-bench)이 맞을 때만 열려요. 비밀 값은 저장소에 없고 해시만 있어요.
 */
import { createHash } from 'node:crypto';
import { Modality } from '@google/genai';
import { KEYS, client } from './_lib.js';

const HASH = 'c3c81ea7874a28f08292c8056d147483fd3d98592c33c38e86d2846b8af0e9a8';
const MODEL = 'gemini-transcribe-live-1';
const VERSION = process.env.GEMINI_LIVE_API_VERSION || 'v1beta';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function body(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const parts = [];
  for await (const c of req) parts.push(c);
  return Buffer.concat(parts);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const given = String(req.headers['x-bench'] || '');
  if (req.method !== 'POST' || createHash('sha256').update(given).digest('hex') !== HASH) { res.status(404).end(); return; }
  if (!KEYS.length) { res.status(503).json({ error: 'no-key' }); return; }
  const pcm = await body(req);
  const audioSec = pcm.length / 32000;
  if (!pcm.length || audioSec > 100) { res.status(413).json({ error: 'size', audioSec }); return; }
  const url = new URL(req.url, 'http://x');
  const speed = Math.min(4, Math.max(1, +url.searchParams.get('speed') || 1));
  const vocab = (url.searchParams.get('vocab') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 300);
  const key = Math.min(KEYS.length - 1, Math.max(0, +url.searchParams.get('key') || 0));

  const t0 = Date.now(), events = [];
  let sent = 0, closed = false, error = null;
  const now = () => (Date.now() - t0) / 1000;
  let session;
  try {
    session = await client(key, VERSION).live.connect({
      model: MODEL,
      config: { responseModalities: [Modality.TEXT], inputAudioTranscription: { languageCodes: ['ko-KR'], customVocabulary: vocab } },
      callbacks: {
        onmessage: (m) => {
          const sc = m.serverContent || {};
          if (sc.interimInputTranscription?.text) events.push({ at: now(), sent, text: sc.interimInputTranscription.text, final: false });
          if (sc.inputTranscription?.text) events.push({ at: now(), sent, text: sc.inputTranscription.text, final: true });
        },
        onerror: (e) => { error = String(e?.message || e); },
        onclose: (e) => { closed = true; if (e?.code && e.code !== 1000) error = error || `close ${e.code} ${e.reason || ''}`; },
      },
    });
  } catch (e) {
    res.status(502).json({ error: 'connect', detail: String(e?.message || e).slice(0, 300) });
    return;
  }
  const connectSec = now();
  const CH = 3200, step = 100 / speed;
  const start = Date.now();
  for (let i = 0; i < pcm.length && !closed; i += CH) {
    session.sendRealtimeInput({ audio: { data: pcm.subarray(i, i + CH).toString('base64'), mimeType: 'audio/pcm;rate=16000' } });
    sent = Math.min(pcm.length, i + CH) / 32000;
    const due = start + ((i / CH) + 1) * step;
    const wait = due - Date.now();
    if (wait > 0) await sleep(wait);
  }
  const sentAt = now();
  try { session.sendRealtimeInput({ audioStreamEnd: true }); } catch (_) {}
  // 마지막 말이 돌아올 때까지 조금 기다려요 (조용하면 3초 뒤 끝)
  for (let idle = 0; idle < 30 && !closed; idle++) {
    const n = events.length;
    await sleep(250);
    if (events.length !== n) idle = 0;
    if (idle >= 12) break;
  }
  try { session.close(); } catch (_) {}
  res.status(200).json({ model: MODEL, key: key + 1, speed, audioSec, connectSec, sentAt, wallSec: now(), error, events });
}
