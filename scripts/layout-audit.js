// 화면 겹침·잘림 재기 (scripts/layout.mjs 가 화면마다 불러요). 결과는 문제 문장 목록
// 브라우저 안에서 돌아요: 보이는 글자·버튼·그림이 다른 것에 가려지거나, 화면 밖으로 나가거나, 칸 밖으로 넘치는지 찾아요
(() => {
  const out = [];
  const vw = innerWidth, vh = innerHeight;
  const de = document.documentElement;
  if (de.scrollWidth > vw + 1) out.push(`옆으로 스크롤됨 ${de.scrollWidth}>${vw}`);
  const csOf = new Map();
  const cs = (el) => { let c = csOf.get(el); if (!c) { c = getComputedStyle(el); csOf.set(el, c); } return c; };
  const shown = (el) => {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const c = cs(a);
      if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const nm = (el) => {
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    const t = (el.getAttribute('aria-label') || el.textContent || el.placeholder || el.alt || '').replace(/\s+/g, ' ').trim().slice(0, 18);
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls}${t ? ` "${t}"` : ''}`;
  };
  // 보이는 부분: 넘침을 자르는 조상 칸으로 잘라요
  const clip = (el) => {
    const r = el.getBoundingClientRect();
    let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const c = cs(a);
      if (c.overflowX !== 'visible' || c.overflowY !== 'visible' || c.contain.includes('paint')) {
        const q = a.getBoundingClientRect();
        if (c.overflowX !== 'visible') { x0 = Math.max(x0, q.left); x1 = Math.min(x1, q.right); }
        if (c.overflowY !== 'visible') { y0 = Math.max(y0, q.top); y1 = Math.min(y1, q.bottom); }
      }
      if (c.position === 'fixed') break;
    }
    return { x0: Math.max(x0, 0), y0: Math.max(y0, 0), x1: Math.min(x1, vw), y1: Math.min(y1, vh), r };
  };
  const hasText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const leaves = [...document.querySelectorAll('body *')].filter((el) => {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') return false;
    if (['SCRIPT', 'STYLE', 'TEMPLATE', 'BR', 'OPTION'].includes(el.tagName)) return false;
    const tag = el.tagName.toLowerCase();
    return (hasText(el) || ['img', 'input', 'svg', 'textarea', 'select'].includes(tag)) && shown(el);
  });
  const inModal = (el) => el.closest('.scrim');
  const modalOpen = [...document.querySelectorAll('.scrim:not(.closing)')].some((m) => shown(m));
  const seen = new Set();
  for (const el of leaves) {
    if (modalOpen && !inModal(el)) continue; // 열린 창 뒤는 가려진 게 맞아요
    const { x0, y0, x1, y1, r } = clip(el);
    if (x1 - x0 < 6 || y1 - y0 < 6) continue; // 스크롤로 숨은 것
    // 화면 옆으로 잘림 (자르는 조상이 없는데 화면 밖)
    if ((r.left < -1 && x0 <= 0 && r.left < x0 - 1 && !el.closest('[style*="translate"]')) || r.right > vw + 1 && x1 >= vw - 0.5 && r.right > x1 + 1) {
      const c2 = clip(el.parentElement || el);
      if (!(c2.x1 < vw - 1 && c2.x0 > 1)) out.push(`화면 밖: ${nm(el)} [${Math.round(r.left)}..${Math.round(r.right)}]`);
    }
    // 숨김 칸(overflow hidden/clip)에 잘림: 스크롤로도 못 봐요
    for (let q = el.parentElement; q && q !== document.body; q = q.parentElement) {
      const c = cs(q);
      const hx = c.overflowX === 'hidden' || c.overflowX === 'clip', hy = c.overflowY === 'hidden' || c.overflowY === 'clip';
      if (['auto', 'scroll'].includes(c.overflowX) && ['auto', 'scroll'].includes(c.overflowY)) break; // 스크롤 칸이 먼저 자르면 밀어서 볼 수 있어요
      if (['auto', 'scroll'].includes(c.overflowX) && !hy) break;
      if (!hx && !hy) { if (c.position === 'fixed') break; continue; }
      const b = q.getBoundingClientRect();
      const bl = b.left + q.clientLeft, br = bl + q.clientWidth, bt = b.top + q.clientTop, bb = bt + q.clientHeight;
      if (hx && (r.left < bl - 1 || r.right > br + 1) && c.textOverflow !== 'ellipsis' && !(el === q.firstElementChild && q.scrollWidth <= q.clientWidth + 1)) { out.push(`옆이 잘림: ${nm(el)} [${Math.round(r.left)}..${Math.round(r.right)}] in ${nm(q).slice(0, 40)} [${Math.round(bl)}..${Math.round(br)}]`); break; }
      if (hy && (r.top < bt - 1 || r.bottom > bb + 1) && !c.webkitLineClamp?.match(/\d/)) { out.push(`위아래가 잘림: ${nm(el)} in ${nm(q).slice(0, 40)}`); break; }
      if (c.position === 'fixed') break;
    }
    if (cs(el).pointerEvents === 'none') continue; // 누름을 통과시키는 것(알림 등)은 아래 '글자끼리 겹침'으로만 봐요
    // 가려짐: 안쪽 다섯 점을 찍어서 맨 위 요소가 자기(또는 자식·조상)인지
    const rad = parseFloat(cs(el).borderTopLeftRadius) || 0, ins = Math.max(4, rad * 0.3 + 1); // 둥근 모서리 바깥은 빼요
    const ix = Math.min(ins, (x1 - x0) / 4), iy = Math.min(ins, (y1 - y0) / 4);
    const pts = [[(x0 + x1) / 2, (y0 + y1) / 2], [x0 + ix, y0 + iy], [x1 - ix, y0 + iy], [x0 + ix, y1 - iy], [x1 - ix, y1 - iy]];
    let hit = null, n = 0;
    for (const [x, y] of pts) {
      const t = document.elementFromPoint(x, y);
      if (!t || el.contains(t) || t.contains(el)) continue;
      if (t.closest('.htoast')) continue; // 아래 토스트는 잠깐 떠 있는 게 맞아요
      if (cs(t).pointerEvents === 'none') continue;
      n++; hit = hit || t;
    }
    if (n >= 2 || (n === 1 && hit && hasText(el) && !el.closest('.cap'))) {
      const k = nm(el) + '|' + nm(hit);
      if (!seen.has(k)) { seen.add(k); out.push(`가려짐(${n}/5): ${nm(el)} ← ${nm(hit)}`); }
    }
  }
  for (const el of document.querySelectorAll('body *')) { if (el.scrollLeft > 0 && ['hidden', 'clip'].includes(cs(el).overflowX) && shown(el)) out.push(`숨은 가로 밀림 ${el.scrollLeft}px: ${nm(el).slice(0, 40)}`); }
  // 글자끼리 겹침: 줄 조각(getClientRects)끼리 좌표로 비교해요 (위아래 순서와 상관없이)
  {
    const T = leaves.filter((el) => hasText(el) && !(modalOpen && !inModal(el)) && !el.closest('.htoast'));
    const R = [];
    for (const el of T) {
      const { x0, y0, x1, y1 } = clip(el);
      if (x1 - x0 < 4 || y1 - y0 < 4) continue;
      for (const q of el.getClientRects()) {
        const a = { x0: Math.max(q.left, x0), y0: Math.max(q.top, y0), x1: Math.min(q.right, x1), y1: Math.min(q.bottom, y1) };
        if (a.x1 - a.x0 > 3 && a.y1 - a.y0 > 3) R.push([el, a]);
      }
    }
    const seen2 = new Set();
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const [ea, a] = R[i], [eb, b] = R[j];
      if (ea === eb || ea.contains(eb) || eb.contains(ea)) continue;
      const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (w > 3 && h > 3) { const k = nm(ea) + '|' + nm(eb); if (!seen2.has(k)) { seen2.add(k); out.push(`글자끼리 겹침 ${Math.round(w)}×${Math.round(h)}: ${nm(ea)} ↔ ${nm(eb)}`); } }
    }
  }
  // 칸 안 글자가 넘쳐요 (말줄임이 아닌데 잘림)
  for (const el of document.querySelectorAll('button, .btn, .tag, .chips span, label, h1, h2, h3, p, b, small, .state, .pill, .sigchip, input')) {
    if (!shown(el) || (modalOpen && !inModal(el))) continue;
    const c = cs(el);
    const tol = 2;
    if (el.scrollWidth > el.clientWidth + tol && c.overflowX !== 'visible' && c.textOverflow !== 'ellipsis' && el.tagName !== 'INPUT') out.push(`가로로 넘침(잘림): ${nm(el)} ${el.scrollWidth}>${el.clientWidth}`);
    if (el.scrollHeight > el.clientHeight + tol && (c.overflowY === 'hidden' || c.overflowY === 'clip') && !c.webkitLineClamp?.match(/\d/)) out.push(`세로로 넘침(잘림): ${nm(el)} ${el.scrollHeight}>${el.clientHeight}`);
    if (c.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) out.push(`말줄임(…): ${nm(el)}`);
    // 줄바꿈 없이 버튼 밖으로 삐져나감 (overflow visible 인 버튼)
    if ((el.tagName === 'BUTTON' || el.classList.contains('btn')) && c.overflowX === 'visible') {
      const r = el.getBoundingClientRect();
      for (const ch of el.children) { if (!shown(ch)) continue; const q = ch.getBoundingClientRect(); if (q.right > r.right + 2 || q.left < r.left - 2 || q.bottom > r.bottom + 2 || q.top < r.top - 2) { out.push(`버튼 밖으로 나감: ${nm(ch)} in ${nm(el)}`); break; } }
    }
  }
  // 누르는 칸이 너무 작아요 (44px 미만)
  for (const el of document.querySelectorAll('button, a[href], input, [role=button], label.consent, .tchip')) {
    if (!shown(el) || (modalOpen && !inModal(el))) continue;
    const r = el.getBoundingClientRect();
    // 라벨 안의 체크박스는 라벨 전체가 누르는 칸이에요
    const lab = el.tagName === 'INPUT' && el.closest('label');
    if (lab) { const q = lab.getBoundingClientRect(); if (q.height >= 43.5 && q.width >= 43.5) continue; }
    if ((r.height < 43.5 || r.width < 43.5) && cs(el).position !== 'absolute' || (r.height < 32)) {
      const { x1, x0, y1, y0 } = clip(el); if (x1 - x0 < 6 || y1 - y0 < 6) continue;
      out.push(`작은 터치: ${nm(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
  }
  // 깨진 그림
  for (const im of document.querySelectorAll('img')) if (shown(im) && im.complete && !im.naturalWidth) out.push(`깨진 그림: ${im.getAttribute('src')}`);
  return out;
})()
