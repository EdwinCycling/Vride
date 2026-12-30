import {lifeSites,planLife} from './route-life.mjs';
import {measurePlacement,placeMeasured,placementSeed} from './placement-engine.mjs';

export class RouteLifePlacement {
  constructor(env){this.env=env;this.last=new Map();this.briefing=false;}
  plan(candidates=[]){
    const items=[],decisions=[],seen=new Set();
    const ordered=[...candidates].sort((a,b)=>a.segment.localeCompare(b.segment)||a.station-b.station||a.kind.localeCompare(b.kind));
    const verified=new Map(),approved=new Set();
    for(const c of ordered){
      const spec=lifeSites[c.kind];if(!spec||!c.segment||!Number.isFinite(c.station))continue;
      const [,width,depth,height]=spec,m=measurePlacement(c,{width,depth,height},this.env,{relief:.05,sight:c.sight??[]});
      if(!m.ok)continue;
      if(!verified.has(c.segment))verified.set(c.segment,[]);
      verified.get(c.segment).push({...c,side:c.side??1,width,depth,height,relief:m.relief,clear:true,grounded:true,visible:true});
    }
    for(const [segment,points] of verified)for(const p of planLife(segment,points))approved.add([segment,p.kind,p.station,p.side].join('|'));
    for(const c of ordered){
      const spec=lifeSites[c.kind],key=[c.segment,Math.round(c.x*2),Math.round(c.z*2),c.kind].join('/');
      if(seen.has(key))continue;seen.add(key);
      const reject=reason=>decisions.push({key,kind:c.kind,ok:false,reason});
      if(!spec||c.confirmed!==true||c.place!==spec[0]||!c.segment||
         ![c.x,c.z,c.yaw,c.station].every(Number.isFinite)||c.station<0||
         c.walkClear!==true){reject('context');continue;}
      if((c.kind==='briefing'&&(this.briefing||c.special!==true||c.fenced!==true))||
         (c.kind==='photographer'&&c.fenced!==true)||
         (c.kind==='footbridge'&&(c.banks!==true||!c.bankGround))||
         (c.kind==='hay'&&(c.harvested!==true||!['summer','autumn'].includes(c.season)))||
         (c.kind==='pasture'&&c.boundary!==true)||
         (c.kind==='camper'&&c.parking!==true)||
         (c.kind==='cairn'&&c.bothDirections!==true)){reject('required context');continue;}
      if(!approved.has([c.segment,c.kind,c.station,c.side??1].join('|'))){reject('geometry or spacing');continue;}
      const [,width,depth,height,gap]=spec,seed=placementSeed(c.segment,c.kind,c.station,c.side??1);
      const spacing=gap*(1+seed/4294967296*.8),prev=this.last.get(c.kind)||[];
      if(prev.some(p=>Math.hypot(p.x-c.x,p.z-c.z)<Math.max(spacing,p.spacing))){reject('spacing');continue;}
      const variant=prev.length?(prev.at(-1).variant+1+seed%3)%4:seed%4;
      // Bridge banks are measured separately. Water under the span is intentional.
      if(c.kind==='footbridge'){
        const banks=c.bankGround.map(p=>this.env.ground(p.x,p.z));
        if(banks.length!==2||!banks.every(Number.isFinite)||Math.abs(banks[0]-banks[1])>.05){reject('banks');continue;}
      }
      const r=placeMeasured(c.kind,c,{width,depth,height},this.env,{relief:.05,sight:c.sight??[],
        meta:{segment:c.segment,station:c.station,side:c.side,variant,spacing,place:c.place,
          ...(Number.isFinite(c.goalStation)?{goalStation:c.goalStation,lap:c.lap,passStations:c.passStations}:{})}});
      decisions.push({key,kind:c.kind,ok:r.ok,reason:r.reason||'approved'});
      if(r.ok){items.push(r.item);prev.push(r.item);this.last.set(c.kind,prev);if(c.kind==='briefing')this.briefing=true;}
    }
    return {items,decisions};
  }
}
