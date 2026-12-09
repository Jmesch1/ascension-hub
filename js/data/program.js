// Copied verbatim from the old hub (index.html): program, starting targets, swap tables, themed days, finishers.
import { LIB } from './library.js';
export const PROGRAM0={"days": {"legs": {"label": "Legs", "lifts": [{"id": "squat", "name": "Squat", "note": "Barbell back squat.", "reps": 5, "sets": 5, "step": 5, "type": "load"}, {"id": "hack-squat", "name": "Hack squat", "note": "Swap in for squats when the rack is busy.", "optional": true, "reps": 6, "sets": 4, "step": 5, "type": "load"}, {"id": "rdl", "name": "RDL", "reps": 8, "sets": 3, "step": 5, "type": "load"}, {"id": "leg-press", "name": "Leg press", "note": "Seated machine, stack weight.", "reps": 12, "sets": 3, "step": 5, "type": "load"}, {"id": "leg-curl", "name": "Leg curls", "reps": 12, "sets": 3, "step": 5, "type": "load"}, {"id": "back-ext", "name": "Back extensions", "note": "Bodyweight. Hold a plate once you get 12 on every set.", "reps": 12, "sets": 3, "step": 5, "type": "bw"}, {"id": "calf-raise", "name": "Calf raises", "note": "Machine, or on the leg press.", "reps": 15, "sets": 4, "step": 5, "type": "load"}]}, "lower": {"label": "Lower + Abs", "lifts": [{"db": true, "id": "bss", "name": "Bulgarian split squats", "perSide": true, "reps": 8, "sets": 3, "step": 5, "type": "load"}, {"id": "back-ext", "name": "Back extensions", "note": "Bodyweight. Hold a plate once you get 12 on every set.", "reps": 12, "sets": 3, "step": 5, "type": "bw"}, {"id": "leg-ext", "name": "Leg extensions", "reps": 12, "sets": 3, "step": 5, "type": "load"}, {"id": "leg-curl", "name": "Leg curls", "reps": 12, "sets": 3, "step": 5, "type": "load"}, {"id": "calf-raise", "name": "Calf raises", "reps": 15, "sets": 4, "step": 5, "type": "load"}, {"id": "hanging-leg-raise", "name": "Hanging leg raises", "reps": 10, "sets": 3, "step": 5, "type": "bw"}, {"id": "cable-crunch", "name": "Cable crunches", "reps": 12, "sets": 3, "step": 5, "type": "load"}]}, "pull": {"label": "Pull", "lifts": [{"id": "assisted-pullup", "name": "1-arm assisted pull-ups", "note": "Weight is the assist. Less assist is progress. Set it so the last reps are hard.", "perSide": true, "range": [6, 8], "sets": 3, "step": 5, "type": "assist"}, {"id": "seated-row", "name": "Seated rows", "note": "Strict, squeeze at the stomach, 1-2 reps in reserve.", "reps": 10, "sets": 4, "step": 5, "type": "load"}, {"db": true, "id": "db-row", "name": "1-arm DB rows", "perSide": true, "reps": 10, "sets": 3, "step": 5, "type": "load"}, {"id": "pullover", "name": "Pullovers", "note": "Single DB.", "reps": 12, "sets": 3, "step": 5, "type": "load"}, {"id": "bb-curl", "name": "Barbell curls", "reps": 10, "sets": 3, "step": 5, "type": "load"}, {"db": true, "id": "hammer-curl", "name": "Hammer curls", "reps": 12, "sets": 3, "step": 5, "type": "load"}]}, "push": {"label": "Push", "lifts": [{"id": "bench", "name": "Bench press", "note": "Shoulder blades pinched, feet planted with leg drive, bar to lower chest.", "reps": 5, "sets": 5, "step": 5, "type": "load"}, {"db": true, "id": "incline-db", "name": "Incline DB press", "range": [8, 10], "sets": 3, "step": 5, "type": "load"}, {"id": "dips", "name": "Dips", "note": "Add weight once you get 12+ on every set.", "reps": 12, "sets": 3, "step": 5, "type": "bw"}, {"id": "close-grip", "name": "Close-grip bench", "range": [8, 10], "sets": 3, "step": 5, "type": "load"}, {"id": "oh-tri-ext", "name": "Overhead tricep extension", "note": "Single DB, both hands.", "reps": 12, "sets": 3, "step": 5, "type": "load"}, {"db": true, "id": "standing-db-press", "name": "Standing DB press", "note": "Replaces the machine OHP.", "range": [6, 8], "sets": 3, "step": 5, "type": "load"}, {"db": true, "id": "laterals", "name": "Lateral raises", "note": "Strict, no swing.", "reps": 15, "sets": 3, "step": 5, "type": "load"}]}, "rest": {"label": "Rest", "lifts": []}, "upper": {"label": "Upper", "lifts": [{"id": "paused-bench", "name": "Paused bench", "note": "Full one-second pause on the chest.", "reps": 6, "sets": 4, "step": 5, "type": "load"}, {"db": true, "id": "db-fly", "name": "DB flyes", "reps": 12, "sets": 3, "step": 5, "type": "load"}, {"id": "bb-row", "name": "Barbell rows", "reps": 10, "sets": 4, "step": 5, "type": "load"}, {"id": "lat-pulldown", "name": "Lat pulldown", "reps": 10, "sets": 3, "step": 5, "type": "load"}, {"db": true, "id": "db-shoulder-press", "name": "Seated DB shoulder press", "range": [8, 10], "sets": 3, "step": 5, "type": "load"}, {"db": true, "id": "rear-delt-fly", "name": "Rear delt flyes", "note": "Or face pulls at about 30-40 on the cable.", "reps": 15, "sets": 3, "step": 5, "type": "load"}, {"id": "skull-crusher", "name": "Skull crushers", "note": "EZ bar.", "reps": 10, "sets": 3, "step": 5, "type": "load"}, {"id": "pushdown", "name": "Tricep pushdowns", "note": "Straight bar, elbows pinned.", "reps": 12, "sets": 3, "step": 5, "type": "load"}, {"db": true, "id": "incline-db-curl", "name": "Incline DB curls", "note": "Machine curls work if the benches are taken.", "reps": 10, "sets": 3, "step": 5, "type": "load"}, {"id": "cable-curl", "name": "Cable curls", "reps": 12, "sets": 3, "step": 5, "type": "load"}]}}, "progression": "Hit every target rep on every set at or above the target weight: next target +5 lb. Miss any rep: target stays the same. Assisted lifts drop 5 lb of assist instead.", "rotation": ["push", "pull", "legs", "rest", "upper", "lower", "rest"], "units": "lb"};
export const TARGETS0={"assisted-pullup": 75, "bb-curl": 50, "bb-row": 85, "bench": 135, "bss": 25, "cable-crunch": 55, "cable-curl": 40, "calf-raise": 90, "close-grip": 95, "db-fly": 25, "db-row": 50, "db-shoulder-press": 45, "hack-squat": 205, "hammer-curl": 20, "incline-db": 50, "incline-db-curl": 20, "lat-pulldown": 100, "laterals": 17.5, "leg-curl": 65, "leg-ext": 80, "leg-press": 175, "oh-tri-ext": 35, "paused-bench": 120, "pullover": 35, "pushdown": 35, "rdl": 105, "rear-delt-fly": 10, "seated-row": 85, "skull-crusher": 40, "squat": 150, "standing-db-press": 40};
export const ROT_DEFAULT=['push','pull','legs','rest','upper','lower','rest'];
/* exercise alternates: rotate accessories, keep the main lifts fixed */
export const ALTS={
 'bench':[['db-bench','DB bench press',1],['smith-bench','Smith machine bench']],
 'paused-bench':[['bench','Bench press'],['db-bench','DB bench press',1]],
 'squat':[['hack-squat','Hack squat'],['leg-press-plate','Leg press (plate-loaded)'],['leg-press','Leg press'],['goblet-squat','Goblet squat',1]],
 'hack-squat':[['leg-press-plate','Leg press (plate-loaded)'],['squat','Squat'],['leg-press','Leg press']],
 'incline-db':[['incline-bb','Incline barbell bench'],['incline-smith','Incline Smith press']],
 'dips':[['machine-dip','Machine dips'],['weighted-pushup','Push-ups (weighted)']],
 'close-grip':[['cg-smith','Close-grip Smith bench'],['dips','Dips']],
 'oh-tri-ext':[['cable-oh-ext','Cable overhead extension'],['skull-crusher','Skull crushers']],
 'standing-db-press':[['db-shoulder-press','Seated DB shoulder press',1],['machine-ohp','Machine shoulder press']],
 'db-shoulder-press':[['standing-db-press','Standing DB press',1],['machine-ohp','Machine shoulder press']],
 'laterals':[['cable-laterals','Cable lateral raises'],['machine-laterals','Machine lateral raises']],
 'assisted-pullup':[['lat-pulldown','Lat pulldown'],['cg-pulldown','Close-grip pulldown']],
 'seated-row':[['cs-row','Chest-supported row'],['tbar-row','T-bar row']],
 'db-row':[['cs-row','Chest-supported row'],['seal-row','Seal row']],
 'pullover':[['cable-pullover','Cable pullover']],
 'bb-curl':[['ez-curl','EZ bar curls'],['db-curl','DB curls',1]],
 'hammer-curl':[['rope-hammer','Rope hammer curls']],
 'rdl':[['hip-thrust','Hip thrusts'],['db-rdl','DB RDL',1]],
 'leg-press':[['leg-press-plate','Leg press (plate-loaded)'],['hack-squat','Hack squat']],
 'leg-curl':[['seated-leg-curl','Seated leg curls'],['lying-leg-curl','Lying leg curls']],
 'back-ext':[['hip-thrust','Hip thrusts']],
 'calf-raise':[['seated-calf','Seated calf raises']],
 'bss':[['walking-lunge','Walking lunges',1],['hip-thrust','Hip thrusts']],
 'leg-ext':[['goblet-squat','Goblet squat',1]],
 'hanging-leg-raise':[['captain-chair','Captain chair raises'],['ab-wheel','Ab wheel']],
 'cable-crunch':[['ab-wheel','Ab wheel'],['decline-crunch','Decline crunch']],
 'db-fly':[['cable-fly','Cable flyes'],['pec-deck','Pec deck']],
 'bb-row':[['tbar-row','T-bar row'],['seated-row','Seated rows']],
 'lat-pulldown':[['cg-pulldown','Close-grip pulldown'],['assisted-pullup-2','Assisted pull-ups']],
 'rear-delt-fly':[['face-pull','Face pulls'],['reverse-pec-deck','Reverse pec deck']],
 'skull-crusher':[['db-skull','DB skull crushers',1],['oh-tri-ext','Overhead tricep extension']],
 'pushdown':[['rope-pushdown','Rope pushdowns']],
 'incline-db-curl':[['machine-curl','Machine curls']],
 'cable-curl':[['ez-curl','EZ bar curls']]
};

