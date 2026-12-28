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
    frame(state,camera,bike,lighting,wind){
      if(!state?.segmentId?.startsWith('ventoux-road-')){
        if(active){scene?.suspend();active=false;primed=false;}
        if(state?.segmentId==='ventoux-world-approach'){
          if(!scene)load();
          else if(!primed&&primeRoute){scene.seek(primeRoute,0);primed=true;}
        }
        return false;
      }
      if(!scene){load();return false;}
      const edge=edges.get(state.segmentId);
      if(!edge)return false;
      const reverse=state.fromNodeId!=='ventoux-node-'+edge.from;
      const route={lengthMeters:edge.lengthMeters,legs:[{edge,reverse,start:0}]};
      if(!active){scene.show();active=true;}
      scene.setWind(wind?.bearing??0,wind?.speed??0);
      scene.seek(route,state.segmentProgressMeters);
      if(!scene.ready())return false;
      scene.renderExternal(camera,bike,offset,lighting);return true;
    },
    status(){return failed?'error':scene?'ready':loading?'loading':'idle';}
  };
}
