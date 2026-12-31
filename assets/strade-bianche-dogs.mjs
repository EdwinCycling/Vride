import {STRADE_2021} from './strade-bianche-2021.mjs';
import {canStartStradeDogCrossing,sampleStradeDogCrossing} from './strade-bianche-effects.mjs';
import {collieGait} from './landscape-objects/herriot/collie-gait.mjs';
import {measureCollieFeet} from './landscape-objects/herriot/collie-retreat.mjs';

// Optional route-owner adapter. Plans must already have been measured against
// actual terrain, obstacles and the road surface. It never controls the rider.
export function createStradeDogCrossings({scene,getKit,supportAt,clearAt,isVisible,plans=[]}={}){
  if([getKit,supportAt,clearAt,isVisible].some(f=>typeof f!=='function'))throw Error('Actuele scènemetingen vereist');
  if(!Array.isArray(plans)||plans.length>2||plans.some(p=>p?.routeId!==STRADE_2021.id||
    !Number.isFinite(p.station)||!Number.isFinite(p.length)||p.length<=0)||
    (plans.length===2&&Math.abs(plans[0].station-plans[1].station)<1000))
    throw Error('Maximaal twee gespreide, gemeten hondenpassages vereist');
  let rideId=null,generation=0,kit=null,disposed=false;
  const actors=new Map(),spent=new Set(),pending=new Set();
  function remove(a){a?.model?.removeFromParent();a?.model?.userData.release?.();}
  function reset(){generation++;for(const a of actors.values())remove(a);actors.clear();spent.clear();pending.clear();rideId=null;kit=null;}
  async function stage(plan,key){
    const token=generation;pending.add(key);
    try{
      kit??=await getKit();if(token!==generation||!kit)return;
      const start=sampleStradeDogCrossing(plan,0);if(!start||isVisible(start)!==false)return;
      const model=await kit.make('collie',{articulated:true,lod:'near',seed:key.length*17});
      if(token!==generation||isVisible(start)!==false){model.userData.release?.();return;}
      const pose={...start,pitch:0,roll:0,reserved:true};
      if(!kit.follow(model,()=>pose,0,0)){model.userData.release?.();return;}
      scene.add(model);actors.set(key,{model,plan,elapsed:0,distance:0,phase:0,state:'ready',pose});
    }finally{if(token===generation)pending.delete(key);}
  }
  function update(input={}){
    if(disposed)return;
    if(!input.rideId||input.routeId!==STRADE_2021.id){if(rideId)reset();return;}
    if(input.rideId!==rideId){reset();rideId=input.rideId;}
    if(input.hidden){for(const a of actors.values())remove(a);actors.clear();return;}
    for(const plan of plans){
      if(plan?.routeId!==STRADE_2021.id)continue;
      const key=`${plan.station}:${plan.side}`,lead=plan.station-input.position;
      if(!spent.has(key)&&!actors.has(key)&&!pending.has(key)&&lead>120&&lead<220&&isVisible(sampleStradeDogCrossing(plan,0))===false){
        void stage(plan,key).catch(()=>{spent.add(key);});continue;
      }
      const a=actors.get(key);if(!a)continue;
      const duration=plan.length/2.5;
      if(a.state==='ready'&&canStartStradeDogCrossing({...input,station:plan.station,duration})){
        a.state='moving';spent.add(key);
      }else if(a.state==='ready'&&lead<40){spent.add(key);a.state='rest';}
      if(a.state==='moving'&&!input.paused){
        const dt=input.deltaSeconds;if(!Number.isFinite(dt)||dt<0||dt>.15){a.state='rest';continue;}
        const next=Math.min(plan.length,a.distance+dt*2.5),p=sampleStradeDogCrossing(plan,next/plan.length);
        const y=p&&supportAt(p.x,p.z);
        if(!p||!Number.isFinite(y)||Math.abs(y-p.y)>.03||clearAt(p.x,p.z,y)!==true){a.state='rest';continue;}
        const pose={...p,y,pitch:0,roll:0,reserved:true};
        const phase=a.phase+(next-a.distance)/collieGait(2.5).stride;
        if(!kit.follow(a.model,()=>pose,0,next)){a.state='rest';continue;}
        const feet=measureCollieFeet(a.model,supportAt,2.5,phase,pose);
        if(!feet){a.state='rest';continue;}
        a.model.userData.update(dt,next,'trot',{speed:2.5,phase,footY:feet});
        a.distance=next;a.phase=phase;a.pose=pose;if(next>=plan.length)a.state='rest';
      }
      if(a.state==='rest'&&isVisible(a.pose)===false){remove(a);actors.delete(key);}
    }
  }
  return {update,reset,dispose(){disposed=true;reset();}};
}
