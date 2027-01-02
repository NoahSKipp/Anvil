"""A side-view figure drawn from scratch: joints + own limb contours, no source drawing used."""
from comp import *
def U(v):v=np.array(v,float);return v/np.hypot(*v)
class Limb:
    """bone a->b; offsets: (t along bone, f to the front side, k to the back side). side=+1: front lies to the left of a->b as drawn on screen"""
    def __init__(s,a,b,prof,side=1,bend=0):
        s.a=np.array(a,float);s.b=np.array(b,float);s.d=s.b-s.a;s.L=np.hypot(*s.d);s.u=s.d/s.L;s.n=np.array([s.u[1],-s.u[0]])*side;s.p=np.array(prof,float);s.bend=bend
    def at(s,t,o):
        return s.a+s.u*(s.L*t)+s.n*(o+s.bend*4*t*(1-t))
    def side(s,w,t0=None,t1=None,n=10):
        """contour of one side as curve; w=1 front, 2 back"""
        c=cr([(t,o) for t,o in zip(s.p[:,0],s.p[:,w])],n=n);sg=1 if w==1 else -1
        if t0 is not None:c=c[(c[:,0]>=t0)&(c[:,0]<=t1)]
        return np.array([s.at(t,sg*o) for t,o in c])
    def poly(s):return np.vstack([s.side(1),s.side(2)[::-1]])
    def area(s,t0,t1,f0,f1):
        """muscle patch: from share f0 to f1 across (1 front edge, -1 back edge)"""
        T=np.linspace(t0,t1,24);fr=np.interp(T,s.p[:,0],s.p[:,1]);bk=np.interp(T,s.p[:,0],s.p[:,2])
        mid=lambda f,t,a,b:f*(a if f>0 else b)
        sh=np.clip(1-np.abs((T-t0)/(t1-t0)*2-1)**2.6,0,1)**.62          # rounded ends
        g=lambda f:[s.at(t,(mid((f0+f1)/2,t,a,b)*(1-h)+mid(f,t,a,b)*h)) for t,a,b,h in zip(T,fr,bk,sh)]
        return np.vstack([g(f0),g(f1)[::-1]])
    def st(s,*q):return cr([s.at(t,o) for t,o in q])                       # a stroke in bone coordinates
UP=[(-.16,8,8),(-.08,15,15),(.06,19.5,18.5),(.22,18.5,18),(.4,15.5,16),(.55,16,16),(.72,15.5,14),(.88,12.5,11.5),(1.02,11,11),(1.1,8,9)]
FO=[(-.1,8,9),(0,11,11.5),(.15,14.5,13),(.32,14,12.5),(.55,10.5,10.5),(.8,7.8,8),(1,7,7.5),(1.06,6.5,7)]
TH=[(-.16,18,26),(-.05,25,33),(.1,29,34),(.3,29.5,29.5),(.5,27,25),(.7,22.5,20),(.86,18,16.5),(1,17.5,15),(1.08,15,13)]
SH=[(-.06,15,13),(.04,16,14.5),(.14,13,18),(.28,12,21),(.42,11.5,19.5),(.6,10.5,13.5),(.78,9,9.5),(.92,8.5,9),(1,9,10)]
def hand(w,u,n,r=11.5,grip=True):
    """closed hand at the wrist w, arm direction u, n = towards the palm side"""
    m=lambda a,b:np.array(w)+np.array(u)*a+np.array(n)*b
    p=cr([m(-2,7),m(6,11),m(15,12.5),m(23,9),m(25,0),m(22,-8),m(12,-10),m(-2,-7.5)],True)
    return outline(p,[cr([m(8,11),m(11,4),m(10,-1)]),np.array([m(14,12),m(16,3)]),np.array([m(19,10.5),m(20.5,2.5)]),cr([m(3,-1),m(9,-3),m(15,-1.5),m(18,2)])])
def openhand(w,u,n,l=34):
    m=lambda a,b:np.array(w)+np.array(u)*a+np.array(n)*b
    p=cr([m(-2,7),m(6,10),m(12,16),m(20,18),m(19,13),m(15,9),m(l-6,7),m(l,2),m(l-6,-5),m(12,-8.5),m(-2,-7.5)],True)
    return outline(p,[np.array([m(l-16,1),m(l-4,2)]),np.array([m(l-16,-3.5),m(l-5,-2.5)])])
