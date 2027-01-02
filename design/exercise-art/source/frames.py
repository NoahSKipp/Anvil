from map import MAP
SRC=sorted({v for v in MAP.values() if v!='-'}-{'hiking','reverse-pec-deck','swimming'}|{'swimming','standing-dumbbell-press','single-arm-dumbbell-tricep-extension','walking'})
SRC=[s for s in SRC if s not in('bench-press','squat','pull-up','bicep-curl')]
FR={s:(1,3) for s in SRC};FR.update({'ab-wheel':(2,),'cable-crunch':(2,),'bicycle-crunch':(2,3),'dead-bug':(2,3),'plank':(1,),'side-plank':(1,),'dead-hang':(1,),'wall-sit':(1,),'hollow-body-hold':(1,),'push-up':(1,2),'hack-squat':(1,2,3),'leg-press':(1,2,3)})
FR['russian-twist']=(1,2)
RRS={'cable-lateral-raise':5.5}
