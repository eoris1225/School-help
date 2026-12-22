import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
f = TTFont(sys.argv[1]); gs = f.getGlyphSet(); cmap = f.getBestCmap()
upm = f['head'].unitsPerEm
text = '뭐래?'
x = 0; parts = []; bb = [1e9, 1e9, -1e9, -1e9]
s = 100 / upm  # 100 units tall em
for ch in text:
    g = cmap[ord(ch)]; glyph = gs[g]
    sp = SVGPathPen(gs, lambda v: ('%.1f' % v).rstrip('0').rstrip('.'))
    tp = TransformPen(sp, (s, 0, 0, -s, x, 0))
    glyph.draw(tp)
    bp = BoundsPen(gs); glyph.draw(TransformPen(bp, (s, 0, 0, -s, x, 0)))
    if bp.bounds:
        b = bp.bounds; bb = [min(bb[0], b[0]), min(bb[1], b[1]), max(bb[2], b[2]), max(bb[3], b[3])]
    parts.append((ch, sp.getCommands()))
    x += glyph.width * s - 2  # 살짝 좁게
word = ''.join(p for c, p in parts if c != '?'); qm = ''.join(p for c, p in parts if c == '?')
pad = 1
vb = f'{bb[0]-pad:.0f} {bb[1]-pad:.0f} {bb[2]-bb[0]+2*pad:.0f} {bb[3]-bb[1]+2*pad:.0f}'
open('/home/user/fontwork/out.txt', 'w').write(f'{vb}\n{word}\n{qm}\n')
print(vb, len(word), len(qm))
