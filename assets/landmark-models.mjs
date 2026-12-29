// Shared landmark models. Routes place these at their own surveyed coordinates.
export const landmarkModels=Object.freeze({
  ventouxTdfTower:Object.freeze({
    name:'Mont Ventoux TDF-zendmast',
    url:new URL('./ventoux-runtime/models/ventoux-tdf-tower.glb',import.meta.url).href,
    source:'tools/ventoux/build_landmark.py',
    editableSource:'assets/ventoux-study/models/ventoux-tdf-tower.blend',
    heightMeters:69,
    placement:'OSM footprint; local origin at the base',
    description:'Concrete tower, aviation-coloured aerial housing and weather instruments'
  })
});
