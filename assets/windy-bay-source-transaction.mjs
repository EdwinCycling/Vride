// Private QA-only transaction for the expanded native Windy/Bay witness.
// This module is deliberately not imported by the public ride, graph or SW.
import {WINDY_BAY_REVISION,windyBayArc} from './windy-bay-authored-owner.mjs?v=1';
const fail=m=>{throw Error(`Windy Bay source transaction: ${m}`);};
const valid=t=>Array.isArray(t)&&t.length===3&&t.every(v=>v.length===3&&v.every(Number.isFinite));
const positionKey=v=>v.map(Math.fround).join(',');
const xz=v=>`${Math.fround(v[0])},${Math.fround(v[2])}`;
const edge=(a,b,key=xz)=>[key(a),key(b)].sort().join('|');
const faceKey=t=>JSON.stringify([t.name,t.parent??'',t.vertices]);
const gid=(id,face)=>`${id}:${face}`;
const area=t=>(t[1][0]-t[0][0])*(t[2][2]-t[0][2])-(t[1][2]-t[0][2])*(t[2][0]-t[0][0]);
const bary=(p,t)=>{const [a,b,c]=t,d=area(t),u=((p[0]-a[0])*(c[2]-a[2])-(p[2]-a[2])*(c[0]-a[0]))/d,v=((b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]))/d;return[1-u-v,u,v];};
const interpolate=(p,t)=>Object.fromEntries(Object.entries(t.attrs).map(([k,a])=>{const w=bary(p,t.vertices);return[k,a[0].map((_,j)=>Math.fround(w.reduce((s,v,i)=>s+v*a[i][j],0)))];}));
const normal=t=>{const a=t[1].map((v,i)=>v-t[0][i]),b=t[2].map((v,i)=>v-t[0][i]),n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],l=Math.hypot(...n);if(!l)fail('degenerate wall');return n.map(v=>Math.fround(v/l));};
function orient(v,sign){v=v.map(p=>p.map(Math.fround));if(!valid(v)||!area(v))fail('noncanonical planar face');return area(v)*sign<0?[v[0],v[2],v[1]]:v;}
function counts(tris,key=xz){const m=new Map();for(const t of tris)for(let i=0;i<3;i++){const k=edge(t[i],t[(i+1)%3],key);m.set(k,(m.get(k)??0)+1);}return m;}
function makeRecord(source,vertices,{flat=false,wall=false,sourceAt}={}){const attrs=Object.fromEntries(Object.keys(source.attrs).map(k=>[k,[]]));const n=wall?normal(vertices):flat?[0,1,0]:null;for(const p of vertices){const a=interpolate(p,sourceAt?.(p)??source);for(const k of Object.keys(attrs)){if(!a[k])fail(`missing live attribute ${k}`);attrs[k].push(k==='normal'&&n?n:a[k]);}}return{ownerKey:source.ownerKey,vertices,attrs};}
/** Source faces include *all* live attributes; exact witness attributes are a
 * strict subset (uv1/snow/dressing are recomputed by source barycentrics).
 * Matching ignores transient mesh IDs but requires exact ordered vertices and
 * every immutable witnessed attribute, plus owner name and parent. */
