import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as THREE from '../../assets/vendor/three/0.160.0/build/three.module.js';
import {pointAt,profileHeight} from '../../assets/ventoux-runtime/study-model.mjs';
import {roadCutWeight,triangleHeight} from '../../assets/ventoux-runtime/terrain-style.mjs';
import {mappedJunctions,junctionCut} from '../../assets/ventoux-runtime/junction-surface.mjs';
import {createRailEarthworks} from '../../assets/albula-runtime/rail-earthworks.mjs';
const supportModule=await import('../../assets/albula-runtime/road-support.mjs').catch(e=>{if(e.code==='ERR_MODULE_NOT_FOUND')return {};throw e;});
const base=new URL('../../assets/albula-runtime/compiled/',import.meta.url), read=n=>readFileSync(new URL(n,base));
const data=JSON.parse(read('compiled.json')), index=JSON.parse(read('pack-index.json'));
const grid=new Map(),cell=32,key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell),clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
for(const e of data.edges)for(let i=1;i<e.points.length;i++){
  const a=e.points[i-1],b=e.points[i],h0=e.elevationProfile[i-1][1],h1=e.elevationProfile[i][1],s={a,b,h0,h1,edgeId:e.id};
  for(let x=Math.floor((Math.min(a[0],b[0])-42)/cell);x<=Math.floor((Math.max(a[0],b[0])+42)/cell);x++)for(let z=Math.floor((Math.min(a[1],b[1])-42)/cell);z<=Math.floor((Math.max(a[1],b[1])+42)/cell);z++){const k=x+','+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s);}
}
function nearest(x,z,exclude=null){let best=Infinity,height=0,edgeId=null;for(const s of grid.get(key(x,z))||[]){if(s.edgeId===exclude)continue;const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],t=clamp(((x-s.a[0])*dx+(z-s.a[1])*dz)/(dx*dx+dz*dz||1),0,1),d=(x-s.a[0]-t*dx)**2+(z-s.a[1]-t*dz)**2;if(d<best){best=d;height=s.h0+(s.h1-s.h0)*t;edgeId=s.edgeId;}}return {distance:Math.sqrt(best),height,edgeId};}
const junctions=mappedJunctions(data.edges),roadGroundWeight=(x,z,d)=>junctions.reduce((w,j)=>Math.max(w,junctionCut(j,x,z)),roadCutWeight(d)),railEarthworks=createRailEarthworks(data.rail);
function tile(tileId,stride){
  const spec=data.terrain.tiles.find(t=>t.id===tileId),r=index.tiles[tileId],b=gunzipSync(read(r.pack)),view=new DataView(b.buffer,b.byteOffset+r.heightOffset,r.heightLength),N=201,gridStep=5,origin=data.origin,x0=spec.bounds[0]-origin[0],z0=origin[1]-spec.bounds[3],M=200/stride+1,spacing=stride*gridStep;
  const heights=new Uint16Array(N*N);for(let i=0;i<heights.length;i++)heights[i]=view.getUint16(i*2,true);
  const positions=new Float32Array(M*M*3),colors=positions.slice(),rockWeights=new Float32Array(M*M),grassWeights=rockWeights.slice(),railMask=new Uint8Array((M-1)*(M-1)),visibleIndices=[];
  for(let j=0;j<M;j++)for(let i=0;i<M;i++){
    const k=j*M+i,x=x0+i*spacing,z=z0+j*spacing,raw=heights[j*stride*N+i*stride]/10,nr=nearest(x,z),w=roadGroundWeight(x,z,nr.distance);
    positions.set([x,raw+(nr.height-.18-raw)*w,z],k*3);colors.set([.3,.4,.5],k*3);grassWeights[k]=.5;
    if(i<M-1&&j<M-1){if(railEarthworks.coversCell(x+spacing/2,z+spacing/2,spacing))railMask[j*(M-1)+i]=1;else visibleIndices.push(k,k+M,k+1,k+1,k+M,k+M+1);}
  }
  const args={tileId,origin,stride,gridStep,M,heights,positions,colors,rockWeights,grassWeights,visibleIndices,railMask,nearest,roadGroundWeight,railEarthworks,x0,z0};
  const prior=positions.slice(),result=supportModule.retessellateAlbulaRoadSupport?.(args)??null;
  assert.deepEqual(positions,prior,'source terrain vertices must not mutate');
  const baseHeight=(x,z)=>{const u=(x-x0)/spacing,v=(z-z0)/spacing,i=Math.min(M-2,Math.floor(u)),j=Math.min(M-2,Math.floor(v)),a=j*M+i;return triangleHeight(positions[a*3+1],positions[(a+1)*3+1],positions[(a+M)*3+1],positions[(a+M+1)*3+1],u-i,v-j);};
  const height=(x,z)=>{const u=(x-x0)/spacing,v=(z-z0)/spacing,i=Math.min(M-2,Math.floor(u)),j=Math.min(M-2,Math.floor(v));return result?.heightAtCell(i,j,u-i,v-j)??baseHeight(x,z);};
  return {args,result,height,baseHeight};
}
const tiles=new Map();const get=(id,s)=>{const k=id+':'+s;if(!tiles.has(k))tiles.set(k,tile(id,s));return tiles.get(k);};
const edge=data.edges[1], offset=data.edges[0].lengthMeters;
function routeAt(m){const d=m-offset,p=pointAt(edge,d),a=pointAt(edge,d-3),b=pointAt(edge,d+3),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);return{x:p[0],z:p[1],nx:-dz/l,nz:dx/l,y:profileHeight(edge.elevationProfile,d)};}
const idFor=x=>x<-7000?'2772_1171':'2773_1171';
test('measured source road corridor clears the actual ribbon in both valley tiles',()=>{
  for(const stride of [1,2,4]){
    let bad=0,afterBad=0,min=Infinity,count=0,maxDeficit=0;for(let m=10700;m<=11270;m+=.25){const p=routeAt(m);for(let side=-3.1;side<=3.100001;side+=.2){const x=p.x+p.nx*side,z=p.z+p.nz*side,t=get(idFor(x),stride),old=p.y+.22-t.baseHeight(x,z),after=p.y+.22-t.height(x,z);if(old<.05)bad++;if(after<.05)afterBad++;min=Math.min(min,after);maxDeficit=Math.max(maxDeficit,.05-old);count++;}}
    console.log(JSON.stringify({stride,count,bad,afterBad,min,maxDeficit,triangles:['2772_1171','2773_1171'].map(id=>get(id,stride).result?.addedTriangles??0)}));
    assert(bad>100,'original source defect must be measurable');assert.equal(afterBad,0,'carriageway clearance failures at stride '+stride);assert(min>=.05);
  }
});
test('actual neighboring survey edge is continuous for every LOD pairing',()=>{
  for(const a of [1,2,4])for(const b of [1,2,4]){let max=0;const left=get('2772_1171',a),right=get('2773_1171',b);for(let z=-3340;z<=-3220;z+=.125)max=Math.max(max,Math.abs(left.height(-7000,z)-right.height(-7000,z)));assert(max<.0002,`shared road seam ${a}/${b}: ${max}`);}
});
test('ray and placement height agree over the changed surface without altering rail cells',()=>{
  for(const id of ['2772_1171','2773_1171'])for(const stride of [1,2,4]){const {args,result,height}=get(id,stride);assert(result);let count=0;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(result.positions,3));g.setIndex(result.indices);const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mesh.updateMatrixWorld(true);const ray=new THREE.Raycaster();ray.far=5000;
    for(let j=0;j<args.M-1;j++)for(let i=0;i<args.M-1;i++){if(!result.hasCell(i,j))continue;assert.equal(args.railMask[j*(args.M-1)+i],0);if(count++%31)continue;const spacing=args.gridStep*stride,x=args.x0+(i+.237)*spacing,z=args.z0+(j+.6137)*spacing;ray.set(new THREE.Vector3(x,4000,z),new THREE.Vector3(0,-1,0));const hits=ray.intersectObject(mesh,false);assert.equal(hits.length,1);assert(Math.abs(hits[0].point.y-height(x,z))<.0002);}
    assert(count>0);g.dispose();mesh.material.dispose();
  }
});

