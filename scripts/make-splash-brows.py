import cv2, numpy as np
from PIL import Image
src='/home/claude/school-help/assets/icons/icon-512.png'
im=np.array(Image.open(src).convert('RGBA'))
rgb=im[:,:,:3].astype(int); a=im[:,:,3]; H,W=a.shape
yy,xx=np.mgrid[0:H,0:W]
dark=(rgb.sum(axis=2)<330)&(a>40)&((rgb[:,:,1]-rgb[:,:,0])<15)
bright=rgb.sum(axis=2)>560
# 왼쪽 눈썹: 얼굴 위 가장자리
mL=dark&(xx>=140)&(xx<232)&(yy>=108)&(yy<146)
# 오른쪽 눈썹: 눈 위 띠(156~177) + 양 끝(178~181, 흰자 바깥)
mR=dark&(xx>=276)&(xx<378)&(yy>=150)&((yy<=177)|((yy<=181)&((xx<294)|(xx>344))))
def grow(m,n): return cv2.dilate(m.astype(np.uint8)*255,np.ones((3,3),np.uint8),iterations=n)>0
base=im.copy()
# 왼쪽: 주변 색으로 메우기
mk=(grow(mL,3)&~bright).astype(np.uint8)*255
bgr=cv2.cvtColor(np.ascontiguousarray(base[:,:,:3]),cv2.COLOR_RGB2BGR)
bgr=cv2.inpaint(bgr,mk,7,cv2.INPAINT_TELEA)
base[:,:,:3]=cv2.cvtColor(bgr,cv2.COLOR_BGR2RGB)
# 오른쪽: 열마다 눈썹 위 얼굴색을 아래로 끌어내려요(눈꺼풀 피부처럼)
gR=grow(mR,3)&~bright
for x in range(270,384):
    ys=np.where(gR[:,x])[0]
    if not len(ys): continue
    top=ys.min()-2; c=base[top,x,:3].astype(float)
    for y in ys:
        k=min(1,(y-top)/40)  # 아래로 갈수록 살짝 어둡게(그늘)
        base[y,x,:3]=(c*(1-0.12*k)).astype(np.uint8)
Image.fromarray(base).save('nobrow.png')
def layer(m):
    s=cv2.GaussianBlur(grow(m,1).astype(np.uint8)*255,(3,3),0)
    o=im.copy(); o[:,:,3]=np.minimum(a,s); return o
Image.fromarray(layer(mL)).save('browL.png'); Image.fromarray(layer(mR)).save('browR.png')
out='/home/claude/school-help/assets/brand/'
Image.open('nobrow.png').resize((264,264),Image.LANCZOS).save(out+'splash-face.png',optimize=True)
Image.open('browL.png').resize((264,264),Image.LANCZOS).save(out+'splash-brow-l.png',optimize=True)
Image.open('browR.png').resize((264,264),Image.LANCZOS).save(out+'splash-brow-r.png',optimize=True)
b=Image.open('nobrow.png').convert('RGBA'); b.crop((120,90,400,260)).resize((560,340)).save('nb_zoom.png')
c=b.copy(); c.alpha_composite(Image.open('browL.png').transform(b.size,Image.AFFINE,(1,0,0,0,1,10))); c.alpha_composite(Image.open('browR.png').rotate(7,center=(0.74*512,0.32*512),translate=(0,-22),resample=Image.BICUBIC)); c.crop((120,60,400,260)).resize((560,400)).save('up_zoom.png')
d=b.copy(); d.alpha_composite(Image.open('browL.png')); d.alpha_composite(Image.open('browR.png')); d.crop((120,60,400,260)).resize((560,400)).save('rest_zoom.png')
