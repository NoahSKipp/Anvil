"""side-view scenes built only from the own figure"""
from rig import *
def wheel(x,y,r=66):
    L=[ell(x,y,r,r,n=80),ell(x,y,r-7,r-7,n=80),ell(x,y,5,5)]
    return E([],[np.vstack([l,l[:1]]) for l in L]+[np.array([[x+6*np.cos(a),y+6*np.sin(a)],[x+(r-8)*np.cos(a),y+(r-8)*np.sin(a)]]) for a in np.arange(10)*np.pi/5+.2])
def rod(a,b,w=3.5):
    a=np.array(a,float);b=np.array(b,float);n=U(b-a)[::-1]*[1,-1]*w
    p=[a+n,b+n,b-n,a-n];return E([p],[np.array([a+n,b+n]),np.array([a-n,b-n])])
def knee(h,f,l1,l2,s=1):
    """knee position from hip and ankle"""
    h=np.array(h,float);f=np.array(f,float);d=f-h;L=min(np.hypot(*d),l1+l2-1);a=(l1*l1-l2*l2+L*L)/(2*L);k=np.sqrt(max(l1*l1-a*a,0));u=d/np.hypot(*d)
    return h+u*a+np.array([u[1],-u[0]])*k*s
@ex('outdoor-cycling')
def bike():
    def fr(i):
        R=(112,408);F=(392,408);bb=(232,404);sd=(196,262);hd=(344,258)
        hip=np.array((200,222.));nb=np.array((296,120.));T,t=torso(hip,nb,-9);hc=(338,88);H=head(hc,14);nk=neck(t,hc)
        sh=(282,146);hb=(374,236)
        an=[bb+np.array([0,37.]),bb-np.array([0,37.])] if i==0 else [bb+np.array([36,0.]),bb-np.array([36,0.])]
        def lg(p):
            a=np.array(p)+[-14,-20];return leg(hip+[4,8],knee(hip+[4,8],a,106,104),a,1,4)
        far=lg(an[1]);near=lg(an[0])
        c=near[1];col,t2,s2=c,near[2],near[3]
        N=[mus(near[0][0],(),col['calves']),near[0][1],mus(near[0][2],col['quads'],col['hamstrings']),mus(near[0][3],col['quads'],[near[4].area(-.1,.36,-.2,-1)]+col['hamstrings'])]
        el=(318,200);a1=arm(sh,el,hb,-1,k=.97);a2=arm((292,148),(330,204),(380,234),-1,k=.95)
        crank=lambda p:[rod(bb,p,3),outline(box(p[0]-13,p[1]-3,p[0]+13,p[1]+3))]
        frame=[rod(R,bb),rod(R,(203,280)),rod(bb,(197,266),4),rod((201,284),(350,276),4),rod(bb,(354,290),4.5),rod((348,262),F,4),rod((346,268),(343,244),4)]
        bar=[outline(cr([(338,240),(372,236),(392,246),(396,262),(384,272),(376,268),(388,261),(386,250),(370,244),(340,248)],True))]
        sad=[outline(cr([(164,256),(182,252),(214,255),(232,260),(214,264),(190,268),(168,266)],True))]
        g=[line((20,477),(300,477)),line((318,477),(480,477)),line((60,489),(130,489)),line((340,489),(400,489))]
        return [wheel(*R),wheel(*F)]+crank(an[1])+far[0]+frame+[outline(ell(*bb,12,12))]+bar+[a2[0],a2[1]]+sad+[nk,T,H]+crank(an[0])+N+[a1[0],a1[1],a1[2]]+g
    return [fr(0),fr(1)]
def waves(y,x0=10,x1=500,s=0,a=5,w=46):
    def l(p,q,yy):
        x=np.linspace(p,q,int((q-p)/3)+2);return np.c_[x,yy+a*np.sin((x+s)/w*2*np.pi)]
    return E([],[l(x0,x1,y),l(x0+30,x0+150,y+17),l(x0+190,x0+330,y+19),l(x1-120,x1-20,y+16),l(x0+90,x0+200,y+35),l(x0+270,x0+400,y+36)])
def scol(t):
    """muscles of the trunk in side view"""
    return dict(chest=[t.area(.5,.95,1,.12)],lats=[t.area(.34,.74,.15,-1)],upper_back=[t.area(.68,.98,-.35,-1)],abs=[t.area(.14,.6,1,.45)],lower_back=[t.area(.1,.36,-.35,-1)],obliques=[t.area(.14,.48,.45,-.2)])
