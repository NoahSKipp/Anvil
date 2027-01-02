"""muscles per exercise after the anatomy check: primary ; secondary. Only entries that differ from the app's own list."""
import json
T='''
chin-up lats ; biceps upper_back forearms
inverted-row upper_back lats ; biceps abs
assisted-pull-up lats ; biceps upper_back forearms
t-bar-row upper_back ; lats biceps traps lower_back
conventional-deadlift lower_back glutes hamstrings quads ; upper_back traps forearms
trap-bar-deadlift quads glutes ; hamstrings lower_back traps forearms
good-morning hamstrings lower_back ; glutes
farmers-walk forearms ; traps shoulders abs
sumo-deadlift glutes quads ; adductors hamstrings lower_back traps forearms
bodyweight-squat quads ; glutes hamstrings
hanging-leg-raise abs ; obliques forearms
hanging-knee-raise abs ; obliques forearms
barbell-clean-and-press shoulders quads ; glutes hamstrings triceps traps upper_back
burpee chest quads ; triceps shoulders abs glutes
banded-pull-apart upper_back ; shoulders traps
walking quads calves ; glutes hamstrings
outdoor-cycling quads ; glutes hamstrings calves
stationary-cycling quads ; glutes hamstrings calves
hiking quads glutes ; hamstrings calves
swimming lats ; shoulders chest triceps
treadmill-run quads calves ; hamstrings glutes
outdoor-run quads calves ; hamstrings glutes
rowing-machine quads ; lats upper_back lower_back biceps glutes hamstrings
assault-bike quads ; glutes hamstrings calves shoulders chest triceps
stair-climber quads glutes ; calves
jump-rope calves ; quads shoulders forearms
banded-standing-row upper_back lats ; biceps
split-squat quads ; glutes hamstrings
reverse-lunge quads glutes ; hamstrings
step-up quads glutes ; hamstrings
concentration-curl biceps ; forearms
machine-bicep-curl biceps ; forearms
incline-push-ups chest ; triceps shoulders abs
decline-push-up chest ; triceps shoulders abs
one-arm-kettlebell-row lats ; upper_back biceps
kettlebell-swing glutes hamstrings ; lower_back shoulders
kettlebell-deadlift hamstrings ; glutes lower_back
superman lower_back ; glutes upper_back hamstrings
'''
MUS={e['slug']:([e['p']],list(e['s'])) for e in json.load(open('ours.json'))}
for l in T.strip().splitlines():
    a,b=l.split(';');a=a.split();MUS[a[0]]=(a[1:],b.split())
