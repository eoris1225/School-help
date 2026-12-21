/*
 * 서버 함수 공통. Vercel 에 올리면 api/ 아래 파일이 주소가 돼요 (_ 로 시작하는 이 파일은 빼고).
 *
 * 키(GEMINI_API_KEY)는 여기에만 있어요. 폰에는 10분짜리 일회용 토큰만 가요.
 * 공개 주소라 아무나 부를 수 있으니 세 겹으로 막아요:
 *   1) 우리 사이트에서 온 요청만 (Origin)
 *   2) 한 사람(IP)이 1분에 부를 수 있는 횟수
 *   3) 보내는 글·사진 크기 제한
 * 그래도 Google AI Studio 에서 결제 한도를 꼭 걸어 두세요.
 */
import { GoogleGenAI } from '@google/genai';

// 예비 키: GEMINI_API_KEY_2 … GEMINI_API_KEY_9 를 넣어 두면 앞 키가 한도·장애로 막혔을 때 다음 키로 넘어가요
export const KEYS = [process.env.GEMINI_API_KEY, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => process.env['GEMINI_API_KEY_' + n])].filter(Boolean);
const clients = new Map();
export function client(i = 0, apiVersion) {
  const k = i + '|' + (apiVersion || '');
  if (!clients.has(k)) clients.set(k, new GoogleGenAI({ apiKey: KEYS[i], ...(apiVersion ? { httpOptions: { apiVersion } } : {}) }));
  return clients.get(k);
}
export const ai = KEYS.length ? client(0) : null;
export const hasKey = KEYS.length > 0;

// 한도 초과(429)·키 문제(400 키 오류, 401, 403)·서버 장애(5xx)면 다음 키로
let cur = 0;
const retryable = (e) => {
  const st = +(e?.status || e?.code || 0), m = String(e?.message || '');
  return st === 429 || st === 401 || st === 403 || st >= 500 || /RESOURCE_EXHAUSTED|API_KEY_INVALID|quota/i.test(m);
};
// 제공사가 '하루 한도'로 막은 키. 30분 동안은 건너뛰어서 매번 그 키에서 시간을 잃지 않아요
const perDay = (e) => /per ?day|PerDay|daily/i.test(String(e?.message || ''));
const dayDead = new Map();
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
export async function withKey(fn, apiVersion, skip) {
  let err, allDay = true;
  // 키를 돌아가며 써요: 키마다 1분 한도가 따로라서, 키가 여럿이면 번역·정리가 한도에 덜 걸려요
  const start = cur; cur = (cur + 1) % Math.max(1, KEYS.length);
  const now = Date.now();
  const order = [...Array(KEYS.length).keys()].map((n) => (start + n) % KEYS.length);
  // 하루 한도에 걸린 키는 뒤로 (다른 키가 다 막혔을 때만 다시 시도)
  // skip: 앱이 '연결은 되는데 글자가 안 온' 키 번호(하루 한도로 보여요). 다른 키를 먼저 쓰고, 다 막혔을 때만 다시 써요
  const avoid = new Set(Array.isArray(skip) ? skip : []);
  const live = order.filter((i) => !(dayDead.get(i) > now) && !avoid.has(i)), dead = order.filter((i) => dayDead.get(i) > now || avoid.has(i));
  for (let pass = 0; pass < 2; pass++) {
    for (const i of pass ? live : [...live, ...dead]) {
      try { const r = await fn(client(i, apiVersion), i); dayDead.delete(i); return r; }
      catch (e) {
        err = e; if (!retryable(e)) throw e;
        if (perDay(e)) dayDead.set(i, Date.now() + 30 * 60_000); else allDay = false;
        console.warn('key', i + 1, 'failed', e?.status, perDay(e) ? 'per-day' : 'retry', String(e?.message).slice(0, 80));
      }
    }
    // 모든 키가 '1분 한도'에만 걸렸으면 2초 쉬고 한 번 더 돌아요 (하루 한도면 기다려도 소용없어요)
    if (allDay || !live.length) break;
    await wait(2000);
  }
  // 화면에 '오늘 다 썼어요'를 보여도 되는지: 모든 키가 하루 한도일 때만
  if (err && typeof err === 'object') err.allDay = allDay;
  throw err;
}

// 쉼표로 여러 개. 같은 주소(Vercel 에서 페이지까지 열 때)는 따로 안 적어도 돼요
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://eoris1225.github.io')
  .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

const hits = new Map();
function tooMany(key, perMin) {
  const now = Date.now();
  // 오래된 줄은 지워요 (표가 끝없이 커지지 않게)
  if (hits.size > 5000) for (const [k, h] of hits) if (now - h.at > 120_000) hits.delete(k);
  const h = hits.get(key);
  if (!h || now - h.at > 60_000) { hits.set(key, { at: now, n: 1 }); return false; }
  return ++h.n > perMin;
}
export const ipOf = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';