test('actual emitted road triangles preserve clearance, not just approximate station heights',()=>{
  // Recreate exactly the addRoad mesh vertex layout and sampled source station
  // count. Barycentric points lie on the two actual ribbon triangles.
  const L=edge.lengthMeters,n=Math.max(2,Math.ceil(L/1.5)),first=Math.ceil((10700-offset)/L*n),last=Math.floor((11270-offset)/L*n);
  const roadVertex=(i,s)=>{const p=routeAt(offset+i/n*L);return [Math.fround(p.x+p.nx*s),Math.fround(p.y+.22),Math.fround(p.z+p.nz*s)];};
  for(const stride of [1,2,4]){
    let min=Infinity,oldMin=Infinity,oldBad=0,count=0,afterBad=0;
    for(let i=first;i<last;i++){
      const a=roadVertex(i,-3.1),b=roadVertex(i,3.1),c=roadVertex(i+1,-3.1),d=roadVertex(i+1,3.1);
      for(const [a0,b0,c0] of [[a,b,c],[b,d,c]])for(let u=0;u<=16;u++)for(let v=0;v<=16-u;v++){
        const f=u/16,g=v/16,p=a0.map((q,k)=>q+(b0[k]-q)*f+(c0[k]-q)*g),[x,y,z]=p,t=get(idFor(x),stride),old=y-t.baseHeight(x,z),clear=y-t.height(x,z);
        oldMin=Math.min(oldMin,old);min=Math.min(min,clear);if(old<.05)oldBad++;if(clear<.05)afterBad++;count++;
      }
    }
    console.log(JSON.stringify({emittedRibbon:true,stride,count,oldMin,oldBad,min,afterBad}));assert(oldBad>0);assert.equal(afterBad,0);assert(min>=.05);
  }
});

