from art3 import *
import pickle
from show import draw
from fine import sub
def cr(p,closed=False,n=10):
    p=np.array(p,float);m=len(p)
    if m<3:return p
    q=np.vstack([p[-1:],p,p[:2]]) if closed else np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]])
    o=[]
    for i in range(1,len(q)-2):
        a,b,c,d=q[i-1:i+3];t=np.linspace(0,1,n,endpoint=False)[:,None]
        o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t**2+(3*b-a-3*c+d)*t**3))
    return np.vstack(o+[q[-2:-1]])
def ins(polys):
    m=np.zeros((N,N),bool)
    for p in polys:m|=pm(p)
    return lambda x,y:bool(m[min(N-1,max(0,int(y*K))),min(N-1,max(0,int(x*K)))])
def box(a,b,c,d):return [(a,b),(c,b),(c,d),(a,d)]
SAMPLES=('bench-press','squat','pull-up','bicep-curl')
def raw(key):
    fn='cache/raw-'+key.replace('/','-')+'.pkl'
    s,f=key.split('/')
    if s in SAMPLES:
        import make
        L,body,lay=make.art(s,int(f));d=nd.distance_transform_edt(~raster(L))
        body,M=paint(key,body.copy(),{'P':lay[make.P].copy(),'S':lay[make.Q].copy()})
        return L,body,M,d
    return frame3(key)
CUR=None
def G(key,pri=(),sec=(),keep=None,cut=(),lcut=(),bcut=(),fill=(),add={},clear=(),reseg=None):
    """one layer from a source frame. keep/cut: polygons in source units; fill: extra body; add: {muscle:[polygon]}"""
    if CUR:pri,sec=CUR
    L,body,M,d=raw(key);body=body.copy()
    if key.split('/')[0] in SAMPLES:
        if 'P' in M and pri and pri[0] not in ('P',):pri=list(pri)+['P'];sec=list(sec)+['S']
    if keep:
        m=np.zeros_like(body)
        for p in keep:m|=pm(p)
        body&=m;k=ins(keep);L=sub(L,k)
    for p in list(cut)+list(bcut):
        body&=~pm(p)
    if cut or lcut:
        k=ins(list(cut)+list(lcut));L=sub(L,lambda x,y:not k(x,y))
    if reseg is not None:
        w2,b2,_=segment(L+[np.array(x,float) for x in reseg]);body&=~b2[w2]
    for p in fill:body|=pm(p)
    Z=np.zeros_like(body);M=dict(M)
    for p in clear:
        q=pm(p)
        for m in M:M[m]=M[m]&~q
    for m,ps in add.items():
        for p in ps:M[m]=M.get(m,Z)|pm(p)
    P=Z.copy();S=Z.copy()
    for m in pri:P|=M.get(m,Z)
    for m in sec:S|=M.get(m,Z)
    P&=body;S&=body&~P
    if cut or lcut or keep:d=nd.distance_transform_edt(~raster(L))
    u=belly(P|S,d,body);p=belly(P,d,body)&u
    return dict(lines=L,body=polys(body),sec=polys2(u&~p),pri=polys2(p),has=sorted(k for k in M if (M[k]&body).any()))
def TR(A,s=1,rot=0,piv=(0,0),mv=(0,0),flip=None):
    c,n=np.cos(np.radians(rot)),np.sin(np.radians(rot));R=np.array([[c,-n],[n,c]]);pv=np.array(piv,float)
    def f(p):
        p=np.asarray(p,float)
        if flip is not None:p=p*[-1,1]+[2*flip,0]
        return ((p-pv)*s)@R.T+pv+np.array(mv,float)
    return {k:[f(p) for p in A[k]] for k in('lines','body','sec','pri')}
def E(body=(),lines=(),pri=(),sec=()):return dict(body=[np.array(p,float) for p in body],lines=[np.array(p,float) for p in lines],pri=[np.array(p,float) for p in pri],sec=[np.array(p,float) for p in sec])
def outline(p,extra=()):
    p=np.array(p,float);return E([p],[np.vstack([p,p[:1]])]+list(extra))
def ell(cx,cy,a,b,rot=0,n=48):
    t=np.linspace(0,2*np.pi,n,endpoint=False);p=np.c_[a*np.cos(t),b*np.sin(t)];r=np.radians(rot)
    return p@np.array([[np.cos(r),np.sin(r)],[-np.sin(r),np.cos(r)]])+[cx,cy]
def kb(cx,cy,r=22,rot=0):
    """kettlebell; (cx,cy) middle of the bell"""
    t=np.linspace(np.radians(118),np.radians(422),60);bell=np.c_[np.cos(t),np.sin(t)]*r          # flat foot
    hw=cr([(-.62,-.72),(-.78,-1.25),(-.62,-1.72),(-.3,-1.86),(.3,-1.86),(.62,-1.72),(.78,-1.25),(.62,-.72)])*r
    hi=cr([(-.36,-.9),(-.5,-1.22),(-.4,-1.46),(-.2,-1.54),(.2,-1.54),(.4,-1.46),(.5,-1.22),(.36,-.9)])*r
    a=np.radians(rot);R=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]);m=lambda p:p@R+[cx,cy]
    ring=np.vstack([hw,hi[::-1]])
    return E([m(ring),m(bell)],[m(hw),m(hi),m(np.vstack([bell,bell[:1]]))])
def fist(cx,cy,w=22,h=20,rot=0,flip=1):
    p=cr([(-.5,-.3),(-.3,-.5),(.3,-.5),(.5,-.28),(.52,.25),(.3,.5),(-.3,.5),(-.52,.25)],True)*[w*flip,h]
    fs=[np.array([(-.18,.46),(-.16,.08)])*[w*flip,h],np.array([(.08,.47),(.09,.08)])*[w*flip,h],np.array([(.3,.42),(.31,.1)])*[w*flip,h],cr([(-.48,-.02),(-.1,-.1),(.3,-.06)])*[w*flip,h]]
    a=np.radians(rot);R=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]);m=lambda q:q@R+[cx,cy]
    return outline(m(p),[m(f) for f in fs])
def db(cx,cy,a=15,b=20,dx=-16,dy=-3,rot=0):
    """dumbbell seen nearly end-on: far head, bar, near head"""
    return [outline(ell(cx+dx,cy+dy,a*.9,b*.9,rot)),]+[outline(ell(cx,cy,a,b,rot))]
def line(*p):return E([],[np.array(p,float)])
def show(D,size,box=None,bg=None):
    if box is None:a=np.vstack([p for A in D for p in A['lines']]);x0,y0=a.min(0)-6;x1,y1=a.max(0)+6
    else:x0,y0,x1,y1=box
    z=min(size/(x1-x0),size/(y1-y0))*2;im=Image.new('RGB',(size*2,size*2),bg or COL['bg'])
    for A in D:draw(im,A,size-(x0+x1)/2*z,size-(y0+y1)/2*z,z)
    return im.resize((size,size),Image.LANCZOS)
REG={}
def ex(slug):
    def w(f):REG[slug]=f;return f
    return w
def sheet(ds,fn,c=480,cols=4):
    im=Image.new('RGB',(cols*c,-(-len(ds)//cols)*c),'#000')
    for i,(n,D) in enumerate(ds):
        t=show(D,c-4);ImageDraw.Draw(t).text((4,2),n,fill='#7fd0ff',font=ImageFont.load_default(13));im.paste(t,(i%cols*c,i//cols*c))
    im.save(fn)
