import {sites} from './village-kit.mjs';
import {placeMeasured,placementSeed} from './placement-engine.mjs';

// Anchors describe existing physical places. They never depend on lap or rider
// direction. A terrace can carry shade only when its table is included.
export class VillagePlacement {
  constructor(env){this.env=env;this.last=new Map();this.seen=new Set();}
  plan(candidates=[]){
    const items=[],decisions=[];
    for(const c of [...candidates].sort((a,b)=>a.segment.localeCompare(b.segment)||a.station-b.station||a.kind.localeCompare(b.kind))){
      const spec=sites[c.kind],key=[c.segment,Math.round(c.x*2),Math.round(c.z*2),c.kind].join('/');
      const reject=reason=>decisions.push({key,kind:c.kind,ok:false,reason});
      if(this.seen.has(key))continue;
      this.seen.add(key);
      if(!spec||!spec.places.includes(c.place)||c.confirmed!==true||!c.segment||
         ![c.x,c.z,c.yaw,c.station].every(Number.isFinite)||c.station<0){reject('context');continue;}
      if(c.kind==='shade'&&(c.table!==true||c.open!==true||c.storm===true)){reject('table or weather');continue;}
      if(c.kind==='flowers'&&c.snow===true){reject('snow');continue;}
      if(c.doorClear!==true||c.walkClear!==true){reject('door or footpath');continue;}
      const group=c.kind,previous=this.last.get(group)||[],seed=placementSeed(c.segment,c.kind,c.station,c.side??1);
      const spacing=spec.gap*(1+(seed%1000)/1000*.65);
      if(previous.some(p=>Math.hypot(p.x-c.x,p.z-c.z)<Math.max(p.spacing,spacing))){reject('spacing');continue;}
      const prev=previous.at(-1),variant=prev?(prev.variant+1+seed%3)%4:seed%4;
      const r=placeMeasured(c.kind,c,spec,this.env,{relief:.04,sight:c.sight??[],
        ignore:c.kind==='shade'?{table:true,x:c.x,z:c.z,terraceId:c.terraceId}:null,
        meta:{segment:c.segment,station:c.station,side:c.side,variant,spacing,place:c.place,table:c.table}});
      decisions.push({key,kind:c.kind,ok:r.ok,reason:r.reason||'approved'});
      if(r.ok){items.push(r.item);previous.push(r.item);this.last.set(group,previous);}
    }
    return {items,decisions};
  }
}
