import {SIMULATED_GRANDMAISON_WATER_SOURCE as source} from './simulated-grandmaison-water-source.mjs?v=1';

// IGN horizontal footprint clipped offline against our existing, coarse virtual
// terrain triangles. Preserve the virtual floor and road geometry; no vertical
// IGN measurement or claimed real reservoir water level is carried into SIM.
const EPS=1e-6,WATER=source.waterY,MAX_GROUND=source.clipY+.005,CLEAR=5;
const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
const pointSegment=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);};
const inside=(p,t)=>{const s=t.map((a,i)=>cross(a,t[(i+1)%3],p));return s.every(v=>v>=-EPS)||s.every(v=>v<=EPS);};
function segmentDistance(a,b,c,d){
 if(Math.max(a.x,b.x)+EPS>=Math.min(c.x,d.x)&&Math.max(c.x,d.x)+EPS>=Math.min(a.x,b.x)&&Math.max(a.z,b.z)+EPS>=Math.min(c.z,d.z)&&Math.max(c.z,d.z)+EPS>=Math.min(a.z,b.z)){
  const u=cross(a,b,c),v=cross(a,b,d),w=cross(c,d,a),q=cross(c,d,b);if(u*v<=EPS&&w*q<=EPS)return 0;
 }
 return Math.min(pointSegment(a,c,d),pointSegment(b,c,d),pointSegment(c,a,b),pointSegment(d,a,b));
}
const trianglesDistance=(a,b)=>a.some(p=>inside(p,b))||b.some(p=>inside(p,a))?0:Math.min(...a.flatMap((p,i)=>b.map((q,j)=>segmentDistance(p,a[(i+1)%3],q,b[(j+1)%3]))));
const bounds=t=>({minX:Math.min(...t.map(p=>p.x)),maxX:Math.max(...t.map(p=>p.x)),minZ:Math.min(...t.map(p=>p.z)),maxZ:Math.max(...t.map(p=>p.z))});
function gridKeys(grid,b,padding=0){
 const keys=[];const x0=Math.max(0,Math.floor((b.minX-grid.x0-padding)/grid.step)),x1=Math.min(grid.nx-1,Math.floor((b.maxX-grid.x0+padding)/grid.step));
 const z0=Math.max(0,Math.floor((b.minZ-grid.z0-padding)/grid.step)),z1=Math.min(grid.nz-1,Math.floor((b.maxZ-grid.z0+padding)/grid.step));
 for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)keys.push(z*grid.nx+x);return keys;
}
// Graphics detail resamples the 60m source into other regular grids. Split the
// conservative source-clipped triangles against every *actual* rendered cell
// triangle, then clip to the narrow valid virtual water-height band. This
// cannot introduce new source footprint or change ground at any detail.
function clipped(poly,f){const out=[];for(let i=0;i<poly.length;i++){
 const a=poly[i],b=poly[(i+1)%poly.length],u=f(a),v=f(b);if(u>=0)out.push(a);
 if((u>=0)!==(v>=0)){const t=u/(u-v);out.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,shore:a.shore+(b.shore-a.shore)*t});}
 }return out;}
function runtimeTriangles(sourceTriangles,grid,ground){const out=[];
 for(const sourceTri of sourceTriangles){for(const key of gridKeys(grid,bounds(sourceTri))){const ix=key%grid.nx,iz=Math.floor(key/grid.nx),x=grid.x0+ix*grid.step,z=grid.z0+iz*grid.step,a={x,z},b={x,z:z+grid.step},c={x:x+grid.step,z:z+grid.step},d={x:x+grid.step,z};
  for(const tri of [[a,b,d],[b,c,d]]){let p=sourceTri;for(let i=0;i<3&&p.length;i++)p=clipped(p,q=>-cross(tri[i],tri[(i+1)%3],q));if(p.length<3)continue;
   p=clipped(p,q=>source.clipY-ground(q.x,q.z));if(p.length<3)continue;p=clipped(p,q=>ground(q.x,q.z)-1687.995);if(p.length<3)continue;
   for(let i=1;i<p.length-1;i++){const t=[p[0],p[i],p[i+1]];if(Math.abs(cross(...t))>EPS*2)out.push(t);}
  }
 }}return out;}