def arm(sh,el,wr,side=1,mus={},grip=True,part='both',k=1):
    """side=+1: biceps side is to the left of shoulder->elbow on screen"""
    P=lambda q:[(t,f*k,b*k) for t,f,b in q]
    a=Limb(sh,el,P(UP),side);f=Limb(el,wr,P(FO),side);H=(hand if grip else openhand)(f.b,f.u,f.n)
    col=dict(shoulders=[a.area(-.14,.44,.98,-.98)],biceps=[a.area(.27,1.06,1,-.04)],triceps=[a.area(.25,1.04,-.02,-1)],forearms=[f.area(-.04,.8,1,-1)])
    c=float(a.u@f.u);cr_=float(a.u[0]*f.u[1]-a.u[1]*f.u[0])*side       # bent: the elbow gets one rounded outline
    fr=[a.st((.06,8),(.22,11),(.4,13.2)),a.st((.24,-3),(.36,2),(.47,3.5)),a.st((.5,1),(.68,2.5),(.85,1)),a.st((.52,-7),(.68,-6.5))]
    fs=[f.st((.12,-5),(.3,-4),(.5,-4)),f.st((.2,6),(.36,5),(.5,2))]
    if c>.82:
        up=E([a.poly()],[a.side(1,-.08,1.0),a.side(2,-.02,1.0)]+fr);fo=E([f.poly()],[f.side(1,.02,1.0),f.side(2,-.02,1.0)]+fs)
    else:
        tip=a.b+U(a.u-f.u)*(13.5*k);A=a.side(2,-.02,.86);B=f.side(2,.2,1.0);J=cr([A[-4],A[-1],tip,B[0],B[3]])[10:31]
        cap=np.vstack([A,tip[None],B[:1],a.b[None]+f.n*8])
        up=E([a.poly()],[a.side(1,-.08,.9)]+fr);fo=E([f.poly(),],[f.side(1,.16,1.0),B]+fs)
        m=np.zeros((N,N),bool);m|=pm(a.poly())|pm(np.vstack([A[-6:],J,B[:6],[a.b]]));up=E(polys(m),[a.side(1,-.08,.9),np.vstack([A,J])]+fr)
        m=pm(f.poly())&~pm([a.b+a.u*60+a.n*-40,a.b+a.u*60+a.n*40,a.b+a.u*(11*k)+a.n*40,a.b+a.u*(11*k)-a.n*40]) if 0 else pm(f.poly());fo=E(polys(m),[f.side(1,.16,1.0),np.vstack([J,B])]+fs)
    return up,fo,H,col,a,f
def put(layers,col,pri,sec):
    """adds the muscle patches, cut to the body of the layer"""
    return layers
TO=[(-.17,10,16),(-.1,19,29),(0,23,34),(.1,23.5,31),(.22,23,23),(.34,22,18),(.48,23.5,19),(.6,29,23),(.7,34,27),(.79,35,28.5),(.88,28,26),(.95,17,18),(1.0,11,11.5),(1.03,8,9)]
def mus(A,pri=(),sec=()):
    """cuts patches to the body of a layer, rounds them"""
    b=np.zeros((N,N),bool)
    for p in A['body']:b|=pm(p)
    d=nd.distance_transform_edt(~raster(A['lines']))
    P=np.zeros_like(b);S=P.copy()
    for p in pri:P|=pm(p)
    for p in sec:S|=pm(p)
    P&=b;S&=b&~P;u=belly(P|S,d,b);p=belly(P,d,b)&u
    return dict(A,sec=polys2(u&~p),pri=polys2(p))
def head(c,rot=0,flip=1):
    """profile: flat face side, chin, jaw line; no face, as in the rest of the set"""
    a=np.radians(rot);R=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]);m=lambda q:(np.array(q,float)*[flip,1])@R+c
    sk=cr([(-12,17),(-20,9),(-24.5,-4),(-22.5,-18),(-13,-28.5),(1,-32),(13,-28),(20,-17),(21.5,-5),(21,7),(19.5,18),(16.5,26),(10,29.5),(3,27),(-3,21)],True)
    return outline(m(sk),[m(cr([(-6.5,1),(-7,9),(-4,17),(1,22.5)]))])
