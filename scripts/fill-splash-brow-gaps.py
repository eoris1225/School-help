# make-splash-brows.py 다음에 한 번 돌려요: 지운 눈썹 자리(왼쪽 머리 윤곽, 오른쪽 눈 위)만 둘레 얼굴색으로 평평하게 메워요. 눈·다른 픽셀은 그대로예요.
# v162 얼굴에서 지운 눈썹 자리만 주변 얼굴색으로 평평하게 메워요(다른 픽셀은 그대로)
import numpy as np, cv2
from PIL import Image
o=np.array(Image.open('assets/icons/icon-512.png').convert('RGBA').resize((264,264),Image.LANCZOS)).astype(float)
f=np.array(Image.open('assets/brand/splash-face.png').convert('RGBA')).astype(float)
H,W=f.shape[:2]; yy,xx=np.mgrid[0:H,0:W]
d=np.abs(o-f).max(axis=2)
GREEN=f[30,128,:3].copy()
out=f.copy()
# --- 왼쪽: 지운 자리 양옆의 실제 머리 윤곽으로 원을 맞춰요
def subedge(x):
    g=f[:,x,1]-f[:,x,0]
    for y in range(20,140):
        if g[y]<0: return y-1+g[y-1]/(g[y-1]-g[y])
pts=[(x+.5,subedge(x)+.5) for x in list(range(52,74))+list(range(110,150))]
A=np.array([[2*x,2*y,1] for x,y in pts]); b=np.array([x*x+y*y for x,y in pts])
cx,cy,c=np.linalg.lstsq(A,b,rcond=None)[0]; R=np.sqrt(c+cx*cx+cy*cy)
res=[np.hypot(x-cx,y-cy)-R for x,y in pts]; print('circle',cx,cy,R,'res',np.abs(res).max())
modL=cv2.dilate((d>2).astype(np.uint8),np.ones((3,3),np.uint8),2)>0
modL&=(xx<128)&(yy<92)
band=(xx>=72)&(xx<=110)&(yy>=40)&(yy<=72)
L=modL|band&(np.hypot(xx+.5-cx,yy+.5-cy)>R-3)
for x in range(W):
    ys=np.where(L[:,x])[0]
    if not len(ys): continue
    yb=ys.max()+1
    while yb<H-1 and L[yb,x]: yb+=1
    fc=f[yb+1,x,:3]
    for y in ys:
        t=np.clip(np.hypot(x+.5-cx,y+.5-cy)-(R-0.5),0,1)
        out[y,x,:3]=fc*(1-t)+GREEN*t
# --- 오른쪽: 둘레 얼굴색(흰자·눈동자 빼고)을 부드럽게 끌어와 채워요
bright=f[:,:,:3].sum(axis=2)>560
dark=f[:,:,:3].sum(axis=2)<330
white=(f[:,:,2]>150)
nearW=cv2.dilate(white.astype(np.uint8),np.ones((3,3),np.uint8),2)>0
skin=(f[:,:,0]>200)&(f[:,:,2]<140)&(f[:,:,0]>f[:,:,1])
modR=cv2.dilate((d>2).astype(np.uint8),np.ones((3,3),np.uint8),4)>0
Rm=modR&(xx>=128)&~white&~dark
w2=(skin&~Rm&~nearW).astype(np.float32)
fillc=None
for sg in (2.5,5,9):
    nc=cv2.GaussianBlur((f[:,:,:3]*w2[...,None]).astype(np.float32),(0,0),sg)/np.maximum(cv2.GaussianBlur(w2,(0,0),sg),1e-6)[...,None]
    okn=cv2.GaussianBlur(w2,(0,0),sg)>0.03
    if fillc is None: fillc=nc; ok=okn
    else: fillc=np.where(ok[...,None],fillc,nc); ok=ok|okn
# 흰자 가장자리 반투명 칸은 원래(v162) 비율대로 섞어요
edge=Rm&nearW
out[Rm&~edge,:3]=fillc[Rm&~edge]
# 칠한 칸만 살짝 다듬기(흰자·눈동자·배경 제외)
w=(~bright&~dark).astype(np.float32)
sm=cv2.GaussianBlur((out[:,:,:3]*w[...,None]).astype(np.float32),(0,0),2.5)/np.maximum(cv2.GaussianBlur(w,(0,0),2.5),1e-3)[...,None]
inside=np.hypot(xx+.5-cx,yy+.5-cy)<R-1.5
seam=(xx>=100)&(xx<=122)&(yy>=50)&(yy<=78)&inside
k=((L|seam)&inside)[...,None]
out[:,:,:3]=np.where(k,sm,out[:,:,:3])
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save('assets/brand/splash-face.png',optimize=True)
dd=np.abs(out-f).max(axis=2); ys,xs=np.where(dd>1); print('changed',len(ys),xs.min(),xs.max(),ys.min(),ys.max())
