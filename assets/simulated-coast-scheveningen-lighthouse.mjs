import {planSimulatedCoastCity} from './simulated-coast-city.mjs?v=4';
import {SCHEVENINGEN_LIGHTHOUSE_SOURCE as source} from './simulated-coast-scheveningen-lighthouse-source.mjs?v=1';
export const SCHEVENINGEN_LIGHTHOUSE_ROUTE_IDS=Object.freeze(['sim-coast-hoeken-noordwijk','sim-coast-noordwijk-hoeken','sim-coast-hoeken-scheveningen','sim-coast-scheveningen-hoeken']);
const foundationEdges=source.ringXZ.map(([x,z],i)=>[[x,0,z],[source.ringXZ[(i+1)%source.ringXZ.length][0],0,source.ringXZ[(i+1)%source.ringXZ.length][1]]]);
const sourceData={regionOriginRD:source.regionOriginRD,routeIds:SCHEVENINGEN_LIGHTHOUSE_ROUTE_IDS,models:[{id:source.bagId,originRD:source.regionOriginRD,bboxRD:source.boundsRD,foundationEdges,wall:[],roof:[],roofType:'slanted'}]};
export function planScheveningenLighthouse(args){
 const plan=planSimulatedCoastCity({...args,sourceData});return plan?{...plan,source}:null;
}
// Authored representative iron façade and lantern, not a reconstruction of rejected 3DBAG mesh.
// Exact BGT perimeter used for foundation/base; twelve-sided shaft ring removes only a sub-25 mm collinear point.
export function mountScheveningenLighthouse(T,scene,plan,{enabled=true}={}){
 const b=plan.buildings[0],scale=source.heightM/37.5,group=new T.Group();group.position.set(b.cx,b.lift,b.cz);group.name='Scheveningen Vuurtoren public footprint representative landmark';group.userData={visualOnly:true,collision:false,sourceFootprint:true,heightEnvelopeM:source.heightM};
 const batches=[{p:[],c:[]},{p:[],c:[]}],materials=[new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.8,metalness:.08}),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.38,metalness:.15})];
 const tri=(a,d,c,col,batch=0)=>{const v=batches[batch],color=new T.Color(col);v.p.push(...a,...d,...c);for(let i=0;i<3;i++)v.c.push(color.r,color.g,color.b);};
 const quad=(a,b,c,d,col,batch=0)=>{tri(a,b,c,col,batch);tri(a,c,d,col,batch);};
 const p=(ring,i,y,r,offset=0)=>{const [x,z]=ring[(i+ring.length)%ring.length];return [x*r,y*scale+offset,z*r];};
 const shaft=source.shaftRingXZ,base=source.ringXZ;
 function band(ring,lo,hi,r0,r1,colors,batch=0){for(let i=0;i<ring.length;i++)quad(p(ring,i,lo,r0),p(ring,i+1,lo,r0),p(ring,i+1,hi,r1),p(ring,i,hi,r1),Array.isArray(colors)?colors[i%colors.length]:colors,batch);}
 const cap=(ring,y,r,col)=>{for(let i=0;i<ring.length;i++)tri([0,y*scale,0],p(ring,i,y,r),p(ring,i+1,y,r),col);};
 const iron=[0x8c4d39,0x854633,0x8b4b37,0x8e503d],white=[0xe9e5d7,0xf1eddf,0xe6e1d3],dark=0x443630;
 band(base,0,.4,1,1,0x76695c);band(base,.4,.7,1,.95,0x9b7360);cap(base,.7,.95,0x85513d);
 band(shaft,.65,1.05,.95,.9,iron);band(shaft,1.05,29.3,.9,.66,iron);band(shaft,29.3,30,.66,.72,iron);
 const taper=y=>.9-(y-1.05)/28.25*.24;
 // Fine restrained plate seams, without simulated brick or texture stretching.
 for(let y=3.5;y<29;y+=3.18)band(shaft,y,y+.045,taper(y)+.002,taper(y+.045)+.002,0x704030);
 for(let i=0;i<shaft.length;i++){const a=p(shaft,i,1.05,.901),d=p(shaft,i,29.3,.661),side=[.026,0,.026];quad(a,[a[0]+side[0],a[1],a[2]+side[2]],[d[0]+side[0],d[1],d[2]+side[2]],d,0x85503b);}
 // Face-local pointed arch glazing. Positions are representative, not measured window surveys.
 function arch(face,y,w,h,outerCol,innerCol){const a=shaft[face],d=shaft[(face+1)%12],dx=d[0]-a[0],dz=d[1]-a[1],l=Math.hypot(dx,dz),u=[dx/l,dz/l],mid=[(a[0]+d[0])/2,(a[1]+d[1])/2],ml=Math.hypot(...mid),n=mid.map(v=>v/ml);
  const at=(s,t,offset)=>{const rr=taper(y+t);return [mid[0]*rr+u[0]*s+n[0]*offset,(y+t)*scale,mid[1]*rr+u[1]*s+n[1]*offset];};
  function shape(ww,hh,bottom,offset,col,batch=0){const r=ww/2,peak=hh*.28;quad(at(-r,bottom,offset),at(r,bottom,offset),at(r,bottom+hh-peak,offset),at(-r,bottom+hh-peak,offset),col,batch);tri(at(-r,bottom+hh-peak,offset),at(r,bottom+hh-peak,offset),at(0,bottom+hh,offset),col,batch);}
  shape(w,h,0,.024,outerCol);shape(w*.71,h*.86,.06,.032,innerCol,1);
 }
 for(let i=0;i<5;i++){arch((i*3+1)%12,4.7+i*4.85,.78,1.5,0xa67b65,0x343b3c);arch((i*3+7)%12,4.7+i*4.85,.78,1.5,0xa67b65,0x343b3c);}
 arch(0,.9,1.2,2.4,0xa57860,0x493a31);arch(6,.9,1.2,2.4,0xa57860,0x493a31);
 band(shaft,30,30.28,.72,.95,0x6e4939);band(shaft,30.28,30.46,.95,.95,dark);cap(shaft,30.46,.95,dark);
 band(shaft,30.46,31.72,.60,.59,white);band(shaft,31.72,31.95,.59,.63,white);band(shaft,31.95,34.65,.61,.61,[0x899f9f,0x9eaeac,0x7d969c],1);
 // One physically small twelve-sided optical lantern; no active navigational light.
 for(let i=0;i<12;i++){
  const a=p(shaft,i,31.94,.615),d=p(shaft,i,34.66,.615),q=shaft[(i+1)%12],r=shaft[i],ll=Math.hypot(q[0]-r[0],q[1]-r[1]),s=[(q[0]-r[0])/ll*.10,0,(q[1]-r[1])/ll*.10];quad(a,[a[0]+s[0],a[1],a[2]+s[2]],[d[0]+s[0],d[1],d[2]+s[2]],d,0xf4eee1);
 }
 band(shaft,33.18,33.27,.618,.618,0xe8e3d6);band(shaft,34.65,34.86,.61,.70,white);band(shaft,34.86,35.9,.70,.31,[0x59645f,0x626963]);band(shaft,35.9,36.55,.31,.095,0x59635f);band(shaft,36.55,36.73,.11,.08,dark);band(shaft,36.73,37.5,.025,.025,dark);cap(shaft,37.5,.025,dark);
 // Gallery railing batched into same opaque geometry. No rail lies outside source footprint.
 function bar(a,d,r,col){const va=new T.Vector3(...a),vd=new T.Vector3(...d),v=vd.clone().sub(va);if(v.length()<1e-6)return;const axis=v.clone().normalize(),u=new T.Vector3(0,1,0);if(Math.abs(u.dot(axis))>.91)u.set(1,0,0);u.cross(axis).normalize().multiplyScalar(r);const w=axis.clone().cross(u).normalize().multiplyScalar(r);const pts=(v)=>[v.clone().add(u).add(w),v.clone().sub(u).add(w),v.clone().sub(u).sub(w),v.clone().add(u).sub(w)].map(a=>a.toArray());const A=pts(va),D=pts(vd);for(let k=0;k<4;k++)quad(A[k],A[(k+1)%4],D[(k+1)%4],D[k],col);}
 for(let i=0;i<12;i++){const a=p(shaft,i,30.45,.91),d=p(shaft,i+1,30.45,.91),m=a.map((v,k)=>(v+d[k])/2);for(const q of [a,m])bar(q,[q[0],31.60*scale,q[2]],.035,dark);for(const y of [30.98,31.6])bar(p(shaft,i,y,.91),p(shaft,i+1,y,.91),.04,dark);}
 for(let i=0;i<b.foundation.length;i+=9){const pts=[];for(let j=i;j<i+9;j+=3)pts.push([b.foundation[j]-b.cx,b.foundation[j+1]-b.lift,b.foundation[j+2]-b.cz]);tri(...pts,0x76695c);}
 for(let i=0;i<batches.length;i++){const v=batches[i],g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v.p,3));g.setAttribute('color',new T.Float32BufferAttribute(v.c,3));g.computeVertexNormals();const mesh=new T.Mesh(g,materials[i]);mesh.castShadow=i===0;mesh.receiveShadow=true;group.add(mesh);}
 scene.add(group);let near=true;const sync=()=>group.visible=enabled&&near;sync();
 return {group,stats:{...plan.stats,batches:group.children.length,triangles:batches.reduce((n,b)=>n+b.p.length/9,0),heightM:source.heightM,foundationSupports:b.supports.length},setEnabled(value){enabled=!!value;sync();return enabled;},update(x,z){near=Math.hypot(x-b.cx,z-b.cz)<1300;sync();},dispose(){scene.remove(group);group.traverse(o=>o.geometry?.dispose());materials.forEach(m=>m.dispose());}};
}
