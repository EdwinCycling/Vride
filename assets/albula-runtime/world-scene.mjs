import {createLandscapeObjectLibrary} from '../landscape-objects/catalog.mjs';
import {ALBULA_OBJECT_IDS} from './object-ids.mjs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createAlbulaTileProvider,createAlbulaCanopyProvider} from './terrain-packs.mjs';
import {createAlbulaRailway,railPoseAt} from './railway.mjs';
import {createAlbulaWater,createAlbulaLandmarks} from './environment.mjs';

export function createAlbulaWorldScene({renderer,offset,base,sharedBase}){
  let scene=null,loading=null,edges=null,railway=null,active=false,failed=false,primed=false,primeRoute=null;
  function load(){
    if(loading||failed)return;
    const library=createLandscapeObjectLibrary(new GLTFLoader()),kinds=Object.keys(ALBULA_OBJECT_IDS);
    loading=Promise.all([
      fetch(new URL('compiled/compiled.json',base)).then(r=>{
        if(!r.ok)throw Error('Albula-gegevens ontbreken');return r.json();
      }),
      fetch(new URL('compiled/canopy.json',base)).then(r=>{
        if(!r.ok)throw Error('Albula-vegetatie ontbreekt');return r.json();
      }),
      ...kinds.map(k=>library.load(ALBULA_OBJECT_IDS[k]).then(model=>[k,model])),
      import('../ventoux-runtime/ride-scene.mjs')
    ]).then(results=>{
      const data=results[0],models=Object.fromEntries(results.slice(2,2+kinds.length)),module=results.at(-1);
      data.canopy=results[1];
      if(data.schema!=='vride.albula.scene.v1'||data.canopy.schema!=='vride.albula.canopy.v1')throw Error('Ongeldige Albula-scène');
      edges=new Map(data.edges.map(e=>[e.id,e]));
      const first=data.edges[0];
      primeRoute={lengthMeters:first.lengthMeters,legs:[{edge:first,reverse:false,start:0}]};
      scene=module.createRideScene(renderer.domElement,data,new URL('compiled/',base),sharedBase,{
        renderer,region:'albula',contextBase:base,canopyProvider:createAlbulaCanopyProvider(base),tileProvider:createAlbulaTileProvider(new URL('compiled/',base)),
        makeEnvironment(T,world){
          const water=createAlbulaWater(T,world,data.water,data.streams);
          const landmarks=createAlbulaLandmarks(T,models);
          railway=createAlbulaRailway(T,world,data.rail,kind=>Promise.resolve(models[kind]));
          return {addBuilding:landmarks.add,finishBuildings:landmarks.finish,update(now,playing,position){water.update(now);railway.update(now,playing,position);},
            suspend:railway.suspend,setTrainView:railway.setCabMode};
        }
      });
    }).catch(error=>{failed=true;console.error('Albulapas 3D:',error);});
  }
  return {
    contains(state){
      return state?.segmentId==='albula-rail'||Boolean(state?.segmentId?.startsWith('albula-road-'));
    },
    frame(state,camera,bike,lighting,wind,playing=true){
      const onRail=state?.segmentId==='albula-rail';
      if(!onRail&&!state?.segmentId?.startsWith('albula-road-')){
        if(active){scene?.suspend();active=false;primed=false;}
        if(state?.segmentId==='albula-world-approach'){
          if(!scene)load();else if(!primed&&primeRoute){scene.seek(primeRoute,0);primed=true;}
        }
        return false;
      }
      if(!scene){load();return false;}
      if(!active){scene.show();active=true;}
      scene.setWind(wind?.bearing??0,wind?.speed??0);
      if(onRail){
        if(!railway)return false;
        const stations=railway.stations,length=stations.at(-1).d,reverse=state.fromNodeId==='albula-rail-la-punt';
        const d=reverse?length-state.segmentProgressMeters:state.segmentProgressMeters;
        const p=railPoseAt(stations,d),ahead=railPoseAt(stations,d+(reverse?-18:18));
        scene.seekRail(p,ahead,reverse);
        if(!scene.ready())return false;
        scene.renderExternal(camera,bike,offset,lighting,playing);return true;
      }
      const edge=edges.get(state.segmentId);if(!edge)return false;
      const reverse=state.fromNodeId!=='albula-node-'+edge.from;
      const route={lengthMeters:edge.lengthMeters,legs:[{edge,reverse,start:0}]};
      scene.seek(route,state.segmentProgressMeters);
      if(!scene.ready())return false;
      scene.renderExternal(camera,bike,offset,lighting,playing);return true;
    },
    status(){return failed?'error':scene?'ready':loading?'loading':'idle';}
  };
}
