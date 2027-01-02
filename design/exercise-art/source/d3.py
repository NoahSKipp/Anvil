from rig import *
from d8 import rod,dumb
AL=json.load(open('al2.json'))
def AN(D,key):
    if key not in AL:return D
    t,x,y=AL[key];return [TR(A,s=t,mv=(x,y)) for A in D]
def flipx(A,x):return TR(A,flip=x)
@ex('smith-machine-incline-press')
def smith_inc():
    def post(x,y):
        b=box(x-9,0,x+9,424);B=E([b],[np.array([(x-9,0),(x-9,424)],float),np.array([(x,0),(x,424)],float),np.array([(x+9,0),(x+9,424)],float),np.array([(x-9,424),(x+9,424)],float)])
        return [B,outline(box(x-12,y-26,x+12,y+26))]
    a=G('incline-bench-press/1');b=G('incline-bench-press/3')
    return [post(109,133)+post(306,76)+[a],None,b]
def smith2():
    a,_,b=smith_inc();B=AN([b],'incline-bench-press/3')
    t,x,y=AL.get('incline-bench-press/3',(1,0,0))
    def bar(px):                                   # height of the bar at x, source frame 3: (100,183)..(400,112)
        q=(px-x)/t;return (176+(q-120)*(120-176)/(380-120))*t+y
    def post(px,yy):
        b=box(px-9,0,px+9,424);o=E([b],[np.array([(px+d,0),(px+d,424)],float) for d in(-9,0,9)]+[np.array([(px-9,424),(px+9,424)],float)]);return [o,outline(box(px-12,yy-26,px+12,yy+26))]
    return [a,post(109,bar(109))+post(306,bar(306))+B]
REG['smith-machine-incline-press']=smith2
@ex('dumbbell-pullover')
def pullover():
    k='single-dumbbell-skullcrusher/1';ap=[(262,20),(400,20),(400,150),(345,190),(334,204),(338,225),(341,256),(330,248),(318,234),(309,215),(296,203),(280,194),(262,170)]
    ch=[(262,196),(280,193),(298,206),(310,220),(317,236),(308,240),(284,240),(262,226)];la=[(252,243),(282,238),(300,246),(316,243),(333,254),(300,264),(252,262)]
    body=G(k,cut=[ap],add={'chest':[ch],'lats':[la]});arm_=G(k,keep=[ap],add={'triceps':[[(296,122),(312,122),(330,172),(334,202),(316,196),(300,186),(294,150)]]})
    b2=G(k,cut=[ap,box(250,150,300,194)],fill=[[(279,194),(296,200),(322,206),(340,212),(343,256),(318,252),(300,238),(280,236)]],add={'chest':[[(262,196),(284,197),(306,204),(318,226),(310,240),(284,240),(262,226)]],'lats':[la]})
    ra=arm((320,228),(392,196),(446,214),-1,k=1.0);w=ra[5].b+ra[5].u*12
    bell=[outline(cr([(w[0]-25,y-11),(w[0]-20,y-13),(w[0]+20,y-13),(w[0]+25,y-11),(w[0]+26,y+9),(w[0]+20,y+12),(w[0]-20,y+12),(w[0]-26,y+9)],True),[cr([(w[0]-25,y-6),(w[0],y-3),(w[0]+25,y-6)])]) for y in(w[1]-26,w[1]+32)]
    bar=outline(box(w[0]-6,w[1]-16,w[0]+6,w[1]+22))
    return [[body,line((281,194),(292,201)),arm_],[b2,cr_line((262,197),(284,198),(304,203),(322,207),(340,212)),bar]+bell+[mus(ra[0],(),ra[3]['triceps']),ra[1],ra[2]]]
def cr_line(*p):return E([],[cr(p)])
def stack(x0,y0,x1,y1,n,sl=-.16,up=0,k=4):
    """weight plates on the side of the tower"""
    h=(y1-y0)/n;L=[]
    for i in range(n+1):
        if up and i==k:continue
        y=y0+i*h-(up if i<k else 0);L.append(np.array([(x0,y),(x1,y+sl*(x1-x0))],float))
    return E([],L)
