import pickle,sys
from art2 import *
def draw(im,A,ox,oy,z,lw=2.4,ss=2,T=(1,0,0)):
    d=ImageDraw.Draw(im);t,tx,ty=T;f=lambda p:[((x*t+tx)*z+ox,(y*t+ty)*z+oy) for x,y in p]
    for k in('body','sec','pri'):
        # even-odd
        m=Image.new('1',im.size,0)
        a=None
        for p in A[k]:
            q=Image.new('1',im.size,0);ImageDraw.Draw(q).polygon(f(p),fill=1)
            from PIL import ImageChops
            m=ImageChops.logical_xor(m,q)
        if A[k]:im.paste(COL[k],(0,0),m)
    w=max(1,round(lw*z))
    for p in A['lines']:
        q=f(p);d.line(q,fill=COL['line'],width=w,joint='curve')
        for c in(q[0],q[-1]):d.ellipse([c[0]-w/2,c[1]-w/2,c[0]+w/2,c[1]+w/2],fill=COL['line'])
def card(A,size,T=(1,0,0),box=None,lw=2.4):
    a=np.vstack(A['lines'])*T[0]+np.array(T[1:])
    if box is None:x0,y0=a.min(0)-6;x1,y1=a.max(0)+6
    else:x0,y0,x1,y1=box
    z=min(size/(x1-x0),size/(y1-y0))*2
    im=Image.new('RGB',(size*2,size*2),COL['bg'])
    draw(im,A,size-(x0+x1)/2*z,size-(y0+y1)/2*z,z,lw,T=T);return im.resize((size,size),Image.LANCZOS)
if __name__=='__main__':
    R={}
    for i in range(4):R.update(pickle.load(open(f'b{i}.pkl','rb')))
    F=ImageFont.load_default(14);KS=json.load(open('ks.json'));c=330;n=int(sys.argv[1])
    for p in range(n,10,4):
        im=Image.new('RGB',(6*c,5*c),'#000')
        for k in [k for k in KS if KS[k][0]==p and k in R]:
            t=card(R[k],c-4);ImageDraw.Draw(t).text((4,2),k,fill='#7fd0ff',font=F);im.paste(t,(KS[k][1]*c,KS[k][2]*c))
        im.save(f'p{p}.png')
