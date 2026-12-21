/*
 * POST /api/token  { vocab: ["합계 출산율", ...] }
 * → { token, model, apiVersion, expiresAt }
 *
 * 실시간 받아쓰기(Gemini Live)는 폰이 Google 과 바로 연결해요. 그래야 말과 글자 사이가 짧아요.
 * 그때 진짜 키 대신 이 일회용 토큰을 써요. 한 번만 쓸 수 있고, 1분 안에 연결해야 하고,
 * 받아쓰기 모델·설정에 묶여 있어서 다른 데 쓸 수 없어요.
 */
import { guard, str, withKey, quota } from './_lib.js';

const MODEL = 'gemini-transcribe-live-1';
const VERSION = process.env.GEMINI_LIVE_API_VERSION || 'v1beta';

export default async function handler(req, res) {
  if (!guard(req, res, { perMin: 90 })) return; // 한 교실·발표장이 같은 IP: 30명이 한꺼번에 시작하고 9분마다 새 토큰을 받아도 안 막히게
  if (req.method !== 'POST') { res.status(405).end(); return; }
  if (!(await quota(req, res, 'token'))) return; // 사용자(로그인)·IP 마다 하루 한도
  // 교과서 낱말을 미리 알려 주면 "합계 출산율" 을 "합계 출산률" 로 잘못 듣는 일이 줄어요 (최대 1,000개)
  const vocab = (Array.isArray(req.body?.vocab) ? req.body.vocab : [])
    .map((v) => str(v, 40).trim()).filter(Boolean).slice(0, 300);
  const now = Date.now();
  const expiresAt = new Date(now + 12 * 60_000).toISOString(); // 한 번 연결은 10분까지라 12분이면 넉넉해요
  try {
    const token = await withKey((ai) => ai.authTokens.create({
      config: {
        uses: 1,
        expireTime: expiresAt,
        newSessionExpireTime: new Date(now + 60_000).toISOString(),
        liveConnectConstraints: {
          model: MODEL,
          config: {
            responseModalities: ['TEXT'],
            inputAudioTranscription: { languageCodes: ['ko-KR'], customVocabulary: vocab },
          },
        },
        httpOptions: { apiVersion: VERSION },
      },
    }));
    res.status(200).json({ token: token.name, model: MODEL, apiVersion: VERSION, expiresAt });
  } catch (e) {
    console.error('token', e?.status, e?.message);
    res.status(502).json({ error: 'token-failed' });
  }
}
