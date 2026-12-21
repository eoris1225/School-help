"""
뭐래 로고와 앱 아이콘을 만들어요.

    python3 -m pip install fonttools cairosvg
    python3 scripts/make-brand.py Pretendard-ExtraBold.otf

글꼴은 npm 의 pretendard 패키지(dist/public/static/Pretendard-ExtraBold.otf, SIL OFL 1.1)에서 꺼내요.
글꼴 파일은 레포에 넣지 않고, 글자 모양(선)만 SVG 로 옮겨 담아요.

모양: 초록 네모 위 흰 말풍선, 그 안에 초록 물음표.
      "선생님 말을 못 알아들었을 때 → 뭐래?" 를 그림 하나로 보여 줘요.
      물음표는 고개를 갸웃하듯 살짝 기울여요.

나오는 것
  assets/brand/mark.svg        로고 원본 (둥근 네모, 512)
  assets/brand/wordmark.svg    "뭐래?" 글자 (선, 글자색은 currentColor)
  assets/icons/icon.svg        파비콘 (SVG)
  assets/icons/icon-192.png · icon-512.png           둥근 네모 (purpose any)
  assets/icons/icon-maskable-512.png                 꽉 찬 네모, 그림은 가운데 80% 안 (안드로이드가 동그랗게도 잘라요)
  assets/icons/apple-touch-icon.png                  꽉 찬 네모 180 (iOS 가 알아서 둥글게 잘라요)
  assets/icons/favicon-32.png                        탭 아이콘
그리고 index.html 의 시작 화면 SVG 에 넣을 조각을 화면에 찍어요 (--print).
"""
import sys, os, io
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import cairosvg
from PIL import Image

FONT = sys.argv[1]
THEME = '#047857'   # 칠판 초록. 흰색과 5.48 : 1
WHITE = '#FFFFFF'
os.makedirs('assets/brand', exist_ok=True)
os.makedirs('assets/icons', exist_ok=True)

font = TTFont(FONT)
gs = font.getGlyphSet()
cmap = font.getBestCmap()
upm = font['head'].unitsPerEm


class RoundPen(SVGPathPen):
    """좌표를 정수로 줄여서 SVG 를 작게 만들어요"""
    def __init__(self, glyphSet):
        super().__init__(glyphSet, ntos=lambda v: str(round(v)))


def text_path(text, size, letter=-0.02):
    """글자를 선으로. 기준선이 y=size*0.8, 왼쪽 끝 x=0. (path, 넓이) 를 돌려줘요"""
    from fontTools.pens.boundsPen import BoundsPen
    k = size / upm
    pen, bp = RoundPen(gs), BoundsPen(gs)
    x = 0
    for ch in text:
        g = cmap[ord(ch)]
        for p in (pen, bp):
            gs[g].draw(TransformPen(p, (k, 0, 0, -k, x, size * 0.8)))
        x += (gs[g].width + letter * upm) * k
    return pen.getCommands(), bp.bounds


def glyph_box(ch):
    from fontTools.pens.boundsPen import BoundsPen
    bp = BoundsPen(gs)
    gs[cmap[ord(ch)]].draw(bp)
    return bp.bounds  # xmin, ymin, xmax, ymax (글꼴 단위, 위가 +)


# ---- 물음표 (512 칸 기준) ----
QH = 186                       # 물음표 높이
qx0, qy0, qx1, qy1 = glyph_box('?')
qk = QH / (qy1 - qy0)
qw = (qx1 - qx0) * qk
BUB_CX, BUB_CY = 256, 236      # 말풍선 몸통 가운데
q_pen = RoundPen(gs)
# 글꼴 좌표 → 말풍선 가운데에 오게, 위아래 뒤집기
q_t = TransformPen(q_pen, (qk, 0, 0, -qk, BUB_CX - qw / 2 - qx0 * qk, BUB_CY + QH / 2 + qy0 * qk))
gs[cmap[ord('?')]].draw(q_t)
Q_PATH = q_pen.getCommands()
TILT = -14                     # 갸웃

# 말풍선: 둥근 몸통 + 왼쪽 아래 꼬리
BUBBLE = ('M256 92c99 0 172 58 172 142s-73 142-172 142c-17 0-33-2-48-5'
          'l-62 40c-9 6-20-3-16-13l20-54c-40-26-66-64-66-110 0-84 73-142 172-142z')


