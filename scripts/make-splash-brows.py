import cv2, numpy as np
from PIL import Image
src='/home/claude/school-help/assets/icons/icon-512.png'
im=np.array(Image.open(src).convert('RGBA'))
rgb=im[:,:,:3].astype(int); a=im[:,:,3]; H,W=a.shape
yy,xx=np.mgrid[0:H,0:W]
dark=(rgb.sum(axis=2)<330)&(a>40)&((rgb[:,:,1]-rgb[:,:,0])<15)
bright=rgb.sum(axis=2)>560
# 왼쪽 눈썹: 얼굴 위 가장자리
mL=dark&(xx>=140)&(xx<236)&(yy>=104)&(yy<150)
# 오른쪽 눈썹: 눈 위 띠(156~177) + 양 끝(178~181, 흰자 바깥)
mR=dark&(xx>=276)&(xx<384)&(yy>=150)&((yy<=177)|((yy<=186)&((xx<296)|(xx>342))))
def grow(m,n): return cv2.dilate(m.astype(np.uint8)*255,np.ones((3,3),np.uint8),iterations=n)>0
base=im.copy()
# 왼쪽: 주변 색으로 메우기
# 오른쪽: 열마다 눈썹 위 얼굴색을 아래로 끌어내려요(눈꺼풀 피부처럼)
gR=grow(mR,3)&~bright
# 오른쪽 눈썹 자리: 같은 줄 왼쪽·오른쪽 얼굴색을 이어 칠하고(높이마다 음영이 같아요), 그 칸만 살짝 흐려 이음매를 없애요
fill=base[:,:,:3].astype(float).copy()
for y in range(140,200):
    xs=np.where(gR[y])[0]
    if not len(xs): continue
    # 이어진 구간마다
    runs=np.split(xs,np.where(np.diff(xs)>1)[0]+1)
    for run in runs:
        x0,x1=run[0]-1,run[-1]+1
        while x0>0 and (bright[y,x0] or gR[y,x0]): x0-=1
        while x1<W-1 and (bright[y,x1] or gR[y,x1]): x1+=1
        cl=base[y,max(0,x0-2),:3].astype(float); cr=base[y,min(W-1,x1+2),:3].astype(float)
        if cr[1]>cr[0]: cr=cl  # 오른쪽이 초록 배경이면 왼쪽 색만
        if cl[1]>cl[0]: cl=cr
        for x in run:
            t=(x-x0)/max(1,(x1-x0)); fill[y,x]=cl*(1-t)+cr*t
w=(~bright).astype(np.float32)[...,None]
blur=cv2.GaussianBlur(fill*w,(0,0),4)/np.maximum(cv2.GaussianBlur(w,(0,0),4)[...,None] if cv2.GaussianBlur(w,(0,0),4).ndim==2 else cv2.GaussianBlur(w,(0,0),4),1e-3)
face_mask=((base[:,:,0].astype(int)>150)&(base[:,:,1].astype(int)<base[:,:,0].astype(int)))
k=cv2.GaussianBlur(gR.astype(np.float32),(0,0),1.5)[...,None]
k=np.clip(k*1.4,0,1)*(~bright)[...,None]
base[:,:,:3]=(base[:,:,:3]*(1-k)+np.where(gR[...,None],blur,base[:,:,:3])*k).astype(np.uint8)

# 왼쪽 눈썹 자리: 머리(원) 밖은 초록 배경, 안은 같은 줄 얼굴색으로. 경계는 거리로 부드럽게 이어요
CX,CY,RR=247.36,256.07,152.66
gL=grow(mL,4)
GREEN=np.array([4,120,87],float)
for y in range(96,160):
    for x in np.where(gL[y])[0]:
        d=np.hypot(x-CX,y-CY)
        # 같은 열에서 아래로 가며 눈썹 밖 첫 얼굴 픽셀 색을 써요(머리 윗부분은 위아래로 색이 이어져요)
        yb=y
        while yb<H-1 and (gL[yb,x] or base[yb,x,1]>base[yb,x,0]): yb+=1
        fc=base[min(H-1,yb+3),x,:3].astype(float)
        t=np.clip((d-(RR-0.8))/1.6,0,1)   # 0=얼굴 안, 1=배경
        base[y,x,:3]=(fc*(1-t)+GREEN*t).astype(np.uint8)

# 채운 칸의 얼룩을 부드럽게: 얼굴 안쪽 칸끼리만 흐려요
inside=np.hypot(xx-CX,yy-CY)<RR-2.5
wm=(inside&~bright).astype(np.float32)
sm=cv2.GaussianBlur(base[:,:,:3].astype(np.float32)*wm[...,None],(0,0),7)/np.maximum(cv2.GaussianBlur(wm,(0,0),7),1e-3)[...,None]
kk=np.clip(cv2.GaussianBlur((gL&inside).astype(np.float32),(0,0),2)*1.5,0,1)[...,None]
base[:,:,:3]=(base[:,:,:3]*(1-kk)+sm*kk).astype(np.uint8)
Image.fromarray(base).save('nobrow.png')
def layer(m):
    s=cv2.GaussianBlur(grow(m,1).astype(np.uint8)*255,(3,3),0)
    o=im.copy(); o[:,:,3]=np.minimum(a,s); return o
Image.fromarray(layer(mL)).save('browL.png'); Image.fromarray(layer(mR)).save('browR.png')
out='/home/claude/school-help/assets/brand/'
Image.open('nobrow.png').resize((264,264),Image.LANCZOS).save(out+'splash-face.png',optimize=True)
Image.open('browR.png').resize((264,264),Image.LANCZOS).save(out+'splash-brow-r.png',optimize=True)
Image.fromarray(layer(mL)).save('browL.png'); Image.open('browL.png').resize((264,264),Image.LANCZOS).save(out+'splash-brow-l.png',optimize=True)
b=Image.open('nobrow.png').convert('RGBA'); b.crop((100,80,420,260)).resize((640,360)).save('nb2.png'); b.crop((120,90,400,260)).resize((560,340)).save('nb_zoom.png')
c=b.copy(); c.alpha_composite(Image.open('browR.png').rotate(5,center=(0.62*512,0.32*512),translate=(0,-23),resample=Image.BICUBIC)); c.crop((120,60,400,260)).resize((560,400)).save('up_zoom.png')
d=b.copy(); d.alpha_composite(Image.open('browR.png')); d.crop((120,60,400,260)).resize((560,400)).save('rest_zoom.png')
