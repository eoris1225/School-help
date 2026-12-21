/*
 * POST /api/dgtoken → { token, expiresIn }
 * Deepgram 실시간 받아쓰기용 임시 토큰. 진짜 키(DEEPGRAM_API_KEY)는 서버에만 있어요.
 * 토큰은 연결할 때만 유효하면 돼요 (연결된 뒤엔 토큰이 만료돼도 계속 들어요).
 */
import { guard, quota } from './_lib.js';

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
let ready = { at: 0, ok: false, why: 'no-key', err: '' };
export async function dgReady() {
  if (!DG_KEY()) { ready = { at: 0, ok: false, why: 'no-key', err: '' }; return false; }
  // 된 건 10분, 안 된 건 1분만 기억해요 (키를 고치면 금방 다시 확인하게)
  if (Date.now() - ready.at < (ready.ok ? 600000 : 60000)) return ready.ok;
  let ok = false, why = '', err = '';
  try { await dgGrant(30); ok = true; } catch (e) {
    console.error('dgReady', e.status, e.message);
    // 401 = 키가 틀렸어요(복사 잘못·지운 키). 403 = 키 권한이 모자라요(Member 이상 필요)
    why = e.status === 401 ? 'bad-key' : e.status === 403 ? 'no-permission' : 'error';
    err = `${e.status || ''} ${String(e.message || '').slice(0, 120)}`.trim(); // Deepgram 이 준 오류 글 (키는 안 담겨요)
  }
  ready = { at: Date.now(), ok, why, err };
  return ok;
}
/** Deepgram 이 돌려준 오류 글. 개발용 화면(?dev)에서만 보여요 */
export const dgErr = () => ready.err;
/** 왜 Deepgram 을 못 쓰는지: '' (쓸 수 있음) · 'no-key' · 'no-permission' · 'error' */
export const dgWhy = () => ready.why;

export default async function handler(req, res) {
  if (!guard(req, res, { perMin: 90, needKey: false })) return; // 한 교실·발표장이 같은 IP 로 나가요. 30명이 한꺼번에 수업을 시작해도 안 막히게
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!(await quota(req, res, 'dgtoken'))) return; // 사용자(로그인)·IP 마다 하루 한도
  if (!DG_KEY()) { res.status(503).json({ error: 'no-key' }); return; }
  try {
    const j = await dgGrant(60);
    res.status(200).json({ token: j.access_token, expiresIn: j.expires_in });
  } catch (e) {
    console.error('dgtoken', e.status, e.message);
    res.status(502).json({ error: 'token-failed' });
  }
}
