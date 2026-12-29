// Shared Vride landscape assets. Model coordinates use metres and Y up.
import {MODEL_REVISIONS} from './model-revisions.mjs';
export const LANDSCAPE_OBJECTS=Object.freeze({
  'alpine-rhb-locomotive':Object.freeze({type:'model',file:'models/alpine-rhb-locomotive.glb',source:'tools/landscape-objects/albula-assets.blend',collection:'Albula locomotive',lengthMeters:16}),
  'alpine-rhb-coach':Object.freeze({type:'model',file:'models/alpine-rhb-coach.glb',source:'tools/landscape-objects/albula-assets.blend',collection:'Albula rijtuig',lengthMeters:17.2}),
  'engadine-house':Object.freeze({type:'model',file:'models/engadine-house.glb',source:'tools/landscape-objects/albula-assets.blend',collection:'Engadiner huis'}),
  'alpine-church':Object.freeze({type:'model',file:'models/alpine-church.glb',source:'tools/landscape-objects/albula-assets.blend',collection:'Alpine kerk'}),
  'railway-infrastructure':Object.freeze({type:'factory',module:'railway-kit.mjs',export:'createRailwayKit',parts:['rail','sleeper','ballast','mast','arm','wire','bridge-deck','bridge-arch','bridge-pier']}),
  'railway-tunnel':Object.freeze({type:'factory',module:'railway-tunnel.mjs',export:'createRailwayTunnelKit'}),
  'train-cab':Object.freeze({type:'factory',module:'train-cab.mjs',export:'createTrainCab'}),
  'stone-building-foundation':Object.freeze({type:'factory',module:'building-kit.mjs',export:'createBuildingFoundation'}),
  'lake-and-stream-surfaces':Object.freeze({type:'factory',module:'water-surfaces.mjs',export:'createWaterSurfaces'})
});
export function createLandscapeObjectLibrary(loader){
  const templates=new Map();
  function load(id){
    const object=LANDSCAPE_OBJECTS[id];
    if(!object||object.type!=='model')return Promise.reject(Error('Onbekend landschapsmodel '+id));
    if(!templates.has(id)){
      const url=new URL(object.file,import.meta.url);
      url.searchParams.set('v',MODEL_REVISIONS[id]);
      const promise=loader.loadAsync(url.href)
        .then(gltf=>gltf.scene).catch(error=>{templates.delete(id);throw error;});
      templates.set(id,promise);
    }
    return templates.get(id);
  }
  return {load,async instantiate(id){return (await load(id)).clone(true);}};
}
