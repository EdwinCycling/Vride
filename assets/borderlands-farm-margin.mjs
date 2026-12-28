// A short, authored Borderlands field boundary on the existing virtual hill road.
// Local flora atlas and a single grounded stone batch; nothing modifies roads,
// terrain heights, trainer physics or the source route.
const EDGE='tuesday-border-route',CENTER=5443,clamp=x=>Math.max(0,Math.min(1,x));
function rand(a,b){let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0xc2b2ae3d);n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);return ((n^(n>>>15))>>>0)/4294967296;}
function poseAt(line,m){if(m<line[0].segmentProgressMeters||m>line.at(-1).segmentProgressMeters)return null;let lo=0,hi=line.length-1;while(hi-lo>1){const j=(lo+hi)>>1;if(line[j].segmentProgressMeters<m)lo=j;else hi=j;}const a=line[lo],b=line[hi],t=clamp((m-a.segmentProgressMeters)/(b.segmentProgressMeters-a.segmentProgressMeters||1)),mix=(u,v)=>u+(v-u)*t,tx=mix(a.tx,b.tx),tz=mix(a.tz,b.tz),norm=Math.hypot(tx,tz);return norm>.8?{x:mix(a.x,b.x),z:mix(a.z,b.z),y:mix(a.y,b.y),tx:tx/norm,tz:tz/norm}:null;}
export function planBorderlandsFarmMargin({samples,nearest,ground,water=()=>false,occupied=[]}){
 const road=samples.filter(p=>p.segmentId===EDGE);if(road.length<2)return {plants:[],stones:[],footprints:[]};
 const center=poseAt(road,CENTER);if(!center)return {plants:[],stones:[],footprints:[]};
 const nearby=occupied.filter(o=>Math.hypot(o.x-center.x,o.z-center.z)<180);
 const radiusOf=o=>o.radius??Math.hypot(o.w??0,o.d??0)/2;
 function groundAt(station,side,offset,radius){const p=poseAt(road,station);if(!p)return null;const x=p.x-p.tz*side*offset,z=p.z+p.tx*side*offset,n=nearest(x,z,65);if(!n||n.d-radius<8||Math.abs(n.y-p.y)>7)return null;
  if(nearby.some(o=>Math.hypot(x-o.x,z-o.z)<radius+radiusOf(o)+.5))return null;
  const heights=[];for(const [dx,dz] of [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius],[radius*.707,radius*.707],[-radius*.707,radius*.707],[radius*.707,-radius*.707],[-radius*.707,-radius*.707]]){const u=x+dx,v=z+dz,y=ground(u,v);if(water(u,v)||!Number.isFinite(y)||y<.7)return null;heights.push(y);}
  const lo=Math.min(...heights),hi=Math.max(...heights);if(hi-lo>Math.max(.15,radius*.55)||Math.abs(p.y-heights[0])>7)return null;
  return {x,z,ground:lo,hi,radius,station,rotation:Math.atan2(-p.tz,p.tx)};
 }
 // Two short, irregular stone wall remnants along one field edge, with a large
 // open entrance between them. The full course is checked before accepting it.
 const spans=[[-42,-28],[16,31]],build=(side,offset)=>{const spansOut=[];for(const [a,b] of spans){const cells=[];for(let d=a;d<=b;d+=.86){const g=groundAt(CENTER+d,side,offset,.62);if(!g){cells.length=0;break;}if(cells.length&&Math.abs(g.ground-cells.at(-1).ground)>.24){cells.length=0;break;}cells.push(g);}if(cells.length>=12)spansOut.push(cells);}return {side,offset,spansOut};};
 const options=[build(1,10.8),build(-1,10.8),build(1,13.2),build(-1,13.2)].sort((a,b)=>b.spansOut.flat().length-a.spansOut.flat().length);
 const chosen=options[0],stones=[],footprints=[],plants=[];
 for(const row of chosen.spansOut){for(const [k,g] of row.entries()){
  const seed=Math.round(g.station*13),width=.83+rand(seed,17)*.09,depth=.46+rand(seed,18)*.07;
  // Bottom stones intentionally intersect the ground and the upper stone course;
  // neighbouring course stones touch. No individually floating decorative rocks.
  const a={...g,y:g.ground+.04,length:width,depth,height:.31+rand(seed,19)*.04,tone:rand(seed,21)};stones.push(a);
  if(k<row.length-1){const next=row[k+1],b={...g,x:(g.x+next.x)*.5,z:(g.z+next.z)*.5,y:Math.max(g.ground,next.ground)+.30,length:.89,depth:depth*.84,height:.29,tone:rand(seed,22)};stones.push(b);}
  footprints.push({x:g.x,z:g.z,radius:1.0});
 }}
 // Low hedge segments, wildflowers and grasses beyond the old farm boundary.
 // No new tall tree, shadow caster or additional near-tree LOD registration.
 const hedgeOffset=chosen.offset+3.1;
 for(const d of [-66,-61,-55,-49,-44,-24,-19,-12,6,12,35,41,46,54,60,67]){
  const seed=CENTER*11+d*73,type=d%3===0?'umbels':'hedge',width=type==='hedge'?2.1+rand(seed,3)*.65:1.2+rand(seed,3)*.4,height=type==='hedge'?.9+rand(seed,8)*.45:.45+rand(seed,8)*.3;
  const g=groundAt(CENTER+d,chosen.side,hedgeOffset+rand(seed,10)*1.5,width*.51);if(!g||footprints.some(o=>Math.hypot(g.x-o.x,g.z-o.z)<g.radius+o.radius)||plants.some(o=>Math.hypot(g.x-o.x,g.z-o.z)<g.radius+o.radius))continue;
  plants.push({...g,y:g.ground-.04,type,width,height,rank:.05+rand(seed,15)*.6,edge:EDGE,biome:'borderlands',range:'short'});
 }
 return {stones,plants,footprints};
}
export function mountBorderlandsFarmMargin(THREE,scene,stones,texture){if(!stones.length)return null;
 const geometry=new THREE.IcosahedronGeometry(1,1);geometry.computeVertexNormals();
 const material=new THREE.MeshStandardMaterial({map:texture,color:0xffffff,roughness:.98,flatShading:true});
 const mesh=new THREE.InstancedMesh(geometry,material,stones.length),dummy=new THREE.Object3D(),color=new THREE.Color();
 for(const [i,p] of stones.entries()){dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.rotation+(p.tone-.5)*.24,0);dummy.scale.set(p.length*.57,p.height*.62,p.depth*.63);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);color.setRGB(.63+p.tone*.14,.60+p.tone*.13,.54+p.tone*.11);mesh.setColorAt(i,color);}
 mesh.name='Borderlands dry stone field boundary';mesh.castShadow=false;mesh.receiveShadow=true;mesh.computeBoundingSphere();scene.add(mesh);return mesh;
}
