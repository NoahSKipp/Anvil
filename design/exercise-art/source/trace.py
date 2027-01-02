import numpy as np
from scipy import ndimage as nd
from skimage.morphology import skeletonize,remove_small_objects
from lines import ink,width
N8=[(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
def trace(ex,f):
    """centre lines of a drawing as smooth polylines in 0..512 units"""
    m=ink(ex,f);w=width(m)
    m=nd.gaussian_filter(m.astype(float),2.2)>.5
    m=remove_small_objects(m,60); m=~remove_small_objects(~m,40)
    sk=skeletonize(m);P=set(map(tuple,np.argwhere(sk)))
    nb=lambda p:[(p[0]+a,p[1]+b) for a,b in N8 if (p[0]+a,p[1]+b) in P]
    deg={p:len(nb(p)) for p in P}
    nodes={p for p in P if deg[p]!=2};seen=set();paths=[]
    def walk(a,b):
        path=[a,b];seen.add((a,b))
        while path[-1] not in nodes:
            n=[q for q in nb(path[-1]) if q!=path[-2] and q not in path[-3:]]
            if not n:break
            path.append(n[0])
            if path[-1]==path[0]:break
        seen.add((path[-1],path[-2]));return path
    for a in nodes:
        for b in nb(a):
            if (a,b) not in seen:paths.append(walk(a,b))
    done={q for p in paths for q in p}
    for p in P-done:
        if p in done:continue
        n=nb(p)
        if not n:continue
        q=[p,n[0]]
        while True:
            k=[x for x in nb(q[-1]) if x not in q[-4:] and (x not in done)]
            if not k or len(q)>1e5:break
            q.append(k[0]);done.add(k[0])
            if k[0]==p:break
        done.update(q);paths.append(q+[p] if len(q)>20 else q)
    out=[]
    for p in paths:
        ends=(deg.get(p[0],2)==1)+(deg.get(p[-1],2)==1)
        L=len(p)
        if ends==1 and L<w*3*1.3+4:continue      # spur left by the thickness
        if L<5 and ends:continue
        a=np.array(p,float)
        if L>6:
            closed=p[0]==p[-1];s=min(5,L/5)
            b=nd.gaussian_filter1d(a,s,axis=0,mode='wrap' if closed else 'nearest')
            if not closed:
                t=np.minimum(np.arange(L),np.arange(L)[::-1])/(2*s);t=np.clip(t,0,1)[:,None];b=a*(1-t)+b*t
            a=b[::3] if closed else np.vstack([b[:-1:3],b[-1:]])
        out.append(a[:,::-1]/3)
    return out
