// Shared landmark models. Routes place these at their own surveyed coordinates.
export const landmarkModels=Object.freeze({
  tomSimpsonMemorial:Object.freeze({
    name:'Tom Simpson memorial',
    source:'assets/landscape-road-landmarks.mjs',
    factory:'createTomSimpsonMemorial',
    placement:'OSM node 1334315594, Lambert-93; ground-anchored steps',
    description:'Granite stele, engraved portrait and inscription, plinth and hillside steps'
  }),
  ventouxSummitSign:Object.freeze({
    name:'Sommet du Ventoux',
    source:'assets/landscape-road-landmarks.mjs',
    factory:'createVentouxSummitSign',
    placement:'Approximate roadside position at the summit',
    description:'Dark summit sign with the 1909 m inscription'
  }),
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