def neck(t,h,side=-1,end=None):
    """from the torso limb up into the head"""
    a=t.at(.9,0);l=Limb(a,np.array(h)+[-3,18] if end is None else end,[(-.3,22,24),(0,16,19),(.25,12.5,14.5),(.6,11,12.5),(1.1,11,13)],side)
    return E([l.poly()],[l.side(1,-.05,.9),l.side(2,-.1,1.0),l.st((.0,13),(.35,4),(.75,-4))])
def torso(p,n,bend=0,side=-1):
    t=Limb(p,n,TO,side,bend);poly=t.poly()
    L=[t.side(1,.1,1.0),t.side(2,-.12,1.0),
       t.st((.08,23.3),(.055,8),(.07,-12),(.1,-30.5)),t.st((.125,23.3),(.1,8),(.115,-12),(.145,-28)),          # waistband
       t.st((.66,33),(.6,24),(.6,12),(.66,4)),                                                                   # lower edge of the chest
       t.st((.2,12),(.33,10.5),(.46,12),(.56,15)),t.st((.3,21),(.31,11)),t.st((.42,22),(.43,12)),t.st((.53,24),(.52,15)),  # abs
       t.st((.24,-3),(.34,2),(.4,7)),t.st((.36,-6),(.43,0),(.47,6)),t.st((.46,-5),(.51,1),(.54,7)),               # ribs / obliques
       t.st((.3,-15),(.45,-11),(.58,-10)),t.st((.93,15),(.9,6),(.9,-2))]                                         # lat, collarbone
    return E([poly],L),t
def foot(an,toe,flip=1,up=0):
    """shoeless foot; an: ankle, rot: angle of the sole in degrees"""
    a=np.radians(toe);R=np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]);m=lambda q:(np.array(q,float)*[flip,1])@R+an
    p=cr([(-10,-6),(-12.5,4),(-13,12),(-9,17),(4,17.5),(20,17.5),(36,18),(44,16),(44.5,11),(37,7.5),(25,2.5),(15,-3),(9.5,-9)],False)
    return E([m(np.vstack([p]))],[m(p),m(cr([(33,11.5),(38,13),(42,13)])),m(cr([(-3,4),(1,7),(4,6)]))])
def leg(h,k,a,side,toe=0,short=.52,flip=1):
    t=Limb(h,k,TH,side);s=Limb(k,a,SH,side);SHP=[(-.12,22,30),(-.04,27,34.5),(.1,31.5,36.5),(.3,32,32.5),(.52,31,29.5)]
    sh=Limb(h,k,SHP,side)
    col=dict(quads=[t.area(.12,.97,1,.12)],hamstrings=[t.area(.22,.97,-.15,-1)],glutes=[t.area(-.15,.3,-.05,-1)],calves=[s.area(.06,.58,.1,-1)])
    c0=float(t.u@s.u);f1=[t.st((.6,8),(.75,11),(.86,10)),t.st((.58,-6),(.74,-5),(.9,-7))];f2=[s.st((.12,2),(.25,-3),(.4,-3.5),(.52,-1)),s.st((.42,-16),(.5,-10),(.62,-7))]
    if c0>.86:
        T=E([t.poly()],[t.side(1,.4,1.02),t.side(2,.4,.99),t.st((.9,13),(.97,8),(1.03,10))]+f1);S=E([s.poly()],[s.side(1,-.01,1),s.side(2,.03,1)]+f2)
    else:
        tip=t.b+U(t.u-s.u)*(19.5-3*max(0,-c0));A=t.side(1,.4,.9);B=s.side(1,.13,1);J=cr([A[-4],A[-1],tip,B[0],B[3]])[10:31]
        T=E(polys(pm(t.poly())|pm(np.vstack([A[-6:],J,B[:6],[t.b]]))),[np.vstack([A,J]),t.side(2,.4,.9),t.b+np.array([t.n*9-t.u*8,t.n*4+t.u*1,t.n*7+t.u*7])]+f1)
        S=E([s.poly()],[np.vstack([J[12:],B]),s.side(2,.14,1)]+f2)
    c=sh.poly();H=E([c],[sh.side(1,.02,.52),sh.side(2,-.12,.52),np.array([sh.at(.52,31),sh.at(.545,12),sh.at(.545,-10),sh.at(.52,-29.5)]),sh.st((.12,22),(.2,8),(.24,-4)),sh.st((.3,26),(.36,15)),sh.st((.3,-28),(.36,-17),(.38,-8))])
    return [S,foot(a,toe,flip),T,H],col,t,s,sh
