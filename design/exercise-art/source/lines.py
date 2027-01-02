import sys,numpy as np
from PIL import Image
from skimage.morphology import skeletonize,remove_small_objects,binary_closing,disk,medial_axis
from scipy import ndimage as nd
A='workout-guide/packages/workout-guide/assets/'
RR=3.3
def ink(ex,f):
    al=Image.open(f'{A}{ex}/frame-{f}.png').convert('RGBA').getchannel('A')
    a=np.asarray(al).astype(float);top=np.percentile(a[a>20],75);t=.43*top
    im=np.asarray(al.resize((1536,1536),Image.LANCZOS)).astype(float);m=im>t
    c=close(a>t,2.2)
    if f!=1 and c.sum()/(a>t).sum()>1.11:
        # drawn as two thin lines with a gap between them: fill the gap
        m=close(m|(im>t*.75),RR);
    return m
def close(m,r):
    m=np.pad(m,12);d=nd.distance_transform_edt(~m)<=r
    return (nd.distance_transform_edt(d)>r)[12:-12,12:-12]
def width(m):
    sk,d=medial_axis(m,return_distance=True);return np.median(d[sk])*2/3
if __name__=='__main__':
    for ex in ['bench-press','squat','pull-up','bicep-curl','lateral-raise','deadlift','split-squat','pendlay-row']:
        r=[]
        for f in (1,2,3):
            m=ink(ex,f);y,x=np.nonzero(m);r.append((round(width(m),1),(x.min()//3,y.min()//3,x.max()//3,y.max()//3)))
        print(ex,r)
