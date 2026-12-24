import { GABLE_PROFILES, leuvenHouseDesign } from './leuven-house-design.js?v=1';
// Relax the steep visual shoulders around Leuven without modifying its route.
// Carry the local measured road elevation into low rolling terrain, then
// return smoothly to the general world terrain over several hundred metres.
export function softenLeuvenTerrain({heights,gridSize,worldSize,samples,nearest}){
 const source=samples.filter(p=>p.segmentId==='leuven-city-route'&&p.segmentProgressMeters<=1500);
 if(!source.length)return 0;
 const candidates=[];
 for(const a of source)if(!candidates.length||a.segmentProgressMeters-candidates.at(-1).segmentProgressMeters>=18)candidates.push(a);
 const step=worldSize/gridSize,half=worldSize/2,reach=520,span=gridSize+1;
 const grid=(value)=>Math.max(0,Math.min(gridSize,Math.floor((value+half)/step)));
 const bounds=axis=>[grid(Math.min(...candidates.map(p=>p[axis]))-reach),grid(Math.max(...candidates.map(p=>p[axis]))+reach)];
 const [x0,x1]=bounds('x'),[z0,z1]=bounds('z');
 const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
 let changed=0;
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const x=ix*step-half,z=iz*step-half,k=iz*span+ix;
  let d2=reach*reach,best;
  for(const a of candidates){const dist=(a.x-x)**2+(a.z-z)**2;if(dist<d2){d2=dist;best=a;}}
  if(!best||heights[k]<-4)continue;
  const road=nearest(x,z,20);
  if(road && (road.d<8 || (road.d<18&&samples[road.i]?.segmentId!=='leuven-city-route')))continue;
  const d=Math.sqrt(d2);
  const w=smooth(7,46,d)*(1-smooth(112,reach,d))*(1-smooth(1270,1490,best.segmentProgressMeters));
  if(w<=0)continue;
  const local=best.y-.55+1.6*Math.sin(x/111)*Math.sin(z/98)+1.15*Math.sin((x+z)/151);
  heights[k]+=w*(local-heights[k]); changed++;
 }
 return changed;
}
// First Leuven streetscape. The trainer route is read-only: side lanes are visual.
export function planLeuvenNeighborhood({samples,nearest,ground}) {
 const road=samples.filter(p=>p.segmentId==='leuven-city-route');
 const buildings=[],strips=[],signs=[],branches=[],animals=[],lamps=[],squares=[],villageNodes=[],secondary=[];
 const clear=(x,z,gap=5)=>((nearest(x,z,24)?.d)??24)>=gap;
 const project=(p,a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z,q=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  const x=a.x+q*dx,z=a.z+q*dz;return {x,z,y:a.y+q*(b.y-a.y),d:Math.hypot(p.x-x,p.z-z),q};
 };
 const toward=(p,n,d,t=0)=>({x:p.x+d*n.x+t*p.tx,z:p.z+d*n.z+t*p.tz});
 if(road.length<60)return {buildings,strips,signs,branches,animals,lamps,squares,villageNodes,secondary};
 const normal=(p,side)=>({x:-p.tz*side,z:p.tx*side});
 const offset=(p,n,d)=>({x:p.x+n.x*d,z:p.z+n.z*d});
 const closest=d=>road.reduce((best,p)=>Math.abs(p.segmentProgressMeters-d)<Math.abs(best.segmentProgressMeters-d)?p:best,road[0]);
 const spans=[[70,240],[465,650],[980,1190]];
 for(let k=0;k<spans.length;k++){
  const [a,b]=spans[k],side=k%2?-1:1;
  let branchStation=null;
  for(let d=(a+b)/2-18;d<=(a+b)/2+18;d+=8){
   const p=closest(d), n=normal(p,side);
   if(branches.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<32)) continue;
   const slices=[];
   for(let j=0;j<=12;j++){
    const dist=3.56+j*2.7;
    const edge=(sideSign)=>{const s=offset(p,n,dist);const w=Math.min(2.35,1.3+j*.34);s.x+=p.tx*w*sideSign;s.z+=p.tz*w*sideSign;
      s.y=j===0?p.y+.03:ground(s.x,s.z)+.065;
      return s;};
    slices.push([edge(-1),edge(1)]);
   }
   if(slices.some((slice,j)=>slice.some(v=>!clear(v.x,v.z,j===0?3.43:Math.min(5.3,3.8+j*.8))||!Number.isFinite(v.y))))continue;
   if(slices.some((s,j)=>j>0&&Math.abs((s[0].y+s[1].y-slices[j-1][0].y-slices[j-1][1].y)/2)>1.8))continue;
   strips.push({kind:'branch',slices});branches.push({station:p.segmentProgressMeters,x:p.x,z:p.z,tx:p.tx,tz:p.tz,nx:n.x,nz:n.z});
   const s=offset(p,n,7.15);s.x+=p.tx*3.6;s.z+=p.tz*3.6;
   signs.push({...s,y:ground(s.x,s.z),yaw:Math.atan2(-n.x,-n.z)});
   if(clear(s.x,s.z,6))lamps.push({...s,y:ground(s.x,s.z),yaw:Math.atan2(-n.x,-n.z)});
   branchStation=p.segmentProgressMeters;break;
  }
  for(const verge of [side,-side]){
   // Walkway stays outside the playable edge and breaks at the side-street mouth.
   let walkway=[];const frontage=[];
   const flush=()=>{if(walkway.length>=3){strips.push({kind:'walk',slices:walkway});for(let i=1;i<walkway.length;i++)frontage.push([walkway[i-1][1],walkway[i][1]]);}walkway=[];};
   for(const p of road.filter(p=>p.segmentProgressMeters>=a&&p.segmentProgressMeters<=b)){
    if(verge===side && branchStation!==null && Math.abs(p.segmentProgressMeters-branchStation)<5.5){flush();continue;}
    const n=normal(p,verge), slice=[4.02,5.2].map(m=>{const s=offset(p,n,m);return {...s,y:ground(s.x,s.z)+.065};});
    if(slice.some(v=>!clear(v.x,v.z,3.95))||walkway.length&&Math.abs(slice[0].y-walkway.at(-1)[0].y)>1.3){flush();continue;}
    walkway.push(slice);
   }
   flush();
   for(let d=a+10;d<b-6;d+=k===2?14:10){
    const p=closest(d),n=normal(p,verge),lot=Math.round((d-a)/10),design=leuvenHouseDesign(lot,k,verge),width=design.width,depth=6.9+(d%3)*.42;
    if(verge===side&&branchStation!==null&&Math.abs(p.segmentProgressMeters-branchStation)<8)continue;
    const style=(lot+2*k+(verge<0?2:0))%6;
    if((lot+k)%11===6){
     const patio=offset(p,n,7.8);
     if(clear(patio.x,patio.z,7.1))squares.push({...patio,y:ground(patio.x,patio.z),yaw:Math.atan2(-n.x,-n.z)});
     continue;
    }
    const setback=7.65,center=offset(p,n,setback+depth/2),height=design.height;
    const front=[-1,1].map(s=>toward(p,n,setback,s*(width/2+.12)));
    const back=[-1,1].map(s=>toward(p,n,setback+depth,s*(width/2+.12)));
    const mid=toward(p,n,setback+depth*.5);
    const doorway=toward(p,n,setback-.075,-verge*width*design.door);
    const frontagePoint=frontage.map(([a,b])=>project(doorway,a,b)).sort((a,b)=>a.d-b.d)[0];
    if(!frontagePoint||frontagePoint.d<1.6||frontagePoint.d>3.4)continue;
    const directionDot=((frontagePoint.x-doorway.x)*-n.x+(frontagePoint.z-doorway.z)*-n.z)/frontagePoint.d;
    if(directionDot<.9)continue;
    const corners=[...front,...back];
    const edgeSamples=[...corners,doorway,mid];
    // Consume nearest() immediately: the route index deliberately reuses its result.
    if(!edgeSamples.every((v,i)=>{
      const near=nearest(v.x,v.z,24);
      return near&&near.d>=(i<2?6.95:6.8)&&(i>=2||near.d<=8.35)&&
        samples[near.i]?.segmentId===p.segmentId&&Math.abs(near.segmentProgressMeters-p.segmentProgressMeters)<17;
    }))continue;
    if(branches.some(q=>Math.hypot(q.x-center.x,q.z-center.z)<18))continue;
    const ys=edgeSamples.map(v=>ground(v.x,v.z)), low=Math.min(...ys),high=Math.max(...ys);
    if(!Number.isFinite(low)||high-low>.64||Math.abs(ys[0]-ys[1])>.36)continue;
    const y=high+.04,stepHeight=y+(.08)-frontagePoint.y;
    if(stepHeight<-.28||stepHeight>Math.min(.59,frontagePoint.d*.22))continue;
    const approach=[{...frontagePoint},{x:(frontagePoint.x+doorway.x)*.5,z:(frontagePoint.z+doorway.z)*.5,y:(frontagePoint.y+y)*.5+.02},{...doorway,y:y+.065}];
    if(approach.some(q=>q.y-ground(q.x,q.z)>.41||q.y-ground(q.x,q.z)<.015))continue;
    if(buildings.some(q=>Math.hypot(q.x-center.x,q.z-center.z)<(q.width+width)/2+1.55))continue;
    buildings.push({...center,y,foundationLow:low-.04,width,depth,height,yaw:Math.atan2(-n.x,-n.z),station:p.segmentProgressMeters,front,back,doorway,approach,palette:buildings.length%6,featured:design.profile==='klokgevel'&&lot%3===0,style,design});
   }
  }
  for(const d of [a+26,a+79,a+132]){
   const p=closest(d),n=normal(p,side);
   if(branchStation!=null&&Math.abs(branchStation-p.segmentProgressMeters)<9)continue;
   const s=offset(p,n,5.95);if(clear(s.x,s.z,5.6))lamps.push({...s,y:ground(s.x,s.z),yaw:Math.atan2(-n.x,-n.z)});
  }
 }
 // Three readable places, all accessed from the existing side-street axis.
 const source=branches.find(b=>b.station>=400&&b.station<800)||branches[0];
 const next=branches.find(b=>b.station>=900)||branches[1];
 function site(b,{along,lateral,across,depth,kind}){
  if(!b)return null;
  const side=Math.sign(lateral),foot=(l,t)=>({x:b.x+b.nx*l+b.tx*t,z:b.z+b.nz*l+b.tz*t});
  const center=foot(along,lateral);
  const corners=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([u,v])=>foot(along+across*u/2,lateral+depth*v/2));
  if(corners.some(p=>!clear(p.x,p.z,9)))return null;
  const ys=corners.map(v=>ground(v.x,v.z)),hi=Math.max(...ys),low=Math.min(...ys);
  if(!Number.isFinite(hi)||hi-low>(kind==='plaza'?1.1:.82))return null;
  if(buildings.some(a=>Math.hypot(a.x-center.x,a.z-center.z)<(Math.max(across,depth)+a.width)/2+.6))return null;
  const door=foot(along,lateral-side*depth/2),path=foot(along,side*2.35);
  const y=hi+.04, gap=Math.hypot(door.x-path.x,door.z-path.z);
  path.y=ground(path.x,path.z)+.065;
  if(!Number.isFinite(path.y)||gap<.65||gap>8||Math.abs(y-path.y)>1.05)return null;
  return {...center,kind,station:b.station,y,width:across,depth,yaw:Math.atan2(-b.tx*side,-b.tz*side),
    foundationLow:low-.04,corners,doorway:door,approach:[path,{x:(path.x+door.x)/2,z:(path.z+door.z)/2,y:(path.y+y)/2+.03},{...door,y:y+.065}]};
 }
 const select=(b,config)=>[1,-1].map(side=>site(b,{...config,lateral:config.lateral*side})).find(Boolean);
 const plaza=select(source,{along:15.5,lateral:7.65,across:8.2,depth:7.2,kind:'plaza'});
 if(plaza)villageNodes.push(plaza);
 const workshop=select(source,{along:29,lateral:10.1,across:8,depth:10,kind:'workshop'});
 if(workshop)villageNodes.push(workshop);
 if(next){
  for(const [i,d] of [15.8,23.1,30.4].entries()){
   const second=site(next,{along:d,lateral:7.25,across:5.7,depth:6,kind:'second-row'});
   if(second){const design=leuvenHouseDesign(i,2,1,{secondary:true});secondary.push({...second,height:design.height,palette:(i+2)%6,style:i===1?4:2,featured:false,design});}
  }
 }
 // Small herds stay in open verge patches, not the dwellings or side-street mouths.
 for(const site of [{a:260,b:418,side:1,kind:'dwerggeit',size:.78},{a:705,b:900,side:-1,kind:'konijn-wildkleur',size:.33}]){
  for(let d=site.a+16;d<site.b && !animals.some(a=>a.kind===site.kind);d+=14){
   const p=closest(d),n=normal(p,site.side);
   for(const side of [site.side,-site.side]){
    const v=side===site.side?n:normal(p,side);
    const positions=(site.kind==='dwerggeit'?[-3,0,3]:[-1.2,1.3]).map((a,i)=>{
      const x=p.x+v.x*(8.2+i*.55)+a*p.tx,z=p.z+v.z*(8.2+i*.55)+a*p.tz;
      return {x,z,y:ground(x,z),yaw:Math.atan2(-v.x,-v.z)+.68*i,station:p.segmentProgressMeters,kind:site.kind,size:site.size};
    });
    if(positions.some(a=>!Number.isFinite(a.y)||Math.abs(a.y-p.y)>2.25||
       !clear(a.x,a.z,7)||buildings.some(b=>Math.hypot(a.x-b.x,a.z-b.z)<9)||
       branches.some(b=>Math.hypot(a.x-b.x,a.z-b.z)<16)))continue;
    animals.push(...positions);break;
   }
  }
 }
 return {buildings,strips,signs,branches,animals,lamps,squares,villageNodes,secondary};
}
export function mountLeuvenNeighborhood(T,scene,plan,ground,renderer=null,camera=null) {
 const base=new T.Group();base.name='Leuven — rijhuizen, voetpaden en zijstraten';scene.add(base);
 const facade=new T.Group(),details=new T.Group();base.add(facade,details);
 const material=(color,roughness=.88)=>new T.MeshStandardMaterial({color,roughness});
 const brickMap=()=>{
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=320;
  const c=canvas.getContext('2d'); if(!c)return null;
  c.fillStyle='#a9a49a';c.fillRect(0,0,384,320);
  for(let row=0;row<32;row++)for(let col=-1;col<20;col++){
   const x=col*20+(row%2)*10,y=row*10;
   const shade=178+((row*43+col*61)%53+53)%53;
   c.fillStyle='rgb('+shade+','+(shade-6)+','+(shade-11)+')';c.fillRect(x+1.15,y+1.05,18.3,8.35);
   c.fillStyle='rgba(255,255,255,.13)';c.fillRect(x+1.3,y+1.2,17.4,.75);
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return texture;
 };
 const bricks=brickMap();
 const walls=['#c98e74','#b4806f','#ddbf9e','#bc674c','#cd9b7e','#edddbc'].map(x=>{const m=material(x);m.map=bricks;return m;});
 const roof=[material('#624444'),material('#57484a'),material('#7c4c42')], glass=material('#333f43',.34), stone=material('#afa59c'), door=material('#55473d'), metal=material('#e2d0b8');
 const geo=new T.BoxGeometry(1,1,1);
 const warmGlass=glass.clone();warmGlass.emissive.set(0xff9f40);warmGlass.emissiveIntensity=0;
 function box(group,mat,x,y,z,w,h,d){
  const q=new T.Mesh(geo,mat);q.position.set(x,y,z);q.scale.set(w,h,d);q.receiveShadow=true;group.add(q);return q;
 }
 const poles=[],nearBuildings=[],gableCache=new Map(),gableCapCache=new Map();
 function gableGeometry(name){
  if(gableCache.has(name))return gableCache.get(name);
  const pts=GABLE_PROFILES[name], shape=new T.Shape();
  pts.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{depth:.075,bevelEnabled:false,steps:1});
  gableCache.set(name,geo);
  // A single mesh for the edge trim instead of one scene object per stair step.
  const positions=[],indices=[];
  for(const [x,y] of pts)positions.push(x,y+.028,.08,x,y-.027,.08);
  for(let i=0;i<pts.length-1;i++){const j=i*2;indices.push(j,j+2,j+1,j+1,j+2,j+3);}
  const trim=new T.BufferGeometry();trim.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  trim.setIndex(indices);trim.computeVertexNormals();gableCapCache.set(name,trim);
  return geo;
 }
 const gableTrim=material('#cbbba3');gableTrim.side=T.DoubleSide;
 const sideGables=new T.MeshStandardMaterial({color:'#82716a',roughness:.92,side:T.DoubleSide});
 const roofGable=new T.Shape();roofGable.moveTo(-.5,0);roofGable.lineTo(0,1);roofGable.lineTo(.5,0);roofGable.closePath();
 const roofGableGeo=new T.ShapeGeometry(roofGable);
 const mansardGable=new T.Shape();mansardGable.moveTo(-.5,0);mansardGable.lineTo(-.26,.7);mansardGable.lineTo(0,1);mansardGable.lineTo(.26,.7);mansardGable.lineTo(.5,0);mansardGable.closePath();
 const mansardGableGeo=new T.ShapeGeometry(mansardGable), creamTrim=material('#dad1be');
 for(const a of [...plan.buildings,...plan.secondary]){
  const g=new T.Group(), fine=new T.Group();g.position.set(a.x,a.y,a.z);g.rotation.y=a.yaw;base.add(g);g.add(fine);poles.push(fine);nearBuildings.push(g);
  const {width:w,depth:d,height:h,palette:i,style,design}=a,front=d/2;
  const trim=style===4 ? creamTrim : stone;
  box(g,walls[i],0,h/2,.01,w,h,d);
  const plinth=.12+Math.max(0,a.y-a.foundationLow);
  box(g,stone,0,.12-plinth/2,.02,w+.11,plinth,d+.1);
  const roofMat=roof[i%3], roofRise=design.rise*.82;
  const chimneyH=h+(design.roof==='platdak'?.19:roofRise);
  if(design.roof==='platdak'){
   box(g,roofMat,0,h+.075,0,w+.08,.15,d+.15);
   for(const side of [-1,1])box(g,roofMat,side*w*.505,h+.16,0,.115,.22,d+.14);
  }else{
   // Roof ridge goes away from the street, so the real crown stays visible in POV.
   const span=w/2+.17;
   function plane(side,x1,x2,y1,y2){
    const dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy);
    const o=box(g,roofMat,side*(x1+x2)/2,(y1+y2)/2,-.09,length,.115,d+.1);
    o.rotation.z=side*Math.atan2(dy,dx);
   }
   for(const side of [-1,1]){
    if(design.roof==='mansarde'){
     plane(side,0,span*.52,h+roofRise,h+roofRise*.7);
     plane(side,span*.52,span,h+roofRise*.7,h);
    }else plane(side,0,span,h+roofRise,h);
   }
   const back=new T.Mesh(design.roof==='mansarde'?mansardGableGeo:roofGableGeo,sideGables);back.position.set(0,h,-d/2);back.scale.set(w,roofRise,1);g.add(back);
  }
  const crown=new T.Mesh(gableGeometry(design.profile),walls[i]);crown.position.set(0,h-.008,front-.05);
  crown.scale.set(w,design.rise,2.4);g.add(crown);
  const cap=new T.Mesh(gableCapCache.get(design.profile),gableTrim);cap.position.set(0,h-.005,front+.10);
  cap.scale.set(w,design.rise,1);fine.add(cap);
  if(design.stories===2&&design.roof!=='platdak')box(g,roofMat,w*.26,chimneyH+.06,-.6,.57,.97,.59);
  const doorX=w*design.door;
  box(g,door,doorX,1.10,front+.027,.83,2.05,.07);
  const rows=design.stories===2?[design.lower,design.upper]:[design.lower];
  for(let floor=0;floor<rows.length;floor++)for(const u of rows[floor]){
   const y=floor?h*.77:1.55,x=w*u;
   box(g,trim,x,y,front+.015,.84,1.2,.08);box(g,((a.style*3+Math.round(a.station)+Math.round(x*11+y*19))%7+7)%7<3?warmGlass:glass,x,y,front+.061,.72,1.02,.035);
   box(fine,metal,x,y,front+.088,.04,1.02,.015);box(fine,metal,x,y+.09,front+.09,.72,.036,.015);
   box(fine,stone,x,y-.56,front+.09,.94,.13,.21);
  }
  if(design.stories===2)box(fine,stone,0,h*.54,front+.025,w+.06,.115,.14);
  box(fine,stone,0,h-.06,front+.045,w+.13,.14,.22);
  if(style===1||style===5){for(const x of [-w*.36,w*.36])box(fine,door,x,design.stories===2?h*.77:1.55,front+.09,.28,1.13,.052);}
  if(style===2||style===4){
   box(fine,trim,doorX,1.14,front+.057,1.08,2.38,.05);box(fine,door,doorX,1.1,front+.089,.84,2.02,.054);
   const accent=box(fine,roof[i%3],doorX,2.35,front+.18,1.19,.08,.56);accent.rotation.x=.22;
  }
  if(a.featured)facade.userData[a.station+':'+a.yaw]={g,a};
 }
 const curbs=[];
 const asphalt=material('#505156'),walkMaterial=material('#9a9384'),edgeMaterial=material('#c5b7a4'),paint=material('#d9d4c2'),hedge=material('#486337');
 const paverCanvas=document.createElement('canvas');paverCanvas.width=paverCanvas.height=128;
 const paving=paverCanvas.getContext('2d');
 if(paving){
  paving.fillStyle='#78746a';paving.fillRect(0,0,128,128);
  for(let row=0;row<8;row++)for(let col=-1;col<4;col++){
   paving.fillStyle=['#a69b89','#b0a392','#a39684','#b6aa99'][(row+col+4)%4];
   paving.fillRect(col*32+(row%2)*16+1,row*16+1,30.5,14.6);
  }
  const tex=new T.CanvasTexture(paverCanvas);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;walkMaterial.map=tex;
 }
 // Small paths connect visible street-side doors to the outer pavement edge.
 const entryPositions=[],entryIndices=[];
 for(const a of [...plan.buildings,...plan.secondary,...plan.villageNodes]){
  const first=a.approach[0],last=a.approach.at(-1),d=Math.hypot(last.x-first.x,last.z-first.z)||1;
  const nx=-(last.z-first.z)/d*.42,nz=(last.x-first.x)/d*.42,offset=entryPositions.length/3;
  for(const p of a.approach)entryPositions.push(p.x-nx,p.y+.006,p.z-nz,p.x+nx,p.y+.006,p.z+nz);
  for(let i=0;i<2;i++){const j=offset+i*2;entryIndices.push(j,j+2,j+1,j+1,j+2,j+3);}
 }
 if(entryIndices.length){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(entryPositions,3));g.setIndex(entryIndices);g.computeVertexNormals();
  const mat=material('#928879');mat.side=T.DoubleSide;
  const m=new T.Mesh(g,mat);m.receiveShadow=true;base.add(m);
 }
 for(const s of plan.strips){
  const positions=[],indices=[],uv=[];
  let along=0;for(let i=0;i<s.slices.length;i++){
   const row=s.slices[i];if(i){const prev=s.slices[i-1][0];along+=Math.hypot(row[0].x-prev.x,row[0].z-prev.z);}
   row.forEach((v,j)=>{positions.push(v.x,v.y,v.z);uv.push(j,along/2);});
   if(i && s.kind==='walk'){
    const a=s.slices[i-1][0],b=row[0],length=Math.hypot(b.x-a.x,b.z-a.z);
    curbs.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2-.035,z:(a.z+b.z)/2,length,pitch:Math.atan2(a.y-b.y,length),yaw:Math.atan2(b.x-a.x,b.z-a.z)});
   }
  }
  for(let i=0;i<s.slices.length-1;i++){const j=i*2;indices.push(j,j+2,j+1,j+1,j+2,j+3);}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  // Both verge strips wind opposite ways on the two sides. Normalize normals upwards.
  const norm=geometry.getAttribute('normal');if(norm.getY(0)<0){for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];geometry.setIndex(indices);geometry.computeVertexNormals();}
  const m=new T.Mesh(geometry,s.kind==='branch'?asphalt:walkMaterial);m.receiveShadow=true;base.add(m);
  if(s.kind==='branch'){
   const [l,r]=s.slices[1],forward=s.slices[2][0],yaw=Math.atan2(forward.x-l.x,forward.z-l.z);
   for(let i=0;i<5;i++){
    const u=.13+.185*i,x=l.x+(r.x-l.x)*u,z=l.z+(r.z-l.z)*u,y=l.y+(r.y-l.y)*u;
    const stripe=box(base,paint,x,y+.015,z,.27,.025,1.32);stripe.rotation.y=yaw;
   }
   for(const side of [0,1]){
    const a=s.slices[1][side],b=s.slices[3][side];
    const curb=box(base,edgeMaterial,(a.x+b.x)/2,(a.y+b.y)/2+.035,(a.z+b.z)/2,.11,.14,Math.hypot(a.x-b.x,a.z-b.z));
    curb.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);
   }
  }
 }
 if(curbs.length){
  const mesh=new T.InstancedMesh(geo,edgeMaterial,curbs.length), dummy=new T.Object3D();
  curbs.forEach((v,i)=>{dummy.position.set(v.x,v.y,v.z);dummy.scale.set(.12,.17,v.length+.02);dummy.rotation.set(v.pitch,v.yaw,0,'YXZ');dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
  mesh.computeBoundingSphere();mesh.receiveShadow=true;base.add(mesh);
 }
 for(const p of plan.squares){
  const g=new T.Group();g.position.set(p.x,p.y,p.z);g.rotation.y=p.yaw;base.add(g);
  box(g,walkMaterial,0,.07,0,4,.09,3.8);
  box(g,hedge,0,.53,-1.62,3.9,.95,.43);
  box(g,hedge,-1.74,.44,.03,.43,.75,2.6);
 }
 const workshopObjects=[];
 for(const a of plan.villageNodes){
  const g=new T.Group(),{width:w,depth:d}=a;
  g.position.set(a.x,a.y,a.z);g.rotation.y=a.yaw;base.add(g);nearBuildings.push(g);
  if(a.kind==='plaza'){
   const points=a.corners.map(p=>[p.x,(ground?.(p.x,p.z)??a.y)+.07,p.z]).flat();
   const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
   geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,0,3,4,0,4,3],2));geometry.setIndex([0,2,1,1,2,3]);geometry.computeVertexNormals();
   const stoneMat=walkMaterial.clone();stoneMat.side=T.DoubleSide;
   const square=new T.Mesh(geometry,stoneMat);square.receiveShadow=true;base.add(square);
   g.position.y=ground?.(a.x,a.z)??a.y;
   box(g,hedge,-w*.44,.5,-d*.39,.56,.8,1.8);
   box(g,stone,w*.24,.23,-d*.21,1.75,.39,1.75);
   // A compact paver square remains recognisable even without fine props.
   const plinth=box(g,edgeMaterial,w*.24,.56,-d*.21,.65,.42,.65);
   plinth.rotation.y=.35;
  }else if(a.kind==='workshop'){
   const h=3.65,front=d/2;
   box(g,walls[3],0,h/2,0,w,h,d);
   box(g,stone,0,.06,0,w+.1,.18,d+.1);
   box(g,roof[0],0,h+.25,0,w+.32,.42,d+.34);
   box(g,door,0,1.3,front+.045,2.1,2.5,.1);
   for(const z of [-2.7,2.7])for(const x of [-1,1]){
    box(g,stone,x*2.56,2.12,z,1.45,1.54,.15);
   }
   for(const x of [-1,1]){
    box(g,glass,x*2.62,2.075,front+.053,1.34,1.28,.074);
    box(g,metal,x*2.62,2.075,front+.097,.034,1.27,.022);
   }
   box(g,stone,0,3.10,front+.066,w*.86,.11,.14);
   box(g,walls[1],w*.37,h+.85,-d*.29,.63,2.3,.65);
   workshopObjects.push({g,a});
  }
 }
 let added=false,wanted=0,modelLoadPromise=null,animalLoadPromise=null;
 const prewarmInstances=[];
 const importModels=async()=>{
  if(added)return;added=true;
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const loader=new GLTFLoader();
  for(const [name,places] of [['klokgevel',Object.values(facade.userData)],['wegwijzer',plan.signs],['lantaarn',plan.lamps],['bank',[...plan.squares,...plan.villageNodes.filter(a=>a.kind==='plaza').map(a=>({...a,x:a.x-1.6,z:a.z-1.3,y:(ground?.(a.x-1.6,a.z-1.3)??a.y)+.08}))]],['laadpoort',workshopObjects],['zaagtand',workshopObjects]]){
   try {
    if(!places.length)continue;
    const {scene:model}=await loader.loadAsync(new URL('./leuven-streets/'+name+'-Lite.glb',import.meta.url).href);
    if(name==='klokgevel'){
     const templates=[];
     for(const {g,a} of places){
      const clone=model.clone(true);const yScale=a.design.rise/1.82;clone.scale.set(a.width/7.2,yScale,.76);clone.position.set(0,a.height+a.design.rise-2.54*yScale,a.depth/2+.12);g.add(clone);templates.push(clone);
     }
     details.userData.facades=templates;for(const m of templates)m.visible=wanted>=65;
    }else if(name==='laadpoort'||name==='zaagtand'){
     model.updateMatrixWorld(true);
     const bounds=new T.Box3().setFromObject(model),sz=bounds.getSize(new T.Vector3()),c=bounds.getCenter(new T.Vector3());
     if(sz.x<=0||sz.y<=0||sz.z<=0)continue;
     const mounted=details.userData.industry ||= [];
     for(const {g,a} of places){
      const clone=model.clone(true), roof=name==='zaagtand';
      const scale=roof?[a.width*.76/sz.x,1.13/sz.y,a.depth*.72/sz.z]:[2.25/sz.x,2.55/sz.y,.32/sz.z];
      clone.scale.set(...scale);clone.position.set(-c.x*scale[0],(roof?3.99:.075)-bounds.min.y*scale[1],(roof?0:a.depth/2+.18)-c.z*scale[2]);
      g.add(clone);clone.visible=wanted>=65;mounted.push(clone);
      if(name==='laadpoort')prewarmInstances.push({name,model:clone,skeleton:false});
     }
    }else{
     model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model),h=bounds.max.y-bounds.min.y;
     for(const a of places){
      const q=model.clone(true),target=name==='lantaarn'?3.4:name==='bank'?.92:2.5;
      const scale=h>0?target/h:1;
      q.scale.setScalar(scale);q.position.set(a.x,a.y-bounds.min.y*scale+(name==='bank'?.1:0),a.z);q.rotation.y=a.yaw;
      details.add(q);
     }
    }
   }catch{/* The local scene keeps its procedural façades and sidewalks. */}
  }
 };
 const fence=new T.Group();base.add(fence);
 const paddock=plan.animals.filter(a=>a.kind==='dwerggeit');
 if(paddock.length>=2){
  const a=paddock[0],b=paddock.at(-1),l=Math.hypot(a.x-b.x,a.z-b.z);
  const x=(a.x+b.x)/2-Math.sin(a.yaw)*2.1,z=(a.z+b.z)/2-Math.cos(a.yaw)*2.1;
  const g=new T.Group();g.position.set(x,ground?.(x,z)??a.y,z);g.rotation.y=Math.atan2(a.x-b.x,a.z-b.z);fence.add(g);
  for(const p of [-l/2,0,l/2])box(g,door,0,.47,p,.125,.88,.13);
  for(const y of [.32,.64])box(g,door,0,y,0,.10,.12,l+.13);
 }
 const fauna=new T.Group();fauna.name='Leuven — originele SleutelStad-dieren';base.add(fauna);
 const animals=[];let requestedAnimals=false,skeletonClone=null;
 async function importAnimals(){
  if(requestedAnimals||!plan.animals.length)return;requestedAnimals=true;
  const [{GLTFLoader},{clone}]=await Promise.all([import('three/addons/loaders/GLTFLoader.js'),import('three/addons/utils/SkeletonUtils.js')]);
  skeletonClone=clone;
  const loader=new GLTFLoader();
  for(const kind of new Set(plan.animals.map(a=>a.kind))){
   try{
    const glb=await loader.loadAsync(new URL('./leuven-streets/'+kind+'.glb',import.meta.url).href);
    glb.scene.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(glb.scene),h=bounds.max.y-bounds.min.y;
    if(!Number.isFinite(h)||h<=0)continue;
    for(const a of plan.animals.filter(a=>a.kind===kind)){
     const actor=new T.Group(),model=clone(glb.scene),scale=a.size/h;
     actor.name=kind;actor.position.set(a.x,a.y,a.z);actor.rotation.y=a.yaw;actor.scale.setScalar(scale);model.position.y-=bounds.min.y;actor.add(model);fauna.add(actor);actor.visible=false;
     if(kind==='dwerggeit')prewarmInstances.push({name:kind,model:actor,skeleton:true});
     const clip=glb.animations.find(c=>kind==='dwerggeit'?/Stap$/.test(c.name):/Rust$/.test(c.name));
     const mixer=clip?new T.AnimationMixer(model):null;if(mixer)mixer.clipAction(clip).play();
     animals.push({...a,actor,mixer,index:animals.length});
    }
   }catch{/* Wildlife is additive; failed models never block opening a ride. */}
  }
 }
 const ensureModels=()=>modelLoadPromise??=(importModels().catch(()=>{}));
 const ensureAnimals=()=>animalLoadPromise??=(importAnimals().catch(()=>{}));
 async function prewarmRouteDetail({signal=null,deadlineMs=5000}={}){
  if(!renderer||!camera)return {skipped:'renderer-or-camera-unavailable'};
  const started=performance.now();
  if(signal?.aborted)return {skipped:'cancelled-before-assets'};
  await Promise.all([ensureModels(),ensureAnimals()]);
  if(signal?.aborted)return {skipped:'cancelled-after-assets'};
  // Do not begin shader compilation if the asset stage already exceeded the
  // boot budget. Compilation itself is not cancellable in WebGL.
  if(performance.now()-started>deadlineMs)return {skipped:'asset-budget-exceeded',elapsedMs:+(performance.now()-started).toFixed(1)};
  if(!prewarmInstances.length)return {skipped:'no-target-instances',elapsedMs:+(performance.now()-started).toFixed(1)};
  const stage=new T.Scene();stage.environment=scene.environment;stage.fog=scene.fog;
  scene.traverse(o=>{if(o.isLight)stage.add(o.clone());});
  // Compile the actual high-detail lighting signature (one directional sun,
  // one spot/headlamp, one hemisphere) in this temporary scene. The live scene
  // lights and their intensity are never touched; this also covers a time-mode
  // transition whose first visible object would otherwise need a new variant.
  let dir=stage.children.find(o=>o.isDirectionalLight),spot=stage.children.find(o=>o.isSpotLight),hemi=stage.children.find(o=>o.isHemisphereLight);
  if(!dir){dir=new T.DirectionalLight(0xffffff,1);stage.add(dir);}else dir.intensity=Math.max(dir.intensity,1);
  if(!spot){spot=new T.SpotLight(0xffedc8,1,45,.29,.72,1.33);stage.add(spot);}else spot.intensity=Math.max(spot.intensity,1);
  if(!hemi){hemi=new T.HemisphereLight(0xa9b8ee,0x6b563a,1);stage.add(hemi);}
  const forward=camera.getWorldDirection(new T.Vector3());
  for(const item of prewarmInstances){
   const clone=item.skeleton&&skeletonClone?skeletonClone(item.model):item.model.clone(true);
   clone.position.copy(camera.position).addScaledVector(forward,10);
   clone.traverse(o=>{o.visible=true;if(o.isMesh)o.frustumCulled=false;});stage.add(clone);
  }
  const before=renderer.info.programs?.length||0;
  if(typeof renderer.compileAsync==='function')await renderer.compileAsync(stage,camera);else renderer.compile(stage,camera);
  const previousTarget=renderer.getRenderTarget?.()||null,uploadTarget=new T.WebGLRenderTarget(16,16,{depthBuffer:true,stencilBuffer:false});
  try{stage.updateMatrixWorld(true);camera.updateMatrixWorld(true);renderer.setRenderTarget(uploadTarget);renderer.render(stage,camera);}
  finally{renderer.setRenderTarget(previousTarget);uploadTarget.dispose();}
  const keys=(renderer.info.programs||[]).map(p=>p.cacheKey||p.programCacheKey||p.name||'').filter(k=>k.startsWith('physical,STANDARD'));
  const audit={targets:prewarmInstances.map(x=>x.name),instances:prewarmInstances.length,programsAdded:(renderer.info.programs?.length||0)-before,programsTotal:renderer.info.programs?.length||0,durationMs:+(performance.now()-started).toFixed(1),qaLightCounts:stage.children.reduce((a,o)=>{if(o.isDirectionalLight)a.dir++;if(o.isSpotLight)a.spot++;if(o.isHemisphereLight)a.hemi++;return a;},{dir:0,spot:0,hemi:0}),compiledPhysicalVariants:keys.map(k=>{const p=k.split(',');return {dir:+p[37]||0,spot:+p[39]||0,skinning:(+p[54]&16)!==0,tail:p.slice(-5).join(',')};}).filter(k=>k.dir===1&&k.spot===1)};
  stage.clear();return audit;
 }
 return {prewarmRouteDetail,setNight(v){warmGlass.emissiveIntensity=1.30*v;},update(x,z){
  const r=wanted>=65?200:135;
  for(const m of nearBuildings)m.visible=(m.position.x-x)**2+(m.position.z-z)**2<r*r;
  const t=performance.now()/1000;
  for(const a of animals){
   const d=(a.x-x)**2+(a.z-z)**2;
   a.actor.visible=wanted>=48&&d<105**2;
   if(a.actor.visible&&d<76**2){
    if(a.kind==='dwerggeit'){
     const angle=t*.6+a.index*2.08;
     const x=a.x+Math.cos(angle)*.64,z=a.z+Math.sin(angle)*.64;
     a.actor.position.set(x,ground?.(x,z)??a.y,z);a.actor.rotation.y=Math.atan2(-Math.sin(angle),Math.cos(angle));
    }
    a.mixer?.setTime(t*.65+a.index*.19);
   }
  }
 },setDetail(detail){
  wanted=detail;base.visible=detail>=19;details.visible=detail>=65;for(const p of poles)p.visible=detail>=48;
  for(const m of [...(details.userData.facades||[]),...(details.userData.industry||[])])m.visible=detail>=65;
  if(detail>=65)ensureModels();
  fauna.visible=detail>=48;fence.visible=detail>=48;if(detail>=48)ensureAnimals();
 }};
}

