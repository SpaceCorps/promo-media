# Run in this folder: writes builds.json (the middle part is builds_mid.py).
import json
exec(open('ships_reel.py').read().split('# --- hook')[0])
P['theme']['accent']='#ff8a4c'
def at_(n,k): return [q[0] for q in json.load(open(T+n+'.json')) if q[1]==k][0]
def ui(n,i,ln,a,b=None,speed=1,**k):
    """zoom on a place of a menu page: a, b = (x, y, zoom)"""
    b=b or a; z=[a[2],b[2]]; pan=[]
    for (x,y,q) in (a,b):
        lim=(q-1)/2; pan.append([max(-lim,min(lim,(.5-x)*q)),max(-lim,min(lim,(.42-y)*q))])
    clip(n,i,ln,speed=speed,zoom=z,pan=pan,ease=True,grade='none',**k)
def cap(ln,s,y=.62,**k): text(at,ln,'pop',s,y=y,size=k.pop('size',.95),step=k.pop('step',.1),**k)
def tick(t,n,every,snds=('ui/fit_module_item',),gain=.5):
    for j in range(n): snd(t+j*every,snds[j%len(snds)],gain)
# one ship
cap(2.4,'this is\n*one ship.*',y=.2); snd(0,'sfx/warp_in',.5)
clip('one',0,2.4,speed=1,enter='slam',zoom=[1.05,1.15])
text(at,3.0,'count','ways to fit it',**{'from':1,'to':4448488052736},y=.2,size=.5,run=1.5)
text(at+1.5,1.5,'tag','and that is before modules',y=.36,size=.8)
tick(at,12,.12,('ui/reel_tick_a','ui/reel_tick_b','ui/reel_tick_c'),.5); snd(at+1.5,'ui/prize_legendary',.8,duck=.4)
clip('fleet',.4,3.0,speed=.85,enter='flash',zoom=[1.0,1.1])
FIT0=.0; SKIN0=1.0; SL0=.2
exec(open('builds_mid.py').read())
P['media']['classpage']='takes/classpage.jpg'
P['media']['bed']='music/builds.wav'; P['music']=dict(src='bed',gain=.55,fade=.8)
json.dump(P,open('builds.json','w'),indent=1); print(at)
