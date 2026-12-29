// Wayfinding is scoped to the authored physical Hill Gate junction. No
// generic graffiti, billboard wheels or duplicated roadside furniture here.
const names={'stelvio-gate-to-hill':'Stelvio','greenfell-climb':'Greenfell climb','greenfell-descent':'Greenfell descent','pine-trailhead-to-hill':'Pine Hollow','hill-to-bay':'Bay & Coast'};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const bary=(p,a,b,c)=>{const u=b[0]-a[0],v=b[2]-a[2],w=c[0]-a[0],q=c[2]-a[2],x=p[0]-a[0],z=p[2]-a[2],d=u*q-v*w;if(Math.abs(d)<1e-10)return null;const t=(x*q-z*w)/d,s=(u*z-v*x)/d;return t>=-1e-7&&s>=-1e-7&&t+s<=1+1e-7?a[1]+(b[1]-a[1])*t+(c[1]-a[1])*s:null;};
export function suppressHillGateGeneric(segment,station){
 if(!segment)return false;if(segment.hillRoundaboutPhysical)return true;
 const s=segment.hillRoundaboutSource;return !!s&&(s.sourceFrom>0?station:segment.lengthMeters-station)<22;
}
function footprint(layouts){const cell=5,bins=new Map(),key=(x,z)=>Math.floor(x/cell)+':'+Math.floor(z/cell);for(const l of layouts.values()){if(!l.segment.hillRoundaboutPhysical)continue;for(const run of l.chunks.flatMap(c=>c.runs)){const step=(run.to-run.from)/run.steps;for(let i=1;i<=run.steps;i++){const a=l.row(run.from+(i-1)*step),b=l.row(run.from+i*step);for(const t of [[a.a,a.b,b.a],[a.b,b.b,b.a]]){const xs=t.map(q=>q[0]),zs=t.map(q=>q[2]);for(let x=Math.floor(Math.min(...xs)/cell);x<=Math.floor(Math.max(...xs)/cell);x++)for(let z=Math.floor(Math.min(...zs)/cell);z<=Math.floor(Math.max(...zs)/cell);z++){const k=x+':'+z;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(t);}}}}}return (x,z)=>{let y=null;for(const t of bins.get(key(x,z))??[]){const h=bary([x,0,z],...t);if(h!==null)y=y===null?h:Math.max(y,h);}return y;};}
const rowPoint=(layout,m,across=0)=>{const r=layout.row(clamp(m/layout.mapLength,0,1));return mix(r.a,r.b,(3.5-across)/7).slice(0,3);};
export function planHillGateWayfinding(graph,layouts,ground,nearest,occupied=[]){const plan=graph.hillGateRoundabout;if(!plan)return null;const cover=footprint(layouts),markings=[],signs=[],reservations=[];let rejected=0;
 function put(kind,segmentId,points){const p=points.map(v=>{const y=cover(v[0],v[2]);return y===null?null:[v[0],y+.012,v[2]];});if(p.some(x=>!x)){rejected++;return false;}const c=p[0].map((v,i)=>(v+p[1][i]+p[2][i])/3);if(cover(c[0],c[2])===null){rejected++;return false;}markings.push({kind,segmentId,points:p});return true;}
 const quad=(kind,id,a,b,c,d)=>{put(kind,id,[a,b,c]);put(kind,id,[a,c,d]);};
 const arrow=(l,m,across,sign)=>{const id=l.segment.id,p=(along,side)=>rowPoint(l,m+sign*along,across+side);quad('arrow',id,p(-1,-.12),p(-1,.12),p(.15,.12),p(.15,-.12));put('arrow',id,[p(.02,-.48),p(1,0),p(.02,.48)]);};
 // Thin edge line only on the real union boundary. Never stripe across an
 // inlet/exiting lane or around a fake isolated pavement patch.
 for(const l of layouts.values())if(l.segment.hillRoundaboutPhysical){const role=l.segment.hillRoundaboutPhysical;
  for(const side of [-1,1])for(let m=1;m<l.mapLength-1;m+=.65){const b=Math.min(m+.65,l.mapLength-1),outside=[m,(m+b)/2,b].map(s=>rowPoint(l,s,side*3.5));const v=l.segment.nativePoseAt((m+b)/2);const rx=-v.tz,rz=v.tx;if(outside.some(p=>cover(p[0]+side*.25*rx,p[2]+side*.25*rz)!==null))continue;quad('edge',l.segment.id,rowPoint(l,m,side*3.18),rowPoint(l,b,side*3.18),rowPoint(l,b,side*3.31),rowPoint(l,m,side*3.31));}
  if(role==='ring'&&l.mapLength>11)arrow(l,l.mapLength/2,0,1);
 }
 for(const arm of Object.values(plan.arms)){const l=layouts.get(arm.tailId);for(const off of [-2.7,-1.7,-.7])put('yield',l.segment.id,[rowPoint(l,3.8,off),rowPoint(l,3.0,off-.39),rowPoint(l,3.0,off+.39)]);arrow(l,8,-1.65,-1);arrow(l,8,1.65,1);
  for(const inbound of [true,false]){let found=null;for(const m of inbound?[14,17,20,24,28,32]:[8,11,14,18,22,26])for(const offset of [5.5,6.1,6.7,7.3]){if(found)continue;const pose=l.segment.nativePoseAt(m),side=inbound?-1:1,rx=-pose.tz,rz=pose.tx,x=pose.x+rx*offset*side,z=pose.z+rz*offset*side,y=ground(x,z),r=inbound?.60:1.04;if(!Number.isFinite(y))continue;
    if([...occupied,...reservations].some(o=>Number.isFinite(o.x)&&Number.isFinite(o.z)&&Math.hypot(o.x-x,o.z-z)<(Number(o.radius)||.8)+r+.35))continue;
    let clear=true;for(let k=0;k<8;k++){const a=k*Math.PI/4,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r,q=nearest(px,pz,18),h=ground(px,pz);if(cover(px,pz)!==null||(q&&q.d<4.2)||!Number.isFinite(h)||Math.abs(h-y)>.18){clear=false;break;}}
    if(clear){found={x,y,z,radius:r,arm:arm.id,inbound,station:m,offset,yaw:Math.atan2(pose.tx,pose.tz)+(inbound?0:Math.PI),text:names[arm.id]};reservations.push(found);}}
   if(!found)throw Error('Hill Gate no safe sign placement for '+arm.id+' '+inbound);signs.push(found);
  }
 }
 return {markings,signs,reservations,cover,stats:{triangles:markings.length,rejected,signs:signs.length,edge:markings.filter(m=>m.kind==='edge').length,arrow:markings.filter(m=>m.kind==='arrow').length,yield:markings.filter(m=>m.kind==='yield').length}};
}
export function mountHillGateWayfinding(THREE,scene,plan,canvas2d){const group=new THREE.Group();group.name='Hill Gate intentional wayfinding';const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(plan.markings.flatMap(m=>m.points.flat())),3));geom.computeVertexNormals();const paint=new THREE.Mesh(geom,new THREE.MeshStandardMaterial({color:0xe9e9dc,roughness:.92,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}));paint.name='Hill Gate road direction and yield paint';paint.receiveShadow=true;group.add(paint);
 const poleMat=new THREE.MeshStandardMaterial({color:0x939b9c,metalness:.45,roughness:.72}),poleGeo=new THREE.CylinderGeometry(.055,.065,2.1,8);
 for(const s of plan.signs){const pole=new THREE.Mesh(poleGeo,poleMat);pole.position.set(s.x,s.y+1.03,s.z);pole.name='Hill Gate grounded sign pole';pole.castShadow=true;group.add(pole);const [canvas,c]=canvas2d(512,s.inbound?512:192);c.clearRect(0,0,canvas.width,canvas.height);
  if(s.inbound){c.fillStyle='#fff';c.strokeStyle='#c43430';c.lineWidth=28;c.beginPath();c.moveTo(98,18);c.lineTo(414,18);c.lineTo(256,276);c.closePath();c.fill();c.stroke();c.fillStyle='#1454a0';c.beginPath();c.arc(256,383,112,0,2*Math.PI);c.fill();c.strokeStyle='#fff';c.lineWidth=15;for(let i=0;i<3;i++){const a=-Math.PI/2+i*2*Math.PI/3;c.beginPath();c.arc(256,383,62,a,a-1.30,true);c.stroke();const x=256+62*Math.cos(a-1.30),y=383+62*Math.sin(a-1.30),t=a-1.30-Math.PI/2;c.fillStyle='#fff';c.beginPath();c.moveTo(x+Math.cos(t)*22,y+Math.sin(t)*22);c.lineTo(x+Math.cos(t+2.25)*20,y+Math.sin(t+2.25)*20);c.lineTo(x+Math.cos(t-2.25)*20,y+Math.sin(t-2.25)*20);c.fill();}}
  else{c.fillStyle='#153f72';c.fillRect(2,2,508,188);c.strokeStyle='#f6f7ee';c.lineWidth=9;c.strokeRect(9,9,494,174);c.textAlign='center';c.textBaseline='middle';c.fillStyle='#f6f7ee';c.font='bold 40px sans-serif';c.fillText(s.text,256,64,465);c.font='bold 67px sans-serif';c.fillText('↑',256,133);}
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;const board=new THREE.Mesh(new THREE.PlaneGeometry(s.inbound?.95:1.8,s.inbound?.95:.675),new THREE.MeshStandardMaterial({map:tex,transparent:s.inbound,alphaTest:s.inbound?.5:0,side:THREE.FrontSide,roughness:.88}));board.position.set(s.x,s.y+1.65,s.z);board.rotation.y=s.yaw;board.name='Hill Gate '+(s.inbound?'yield and circulation':'exit '+s.text);group.add(board);
 }
 scene.add(group);return group;}
