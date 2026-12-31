import {T} from './workshop.mjs';
const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp;
export const COLLIE_UPPER=.246,COLLIE_LOWER=.176,COLLIE_HIP=.447,COLLIE_TOE=.025;
const keys=['FL','FR','HL','HR'],fract=x=>x-Math.floor(x);
const trot=[0,.5,.5,0],gallop=[0,.12,.58,.46];
export function collieGait(speed=0){
  speed=clamp(Number(speed)||0,0,5.5);
  const sprint=smooth(speed,2.4,4.4);
  return {speed,sprint,stride:lerp(.42+.24*speed,.72+.18*speed,sprint),duty:lerp(.55,.28,sprint)};
}
// Distance phase is owned by runtime (continuous over accelerations and LOD).
// A stance toe travels BACK exactly one travelled stride fraction, cancelling
// external forward translation on a straight path. Swing has smooth lift.
export function collieFoot(gait,cycle,i){
  const u=fract(cycle+lerp(trot[i],gallop[i],gait.sprint)),weight=smooth(gait.speed,0,.65);
  const span=gait.stride*gait.duty*weight,stance=u<gait.duty;
  if(stance)return {z:span*.5-u*gait.stride*weight,y:0,stance};
  const v=(u-gait.duty)/(1-gait.duty);
  return {z:lerp(-span*.5,span*.5,smooth(v,0,1)),y:Math.sin(Math.PI*v)**2*lerp(.08,.15,gait.sprint)*weight,stance};
}
export function bindCollie(item){
  const body=item.getObjectByName('CollieBody'),head=item.getObjectByName('Head'),tail=item.getObjectByName('Tail');
  const ears=[item.getObjectByName('ear-1'),item.getObjectByName('ear1')];
  const legs=keys.map(k=>[item.getObjectByName('Leg_'+k),item.getObjectByName('CollieKnee_'+k),item.getObjectByName('ColliePaw_'+k)]);
  let lastDistance=null,phase=0;
  return (time,distance,mode,opts={})=>{
    const active=['startle','trot','gallop','settle'].includes(mode);
    const gait=collieGait(active?opts.speed:0);
    if(!active){lastDistance=null;phase=0;}
    else if(lastDistance!==null&&distance>=lastDistance)phase+=(distance-lastDistance)/gait.stride;
    lastDistance=active?distance:null;
    const cycle=Number.isFinite(opts.phase)?opts.phase:phase;
    const moving=smooth(gait.speed,0,.65),flinch=mode==='startle'?(1-smooth(time,.12,.5)):0;
    // Small torso lowering enables real forward/back reaches. Root stays put.
    // No false jumps; no unmeasured root-Y changes.
    body.position.y=-(.083* moving+.035*flinch)+.009*moving*Math.cos(cycle*4*Math.PI);
    const feet=legs.map((_,i)=>collieFoot(gait,cycle,i));
    for(let i=0;i<legs.length;i++){
      const f=feet[i],lift=opts.footY?.[keys[i]]??0;
      const limit=Math.sqrt(Math.max(.01,(COLLIE_UPPER+COLLIE_LOWER-1e-7)**2-f.z**2));
      if(active)body.position.y=Math.min(body.position.y,limit-COLLIE_HIP+COLLIE_TOE+f.y+lift);
    }
    for(let i=0;i<legs.length;i++){
      const [hip,knee,paw]=legs[i],f=feet[i],lift=opts.footY?.[keys[i]]??0;
      const down=COLLIE_HIP+body.position.y-COLLIE_TOE-f.y-lift;
      const length=clamp(Math.hypot(down,f.z),.075,COLLIE_UPPER+COLLIE_LOWER-1e-8);
      const bend=(i<2)?1:-1; // front elbow bends rear; hind stifle bends forward.
      const offset=Math.acos(clamp((COLLIE_UPPER**2+length**2-COLLIE_LOWER**2)/(2*COLLIE_UPPER*length),-1,1));
      hip.rotation.x=-Math.atan2(f.z,down)+bend*offset;
      knee.rotation.x=-bend*Math.acos(clamp((length**2-COLLIE_UPPER**2-COLLIE_LOWER**2)/(2*COLLIE_UPPER*COLLIE_LOWER),-1,1));
      paw.rotation.x=-(hip.rotation.x+knee.rotation.x);
    }
    // Preserve the passive dog head/tail/ear idle behavior unless this encounter is active.
    if(active){
      head.rotation.x=.02-.16*flinch+.055*moving*Math.sin(cycle*4*Math.PI);
      head.rotation.y=.28*flinch*Math.sign(opts.lookSide??1);
      tail.rotation.x=-.11*moving+.24*flinch;
      tail.rotation.z=.12*moving*Math.sin(cycle*2*Math.PI);
      ears[0].rotation.x=ears[1].rotation.x=.32*flinch+.16*moving;
    }else{
      tail.rotation.x=0;ears[0].rotation.x=ears[1].rotation.x=0;
    }
  };
}