def glyph(scale=1.0):
    """흰 말풍선 + 초록 물음표. 512 칸 가운데를 기준으로 scale 만큼 줄여요"""
    t = f'translate(256 256) scale({scale}) translate(-256 -256)'
    return (f'<g transform="{t}"><path fill="{WHITE}" d="{BUBBLE}"/>'
            f'<path fill="{THEME}" transform="rotate({TILT} {BUB_CX} {BUB_CY})" d="{Q_PATH}"/></g>')


def svg(body, size=512):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="{size}" height="{size}">{body}</svg>'


def squircle(n=5.0, steps=32):
    """앱 아이콘 모서리: 원호(rx) 대신 이어지는 곡선 (초타원 |x|^n + |y|^n = 1).
    iOS·토스 앱 아이콘처럼 모서리가 직선에서 부드럽게 휘어요. n=5 는 iOS 아이콘 모양에 가까운 값이에요."""
    import math
    pts = []
    for i in range(steps * 4):
        t = 2 * math.pi * i / (steps * 4)
        c, s_ = math.cos(t), math.sin(t)
        x = 256 + 256 * (abs(c) ** (2 / n)) * (1 if c >= 0 else -1)
        y = 256 + 256 * (abs(s_) ** (2 / n)) * (1 if s_ >= 0 else -1)
        pts.append(f'{x:.1f} {y:.1f}')
    return 'M' + ' L'.join(pts) + 'Z'


SQ = squircle()
ROUNDED = svg(f'<path d="{SQ}" fill="{THEME}"/>' + glyph(1.0))
FULL = svg(f'<rect width="512" height="512" fill="{THEME}"/>' + glyph(1.0))
MASKABLE = svg(f'<rect width="512" height="512" fill="{THEME}"/>' + glyph(0.82))  # 가운데 80% 동그라미 안
SMALL = svg(f'<path d="{SQ}" fill="{THEME}"/>' + glyph(1.12))  # 32px 에서는 그림을 크게

open('assets/brand/mark.svg', 'w').write(ROUNDED + '\n')
open('assets/icons/icon.svg', 'w').write(SMALL + '\n')


def png(src, size, out):
    data = cairosvg.svg2png(bytestring=src.encode(), output_width=size, output_height=size)
    im = Image.open(io.BytesIO(data)).convert('RGBA')
    if not src.count(SQ):
        im = im.convert('RGB')  # 꽉 찬 아이콘은 투명한 곳이 없어요
    im.save(out, optimize=True)


png(ROUNDED, 192, 'assets/icons/icon-192.png')
png(ROUNDED, 512, 'assets/icons/icon-512.png')
png(MASKABLE, 512, 'assets/icons/icon-maskable-512.png')
png(FULL, 180, 'assets/icons/apple-touch-icon.png')
png(SMALL, 32, 'assets/icons/favicon-32.png')

# ---- 글자 "뭐래?" ----
W_SIZE = 100
w_path, (bx0, by0, bx1, by1) = text_path('뭐래?', W_SIZE)
w_box = f'{bx0 - 1:.0f} {by0 - 1:.0f} {bx1 - bx0 + 2:.0f} {by1 - by0 + 2:.0f}'
# 물음표만 초록: '뭐래' 까지의 길이 '뭐래?' 길의 앞부분과 같아서, 그 뒤가 물음표 길이에요
w_head, _ = text_path('뭐래', W_SIZE)
w_q = w_path[len(w_head):] if w_path.startswith(w_head) else ''
w_body = w_head if w_q else w_path
open('assets/brand/wordmark.svg', 'w').write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{w_box}" fill="currentColor"><path d="{w_body}"/>'
    + (f'<path fill="{THEME}" d="{w_q}"/>' if w_q else '') + '</svg>\n')

if '--print' in sys.argv:
    print('MARK', len(BUBBLE) + len(Q_PATH))
    print(f'<path d="{BUBBLE}"/>')
    print(f'<path d="{Q_PATH}"/>')
    print('WORD', w_box, len(w_path))
    print(w_path)
print('done')