def preacher(pri,sec,mu,swap=False):
    a=G('preacher-curl/1',pri,sec,add=mu[0],clear=[[(60,60),(420,60),(420,300),(60,300)]] if mu[0] else ());b=G('preacher-curl/3',pri,sec,add=mu[1],clear=[[(60,60),(420,60),(420,300),(60,300)]] if mu[1] else ())
    # the lever turns around a pivot beside the elbow pad
    def lever(p,q,bend):
        P=cr([p,bend,q]);d=np.gradient(P,axis=0);n=np.c_[d[:,1],-d[:,0]]/np.hypot(*d.T)[:,None]*4
        return E([np.vstack([P+n,(P-n)[::-1]])],[P+n,P-n])
    A=[a,lever((303,206),(287,119),(312,160)),outline(ell(302,208,9,10),[ell(302,208,3,3.4)]),outline(ell(288,118,6,6)),stack(338,210,370,300,8,up=34,k=3)]
    B=[b,lever((303,196),(335,256),(326,222)),outline(ell(302,194,9,10),[ell(302,194,3,3.4)]),outline(ell(336,258,6,6)),stack(348,196,380,300,9,k=3)]
    B=AN(B,'preacher-curl/3');return [B,A] if swap else [A,B]
@ex('machine-bicep-curl')
def mbc():return preacher((),(),[{},{}])
@ex('machine-tricep-extension')
def mte():
    return preacher((),(),[{'triceps':[[(168,160),(180,182),(192,216),(178,212),(166,190)],[(272,178),(284,172),(284,205),(272,206),(262,202)]]},{'triceps':[[(160,150),(172,156),(184,196),(190,214),(176,206),(162,180)],[(278,154),(292,156),(296,198),(284,196),(282,184)]]}],True)
@ex('banded-overhead-press')
def bop():
    a=G('standing-dumbbell-press/1',cut=[box(150,0,360,62.5)]);b=G('standing-dumbbell-press/3',cut=[box(120,90,218,143),box(300,90,385,143)])
    def band(h,f,w=4):return rod(h,f,w)
    A=[band((190,62),(214,478)),band((316,62),(312,462)),a,line((188,62),(209,62)),line((303,62),(325,62)),fist(198,50,27,27),fist(314,50,27,27,0,-1),cr_line((204,484),(216,478),(230,480)),cr_line((286,456),(304,452),(318,460))]
    B=[band((173,140),(214,478)),band((347,140),(314,466)),b,line((164,142),(183,142)),line((338,142),(355,142)),fist(174,131,27,27),fist(346,131,27,27,0,-1),cr_line((212,486),(222,478),(236,480)),cr_line((288,460),(306,456),(320,464))]
    return [A,AN(B,'standing-dumbbell-press/3')]
@ex('one-arm-kettlebell-shoulder-press')
def okp():
    k='single-arm-dumbbell-tricep-extension/3';top=[(225,0),(300,0),(300,60),(263,60),(268,72),(225,72)]
    a=G(k,cut=[top],add={'shoulders':[[(272,140),(294,140),(292,166),(284,164),(278,150)],[(206,140),(228,139),(232,156),(224,172),(208,172)]] if 0 else [[(262,138),(296,134),(294,160),(288,164),(278,160),(276,146)]],'triceps':[[(270,92),(292,92),(296,134),(268,136)]],'abs':[[(232,204),(266,204),(269,242),(230,242)]]})
    up=[(235,0),(235,76),(254,78.5),(266,86),(270,98),(269,112),(264,128),(254,139),(262,142),(277,146),(281,164),(293,172),(330,170),(330,0)]
    b=G(k,cut=[top,up],lcut=[box(255,70,276,133)],add={'abs':[[(232,204),(266,204),(269,242),(230,242)]]})
    P=[(279,149),(296,146),(325,158),(325,143),(385,143),(385,202),(303,202),(299,186),(292,168),(284,156)]
    ra=TR(G('standing-dumbbell-press/3',keep=[P]),s=.88,mv=(24.8,11.2))
    A=[kb(286,70,22,0),a,fist(265,50,27,25)]
    B=[kb(346,164,20,-20),ra,b,cr_line((253,80.5),(262,83.5),(268.5,93),(269.5,106),(267,118),(261,128),(254,133)),cr_line((254,139),(262,139),(272,143)),line((322,138),(337,138)),fist(329,128,23,23,0,-1)]
    return [A,B]
@ex('banded-standing-curl')
def bsc():
    k=REG_d1['kettlebell-curl']()
    band=lambda h,f:rod(h,f,3.5)
    drop=lambda D,ix:[x for i,x in enumerate(D) if i not in ix]
    return k
def back():
    """seated figure from behind: one half of a back view, mirrored"""
    k='banded-lat-pulldown/1';X=247
    half=[(X,100),(279,100),(279,203),(292,207),(302,222),(307,240),(305,256),(297,272),(289,288),(290,302),(297,317),(340,316),(380,340),(380,480),(322,480),(322,372),(300,366),(X,366)]
    a=G(k,keep=[half],add={'upper_back':[[(X,198),(262,200),(290,214),(304,236),(296,250),(270,262),(256,246),(X,250)]]})
    return [flipx(a,X),a]
