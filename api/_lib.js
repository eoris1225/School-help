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
export async function withKey(fn, apiVersion) {
  let err;
  // 키를 돌아가며 써요: 키마다 1분 한도가 따로라서, 키가 여럿이면 번역·정리가 한도에 덜 걸려요
  const start = cur; cur = (cur + 1) % Math.max(1, KEYS.length);
  for (let n = 0; n < KEYS.length; n++) {
    const i = (start + n) % KEYS.length;
    try { return await fn(client(i, apiVersion)); }
    catch (e) { err = e; if (!retryable(e)) throw e; console.warn('key', i + 1, 'failed', e?.status, String(e?.message).slice(0, 80)); }
  }
  throw err;
}

// 쉼표로 여러 개. 같은 주소(Vercel 에서 페이지까지 열 때)는 따로 안 적어도 돼요
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://eoris1225.github.io')
  .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

const hits = new Map();
function tooMany(ip, perMin) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.at > 60_000) { hits.set(ip, { at: now, n: 1 }); return false; }
  return ++h.n > perMin;
}

/** 통과하면 true. 막으면 응답까지 보내고 false */
export function guard(req, res, { perMin = 20, needKey = true, bucket = '' } = {}) {
  const origin = req.headers.origin || '';
  let ok = false;
  try { ok = !!origin && (new URL(origin).host === req.headers.host || ORIGINS.includes(origin)); } catch { ok = false; }
  if (ok) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'content-type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(ok ? 204 : 403).end(); return false; }
  if (req.method === 'POST' && !ok) { res.status(403).json({ error: 'origin' }); return false; }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  // 일마다 따로 세요. 한 주소로 받아쓰기 분류·번역을 많이 부른 뒤에 수업 정리가 막히면 안 돼요.
  // 학교는 학생 여럿이 같은 IP 로 나가서 넉넉하게 잡아요
  if (tooMany(ip + req.url + '|' + bucket, perMin)) { res.status(429).json({ error: 'too-many' }); return false; }
  if (needKey && !ai) { res.status(503).json({ error: 'no-key' }); return false; }
  return true;
}

export const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