@ex('swimming')
def swim():
    def fr(i):
        hip=(300,236);nb=(162,222);T,t=torso(hip,nb,-4,1);m=scol(t);hc=(106,222);H=head(hc,-84,-1);nk=neck(t,hc,1,np.array((126,220)))
        T=mus(T,m['lats'],m['upper_back']+m['chest'])
        k=(8,-8) if i==0 else (-8,8)
        def lg(o):return leg((306,236),(406,240+o),(500,246+o*2.2),-1,-82 if 0 else 0)
        L=[];
        for o in (k[1],k[0]):
            g=lg(o);a=np.array((500,246+o*2.2));ft=outline(cr([a+[-6,-9],a+[12,-7],a+[34,-1],a+[44,3],a+[42,8],a+[26,9],a+[8,10],a+[-6,9]],True),[np.array([a+[30,4],a+[39,6]])]);L.append([ft,g[0][0],g[0][2],g[0][3]])
        def ar(sh,el,wr,s,grip=False):
            a=arm(sh,el,wr,s,grip=grip);return [mus(a[0],a[3]['shoulders'],a[3]['triceps']),a[1],a[2]]
        ahead=ar((172,222),(100,202),(36,214),1)
        pull=ar((180,232),(206,300),(262,330),1)
        rec=ar((180,222),(228,154),(172,128),1) 
        w=[waves(206,0,540,0)]
        W=[waves(330,20,520,20,4,52)] if 0 else [E([],[np.c_[x,y+4*np.sin(x/52*2*np.pi)] for x,y in ((np.linspace(20,130,40),300),(np.linspace(330,470,50),306),(np.linspace(60,160,40),336),(np.linspace(300,400,40),350))])]
        if i==0:return w+W+TRs(ahead,(6,-8))*0+TRs(pull,(8,-2))+L[0]+[nk,T]+L[1]+[H]+ahead
        return w+W+TRs(ahead,(4,-6))+L[0]+[nk,T]+L[1]+[H]+pull
    return [fr(0),fr(1)]
def TRs(D,mv):return [TR(A,mv=mv) for A in D]
def dumb(c,a=17,b=25):
    c=np.array(c,float);o=ell(*c,a,b);return [outline(ell(c[0]-7,c[1]-3,a*.95,b*.95)),outline(o,[ell(*c,4.5,5.5)])]
@ex('dumbbell-floor-press')
def floor():
    def fr(i):
        hip=(300,338);nb=(162,340);T,t=torso(hip,nb,0);m=scol(t);hc=(108,341);H=head(hc,-92);nk=neck(t,hc,-1,np.array((126,344)))
        T=mus(T,m['chest'])
        lg=lambda d:leg((306+d,334),(384+d,258-d*.3),(414+d*1.6,352),1,0)[0]
        el,wr=((192,256),(192,188)) if i==0 else ((236,350),(232,282))
        def ar(o):
            a=arm((186+o[0],328+o[1]),np.array(el)+o,np.array(wr)+o,1);w=a[5].b+a[5].u*12
            return [mus(a[0],(),a[3]['shoulders']+a[3]['triceps']),a[1]],dumb(w),[a[2]]
        n=ar(np.array((0,0)));f=ar(np.array((26,-9)))
        g=[line((20,371),(300,371)),line((318,371),(496,371)),line((70,384),(150,384)),line((330,384),(420,384))]
        return g+f[1]+f[2]+f[0]+lg(16)+[nk,T,H]+lg(0)+n[1]+n[2]+n[0]
    return [fr(0),fr(1)]
def upright(hip,nb,hc,bend=3,rot=4):
    T,t=torso(hip,nb,bend);return [neck(t,hc),T,head(hc,rot)],t
GL=[]
def glu(B,N_):
    """the glute patch of the near leg, in one piece over torso and shorts"""
    T,H=B[1],N_[3];g=pm(GL[-2]);b=np.zeros((N,N),bool)
    for p in T['body']+H['body']:b|=pm(p)
    g&=nd.distance_transform_edt(b)>2.0*K
    g=nd.gaussian_filter(nd.binary_opening(g,iterations=6).astype(float),4)>.5
    k='pri' if 'glutes' in comp_cur()[0] else 'sec';o='sec' if k=='pri' else 'pri'
    return [*N_[:3],dict(H,**{k:polys2(np.any([g]+[pm(p) for p in H[k]],0)[::2,::2])})]