@ex('rear-delt-fly-machine')
def rear():
    B=[TR(x,s=.98,piv=(247,210),mv=(25,-32)) for x in back()]
    per=[(60,150),(100,168),(190,166),(240,160),(240,84),(302,84),(302,158),(330,164),(424,172),(436,150),(470,150),(470,214),(424,214),(330,210),(326,262),(400,300),(430,470),(240,500),(244,330),(226,300),(216,206),(100,206),(60,214)]
    m1=G('reverse-pec-deck/1',cut=[[(98,172),(190,160),(205,148),(240,148),(240,84),(302,84),(302,148),(340,150),(360,162),(422,174),(422,208),(330,212),(326,262),(430,300),(430,500),(240,500),(244,330),(226,300),(216,210),(98,208)]],bcut=[[(85.5,165),(85.5,108),(96,97),(158,67.5),(163,67.5),(163,165)],[(218,82),(239,82),(240,39),(252,38.5),(298,47),(298,79.5),(330,79.5),(332,84),(340,84),(342,79.5),(358,80.5),(425,118),(429,126),(429,165),(218,165)],box(230,300,246,520)])
    m2=G('reverse-pec-deck/2',cut=[[(150,186),(190,160),(205,148),(238,148),(238,84),(300,84),(300,148),(340,150),(366,176),(374,196),(374,214),(330,222),(330,262),(420,300),(430,500),(238,500),(214,330),(212,216),(150,214)]],bcut=[[(146,160),(146,123),(152,112),(162,101),(162,160)],[(215,100),(222,86),(243,87),(243,42),(250,40),(293,47),(293,81),(314,81),(318,85),(326,85),(328,81),(338,82),(376,121),(381,131),(381,165),(215,165)],box(214,330,246,520)])
    def arms(el,wr,c=272):
        o=[]
        for s in(-1,1):
            f=lambda p:(c+s*p[0],p[1]);A=arm(f((55,187)),f(el),f(wr),s,k=.97);o.append(([mus(A[0],A[3]['shoulders'],A[3]['triceps'] if 0 else ()),A[1]],[A[2]]))
        return o
    a=arms((118,190),(164,188));b=arms((94,204),(108,196))
    seat=[outline(box(262,346,282,456)),outline(box(236,456,308,465)),outline(cr([(226,328),(318,328),(326,337),(318,347),(226,347),(218,337)],True))]
    return [[m1]+seat+B+a[0][0]+a[1][0]+a[0][1]+a[1][1],[m2]+seat+b[0][0]+b[1][0]+b[0][1]+b[1][1]+B]
import d1
REG_d1=d1.REG if 'kettlebell-curl' in d1.REG else REG
def bsc():
    a=[x for x in d1.REG['kettlebell-curl']()] if 0 else None
    B=['biceps'];F=['forearms']
    p=G('bicep-curl/1',B,F,lcut=[ell(222,160,17.5,31.5),box(198,139,216,146),ell(289,147,16.5,26.5)],cut=[[(308,110),(350,105),(350,165),(323.5,163),(324,140),(308,140)]],bcut=[[(272,118),(308,118),(304,140),(299,161),(288,158),(276,152),(274,134)]],fill=[ell(222,160,15,28)])
    q=G('bicep-curl/3',B,F,cut=[[(150,255),(170,262),(175,300),(178,316),(170,322),(150,320)],ell(337,276,19,31)],lcut=[ell(214,300,20,32)],bcut=[box(194,282,201,332)],fill=[box(203,262,228,330)])
    A=[p,line((276,152),(287,159),(298,163)),line((298,163),(302,150),(304,142)),line((322,162),(323,148),(321,138)),rod((226,170),(226,452),3.5),rod((316,146),(302,428),3.5),fist(223,160,27,24),fist(315,136,26,24,6)]
    D=[q,line((204,250),(201,280),(199,305),(215,312),(234,308)),line((203,312),(203,332)),rod((190,308),(224,452),3.5),rod((320,284),(302,428),3.5),fist(188,299,25,26),fist(319,275,25,26,-8)]
    return [A,D]
REG['banded-standing-curl']=bsc
def run(names,fn,c=480,cols=4):
    D=[]
    for n in names:
        for i,x in enumerate(REG[n]()):D.append((f'{n} {i}',x))
    sheet(D,fn,c,cols)
if __name__=='__main__':
    import sys,comp
    from musc import MUS
    for n in sys.argv[2:]:comp.CUR=MUS[n];run([n],sys.argv[1])
