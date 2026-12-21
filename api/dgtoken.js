/*
 * POST /api/dgtoken → { token, expiresIn }
 * Deepgram 실시간 받아쓰기용 임시 토큰. 진짜 키(DEEPGRAM_API_KEY)는 서버에만 있어요.
 * 토큰은 연결할 때만 유효하면 돼요 (연결된 뒤엔 토큰이 만료돼도 계속 들어요).
 */
import { guard } from './_lib.js';

export const DG_KEY = () => process.env.DEEPGRAM_API_KEY || '';

export async function dgGrant(ttl = 60) {
  const r = await fetch('https://api.deepgram.com/v1/auth/grant', {
    method: 'POST', headers: { Authorization: `Token ${DG_KEY()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ttl_seconds: ttl }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw Object.assign(new Error(j.err_msg || j.message || 'grant ' + r.status), { status: r.status });
  return j;
}

/* 키가 있어도 권한(Member 이상)이 없으면 임시 토큰을 못 만들어요. 한 번 해 보고 10분 동안 기억해요.
   토큰 만들기는 돈이 안 들어요 */
let ready = { at: 0, ok: false, why: 'no-key' };
export async function dgReady() {
  if (!DG_KEY()) { ready = { at: 0, ok: false, why: 'no-key' }; return false; }
  if (Date.now() - ready.at < 600000) return ready.ok;
  let ok = false, why = '';
  try { await dgGrant(30); ok = true; } catch (e) {
    console.error('dgReady', e.status, e.message);
    // 401·403 = 키가 틀렸거나 Member 권한이 없어요. 키를 Member 이상으로 새로 만들어 바꿔 넣어야 해요
    why = e.status === 401 || e.status === 403 ? 'no-permission' : 'error';
  }
  ready = { at: Date.now(), ok, why };
  return ok;
}
/** 왜 Deepgram 을 못 쓰는지: '' (쓸 수 있음) · 'no-key' · 'no-permission' · 'error' */
export const dgWhy = () => ready.why;

export default async function handler(req, res) {
  if (!guard(req, res, { perMin: 12, needKey: false })) return;
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!DG_KEY()) { res.status(503).json({ error: 'no-key' }); return; }
  try {
    const j = await dgGrant(60);
    res.status(200).json({ token: j.access_token, expiresIn: j.expires_in });
  } catch (e) {
    console.error('dgtoken', e.status, e.message);
    res.status(502).json({ error: 'token-failed' });
  }
}