def legs(h,ank,toe,out=1):
    k=knee(h,ank,106,104);L,c,t,s,sh=leg(h,k,ank,1,toe);f=float(np.degrees(np.arctan2(k[0]-h[0],k[1]-h[1])))
    if f>35:                                                              # hip bent: the glute sits behind and below the joint
        g=cr([(h[0]-27,h[1]-22),(h[0]-10,h[1]-26),(h[0]+1,h[1]-10),(h[0]+8,h[1]+10),(h[0]+30,h[1]+26),(h[0]+24,h[1]+44),(h[0]-4,h[1]+38),(h[0]-26,h[1]+22),(h[0]-36,h[1])],True)
        GL.append(g);return [mus(L[0],*mk(c,'calves')),L[1],mus(L[2],*mk(c,'quads','hamstrings')),mus(L[3],*mk(c_(c,g),'quads','hamstrings'))]
    GL.append(sh.area(-.1,.38,-.15,-1))
    return [mus(L[0],*mk(c,'calves')),L[1],mus(L[2],*mk(c,'quads','hamstrings')),mus(L[3],*mk(c,'quads','hamstrings'))]
def c_(c,g):
    return c
def mk(c,*n):
    """primary and secondary patches as the exercise wants them"""
    P,S=comp_cur();return sum((c[m] for m in n if m in P),[]),sum((c[m] for m in n if m in S),[])
def comp_cur():
    import comp;return comp.CUR or ((),())
def arms(sh,el,wr,grip=True,side=1):
    a=arm(sh,el,wr,side,grip=grip);return [a[0],a[1],a[2]],a[5]
def ground(y,sl=0,x0=20,x1=490):
    f=lambda x:y+sl*(x-250);return [line((x0,f(x0)),(300,f(300))),line((318,f(318)),(x1,f(x1))),line((x0+50,f(x0+50)+13),(x0+120,f(x0+120)+13)),line((350,f(350)+13),(420,f(420)+13))]
@ex('outdoor-run')
def run_():
    def fr(i):
        B,t=upright((238,250),(262,108),(284,62),3,8)
        front=((318,374),-14);rear=((112,352),62)
        n,f=(front,rear) if i==0 else (rear,front)
        N=legs((236,254),*n);Fa=legs((244,254),*f)
        back=((192,190),(238,236));ahead=((288,198),(338,158))
        na,fa=(back,ahead) if i==0 else (ahead,back)
        A=arms((246,138),*na)[0];C=arms((262,142),*fa)[0]
        return ground(452)+C+Fa+B+glu(B,N)+A
    return [fr(0),fr(1)]
@ex('hiking')
def hike():
    def fr(i):
        B,t=upright((236,244),(272,106),(296,62),5,10)
        front=((318,392),-15);rear=((156,442),4)
        n,f=(front,rear) if i==0 else (rear,front)
        N=legs((234,248),*n);Fa=legs((242,248),*f)
        pk=outline(cr([(244,98),(214,94),(190,112),(174,150),(172,188),(182,212),(212,216),(236,206)],True),[cr([(178,150),(200,156),(226,152)]),cr([(188,178),(190,196),(206,202)]),cr([(226,98),(222,84),(236,82),(240,96)])])
        st=E([],[cr([(246,100),(268,112),(276,136),(262,166),(240,180)])])
        w=(344,212) if i==0 else (330,218);A,fo=arms((256,138),(282,206),w);p=fo.b+fo.u*13
        C,g=arms((272,142),(306,200),(352,176) if i==0 else (360,186));q=g.b+g.u*13
        foot_=lambda x:440-.25*(x-170)
        pole=lambda p,d:rod((p[0]-d*.14,p[1]-26),(p[0]+d,foot_(p[0]+d)+14),2.2)
        gr=[line((40,488),(210,445.5)),line((226,441.5),(470,380.5)),line((90,490),(140,477.5)),line((300,438),(350,425.5))]
        return gr+[pole(q,34)]+C+Fa+[pk]+B+[st]+glu(B,N)+[pole(p,8)]+A
    return [fr(0),fr(1)]
@ex('split-squat')
def split():
    def fr(i):
        h=(228,318) if i==0 else (226,252);dy=h[1]-252
        B,t=upright(h,(h[0]+12,h[1]-146),(h[0]+30,h[1]-192),3,3)
        N=legs((h[0],h[1]+4),(312,452),0);Fa=legs((h[0]+8,h[1]+4),(112,436),52)
        s=(h[0]+4,h[1]-116);A=arms(s,(s[0]-14,s[1]+80),(s[0]+14,s[1]+148))[0];C=arms((s[0]+20,s[1]+4),(s[0]+24,s[1]+84),(s[0]+50,s[1]+148))[0]
        return ground(470)+C+Fa+B+glu(B,N)+A
    return [fr(0),fr(1)]
if __name__=='__main__':
    import sys
    import comp
    from musc import MUS
    D=[]
    for n in (sys.argv[2:] or list(REG)):
        comp.CUR=MUS[n];D+=[(f'{n} {i}',x) for i,x in enumerate(REG[n]())]
    sheet(D,sys.argv[1],480,4)
