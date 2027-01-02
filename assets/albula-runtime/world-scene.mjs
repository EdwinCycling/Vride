import {createLandscapeObjectLibrary} from '../landscape-objects/catalog.mjs';
import {ALBULA_OBJECT_IDS} from './object-ids.mjs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createAlbulaTileProvider,createAlbulaCanopyProvider} from './terrain-packs.mjs';
import {createAlbulaRailway,railPoseAt} from './railway.mjs';
import {createAlbulaWater,createAlbulaLandmarks} from './environment.mjs';
import {createAlbulaConnectorNativeTail,albulaConnectorTailProgress,ALBULA_CONNECTOR_NATIVE_PREROLL_METERS,ALBULA_CONNECTOR_NATIVE_LOOKAHEAD_METERS} from './connector-tail.mjs';

export function createAlbulaWorldScene({renderer,offset,base,sharedBase,connector=null}){
  let scene=null,loading=null,edges=null,railway=null,connectorTail=null,connectorLength=0,active=false,failed=false,primed=false,primeRoute=null,pendingSince=null;
  const isRetrace=state=>active&&state?.segmentId?.startsWith('turnaround-')&&[state.position?.x,state.position?.y,state.position?.z].every(Number.isFinite);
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
      const tailOptions={offset,origin:data.origin,terrainTiles:data.terrain?.tiles};
      connectorTail=createAlbulaConnectorNativeTail(connector,{...tailOptions,lengthMeters:ALBULA_CONNECTOR_NATIVE_LOOKAHEAD_METERS})??createAlbulaConnectorNativeTail(connector,tailOptions);
      connectorLength=Number(connector?.lengthMeters)||0;
      // Synthetic transition support is restricted to this fictional connector
      // tail. The compiled Swiss terrain and measured Albula edges stay intact.
      if(connectorTail)data.edges=[...data.edges,connectorTail];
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
    // Start the same single load used by frame(), while the host prepares
    // its route and landscape. Repeated calls share the in-flight load.
    preload(){load();},
    contains(state){
      return state?.segmentId==='albula-rail'||Boolean(state?.segmentId?.startsWith('albula-road-'))||isRetrace(state)||
        (connectorTail&&albulaConnectorTailProgress(state,connectorLength,ALBULA_CONNECTOR_NATIVE_PREROLL_METERS)!==null);
    },
    frame(state,camera,bike,lighting,wind,placement=null,playing=true){
      const onRail=state?.segmentId==='albula-rail';
      const retrace=isRetrace(state);
      const connectorProgress=connectorTail?albulaConnectorTailProgress(state,connectorLength,ALBULA_CONNECTOR_NATIVE_PREROLL_METERS):null;
      if(!onRail&&!retrace&&!state?.segmentId?.startsWith('albula-road-')&&connectorProgress===null){
        pendingSince=null;
        if(active){scene?.suspend();scene?.releaseWeatherPresentation(lighting?.weatherPresentation);active=false;primed=false;}
        if(!failed&&state?.segmentId==='albula-world-approach'){
          try{if(!scene)load();else if(!primed&&primeRoute){scene.seek(primeRoute,0);primed=true;}}
          catch(error){failed=true;console.error('Albulapas native preload:',error);}
        }
        return false;
      }
      if(failed){scene?.releaseWeatherPresentation(lighting?.weatherPresentation);return false;}
      pendingSince??=performance.now();
      if(performance.now()-pendingSince>30000){failed=true;scene?.releaseWeatherPresentation(lighting?.weatherPresentation);console.error('Albulapas: native tile timeout');return false;}
      let presented=false;
      try{
      if(!scene){load();return false;}
      if(!active){scene.show();active=true;}
      scene.setWind(wind?.bearing??0,wind?.speed??0);
      if(retrace){
        const p=state.position;scene.seekPosition(p.x-offset[0],p.y,p.z-offset[1]);
        if(!scene.ready())return false;
        presented=scene.renderExternal(camera,bike,offset,lighting,placement,playing)===true;if(!presented)return false;pendingSince=null;return true;
      }
      if(onRail){
        if(!railway)return false;
        const stations=railway.stations,length=stations.at(-1).d,reverse=state.fromNodeId==='albula-rail-la-punt';
        const d=reverse?length-state.segmentProgressMeters:state.segmentProgressMeters;
        const p=railPoseAt(stations,d),ahead=railPoseAt(stations,d+(reverse?-18:18));
        scene.seekRail(p,ahead,reverse);
        if(!scene.ready())return false;
        presented=scene.renderExternal(camera,bike,offset,lighting,placement,playing)===true;if(!presented)return false;pendingSince=null;return true;
      }
      if(connectorProgress!==null){
        const reverse=state.fromNodeId==='albula-node-surava';
        const route={lengthMeters:connectorTail.lengthMeters,legs:[{edge:connectorTail,reverse,start:0}]};
        scene.seek(route,connectorProgress+(reverse?0:connectorTail.lengthMeters-ALBULA_CONNECTOR_NATIVE_PREROLL_METERS));
        if(!scene.ready())return false;
        presented=scene.renderExternal(camera,bike,offset,lighting,placement,playing)===true;if(!presented)return false;pendingSince=null;return true;
      }
      const edge=edges.get(state.segmentId);if(!edge)return false;
      const reverse=state.fromNodeId!=='albula-node-'+edge.from;
      const route={lengthMeters:edge.lengthMeters,legs:[{edge,reverse,start:0}]};
      scene.seek(route,state.segmentProgressMeters);
      if(!scene.ready())return false;
      presented=scene.renderExternal(camera,bike,offset,lighting,placement,playing)===true;if(!presented)return false;pendingSince=null;return true;
      }catch(error){failed=true;console.error('Albulapas native frame:',error);return false;}finally{if(!presented)scene?.releaseWeatherPresentation(lighting?.weatherPresentation);}
    },
    diagnostics(){return scene?.diagnostics()??null;},
    invalidatePlacementStart(){scene?.invalidatePlacementStart();},
    status(){return failed?'error':scene?(scene.ready()?'ready':'loading'):loading?'loading':'idle';},
    startStatus(config=null,requirePlacement=false){if(failed)return 'error';if(!scene)return loading?'loading':'idle';const startup=scene.startStatus(config,requirePlacement);return startup==='error'?'error':scene.ready()&&startup==='ready'?'ready':startup==='placement'?'placement':'loading';}
  };
}