test('patch leaves coarse source vertices intact and emits exact edge index profile',()=>{
  for(const id of ['2772_1171','2773_1171'])for(const stride of [1,2,4]){
    const {args,result,height,baseHeight}=get(id,stride);assert(result);
    assert.deepEqual(result.positions.slice(0,args.positions.length),args.positions);
    const pos=result.positions,x=-7000;let previous=-Infinity;
    for(const i of result.edgeIndices){const z=pos[i*3+2];assert(z>previous);previous=z;assert.equal(pos[i*3],x);assert(Math.abs(pos[i*3+1]-height(x,z))<.0002);}
    assert.equal(previous,-3000);
    let boundaryMax=0,unselected=0;
    for(let j=0;j<args.M-1;j++)for(let i=0;i<args.M-1;i++){
      if(!result.hasCell(i,j)){const x=args.x0+(i+.41)*args.gridStep*stride,z=args.z0+(j+.53)*args.gridStep*stride;assert.equal(height(x,z),baseHeight(x,z));unselected++;continue;}
      for(const [di,dj] of [[-1,0],[1,0],[0,-1],[0,1]]){
        if(i+di<0||i+di>=args.M-1||j+dj<0||j+dj>=args.M-1||result.hasCell(i+di,j+dj))continue;
        for(let l=0;l<=10;l++){const u=di===-1?0:di===1?1:l/10,v=dj===-1?0:dj===1?1:l/10,x=args.x0+(i+u)*args.gridStep*stride,z=args.z0+(j+v)*args.gridStep*stride,y=result.heightAtCell(i,j,u,v);boundaryMax=Math.max(boundaryMax,Math.abs(y-baseHeight(x,z)));}
      }
    }
    assert(unselected>0);assert(boundaryMax<.0002,`interior edge gap ${boundaryMax}`);
  }
});

