import pickle,sys,numpy as np
from collections import deque
from comp import *
R={}
for n in range(4):R.update(pickle.load(open(f'f{n}.pkl','rb')))
def comps(m):
    m=m.copy();o=[]
    H,W=m.shape
    while True:
        i=m.argmax()
        if not m.flat[i]:break
        y,x=divmod(i,W);q=[(y,x)];m[y,x]=0;a=[]
        while q:
            y,x=q.pop();a.append((y,x))
            for b,c in((y+1,x),(y-1,x),(y,x+1),(y,x-1)):
                if 0<=b<H and 0<=c<W and m[b,c]:m[b,c]=0;q.append((b,c))
        a=np.array(a);o.append((len(a),a.mean(0)))
    return o
if __name__=='__main__':
    k=int(sys.argv[1]);C={'P':(0xff,0x6b,0x3d),'S':(0x9c,0x50,0x38)}
    for s in sorted(R)[k::4]:
        for i,fr in enumerate(R[s] or []):
            a=np.vstack([p for A in fr for p in A['lines']]);x0,y0=a.min(0)-6;x1,y1=a.max(0)+6
            F=[dict(A,lines=[]) for A in fr]
            im=np.array(show(F,300,(x0,y0,x1,y1)).convert('RGB')).astype(int);z=max(x1-x0,y1-y0)/300
            P=np.abs(im-C['P']).sum(2)<70;S=np.abs(im-C['S']).sum(2)<40
            for n,m in (('P',P),('any',P|S)):
                for z_,(y,x) in comps(m):
                    if 12<z_*z*z<220:print(s,i,n,'area',round(z_*z*z),'at',round(x0+x*z),round(y0+y*z))
