"""
"뭐래" 마크와 앱 아이콘을 만들어요.  python3 scripts/make-icon.py 받은폴더 [face|bubble]

받은폴더에는 Microsoft Fluent Emoji(MIT) 3D 원본 256x256 두 장이 있어야 해요.
  1f4ac.png  말풍선 (speech balloon)
  2753.png   물음표 (question mark)
  1f914.png  생각하는 얼굴 (thinking face) — face 로 만들 때
npm 의 @lobehub/fluent-emoji-3d 에 assets/1f4ac.webp, assets/2753.webp 로 들어 있어요 (webp → png 로 바꿔서).

마크 bubble = 말풍선 안에 물음표. 물음표는 밝기만 남기고 테마 초록으로 다시 칠해요. "방금 뭐래?" 를 그림 하나로.
마크 face(기본, 지금 쓰는 것) = 생각하는 얼굴. "뭐래?" 하고 갸웃하는 표정. 28px 로고에서도 또렷해요.
  assets/emoji/mark.png        첫 화면(초록 바탕)에 크게
  assets/icons/*.png           초록 네모 위에 마크. 앱 안 로고도 icon-192 를 작게 써요
테마 색을 바꾸면 THEME 한 줄만 고치면 돼요.
"""
import sys, os
from PIL import Image, ImageOps, ImageDraw

SRC = sys.argv[1]
KIND = sys.argv[2] if len(sys.argv) > 2 else 'face'
THEME = (4, 120, 87)  # #047857
S = 4
bubble = Image.open(os.path.join(SRC, '1f4ac.png')).convert('RGBA')
q = Image.open(os.path.join(SRC, '2753.png')).convert('RGBA')
green_q = ImageOps.colorize(ImageOps.grayscale(q), (3, 84, 61), (52, 211, 153)).convert('RGBA')
green_q.putalpha(q.getchannel('A'))

def mark(size):
    big = size * S
    if KIND == 'face':
        return Image.open(os.path.join(SRC, '1f914.png')).convert('RGBA').resize((big, big), Image.LANCZOS).resize((size, size), Image.LANCZOS)
    m = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    m.alpha_composite(bubble.resize((big, big), Image.LANCZOS))
    qs = int(big * 0.46)  # 말풍선 몸통(꼬리 빼고) 가운데에 들어가는 크기
    m.alpha_composite(green_q.resize((qs, qs), Image.LANCZOS), ((big - qs) // 2, int(big * 0.20)))
    return m.resize((size, size), Image.LANCZOS)

def icon(size, pad, rounded):
    big = size * S
    base = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(base)
    if rounded:
        d.rounded_rectangle([0, 0, big - 1, big - 1], radius=int(big * 0.22), fill=THEME + (255,))
    else:
        d.rectangle([0, 0, big, big], fill=THEME + (255,))
    inner = int(big * (1 - pad * 2))
    base.alpha_composite(mark(inner // S).resize((inner, inner), Image.LANCZOS), ((big - inner) // 2, (big - inner) // 2 + int(big * 0.02)))
    return base.resize((size, size), Image.LANCZOS)

os.makedirs('assets/icons', exist_ok=True)
mark(192).save('assets/emoji/mark.png', optimize=True)
icon(192, .14, True).save('assets/icons/icon-192.png', optimize=True)
icon(512, .14, True).save('assets/icons/icon-512.png', optimize=True)
# 마스커블은 안드로이드가 동그랗게도 자르니까 가운데 80% 안에만 그려요
icon(512, .22, False).save('assets/icons/icon-maskable-512.png', optimize=True)
icon(180, .14, False).save('assets/icons/apple-touch-icon.png', optimize=True)
print('done')
