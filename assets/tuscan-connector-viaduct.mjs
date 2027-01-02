// Two authored, grade-separated crossings of the synthetic Tuscan gateways.
// A concrete viaduct carries the real upper pavement; it never creates another
// ride surface or changes profile/route geometry. No pier may enter any road.
const ORIGINAL_CROSSINGS=[{upper:'border-start-to-pienza-low',lower:'border-finish-to-pienza-low',range:[12440,12980]},{upper:'border-start-to-pienza-low',lower:'border-finish-to-pienza-low',range:[12990,13235]}];
// The current authored Pienza loop crosses the separately existing high gateway
// at 7167m; the base road is 86m lower. Only this verified upper/lower pair is
// permitted, and never an arbitrary bridge on a recorded alignment.
export const PIENZA_CLOSE_CROSSINGS=[{upper:'pienza-close',lower:'bay-to-pienza-high',range:[7100,7240]},{upper:'pienza-close',lower:'bay-to-pienza-high',range:[8710,8820]}];
export const PIENZA_CLOSE_CROSSING=PIENZA_CLOSE_CROSSINGS[0];
// The unmodified recorded Borderlands source crosses itself at a genuine
// twelve-metre grade separation. Preserve both road heights.
export const BORDERLANDS_SOURCE_CROSSING={upper:'tuesday-border-route',lower:'tuesday-border-route',range:[15775,15850],lowerRange:[16350,16410]};
// Native ray evidence: virtual upper Bay gateway at2050.976m crosses
// virtual Coast-to-Alpine at2109.424m, 34.55m grade separation. The
// exposed trench extends from about1980ÔÇô2200m. Carry the upper pavement
// with piers outside every lower road; this is fictional infrastructure.
export const BAY_COAST_VIADUCT={upper:'bay-to-pienza-high',lower:'coast-to-track',range:[1980,2200],lowerRange:[2060,2160]};
// Native Coast gateway over measured Leuven: grade separations 43.03m and 36.56m.
// Preserve both source lower roads and both virtual upper profiles. Actual native
// ray audit found dry trenches up to77.81m and51.38m at the crossing centers.
export const COAST_LEUVEN_VIADUCTS=[{certificationId:'coast-leuven-1',upper:'coast-to-track',lower:'leuven-city-route',range:[8080,8340],lowerRange:[11300,11410]},{certificationId:'coast-leuven-2',upper:'coast-to-track',lower:'leuven-city-route',range:[8590,8780],lowerRange:[10720,10830]}];
// Native dry Bay gateway crosses East Coast at 716.285m / 651.829m.
// The two routes run obliquely for 112m, so ordinary center piers cannot
// safely fit. Only these proven approximate portal stations may add side feet.
export const BAY_EAST_COAST_VIADUCT={certificationId:'bay-east-coast',upper:'bay-to-pienza-high',lower:'coast-east',range:[120,950],lowerRange:[600,710],portalStations:[675,716.7,749.7]};
// The fictional Borderlands closure crosses the measured source at3628.83m.
// A short 0.6m slab leaves unchanged minimum4.2m clearance; stop before
// the same-level shared junction at3639m. The measured source is never altered.
export const BORDERLANDS_CLOSURE_CROSSING={certificationId:'borderlands-closure',upper:'tuesday-border-close',lower:'tuesday-border-route',range:[3590,3635],lowerRange:[17510,17620],deckDepth:.6};
const clamp=v=>Math.max(0,Math.min(1,v));
function distanceTo(a,b,x,z){const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1));return {distance:Math.hypot(x-a.x-t*dx,z-a.z-t*dz),y:a.y+(b.y-a.y)*t};}
const o=(p,d,a=0)=>({x:p.x-p.tz*d+p.tx*a,z:p.z+p.tx*d+p.tz*a});
const coords=(p,y)=>[p.x,y,p.z];
const face=(vertices,a,b,c,d)=>vertices.push(...a,...b,...c,...a,...c,...d);
function solid(vertices,rows,left,right,top,bottom){
 const edge=p=>[left,right].map(d=>{const q=o(p,d);return [coords(q,top(p,q)),coords(q,bottom(p,q))];});
 for(let i=1;i<rows.length;i++){const a=edge(rows[i-1]),b=edge(rows[i]);face(vertices,a[0][0],a[1][0],b[1][0],b[0][0]);face(vertices,a[1][1],a[0][1],b[0][1],b[1][1]);face(vertices,a[0][1],a[0][0],b[0][0],b[0][1]);face(vertices,a[1][0],a[1][1],b[1][1],b[1][0]);if(i===1)face(vertices,a[0][0],a[0][1],a[1][1],a[1][0]);if(i===rows.length-1)face(vertices,b[1][0],b[1][1],b[0][1],b[0][0]);}
}
function nearRoad(index,p,radius,callback){for(const i of index.queryRect(p.x-radius,p.z-radius,p.x+radius,p.z+radius)){const a=index.points[i],b=index.points[i+1];const hit=distanceTo(a,b,p.x,p.z);if(hit.distance<radius&&callback(a,b,hit))return true;}return false;}
export function buildTuscanViaducts({samples,index,groundHeight,report=()=>{},additionalCrossings=[],portalFootAllowed=()=>false}){
 const result=[];
 for(const {upper:UPPER,lower:LOWER,range:[lo,hi],lowerRange=null,portalStations=[],deckDepth=.85,certificationId=null,strictFootGuard=null,throughGirder=false} of [...ORIGINAL_CROSSINGS,...additionalCrossings]){
  // This unpublished variant may be built only by the specific measurement-
  // gated diagnostic. No production certificate currently opts in.
  if(throughGirder&&(certificationId!=='pienza-ventoux-candidate' || UPPER!=='pienza-route'||LOWER!=='ventoux-world-approach'||lo!==4530||hi!==4590||deckDepth!==.35||lowerRange?.[0]!==10||lowerRange?.[1]!==110||portalStations.length||typeof strictFootGuard!=='function')){report({lo,hi,rejected:'unscoped through girder'});continue;}
  const upper=samples.filter(p=>p.segmentId===UPPER);
  const rows=upper.filter(p=>p.segmentProgressMeters>=lo&&p.segmentProgressMeters<=hi);if(rows.length<3)continue;
  let crossing=false,unsafe=false,headroom=Infinity;
  for(const p of rows)for(const d of [-3.85,0,3.85]){const q=o(p,d);nearRoad(index,q,4.2,(a,b,hit)=>{if(a.segmentId===UPPER&&(!lowerRange||a.segmentProgressMeters>=lo-16&&a.segmentProgressMeters<=hi+16))return false;const room=p.y-deckDepth-hit.y;if(a.segmentId===LOWER&&(!lowerRange||a.segmentProgressMeters>=lowerRange[0]&&a.segmentProgressMeters<=lowerRange[1]))crossing=true;if(room<4.2){unsafe=true;return true;}headroom=Math.min(headroom,room);return false;});}
  if(!crossing||unsafe||!Number.isFinite(headroom)){report({lo,hi,rejected:!crossing?"no lower overlap":"insufficient headroom",crossing,unsafe,headroom});continue;}
  const pierCenters=[],piers=[],deck=[],parapets=[];
  const pierSafe=p=>!nearRoad(index,p,8.2,(a,b,hit)=>a.segmentId!==UPPER||Math.abs(a.segmentProgressMeters-p.segmentProgressMeters)>16);
  const portalPlans=new Map(),portalBents=[];
  // Use only certified actual geometric crossing stations. A transverse cap
  // must clear every foreign road along its entire footprint by the same 4.2m
  // threshold. Both off-center feet are checked at their full plan footprint.
  for(const station of portalStations){
   const p=rows.reduce((best,q)=>Math.abs(q.segmentProgressMeters-station)<Math.abs(best.segmentProgressMeters-station)?q:best,rows[0]);
   if(Math.abs(p.segmentProgressMeters-station)>3.5||pierSafe(p))continue;
   const foot=sign=>{for(let m=7;m<=20;m++){const d=sign*m,q={...p,...o(p,d)};
    if(!pierSafe(q)||p.y-deckDepth-1.1-groundHeight(q.x,q.z)<1.6)continue;
    if(![-2.25,2.25].every(w=>[-1.05,1.05].every(a=>{const f=o(q,w,a);return portalFootAllowed(f.x,f.z);}))||!portalFootAllowed(q.x,q.z))continue;
    return d;
   }};
   const left=foot(-1),right=foot(1);if(left===undefined||right===undefined)continue;
   let capHeadroom=Infinity,capUnsafe=false;
   for(let d=left-2.25;d<=right+2.251;d+=.5)for(const a of [-1.05,0,1.05]){const q=o(p,d,a);nearRoad(index,q,4.2,(r,b,hit)=>{if(r.segmentId===UPPER&&Math.abs(r.segmentProgressMeters-p.segmentProgressMeters)<=16)return false;const room=p.y-deckDepth-1.1-hit.y;capHeadroom=Math.min(capHeadroom,room);if(room<4.2)capUnsafe=true;return capUnsafe;});}
   if(!capUnsafe&&Number.isFinite(capHeadroom))portalPlans.set(p,{left,right,capHeadroom});
  }
  const candidates=rows.slice(1,-1).filter(p=>portalPlans.has(p)||p.y-groundHeight(p.x,p.z)>=1.6&&pierSafe(p)&&(!throughGirder||strictFootGuard(p)));
  // Place supports at BOTH sides of every unavoidable clearance interval, then
  // space the ordinary approach piers. Greedy spacing from one end alone can
  // waste half a span at an oblique crossing although safe sites are available.
  const groups=[];for(const p of candidates){const prev=groups.at(-1)?.at(-1);if(!prev||p.segmentProgressMeters-prev.segmentProgressMeters>12)groups.push([p]);else groups.at(-1).push(p);}
  const selected=[];for(const group of groups){const chosen=[group[0]];for(const p of group.slice(1,-1))if(p.segmentProgressMeters-chosen.at(-1).segmentProgressMeters>=28)chosen.push(p);const last=group.at(-1);if(last!==chosen.at(-1)){if(chosen.length>1&&last.segmentProgressMeters-chosen.at(-1).segmentProgressMeters<14)chosen.pop();chosen.push(last);}selected.push(...chosen);}
  for(const p of selected){
   const portal=portalPlans.get(p),rr=[{...p,...o(p,0,-1.05)},{...p,...o(p,0,1.05)}];
   const column=(d,drop)=>{const center=o(p,d),base=rr.map(q=>({...q,...o(q,d)})),bottom=Math.min(...base.flatMap(q=>[-2.25,2.25].map(w=>{const f=o(q,w);return groundHeight(f.x,f.z);}))) -.35;
    solid(piers,base,-2.25,2.25,q=>q.y-deckDepth+.06-drop,()=>bottom);pierCenters.push({x:center.x,z:center.z,station:p.segmentProgressMeters,top:p.y-deckDepth+.06-drop,bottom,...(portal?{portal:true,footOffset:d}:{})});};
   if(portal){solid(piers,rr,portal.left-2.25,portal.right+2.25,q=>q.y-deckDepth+.06,q=>q.y-deckDepth-1.1);column(portal.left,1.04);column(portal.right,1.04);portalBents.push({station:p.segmentProgressMeters,...portal});}else column(0,0);
  }
  const endpoints=[rows[0].segmentProgressMeters,...pierCenters.map(p=>p.station),rows.at(-1).segmentProgressMeters];const maxUnsupportedSpan=Math.max(...endpoints.slice(1).map((s,i)=>s-endpoints[i]));
  if(!pierCenters.length||maxUnsupportedSpan>(throughGirder?28:60)){report({lo,hi,rejected:"pier span",maxUnsupportedSpan,piers:pierCenters.length});continue;}
  solid(deck,rows,-3.85,3.85,p=>p.y+.04,p=>p.y-deckDepth);
  if(throughGirder){
   // The entire .30m wide edge beam is ABOVE the shallow deck; no lower cap
   // or girder reducing the 4.2m opening. Inner face at 3.55m remains outside
   // the exact 7m road ribbon. Reuse shared parapet material and solid builder.
   solid(parapets,rows,-3.85,-3.55,p=>p.y+1.45,p=>p.y-.03);
   solid(parapets,rows,3.55,3.85,p=>p.y+1.45,p=>p.y-.03);
  }else for(const side of [-1,1])solid(parapets,rows,side*3.72-.10,side*3.72+.10,p=>p.y+.90,p=>p.y-.03);
  report({lo,hi,accepted:true,headroom,maxUnsupportedSpan,piers:pierCenters.length});result.push({segmentId:UPPER,certificationId,from:endpoints[0],to:endpoints.at(-1),deck,piers,parapets,pierCenters,maxUnsupportedSpan,headroom,portalBents,deckDepth,...(throughGirder?{throughGirder:true}: {})});
 }
 return result;
}
