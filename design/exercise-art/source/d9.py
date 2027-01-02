from rig import *
def tower(x,y0,y1,pul,w=34,st=.55,up=0,n=5,h=15):
    """cable tower seen from the side with a low or high pulley"""
    L=[];B=[box(x,y0,x+8,y1),box(x+w-8,y0,x+w,y1),box(x-3,y0-8,x+w+3,y0),box(x-8,y1,x+w+26,y1+9)]
    for b in B:L.append(np.array(b+b[:1],float))
    k=int((y1-y0)*(1-st)//h);s=[box(x+8,y1-(q+1)*h-(up if q>=k-n else 0),x+w-8,y1-q*h-(up if q>=k-n else 0)) for q in range(k)];s0=y1-k*h-up
    for b in s:L.append(np.array(b+b[:1],float))
    if up:L.append(np.array([(x+w/2,y1-(k-n)*h-up),(x+w/2,y1-(k-n)*h)],float))
    B+=s;L+=[np.array([(x+w/2,y0),(x+w/2,s0)],float)]
    px,py=pul;A=E(B,L);P=outline(ell(px,py,8,8));P['lines'].append(ell(px,py,2.2,2.2));arm_=outline([(x+w,py-4),(px,py-4),(px,py+4),(x+w,py+4)])
    return [A,arm_,P]
def grip(h,u,l=15):
    """D handle: strap from the cable, bar through the fist"""
    n=np.array([u[1],-u[0]]);return h+n*l,h-n*l
def bay(i):
    hip=(226,262);far,_,*_=leg((231,266),(264,362),(256,464),1,0);near,_,*_=leg((220,266),(204,368),(160,452),1,22)
    T,t=torso(hip,(248,118),4);hc=(262,74);hd=head(hc,4);nk=neck(t,hc)
    fa=arm((258,150),(270,222),(296,284),1);sh=(236,148)
    el,wr=((196,218),(166,286)) if i==0 else ((203,225),(266,193))
    u,f,h,col,a,fo=arm(sh,el,wr,1);col['biceps']=[a.area(.2,1.02,1,-.35)];w=fo.b+fo.u*13
    pul=(78,452);cab=line(w,pul+U(w-np.array(pul))*8);AR=[mus(u,col['biceps']),mus(f,(),col['forearms']),h]
    return tower(22,60,470,pul,up=0 if i==0 else 46)+[fa[0],fa[1],fa[2]]+far+[nk,T,hd]+near+([cab]+AR if i==0 else [AR[0],cab]+AR[1:])
@ex('bayesian-cable-curl')
def bayes():return [bay(0),bay(1)]
if __name__=='__main__':
    import sys
    D=[(f'{n} {i}',x) for n in (sys.argv[2:] or ['bayesian-cable-curl']) for i,x in enumerate(REG[n]())]
    sheet(D,sys.argv[1],900,2)
