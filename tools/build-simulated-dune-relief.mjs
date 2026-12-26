// Derive a compact, dimensionless illustrative dune surface shape from the
// existing held public visual terrain. Source absolute heights are not exported.
import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const folder=new URL('../assets/beta-route-packages/coast/',import.meta.url),file='coast-northbound-36894.json';
const [raw,offer,manifestRaw]=await Promise.all([file,'source-attribution.json','manifest.json'].map(f=>readFile(new URL(f,folder))));
const sha=b=>createHash('sha256').update(b).digest('hex'),manifest=JSON.parse(manifestRaw),approved=manifest.previews.find(p=>p.id==='coast-northbound-36894');
if(approved.label!=='Noordelijk duingebied'||approved.assets.find(a=>a.url===file)?.sha256!==sha(raw)||manifest.sourceOfferArtifact.sha256!==sha(offer))throw Error('Dune source integrity');
const p=JSON.parse(raw);const bins=new Map(),cell=5;for(const m of p.meshes.filter(m=>m.kind==='terrain')){const b=Buffer.from(m.positionF32,'base64'),v=new Float32Array(b.buffer,b.byteOffset,b.byteLength/4),ib=Buffer.from(m.indicesU32,'base64'),ix=new Uint32Array(ib.buffer,ib.byteOffset,ib.byteLength/4);for(let i=0;i<ix.length;i+=3){const q=Array.from(ix.slice(i,i+3),j=>[v[j*3],v[j*3+1],v[j*3+2]]);for(let z=Math.floor(Math.min(...q.map(a=>a[2]))/cell);z<=Math.floor(Math.max(...q.map(a=>a[2]))/cell);z++)for(let x=Math.floor(Math.min(...q.map(a=>a[0]))/cell);x<=Math.floor(Math.max(...q.map(a=>a[0]))/cell);x++){const key=x+':'+z;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(q)}}}
function h(x,z){const hits=[];for(const [a,b,c] of bins.get(Math.floor(x/cell)+':'+Math.floor(z/cell))||[]){const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-9)continue;const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d,w=1-u-v;if(Math.min(u,v,w)>=-1e-6)hits.push(u*a[1]+v*b[1]+w*c[1]);}return hits.length?Math.max(...hits):null;}

if(p.trainerEligible||p.saveRide||p.worldConnection||p.fullRoute)throw Error('Expected held preview');
const step=3,r=90,width=r*2/step+1,shape=[];let valid=0;
for(let j=0;j<width;j++)for(let i=0;i<width;i++){const x=i*step-r,z=j*step-r,y=Math.hypot(x,z)<=r?h(x,z):null;if(y!==null)valid++;shape.push(y===null?-1:Math.round(Math.max(0,Math.min(1,(y-.7)/5.3))*100));}
const data={schema:'vride.dune-normalized-shape.v1',source:'beta-route-packages/coast/'+file,sourceSha256:sha(raw),sourceOfferSha256:sha(offer),sourceHeld:true,authoritativeHeights:false,sourceAttribution:'Actueel Hoogtebestand Nederland (AHN6, 2026) CC BY 4.0; held visual preview adaptation; dimensionless dune-shape derivative only',radius:r,step,width,valid,shape};
const content='// Derived illustrative dimensionless dune shape; no original heights.\nexport const DUNE_RELIEF_SOURCE='+JSON.stringify(data)+';\n',dest=new URL('../assets/simulated-dune-relief-source.mjs',import.meta.url);
if(process.argv.includes('--check')){if((await readFile(dest,'utf8')).replace(/\r\n/g,'\n')!==content)throw Error('Stale dune relief source');}else await writeFile(dest,content);console.log({valid,bytes:Buffer.byteLength(content)});
