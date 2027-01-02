from comp import *
from d8 import mus
REG={}
def ex(s):
    def w(f):REG[s]=f;return f
    return w
def bell(c,rot,far=24,a=9,b=17):
    """dumbbell across the fist: two heads and the handle between"""
    u=np.array([np.cos(np.radians(rot)),-np.sin(np.radians(rot))]);o=[]
    for s in(-1,1):
        m=np.array(c)+u*far*s;o+=[outline(ell(*(m+u*4*s),a,b,rot)),outline(ell(*m,a,b,rot))] if s>0 else [outline(ell(*(m-u*4),a,b,rot)),outline(ell(*m,a,b,rot))]
    return o
@ex('wrist-curl')
def wc():
    o=[]
    for f,(l,r,dl) in {1:((231,245),(326,240),4),3:((230,246),(328,240),4)}.items():
        L=[(0,140),(178,140),(182,232),(196,234),(196,252),(182,256),(182,330),(0,330)]
        R=[(345,140),(512,140),(512,330),(345,330)]
        A=G(f'wrist-curl/{f}',cut=[L,R],lcut=[box(178,233,213,254),box(249,231,311,251)],fill=[box(197,232,213,254)])
        o.append([A]+bell(l,dl)+bell(r,dl))
    return o
@ex('tricep-dip')
def td():
    """the knees rest on the pad of the assistance machine, the pad moves with them"""
    o=[]
    for f in(1,3):
        A=G(f'dip/{f}')
        if f==3:A=TR(A,s=.9048,mv=(24.4,24.4))
        y=403 if f==1 else 469
        col=[outline(box(372,48,396,524)),outline(box(346,524,422,535)),outline([(334,287),(372,278),(372,289),(334,298)])]
        pad=[outline(box(300,y+3,366,y+13)),outline(box(364,y-10,404,y+26)),outline([(198,y-2),(156,y-20),(156,y-4),(198,y+17)]),outline([(198,y-2),(156,y-20),(262,y-20),(304,y-2)]),outline(box(198,y-2,304,y+17))]
        o.append(col+pad+[A])
    return o
if __name__=='__main__':
    import sys
    import comp
    from musc import MUS
    D=[]
    for n in (sys.argv[2:] or list(REG)):
        comp.CUR=MUS[n];D+=[(f'{n} {i}',x) for i,x in enumerate(REG[n]())]
    sheet(D,sys.argv[1],480,4)
