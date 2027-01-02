import warnings;warnings.filterwarnings('ignore')
import numpy as np,os,json,sys
from PIL import Image,ImageDraw,ImageFont
from scipy import ndimage as nd
from skimage.segmentation import watershed,find_boundaries
from skimage.morphology import h_maxima
from skimage.measure import regionprops
import trace as T
LAY={}
K=3;N=512*K
def raster(lines,w=3):
    im=Image.new('L',(N,N));d=ImageDraw.Draw(im)
    for p in lines:d.line([tuple(q*K) for q in p],fill=255,width=w)
    return np.asarray(im)>0
def segment(lines,cuts=()):
    ln=raster(lines)
    c=raster([np.array(x,float).reshape(-1,2) for x in cuts],3) if cuts else np.zeros_like(ln)
    dist=nd.distance_transform_edt(~(ln|c))
    far=nd.distance_transform_edt(~ln)>6.5*K
    far=np.pad(far,1,constant_values=True);lab,_=nd.label(far);o=(lab==lab[0,0])[1:-1,1:-1]
    bg=nd.distance_transform_edt(~o)<=6.0*K
    d=nd.gaussian_filter(np.minimum(dist,40*K),1.5)
    small=d[::2,::2]
    mk,_=nd.label(h_maxima((small*4).astype(np.int32),int(1.1*K*4)))
    m=np.zeros(d.shape,np.int32);m[::2,::2]=mk
    ws=watershed(-d,m)
    k=ws.max()+1;tot=np.bincount(ws.ravel(),minlength=k);ins=np.bincount(ws.ravel(),weights=bg.ravel(),minlength=k)
    isbg=ins/np.maximum(tot,1)>.55
    return ws,isbg,dist
def load(src,f):
    p=f'cache/{src}-{f}.npz'
    if not os.path.exists(p):
        os.makedirs('cache',exist_ok=True);l=T.trace(src,f);np.savez(p,*l)
    z=np.load(p);return [z[k] for k in z.files]
def sheet(items,out,H=700,cuts={}):
    """items: [(src,frame)]; rows packed to 2400 wide"""
    F=ImageFont.load_default(13);ims=[]
    for s,f in items:
        L=load(s,f);ws,bg,dist=segment(L,cuts.get(f'{s}/{f}',()))
        a=np.vstack(L);x0,y0=np.maximum(a.min(0)-4,0);x1,y1=np.minimum(a.max(0)+4,512)
        Z=min(H/(y1-y0),1150/(x1-x0));rng=np.random.RandomState(1);pal=rng.randint(44,84,(ws.max()+2,3)).astype(np.uint8);pal[:len(bg)][bg]=(28,33,36)
        im=Image.fromarray(pal[ws]).crop((int(x0*K),int(y0*K),int(x1*K),int(y1*K))).resize((int((x1-x0)*Z),int((y1-y0)*Z)),0)
        d=ImageDraw.Draw(im)
        for p in L:d.line([tuple((q-(x0,y0))*Z) for q in p],fill='#e8e8e0',width=3)
        for r in regionprops(ws):
            if bg[r.label] or r.area<30*K*K:continue
            # widest spot of the cell
            sl=r.slice;dd=np.where(ws[sl]==r.label,dist[sl],0);i=np.unravel_index(dd.argmax(),dd.shape)
            d.text((((i[1]+sl[1].start)/K-x0)*Z,((i[0]+sl[0].start)/K-y0)*Z),str(r.label),fill='#ffe45c',font=F,anchor='mm',stroke_width=1,stroke_fill='#000')
        t=Image.new('RGB',(im.width+8,im.height+18),'#000');t.paste(im,(0,18));ImageDraw.Draw(t).text((2,1),f'{s}/{f}',fill='#ff8a5c',font=F);ims.append(t);t.meta=(s,f,x0,y0,Z)
    rows=[[]];w=0
    for t in ims:
        if w+t.width>1990 and rows[-1]:rows.append([]);w=0
        rows[-1].append(t);w+=t.width
    o=Image.new('RGB',(max(sum(t.width for t in r) for r in rows),sum(max(t.height for t in r) for r in rows)),'#000');y=0
    for r in rows:
        x=0
        for t in r:o.paste(t,(x,y));LAY[f'{t.meta[0]}/{t.meta[1]}']=[x,y+18,*[float(v) for v in t.meta[2:]],o.width,o.height];x+=t.width
        y+=max(t.height for t in r)
    o.save(out);json.dump(LAY,open(out[:-4]+'.json','w'));print(out,o.size)
if __name__=='__main__':
    sheet([(a.split('/')[0],int(a.split('/')[1])) for a in sys.argv[3:]],sys.argv[1],int(sys.argv[2]))
