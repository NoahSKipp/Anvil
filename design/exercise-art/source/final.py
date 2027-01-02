import sys,json,importlib,pickle
import comp
from comp import *
from musc import MUS
from map import MAP
from frames import FR
import glob
for m in sorted(glob.glob('d[0-9].py')):importlib.import_module(m[:-3])
for m in sorted(glob.glob('d[0-9].py')):REG.update(sys.modules[m[:-3]].REG)
FF=dict(FR);FF.update({'leg-press':(2,3),'cable-crunch':(1,3),'hack-squat':(2,),'bench-press':(1,3),'squat':(1,3),'pull-up':(1,3),'bicep-curl':(1,3)})
FF['single-arm-dumbbell-tricep-extension']=(2,3)
AL=json.load(open('al2.json'));AL['single-arm-dumbbell-tricep-extension/3']=(1,0,-19)
def make_(slug):
    p,s=MUS[slug];comp.CUR=(p,s)
    if slug in REG:return REG[slug]()
    src=MAP.get(slug,'-')
    if src=='-':return None
    o=[]
    for f in FF[src]:
        A=G(f'{src}/{f}');h=A['has'];k=f'{src}/{f}'
        if k in AL and o:
            t,x,y=AL[k];A=TR(A,s=t,mv=(x,y));A['has']=h
        o.append([A])
    return o
if __name__=='__main__':
    n=int(sys.argv[1]);names=sys.argv[2:] or [e['slug'] for e in json.load(open('ours.json'))]
    fn=f'f{n}.pkl';R={};every=[e['slug'] for e in json.load(open('ours.json'))]
    if sys.argv[2:]:
        try:R=pickle.load(open(fn,'rb'))
        except Exception:pass
    for s in [x for x in every[n::4] if x in names]:
        try:R[s]=make_(s)
        except Exception as e:print(s,repr(e))
    pickle.dump(R,open(fn,'wb'))
