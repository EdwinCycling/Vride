import {FLANDERS_EDGE,FLANDERS_CLIMBS,flandersRoadWidth,flandersClimbAscent} from '../flanders-climbs.mjs';
import {sourceSampler} from './placement-context.mjs';
import {placeMeasured} from './placement-engine.mjs';

const spec={width:1.55,depth:.65,height:2.25};
// Signs belong to physical road locations. Repeated laps reuse the same plan.
export function planFlandersSigns({samples,edges=[],env,routeId}){
  const at=sourceSampler(samples),items=[],decisions=[],placed=new Set();
  for(const edge of edges){
    const full=edge.id===FLANDERS_EDGE;
    if(!full&&edge.sourceEdgeId!==FLANDERS_EDGE)continue;
    const from=full?0:edge.sourceFrom,to=full?edge.lengthMeters:edge.sourceTo;
    if(!Number.isFinite(from)||!(to>from))continue;
    for(const c of FLANDERS_CLIMBS){
      if(c.startMeters<from||c.summitMeters>to)continue;
      for(const [type,goal,offsets] of [
        ['start',c.startMeters,[-22,-14,-8,5,12,22]],
        ['summit',c.summitMeters,[12,6,-6,-12,22,-22,35,-35]]
      ]){
        const objectId='flanders:'+c.id+':'+type;
        if(placed.has(objectId))continue;
        let result={ok:false,reason:'no safe roadside site'};
        for(const offset of offsets){
          const d=goal+offset;if(d<from||d>to)continue;
          const station=(d-from)/(to-from)*edge.lengthMeters,f=at(edge.id,station);
          if(!f)continue;
          const sight=[60,20,4].filter(n=>station>=n).map(n=>at(edge.id,station-n))
            .filter(Boolean).map(p=>({x:p.x,y:p.y+1.6,z:p.z}));
          site: for(const side of [1,-1])for(const extra of [1.7,2.7,4.2,6.2,8.2]){
            const lateral=side*(flandersRoadWidth(edge,station)/2+extra);
            const frame={x:f.x-f.tz*lateral,z:f.z+f.tx*lateral,yaw:Math.atan2(-f.tx,-f.tz)};
            result=placeMeasured('climbBoard',frame,spec,env,{align:true,relief:.20,sight,
              meta:{routeId,segment:edge.id,station,climbName:c.name,signType:type,
                climbLength:c.summitMeters-c.startMeters,climbAscent:flandersClimbAscent(edge,c),
                objectId}});
            if(result.ok)break site;
          }
          if(result.ok)break;
        }
        decisions.push({kind:'climbBoard',segment:edge.id,climbName:c.name,signType:type,
          ok:result.ok,reason:result.reason??'approved'});
        if(result.ok){items.push(result.item);placed.add(objectId);}
      }
    }
  }
  return {items,decisions};
}
