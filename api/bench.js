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
import WebSocket from 'ws';
import { KEYS, client } from './_lib.js';
import { DG_KEY, dgGrant } from './dgtoken.js';

const HASH = 'c3c81ea7874a28f08292c8056d147483fd3d98592c33c38e86d2846b8af0e9a8';
const MODEL = 'gemini-transcribe-live-1';
const VERSION = process.env.GEMINI_LIVE_API_VERSION || 'v1beta';
function wavHead(n) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24); h.writeUInt32LE(32000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return h;
}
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

  // mode=batch: 실시간이 아니라 한 덩어리로 받아쓰기 (시끄러울 때 다시 받아쓰기 후보 비교용)
  if (url.searchParams.get('mode') === 'batch') {
    const wav = Buffer.concat([wavHead(pcm.length), pcm]);
    const t = Date.now();
    try {
      const r = await client(key).models.generateContent({
        model: url.searchParams.get('model') || 'gemini-3.5-flash-lite',
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: wav.toString('base64') } },
          { text: '이 수업 녹음에서 선생님 말을 들리는 그대로 한국어로 받아 적어요. 설명·요약·따옴표 없이 받아 적은 글만 써요.' + (vocab.length ? ` 나올 수 있는 낱말: ${vocab.join(', ')}` : '') }] }],
      });
      res.status(200).json({ mode: 'batch', audioSec, wallSec: (Date.now() - t) / 1000, usage: r.usageMetadata, events: [{ at: 0, sent: audioSec, text: r.text, final: true }], connectSec: 0, speed: 1, error: null });
    } catch (e) { res.status(502).json({ error: String(e?.message || e).slice(0, 300) }); }
    return;
  }
  // mode=dg: Deepgram 녹음 파일 받아쓰기 / mode=dglive: 앱과 똑같이 임시 토큰 + 실시간 연결
  const DG_Q = (extra = '') => 'model=nova-3&language=ko&smart_format=true&punctuate=true' + (url.searchParams.get('dia') === '1' ? '&diarize=true' : '')
    + vocab.map((v) => '&keyterm=' + encodeURIComponent(v)).join('') + extra;
  if (url.searchParams.get('mode') === 'dg') {
    if (!DG_KEY()) { res.status(503).json({ error: 'no-dg-key' }); return; }
    const t = Date.now();
    const r = await fetch('https://api.deepgram.com/v1/listen?' + DG_Q(), { method: 'POST', headers: { Authorization: `Token ${DG_KEY()}`, 'content-type': 'audio/wav' }, body: Buffer.concat([wavHead(pcm.length), pcm]) });
    const j = await r.json().catch(() => ({}));
    const alt = j.results?.channels?.[0]?.alternatives?.[0] || {};
    res.status(r.ok ? 200 : 502).json({ mode: 'dg', audioSec, wallSec: (Date.now() - t) / 1000, connectSec: 0, speed: 1, error: r.ok ? null : JSON.stringify(j).slice(0, 300),
      words: (alt.words || []).map((w) => [w.punctuated_word || w.word, w.speaker, w.start]), events: [{ at: 0, sent: audioSec, text: alt.transcript || '', final: true }] });
    return;
  }
  if (url.searchParams.get('mode') === 'dglive') {
    if (!DG_KEY()) { res.status(503).json({ error: 'no-dg-key' }); return; }
    let tok;
    try { tok = (await dgGrant(30)).access_token; } catch (e) { res.status(502).json({ error: 'grant', detail: e.message }); return; }
    const t0 = Date.now(), events = [];
    const now = () => (Date.now() - t0) / 1000;
    let sent = 0, error = null, closed = false;
    const ws = new WebSocket('wss://api.deepgram.com/v1/listen?' + DG_Q('&encoding=linear16&sample_rate=16000&channels=1&interim_results=true&endpointing=300&utterance_end_ms=1000'), ['bearer', tok]);
    ws.on('message', (d) => {
      let m; try { m = JSON.parse(d.toString()); } catch { return; }
      if (m.type !== 'Results') return;
      const tr = m.channel?.alternatives?.[0]?.transcript || '';
      if (tr) events.push({ at: now(), sent, text: tr, final: !!m.is_final, sf: !!m.speech_final, spk: (m.channel.alternatives[0].words || []).map((w) => w.speaker) });
    });
    ws.on('close', (c, r) => { closed = true; if (c !== 1000) error = error || `close ${c} ${r}`; });
    ws.on('error', (e) => { error = String(e.message || e); });
    try { await new Promise((ok, no) => { ws.once('open', ok); ws.once('error', no); ws.once('unexpected-response', (_, r) => no(new Error('http ' + r.statusCode))); }); }
    catch (e) { res.status(502).json({ error: 'connect', detail: String(e.message) }); return; }
    const connectSec = now(), CH = 3200, step = 100 / speed, start = Date.now();
    for (let i = 0; i < pcm.length && !closed; i += CH) {
      ws.send(pcm.subarray(i, i + CH)); sent = Math.min(pcm.length, i + CH) / 32000;
      const wait = start + ((i / CH) + 1) * step - Date.now(); if (wait > 0) await sleep(wait);
    }
    const sentAt = now();
    try { ws.send(JSON.stringify({ type: 'CloseStream' })); } catch (_) {}
    for (let k = 0; k < 40 && !closed; k++) await sleep(250);
    try { ws.close(); } catch (_) {}
    res.status(200).json({ mode: 'dglive', speed, audioSec, connectSec, sentAt, wallSec: now(), error, events });
    return;
  }
  // mode=clova: 네이버 CLOVA Speech 장문 인식(로컬 파일, 동기). 키가 Vercel 에 있을 때만
  if (url.searchParams.get('mode') === 'clova') {
    const base = process.env.CLOVA_SPEECH_INVOKE_URL, secret = process.env.CLOVA_SPEECH_SECRET;
    if (!base || !secret) { res.status(503).json({ error: 'no-clova-key' }); return; }
    const fd = new FormData();
    fd.append('media', new Blob([wavHead(pcm.length), pcm], { type: 'audio/wav' }), 'a.wav');
    fd.append('params', JSON.stringify({ language: 'ko-KR', completion: 'sync', fullText: true, wordAlignment: false,
      noiseFiltering: url.searchParams.get('nf') !== '0',
      diarization: { enable: url.searchParams.get('dia') === '1' },
      ...(vocab.length ? { boostings: [{ words: vocab.join(',') }] } : {}) }));
    const t = Date.now();
    const r = await fetch(base.replace(/\/$/, '') + '/recognizer/upload', { method: 'POST', headers: { 'X-CLOVASPEECH-API-KEY': secret }, body: fd });
    const j = await r.json().catch(() => ({}));
    res.status(r.ok ? 200 : 502).json({ mode: 'clova', status: r.status, audioSec, wallSec: (Date.now() - t) / 1000, connectSec: 0, speed: 1,
      error: r.ok ? null : JSON.stringify(j).slice(0, 300),
      segments: (j.segments || []).map((g) => ({ start: g.start / 1000, end: g.end / 1000, text: g.text, speaker: g.speaker?.label })),
      events: [{ at: 0, sent: audioSec, text: j.text || '', final: true }] });
    return;
  }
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