export function planSimulatedGrandMaisonWater({origin,nearest,ground,grid,cut}){
 if(!Array.isArray(origin)||origin.some((v,i)=>!Number.isFinite(v)||Math.abs(v-source.origin[i])>.001)||origin.length!==2||!nearest||!ground||!grid||!cut||cut.nx!==grid.nx||!(cut.cells instanceof Map))return null;
 if(grid.x0!==source.grid[0]||grid.z0!==source.grid[1]||!Number.isFinite(grid.step)||grid.step<=0||Math.abs(grid.step*grid.nx-39600)>.001||Math.abs(grid.step*grid.nz-39600)>.001)return null;
 const sourceGrid=[grid.x0,grid.z0,grid.step,grid.nx,grid.nz].every((v,i)=>v===source.grid[i]);
 const boundary=source.shore.map(r=>r.map(([x,z,y])=>({x,z,y})));
 // Strict local route fit. Copy the reused nearest result before further calls.
 let anchor=null;for(const ring of boundary)for(const p of ring){const q=nearest(p.x,p.z,150);if(q&&Number.isFinite(q.d)&&(!anchor||q.d<anchor.distanceM))anchor={distanceM:q.d,stationM:q.segmentProgressMeters,x:p.x,z:p.z};}
 if(!anchor||anchor.distanceM>150)return null;
 const sourceTriangles=source.triangles.map(t=>t.map(([x,z,shore])=>({x,z,shore}))),triangles=sourceGrid?sourceTriangles:runtimeTriangles(sourceTriangles,grid,ground),cells=new Map(),waterPositions=[],waterShore=[],wallPositions=[];if(!triangles.length)return null;
 let minCutDistanceM=Infinity,groundMin=Infinity,groundMax=-Infinity,areaM2=0;
 for(const t of triangles){
  const a=Math.abs(cross(...t))/2;if(a<=EPS)return null;areaM2+=a;const b=bounds(t);
  for(const key of gridKeys(grid,b,CLEAR)){for(const c of cut.cells.get(key)||[]){const distance=trianglesDistance(t,c);minCutDistanceM=Math.min(minCutDistanceM,distance);if(distance<CLEAR)return null;}}
  const probes=[...t,{x:(t[0].x+t[1].x+t[2].x)/3,z:(t[0].z+t[1].z+t[2].z)/3}];
  for(const p of probes){const y=ground(p.x,p.z);if(!Number.isFinite(y)||y<1687.995-EPS||y>MAX_GROUND)return null;groundMin=Math.min(groundMin,y);groundMax=Math.max(groundMax,y);}
  for(const p of t){waterPositions.push(p.x,WATER,p.z);waterShore.push(p.shore);}
  for(const key of gridKeys(grid,b,8)){if(!cells.has(key))cells.set(key,[]);cells.get(key).push(t);}
 }
 // Opaque surface is only 25–45 mm above retained terrain; seal shoreline
 // to actual ground at every exact grid/polygon intersection, no hollow lake.
 const actualBoundary=sourceGrid?boundary:triangles.map(t=>[...t,t[0]].map(p=>({...p,y:ground(p.x,p.z)})));
 for(const ring of actualBoundary)for(let i=0;i<ring.length-1;i++){
  const a=ring[i],b=ring[i+1],ay=ground(a.x,a.z),by=ground(b.x,b.z),my=ground((a.x+b.x)/2,(a.z+b.z)/2);
  if(Math.max(Math.abs(ay-a.y),Math.abs(by-b.y),Math.abs(my-(ay+by)/2))>.006||ay>MAX_GROUND||by>MAX_GROUND)return null;
  wallPositions.push(a.x,ay-.002,a.z,b.x,by-.002,b.z,a.x,WATER,a.z,b.x,by-.002,b.z,b.x,WATER,b.z,a.x,WATER,a.z);
 }
 const excludes=(x,z,padding=3.5)=>{const p={x,z},key=Math.floor((z-grid.z0)/grid.step)*grid.nx+Math.floor((x-grid.x0)/grid.step);return (cells.get(key)||[]).some(t=>inside(p,t)||t.some((a,i)=>pointSegment(p,a,t[(i+1)%3])<=padding));};
 return {anchor,waterY:WATER,triangles,boundary:actualBoundary,waterPositions,waterShore,wallPositions,excludes,stats:{source:'IGN BD TOPO horizontal footprint / representative virtual water',sourceAreaM2:source.sourceAreaM2,areaM2,triangles:triangles.length,gridStep:grid.step,gridCells:grid.nx,sourceGrid,groundMin,groundMax,minCheckedCutDistanceM:Number.isFinite(minCutDistanceM)?minCutDistanceM:null,minimumCutGuardM:CLEAR,anchorDistanceM:anchor.distanceM,waterY:WATER,visualOnly:true,terrainModified:false,sourceElevationUsed:false}};
}
// A reservoir in a deep alpine valley reflects less unobstructed sky than the
// coastal ocean water shader. Keep its tested uniforms, fog and *stationary*
// geometry, but use a restrained blue-green water palette and narrower sky
// contribution. The source ortho is a color/character reference, not a sampled
// bathymetry, reflection capture or aerial texture. World-space variation is
// deliberately soft and derivative-filtered to remain stable during motion.
export function tuneGrandMaisonReservoirFragment(shader){
 const edits=[
  ['vec3(.046,.18,.19)','vec3(.018,.075,.105)'],
  ['vec3(.105,.27,.25)','vec3(.045,.15,.17)'],
  ['vec3(.238,.365,.303)','vec3(.10,.22,.215)'],
  ['vec3 wetBed=vec3(.39,.335,.245);','vec3 wetBed=vec3(.26,.26,.20);'],
  ['float spread=coastNoise(p*.061+vec2(t*.079,t*.14));',`vec2 lakeBroad=p*.0055;
   float lakeBroadAA=1.-smoothstep(.20,1.1,max(fwidth(lakeBroad.x),fwidth(lakeBroad.y)));
   float spread=mix(.5,coastNoise(lakeBroad),lakeBroadAA);`],
  ['float foldDetail=(uSeaDetail>.43)?coastNoise(p*.17-vec2(t*.17,-t*.11)):.5;',`vec2 lakeMid=p*.034;
   float lakeMidAA=1.-smoothstep(.20,1.0,max(fwidth(lakeMid.x),fwidth(lakeMid.y)));
   float foldDetail=mix(.5,coastNoise(lakeMid),lakeMidAA*uSeaDetail);`],
  ['water*=.94+.14*folded;','water*=.89+.24*folded;'],
  ['vec3 reflected=mix(uSkyCol*.65,uSkyCol*.94,smoothstep(.04,.40,reflect(-V,N).y));','vec3 reflected=mix(uSkyCol*.38,uSkyCol*.68,smoothstep(.04,.40,reflect(-V,N).y))*vec3(.64,.83,.88);'],
  ['clamp(fresnel*.83+.085,0.,.90)','clamp(fresnel*.40+.035,0.,.46)'],
  ['+t*.72+.41*sin(p.x*.012)','+t*.18+.41*sin(p.x*.012)'],
  ['+t*.95+.53*sin(p.y*.026)','+t*.22+.53*sin(p.y*.026)'],
  ['+t*1.73+.54*sin(p.y*.35)','+t*.31+.54*sin(p.y*.35)'],
  ['+t*1.34+.42*sin(p.x*.23)','+t*.27+.42*sin(p.x*.23)'],
  ['pow(mirror,76.)*.62+pow(mirror,13.)*.045','pow(mirror,76.)*.25+pow(mirror,13.)*.025']
 ];
 // The shared coastal implementation may evolve. Do not partially apply a
 // guessed patch or alter its other materials if the exact anchors drift.
 if(!edits.every(([before])=>shader.fragmentShader.indexOf(before)>=0&&shader.fragmentShader.indexOf(before)===shader.fragmentShader.lastIndexOf(before)))return false;
 let fragment=shader.fragmentShader;for(const [before,after] of edits)fragment=fragment.replace(before,after);
 shader.fragmentShader=fragment;return true;
}
export function mountSimulatedGrandMaisonWater(THREE,scene,plan,{patchWater}={}){
 if(!plan)return null;
 const group=new THREE.Group();group.name='Grand-Maison source-aligned virtual reservoir';group.userData={visualOnly:true,collision:false};scene.add(group);
 const geo=positions=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();g.computeBoundingSphere();return g;};
 const w=geo(plan.waterPositions);w.setAttribute('aShoreDist',new THREE.Float32BufferAttribute(plan.waterShore,1));w.setAttribute('aOcean',new THREE.Float32BufferAttribute(new Float32Array(plan.waterShore.length),1));
 const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.58,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});if(patchWater){material.onBeforeCompile=shader=>{patchWater(shader);material.userData.reservoirPalette=tuneGrandMaisonReservoirFragment(shader);};material.customProgramCacheKey=()=>"grandmaison-reservoir-water-v1";}const water=new THREE.Mesh(w,material);water.name='Grand-Maison representative virtual water surface';water.receiveShadow=true;group.add(water);
 const wall=new THREE.Mesh(geo(plan.wallPositions),new THREE.MeshStandardMaterial({color:0x435957,roughness:1,side:THREE.DoubleSide}));wall.name='Grand-Maison grounded shoreline skirt';group.add(wall);
 return {group,water,wall,stats:plan.stats};
}