export const ALT_SCHEME={'leg-press-plate':{sets:4,reps:10,range:undefined,note:'Count only the plates you load (2 plates a side = 180). Ignore the sled.'}};
/* new swap options from the videos, added to the existing alternates */
const ALT_ADD={
 'assisted-pullup':[['kneeling-pulldown','Kneeling lat pulldown']],
 'lat-pulldown':[['kneeling-pulldown','Kneeling lat pulldown']],
 'seated-row':[['long-cable-row','Long-stretch cable row']],
 'bb-row':[['long-cable-row','Long-stretch cable row']],
 'db-row':[['tbar-row','T-bar row']],
 'pullover':[['straight-arm-pulldown','Straight-arm cable pulldown'],['bent-cable-pulldown','Bent-over cable pulldown']],
 'bb-curl':[['preacher-machine','Machine preacher curl'],['seated-db-curl','Seated DB curl',1]],
 'incline-db-curl':[['preacher-machine','Machine preacher curl'],['seated-db-curl','Seated DB curl',1]],
 'cable-curl':[['preacher-machine','Machine preacher curl']],
 'laterals':[['heavy-laterals','Heavy DB laterals',1],['plate-lateral','Plate lateral raise'],['bb-lateral','One-arm barbell lateral'],['bb-front-raise','Barbell front raise'],['lying-incline-raise','Lying incline front raise',1]],
 'rear-delt-fly':[['reverse-fly-plate','Bent-over reverse fly']],
 'standing-db-press':[['incline-smith','High-incline Smith press']],
 'db-shoulder-press':[['incline-smith','High-incline Smith press']],
 'bss':[['bb-reverse-lunge','Barbell reverse lunge'],['bb-walking-lunge','Barbell walking lunge'],['sl-kb-rdl','Single-leg KB RDL',1]],
 'rdl':[['sl-kb-rdl','Single-leg KB RDL',1]],
 'calf-raise':[['bb-calf-raise','Barbell calf raise']],
 'leg-ext':[['plate-squat','Plate squat']],
 'back-ext':[['back-ext-twist','Back extension with twist']],
 'hanging-leg-raise':[['knees-to-bar','Knees to bar'],['toes-to-bar','Toes to bar'],['decline-reverse-crunch','Decline reverse crunch'],['ghd-situp','GHD sit-up']],
 'cable-crunch':[['landmine-rotation','Landmine rotation'],['cable-woodchop','Cable woodchop'],['decline-twist','Decline plate twist'],['kb-windmill','KB windmill'],['db-side-bend','DB side bend',1],['side-bend-45','45-degree side bend'],['tgu','Turkish get-up'],['kb-halo','KB halo']]
};
for(const [k,arr] of Object.entries(ALT_ADD)){const cur=ALTS[k]||[];ALTS[k]=cur.concat(arr.filter(a=>!cur.some(b=>b[0]===a[0])))}
/* themed days: pick one with Change day. It takes today's place in the rotation. */
const T_L=(id,o)=>{const L=LIB[id]||{};const s=L.s||{};return Object.assign({id,name:L.n||id,sets:s.sets||3,step:5,type:L.type||'load'},s.range?{range:s.range}:{reps:s.reps||10},s.perSide?{perSide:true}:{},L.db?{db:true}:{},o||{})};
export const THEMED={
 shoulders:{label:'Shoulder Day',themed:true,mob:'upper',note:'From the koafits shoulder day: 6 to 8 reps, 2 hard sets to failure on the presses and raises. Then the gio_zuppardo finishers.',lifts:[
   {id:'paused-bench',name:'Paused bench',note:'Optional. Keeps bench twice a rotation if this replaces Upper.',optional:true,reps:6,sets:4,step:5,type:'load'},
   T_L('machine-laterals'),T_L('incline-smith'),T_L('machine-ohp'),T_L('heavy-laterals'),T_L('lying-incline-raise'),T_L('reverse-fly-plate',{sets:3}),T_L('face-pull',{sets:3})]},
 backbis:{label:'Back + Bis',themed:true,mob:'pull',note:'From the guilhermegaldinoo and koafits back days. Full stretch on every pull.',lifts:[
   T_L('kneeling-pulldown'),T_L('tbar-row'),T_L('long-cable-row'),T_L('straight-arm-pulldown'),T_L('preacher-machine'),T_L('seated-db-curl'),{id:'hammer-curl',name:'Hammer curls',db:true,reps:12,sets:3,step:5,type:'load'}]},
 core:{label:'Core Day',themed:true,mob:'lower',note:'Core in three planes (benjamin_yr) plus kettlebell work (chris.cxpa): rotation, front to back, side to side.',lifts:[
   T_L('landmine-rotation'),T_L('cable-woodchop'),T_L('decline-reverse-crunch'),{id:'hanging-leg-raise',name:'Hanging leg raises',reps:10,sets:3,step:5,type:'bw'},T_L('kb-windmill'),T_L('db-side-bend'),T_L('side-plank'),T_L('tgu')]},
 athletic:{label:'Athletic Legs',themed:true,mob:'legs',note:'From the solidheaston leg day. Squat 5x5 stays so your squat progression keeps moving.',lifts:[
   {id:'squat',name:'Squat',note:'Barbell back squat.',reps:5,sets:5,step:5,type:'load'},T_L('bb-reverse-lunge'),T_L('clean-press'),{id:'rdl',name:'RDL',reps:8,sets:3,step:5,type:'load'},T_L('bb-calf-raise'),T_L('plate-squat'),T_L('knee-drive')]}
};
export function withThemed(p){const o=Object.assign({},p);o.days=Object.assign({},p.days||{});for(const k of Object.keys(THEMED))if(!(k in o.days))o.days[k]=THEMED[k];return o}
/* finishers: timed circuits from the videos, run on the mobility timer */
export const FIN=[
 {id:'fin-abs',label:'Ab circuit',note:'realdaanv. 3 rounds, about 45 seconds a move: 15 leg raises, 20 cross climbers, 15 leg lifts, 20 windmills.',rounds:3,items:[['leg-raise-floor',.75],['cross-climber',.75],['seated-leg-lift',.75],['ab-windmill',.75]]},
 {id:'fin-wall',label:'Wall abs',note:'osbyy1. 100 reps total, split between the two.',rounds:1,items:[['wall-crunch',2.5],['wall-leg-lower',2.5]]},
 {id:'fin-home',label:'Home movement',note:'christianborjahealth. 1 minute each, no equipment.',rounds:1,items:[['hip-bridge',1],['bridge-march',1],['bw-split-squat',1],['incline-pushup',1],['plank',1]]},
 {id:'fin-bar',label:'Bar ladder',note:'lennycalisthenics. Each step unlocks the next. Stop at the one you can\'t do yet and practice it.',rounds:1,items:[['top-hold',.5],['knees-to-bar',1],['toes-to-bar',1],['inverted-hang',.5],['bar-pullover',1]]},
 {id:'fin-kb',label:'KB core flow',note:'chris.cxpa. One kettlebell, both sides each move.',rounds:1,items:[['kb-halo',1],['sl-kb-rdl',1.5],['kb-windmill',1.5],['tgu',2]]}
];
export const PROGRAM = withThemed(PROGRAM0);
export const PHASE={start:'2026-11-05',end:'2027-02-14',startLb:145,goalLo:152,goalHi:155,
  milestones:[['2026-11-08','Baseline waist and photos'],['2026-12-06','First monthly photos, waist, review'],['2027-01-03','Second review, adjust pace'],['2027-02-14','End of Phase 1, compare to November']]};
