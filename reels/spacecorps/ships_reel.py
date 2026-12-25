# Run in this folder: writes ships.json. takes/ holds the filmed clips and, for each, the seconds at which its abilities went off.
import json,os
T='takes/'; SF='sounds/'; B=.6
P=dict(size=[1080,1920],fps=30,bpm=100,grade="none",vignette=.25,bar=True,theme=dict(display="Anton",text="Inter",accent="#ffb547",accentInk="#111"),media={},clips=[],text=[],sounds=[])
at=0.0
def src(n):
    P['media'][n]=T+n+'.mp4'; return n
def snd(t,n,gain=.8,**k):
    key=n.replace('/','_'); P['media'][key]=SF+n+'.ogg'; P['sounds'].append(dict(t=round(max(0,t),3),src=key,gain=gain,**k))
def clip(n,i,ln,**k):
    global at; P['clips'].append(dict(src=src(n),**{'in':round(i,3)},len=ln,**k)); at=round(at+ln,3)
def text(t,ln,style,s,**k): P['text'].append(dict(t=round(t,3),len=ln,style=style,text=s,**k))
Y=dict(CARD=.6)
def fx(n,k,nth=0):
    """the second of the take at which the ability went off (the game's own log; HAND where the log has none)"""
    if (n,k) in HAND: return HAND[(n,k)]
    return [q[0] for q in json.load(open(T+n+'.json')) if q[1]==k][nth]
HAND={}
exec(open('hand.py').read())
# --- hook (4 beats) ---
def hook():
    text(at,2.4,'pop','23 ships.\n*zero chill.*',y=.2,size=1.15,step=.12)
    e=fx('thunder','thundercall'); clip('thunder',e-.25,1.2,enter='slam',zoom=[1.1,1.1]); snd(.25,'sfx/explosion_large_1',.9,duck=.5)
    e=fx('duma','cull'); clip('duma',e-.3,1.2,enter='cut',zoom=[1.15,1.15]); snd(1.5,'sfx/explosion_large_2',.8)
# --- the nine hulls, two beats each ---
HULL=[('protos','Protos','the one you start with','Learner: more ship XP','#ff9a5a'),('kitefin','Kitefin','catch me','Slipstream: faster while not firing','#5fe0c0'),('ostirion','Ostirion','the hunter','Intercept: more damage to faster ships','#ffd36b'),
 ('nomad','Nomad','face first','Hammerhead: less damage from the front','#9fd0ff'),('paragon','Paragon','unbothered','Steady: stronger shield while healthy','#c9b6ff'),('storm','Storm','never brakes','Momentum: more damage at full speed','#7fc4ff'),
 ('ironclad','Ironclad','the wall','Bulkhead: tougher when hurt','#ffcf8a'),('wraith','Wraith','the boss','Command: the squad hits harder','#a8f0d0'),('miyuki1','Miyuki','the healer','Channel Heal + Revive','#7dffb0')]
EN=['whip','punch','whip-up','slam']
def hulls():
    for i,(n,name,sub,chip,c) in enumerate(HULL):
        text(at,1.2,'card',name,sub=sub,chips=[chip],hits=[[0,.6]],y=.665,color=c,chip=.038)
        snd(at,'sfx/warp_in' if i%2 else 'sfx/blink',.35)
        if n=='miyuki1': snd(at+.6,'sfx/heal_pod_drop',.6)
        clip(n,.7,1.2,enter=EN[i%4],zoom=[1.2,1.16],pan=[[0,-.075],[0,-.075]])
