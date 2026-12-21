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

const KEY = process.env.GEMINI_API_KEY;
export const ai = KEY ? new GoogleGenAI({ apiKey: KEY }) : null;
export const hasKey = !!KEY;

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
export function guard(req, res, { perMin = 20, needKey = true } = {}) {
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
  if (tooMany(ip + req.url, perMin)) { res.status(429).json({ error: 'too-many' }); return false; }
  if (needKey && !ai) { res.status(503).json({ error: 'no-key' }); return false; }
  return true;
}

export const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
