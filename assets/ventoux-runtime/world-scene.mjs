import {validateCompiled} from './study-model.mjs';

/** Use the shared Vride renderer and rider while a Ventoux road is active. */
export function createVentouxWorldScene({renderer,offset,base}){
  let scene=null,loading=null,edges=null,primeRoute=null,primed=false,active=false,failed=false;
  function load(){
    if(loading||failed)return;
    loading=Promise.all([
      fetch(new URL('compiled/compiled.json',base)).then(r=>{if(!r.ok)throw Error('Hoogteprofiel ontbreekt');return r.json();}),
      fetch(new URL('roadside.json',base)).then(r=>{if(!r.ok)throw Error('Wegwanden ontbreken');return r.json();}),
      fetch(new URL('canopy.json',base)).then(r=>{if(!r.ok)throw Error('Vegetatiehoogtes ontbreken');return r.json();})
        .catch(error=>{console.warn('Mont Ventoux gebruikt geschatte vegetatie:',error);return null;}),
      import('./ride-scene.mjs')
    ]).then(([data,roadside,canopy,module])=>{
      validateCompiled(data);data.roadside=roadside;data.canopy=canopy;
      edges=new Map(data.edges.map(edge=>[edge.id,edge]));
      const start=data.edges.find(e=>e.from===data.anchors.bedoin&&e.allowedDirections.forward)||
        data.edges.find(e=>e.to===data.anchors.bedoin&&e.allowedDirections.reverse);
      if(start)primeRoute={lengthMeters:start.lengthMeters,legs:[{edge:start,reverse:start.to===data.anchors.bedoin,start:0}]};
      scene=module.createRideScene(renderer.domElement,data,new URL('compiled/',base),base,{renderer});
    }).catch(error=>{failed=true;console.error('Mont Ventoux 3D:',error);});
  }
  return {
    // Reuse the frame loader while the host prepares a selected Ventoux route.
    preload(){load();},
    frame(state,camera,bike,lighting,wind,graph,placement=null){
      let presented=false;
      try{
      if(!state?.segmentId?.startsWith('ventoux-road-')&&!state?.segmentId?.startsWith('ventoux-stage-')){
        if(active){scene?.suspend();active=false;primed=false;}
        if(state?.segmentId==='ventoux-world-approach'){
          if(!scene)load();
          else if(!primed&&primeRoute){scene.seek(primeRoute,0);primed=true;}
        }
        return false;
      }
      if(!scene){load();return false;}
      const slice=state.segmentId.startsWith('ventoux-stage-')?graph?.segments.find(e=>e.id===state.segmentId):null;
      const edge=edges.get(slice?.sourceEdgeId??state.segmentId);
      if(!edge)return false;
      const reverse=slice?state.fromNodeId!==slice.from:state.fromNodeId!=='ventoux-node-'+edge.from;
      const distance=slice?slice.sourceFrom+(reverse?slice.lengthMeters-state.segmentProgressMeters:state.segmentProgressMeters):
        (reverse?edge.lengthMeters-state.segmentProgressMeters:state.segmentProgressMeters);
      const route={lengthMeters:edge.lengthMeters,legs:[{edge,reverse,start:0}]};
      if(!active){scene.show();active=true;}
      scene.setWind(wind?.bearing??0,wind?.speed??0);
      scene.seek(route,reverse?edge.lengthMeters-distance:distance);
      if(!scene.ready())return false;
      presented=scene.renderExternal(camera,bike,offset,lighting,placement)===true;return presented;
      }finally{if(!presented)scene?.releaseWeatherPresentation(lighting?.weatherPresentation);}
    },
    status(){return failed?'error':scene?'ready':loading?'loading':'idle';}
  };
}
