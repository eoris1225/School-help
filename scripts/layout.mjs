/*
 * 화면 겹침·잘림 검사.   node scripts/layout.mjs [WxH 조건…] [--shots 폴더]
 *
 * 여러 기기 크기와 나쁜 조건(긴 이름·긴 과목, 영어 화면, 자막 가장 크게, 어둡게, 카메라)에서
 * 홈 → 수업 → 과목 창 → 설정 → 사용 설명서 → 시연 수업 → 카메라 → 방금 1분 → 노트 칸마다 → 지난 수업을 돌며
 * 화면마다 scripts/layout-audit.js 로 재요:
 *   글자끼리 겹침 · 다른 것에 가려짐 · 화면/칸 밖으로 잘림 · 칸 안 글자 넘침 · 숨은 가로 밀림 · 44px 보다 작은 누르는 곳 · 깨진 그림
 * 하나라도 나오면 실패(종료 코드 1). 조건 없이 돌리면 아래 MATRIX 전부.
 */
import { createRequire } from 'node:module';
import { readFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const MATRIX = [
  '360x740 touch long en cap48', '375x667 touch', '390x844 touch dark long en', '740x360 touch long', '844x390 touch en cap48',
  '820x1180 touch long en cap48', '768x1024 touch', '800x1280 touch dark',
  '1024x768 touch dark long cap48', '1180x820 touch long en cap48', '1180x820 touch dark', '1280x800 touch long cap48',
  '1366x768 long en cap48', '1440x900 long en', '1920x1080 dark long',
];
const argv = process.argv.slice(2);
const si = argv.indexOf('--shots'), SHOTS = si >= 0 ? resolve(argv[si + 1]) : '';
const picked = argv.filter((a, i) => !a.startsWith('--') && (si < 0 || i !== si + 1));
const runs = picked.length ? [picked.join(' ')] : MATRIX;
if (SHOTS) await mkdir(SHOTS, { recursive: true });

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(ROOT, path === '/' ? 'index.html' : path);
  if (!file.startsWith(ROOT) || path.startsWith('/api/')) { res.writeHead(404).end(); return; } // AI 서버 없이: 번역이 안 올 때 모습까지 봐요
  try { res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(await readFile(file)); } catch { res.writeHead(404).end(); }
}).listen(0);
const U = `http://localhost:${server.address().port}/`;
const AUD = await readFile(join(ROOT, 'scripts/layout-audit.js'), 'utf8');
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
let bad = 0;

for (const run of runs) {
  const A = run.split(/\s+/), has = (f) => A.includes(f);
  const [w, h] = A[0].split('x').map(Number);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR', colorScheme: has('dark') ? 'dark' : 'light', hasTouch: has('touch'), isMobile: has('touch') && w < 700 });
  await ctx.grantPermissions(['camera', 'microphone']);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const S = { name: has('long') ? '남궁알렉산드라민준' : '김민준', loggedIn: true, onboarded: true, consent: true, theme: 'system',
    lang: has('en') ? 'en' : 'off', cap: has('cap48') ? 48 : 32, needs: [...(has('en') ? ['lang'] : []), ...(has('cap48') ? ['hear'] : [])],
    subject: has('long') ? '3교시 통합사회 저출산과 고령화 단원' : '' };
  await p.addInitScript((s) => { if (!localStorage.getItem('sudo.settings')) localStorage.setItem('sudo.settings', JSON.stringify(s)); }, S);
  const issues = {};
  const settle = () => p.waitForFunction(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations !== Infinity).length === 0, null, { timeout: 2500 }).catch(() => {});
  const shot = async (n) => {
    await settle();
    if (SHOTS) await p.screenshot({ path: join(SHOTS, `${A.join('_')}-${n}.png`) });
    const r = await p.evaluate(AUD); if (r.length) issues[n] = r;
  };
  await p.goto(U + '?speed=14&nosplash');
  await p.waitForTimeout(500); await shot('home');
  await p.click('[data-go=class]'); await shot('class');
  await p.click('[data-g=사회]'); await shot('class-sheet'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.click('#btnBack');
  await p.click('#btnHomeSet'); await shot('settings');
  await p.evaluate(() => { const s = document.querySelector('.sheet'); if (s) s.scrollTop = s.scrollHeight; }); await shot('settings-end');
  await p.click('.sheet [data-act=manual]'); await shot('manual');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.click('#btnHomeSet'); await p.click('.sheet [data-act=demo]');
  await p.waitForSelector('#live:not(.hidden)'); await p.waitForTimeout(2500); await shot('live');
  await p.waitForFunction(() => document.querySelectorAll('.cap:not(.interim)').length >= 12, null, { timeout: 60000 }).catch(() => {});
  await shot('live-12');
  await p.click('#btnCam'); await p.waitForTimeout(1500); await shot('camera'); await p.click('#btnCam'); await p.waitForTimeout(400);
  await p.click('#btnRecap'); await shot('recap'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.click('#btnEnd');
  await p.waitForSelector('#note:not(.hidden)', { timeout: 90000 }); await p.waitForTimeout(1200); await shot('note');
  for (const t of ['test', 'cards', 'sig', 'board']) {
    if (await p.locator(`[data-ntab=${t}]`).isVisible().catch(() => false)) { await p.click(`[data-ntab=${t}]`); await shot('note-' + t); }
  }
  await p.click('#note [data-act=back]'); await p.waitForTimeout(500); await shot('review');
  await p.click('#btnBack'); await p.waitForTimeout(400); await shot('home-after');
  const n = Object.values(issues).reduce((a, v) => a + new Set(v).size, 0) + errs.length;
  bad += n;
  console.log(`${n ? '실패' : '통과'}  ${run}${n ? '' : ''}`);
  for (const [k, v] of Object.entries(issues)) for (const x of new Set(v)) console.log(`        ${k}: ${x}`);
  for (const e of errs) console.log(`        페이지 오류: ${e}`);
  await ctx.close();
}
await browser.close(); server.close();
console.log(bad ? `\n문제 ${bad}개` : '\n겹침·잘림 없음');
process.exit(bad ? 1 : 0);
