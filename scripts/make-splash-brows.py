import cv2, numpy as np
from PIL import Image
src='/home/claude/school-help/assets/icons/icon-512.png'
im=np.array(Image.open(src).convert('RGBA'))
rgb=im[:,:,:3].astype(int); a=im[:,:,3]
dark=(rgb.sum(axis=2)<300)&(a>40)&((rgb[:,:,1]-rgb[:,:,0])<15)
mask=np.zeros(dark.shape,np.uint8)
# brow boxes (x0,y0,x1,y1)
boxes=[(140,108,232,146),(280,150,372,173)]
for x0,y0,x1,y1 in boxes:
    sub=dark[y0:y1,x0:x1]
    mask[y0:y1,x0:x1]=sub.astype(np.uint8)*255
core=mask.copy(); mask=cv2.dilate(mask,np.ones((5,5),np.uint8),iterations=1)
bgr=cv2.cvtColor(im[:,:,:3],cv2.COLOR_RGB2BGR)
inp=cv2.inpaint(bgr,mask,7,cv2.INPAINT_TELEA)
base=np.dstack([cv2.cvtColor(inp,cv2.COLOR_BGR2RGB),a])
Image.fromarray(base.astype(np.uint8)).save('nobrow.png')
# brows layer: original pixels where mask, alpha soft
m2=cv2.GaussianBlur(cv2.dilate(core,np.ones((3,3),np.uint8)),(3,3),0)
br=im.copy(); br[:,:,3]=np.minimum(a,m2)
Image.fromarray(br).save('brows.png')
for n in ['nobrow','brows']:
    Image.open(n+'.png').resize((256,256),Image.LANCZOS).save(n+'_s.png')
print(mask.sum()//255)