test('native km 11 camera witnesses road and edge paint again',()=>{
  const {args,result}=get('2772_1171',1),mesh=(p,ix,name)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));m.name=name;m.updateMatrixWorld(true);return m;};
  const cam=new THREE.PerspectiveCamera(62,16/9,.1,140000);cam.position.fromArray([-7173.116215349743,1052.5194611008603,-3446.817617737136]);cam.lookAt(cam.position.clone().add(new THREE.Vector3(.6157880792082939,-.11473513878637275,.7795132387795808)));cam.updateMatrixWorld(true);
  const old=mesh(args.positions,args.visibleIndices,'survey'),fresh=mesh(result.positions,result.indices,'survey'),L=edge.lengthMeters,n=Math.max(2,Math.ceil(L/1.5)),p=[],ix=[],paint=[],pi=[];
  for(let i=Math.floor((10950-offset)/L*n);i<=Math.ceil((11100-offset)/L*n);i++){
    const q=routeAt(offset+i/n*L);for(const s of [-3.1,3.1])p.push(q.x+q.nx*s,q.y+.22,q.z+q.nz*s);if(p.length>6){const k=p.length/3-2;ix.push(k-2,k-1,k,k-1,k+1,k);}
  }
  function mark(from,to,side,width){const count=Math.max(1,Math.ceil((to-from)/2)),first=paint.length/3;let clearBefore=false;for(let i=0;i<=count;i++){
    const q=routeAt(offset+from+(to-from)*i/count);for(const s of [side-width/2,side+width/2])paint.push(q.x+q.nx*s,q.y+.253,q.z+q.nz*s);
    const clear=nearest(q.x+q.nx*side,q.z+q.nz*side,edge.id).distance>4.4;if(i&&clear&&clearBefore){const k=first+i*2;pi.push(k-2,k-1,k,k-1,k+1,k);}clearBefore=clear;
  }}
  for(const s of [-2.83,2.83])mark(12,L-12,s,.085);for(let d=12;d+3<L-12;d+=12)if(d+offset>=10950&&d+offset<=11100)mark(d,d+3,0,.105);
  const road=mesh(p,ix,'road'),markings=mesh(paint,pi,'paint'),ray=new THREE.Raycaster();ray.far=250;
  const pixels=[[165,392],[167,393],[169,394],[180,399],[192,407],[198,422],[200,425],[195,425],[190,415],[160,425],[150,440],[140,450],[100,444],[100,455],[20,477],[202,390],[250,350],[512,360],[970,470]];let restored=0;
  for(const [x,y] of pixels){ray.setFromCamera(new THREE.Vector2(2*(x+.5)/1024-1,1-2*(y+.5)/576),cam);const a=ray.intersectObjects([old,road,markings])[0],b=ray.intersectObjects([fresh,road,markings])[0];assert(a&&b);if(a.object.name==='survey')restored++;assert.notEqual(b.object.name,'survey');if(x===169&&y===394)assert.equal(b.object.name,'paint');}
  assert(restored>=13);console.log(JSON.stringify({nativeCamera:true,pixels:pixels.length,restored}));
});

test('no support enters north/south or non-shared western/eastern tile boundaries, or a rail-owned cell',()=>{
  const tileIds=['2772_1171','2773_1171'];for(const id of tileIds)for(const stride of [1,2,4]){
    const {args,result}=get(id,stride);const last=args.M-2,nonShared=id===tileIds[0]?0:last;
    for(let i=0;i<args.M-1;i++){assert(!result.hasCell(i,0));assert(!result.hasCell(i,last));assert(!result.hasCell(nonShared,i));}
    for(let z=-4000;z<=-3000;z+=.5){if(z>=-3340&&z<=-3220)continue;const x=-7000;const t=get(id,stride);assert(Math.abs(t.height(x,z)-t.baseHeight(x,z))<.0002);}
    let changedCell;for(let j=0;j<args.M-1&&!changedCell;j++)for(let i=0;i<args.M-1;i++)if(result.hasCell(i,j)){changedCell=[i,j];break;}
    const railMask=args.railMask.slice();railMask[changedCell[1]*(args.M-1)+changedCell[0]]=1;assert.equal(supportModule.retessellateAlbulaRoadSupport({...args,railMask}),null);
    assert.equal(supportModule.retessellateAlbulaRoadSupport({...args,tileId:'2772_1172'}),null);
    const baseline=args.visibleIndices.length/3,after=result.indices.length/3;console.log(JSON.stringify({tileId:id,stride,baseline,after,added:after-baseline,relative:(after-baseline)/baseline}));
  }
});

test('retessellation preserves exact projected terrain coverage and winding',()=>{
  const area=(p,ix)=>{let sum=0;for(let i=0;i<ix.length;i+=3){const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3,dy=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);assert(dy>0);sum+=dy/2;}return sum;};
  for(const id of ['2772_1171','2773_1171'])for(const stride of [1,2,4]){
    const {args,result}=get(id,stride);assert.equal(area(result.positions,result.indices),area(args.positions,args.visibleIndices));
  }
});
