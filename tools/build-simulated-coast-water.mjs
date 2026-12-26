// Compact adaptation of the reviewed public BGT-context water footprint only.
import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {SIMULATED_COAST_HARBOUR_SOURCE as harbour} from '../assets/simulated-coast-harbour-source.mjs';
const root=new URL('../assets/beta-route-packages/coast/',import.meta.url),file='coast-northbound-17157.json';
const [raw,offerRaw,manifestRaw]=await Promise.all([file,'source-attribution.json','manifest.json'].map(f=>readFile(new URL(f,root))));
const sha=b=>createHash('sha256').update(b).digest('hex'),preview=JSON.parse(raw),manifest=JSON.parse(manifestRaw),offer=JSON.parse(offerRaw);
const approved=manifest.previews.flatMap(p=>p.assets).find(a=>a.url===file);
if(approved.sha256!==sha(raw)||harbour.sourceSha256!==sha(raw)||manifest.sourceOfferArtifact.sha256!==sha(offerRaw)||harbour.sourceOfferSha256!==sha(offerRaw)||preview.trainerEligible||preview.saveRide||preview.worldConnection||preview.fullRoute)throw Error('Held public source integrity');
if(!offer.attributionAndOffer.includes('water levels are illustrative')||!offer.attributionAndOffer.includes('BGT) via PDOK — CC0 1.0'))throw Error('Missing water provenance');
const water=preview.meshes.filter(m=>m.kind==='water');if(water.length!==1)throw Error('Unexpected public water mesh');
const b=Buffer.from(water[0].positionF32,'base64'),v=new Float32Array(b.buffer,b.byteOffset,b.byteLength/4),ib=Buffer.from(water[0].indicesU32,'base64'),ix=new Uint32Array(ib.buffer,ib.byteOffset,ib.byteLength/4);
const pixels=Array.from({length:v.length/3},(_,i)=>[v[i*3],v[i*3+2]].map(n=>Math.round(n*100)/100));
const data={schema:'vride.simulated-coast-water-footprint.v1',source:'beta-route-packages/coast/'+file,sourceSha256:sha(raw),sourceOfferSha256:sha(offerRaw),sourceHeld:true,originRD:harbour.originRD,sourceAttribution:'Kadaster / BGT via PDOK (CC0 1.0); held public preview water context footprint, authored illustrative water level',sourceOffer:'https://www.pdok.nl/introductie/-/article/basisregistratie-grootschalige-topografie-bgt',vertices:pixels,triangles:[...ix]};
const content='// Bounded visual adaptation, XY only; source water height, roads and terrain are deliberately not imported.\nexport const SIMULATED_COAST_WATER_SOURCE='+JSON.stringify(data)+';\n';
const target=new URL('../assets/simulated-coast-water-source.mjs',import.meta.url);
if(process.argv.includes('--check')){if((await readFile(target,'utf8')).replace(/\r\n/g,'\n')!==content)throw Error('Stale coastal water footprint');}else await writeFile(target,content);
console.log({vertices:pixels.length,triangles:ix.length/3});
