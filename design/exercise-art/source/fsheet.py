import sys,pickle,json,os
from comp import *
from musc import MUS
R={}
for n in range(4):
    if os.path.exists(f'f{n}.pkl'):R.update(pickle.load(open(f'f{n}.pkl','rb')))
names=sys.argv[2:] or [e['slug'] for e in json.load(open('ours.json')) if R.get(e['slug'])]
pg=int(sys.argv[1]);c=318;F=ImageFont.load_default(12)
names=names[pg*12:pg*12+12]
im=Image.new('RGB',(1920,4*(c+32)),'#000');d=ImageDraw.Draw(im)
for i,s in enumerate(names):
    D=R[s];a=np.vstack([p for fr in D for A in fr for p in A['lines']]);x0,y0=a.min(0)-6;x1,y1=a.max(0)+6
    X=i%3*640;Y=i//3*(c+32)
    for j,fr in enumerate(D):im.paste(show(fr,c,(x0,y0,x1,y1)),(X+j*320,Y+32))
    p,q=MUS[s];d.text((X+3,Y+1),s,fill='#7fd0ff',font=F);d.text((X+3,Y+15),' '.join(p),fill='#ff6b3d',font=F);d.text((X+12+d.textlength(' '.join(p),font=F),Y+15),' '.join(q),fill='#d98a6c',font=F)
    h=[set().union(*[A.get('has',[]) for A in fr]) for fr in D]
    miss=[','.join(m for m in p+q if m not in t) or 'all' for t in h]
    d.text((X+250,Y+1),'not painted: '+' / '.join(miss),fill='#bbb',font=F)
im.save(f'q{pg}.png')