# --- the designs: a bar each. cues: (ability number, second in the take, sound)
D=[('thunder','THUNDER','Paragon design',['Arc Bolt','Static Charge','Bolt Dash','Thundercall'],[(3,0.9,'sfx/explosion_large_2')],'personal space:\n*everybody\'s*','#a9b8ff'),
 ('bucky','BUCKY','Paragon design',['Back Plating','Quill Burst','Ram','Warpath'],[(1,1.0,'sfx/focus_fire'),(2,2.0,'sfx/explosion_small_2')],'hug him.\n*we dare you.*','#ff7b6b'),
 ('lich','LICH','Paragon design',['Frost Shell','Cold Reserve','Mist Coil','Chain Chill'],[(2,1.2,'sfx/laser_siphon_1'),(3,2.35,'sfx/explosion_large_1')],'one orb.\n*everyone\'s problem.*','#8fd8ff'),
 ('notsum','NOTSUM','Storm design',['Blink','Flux Burn','Null Shell','Void Rift'],[(3,1.2,'sfx/void_wave'),(0,2.33,'sfx/blink')],'hits you.\n*leaves.*','#d79bff'),
 ('bratan','BRATAN','Storm design',['Heal Pod','Heat Build','Rampage','Deadeye'],[(2,1.35,'sfx/focus_fire'),(0,2.2,'sfx/heal_pod_drop')],'heals himself.\n*out of spite.*','#ff8a7a'),
 ('recon','RECON','Storm design',['Chameleon','Track','Backstab','Smoke Field'],[(1,1.2,'sfx/lock_on'),(3,2.0,'sfx/chameleon_on')],'you didn\'t\n*see* anything','#86d6ff'),
 ('duma','DUMA','Ironclad design',['Aggro','Detonate','Cull'],[(0,1.0,'sfx/focus_fire'),(1,2.0,'sfx/explosion_small_2'),(2,2.4,'sfx/explosion_large_1')],'come here.\n*all of you.*','#ff8f7a'),
 ('titanic','TITANIC','Ironclad design',['Hook','Radiate','Scrap Heap','Chew'],[(0,1.3,'sfx/rocket_launch_1'),(3,2.3,'sfx/swallow')],'he doesn\'t chase.\n*he fishes.*','#8ce6ff'),
 ('raptor','RAPTOR','Wraith design',['Toxic Rounds','Venom Cloud','Corrode','Plague'],[(1,0.85,'sfx/venom_cast'),(3,2.0,'sfx/void_wave')],'he sneezed.\n*now you\'re sick.*','#9dff6a'),
 ('billy','BILLY','Wraith design',['Diminisher','Siphon','Nightmare','Grip'],[(2,0.75,'sfx/diminisher_on'),(3,1.95,'sfx/cpu_charge')],'free hugs.\n*terrible hugs.*','#e39bff'),
 ('menati','MENATI','Wraith design',['Heal Pod','Ember Hull','Flame Breath','Wyrm Form'],[(2,1.0,'sfx/afterburner'),(3,2.2,'sfx/alien_boss_thoom')],'part ship.\n*part dragon.*','#ffb04a'),
 ('ataraxis','ATARAXIS','Wraith design',['Shield Buff','Aegis Link','Cleanse','Last Stand'],[(0,0.93,'sfx/shield_buff_on'),(3,2.15,'sfx/surge_on')],'dying?\n*not today.*','#8fc2ff'),
 ('matt','MATT','Wraith design',['Lens Pierce','Pin Shot','Overcharge','Rail Line'],[(3,2.6,'sfx/explosion_large_1')],'hold still.\n*thank you.*','#ffcf6a'),
 ('protosaur','PROTOSAUR','Protos, but angry',['Blink','Chameleon','Rocket Rack','Rocket Barrage'],[(3,1.4,'sfx/rocket_launch_1'),(0,2.7,'sfx/blink')],'small ship.\n*big feelings.*','#ffa95a'),
 ('miyuki','MIYUKI V','the friend you need',['Channel Heal','Revive','Channel Shield','Tether','Mass Mend'],[(3,.95,'sfx/heal_pod_drop'),(4,1.95,'sfx/level_up')],'be nice to\n*the healer.*','#7dffb0')]
IDS=dict(thunder=['thundercall'],bucky=['quill_burst','ram'],lich=['mist_coil','chain_chill'],notsum=['void_rift','blink'],bratan=['rampage','heal_pod'],recon=['track','smoke_field'],duma=['aggro','cull'],
 titanic=['hook','chew'],raptor=['venom_cloud','plague'],billy=['nightmare','grip'],menati=['flame_breath','wyrm_form'],ataraxis=['shield_buff','last_stand'],matt=['rail_line'],protosaur=['rocket_barrage','blink'],miyuki=['tether','mass_mend'])
CH=dict(thunder=[3],bucky=[1,2],lich=[2,3],notsum=[3,0],bratan=[2,0],recon=[1,3],duma=[0,2],titanic=[0,3],raptor=[1,3],billy=[2,3],menati=[2,3],ataraxis=[0,3],matt=[3],protosaur=[3,0],miyuki=[3,4])
def length(n): return float(os.popen(f'ffprobe -v error -show_entries format=duration -of csv=p=0 {T}{n}.mp4').read())
def designs():
    """every take at its true speed; the chip lights and the sound plays on the frame the ability goes off"""
    for i,(n,name,sub,chips,cues,cap,c) in enumerate(D):
        t=[fx(n,k) for k in IDS[n]]; two=len(t)>1; ln=3.0 if two else 2.4
        st=max(0,min(t[0]-(.5 if two else .7),length(n)-ln-.05)); h=[round(q-st,2) for q in t]
        if h[-1]>ln-.5: print('  late',n,h)
        sn={q[0]:q[2] for q in cues}
        text(at,ln,'pop',cap,y=.135,size=.62,step=.16,color=c)
        text(at,ln,'card',name,sub=sub,chips=chips,hits=[[k,q] for k,q in zip(CH[n],h)],y=.72,color=c)
        snd(at,'sfx/warp_out',.3)
        for k,q in zip(CH[n],h): snd(at+q,sn[k],.95,duck=.45)
        z=ZOOM.get(n,1.2); clip(n,st,ln,enter=['cut','whip','punch'][i%3],zoom=[z,z],pan=[[0,-.045],[0,-.045]])
ZOOM=dict(protosaur=1.35,thunder=1.25)
def end():
    text(at,3.6,'pop','which one\nare *you?*',y=.24,size=1.0,step=.12)
    text(at+1.2,2.4,'title','SpaceCorps',y=.6,size=.9,sub='play.spacecorps.tech',stay=True)
    snd(at,'sfx/warp_in',.6); snd(at+1.2,'sfx/explosion_large_2',.6)
    clip('fleet',.05,3.6,speed=.85,enter='flash',zoom=[1.0,1.08],fade=.35)
def turn():
    text(at,1.2,'pop','now make it\n*weird*',y=.3,size=1.25,step=.1); snd(at,'sfx/swarm_warp',.8)
    clip('raptor',fx('raptor','venom_cloud')-.3,1.2,enter='slam',zoom=[1.15,1.15])
hook(); hulls(); turn(); designs(); end()
P['media']['bed']='music/ships.wav'; P['music']=dict(src='bed',gain=.6,fade=.8)
json.dump(P,open('ships.json','w'),indent=1); print(at)