/** 통과하면 true. 막으면 응답까지 보내고 false */
export function guard(req, res, { perMin = 20, needKey = true, bucket = '' } = {}) {
  const origin = req.headers.origin || '';
  let ok = false;
  try { ok = !!origin && (new URL(origin).host === req.headers.host || ORIGINS.includes(origin)); } catch { ok = false; }
  if (ok) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(ok ? 204 : 403).end(); return false; }
  if (req.method === 'POST' && !ok) { res.status(403).json({ error: 'origin' }); return false; }
  const ip = ipOf(req);
  // 일마다 따로 세요. 한 주소로 받아쓰기 분류·번역을 많이 부른 뒤에 수업 정리가 막히면 안 돼요.
  // 학교는 학생 여럿이 같은 IP 로 나가서 넉넉하게 잡아요.
  // 주소 뒤 ?글자 는 빼고 세요 (/api/ai?1, /api/ai?2 로 한도를 피하지 못하게)
  let path = '/';
  try { path = new URL(req.url || '/', 'http://x').pathname; } catch { path = '/'; }
  if (tooMany(ip + path + '|' + bucket, perMin)) { res.status(429).json({ error: 'too-many' }); return false; }
  if (needKey && !ai) { res.status(503).json({ error: 'no-key' }); return false; }
  return true;
}

export const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);

/* ---- 누가 부르는지 + 하루 한도 ----
   로그인한 학생: 요청에 Supabase 로그인 토큰(Authorization: Bearer)이 와요. Supabase 에 물어 진짜인지 확인하고
   (5분 기억), 사용자마다 하루 한도를 DB 함수 bump_usage 로 세요 (supabase/schema.sql. 본인 수만 늘릴 수 있고 줄이지 못해요).
   그 함수가 아직 없으면 이 서버 메모리로 세요.
   로그인 없이 쓰는 학생: IP 마다 하루 한도 (학교는 여럿이 같은 IP 라 넉넉하게). 브라우저 밖에서 부르는 걸
   완전히 막지는 못해요. 그래서 비싼 일(정리·사진·받아쓰기 토큰)은 로그인보다 한도를 낮게 둬요 */
const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), SB_ANON = process.env.SUPABASE_ANON_KEY || '';
// 하루 한도 (횟수). 50분 수업을 하루 7교시 들어도 남게 잡았어요 (Gemini 받아쓰기는 9분마다 새 토큰, Deepgram 은 30분마다).
// IP 는 한 학교 학생 여럿이 같이 나가서 싼 일(sort·tr)은 크게
export const DAILY = {
  user: { note: 40, print: 30, vocab: 100, trlist: 400, tr: 4000, sort: 8000, line: 800, term: 800, token: 200, dgtoken: 150, clova: 6000 },
  ip: { note: 150, print: 60, vocab: 300, trlist: 1500, tr: 50000, sort: 100000, line: 2000, term: 2000, token: 600, dgtoken: 400, clova: 20000 },
};
const users = new Map();
async function whoIs(req) {
  const m = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  if (!m || !SB_URL || !SB_ANON) return null;
  const tok = m[1].trim().slice(0, 4096), now = Date.now();
  const c = users.get(tok);
  if (c && now - c.at < 300_000) return c.id ? { id: c.id, tok } : null;
  let id = '';
  try {
    const r = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: SB_ANON, Authorization: 'Bearer ' + tok } });
    if (r.ok) id = String((await r.json())?.id || '');
  } catch { id = ''; }
  if (users.size > 5000) users.clear();
  users.set(tok, { at: now, id });
  return id ? { id, tok } : null;
}
const day = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // 한국 날짜로 하루
const counts = new Map();
function bumpLocal(key, cost) {
  const k = day() + '|' + key;
  if (counts.size > 20000) for (const x of counts.keys()) if (!x.startsWith(day())) counts.delete(x);
  const n = (counts.get(k) || 0) + cost; counts.set(k, n); return n;
}
let rpcMissing = 0;
async function bumpUser(u, task, cost) {
  if (Date.now() - rpcMissing > 600_000) {
    try {
      const r = await fetch(SB_URL + '/rest/v1/rpc/bump_usage', { method: 'POST',
        headers: { apikey: SB_ANON, Authorization: 'Bearer ' + u.tok, 'content-type': 'application/json' },
        body: JSON.stringify({ p_task: task, p_cost: cost }) });
      if (r.ok) { const n = await r.json(); if (Number.isFinite(+n)) return +n; }
      else if (r.status === 404) rpcMissing = Date.now(); // 함수가 아직 없어요. 10분 동안은 메모리로 세요
    } catch { /* 아래 메모리로 */ }
  }
  return bumpLocal('u:' + u.id + '|' + task, cost);
}
/** 하루 한도 안이면 true. 넘으면 429 를 보내고 false */
export async function quota(req, res, task, cost = 1) {
  // 하루 한도는 기본으로 꺼져 있어요 (시연·발표 때 막히지 않게). Vercel 환경 변수 DAILY_LIMITS=on 일 때만 켜져요
  if (process.env.DAILY_LIMITS !== 'on') return true;
  const u = await whoIs(req);
  const n = u ? await bumpUser(u, task, cost) : bumpLocal('ip:' + ipOf(req) + '|' + task, cost);
  const cap = (u ? DAILY.user : DAILY.ip)[task] ?? (u ? 1000 : 3000);
  if (n > cap) { res.status(429).json({ error: 'quota-day' }); return false; }
  return true;
}
