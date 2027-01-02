const fs=require('node:fs'),path=require('node:path');
const matrixFiles=[
 'NOTICE.html','catalogue.mjs','descents.json','designed-bridges.mjs','itineraries.mjs',
 'matrix.json','model-adapter.mjs','ride-route.mjs','shared-roads.json','world.mjs',
 ...['buildings.json','cafes.json','fences.json','manifest.json','side-roads.json','terrain.bin.gz','vineyards.json'].map(n=>'scene/'+n)
];
const sharedFiles=[
 'landscape-world.mjs','limburg-kit.mjs','model.mjs','monument-placements.mjs',
 'preview-cafes.mjs','preview-geometry.mjs','preview-masonry.mjs','preview-model.mjs',
 'preview-monuments.mjs','preview-placement.mjs','preview-sky.mjs','preview-tree-assets.mjs',
 'preview-vine-assets.mjs','preview-vineyard.mjs','road-surfaces.mjs','shadow-cadence.mjs','terrain-refinement.mjs'
];
const allowed=new Set([
 ...matrixFiles.map(n=>'assets/limburg-matrix/'+n),
 ...sharedFiles.map(n=>'assets/limburg-ride/'+n)
]);
const relative=(root,p)=>path.relative(root,p).split(path.sep).join('/');
function permits(root,p){
 const rel=relative(root,p);
 return rel==='assets/limburg-matrix'||rel==='assets/limburg-matrix/scene'||
  rel==='assets/limburg-ride'||allowed.has(rel);
}
function writePublicData(root,dest){
 const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const write=(p,v)=>fs.writeFileSync(path.join(dest,p),JSON.stringify(v));
 const m=read('assets/limburg-matrix/matrix.json');
 const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
 write('assets/limburg-matrix/matrix.json',{
  ...pick(m,['schema','name','projection','sourceOrigin','distanceMeters']),
  columns:m.columns.slice(0,4),points:m.points.map(p=>p.slice(0,4)),
  transforms:m.transforms.map(t=>pick(t,['start','end','status'])),
  climbs:m.climbs.map(c=>pick(c,['id','name','streets','start','end','rise','lengthMeters','ascentMeters','category','categoryStatus','averageGrade']))
 });
 const s=read('assets/limburg-matrix/scene/manifest.json');
 write('assets/limburg-matrix/scene/manifest.json',pick(s,['schema','tileSize','step','tiles','streets','sources']));
 const r=read('assets/limburg-matrix/shared-roads.json');
 write('assets/limburg-matrix/shared-roads.json',pick(r,['schema','windows']));
}
module.exports={allowed,permits,writePublicData};
