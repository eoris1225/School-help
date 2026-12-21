/*
 * 뭐래 검사.   node scripts/check.mjs [--shots]
 *
 * 브라우저를 진짜로 띄워서 재요. 눈으로 "괜찮네" 하지 않고 숫자로 확인해요.
 *
 *   1) 계산      날짜 바꾸기, 부르는 말(민준아/지우야), 신호 규칙
 *   2) 시연      1분 가상 수업을 빨리 돌려서 별표·할 일·호명이 제대로 잡히는지
 *   3) 진짜 듣기  마이크 대신 가짜 음성 인식을 끼워서 실제 흐름을 타 보기
 *   4) 노트      빈칸 복습, 캘린더 버튼, 다시 열어도 남아 있는지
 *   5) 좁은 화면  320 폭 + 가장 큰 자막에서 옆으로 삐져나간 게 있는지 (좌표로)
 *   6) 대비      밝게·어둡게 모두 글씨 대비 4.5 이상인지
 *
 * --shots 를 붙이면 README 에 넣는 화면을 docs/shots/ 에 찍어요.
 */
import { createRequire } from 'node:module';
// 전역으로 깔린 playwright 도 찾게 require 로 불러요
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const SHOTS = process.argv.includes('--shots');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };

const missing = new Set();
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(ROOT, path === '/' ? 'index.html' : path);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  // api/ 는 GitHub Pages 처럼 없는 셈 쳐요 (AI 서버 흉내는 검사마다 p.route 로 따로 내요)
  let body;
  try { if (path.startsWith('/api/')) throw 0; body = await readFile(file); } catch { if (path.startsWith('/assets/')) missing.add(path); res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/`;

let fails = 0;
const ok = (cond, msg, extra = '') => { console.log(`  ${cond ? '통과' : '실패'}  ${msg}${cond ? '' : '  ← ' + extra}`); if (!cond) fails++; };
const section = (t) => console.log(`\n=== ${t} ===`);

// 가짜 마이크(삐 소리)를 줘요. AI 받아쓰기 검사가 실제 오디오 처리 경로를 타게요
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function page(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: opts.dpr || 1, colorScheme: opts.scheme || 'light', ...opts.ctx });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts|jsdelivr|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  // 빠진 파일은 주소로 잡아요. AI 서버(/api)가 없는 건 GitHub Pages 와 같은 정상 상황이에요
  p.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(URL0) && !r.url().includes('/api/')) errors.push(`${r.status()} ${r.url()}`); });
  if (opts.init) await p.addInitScript(opts.init);
  // 지금 화면은 로그인(이름) → 첫 설정(선생님께 말씀드리기) → 홈 순서예요. 검사는 대부분 그다음부터 봐요
  if (!opts.fresh) await p.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem('sudo.settings') || '{}');
    if (!('loggedIn' in s)) localStorage.setItem('sudo.settings', JSON.stringify({ name: '김민준', loggedIn: true, onboarded: true, consent: true, ...s }));
  });
  await p.goto(URL0 + (opts.query || ''));
  return p;
}

// 시연은 설정 안 '1분 시연 보기'에 있어요 (수업 시작 화면은 과목 고르기만)
async function demo(p) {
  await p.click('#btnHomeSet');
  await p.click('.sheet [data-act=demo]');
}

/* ---------------------------------------------------------------- 1 */
section('계산');
{
  const p = await page();
  const r = await p.evaluate(() => {
    const { parseDue, dueText, given, ya, RULES, tokens } = window.__sudo;
    const base = new Date(2026, 11, 21); // 2026-12-21 월요일
    const d = (s) => dueText(parseDue(s, base));
    return {
      nextFri: d('보고서를 다음 주 금요일까지 제출하세요'),
      fri: d('금요일까지 내세요'),
      thisMon: d('월요일까지'),
      afterNext: d('다다음 주 수요일에 발표해요'),
      tomorrow: d('내일까지 가져와요'),
      md: d('12월 30일까지'),
      md2: d('3월 2일 개학하면 내요'),
      day15: d('15일까지 내요'),
      nextClass: d('다음 시간까지 준비물 챙겨요'),
      none: parseDue('오늘은 출산율을 배워요', base),
      call: [ya('민준'), ya('지우'), ya('서연'), ya('하늘'), given('김민준'), given('민준'), given('남궁민수')],
      exam: ['이거 시험에 나와요', '꼭 외워 두세요', '별표 쳐 두세요'].map((s) => RULES.exam.test(s)),
      notExam: ['오늘은 날씨가 좋네요', '교과서 128쪽 펴 주세요'].map((s) => RULES.exam.test(s)),
      task: ['수행평가 공지할게요', '준비물로 색연필 가져오세요'].map((s) => RULES.task.test(s)),
      tok: tokens('우리나라 합계 출산율은 0.7명대로 세계에서 가장 낮은 수준이에요'),
    };
  });
  ok(r.nextFri === '1/1 (금)', '"다음 주 금요일까지" → 1/1 (금), 해를 넘어가도', r.nextFri);
  ok(r.fri === '12/25 (금)', '"금요일까지" → 이번 주 금요일', r.fri);
  ok(r.thisMon === '12/21 (월)', '"월요일까지" 를 월요일에 들으면 → 오늘', r.thisMon);
  ok(r.afterNext === '1/6 (수)', '"다다음 주 수요일" → 1/6 (수)', r.afterNext);
  ok(r.tomorrow === '12/22 (화)', '"내일까지" → 12/22 (화)', r.tomorrow);
  ok(r.md === '12/30 (수)', '"12월 30일까지" → 12/30 (수)', r.md);
  ok(r.md2 === '3/2 (화)', '"3월 2일" 은 지난 3월이 아니라 다음 3월', r.md2);
  ok(r.day15 === '1/15 (금)', '"15일까지" 가 이미 지났으면 다음 달', r.day15);
  ok(r.nextClass === '다음 수업 시간', '"다음 시간" 은 날짜를 지어내지 않고 말로', r.nextClass);
  ok(r.none === null, '날짜 말이 없으면 아무것도 안 만들어요', JSON.stringify(r.none));
  ok(r.call.join(',') === '아,야,아,아,민준,민준,궁민수', '부르는 말: 민준아 · 지우야 · 서연아 · 하늘아, 성 떼기', r.call.join(','));
  ok(r.exam.every(Boolean), '시험 신호를 잡아요', r.exam);
  ok(!r.notExam.some(Boolean), '평범한 말은 시험 신호가 아니에요', r.notExam);
  ok(r.task.every(Boolean), '과제·준비물 신호를 잡아요', r.task);
  ok(r.tok.includes('출산율') && r.tok.includes('합계') && !r.tok.includes('수준이에요'), '낱말에서 조사·어미를 떼요', r.tok.join(' '));
  await p.context().close();
}

/* ---------------------------------------------------------------- 2, 4 */
section('시연 → 노트');
{
  const p = await page({ query: '?speed=14', dpr: SHOTS ? 2 : 1 });
  if (SHOTS) { await mkdir(join(ROOT, 'docs/shots'), { recursive: true }); await p.waitForTimeout(600); await p.screenshot({ path: join(ROOT, 'docs/shots/start.png') }); }
  {
    const hb = await p.locator('.homebtns .homebtn').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return [b.querySelector('b').textContent.trim(), r.height, r.width]; }));
    ok(hb.map((x) => x[0]).join() === '지난 수업,수업 시작' && hb.every((x) => x[1] >= 44 && x[2] >= 44), '홈은 버튼 두 개 (지난 수업 · 수업 시작), 누르기 충분히 커요', JSON.stringify(hb));
  }
  await p.click('[data-go=class]');
  await p.fill('#inSubject', '3교시 사회');
  await demo(p);
  await p.waitForSelector('#live:not(.hidden)');
  ok(await p.locator('#setup').isHidden(), '수업 중에는 시작 화면을 숨겨서 자막 칸을 넓게 써요');
  await p.waitForFunction(() => document.querySelectorAll('.cap.name').length > 0, null, { timeout: 30000 });
  const flashed = await p.evaluate(() => document.querySelector('#flash').classList.contains('go'));
  ok(flashed, '내 이름이 나오면 화면이 깜빡여요');
  const toastName = await p.locator('.toast.name').first().textContent().catch(() => '');
  ok(/민준, 선생님이 불렀어요/.test(toastName), '"민준, 선생님이 불렀어요" 알림', toastName);

  await p.waitForFunction(() => document.querySelectorAll('.cap:not(.interim)').length >= 14, null, { timeout: 30000 });
  const dup = await p.evaluate(() => { const c = [...document.querySelectorAll('.cap')].map((e) => e.textContent); return c.length - new Set(c).size; });
  ok(dup === 0, '확정된 줄이 회색 줄로 한 번 더 보이지 않아요', dup);
  const dueImg = await p.evaluate(() => Math.max(0, ...[...document.querySelectorAll('img')].filter((i) => i.offsetParent && !i.closest('.waiting,.empty,.brand-mark')).map((i) => i.getBoundingClientRect().width)));
  ok(dueImg <= 32, '목록 안 그림은 32 이하 (커다란 그림이 튀어나오지 않아요)', dueImg);
  // 시연이 다 끝날 때까지 기다려요 (마지막 할 일이 뒤쪽에 나와요)
  await p.waitForFunction(() => /시연이 끝났어요/.test(document.querySelector('#toasts').textContent), null, { timeout: 60000 });
  const counts = await p.evaluate(() => ['cExam', 'cTask', 'cName'].map((id) => +document.getElementById(id).textContent));
  ok(counts[0] === 3, '시험 신호 3개 (출산율, 7·14·20, 잡담하다 흘린 시험 범위)', counts[0]);
  ok(counts[1] === 2, '할 일 2개 ("수행평가 공지" + "보고서 금요일까지" 는 하나로 합침)', counts[1]);
  ok(counts[2] === 1, '호명 1번', counts[2]);

  await p.click('#btnRecap');
  const recapLines = await p.locator('.recap p').count();
  ok(recapLines > 0, '방금 1분 보기에 최근 줄이 나와요', recapLines);
  if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: join(ROOT, 'docs/shots/recap.png') }); }
  await p.click('.sheet [data-close] >> nth=0');
  ok(await p.locator('#scrim').waitFor({ state: 'hidden', timeout: 2000 }).then(() => true, () => false), '닫기를 누르면 팝업이 닫혀요');

  await p.click('#btnEnd');
  const noteImg = await p.evaluate(() => Math.max(...[...document.querySelectorAll('#note img')].filter((i) => !i.closest('.empty,.photos')).map((i) => i.getBoundingClientRect().width)));
  ok(noteImg <= 32, '노트 안 그림도 32 이하', noteImg);
  const due = await p.locator('#note .due').first().textContent();
  ok(/\(금\)까지/.test(due), '노트의 할 일에 실제 요일이 찍혀요', due);
  ok(await p.locator('#note [data-act=ics]').count() === 1, '날짜가 있는 할 일만 캘린더 버튼이 있어요');
  const quiz = await p.locator('.quiz li').count();
  ok(quiz === 2, '빈칸 복습 2문제', quiz);
  const answers = await p.locator('.blank').allTextContents();
  ok(answers.every((a) => a && !/민준/.test(a)), '빈칸 답에 내 이름이 들어가지 않아요', answers.join(','));
  ok(answers.join(',') === '합계 출산율,초고령 사회', '빈칸은 수업의 핵심 용어를 통째로 (합계 출산율, 초고령 사회)', answers.join(','));
  console.log('       빈칸 답:', answers.join(', '));
  // 노트도 칸으로 나눠서 페이지는 스크롤하지 않아요. 칸 안에서만 내려요
  const noteOver = [];
  for (const t of ['sum', 'test', 'cards', 'sig', 'board']) {
    await p.click(`[data-ntab=${t}]`);
    const m = await p.evaluate((t) => ({ page: document.scrollingElement.scrollHeight - innerHeight, shown: !document.querySelector(`[data-npane=${t}]`).classList.contains('hidden'), panes: document.querySelectorAll('.npane:not(.hidden)').length }), t);
    if (m.page > 2 || !m.shown || m.panes !== 1) noteOver.push(`${t} ${JSON.stringify(m)}`);
  }
  ok(!noteOver.length, '노트는 정리·문제·카드·시험·할 일·자막 칸으로 나뉘고 페이지 스크롤이 없어요', noteOver.join(', '));
  await p.click('[data-ntab=test]');
  ok(await p.locator('[data-act=pshoot]').count() === 0, 'AI 서버가 없으면 학습지 찍기 버튼은 숨겨요');
  await p.click('[data-act=psample]');
  const pr = await p.evaluate(() => ({ n: document.querySelectorAll('.paper .pblank').length, help: document.querySelector('#printSec > .help').textContent }));
  ok(pr.n === 7 && /수업에서 찾은 것 6개/.test(pr.help), '예시 학습지: 빈칸 7개 중 6개를 수업 자막과 이어요', JSON.stringify(pr));
  const d1 = await p.locator('#pDetail').textContent();
  ok(/은 여성 한 명이/.test(d1) && !/합계 출산율/.test(d1) && !(await p.locator('#pDetail .pans').count()), '빈칸을 고르면 근거 자막이 나오고, 답은 (근거 자막 속 낱말까지) 아직 가려져 있어요', d1.slice(0, 80));
  await p.click('#pDetail [data-act=pans]');
  ok((await p.locator('#pDetail .pans').textContent()) === '합계 출산율', '"답 보기" 를 누르면 답이 보여요');
  await p.click('.paper .pblank >> nth=6');
  ok(/근거를 못 찾았어요/.test(await p.locator('#pDetail').textContent()) && !(await p.locator('#pDetail [data-act=pans]').count()), '수업에 근거가 없는 칸은 답을 지어내지 않아요');
  if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: join(ROOT, 'docs/shots/note.png'), fullPage: true }); }
  await p.locator('.blank').first().click();
  ok(await p.locator('.blank.open').count() === 1, '빈칸을 누르면 답이 보여요');

  await p.click('[data-ntab=sig]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=ics]')]);
  ok(/^due-\d{8}\.ics$/.test(dl.suggestedFilename()), '캘린더 파일을 "due-날짜.ics" 이름으로 받아요', dl.suggestedFilename());
  const icsText = await readFile(await dl.path(), 'utf8');
  ok(/DTSTART;VALUE=DATE:\d{8}/.test(icsText) && icsText.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), '캘린더 파일의 날짜가 맞고 한 줄이 75바이트 안이에요');

  await p.reload();
  ok(await p.locator('#pastList .past-row').count() === 1, '다시 열어도 지난 노트가 남아 있어요');
  await p.context().close();
}

/* ---------------------------------------------------------------- 3 */
section('진짜 듣기 (가짜 음성 인식으로)');
{
  // 크롬 음성 인식 자리에 가짜를 끼워요. start 하면 정해 둔 말을 차례로 돌려줘요
  const init = () => {
    const said = ['자 이번 단원 중요해요 시험에 나옵니다', '숙제는 모레까지 내세요'];
    window.SpeechRecognition = class {
      start() {
        said.forEach((text, i) => setTimeout(() => {
          const r = [{ transcript: text }]; r.isFinal = true;
          this.onresult?.({ resultIndex: 0, results: [r] });
        }, 200 + i * 200));
      }
      stop() {}
    };
  };
  // 처음 켠 사람: 이름 → 첫 설정(선생님께 말씀드리기 체크) → 홈
  const p = await page({ init, fresh: true });
  ok(await p.locator('[data-pane=login]').isVisible(), '처음 켜면 이름부터 물어요');
  await p.click('#btnLogin');
  ok(await p.locator('#fUser.nudge').count() === 1 && await p.locator('[data-pane=login]').isVisible(), '이름이 없으면 넘어가지 않고 그 칸을 짚어 줘요');
  await p.fill('#inUser', '김민준');
  await p.click('#btnLogin');
  await p.click('#btnOnboard');
  ok(await p.locator('[data-pane=onboard]').isVisible() && await p.locator('#consentRow.nudge').count() === 1, '선생님께 말씀드린다고 체크 안 하면 시작 안 하고 그 칸을 짚어 줘요');
  await p.check('#inConsent');
  await p.click('#btnOnboard');
  ok(await p.locator('[data-pane=home]').isVisible(), '체크하면 홈으로 가요');
  ok(await p.locator('#srWarn').isHidden(), '음성 인식이 있으면 경고가 안 떠요');
  await p.click('[data-go=class]');
  await p.click('#btnStart');
  await p.waitForFunction(() => document.querySelectorAll('.cap:not(.interim)').length === 2, null, { timeout: 5000 });
  const types = await p.evaluate(() => [...document.querySelectorAll('.cap:not(.interim)')].map((c) => c.className));
  ok(/exam/.test(types[0]) && /task/.test(types[1]), '들은 말이 자막이 되고 신호도 잡혀요', types.join(' | '));
  await p.click('#btnPause');
  ok((await p.textContent('#recLabel')) === '멈춤', '잠깐 멈추면 "멈춤" 으로 바뀌어요');
  await p.context().close();
}
{
  const p = await page({ init: () => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } });
  await p.click('[data-go=class]');
  ok(await p.locator('#srWarn').isVisible(), '음성 인식이 없는 브라우저에서는 크롬으로 열라고 알려요');
  await p.context().close();
}

/* ---------------------------------------------------------------- 5 */
section('좁은 화면 (320 폭, 자막 가장 크게)');
for (const scheme of ['light', 'dark']) {
  const p = await page({ query: '?speed=20', scheme, ctx: { viewport: { width: 320, height: 640 } } });
  await p.evaluate(() => localStorage.setItem('sudo.settings', JSON.stringify({ cap: 48 })));
  await p.reload();
  const over = () => p.evaluate(() => {
    const W = document.documentElement.clientWidth, bad = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('.hidden') || el.closest('svg') || el.closest('.captions')) continue;
      // 옆으로 밀어서 보는 줄(노트 칸 고르기 등) 안은 그 줄이 화면 안이면 괜찮아요
      let sc = el.parentElement; while (sc && !['auto', 'scroll'].includes(getComputedStyle(sc).overflowX)) sc = sc.parentElement;
      if (sc && sc !== document.documentElement && sc !== document.body) { const q = sc.getBoundingClientRect(); if (q.left >= -0.5 && q.right <= W + 0.5) continue; }
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > W + 0.5 || r.left < -0.5)) bad.push(`${el.tagName.toLowerCase()}.${el.className}`.slice(0, 50));
    }
    // 자막은 세로로 흐르는 칸이라 줄이 안 넘치는지만 봐요
    const cap = document.querySelector('.captions');
    if (cap && cap.scrollWidth > cap.clientWidth + 1) bad.push('captions 가로 넘침');
    return { bad: [...new Set(bad)].slice(0, 6), scroll: document.documentElement.scrollWidth > W };
  });
  let r = await over();
  ok(!r.bad.length && !r.scroll, `[${scheme}] 시작 화면`, r.bad.join(', '));
  await demo(p);
  await p.waitForFunction(() => document.querySelectorAll('.cap:not(.interim)').length >= 14, null, { timeout: 30000 });
  r = await over();
  ok(!r.bad.length && !r.scroll, `[${scheme}] 수업 중`, r.bad.join(', '));
  const tapSmall = await p.evaluate(() => [...document.querySelectorAll('#live button')].filter((b) => {
    const r = b.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44);
  }).map((b) => b.id || b.className));
  ok(!tapSmall.length, `[${scheme}] 누르는 곳은 모두 44 이상`, tapSmall.join(', '));
  await p.click('#btnSettings');
  r = await over();
  ok(!r.bad.length, `[${scheme}] 설정 팝업`, r.bad.join(', '));
  await p.keyboard.press('Escape');
  await p.click('#btnEnd');
  r = await over();
  ok(!r.bad.length && !r.scroll, `[${scheme}] 노트`, r.bad.join(', '));
  if (SHOTS && scheme === 'light') {
    // README 용은 천천히 돌려서, 이름이 불린 순간을 깜빡임(1.8초)이 끝난 뒤에 찍어요
    const q = await page({ query: '?speed=2', dpr: 2 });
    await q.click('[data-go=class]');
    await q.fill('#inSubject', '3교시 사회');
    await demo(q);
    await q.waitForFunction(() => document.querySelectorAll('.cap.name').length > 0, null, { timeout: 60000 });
    await q.waitForTimeout(1900);
    await q.screenshot({ path: join(ROOT, 'docs/shots/live.png') });
    await q.context().close();
  }
  if (SHOTS && scheme === 'dark') {
    const q = await page({ query: '?speed=4', scheme: 'dark', dpr: 2 });
    await demo(q);
    await q.waitForFunction(() => document.querySelectorAll('.cap.exam').length >= 1, null, { timeout: 30000 });
    await q.waitForTimeout(300);
    await q.screenshot({ path: join(ROOT, 'docs/shots/live-dark.png') });
    await q.context().close();
  }
  await p.context().close();
}

/* ---------------------------------------------------------------- 5b */
section('폰·태블릿, 가로·세로 (카메라 켠 채로)');
{
  // 카메라 대신 움직이는 캔버스를 끼워요
  const fakeCam = () => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
      const g = c.getContext('2d');
      setInterval(() => { g.fillStyle = '#2f4f3f'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.fillText('출산율 ' + Date.now(), 40, 80); }, 100);
      return c.captureStream(10);
    };
  };
  const src = await readFile(join(ROOT, 'index.html'), 'utf8');
  ok(!/takePhoto|ImageCapture|new Audio\(/.test(src), '칠판 찍기는 셔터를 쓰지 않아요 (찰칵 소리 없음)');
  const VIEWS = [['폰 세로', 390, 844], ['폰 가로', 844, 390], ['작은 폰', 320, 640], ['작은 폰 가로', 640, 320], ['태블릿 세로', 820, 1180], ['태블릿 가로', 1180, 820]];
  for (const [label, width, height] of VIEWS) {
    const p = await page({ query: '?speed=20', init: fakeCam, ctx: { viewport: { width, height } } });
    await demo(p);
    await p.waitForFunction(() => document.querySelectorAll('.cap:not(.interim)').length >= 6, null, { timeout: 30000 });
    const m = await p.evaluate(() => {
      const R = (s) => document.querySelector(s).getBoundingClientRect();
      const W = innerWidth, H = innerHeight, stage = R('#stage');
      const bad = [];
      for (const el of document.querySelectorAll('#live *')) {
        if (el.closest('.hidden') || el.closest('svg') || el.closest('.captions')) continue;
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > W + .5 || r.left < -.5 || r.bottom > H + .5)) bad.push(el.id || el.className);
      }
      const small = [...document.querySelectorAll('#live button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).map((b) => b.id || b.className);
      // 버튼 글자가 잘리거나 두 줄이 되지 않는지
      const wrap = [...document.querySelectorAll('.bar button')].filter((b) => {
        const t = [...b.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()) || b.querySelector('span');
        if (b.scrollWidth > b.clientWidth + 1) return true;
        const rg = document.createRange(); rg.selectNodeContents(t);
        return rg.getClientRects().length > 1;
      }).map((b) => b.id);
      // 넓은 화면의 옆 칸(중요한 말 목록)도 내용이에요
      const side = document.querySelector('.side'), sr = side.getBoundingClientRect();
      const content = stage.width * stage.height + (getComputedStyle(side).display !== 'none' ? sr.width * sr.height : 0);
      return { stageShare: content / (W * H), bad: [...new Set(bad)].slice(0, 5), small, wrap };
    });
    const need = height > width ? .78 : .7;
    ok(m.stageShare >= need, `[${label} ${width}×${height}] 자막·칠판(넓으면 옆 목록까지) 칸이 화면의 ${Math.round(m.stageShare * 100)}% (${need * 100}% 이상)`, m.stageShare.toFixed(2));
    ok(!m.bad.length && !m.small.length && !m.wrap.length, `[${label}] 넘침 없음, 누르는 곳 44 이상, 버튼 글자 한 줄`, JSON.stringify(m));

    await p.click('#btnCam');
    await p.waitForFunction(() => document.querySelector('#stage').classList.contains('cam') && document.querySelector('#cam').videoWidth > 0, null, { timeout: 5000 });
    await p.click('#btnSnap');
    await p.waitForTimeout(150);
    const c = await p.evaluate(() => {
      const a = document.querySelector('#camTools').getBoundingClientRect();
      const hit = [...document.querySelectorAll('.toast')].some((t) => { const b = t.getBoundingClientRect(); return b.top < a.bottom && b.bottom > a.top && b.left < a.right && b.right > a.left; });
      const cap = document.querySelector('.captions').getBoundingClientRect();
      return { hit, toasts: document.querySelectorAll('.toast').length, capTop: cap.top, tools: a.bottom, falseNew: !document.querySelector('#newBelow').classList.contains('hidden') };
    });
    ok(c.toasts >= 1 && !c.hit, `[${label}] 카메라 도구와 알림이 겹치지 않아요`, JSON.stringify(c));
    ok(c.capTop >= c.tools, `[${label}] 카메라 도구가 자막을 가리지 않아요`, JSON.stringify(c));
    ok(!c.falseNew, `[${label}] 카메라를 켜도 "새 자막 n줄" 이 잘못 뜨지 않아요`, JSON.stringify(c));
    if (SHOTS && ['폰 세로', '폰 가로', '태블릿 가로'].includes(label)) {
      await p.waitForTimeout(500);
      await p.screenshot({ path: join(ROOT, `docs/shots/cam-${width}x${height}.png`) });
    }
    await p.context().close();
  }
}

/* ---------------------------------------------------------------- 7 */
section('AI 서버가 있을 때 (가짜 서버·가짜 Gemini 로, 돈 0원)');
// 진짜 Gemini 대신 같은 모양으로 답하는 가짜를 끼워요. 검사를 백 번 돌려도 요금이 안 나가요
const FAKE_SDK = `
export const Modality = { TEXT: 'TEXT', AUDIO: 'AUDIO' };
const L = (window.__live = window.__live || { connects: [], chunks: 0, bytes: 0, ends: 0, closed: 0, say: [] });
export class GoogleGenAI {
  constructor(o) { L.key = o.apiKey; L.version = o.httpOptions && o.httpOptions.apiVersion; }
  get live() { return { connect: async (p) => {
    const me = { n: 0 }; L.connects.push({ model: p.model, config: p.config });
    return {
      sendRealtimeInput(x) {
        if (x.audioStreamEnd) { L.ends++; return; }
        L.chunks++; L.bytes = atob(x.audio.data).length; L.mime = x.audio.mimeType; me.n++;
        const next = L.say[0];
        if (next && me.n % 6 === 3) p.callbacks.onmessage({ serverContent: { interimInputTranscription: { text: next.split(' ')[0] } } });
        if (next && me.n % 6 === 0) { L.say.shift(); p.callbacks.onmessage({ serverContent: { inputTranscription: { text: next } } }); }
      },
      close() { L.closed++; },
    };
  } }; }
}`;
async function fakeServer(p, log, opt = {}) {
  await p.route(/\/api\/ai$/, async (route) => {
    const req = route.request();
    if (req.method() === 'GET') return route.fulfill({ json: { ok: true, model: 'fake', dg: !!opt.dg } });
    const b = req.postDataJSON();
    log.push(b);
    if (b.task === 'sort') return route.fulfill({ json: { model: 'fake', usage: { input: 300, output: 40 },
      data: { lines: b.lines.map((l) => { const who = /급식|돈가스|게임/.test(l.text) ? 'chatter' : 'teacher', sig = /단톡방|128쪽/.test(l.text) ? 'task' : 'none';
        return b.lang ? { id: l.id, who, sig, tr: who === 'chatter' ? '' : 'EN: ' + l.text } : { id: l.id, who, sig }; }),
        ...(b.lang ? { terms: b.lines.some((l) => /출산율/.test(l.text)) ? [{ ko: '합계 출산율', tr: 'total fertility rate' }] : [] } : {}) } } });
    if (b.task === 'tr') return route.fulfill({ json: { model: 'fake', usage: { input: 200, output: 60 }, data: {
      lines: b.lines.map((l) => ({ id: l.id, tr: 'EN: ' + l.text })),
      terms: b.lines.some((l) => /출산율/.test(l.text)) ? [{ ko: '합계 출산율', tr: 'total fertility rate' }] : [] } } });
    if (b.task === 'trlist') return route.fulfill({ json: { model: 'fake', usage: { input: 100, output: 100 }, data: { items: b.items.map((x) => ({ id: x.id, tr: 'EN: ' + x.text })) } } });
    if (b.task === 'vocab') return route.fulfill({ json: { model: 'fake', usage: { input: 30, output: 200 }, data: { terms: ['인구 부양비', '고령화 사회', '도시화'] } } });
    if (b.task === 'line') { const w = b.sentence.split(' ').find((x) => x.length >= 2) || '낱말';
      return route.fulfill({ json: { model: 'fake', usage: { input: 80, output: 60 }, data: { easy: '쉬운 말: ' + b.sentence, easy_tr: b.lang ? 'easy sentence' : '',
        terms: [{ word: w, easy: `${w}: 쉬운 풀이`, tr: b.lang ? 'easy meaning' : '', word_tr: b.lang ? 'word' : '', example: '생활 속 예', wiki: '' }, { word: '문장에없는말', easy: '지어낸 것', tr: '', word_tr: '' }] } } }); }
    if (b.task === 'term') return route.fulfill({ json: { model: 'fake', usage: { input: 80, output: 40 },
      data: { base: b.word, easy: `${b.word}: 쉬운 풀이`, tr: b.lang ? 'easy meaning' : '', word_tr: b.lang ? 'word' : '', example: '생활 속 예', hanja: '', parts: '', same: [], others: [], wiki: '' } } });
    if (b.task === 'print') { const l = b.lines.find((x) => /합계 출산율은 여성/.test(x.text));
      return route.fulfill({ json: { model: 'fake', usage: { input: 1500, output: 300 }, data: { blanks: [
        { box: [100, 300, 140, 600], before: '___ (이)라고 한다', answer: '합계 출산율', lines: [l.id, 99999], board: 0, why: '뜻을 풀어 준 낱말이에요' },
        { box: [300, 300, 340, 600], before: '느낀 점: ___', answer: '', lines: [], board: -1, why: '생각을 쓰는 칸이에요' }] } } }); }
    const ids = b.lines.map((l) => l.id), first = ids[0], exam = b.lines.find((l) => /시험/.test(l.text));
    return route.fulfill({ json: { model: 'fake', usage: { input: 2100, output: 900 }, data: {
      summary: [{ text: '저출산과 고령화를 배웠어요', lines: [first] }, { text: '근거 없는 문장', lines: [9999] }],
      concepts: [{ term: '합계 출산율', meaning: '여성 한 명이 평생 낳을 것으로 예상되는 아이 수예요', lines: [ids[2]] }],
      exam: exam ? [{ text: '합계 출산율 개념', lines: [exam.id] }] : [],
      fixes: [{ heard: '출산율', likely: '출산률', lines: [ids[2]] }, { heard: '없는말', likely: '있는말', lines: [first] }],
      board: '', questions: [{ q: '고령 사회 기준은?', a: '14퍼센트', lines: [ids[6]] }],
    } } });
  });
  await p.route(/\/api\/token$/, (route) => { log.push({ task: 'token', ...route.request().postDataJSON() });
    return route.fulfill({ json: { token: 'auth_tokens/fake', model: 'gemini-transcribe-live-1', apiVersion: 'v1beta', expiresAt: '' } }); });
  await p.route('https://cdn.jsdelivr.net/npm/@google/genai@*/**', (route) => route.fulfill({ body: FAKE_SDK, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
}
{
  // 시연 + AI: 친구 잡담 한 줄을 골라내고, 노트에서 AI 정리를 해요
  const log = [];
  const p = await page({ query: '?speed=14', init: () => {}, ctx: {} });
  await fakeServer(p, log);
  await p.reload();
  await demo(p);
  await p.waitForFunction(() => document.querySelectorAll('.cap:not(.interim)').length >= 15, null, { timeout: 30000 });
  await p.waitForFunction(() => document.querySelectorAll('.cap.other').length === 1, null, { timeout: 15000 });
  const other = await p.locator('.cap.other').textContent();
  ok(/급식/.test(other) && /잡담/.test(other), '친구 잡담("급식 뭐 나와")만 흐리게 + "잡담" 칩', other);
  const teacherOther = await p.evaluate(() => [...document.querySelectorAll('.cap.other')].some((c) => /출산|고령|수행/.test(c.textContent)));
  ok(!teacherOther, '선생님 말은 하나도 숨기지 않아요');
  const openBook = await p.evaluate(() => [...document.querySelectorAll('.cap')].find((c) => /128쪽/.test(c.textContent))?.classList.contains('task'));
  ok(openBook === false, '"교과서 128쪽 펴 주세요" 같은 지금 하는 지시는 AI 가 할 일이라 해도 할 일로 안 잡아요', String(openBook));
  await p.click('#btnRecap');
  const recapHas = await p.locator('.recap').textContent();
  ok(!/급식/.test(recapHas), '"방금 1분" 에서 친구 잡담은 빠져요');
  await p.keyboard.press('Escape');
  await p.click('#btnEnd');
  ok(await p.locator('.full p.other').count() === 1, '노트의 전체 자막에는 남기되 "친구 말" 로 표시해요');
  await p.waitForFunction(() => document.querySelector('#aiSec h3'), null, { timeout: 5000 });
  ok(true, '노트를 열면 누르지 않아도 AI 정리가 저절로 시작돼요');
  const sent = log.find((b) => b.task === 'note');
  ok(sent && !sent.lines.some((l) => /급식/.test(l.text)), 'AI 정리에 친구 잡담은 보내지 않아요');
  const ai = await p.evaluate(() => ({
    sum: document.querySelectorAll('#aiSec .ailist')[0]?.children.length,
    text: document.querySelector('#aiSec').textContent,
    ev: document.querySelectorAll('#aiSec .tchip').length,
  }));
  ok(ai.sum === 1 && !/근거 없는 문장/.test(ai.text), '근거 줄이 없는 문장은 버려요 (지어낸 걸 수 있어서)', JSON.stringify(ai).slice(0, 200));
  ok(/「출산율」/.test(ai.text) && !/없는말/.test(ai.text), '"잘못 들린 낱말" 은 자막에 진짜 있는 낱말만', ai.text.slice(0, 200));
  ok(ai.ev >= 3 && !/토큰|\d+원/.test(ai.text), '모든 항목에 근거 자막이 붙고, 학생 화면에 토큰·비용 같은 개발용 숫자는 없어요', ai.text.slice(-80));
  const before = await p.locator('#aiSec .ailist li').count();
  await p.click('#aiSec .aix >> nth=0');
  ok(await p.locator('#aiSec .ailist li').count() === before - 1, '틀린 AI 항목은 × 로 바로 지워요');
  await p.reload();
  await p.click('[data-go=review]');
  await p.click('#pastList .past-row');
  ok(await p.locator('#aiSec h3').count() > 0 && log.filter((b) => b.task === 'note').length === 1, '정리는 노트에 저장돼서 다시 열어도 또 부르지 않아요');
  // 학습지 사진 → 빈칸 지도 (가짜 서버)
  await p.click('[data-ntab=test]');
  const jpg = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 560; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 560); return c.toDataURL('image/jpeg', .8).split(',')[1]; });
  await p.setInputFiles('#pFile', { name: 'print.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') });
  await p.waitForFunction(() => document.querySelectorAll('.pmap .pmark').length === 2, null, { timeout: 5000 });
  const ps = log.find((b) => b.task === 'print');
  ok(ps && /^data:image\/jpeg/.test(ps.img) && !ps.lines.some((l) => /급식/.test(l.text)), '학습지 사진과 선생님 말만 보내요 (잡담 빼고)');
  const pd = await p.locator('#pDetail').textContent();
  ok(/은 여성 한 명이/.test(pd) && !/합계 출산율/.test(pd) && !(await p.locator('#pDetail .pans').count()), '사진 위 빈칸 1: 근거 자막이 붙고 답은 가려져 있어요', pd.slice(0, 80));
  await p.reload();
  await p.click('[data-go=review]');
  await p.click('#pastList .past-row');
  await p.click('[data-ntab=test]');
  ok(await p.locator('.pmap .pmark').count() === 2 && log.filter((b) => b.task === 'print').length === 1, '학습지 지도는 노트에 저장돼서 다시 안 불러요');
  await p.context().close();
}
{
  // 진짜 듣기 + Gemini 받아쓰기: 낱말 힌트, 0.1초 PCM 조각, 9분마다 연결 바꾸기(검사에선 2초)
  const log = [];
  const p = await page({ query: '?rotate=2' });
  await fakeServer(p, log);
  await p.addInitScript(() => { window.__live = { connects: [], chunks: 0, bytes: 0, ends: 0, closed: 0,
    say: ['자 오늘은 합계 출산율을 배워요', '이거 시험에 꼭 나와요', '야 너 어제 게임 했어', '숙제는 모레까지 내세요', '정리한 거 사진 찍어서 단톡방에 공유해 주세요'] }; });
  await p.reload();
  await p.click('[data-go=class]');
  await p.click('[data-g=사회]'); await p.click('[data-c=통합사회]');
  await p.waitForFunction(() => /용어 \d+개/.test(document.getElementById('subjMsg').textContent));
  await p.click('#btnVocab');
  await p.fill('#inVocab', '합계 출산율, 초고령 사회');
  await p.click('#sheet [data-close]');
  await p.click('#btnStart');
  await p.waitForFunction(() => document.querySelectorAll('.cap:not(.interim)').length >= 4, null, { timeout: 20000 });
  const L = await p.evaluate(() => window.__live);
  // 수업 준비 화면을 열 때 미리 받은 토큰(낱말 없음)은 과목·낱말을 고르면 버리고 새로 받아요. 실제로 쓴 건 마지막 것
  const tok = log.filter((b) => b.task === 'token').at(-1);
  ok(L.connects[0]?.model === 'gemini-transcribe-live-1' && L.key === 'auth_tokens/fake', '진짜 키가 아니라 일회용 토큰으로 받아쓰기 모델에 연결해요');
  ok(tok && tok.vocab.includes('합계 출산율') && L.connects[0].config.inputAudioTranscription.languageCodes[0] === 'ko-KR', '한국어 + 내가 적은 낱말을 힌트로 줘요', JSON.stringify(tok?.vocab));
  ok(tok.vocab.includes('인구 부양비') && log.filter((b) => b.task === 'vocab').length === 1, '과목(통합사회)을 고르면 그 과목 용어를 한 번 받아 두고 힌트로 줘요', JSON.stringify(tok?.vocab));
  ok(L.bytes === 3200 && L.mime === 'audio/pcm;rate=16000', '소리는 0.1초씩 16kHz 16비트로 보내요 (3200바이트)', `${L.bytes} ${L.mime}`);
  const caps = await p.evaluate(() => [...document.querySelectorAll('.cap:not(.interim)')].map((c) => c.className + '|' + c.textContent));
  ok(caps.some((c) => /exam/.test(c) && /시험/.test(c)) && caps.some((c) => /task/.test(c)), 'AI 가 받아쓴 말에서도 시험·할 일을 잡아요');
  await p.waitForFunction(() => document.querySelectorAll('.cap.other').length === 1, null, { timeout: 10000 });
  await p.waitForFunction(() => [...document.querySelectorAll('#sigSide .sig')].some((x) => /단톡방/.test(x.textContent)), null, { timeout: 10000 });
  ok(true, '규칙이 놓친 할 일("단톡방에 공유해 주세요")은 AI 가 나누기 요청에서 같이 잡아요 (요청 추가 없음)');
  await p.waitForFunction(() => window.__live.connects.length >= 2 && window.__live.ends >= 1, null, { timeout: 8000 });
  ok(true, '연결 시간이 다 되기 전에 새 연결을 먼저 열고 옛 연결을 닫아요 (끊김 없음)');
  const before = await p.evaluate(() => +document.getElementById('cTask').textContent + +document.getElementById('cExam').textContent);
  await p.click('.cap.other button.who');
  ok(await p.locator('.cap.other').count() === 0, '"잡담" 이 틀렸으면 눌러서 바로 되돌려요');
  await p.click('#btnSettings');
  const set = await p.locator('#sheet').textContent();
  ok(/지금 받아쓰기: AI/.test(set) && !/\d+원/.test(set), '설정에서 지금 쓰는 받아쓰기를 보여 주고, 비용은 안 보여요', set.slice(-120));
  await p.keyboard.press('Escape');
  await p.click('#btnPause');
  await p.waitForTimeout(400);
  const closedAfterPause = await p.evaluate(() => window.__live.closed);
  const chunksA = await p.evaluate(() => window.__live.chunks);
  await p.waitForTimeout(500);
  const chunksB = await p.evaluate(() => window.__live.chunks);
  ok(chunksA === chunksB && closedAfterPause >= 1, '멈추면 소리를 더 보내지 않아요 (요금도 멈춰요)', `${chunksA}→${chunksB}`);
  void before;
  await p.context().close();
}
{
  // 번역(용어집 유지) · AI 낱말 풀이 · 칠판 핀
  const log = [];
  const p = await page({ query: '?speed=14', init: () => localStorage.setItem('sudo.settings', JSON.stringify({ lang: 'en' })) });
  await fakeServer(p, log);
  await p.reload();
  await demo(p);
  await p.waitForFunction(() => [...document.querySelectorAll('.cap .tr')].filter((t) => /^EN: /.test(t.textContent)).length >= 6, null, { timeout: 30000 });
  // 번역은 바로 보여야 해서 나누기(5초씩 모음)와 따로, 한 문장이 끊긴 두세 줄씩 묶어 보내요
  const trs = log.filter((b) => b.task === 'tr' && b.lang === 'en');
  ok(trs.length >= 2 && trs.every((b) => b.lines.length <= 6), '번역은 줄을 두세 개씩 묶어 바로 보내요', `${trs.length}`);
  const gi = trs.findIndex((b) => b.lines.some((l) => /출산율/.test(l.text)));
  ok(gi >= 0 && trs.slice(gi + 1).some((b) => b.glossary.some((g) => g.ko === '합계 출산율')), '한 번 번역한 용어는 다음 요청에 용어집으로 넘겨서 같은 말로 번역해요');
  await p.waitForFunction(() => document.querySelectorAll('.cap.other').length === 1, null, { timeout: 15000 });
  await p.click('#captions .cap:not(.other):not(.interim) >> nth=2');
  await p.waitForSelector('#sheet .words button');
  await p.click('#sheet .words button >> nth=0');
  await p.waitForFunction(() => /쉬운 풀이/.test(document.getElementById('meaning')?.textContent || ''), null, { timeout: 5000 });
  const m = await p.locator('#meaning').textContent();
  const line = log.find((b) => b.task === 'line');
  const easy = await p.locator('#easyBox').textContent();
  const chips = await p.locator('#sheet .words button').allTextContents();
  ok(line && line.lang === 'en' && /쉬운 말:/.test(easy) && /easy meaning/.test(m), '줄을 누르면 문장을 쉬운 말로 풀고, 어려운 낱말을 누르면 바로 뜻 + 번역이 나와요', m);
  ok(/(예\)|e\.g\.) 생활 속 예/.test(m), '낱말 뜻 아래에 생활 속 예를 한 줄 붙여요', m);
  ok(!chips.includes('문장에없는말') && log.filter((b) => b.task === 'line').length === 1 && log.filter((b) => b.task === 'term').length === 1, '문장에 없는 낱말은 버리고, 쉬운 말은 문장당 한 번 · 낱말 뜻은 누른 낱말만 불러요', chips.join(','));
  await p.keyboard.press('Escape');
  await p.click('#btnCam');
  await p.waitForSelector('#btnSnap:visible');
  ok(await p.locator('#pinLayer .pin').count() === 0, '찍기 전엔 핀이 없어요');
  await p.click('#btnSnap');
  await p.waitForSelector('#pinLayer .pin');
  await p.waitForTimeout(400);
  await p.click('#btnSnap');
  await p.waitForFunction(() => document.querySelectorAll('#pinLayer .pin').length === 2);
  ok(true, '여러 장 찍으면 핀이 여러 개 떠요');
  const ov = await p.evaluate(() => { const b = document.querySelector('.camtools').getBoundingClientRect();
    return [...document.querySelectorAll('#pinLayer .pin')].some((x) => { const a = x.getBoundingClientRect(); return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom; }); });
  ok(!ov, '처음 놓이는 자리는 카메라 버튼을 가리지 않아요');
  const pin = p.locator('#pinLayer .pin').last(), b0 = await pin.boundingBox();
  await p.mouse.move(b0.x + 30, b0.y + 30); await p.mouse.down(); await p.mouse.move(b0.x - 80, b0.y + 120, { steps: 6 }); await p.mouse.up();
  const b1 = await pin.boundingBox();
  ok(Math.abs(b1.x - (b0.x - 110 + 30)) < 40 && b1.y > b0.y + 60, '핀을 끌어서 원하는 자리에 놓아요', `${Math.round(b0.x)},${Math.round(b0.y)} → ${Math.round(b1.x)},${Math.round(b1.y)}`);
  const sz = pin.locator('.pinsz'), s0 = await sz.boundingBox();
  await p.mouse.move(s0.x + 22, s0.y + 22); await p.mouse.down(); await p.mouse.move(s0.x + 82, s0.y + 40, { steps: 5 }); await p.mouse.up();
  const b2 = await pin.boundingBox();
  ok(b2.width > b1.width + 30, '모서리를 끌면 핀 크기가 바뀌어요', `${Math.round(b1.width)} → ${Math.round(b2.width)}`);
  await pin.click({ position: { x: 20, y: 20 } });
  await p.waitForSelector('#sheet .pinview img');
  ok(true, '핀을 누르면 수업 중에 칠판을 크게 봐요');
  await p.click('[data-pinzoom]');
  await p.keyboard.press('Escape');
  await p.locator('#pinLayer .pinx').first().click();
  ok(await p.locator('#pinLayer .pin').count() === 1, '× 를 누르면 그 핀만 빠져요');
  await p.click('#btnEnd');
  await p.click('[data-ntab=board]');
  // 번역을 켠 친구는 노트 자막도 번역이 크게(.trl), 한국어가 작게(.kol)
  const ftr = await p.locator('details.full .trl').allTextContents();
  const otherTr = await p.locator('details.full p.other .trl').count();
  ok(ftr.length >= 6 && ftr.every((t) => /^EN: /.test(t)) && !otherTr, '노트 전체 자막에도 수업 중 번역이 줄마다 붙어요 (잡담 빼고)', `${ftr.length}줄 · EN 아닌 것 ${JSON.stringify(ftr.filter((t) => !/^EN: /.test(t)).slice(0, 2))} · 잡담 번역 ${otherTr}`);
  await p.context().close();
}
{
  // 시험·할 일 잡기: 맞아야 할 말 / 잡으면 안 되는 말 표
  const p = await page();
  const r = await p.evaluate(() => {
    const T = [
  ['이거 시험에 꼭 나와요', 'exam'], ['이 부분 기말에 나옵니다', 'exam'], ['여기 별표 쳐 두세요', 'exam'], ['이 공식은 꼭 외워 두세요', 'exam'],
  ['이건 중요해요', 'exam'], ['서술형으로 낼 거예요', 'exam'], ['중간고사 범위는 3단원까지예요', 'exam'], ['쪽지시험 볼 거니까 복습해 와요', 'exam+task'],
  ['이건 시험에 안 나와요', 'out'], ['여기는 시험 범위 아니에요', 'out'], ['이 부분은 외울 필요 없어요', 'out'], ['이건 몰라도 돼요 시험에서 빼요', 'out'],
  ['고령화의 중요한 원인은 저출산이에요', 'none'], ['이 실험을 시험 삼아 해 볼게요', 'none'], ['중요한 건 인구 구조예요', 'none'],
  ['수행평가 보고서 다음 주 금요일까지 내세요', 'task'], ['내일까지 활동지 풀어 오세요', 'task'], ['클래스룸에 올려 주세요', 'task'], ['준비물로 색연필 가져오세요', 'task'],
  ['다음 시간에 검사할 거예요', 'task'], ['교과서 37쪽 읽어 와요', 'task'], ['자 오늘은 고령화에 대해서 배워 볼게요', 'none'], ['그래서 출산율이 떨어진 거예요', 'none'],
  ['다음 주에 단원평가 봐요', 'exam'], ['이거 다음 시험에 낸다', 'exam'], ['야 시험 망했어', 'exam'],
  // 실제 강의 녹취에서 잘못 잡히던 꼴 (문장은 새로 지었어요)
  ['내일 신문 기사가 나올 거예요', 'none'], ['그래야 오류가 안 튀어나와요', 'none'], ['이 내용은 크게 중요하지는 않아요', 'out'], ['주제를 미리 정해 오신 분들은 손 들어요', 'none'],
  ['친구랑 얘기한 걸 보면서 해요', 'none'], ['이런 얘기도 책에 나옵니다', 'none'],
];
    const { sigOf } = window.__sudo;
    return T.map(([t, e]) => [t, e, sigOf(t).join('+') || 'none']).filter((x) => x[1] !== x[2]);
  });
  ok(r.length === 0, '시험·시험 제외·할 일 문장 32개를 맞게 잡아요 ("중요한 원인은" 같은 설명은 안 잡음)', JSON.stringify(r));
  await p.context().close();
}
{
  // 영화 자막처럼 끊기: 길게 이어 말해도 한 줄은 짧게, 회색 줄이 앞서 나가면 앞 조각을 먼저 확정
  const p = await page();
  const r = await p.evaluate(() => {
    const long = '자 오늘은 저출산과 고령화에 대해서 배울 건데요 합계 출산율이라는 건 여성 한 명이 평생 낳을 것으로 예상되는 아이 수를 말하는 거고 우리나라는 이 숫자가 세계에서 가장 낮은 편이라서 정말 큰 문제가 되고 있어요 그래서 정부에서도 여러 정책을 내놓고 있습니다';
    const { chunks, cutPoint } = window.__sudo; const parts = chunks(long);
    const cut = cutPoint('합계 출산율은 여성 한 명이 평생 낳을 아이 수예요. 그러니까 이게 우리나라에서는 아주 큰 문제예요');
    return { parts, joined: parts.join(' ') === long, max: Math.max(...parts.map((x) => x.length)), cut };
  });
  // 한 문장은 80자(CUT.max + 24)까지 한 줄로 둬요. 문장 가운데서 끊기면 읽기 힘들어서요
  ok(r.joined && r.max <= 80 && r.parts.length >= 3, `긴 말은 문장마다 ${r.parts.length}줄로 끊고 한 줄은 ${r.max}자 이하예요 (빠지는 글자 없음)`, r.parts.join(' / '));
  ok(r.parts.every((x) => !/^(건|거|것|는|를|을|이|가|에|의|있|없)/.test(x)), '"이라는 / 건", "되고 / 있어요" 처럼 이어진 말을 가르지 않아요', r.parts.join(' / '));
  ok(r.cut === '합계 출산율은 여성 한 명이 평생 낳을 아이 수예요.'.length, '문장이 끝나고 뒤에 말이 더 이어지면 그 문장을 먼저 확정해요', String(r.cut));
  await p.context().close();
}
{
  // 시끄러운 교실 보정: 잡음 헛말은 빼고, 한두 소리 틀린 교과 용어는 과목 낱말로 바로잡아요
  const p = await page();
  const r = await p.evaluate(() => {
    const { cleanASR, fixTerms } = window.__sudo;
    const V = ['합계 출산율', '고령화 사회', '인구 부양비', '역학적 에너지', '도시화', '출산율', '데이터'];
    const fix = [['우리나라 합계 출산률은', '우리나라 합계 출산율은'], ['고령하 사회는 65세', '고령화 사회는 65세'], ['역학쩍 에너지는 보존돼요', '역학적 에너지는 보존돼요'],
      ['출산을 장려해요', '출산을 장려해요'], ['도시가 커졌어요', '도시가 커졌어요'], ['속도가 빨라지면', '속도가 빨라지면'],
      ['근데 이거는 나중에 해요', '근데 이거는 나중에 해요'], ['앱을 업데이트 했어요', '앱을 업데이트 했어요']].filter(([a, b]) => fixTerms(a, V) !== b).map(([a]) => a + '→' + fixTerms(a, V));
    const drop = ['시청해 주셔서 감사합니다', '음 어', '아 아 아 아', '구독과 좋아요 부탁드려요'].filter((t) => cleanASR(t));
    const keep = ['이건 시험에 나와요', '감사합니다', '네 맞아요 고령 사회예요'].filter((t) => !cleanASR(t));
    return { fix, drop, keep };
  });
  ok(!r.fix.length, '시끄러워 틀린 용어(출산률·고령하·역학쩍)는 고치고, "출산을"·"도시가" 같은 보통 말은 그대로', r.fix.join(', '));
  ok(!r.drop.length && !r.keep.length, '잡음 헛말("시청해 주셔서 감사합니다", "아 아 아 아")은 자막에서 빼고 선생님 말은 남겨요', JSON.stringify(r));
  await p.context().close();
}
{
  // Deepgram 이 서버에 있으면 그걸로 받아써요 (가짜 Deepgram, 돈 0원)
  const log = [];
  const p = await page({ init: () => { if (!localStorage.getItem('sudo.settings')) localStorage.setItem('sudo.settings', JSON.stringify({ engine: 'deepgram' })); } });
  await fakeServer(p, log, { dg: true });
  await p.route(/\/api\/dgtoken$/, (r) => { log.push({ task: 'dgtoken' }); r.fulfill({ json: { token: 'jwt-fake', expiresIn: 60 } }); });
  const D = { url: '', chunks: 0, bytes: 0 };
  const say = [['자 오늘은 합계 출산율을 배울 건데요 합계 출산율이라는 건 여성 한 명이 평생 낳을 것으로 예상되는 아이 수를 말하는 거고 우리나라는 이 숫자가 세계에서 가장 낮아요', 0],
    ['이거 시험에 꼭 나와요', 0], ['야 이따 게임 하자', 1], ['숙제는 모레까지 내세요', 0]];
  await p.routeWebSocket(/api\.deepgram\.com/, (ws) => {
    D.url = ws.url();
    let n = 0;
    ws.onMessage((m) => {
      if (typeof m === 'string') return;
      D.chunks++; D.bytes = m.length;
      if (++n % 5 || !say.length) return;
      const [text, spk] = say.shift();
      const res = (t, fin) => JSON.stringify({ type: 'Results', is_final: fin, speech_final: fin, channel: { alternatives: [{ transcript: t, words: t.split(' ').map((w) => ({ word: w, speaker: spk })) }] } });
      ws.send(res(text.split(' ').slice(0, 3).join(' '), false));
      ws.send(res(text, true));
    });
  });
  await p.reload();
  await p.click('[data-go=class]');
  await p.click('[data-g=사회]'); await p.click('[data-c=통합사회]');
  await p.waitForFunction(() => /용어 \d+개/.test(document.getElementById('subjMsg').textContent));
  await p.click('#btnVocab');
  await p.fill('#inVocab', '합계 출산율, 초고령 사회');
  await p.click('#sheet [data-close]');
  await p.click('#btnStart');
  await p.waitForFunction(() => document.querySelectorAll('.cap:not(.interim)').length >= 5, null, { timeout: 20000 });
  const u = new URL(D.url);
  ok(u.searchParams.get('model') === 'nova-3' && u.searchParams.get('language') === 'ko' && u.searchParams.get('diarize') === 'true' && u.searchParams.getAll('keyterm').includes('합계 출산율'),
    'Deepgram nova-3 한국어 + 화자 나누기 + 내가 적은 낱말로 연결해요', D.url.slice(0, 200));
  ok(log.some((b) => b.task === 'dgtoken') && !log.some((b) => b.task === 'token') && D.bytes === 3200, '서버에서 임시 토큰만 받아 연결하고, 소리는 0.1초씩 보내요', `${D.bytes}`);
  const caps = await p.evaluate(() => [...document.querySelectorAll('.cap:not(.interim)')].map((c) => c.firstChild?.textContent || c.textContent));
  ok(caps.every((c) => c.length <= 48), '긴 말도 자막 한 줄은 짧게 끊어요', caps.join(' / '));
  await p.waitForFunction(() => document.querySelectorAll('.cap.other').length === 1, null, { timeout: 10000 });
  const sent = log.filter((b) => b.task === 'sort').flatMap((b) => b.lines);
  ok(sent.some((l) => l.spk === 1) && sent.some((l) => l.spk === 0), '목소리 번호를 선생님/잡담 나누기에 힌트로 같이 보내요');
  await p.context().close();
}
{
  // Deepgram 키가 임시 토큰을 못 만들면(권한 부족) 기다리지 않고 바로 Gemini 로 받아써요
  const log = [];
  const p = await page({ init: () => { if (!localStorage.getItem('sudo.settings')) localStorage.setItem('sudo.settings', JSON.stringify({ engine: 'deepgram' })); } });
  await fakeServer(p, log, { dg: true });
  await p.route(/\/api\/dgtoken$/, (r) => { log.push({ task: 'dgtoken' }); r.fulfill({ status: 502, json: { error: 'token-failed' } }); });
  await p.reload();
  await p.click('[data-go=class]');
  const t0 = Date.now();
  await p.click('#btnStart');
  await p.waitForFunction(() => window.__sudoEngine?.() === 'gemini', null, { timeout: 5000 }).catch(() => {});
  const ms = Date.now() - t0, eng = await p.evaluate(() => window.__sudoEngine?.());
  ok(eng === 'gemini' && ms < 2500 && log.some((b) => b.task === 'token'), `Deepgram 토큰이 안 되면 ${ms}ms 만에 Gemini 로 바꿔요`, `${eng} ${ms}ms`);
  await p.context().close();
}

/* ---------------------------------------------------------------- 6 */
section('움직임 줄이기');
{
  const p = await page({ query: '?speed=20', ctx: { reducedMotion: 'reduce' } });
  await demo(p);
  await p.waitForFunction(() => document.querySelectorAll('.cap.name').length > 0, null, { timeout: 30000 });
  await p.waitForTimeout(300);
  const op = await p.evaluate(() => getComputedStyle(document.querySelector('#flash')).opacity);
  ok(op === '1', '움직임 줄이기를 켜도 이름 불림 테두리는 켜져요 (깜빡이지만 않음)', op);
  await p.context().close();
}

section('대비 4.5 이상');
{
  const p = await page();
  for (const theme of ['light', 'dark']) {
    const r = await p.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
      const cs = getComputedStyle(document.documentElement);
      const hex = (v) => cs.getPropertyValue(v).trim();
      const lum = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((c) => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0); };
      const ratio = (a, b) => { const [x, y] = [lum(hex(a)), lum(hex(b))].sort((m, n) => n - m); return +((x + .05) / (y + .05)).toFixed(2); };
      return [['--text', '--bg'], ['--text', '--surface'], ['--sub', '--surface'], ['--sub', '--bg'], ['--on-theme', '--theme'],
        ['--tint-ink', '--tint'], ['--exam-ink', '--exam-bg'], ['--task-ink', '--task-bg'], ['--name-ink', '--name-bg'], ['--text', '--exam-bg'], ['--text', '--task-bg'], ['--text', '--name-bg']]
        .map(([f, b]) => [f + ' / ' + b, ratio(f, b)]);
    }, theme);
    const low = r.filter(([, v]) => v < 4.5);
    ok(!low.length, `[${theme}] ${r.length}쌍 모두 4.5 이상 (가장 낮은 것 ${Math.min(...r.map((x) => x[1]))})`, low.map((x) => x.join(' = ')).join(', '));
  }
  await p.context().close();
}

section('한 화면에 다 들어가요');
// 태블릿·노트북(짧은 쪽 700 이상): 스크롤 없이 한 화면. 폰: 내용이 길면 밀어서 보되 다음 버튼은 늘 화면 안(TDS FixedBottomCTA)
for (const [w, h] of [[390, 844], [375, 667], [360, 640], [844, 390], [820, 1180], [768, 1024], [1180, 820], [1024, 768], [1366, 768], [1280, 800]]) {
  const tab = Math.min(w, h) >= 700;
  const p = await page({ fresh: true, ctx: { viewport: { width: w, height: h } } });
  const over = [];
  const measure = async (t) => {
    const m = await p.evaluate((t) => {
      const pane = document.querySelector(`.tabpane[data-pane=${t}]`), cta = pane.querySelector('.bottom .btn.big');
      const r = cta?.getBoundingClientRect();
      return { scroll: Math.max(document.scrollingElement.scrollHeight - innerHeight, pane.scrollHeight - pane.clientHeight), cta: !r || (r.top >= 0 && r.bottom <= innerHeight + 0.5) };
    }, t);
    if (!m.cta) over.push(`${t} 다음 버튼이 화면 밖`);
    if (tab && m.scroll > 2) over.push(`${t} +${m.scroll}px`);
  };
  await measure('login');
  await p.fill('#inUser', '김민준'); await p.click('#btnLogin');
  await p.click('[data-need=lang]'); // 번역까지 켠 가장 긴 모습
  await measure('onboard');
  await p.check('#inConsent'); await p.click('#btnOnboard');
  await measure('home');
  await p.click('[data-go=class]'); await measure('class');
  await p.click('#btnBack'); await p.click('[data-go=review]'); await measure('review');
  ok(!over.length, `[${w}×${h}] 이름·첫 설정·홈·수업·지난 수업: ${tab ? '스크롤 없이 한 화면' : '다음 버튼은 늘 화면 안'}`, over.join(', '));
  await p.context().close();
}

section('그림');
{
  const src = await readFile(join(ROOT, 'index.html'), 'utf8');
  const color = [...src.matchAll(/E\('([a-z]+)'/g)].map((m) => m[1]);
  const mono = [...src.matchAll(/empty\('([a-z]+)'/g), ...src.matchAll(/E\('([a-z]+)', '[^']*', true\)/g)].map((m) => m[1]);
  const { existsSync } = await import('node:fs');
  const gone = [...new Set([...color.map((n) => `emoji/${n}`), ...mono.map((n) => `emoji/mono/${n}`)])].filter((n) => !existsSync(join(ROOT, 'assets', n + '.png')));
  ok(!gone.length && !missing.size, '쓰는 그림 파일이 다 있어요 (깨진 그림 없음)', [...gone, ...missing].join(', '));
}

section('오류');
ok(!errors.length, '페이지 오류가 없어요', errors.slice(0, 3).join(' / '));

await browser.close();
server.close();
console.log(fails ? `\n실패 ${fails}개` : '\n전부 통과');
process.exit(fails ? 1 : 0);
