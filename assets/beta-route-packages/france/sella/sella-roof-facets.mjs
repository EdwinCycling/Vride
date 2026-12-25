const EPS=1e-8;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
export function polygonArea2D(ring){let v=0;for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];v+=a[0]*b[1]-b[0]*a[1];}return v/2;}
function cleanRing(raw){let p=raw.map(q=>[Number(q[0]),Number(q[1])]);if(p.length>1&&Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<1e-6)p.pop();p=p.filter((q,i)=>!i||Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1])>1e-6);let changed=true;while(changed&&p.length>3){changed=false;for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length],scale=Math.hypot(b[0]-a[0],b[1]-a[1])+Math.hypot(c[0]-b[0],c[1]-b[1]);if(Math.abs(cross(a,b,c))<=1e-9*Math.max(1,scale)&&((b[0]-a[0])*(b[0]-c[0])+(b[1]-a[1])*(b[1]-c[1]))<=1e-8){p.splice(i,1);changed=true;break;}}}if(p.length<3||Math.abs(polygonArea2D(p))<1e-6)throw new RangeError('Mapped footprint has no usable area');if(polygonArea2D(p)<0)p.reverse();return p;}
function inTriangleStrict(p,a,b,c){const x=cross(a,b,p),y=cross(b,c,p),z=cross(c,a,p);return x>EPS&&y>EPS&&z>EPS;}
/** Ear clipping for simple exact OSM rings, returning triangles that partition the footprint. */
export function triangulateSimpleFootprint(raw){const p=cleanRing(raw),idx=p.map((_,i)=>i),out=[];let guard=0;while(idx.length>3&&guard++<p.length*p.length){let cut=false;for(let j=0;j<idx.length;j++){const ia=idx[(j+idx.length-1)%idx.length],ib=idx[j],ic=idx[(j+1)%idx.length],a=p[ia],b=p[ib],c=p[ic];if(cross(a,b,c)<=EPS)continue;let occupied=false;for(const k of idx){if(k!==ia&&k!==ib&&k!==ic&&inTriangleStrict(p[k],a,b,c)){occupied=true;break;}}if(occupied)continue;out.push([a,b,c]);idx.splice(j,1);cut=true;break;}if(!cut)throw new RangeError(`Footprint triangulation stalled (${idx.length} vertices)`);}if(idx.length===3)out.push([p[idx[0]],p[idx[1]],p[idx[2]]]);return out;}
function clipSide(poly,side,center,v){const signed=q=>(q[0]-center[0])*v[0]+(q[1]-center[1])*v[1];const inside=d=>side*d>=-1e-8,ret=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=signed(a),db=signed(b),ia=inside(da),ib=inside(db);if(ia)ret.push(a);if(ia!==ib){const t=da/(da-db);ret.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}}const out=[];for(const q of ret)if(!out.length||Math.hypot(q[0]-out.at(-1)[0],q[1]-out.at(-1)[1])>1e-7)out.push(q);if(out.length>1&&Math.hypot(out[0][0]-out.at(-1)[0],out[0][1]-out.at(-1)[1])<1e-7)out.pop();return out;}
/**
 * Split a measured footprint into roof facets without extending the footprint.
 * Each source triangle is clipped against the gable-ridge plane, so concave rings and
 * disconnected half-planes remain valid (no self-connecting polygon bridge).
 * `axis` is the footprint's long direction; the ridge lies along it through `center`.
 */
export function buildMappedRoofFacets(footprint,center,axis,roof='gable'){
 const p=cleanRing(footprint),a=Math.hypot(axis[0],axis[1]);if(!(a>1e-6))throw new RangeError('Roof axis must be non-zero');const u=[axis[0]/a,axis[1]/a],v=[-u[1],u[0]],tris=triangulateSimpleFootprint(p),facets=[];
 for(const tri of tris){if(roof==='gable'||roof==='cross-gable'){for(const side of [-1,1]){const clipped=clipSide(tri,side,center,v);if(clipped.length>=3&&Math.abs(polygonArea2D(clipped))>1e-7)facets.push(clipped);}}else if(roof==='hip'){for(const along of [-1,1])for(const across of [-1,1]){const clipped=clipSide(clipSide(tri,along,center,u),across,center,v);if(clipped.length>=3&&Math.abs(polygonArea2D(clipped))>1e-7)facets.push(clipped);}}else facets.push(tri);}
 return facets;
}
