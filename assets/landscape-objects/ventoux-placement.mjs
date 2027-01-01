import {createPlacementPlan} from './placement-coordinator.mjs?v=12';
import {createPlacementStream} from './placement-stream.mjs?v=7';
import {placementIdentity,placementConfigIdentity} from './placement-engine.mjs';

// Rendering uses a local origin. Object identities remain in world metres when
// that origin changes or a tile is reloaded.
export function nativePlacementIdentity(p,origin){
  return placementIdentity({...p,objectId:undefined,animationSeed:undefined,
    x:p.x+origin[0],z:p.z+origin[1]});
}

// Exact config + every resident tile stride. A ready plan from a different
// lap choice, source window or origin must not start a new ride.
export function nativePlacementWindowKey(config,tiles,origin){
  if(!config||!tiles.length)return '';
  return [placementConfigIdentity(config),...tiles.map(t=>t.spec.id+':'+t.stride).sort(),origin.join(',')].join('|');
}

// The Ventoux renderer uses a local origin and its own streamed terrain tiles.
export function createVentouxPlacements(T,scene,{offset,tileAt,tiles,nearest,now=()=>performance.now()}){
  let key='',stream=null,plan=null,changed=0,configRef=null,converted=null,builds=0;
  let origin=offset;
  let storage=null;try{storage=globalThis.localStorage??null;}catch{}
  const local=p=>({...p,x:p.x-origin[0],z:p.z-origin[1]});
  const ground=(x,z)=>tileAt(x,z)?.heightAt(x,z)??null;
  const roadDistance=(x,z)=>Math.max(0,nearest(x,z).distance-3.5);
  const water=(x,z)=>['water','river','stream','reservoir','lake'].includes(tileAt(x,z)?.habitatAt(x,z)?.kind);
  function dispose(){stream?.dispose();stream=null;plan=null;}
  function convert(config){
    if(config===configRef)return converted;
    configRef=config;
    converted={...config,samples:config.samples.map(local),anchors:config.anchors.map(local),
      blocks:config.blocks.map(local),forest:config.forest.map(local),habitats:config.habitats.map(local)};
    return converted;
  }
  function update(input,camera){
    if(!input?.config){if(key){dispose();key='';}return;}
    const {config,frameAt,progress,detail,time,wind}=input;
    const loaded=[...tiles.values()];
    const next=nativePlacementWindowKey(config,loaded,origin);
    if(next!==key){dispose();key=next;changed=now();}
    if(!stream&&loaded.length&&now()-changed>700){
      const c=convert(config);
      const near=p=>!!tileAt(p.x,p.z);
      const frame=s=>{
        const f=frameAt(s);if(!f)return null;
        const p=local(f);return near(p)?p:null;
      };
      // Only mapped terraces with an existing table can receive shade.
      const grid=new Map(),cell=50;
      for(const p of c.samples){
        const k=Math.floor(p.x/cell)+','+Math.floor(p.z/cell);
        if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);
      }
      function source(x,z){
        let best=null,dist=50;
        for(let i=Math.floor((x-50)/cell);i<=Math.floor((x+50)/cell);i++)
          for(let j=Math.floor((z-50)/cell);j<=Math.floor((z+50)/cell);j++)
            for(const p of grid.get(i+','+j)||[]){
              const d=Math.hypot(p.x-x,p.z-z);if(d<dist){best=p;dist=d;}
            }
        return best;
      }
      const terraces=loaded.flatMap(t=>t.terraceTables||[]).flatMap(([x,y,z,yaw,terraceId])=>{
        const p=source(x,z);if(!p||!terraceId)return [];
        return [{x,z,y,yaw,segment:p.segmentId,station:p.segmentProgressMeters,place:'terrace',
          width:2.65,depth:2.65,confirmed:true,table:true,terraceId,open:c.season!=='winter',doorClear:true,walkClear:true}];
      });
      // Fence sections follow real mapped field boundaries.
      const land=[],nativeForest=[],nativeHabitats=[];
      function nearFieldTile(t,x,z){return tileAt(x,z)===t&&nearest(x,z).distance<35;}
      for(const tile of loaded)for(const f of tile.mappedLand??[]){
        if(!['farmland','meadow'].includes(f.kind))continue;
        for(let i=1;i<f.ring.length;i++){
          const a=f.ring[i-1],b=f.ring[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
          if(len<18)continue;
          const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2,p=source(x,z);
          if(!p||!nearFieldTile(tile,x,z))continue;
          land.push({x,z,yaw:Math.atan2(-dz,dx),kind:'pasture',place:'meadow',boundary:true,confirmed:true,walkClear:true,segment:p.segmentId,station:p.segmentProgressMeters,side:1});
        }
      }
      // Native mapped woodland edges provide physical candidates for route life.
      for(const tile of loaded)for(const f of tile.mappedLand??[]){
        if(!['forest','wood'].includes(f.kind))continue;
        for(let i=1;i<f.ring.length;i++){
          const a=f.ring[i-1],b=f.ring[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
          if(len<5)continue;
          for(let d=15;d<len;d+=38)for(const side of [-1,1]){
            const x=a[0]+dx*d/len-side*dz/len*4,z=a[1]+dz*d/len+side*dx/len*4;
            if(tileAt(x,z)!==tile||tile.habitatAt(x,z)!==f)continue;
            const p=source(x,z);if(!p)continue;
            const h={x,z,edge:p.segmentId,station:p.segmentProgressMeters,biome:'forest',range:'tall',side};
            nativeForest.push(h);nativeHabitats.push(h);
          }
        }
      }
      const protectedAt=(x,z,ignore)=>!!tileAt(x,z)?.pathBlocked(x,z,ignore);
      plan=createPlacementPlan({...c,scene,T,frameAt:frame,ground,roadDistance,water,protectedAt,
        variant:c.variant+'@'+loaded.map(t=>t.spec.id+':'+t.stride).sort().join(',')+'@'+origin.join(','),
        anchors:[...c.anchors.filter(near),...terraces],land,forest:[...c.forest.filter(near),...nativeForest],
        habitats:[...c.habitats.filter(near),...nativeHabitats],blocks:c.blocks.filter(near),storage});
      plan.items=plan.items.map(p=>({...p,...nativePlacementIdentity(p,origin)}));
      stream=createPlacementStream(T,scene,plan.items,{repeatLength:config.repeatLength,routeId:config.routeId});builds++;
    }
    stream?.update(camera.position,progress,detail,time,wind,camera);
  }
  function setOffset(next){if(origin[0]!==next[0]||origin[1]!==next[1]){dispose();key='';configRef=null;origin=next;}}
  const windowKey=config=>nativePlacementWindowKey(config,[...tiles.values()],origin);
  const readyFor=config=>!!stream&&!!config&&key===windowKey(config);
  return {update,dispose,setOffset,windowKey,readyFor,audit:()=>({key,builds,probeStats:plan?.probeStats??null,items:plan?.items??[],decisions:plan?.decisions??[],stream:stream?.stats()??null})};
}
