"""writes the finished drawings as SVG: transparent, both frames of an exercise in the same view box, one constant line width"""
import pickle,sys,os,json,numpy as np
from comp import *
OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
R={}
for n in range(4):R.update(pickle.load(open(f'f{n}.pkl','rb')))
LW=4.0;PAD=10;S=512
def simp(p,t=.3):
    p=np.asarray(p,float)
    return approximate_polygon(p,t) if len(p)>3 else p
def d(p,f,close):
    """path with soft bends: corners sharper than 50 degrees stay corners, everything else is rounded through the middles"""
    q=f(simp(p));q=q[np.r_[True,np.abs(np.diff(q,axis=0)).sum(1)>.15]]
    ring=close or (len(q)>6 and np.abs(q[0]-q[-1]).sum()<.3)
    if ring and np.abs(q[0]-q[-1]).sum()<.3:q=q[:-1]
    if len(q)<2:return ''
    g=lambda p:'%g %g'%(round(p[0]*10)/10,round(p[1]*10)/10);n=len(q)
    if n<3:return 'M'+g(q[0])+'L'+g(q[1])
    def soft(i):
        a,b=q[i]-q[i-1],q[(i+1)%n]-q[i];return a@b>.64*np.linalg.norm(a)*np.linalg.norm(b)
    idx=range(n) if ring else range(1,n-1);o=['M'+g((q[0]+q[-1])/2 if ring else q[0])]
    for i in idx:
        m=(q[i]+q[(i+1)%n])/2
        if not ring and i==n-2:m=q[-1]
        o.append('Q'+g(q[i])+' '+g(m) if soft(i) else 'L'+g(q[i])+'L'+g(m))
    return ''.join(o)+('z' if ring else '')
def svg(fr,f):
    b=[]
    for A in fr:
        for k,c in(('body','b'),('sec','s'),('pri','p')):
            t=''.join(d(p,f,1) for p in A[k] if len(p)>2)
            if t:b.append(f'<path class="{c}" d="{t}"/>')
        t=''.join(d(p,f,0) for p in A['lines'] if len(p)>1)
        if t:b.append(f'<path class="l" d="{t}"/>')
    st=f'.b,.s,.p{{fill-rule:evenodd}}.b{{fill:{COL["body"]}}}.s{{fill:{COL["sec"]}}}.p{{fill:{COL["pri"]}}}.l{{fill:none;stroke:{COL["line"]};stroke-width:{LW:g};stroke-linecap:round;stroke-linejoin:round}}'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}"><style>{st}</style>{"".join(b)}</svg>\n'
n=b=0;M={}
from musc import MUS
for s in sorted(R):
    if not R[s]:print('none',s);continue
    a=np.vstack([p for fr in R[s] for A in fr for p in A['lines']]);lo,hi=a.min(0),a.max(0);z=(S-2*PAD)/max(hi-lo);o=S/2-(lo+hi)/2*z
    for i,fr in enumerate(R[s]):
        t=svg(fr,lambda p:p*z+o);open(f'{OUT}/{s}-{i+1}.svg','w').write(t);n+=1;b+=len(t)
    M[s]=dict(frames=len(R[s]),primary=list(MUS[s][0]),secondary=list(MUS[s][1]))
json.dump(M,open(f'{OUT}/index.json','w'),indent=1);print(len(M),n,'files',b//1024,'KB')
