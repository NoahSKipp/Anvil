import warnings;warnings.filterwarnings('ignore')
import json,re,glob,os,sys,numpy as np
from PIL import Image,ImageDraw,ImageFont
from scipy import ndimage as nd
from skimage.measure import find_contours,approximate_polygon
from cells import *
NAME=dict(C='chest',S='shoulders',T='triceps',B='biceps',F='forearms',A='abs',O='obliques',L='lats',U='upper_back',R='traps',W='lower_back',G='glutes',Q='quads',H='hamstrings',K='calves',D='adductors',E='abductors')
LAB={}
for l in open('lab.txt'):
    p=l.split()
    if p:LAB[p[0]]={a.split('=')[0]:a.split('=')[1].split(',') for a in p[1:]}
HOLES={}
if os.path.exists('holes.txt'):
    for l in open('holes.txt'):
        p=l.split()
        if p:HOLES[p[0]]=[int(x) for x in p[1].split(',')]
FAC={a:int(b)/int(c) for a,b,c in (l.split() for l in open('fac.txt') if l.strip())}
LAYS={}
for f in sorted(glob.glob('n??.json')):
    for k,v in json.load(open(f)).items():LAYS[k]=(v,FAC.get(f[1:3],1.0))
def frame(key):
    """-> lines, body mask (N,N), {muscle:mask}"""
    s,f=key.rsplit('/',1);L=load(s,int(f));ws,bg,_=segment(L)
    bg=bg.copy();
    for h in HOLES.get(key,[]):bg[h]=True
    body=~bg[ws];M={}
    for m,cs in LAB.get(key,{}).items():
        r=np.zeros_like(body)
        for c in cs:
            q=re.match(r'(\d+)(.*)',c);n=int(q[1]);t=ws==n
            for op,v in re.findall(r'([<rv^])(\d+)',q[2]):
                (X,Y,x0,y0,Z,_,_),fa=LAYS[key];v=int(v)*fa
                if op in '<r':
                    u=((v-X)/Z+x0)*K;a=np.arange(N)[None,:]
                else:
                    u=((v-Y)/Z+y0)*K;a=np.arange(N)[:,None]
                t=t&((a<u) if op in '<^' else (a>=u))
            r|=t
        M[NAME[m]]=r&body
    return L,body,M
def smooth(m,s=1.6*K):
    return nd.gaussian_filter(m.astype(float),s)>.5
COL=dict(bg='#23292c',body='#3a4348',sec='#9c5038',pri='#ff6b3d',line='#eef0ea')
def polys(m,tol=.35):
    g=np.pad(nd.gaussian_filter(m.astype(np.float32),.8*K)[::2,::2],1);o=[]
    for c in find_contours(g,.5):
        if len(c)<8:continue
        a=(approximate_polygon(c,tol*K/2)-1)*2/K
        if len(a)>3:o.append(a[:,::-1])
    return o
def build(key,pri,sec):
    L,body,M=frame(key);Z=np.zeros_like(body)
    P=Z.copy();S=Z.copy()
    for m in pri:P|=M.get(m,Z)
    for m in sec:S|=M.get(m,Z)
    S&=~P
    return dict(lines=L,body=polys(body),sec=polys(smooth(S)&body),pri=polys(smooth(P)&body))
