/*
 * 앱 이름 바꾸기.   node scripts/rename.mjs 티치온
 *
 * 지금 이름(manifest.json 의 name)을 찾아서 아래 자리만 새 이름으로 바꿔요.
 *   index.html  <title>, 홈 화면 추가 이름(apple-mobile-web-app-title), 첫 화면(splash), 위 막대(.appname)
 *   manifest.json  name, short_name
 *   README.md, DESIGN.md 첫 줄 제목, package.json 설명
 * index.html 의 다른 글(자막 규칙, 안내 문구)은 건드리지 않아요. 이름이 흔한 낱말이어도("뭐래") 안전해요.
 * 바꾼 뒤 sw.js 의 VERSION 을 하나 올려서, 이미 깔린 앱도 새 이름을 받아요.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const name = (process.argv[2] || '').trim();
if (!name) { console.error('새 이름을 적어 주세요: node scripts/rename.mjs 티치온'); process.exit(1); }

const read = (f) => readFile(join(ROOT, f), 'utf8');
const write = (f, s) => writeFile(join(ROOT, f), s);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const manifest = JSON.parse(await read('manifest.json'));
const old = manifest.name;
if (old === name) { console.log(`이미 "${name}"이에요`); process.exit(0); }

let n = 0;
const swap = (s, re, to) => s.replace(re, (...m) => { n++; return to(...m); });

let html = await read('index.html');
const O = esc(old);
html = swap(html, new RegExp(`<title>${O}</title>`), () => `<title>${name}</title>`);
html = swap(html, new RegExp(`(name="apple-mobile-web-app-title" content=")${O}"`), (_, a) => `${a}${name}"`);
// 이름 바로 뒤에는 색이 다른 물음표(<span class="q">)가 붙어 있어요. 이름만 바꾸고 물음표는 그대로 둬요
html = swap(html, new RegExp(`(<div class="splash"[\\s\\S]*?<p>)${O}(?=<)`), (_, a) => `${a}${name}`);
html = swap(html, new RegExp(`(<span class="appname">(?:<img[^>]*>)?(?:<span>)?)${O}(?=<)`), (_, a) => `${a}${name}`);
await write('index.html', html);

// 줄 모양은 그대로 두고 두 값만 바꿔요
let mf = await read('manifest.json');
mf = swap(mf, new RegExp(`("(?:short_)?name": ")${O}"`, 'g'), (_, a) => `${a}${name}"`);
await write('manifest.json', mf);

for (const f of ['README.md', 'DESIGN.md']) {
  const s = await read(f);
  await write(f, swap(s, new RegExp(`^# ${O}`), () => `# ${name}`));
}
const pkg = await read('package.json');
await write('package.json', swap(pkg, new RegExp(`("description": ")${O}`), (_, a) => `${a}${name}`));

const sw = await read('sw.js');
await write('sw.js', sw.replace(/VERSION = '([a-z-]+?)(\d+)'/, (_, a, v) => `VERSION = '${a}${+v + 1}'`));

console.log(`"${old}" → "${name}": ${n}곳을 바꿨어요. sw.js VERSION 도 올렸어요`);