export function prepareWindyBaySourceTransaction({qa=false,manifest,sourceFaces}){
 if(qa!==true)fail('private QA gate required');const m=manifest;const graphRevision=m?.graphRevision??'legacy',sourceCommit=graphRevision==='legacy'?'726a0e56a99729df8bbc19bf5ae5fde36d00983f':graphRevision==='hill-gate-roundabout-r1'?'ea33de12c927f4f63a5a3bd8d1a41caa58e2f310':null;if(m?.schema!=='windy-bay-source-transaction-v1'||m.revision!==WINDY_BAY_REVISION||!sourceCommit||m.sourceCommit!==sourceCommit||graphRevision!=='legacy'&&!Array.isArray(m.roadContext))fail('wrong source witness');
 const stats=m.metrics??{},arc=windyBayArc();if(Math.abs(stats.physicalArcMeters-arc.length)>1e-7||Math.abs(stats.distanceDeltaMeters-(arc.length-30))>1e-7||stats.newOverlapArea!==0||stats.outerOverlapArea!==0||stats.supportOutsidePavedUncovered!==0||stats.wallSupportMiss!==0||stats.maxWallToeAbove>1e-6)fail('unproved topology/contact');
 const index=new Map();for(const f of sourceFaces){const k=faceKey(f);if(!index.has(k))index.set(k,[]);index.get(k).push(f);}
 const selected=new Map(),removed=new Map();for(const w of [...m.roadRemoved,...m.supportRemoved]){const matches=(index.get(faceKey(w))??[]).filter(f=>Object.entries(w.attrs).every(([k,v])=>JSON.stringify(f.attrs[k])===JSON.stringify(v)));if(matches.length!==1)fail(`missing or ambiguous exact source ${w.sourceId}:${w.sourceFace}`);const f=matches[0],key=gid(w.sourceId,w.sourceFace);if(selected.has(key)||removed.has(f))fail('duplicate source witness');selected.set(key,f);removed.set(f,key);}
 if(m.roadRemoved.length!==stats.roadSourceFaces||m.supportRemoved.length!==stats.supportSourceFaces)fail('incomplete witness');
 const context=[];if(m.roadContext){if(m.roadContext.length!==stats.roadContextFaces)fail('incomplete read-only road context');for(const w of m.roadContext){const matches=(index.get(faceKey(w))??[]).filter(f=>Object.entries(w.attrs).every(([k,v])=>JSON.stringify(f.attrs[k])===JSON.stringify(v)));if(matches.length!==1||removed.has(matches[0])||context.includes(matches[0]))fail('missing, duplicate or changed read-only road context');context.push(matches[0]);}}
 const replacements=[],road=[],support=[];for(const [list,dest] of [[m.roadReplacements,road],[m.supportReplacements,support]])for(const r of list){const f=selected.get(gid(r.sourceId,r.sourceFace));if(!f)fail('replacement lacks original source');const v=orient(r.vertices,Math.sign(area(f.vertices)));const q=makeRecord(f,v);replacements.push(q);dest.push(v);}
 const junction=[...selected.values()].find(f=>f.name==='World road junction');const earth=[...selected.values()].find(f=>f.name.includes('windy-canyon'));if(!junction||!earth)fail('owner material witness absent');
 const earthSources=m.supportRemoved.map(w=>selected.get(gid(w.sourceId,w.sourceFace)));
 const sourceAt=p=>{const items=earthSources.map(f=>({f,w:bary(p,f.vertices)}));let candidates=items.filter(o=>o.w.every(v=>v>=-1e-7));if(!candidates.length)fail('new support vertex outside native source');return candidates.sort((a,b)=>b.w.reduce((s,v,i)=>s+v*b.f.vertices[i][1],0)-a.w.reduce((s,v,i)=>s+v*a.f.vertices[i][1],0))[0].f;};
 const cap=m.capTriangles.map(t=>orient(t,-1)),oldEdges=counts(road),capEdges=counts(cap),old3D=counts(road,positionKey),supportEdges=counts(support,positionKey);let shared=0,exposed=0;
 for(const [k,n] of capEdges){if(n===2)continue;if(n!==1)fail('duplicate cap edge');if(oldEdges.has(k))shared++;else exposed++;}
 for(const t of cap)for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3],k=edge(a,b);if(capEdges.get(k)===1&&oldEdges.has(k)&&!old3D.has(edge(a,b,positionKey)))fail('noncoincident pavement seam height');}
 if(shared!==stats.sharedPavementEdges||exposed!==stats.capBoundaryEdges||m.walls.length!==2*exposed)fail('canonical rim mismatch');
 const topWallEdges=new Set(),bottomWallEdges=new Set();for(const t0 of m.walls){const t=t0.map(p=>p.map(Math.fround));if(!valid(t))fail('invalid wall');for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3];if(a[1]===Math.fround(.12)&&b[1]===Math.fround(.12))topWallEdges.add(edge(a,b));else if(a[1]!==Math.fround(.12)&&b[1]!==Math.fround(.12))bottomWallEdges.add(edge(a,b,positionKey));}}
 if(topWallEdges.size!==exposed||bottomWallEdges.size!==exposed||[...topWallEdges].some(k=>capEdges.get(k)!==1||oldEdges.has(k))||[...bottomWallEdges].some(k=>!supportEdges.has(k)))fail('wall does not share exact cap/support edges');
 for(const t of cap){replacements.push(makeRecord(junction,t,{flat:true}));const floor=t.map(p=>[p[0],Math.fround(.015),p[2]]);replacements.push(makeRecord(earth,floor,{flat:true,sourceAt}));}
 // Witness rim is clockwise; reverse its wall triangles for outward faces.
 for(const t of m.walls)replacements.push(makeRecord(earth,[t[0],t[2],t[1]].map(p=>p.map(Math.fround)),{wall:true,sourceAt}));
 // All unrelated faces are the original object references, not modified copies.
 const untouched=sourceFaces.filter(f=>!removed.has(f));return{revision:m.revision,graphRevision,sourceCommit,deltaMeters:arc.length-30,removed:[...removed.keys()],untouched,replacements,contextOwners:[...new Set(context.map(f=>f.ownerKey))],physicalRoad:{contextVerified:Array.isArray(m.roadContext)&&context.length===stats.roadContextFaces,triangles:[...road,...cap,...context.map(f=>f.vertices)]},stats:{shared,exposed,removed:removed.size,replacementCount:replacements.length,untouched:untouched.length}};
}
/** Actual Three.js private QA adapter: stage every replacement geometry before
 * mutating owners. Original material/mesh/children, all live attributes and
 * untouched face data are retained. The caller must pass the locally mounted
 * source meshes and keep streaming fixed during this static QA transaction.
 * No public runtime or collision/profile integration is performed here. */
