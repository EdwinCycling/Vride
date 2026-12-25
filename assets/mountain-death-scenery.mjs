const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rand=(seed,k)=>{const x=Math.sin(seed*127.1+k*311.7)*43758.5453123;return x-Math.floor(x);};
const finite=v=>Number.isFinite(v);
function slopeAt(ground,x,z){const e=.45,a=ground(x-e,z),b=ground(x+e,z),c=ground(x,z-e),d=ground(x,z+e);if(![a,b,c,d].every(finite))return null;const gx=(b-a)/(2*e),gz=(d-c)/(2*e);return {gx,gz,slope:Math.hypot(gx,gz)};}
// Original virtual GPX and ground triangles remain untouched. Every proposed
// horizontal stone footprint is outside ALL existing road corridors. Rock
// skirts use actual rendered terrain heights, including on steep cut faces.
export function planMountainDeathScenery({frameAt,ground,nearest,length,detail=45,occupied=[],isWater=()=>false}){
 const rocks=[],grasses=[],buckets=new Map(),cell=8, key=(x,z)=>Math.floor(x/cell)+':'+Math.floor(z/cell), budget=clamp(Number.isFinite(Number(detail))?Number(detail):35,10,100)/100;
 const safe=(x,z,r)=>{const n=nearest(x,z,Math.max(28,r+9));return n&&finite(n.d)&&n.d>=5.2+r&&!isWater(x,z)&&!occupied.some(s=>Math.hypot(x-s.x,z-s.z)<r+(s.radius??1.3)+1);};
 const clear=(x,z,r)=>{for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)for(const p of buckets.get(key(x+dx*cell,z+dz*cell))||[])if(Math.hypot(x-p.x,z-p.z)<.88*(r+p.radius)+.12)return false;return true;};
 const add=p=>(buckets.get(key(p.x,p.z))||buckets.set(key(p.x,p.z),[]).get(key(p.x,p.z))).push(p);
 const edgeProbe=(x,z,r,kind)=>{for(let i=0;i<8;i++){const a=i*Math.PI/4,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;if(!finite(ground(px,pz))||isWater(px,pz))return false;}return true;};
 function stone(p,station,side,off,seed,accent){
  const n=Math.hypot(p.tx,p.tz)||1,along=(rand(seed,2)-.5)*12,x=p.x+p.tx/n*along-p.tz/n*off*side,z=p.z+p.tz/n*along+p.tx/n*off*side,y=ground(x,z),g=slopeAt(ground,x,z);
  if(!finite(y)||!g||Math.abs(y-p.y)>42)return;
  const outcrop=g.slope>.82,kind=outcrop?'outcrop':'scree';if(!outcrop&&g.slope>.53)return;
  const r=outcrop?1.55+rand(seed,3)*2.35:.52+rand(seed,3)*(y>380?1.1:1.55),rx=r*(.83+rand(seed,4)*.17),rz=r*(outcrop?.42+rand(seed,5)*.24:.67+rand(seed,5)*.25);
  const height=outcrop?.40+rand(seed,6)*1.15:.32+rand(seed,6)*.78+r*.13;
  if(!safe(x,z,r)||!clear(x,z,r)||!edgeProbe(x,z,r,kind))return;
  const rotation=outcrop?Math.atan2(g.gz,g.gx)+Math.PI/2+(rand(seed,7)-.5)*.60:rand(seed,7)*Math.PI*2;
  const co=Math.cos(rotation),si=Math.sin(rotation),offset=(a,f,i)=>{const jitter=.76+.24*rand(seed,20+i),u=Math.cos(a)*rx*f*jitter,v=Math.sin(a)*rz*f*jitter;return[x+u*co-v*si,z+u*si+v*co];};
  const base=[],crown=[];
  for(let i=0;i<8;i++){
   const a=(i+(rand(seed,40+i)-.5)*.22)*Math.PI/4;
   const [px,pz]=offset(a,1,i),[qx,qz]=offset(a,.55+rand(seed,50+i)*.16,i);
   const v=ground(px,pz),w=ground(qx,qz);
   if(![v,w].every(finite)||isWater(px,pz)||isWater(qx,qz))return;
   const near=nearest(px,pz,28);if(!near||near.d<5.2)return;
   base.push([px,v-Math.max(.09,.16*g.slope),pz]);crown.push([qx,w+height*(.45+.40*rand(seed,60+i)),qz]);
  }
  // The actual coarse/fine terrain is piecewise-triangular. Embed every
  // skirt edge, not just corner vertices, so a curved steep cut cannot
  // leave a floating polygon between two nominally grounded endpoints.
  for(let i=0;i<base.length;i++){
   const j=(i+1)%base.length,a=base[i],b=base[j],steps=Math.max(2,Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.32));let excess=0;
   for(let k=1;k<steps;k++){const t=k/steps,px=a[0]+(b[0]-a[0])*t,pz=a[2]+(b[2]-a[2])*t,gy=ground(px,pz);
    if(!finite(gy)||isWater(px,pz))return;
    excess=Math.max(excess,a[1]+(b[1]-a[1])*t-gy+.045);
   }
   if(excess>0){a[1]-=excess;b[1]-=excess;}
  }
  const ridge=[x,y+height,z],snow=!outcrop&&y>=382&&rand(seed,71)<clamp((y-382)/27,.20,.88);
  const rock={kind,station,x,y,z,radius:r,base,crown,ridge,snow,tone:rand(seed,9),rank:(accent?-.5:0)+rand(seed,10)};
  rocks.push(rock);add(rock);
 }
 function grass(p,station,side,off,seed,accent){
  const n=Math.hypot(p.tx,p.tz)||1,along=(rand(seed,80)-.5)*10,x=p.x+p.tx/n*along-p.tz/n*off*side,z=p.z+p.tz/n*along+p.tx/n*off*side,y=ground(x,z),g=slopeAt(ground,x,z);
  const radius=.20+rand(seed,81)*.27;
  if(!finite(y)||!g||g.slope>.51||y>399||Math.abs(y-p.y)>3.4||!safe(x,z,radius)||!clear(x,z,radius)||!edgeProbe(x,z,radius,'grass'))return;
  const blades=[];
  for(let i=0;i<6+Math.floor(rand(seed,82)*3);i++){
   const a=i*2.399963+rand(seed,83),dx=Math.cos(a),dz=Math.sin(a),s=.025+rand(seed,90+i)*radius*.48,bx=x+dx*s,bz=z+dz*s;
   const w=.025+rand(seed,100+i)*.022,lean=radius*(.29+rand(seed,110+i)*.27),h=.14+rand(seed,120+i)*.26;
   const left=[bx-dz*w,bz+dx*w],right=[bx+dz*w,bz-dx*w],mv=[bx+dx*lean*.44,bz+dz*lean*.44],tv=[bx+dx*lean,bz+dz*lean];
   const vals=[ground(...left),ground(...right),ground(...mv),ground(...tv)];
   if(!vals.every(finite))return;
   blades.push({base:[[left[0],vals[0]-.025,left[1]],[right[0],vals[1]-.025,right[1]]],mid:[[mv[0]-dz*w*.54,vals[2]+h*.58,mv[1]+dx*w*.54],[mv[0]+dz*w*.54,vals[2]+h*.58,mv[1]-dx*w*.54]],tip:[tv[0],vals[3]+h,tv[1]],tone:rand(seed,130+i)});
  }
  const plant={x,y,z,station,radius,blades,rank:(accent?-.25:0)+rand(seed,85)};grasses.push(plant);add(plant);
 }
 // Place small clusters along the entire existing spiral, with a few
 // deliberately more legible near-road accents, not a row of repeated props.
 const stations=[];for(let m=20,i=0;m<length-20;m+=25+rand(i++,1)*25)stations.push({m,accent:false});
 for(const c of [900,1000,1100,3400,3500,3600,6500,6650,6700,6805,6910,8000])for(const d of [-22,0,22])if(c+d>15&&c+d<length-15)stations.push({m:c+d,accent:true});
 stations.sort((a,b)=>a.m-b.m);
 for(const {m,accent} of stations){const p=frameAt(m),seed=Math.round(m*37);if(!p||![p.x,p.y,p.z,p.tx,p.tz].every(finite))continue;
  for(const side of [-1,1]){
   const sign=side===1?101:301;
   // Outcrops across the existing steep roadside cuts; smaller grounded
   // scree nearby where the slope admits them, including snowy summit.
   for(let j=0;j<(accent?4:2);j++){const s=seed+sign+j*11,off=(j===0?8.8:j===1?13.5:j===2?18.5:24)+rand(s,1)*3.2;stone(p,m,side,off,s,accent);}
   if(accent||rand(seed+sign,4)>.30)for(let j=0;j<(accent?3:2);j++)grass(p,m,side,5.9+j*1.25+rand(seed+sign+j*31,5)*2.6,seed+sign+j*31+733,accent);
  }
 }
 const limit=(rows,count)=>rows.sort((a,b)=>a.rank-b.rank).slice(0,count);
 return {rocks:limit(rocks,Math.round(250+260*budget)),grasses:limit(grasses,Math.round(240+300*budget))};
}
// Exact subset of the native-proven v1 field: do not mount the visually
// insufficient steep cliff overlays. Keep the low-ground/summit details only.
export const mountainScreeOnly=plan=>({rocks:plan.rocks.filter(r=>r.kind==='scree'),grasses:plan.grasses});
export function mountMountainDeathScenery(THREE,scene,plan,{rockTexture=null}={}){
 const group=new THREE.Group();group.name='Mountain of Death grounded alpine details';scene.add(group);
 const tiles=new Map(),cell=300,bin=(p,type)=>{const key=Math.floor(p.x/cell)+':'+Math.floor(p.z/cell)+':'+type;if(!tiles.has(key))tiles.set(key,{type,position:[],color:[],uv:[]});return tiles.get(key);};
 const color=(tone,shade=1)=>[shade*(.77+.22*tone),shade*(.80+.20*tone),shade*(.82+.17*tone)];
 function face(b,pts,cs){for(let i=0;i<3;i++){const p=pts[i];b.position.push(...p);b.color.push(...cs[i]);b.uv.push((p[0]+p[1]*.27)/3,(p[2]+p[1]*.53)/3);}}
 for(const rock of plan.rocks){const b=bin(rock,'rock'),top=rock.snow?bin(rock,'snow'):b;for(let i=0;i<8;i++){
   const j=(i+1)%8,a=rock.base[i],c=rock.base[j],d=rock.crown[i],e=rock.crown[j];
   const body=color(rock.tone,.80+.19*rand(Math.round(rock.station),i+900)),upper=color(rock.tone,1.02),dark=color(rock.tone,.78);
   face(b,[a,c,d],[dark,dark,body]);face(b,[c,e,d],[dark,upper,body]);
   const snowColor=rock.snow?[.92,.96,1]:upper;
   face(top,[d,rock.ridge,e],[rock.snow?[.85,.9,.96]:body,snowColor,snowColor]);
  }}
 for(const grass of plan.grasses){const b=bin(grass,'grass');for(const blade of grass.blades){const [l,r]=blade.base,[m,n]=blade.mid,c=[.18+.11*blade.tone,.29+.20*blade.tone,.09],d=[.30+.13*blade.tone,.43+.17*blade.tone,.13],e=[.48+.15*blade.tone,.62+.15*blade.tone,.22];face(b,[l,r,m],[c,c,d]);face(b,[r,n,m],[c,d,d]);face(b,[m,n,blade.tip],[d,d,e]);}}
 const mats={rock:new THREE.MeshStandardMaterial({map:rockTexture,vertexColors:true,roughness:.98,side:THREE.DoubleSide}),snow:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97,side:THREE.DoubleSide}),grass:new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide})};
 let triangles=0;
 for(const t of tiles.values()){if(!t.position.length)continue;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(t.position,3));g.setAttribute('color',new THREE.Float32BufferAttribute(t.color,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(t.uv,2));g.computeVertexNormals();g.computeBoundingSphere();const m=new THREE.Mesh(g,mats[t.type]);m.name='Mountain of Death '+t.type+' relief';m.receiveShadow=true;m.castShadow=t.type!=='grass';group.add(m);triangles+=t.position.length/9;}
 return {group,audit:{rockCount:plan.rocks.length,outcrops:plan.rocks.filter(r=>r.kind==='outcrop').length,scree:plan.rocks.filter(r=>r.kind==='scree').length,snowRockCount:plan.rocks.filter(r=>r.snow).length,grassCount:plan.grasses.length,chunks:group.children.length,triangles,sourceUnchanged:true}};
}
