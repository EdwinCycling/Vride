import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const [before,after]=process.argv.slice(2);
if(!before||!after)throw Error('Usage: node tools/compare-herriot-bridge-native.mjs BASELINE_DIR CANDIDATE_DIR');
const tolerance=.00005,diff=(a,b,label)=>{
 if(a===null||b===null){assert.equal(a,b,label);return}
 if(typeof a==='number'&&typeof b==='number'){assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tolerance,label+': '+a+' vs '+b);return}
 if(Array.isArray(a)&&Array.isArray(b)){assert.equal(a.length,b.length,label);a.forEach((v,i)=>diff(v,b[i],label+'['+i+']'));return}
 if(a&&b&&typeof a==='object'&&typeof b==='object'){assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),label);for(const k of Object.keys(a))diff(a[k],b[k],label+'.'+k);return}
 assert.equal(a,b,label);
};
for(const direction of ['forward','reverse']){
 const read=dir=>JSON.parse(fs.readFileSync(path.join(dir,'bridge-'+direction+'.json'),'utf8'));
 const a=read(before),b=read(after);
 assert.equal(a.mode,'baseline');assert.equal(b.mode,'candidate');
 for(const d of [a,b]){assert.ok(d.completed&&d.probe&&!d.renderer.lost&&d.probe.rows.length===375);assert.ok(d.checkpoints.length===10);}
 diff(a.site,b.site,direction+' source site');
 diff(a.probe.item,b.probe.item,direction+' owner');
 diff(a.probe.transform,b.probe.transform,direction+' transform');
 // Beveled coping can shrink the rotated world AABB slightly; never expand it.
 for(let k=0;k<3;k++){assert.ok(b.probe.bounds.min[k]>=a.probe.bounds.min[k]-.001);assert.ok(b.probe.bounds.max[k]<=a.probe.bounds.max[k]+.001);assert.ok(Math.abs(a.probe.bounds.min[k]-b.probe.bounds.min[k])<.025);assert.ok(Math.abs(a.probe.bounds.max[k]-b.probe.bounds.max[k])<.025);}
 let sampled=0,minGap=Infinity,maxGap=-Infinity;
 for(let i=0;i<a.probe.rows.length;i++){
   const old=a.probe.rows[i],next=b.probe.rows[i];
   diff(old,next,direction+' row '+i);
   assert.ok(next.grounded);
   for(const p of [next.center,next.front,next.rear]){
     assert.ok(Number.isFinite(p.terrain)&&Number.isFinite(p.y));
     assert.ok(p.terrain-p.y<=.15,'terrain intrudes tyre '+direction+' '+i);
     if(p.ownerDeck!==null){minGap=Math.min(minGap,p.y-p.ownerDeck);maxGap=Math.max(maxGap,p.y-p.ownerDeck);sampled++;}
   }
   if(Math.abs(next.off)<9){assert.ok(next.center.ownerDeck!==null,'mount deck ray absent '+direction+' '+i);}
 }
 assert.ok(sampled>700,'not enough exact mounted deck intersections '+direction);
 const material=b.probe.meshes.find(m=>m.name==='bridge-masonry');
 assert.ok(material?.map?.loaded&&material.bump?.loaded&&material.map.width===512&&material.bump.width===512);
 console.log(JSON.stringify({direction,matchedRows:b.probe.rows.length,matchedContactPoints:b.probe.rows.length*3,deckIntersections:sampled,minDeckGap:minGap,maxDeckGap:maxGap,tolerance,heldVisualReview:true}));
}
