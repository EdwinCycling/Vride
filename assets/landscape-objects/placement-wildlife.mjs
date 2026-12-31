import {createWildlifeStudio} from '../wildlife-studio.mjs?v=2';
import {stableHash,placeMeasured} from './placement-engine.mjs';

const speciesSet=new Set(['deer','sheep','ibex','cow','horse','wolf']);
export function planPlacedWildlife(habitats,sourceAt,env,speciesForSegment){
  const items=[],decisions=[],last=new Map();
  for(const p of [...habitats].sort((a,b)=>a.edge.localeCompare(b.edge)||a.station-b.station)){
    if(!['forest','alpine','foothills','borderlands','tuscan','countryside','flanders'].includes(p.biome)||p.range!=='tall')continue;
    const seed=stableHash(`${p.edge}:${Math.round(p.station)}:${Math.round(p.x)}`);
    if(seed%19)continue;
    const options=(speciesForSegment?.(p.edge)??[]).filter(s=>speciesSet.has(s));
    const f=sourceAt(p.edge,p.station);if(!f||!options.length)continue;
    const species=options[seed%options.length],side=seed%2?1:-1;
    const x=p.x-f.tz*side*3.1,z=p.z+f.tx*side*3.1;
    if(last.has(p.edge)&&Math.hypot(x-last.get(p.edge).x,z-last.get(p.edge).z)<120)continue;
    const frame={x,z,yaw:Math.atan2(f.x-x,f.z-z)};
    const r=placeMeasured('wildlife',frame,{width:2.2,depth:2.5,height:2.4},env,{relief:.1,
      meta:{segment:p.edge,station:p.station,species,side,variant:seed%4}});
    decisions.push({kind:'wildlife',segment:p.edge,station:p.station,ok:r.ok,reason:r.reason??'approved'});
    if(r.ok){items.push(r.item);last.set(p.edge,r.item);}
  }
  return {items,decisions};
}

// The same physical seed drives the simple and studio models at both detail levels.
export function createPlacedWildlife(T){
  const studio=createWildlifeStudio(T),sphere=new T.SphereGeometry(1,9,7),leg=new T.CylinderGeometry(1,1,1,6);
  const colors={deer:0x906543,sheep:0xd9cfaf,ibex:0x8c7660,cow:0x92745c,horse:0x78503a,
    eagle:0x624b37,gull:0xc9c9b9,wolf:0x746e64};
  const paints=new Map();
  function make(species,seed,detail){
    function fallback(){
      const body=new T.Group(),head=new T.Group(),tail=new T.Group(),legs=[];
      if(!paints.has(species))paints.set(species,new T.MeshStandardMaterial({color:colors[species]??0x92745c,roughness:.9}));
      const mat=paints.get(species),put=(parent,shape,x,y,z,a,b,c)=>{
        const o=new T.Mesh(shape,mat);o.position.set(x,y,z);o.scale.set(a,b,c);o.castShadow=true;parent.add(o);return o;
      };
      const bird=species==='eagle'||species==='gull',scale=species==='sheep'?.78:species==='cow'?1.16:1;
      put(body,sphere,0,.91,0,.36,.43,.70);
      head.position.set(0,1.1,.55);body.add(head);put(head,sphere,0,.13,.17,.22,.28,.34);
      tail.position.set(0,.99,-.61);body.add(tail);put(tail,sphere,0,0,-.17,.09,.10,.26);
      for(const x of [-.23,.23])for(const z of [-.42,.42]){
        const pivot=new T.Group();pivot.position.set(x,.76,z);body.add(pivot);
        put(pivot,leg,0,-.36,0,.075,.72,.075);legs.push(pivot);
      }
      body.scale.setScalar(scale*(.93+(seed%101)/1000));
      return {body,animate(t){const phase=t+seed%37;head.rotation.x=.15+.17*Math.sin(phase*.8);
        tail.rotation.y=.27*Math.sin(phase*1.7);legs.forEach((p,i)=>p.rotation.x=.025*Math.sin(phase*1.3+i*Math.PI));}};
    }
    return studio.mount(species,seed,detail,fallback);
  }
  return {make,dispose(){sphere.dispose();leg.dispose();for(const m of paints.values())m.dispose();}};
}
