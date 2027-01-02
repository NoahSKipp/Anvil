# finer traces for machine details: writes cache/fine-<key>.npz
import numpy as np,json,warnings
warnings.filterwarnings('ignore')
import lines,trace
from PIL import Image,ImageDraw
from cells import load
al=json.load(open('al2.json'))
def sub(L,inside):
    """cut polylines: keep runs where inside(p) is true"""
    o=[]
    for p in L:
        q=np.vstack([np.linspace(a,b,max(2,int(np.hypot(*(b-a))/1)+1))[:-1] for a,b in zip(p[:-1],p[1:])]+[p[-1:]])
        k=np.array([inside(*a) for a in q]);i=0
        while i<len(q):
            if k[i]:
                j=i
                while j<len(q) and k[j]:j+=1
                if j-i>2:o.append(q[i:j])
                i=j
            else:i+=1
    return o
def save(k,L):np.savez('cache/fine-'+k.replace('/','-')+'.npz',*L)
def graft(s,rect,r2=None):
    """machine part of frame 3 taken from frame 1; rect as fractions of the frame-3 extent"""
    t,tx,ty=al[f'{s}/3'];A=load(s,1);B=load(s,3);a=np.vstack(B);x0,y0=a.min(0);w,h=a.max(0)-a.min(0)
    R=(x0+rect[0]*w,y0+rect[1]*h,x0+rect[2]*w,y0+rect[3]*h);ins=lambda x,y:(R[0]<=x<=R[2] and R[1]<=y<=R[3]) or bool(r2 and x>=x0+r2[0]*w and y>=y0+r2[1]*h)
    A=[(p-(tx,ty))/t for p in A];return sub(B,lambda x,y:not ins(x,y))+sub(A,ins)
if __name__=='__main__':
    lines.RR=2.0;save('pec-deck/3',trace.trace('pec-deck',3))
    o=lines.close
    b=np.vstack(load('assault-bike',3));x0,y0=b.min(0);w,h=b.max(0)-b.min(0)
    def mix(m,r):
        if r!=2.0:return o(m,r)
        c=o(m,2.0);f=o(m,1.1);im=Image.new('1',(1536,1536));z=lambda u,v:((x0+u*w)*3,(y0+v*h)*3)
        ImageDraw.Draw(im).polygon([z(*q) for q in [(.5,.2),(1.02,.2),(1.02,1.02),(.3,1.02),(.3,.58),(.42,.5)]],fill=1)
        return np.where(np.asarray(im),f,c)
    lines.close=mix;save('assault-bike/3',trace.trace('assault-bike',3));lines.close=o
    save('cable-woodchop/3',graft('cable-woodchop',(.72,.5,.98,.8)))
    save('overhead-tricep-extension/3',graft('overhead-tricep-extension',(.68,.0,1.05,1.05),(.57,.8)))
