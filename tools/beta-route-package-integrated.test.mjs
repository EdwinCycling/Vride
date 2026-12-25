import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {BETA_PACKAGES,validateBetaPackage,betaRouteGroups} from '../assets/beta-route-preview.mjs';
const root=fileURLToPath(new URL('../assets/beta-route-packages/',import.meta.url));
test('all three portable public source packages preserve exact bytes, named routes and visual-only gates',()=>{
 const rows=[],sizes=[];for(const id of BETA_PACKAGES){const dir=root+id+'/',raw=JSON.parse(fs.readFileSync(dir+'manifest.json','utf8')),v=validateBetaPackage(raw,id);rows.push(...v.routes);const assets=new Map();for(const p of v.previews)for(const a of p.assets)assets.set(a.url,a);if(raw.sourceOfferArtifact)assets.set(raw.sourceOfferArtifact.url,raw.sourceOfferArtifact);for(const a of assets.values()){const data=fs.readFileSync(dir+a.url);assert.equal(data.byteLength,a.byteLength);assert.equal(createHash('sha256').update(data).digest('hex'),a.sha256);}sizes.push([id,v.routes.length,v.previews.length]);assert.equal(v.routes.filter(r=>r.recommended&&r.betaKind==='full').length,2);assert.ok(v.routes.every(r=>r.startable===false&&r.estimatedSeconds===null&&r.ascentMeters===null&&r.maxGrade===null));}
 assert.deepEqual(sizes,[['coast',6,5],['sellaronda',10,10],['france',14,8]]);assert.equal(rows.length,30);assert.equal(new Set(rows.map(r=>r.id)).size,30);assert.deepEqual(betaRouteGroups(rows).map(g=>[g.key,g.rows.length]),[['recommended',6],['segments',22],['combinations',2]]);
 for(const prefix of ['beta-coast-','beta-sellaronda-','beta-marmotte-'])assert.ok(rows.some(r=>r.id.startsWith(prefix)&&r.recommended&&r.betaPreviews.length),prefix);
});

test('both Sellaronda landscape cameras follow the source stations through bends without leaving the ground trace',async()=>{
 const {landscapeView}=await import('../assets/beta-route-packages/sellaronda/bz-scenery.mjs');
 for(const region of ['east','west']){
  const points=JSON.parse(fs.readFileSync(root+'sellaronda/bz-'+region+'-detail.json','utf8')).cameraGroundContext;
  for(const reverse of [false,true])for(const low of [false,true])for(let i=0;i<points.length;i++){
   const {p,eye,target}=landscapeView(points,i,reverse,low);
   assert.equal(p,points[reverse?points.length-1-i:i]);
   assert.equal(eye[0],p[1]);assert.equal(eye[2],p[3]);
   assert.ok(eye[1]>=p[2]+13 && target.every(Number.isFinite));
   assert.ok(Math.hypot(target[0]-eye[0],target[2]-eye[2])>50);
  }
 }
});