export function mountWindyBaySourceTransaction({qa=false,THREE,manifest,meshes}){
 if(qa!==true)fail('private QA gate required');const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],records=[],byOwner=new Map();
 const names=new Set([...manifest.roadRemoved,...manifest.supportRemoved,...manifest.roadContext??[]].map(w=>w.name));for(const mesh of meshes){if(!names.has(mesh.name))continue;const g=mesh.geometry;if(!g||g.groups.length||Array.isArray(mesh.material)||!mesh.matrixWorld.elements.every((v,i)=>v===identity[i]))fail('unsupported source mesh layout');const attrs=Object.entries(g.attributes).filter(([k])=>k!=='position');if(attrs.some(([,a])=>a.isInterleavedBufferAttribute||a.normalized||!(a.array instanceof Float32Array))||!(g.attributes.position.array instanceof Float32Array))fail('unsupported live attributes');const pos=g.attributes.position,ix=g.index?.array,n=ix?.length??pos.count;if(n%3)fail('nontriangle geometry');const faces=[];for(let i=0;i<n;i+=3){const ids=ix?[ix[i],ix[i+1],ix[i+2]]:[i,i+1,i+2],f={ownerKey:mesh,name:mesh.name,parent:mesh.parent?.name??'',vertices:ids.map(j=>[pos.getX(j),pos.getY(j),pos.getZ(j)]),attrs:Object.fromEntries(attrs.map(([k,a])=>[k,ids.map(j=>Array.from(a.array.subarray(j*a.itemSize,(j+1)*a.itemSize)))]))};faces.push(f);records.push(f);}byOwner.set(mesh,{g,faces,attrs});}
 const tx=prepareWindyBaySourceTransaction({qa,manifest,sourceFaces:records}),affected=new Set(tx.removed.map(f=>f.ownerKey)),keep=new Set(tx.untouched),staged=[];
 try{for(const mesh of affected){const {g,faces,attrs}=byOwner.get(mesh),out=[...faces.filter(f=>keep.has(f)),...tx.replacements.filter(f=>f.ownerKey===mesh)],ng=new THREE.BufferGeometry();ng.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(out.flatMap(f=>f.vertices.flat())),3));for(const [k,a] of attrs)ng.setAttribute(k,new THREE.BufferAttribute(Float32Array.from(out.flatMap(f=>f.attrs[k].flat())),a.itemSize));ng.computeBoundingBox();ng.computeBoundingSphere();staged.push({mesh,g,ng,parent:mesh.parent});}
 if(staged.some(s=>s.mesh.geometry!==s.g))fail('source geometry changed before atomic mount');for(const s of staged)s.mesh.geometry=s.ng;
 }catch(e){for(const s of staged){if(s.mesh.geometry===s.ng)s.mesh.geometry=s.g;s.ng.dispose();}throw e;}
 const contextOnly=tx.contextOwners.filter(mesh=>!affected.has(mesh)).map(mesh=>({mesh,g:mesh.geometry,parent:mesh.parent}));
 let active=true;return{...tx,meshCount:staged.length,isLive:()=>active&&staged.every(s=>s.mesh.geometry===s.ng&&s.mesh.parent===s.parent)&&contextOnly.every(s=>s.mesh.geometry===s.g&&s.mesh.parent===s.parent),restore(){if(!active)return;for(const s of staged){if(s.mesh.geometry!==s.ng)fail('source streamed during private QA');}for(const s of staged){s.mesh.geometry=s.g;s.ng.dispose();}active=false;}};
}
