"""
그림과 앱 아이콘을 만들어요.  python3 scripts/make-assets.py 받은폴더

1) 3D 그림 줄이기
   Microsoft Fluent Emoji(MIT) 원본은 256x256 이에요. 화면에서는 최대 48px로만
   쓰니까 144x144로 줄이고 색 수를 낮춰서 assets/emoji/ 에 담아요.

2) 앱 아이콘은 이제 scripts/make-brand.py 가 만들어요 (말풍선 + 물음표 로고).
   예전 마이크 아이콘 코드는 지웠어요. 여기서 다시 만들면 새 로고를 덮어써요.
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
