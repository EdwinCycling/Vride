import {T} from './workshop.mjs';
export const RESIDENT_HIP=.94,RESIDENT_ANKLE=.068,RESIDENT_THIGH=.445,RESIDENT_SHIN=.427;
const smooth=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp,clamp=T.MathUtils.clamp;
const keys=['L','R'],fract=t=>t-Math.floor(t);
export function residentGait(speed=0,skirt=false){
 speed=clamp(Number(speed)||0,0,skirt?.7:1.8);
 return {speed,stride:Math.min(skirt?.52:1.26,.42+.45*speed),duty:lerp(.67,.59,smooth(speed,.5,1.65)),weight:smooth(speed,0,.4),skirt};
}
export function residentFoot(gait,cycle,index){
 const u=fract(cycle+index*.5),stance=u<gait.duty,span=gait.stride*gait.duty*gait.weight;
 if(stance)return {z:span*.5-u*gait.stride*gait.weight,y:0,stance};
 const v=(u-gait.duty)/(1-gait.duty);
 return {z:lerp(-span*.5,span*.5,smooth(v,0,1)),y:(gait.skirt?.025:.095)*Math.sin(Math.PI*v)**2*gait.weight,stance};
}
export function bindResidentGait(item,id){
 const body=item.getObjectByName('ResidentGaitBody'),head=item.getObjectByName('Head'),skirt=id==='farmwife'||id==='resident';
 const legs=keys.map(k=>[item.getObjectByName('ResidentHip_'+k),item.getObjectByName('ResidentKnee_'+k),item.getObjectByName('ResidentAnkle_'+k)]);
 const arms=keys.map(k=>item.getObjectByName('ResidentArm_'+k));
 let phase=0,lastDistance=null;
 return (t,d,mode,opts={})=>{
   const active=['walk','start','settle'].includes(mode);
   const gait=residentGait(active?opts.speed:0,skirt);
   if(active&&lastDistance!==null&&d>=lastDistance)phase+=(d-lastDistance)/gait.stride;
   if(!active)phase=0;
   lastDistance=active?d:null;
   const cycle=Number.isFinite(opts.phase)?opts.phase:phase;
   const feet=legs.map((_,i)=>residentFoot(gait,cycle,i));
   // In-place pose only. Bob within the reachable leg envelope, never adjust
   // the outer root, speed, or heading which the source path owner controls.
   body.position.y=active?-.025*gait.weight+.017*gait.weight*Math.cos(cycle*4*Math.PI):0;
   for(let i=0;i<legs.length;i++){
    const f=feet[i],lift=opts.footY?.[keys[i]]??0;
    const reach=Math.sqrt(Math.max(.01,(RESIDENT_THIGH+RESIDENT_SHIN-1e-8)**2-f.z**2));
    if(active)body.position.y=Math.min(body.position.y,reach-RESIDENT_HIP+RESIDENT_ANKLE+f.y+lift);
   }
   for(let i=0;i<legs.length;i++){
    const [hip,knee,ankle]=legs[i],f=feet[i],lift=opts.footY?.[keys[i]]??0;
    const down=RESIDENT_HIP+body.position.y-RESIDENT_ANKLE-f.y-lift;
    const length=clamp(Math.hypot(down,f.z),.075,RESIDENT_THIGH+RESIDENT_SHIN-1e-8);
    const bend=Math.acos(clamp((RESIDENT_THIGH**2+length**2-RESIDENT_SHIN**2)/(2*RESIDENT_THIGH*length),-1,1));
    hip.rotation.x=-Math.atan2(f.z,down)-bend;
    knee.rotation.x=Math.acos(clamp((length**2-RESIDENT_THIGH**2-RESIDENT_SHIN**2)/(2*RESIDENT_THIGH*RESIDENT_SHIN),-1,1));
    // Ground-contact shoes horizontal in the caller's measured tangent plane.
    ankle.rotation.x=-(hip.rotation.x+knee.rotation.x);
    if(active){
      const bagHand=id==='vet'&&i===0,amplitude=bagHand?.045:skirt?.16:.26;
      arms[i].rotation.x=amplitude*gait.weight*Math.cos((cycle+i*.5)*2*Math.PI);
      arms[i].rotation.z=(i===0?1:-1)*.025*gait.weight;
    }
   }
   if(active){head.rotation.x=.025+.019*gait.weight*Math.sin(cycle*4*Math.PI);head.rotation.y=.048*gait.weight*Math.sin(cycle*2*Math.PI);}
 };
}
