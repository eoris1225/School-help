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
