import art2
from art2 import *
from skimage.segmentation import watershed
if not os.path.exists('ks.json'):
    from frames import SRC,FR
    ks=sorted(f'{s}/{f}' for s in SRC for f in FR[s]);KS={}
    for i,k in enumerate(ks):
        a=np.vstack(load(*[k.split('/')[0],int(k.split('/')[1])]));x0,y0=a.min(0)-6;x1,y1=a.max(0)+6
        KS[k]=[i//30,i%30%6,i%30//6,float(min(326/(x1-x0),326/(y1-y0))),float((x0+x1)/2),float((y0+y1)/2)]
    json.dump(KS,open('ks.json','w'))
KS=json.load(open('ks.json'));AT={(v[0],v[1],v[2]):k for k,v in KS.items()}
def at(p,x,y):
    k=AT[p,int(x//330),int(y//330)];_,c,r,z,cx,cy=KS[k];return k,((x-c*330-163)/z+cx,(y-r*330-163)/z+cy)
FIX={}
def loadfix(fn='fix.txt'):
    for l in open(fn):
        q=l.split('#')[0].split()
        if len(q)<3:continue
        op,p=q[0],int(q[1][1:]);pts=[tuple(map(float,a.split(','))) for a in q[2:]]
        if op in 'Hh' or op=='-' or op[0]=='+':
            for a in pts:
                k,s=at(p,*a);FIX.setdefault(k,[]).append((op,[s]))
        else:
            k=at(p,*pts[0])[0];_,c,r,z,cx,cy=KS[k]
            FIX.setdefault(k,[]).append((op,[((x-c*330-163)/z+cx,(y-r*330-163)/z+cy) for x,y in pts]))
if os.path.exists('fix.txt'):loadfix()
PAINT={}
def loadpaint(fn='paint.txt'):
    for l in open(fn):
        q=l.split('#')[0].split()
        if len(q)>2:PAINT.setdefault(q[0],[]).append((q[1],[tuple(map(float,a.split(','))) for a in q[2:]]))
if os.path.exists('paint.txt'):loadpaint()
def paint(key,body,M):
    Z=np.zeros_like(body)
    for op,pts in PAINT.get(key,[]):
        if op[0]=='-':M.pop(NAME[op[1]],None);continue
        c=pm(pts)
        if op=='BG':body=body&~c
        if op=='BD':body=body|c
        if op[0]=='=':M.pop(NAME[op[1]],None);op=op[1]
        if op in('BG','CL') or op in NAME:
            for k in M:M[k]=M[k]&~c
        if op in NAME:M[NAME[op]]=M.get(NAME[op],Z)|c
    for k in M:M[k]=M[k]&body
    return body,M
def seg(key,L=None):
    fn='cache/seg-'+key.replace('/','-')+'.npz'
    if L is None and os.path.exists(fn):
        z=np.load(fn);return z['ws'].astype(np.int32),z['bg'],z['d'].astype(np.float32)
    ws,bg,d=segment(L or load(key.split('/')[0],int(key.split('/')[1])))
    if L is None:np.savez_compressed(fn,ws=ws.astype(np.int16),bg=bg,d=np.minimum(d,250).astype(np.float16))
    return ws,bg,d
def hole(ws,d,x,y,gap=2.2):
    """cells forming the open area around a point"""
    i,j=int(y*K),int(x*K)
    for r in range(0,12):
        q=d[max(0,i-r*2):i+r*2+1,max(0,j-r*2):j+r*2+1]
        if q.size and q.max()>gap*K+1:
            u=np.unravel_index(q.argmax(),q.shape);i,j=max(0,i-r*2)+u[0],max(0,j-r*2)+u[1];break
    lab,_=nd.label(d>gap*K);c=lab==lab[i,j]
    if lab[i,j]==0:return [ws[i,j]]
    n=ws.max()+1;a=np.bincount(ws.ravel(),minlength=n);b=np.bincount(ws.ravel(),weights=c.ravel(),minlength=n);e=np.bincount(ws.ravel(),weights=(lab>0).ravel(),minlength=n)
    return np.where(b>.5*np.maximum(e,1))[0]
def pm(pts):
    im=Image.new('1',(N,N));ImageDraw.Draw(im).polygon([(x*K,y*K) for x,y in pts],fill=1);return np.asarray(im).copy()
GR={} # key:(lines from frame, polygon)
def frame3(key,gr=None):
    s,f=key.rsplit('/',1);ws,bg,d=seg(key);L=load(s,int(f));bg=bg.copy()
    for op,pts in FIX.get(key,[]):
        if op=='H':bg[hole(ws,d,*pts[0])]=True
        if op=='h':bg[ws[int(pts[0][1]*K),int(pts[0][0]*K)]]=True
    body=~bg[ws];M={}
    ff='cache/fine-'+key.replace('/','-')+'.npz';L2=None
    if os.path.exists(ff):
        z=np.load(ff);L2=[z[k] for k in z.files];w2,b2,d2=segment(L2);b2=b2.copy()
        for op,pts in FIX.get(key,[]):
            if op=='H':b2[hole(w2,d2,*pts[0])]=True
            if op=='h':b2[w2[int(pts[0][1]*K),int(pts[0][0]*K)]]=True
    for m,cs in LAB.get(key,{}).items():
        r=np.zeros_like(body)
        for c in cs:
            q=re.match(r'(\d+)(.*)',c);n=int(q[1]);t=ws==n
            for op,v in re.findall(r'([<rv^])(\d+)',q[2]):
                (X,Y,x0,y0,Z,_,_),fa=LAYS[key];v=int(v)*fa
                u=((v-X)/Z+x0)*K if op in '<r' else ((v-Y)/Z+y0)*K
                a=np.arange(N)[None,:] if op in '<r' else np.arange(N)[:,None]
                t=t&((a<u) if op in '<^' else (a>=u))
            r|=t
        M[NAME[m]]=r
    Z=np.zeros_like(body)
    for op,pts in FIX.get(key,[]):
        if op in 'Hh':continue
        if op[0] in '+-':
            x,y=pts[0];c=ws==ws[int(np.clip(y*K,0,N-1)),int(np.clip(x*K,0,N-1))]
        else:c=pm(pts)
        for k in M:M[k]=M[k]&~c
        if op[0] in '+P':M[NAME[op[1]]]=M.get(NAME[op[1]],Z)|c
    if L2:L,body,d=L2,~b2[w2],d2
    body,M=paint(key,body,M)
    return L,body,M,d
def belly(m,d,body,s=9):
    """round off the cut edges that no drawn line covers"""
    m=m[::2,::2];dd=d[::2,::2]/K;b=body[::2,::2];k=K/2
    free=(dd>1.3)&b;lab,n=nd.label(free)
    out=np.zeros(m.shape,bool)
    for i,sl in enumerate(nd.find_objects(lab),1):
        sl=tuple(slice(max(0,a.start-30),a.stop+30) for a in sl);c=lab[sl]==i;q=c&m[sl];t=c.sum();g=q.sum()
        if g<12*k*k:continue
        if g>.94*t:out[sl]|=c;continue
        cf=c.astype(np.float32);l2,n2=nd.label(q);ee=dd[sl]
        for u in range(1,n2+1):
            w=l2==u;A=int(w.sum())
            if A<12*k*k:continue
            su=min(s,max(1.5,.3*np.sqrt(A)/k))
            v=nd.gaussian_filter(w.astype(np.float32),su*k)/np.maximum(nd.gaussian_filter(cf,su*k),1e-3)
            v=np.where(c&(v>.12),v-.3*np.exp(-ee/(su*.7)),-9)
            t=np.partition(v.ravel(),-A)[-A];r=c&(v>=t)&(v>-5)
            l4,n4=nd.label(r)
            if n4>1:
                z=np.bincount(l4.ravel());z[0]=0;r=np.isin(l4,np.where(z>.12*A)[0])&(l4>0)
            out[sl]|=r
    # fill small gaps enclosed by colour
    rest=free&~out;l3,n3=nd.label(rest)
    for i,sl in enumerate(nd.find_objects(l3),1):
        sl=tuple(slice(max(0,a.start-8),a.stop+8) for a in sl);c=l3[sl]==i
        if c.sum()>90*k*k:continue
        ring=nd.binary_dilation(c,iterations=6)&~c&(free[sl]|~b[sl])
        if ring.sum() and (out[sl]&ring).sum()>.72*ring.sum():out[sl]|=c
    # spread under the lines
    _,ix=nd.distance_transform_edt(~free,return_indices=True)
    near=nd.distance_transform_edt(~free)<2.6*k
    o=out[ix[0],ix[1]]&near&b|out
    return o
def polys2(m,tol=.35):
    g=np.pad(nd.gaussian_filter(m.astype(np.float32),.45*K),1);o=[]
    for c in find_contours(g,.5):
        if len(c)<14:continue
        a=(approximate_polygon(c,tol*K/2)-1)*2/K
        if len(a)>3:o.append(a[:,::-1])
    return o
def build3(key,pri,sec,gr=None):
    L,body,M,d=frame3(key);Z=np.zeros_like(body);P=Z.copy();S=Z.copy()
    for m in pri:P|=M.get(m,Z)
    for m in sec:S|=M.get(m,Z)
    S&=~P;u=belly(P|S,d,body);p=belly(P,d,body)&u
    return dict(lines=L,body=polys(body),sec=polys2(u&~p),pri=polys2(p),has=sorted(k for k in M if M[k].any()))
