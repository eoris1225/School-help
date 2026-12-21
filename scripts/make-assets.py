"""
그림과 앱 아이콘을 만들어요.  python3 scripts/make-assets.py 받은폴더

1) 3D 그림 줄이기
   Microsoft Fluent Emoji(MIT) 원본은 256x256 이에요. 화면에서는 최대 48px로만
   쓰니까 144x144로 줄이고 색 수를 낮춰서 assets/emoji/ 에 담아요.

2) 앱 아이콘
   테마 색 네모 위에 마이크 그림을 올려요. "선생님 말을 받아 적는 앱"이 한눈에
   보이게요. 테마 색을 바꾸면 THEME 한 줄만 고치면 네 장이 다시 나와요.
"""
import sys, os
from PIL import Image, ImageDraw

SRC = sys.argv[1]
OUT_EMOJI = 'assets/emoji'
OUT_ICON = 'assets/icons'
THEME = (4, 120, 87)  # #047857 Tailwind emerald-700. 흰 글씨 대비 5.48
SS = 4

os.makedirs(OUT_EMOJI, exist_ok=True)
os.makedirs(OUT_ICON, exist_ok=True)

for f in sorted(os.listdir(SRC)):
    if not f.endswith('.png'):
        continue
    im = Image.open(os.path.join(SRC, f)).convert('RGBA').resize((144, 144), Image.LANCZOS)
    im = im.quantize(colors=128, method=Image.FASTOCTREE, dither=Image.NONE).convert('RGBA')
    im.save(os.path.join(OUT_EMOJI, f), optimize=True)

mic = Image.open(os.path.join(SRC, 'mic.png')).convert('RGBA')

def icon(size, pad_ratio, rounded):
    big = size * SS
    base = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(base)
    if rounded:
        d.rounded_rectangle([0, 0, big - 1, big - 1], radius=int(big * 0.22), fill=THEME + (255,))
    else:
        d.rectangle([0, 0, big, big], fill=THEME + (255,))
    inner = int(big * (1 - pad_ratio * 2))
    m = mic.resize((inner, inner), Image.LANCZOS)
    base.alpha_composite(m, ((big - inner) // 2, (big - inner) // 2))
    return base.resize((size, size), Image.LANCZOS)

icon(192, 0.16, True).save(f'{OUT_ICON}/icon-192.png', optimize=True)
icon(512, 0.16, True).save(f'{OUT_ICON}/icon-512.png', optimize=True)
# 마스커블은 안드로이드가 동그랗게도 자르니까 가운데 80% 안에만 그려요
icon(512, 0.24, False).save(f'{OUT_ICON}/icon-maskable-512.png', optimize=True)
icon(180, 0.16, False).save(f'{OUT_ICON}/apple-touch-icon.png', optimize=True)
print('done')

# 3) 단색 그림 (빈 화면용)
#    밝기만 남기고 회청색 한 가지로 다시 칠해요. 음영이 남아서 입체는 그대로예요.
#    색은 "지금 신경 쓸 것"에만 쓰니까, 아무것도 없을 때는 조용해야 해요.
from PIL import ImageOps
os.makedirs(f'{OUT_EMOJI}/mono', exist_ok=True)
for f in ['mic.png', 'star.png', 'pin.png', 'bell.png', 'memo.png', 'calendar.png', 'speech.png']:
    im = Image.open(f'{OUT_EMOJI}/{f}').convert('RGBA')
    g = ImageOps.colorize(ImageOps.grayscale(im), (74, 81, 94), (196, 202, 212)).convert('RGBA')
    g.putalpha(im.getchannel('A'))
    g.save(f'{OUT_EMOJI}/mono/{f}', optimize=True)
