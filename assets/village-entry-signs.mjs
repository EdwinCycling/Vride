import {DARROWBY_PILOT} from './james-herriot-darrowby-plan.mjs';
import {HERRIOT_SECONDARY_PILOT} from './james-herriot-secondary-plan.mjs';
import {HERRIOT_PADS} from './james-herriot-pads.mjs';

// The names of the Yorkshire settlements are taken from the authored village
// plans. Other unnamed, designed settlements receive stable regional names.
const HERRIOT_NAMES = Object.freeze({darrowby:'Darrowby', reeth:'Reeth', askrigg:'Askrigg'});
const KNOWN_NAMES = Object.freeze({
  'pienza-route:0.76':'Pienza',
  'tuesday-flanders-route:0.2':'Kwaremont',
  'flanders-net-link-0:0.48':'Molenberg',
  'flanders-net-link-3:0.48':'Berendries'
});
const NAME_PARTS = Object.freeze({
  italy:[['Poggio','Borgo','Monte','Villa','Colle','Fonte','San'],['delle Querce','del Poggio','Rivolo','delle Vigne','al Bosco','Luciano','Valle']],
  alpine:[['Tal','Berg','Fels','Linden','Sonnen','Wald','Stein'],['ried','bach','brunn','dorf','heim','egg','wies']],
  dutch:[['Riet','Duin','Weter','Linde','Bergen','Oost','West'],['dam','wijk','huizen','veen','brug','hout','meer']],
  flanders:[['Linde','Kouter','Berg','Oude','Rozen','Molen','Bos'],['beek','gem','veld','hoek','dam','rode','donk']],
  paris:[['Belle','Vaux','Fontaine','Saint','Bois','Mont','Val'],['Rive','les Bois','sur Seine','Laurent','des Prés','Clair','d’Or']],
  borderlands:[['Ash','High','Oak','Raven','Stone','Fern','Haw'],['ford','bridge','dale','wick','bank','stead','ton']]
});
const PROFILES = Object.freeze({
  england:{wood:0x303a32,trim:0x44483c,stone:0x938b77,panel:'#f1e8ce',ink:'#263126',border:'#344335',accent:'#91723b',emblem:'rosette',font:'Georgia',post:.26,base:.52,ornament:'timber'},
  italy:{wood:0x85664d,trim:0xa26142,stone:0xbca58a,panel:'#f3e7cb',ink:'#453424',border:'#8b5238',accent:'#6c7346',emblem:'cypress',font:'Georgia',post:.24,base:1.05,ornament:'stone'},
  alpine:{wood:0x62462d,trim:0x84613c,stone:0x8e8d80,panel:'#f0e2bf',ink:'#3d3829',border:'#63462d',accent:'#5a6550',emblem:'mountains',font:'Georgia',post:.28,base:.62,ornament:'gable'},
  dutch:{wood:0x687579,trim:0x4c6069,stone:0x929995,panel:'#15518a',ink:'#ffffff',border:'#ffffff',font:'Arial',post:.18,base:.35,ornament:'metal'},
  flanders:{wood:0x666d68,trim:0x455149,stone:0x99978c,panel:'#fff8e8',ink:'#242b28',border:'#a32928',font:'Arial',post:.19,base:.38,ornament:'metal'},
  paris:{wood:0x53605a,trim:0x58665d,stone:0xb4a995,panel:'#f4f0e2',ink:'#28372c',border:'#4b6657',font:'Georgia',post:.21,base:.42,ornament:'metal'},
  borderlands:{wood:0x615448,trim:0x76634e,stone:0xa09887,panel:'#e9ddbd',ink:'#353027',border:'#62513e',font:'Georgia',post:.25,base:.65,ornament:'stone'}
});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function hash(s) {
  let h=2166136261;
  for(const c of String(s)) h=Math.imul(h^c.charCodeAt(0),16777619);
  return h>>>0;
}
function styleOf(site) {
  if(site.style==='lowlands') return /flanders|kwaremont/i.test(site.id)?'flanders':'dutch';
  return Object.hasOwn(PROFILES,site.style)?site.style:'borderlands';
}
function generatedName(style,key,used) {
  const [a,b]=NAME_PARTS[style]??NAME_PARTS.borderlands;
  const n=hash(key);
  for(let i=0;i<a.length*b.length;i++){
    const x=(n+i)%(a.length*b.length), first=a[Math.floor(x/b.length)], last=b[x%b.length];
    const name=style==='italy'||style==='paris'||style==='borderlands'?first+' '+last:first+last;
    if(!used.has(name)){used.add(name);return name;}
  }
  return null;
}
function intersects(x,z,object,margin) {
  const w=object.w??object.width,d=object.d??object.depth,yaw=object.yaw??0;
  if(![object.x,object.z].every(Number.isFinite))return false;
  if(![w,d,yaw].every(Number.isFinite))
    return Number.isFinite(object.radius)&&Math.hypot(x-object.x,z-object.z)<object.radius+margin;
  const dx=x-object.x,dz=z-object.z,c=Math.cos(yaw),s=Math.sin(yaw);
  return Math.abs(c*dx-s*dz)<w/2+margin && Math.abs(s*dx+c*dz)<d/2+margin;
}
function obstacleLookup(objects) {
  const cells=new Map(),large=[],size=48;
  for(const o of objects){
    if(!o||![o.x,o.z].every(Number.isFinite))continue;
    const w=o.w??o.width,d=o.d??o.depth;
    const radius=Number.isFinite(w)&&Number.isFinite(d)?Math.hypot(w,d)/2:o.radius;
    if(!Number.isFinite(radius)||radius<0)continue;
    if(radius>100){large.push(o);continue;}
    const r=radius+1.6;
    for(let i=Math.floor((o.x-r)/size);i<=Math.floor((o.x+r)/size);i++)
      for(let j=Math.floor((o.z-r)/size);j<=Math.floor((o.z+r)/size);j++){
        const key=i+','+j;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(o);
      }
  }
  return (x,z)=>[...(cells.get(Math.floor(x/size)+','+Math.floor(z/size))??[]),...large].some(o=>intersects(x,z,o,1.6));
}
function herriotSites() {
  const groups=new Map();
  for(const p of [...DARROWBY_PILOT,...HERRIOT_SECONDARY_PILOT]){
    if(!Object.hasOwn(HERRIOT_NAMES,p.group)||p.role!=='building'||p.habitat!=='village')continue;
    const id=p.segment??(p.group==='darrowby'?'herriot-dales-road':null);
    if(!id||!Number.isFinite(p.station))continue;
    const key=p.group+':'+id, g=groups.get(key)??{id,name:HERRIOT_NAMES[p.group],style:'england',objects:[]};
    g.objects.push({station:p.station,radius:Math.hypot(p.width??10,p.depth??10)/2});
    groups.set(key,g);
  }
  return [...groups.values()];
}
function bounds(site) {
  const buildings=site.objects.filter(o=>Number.isFinite(o.station)||Number.isFinite(o.along));
  if(!buildings.length)return null;
  const stations=buildings.map(o=>({
    s:Number.isFinite(o.station)?o.station:site.station+o.along,
    r:o.radius??Math.hypot(o.w??o.width??8,o.d??o.depth??8)/2
  })).filter(p=>Number.isFinite(p.s)&&Number.isFinite(p.r));
  return stations.length?[Math.min(...stations.map(p=>p.s-p.r)),Math.max(...stations.map(p=>p.s+p.r))]:null;
}
function widthIndex(samples,ids) {
  const result=new Map();
  for(const p of samples??[]){
    if(!ids.has(p.segmentId)||!Number.isFinite(p.roadWidthMeters))continue;
    if(!result.has(p.segmentId))result.set(p.segmentId,[]);
    result.get(p.segmentId).push(p);
  }
  for(const list of result.values())list.sort((a,b)=>a.segmentProgressMeters-b.segmentProgressMeters);
  return (edge,s)=>{
    const list=result.get(edge.id);
    if(!list?.length)return (edge.roadWidthMeters??7)/2;
    let lo=0,hi=list.length-1;
    while(lo<hi){const m=(lo+hi)>>1;if(list[m].segmentProgressMeters<s)lo=m+1;else hi=m;}
    if(lo&&Math.abs(list[lo-1].segmentProgressMeters-s)<Math.abs(list[lo].segmentProgressMeters-s))lo--;
    return list[lo].roadWidthMeters/2;
  };
}

/**
 * Place gateways at the physical ends of existing settlements. surfaceAt
 * samples the rendered road in canonical edge direction, independent of the
 * selected ride or its direction. Unsafe sites are left empty.
 */
export function planVillageEntrySigns({segments,samples=[],settlements=[],surfaceAt,ground,near,isWater=()=>false,occupied=[]}) {
  if(!Array.isArray(segments)||typeof surfaceAt!=='function'||typeof ground!=='function'||typeof near!=='function')
    return {signs:[],skipped:[]};
  const edges=new Map(segments.filter(e=>!e.logicalOnly).map(e=>[e.id,e]));
  const sites=herriotSites().filter(s=>edges.has(s.id));
  const used=new Set(Object.values(HERRIOT_NAMES));
  for(const site of [...settlements].sort((a,b)=>(a.id+':'+a.fraction).localeCompare(b.id+':'+b.fraction))){
    if(!['village','hamlet','kwaremont'].includes(site.type)||!edges.has(site.id))continue;
    const style=styleOf(site),key=site.id+':'+site.fraction;
    const name=site.name??KNOWN_NAMES[key]??generatedName(style,key,used);
    if(name){used.add(name);sites.push({...site,style,name});}
  }
  const ids=new Set(sites.map(s=>s.id));
  for(const s of sites.filter(s=>s.style==='england')){
    const edge=edges.get(s.id),b=bounds(s);
    if(!edge||!b)continue;
    for(const node of [b[0]<120?edge.from:null,edge.lengthMeters-b[1]<120?edge.to:null]){
      if(node)for(const e of edges.values())if(e.from===node||e.to===node)ids.add(e.id);
    }
  }
  const halfWidth=widthIndex(samples,ids),signs=[],skipped=[],seen=new Set();
  const blocked=obstacleLookup([...HERRIOT_PADS,...occupied,...settlements.flatMap(s=>s.objects??[])]);
  const finitePoint=p=>p&&[p.x,p.y,p.z,p.tx,p.tz].every(Number.isFinite);
  function candidate(edge,station,direction,name,style) {
    if(!edge||!Number.isFinite(edge.lengthMeters)||station<4||station>edge.lengthMeters-4)return null;
    const p=surfaceAt(edge,station,0);
    if(!finitePoint(p))return null;
    const n=Math.hypot(p.tx,p.tz);
    if(n<.9)return null;
    const tx=p.tx/n,tz=p.tz/n,half=halfWidth(edge,station),span=half+1.55;
    if(!Number.isFinite(span)||half<1.2||half>8)return null;
    // Sample the carriageway and its nearby ends to keep the beam clear
    // even on a bank or a crest.
    let roadTop=p.y;
    for(const ds of [-1,0,1])for(const lane of [-half*.8,0,half*.8]){
      const q=surfaceAt(edge,clamp(station+ds,0,edge.lengthMeters),lane);
      if(!finitePoint(q))return null;
      roadTop=Math.max(roadTop,q.y);
    }
    const yaw=Math.atan2(-direction*tx,-direction*tz),posts=[];
    for(const side of [-1,1]){
      const x=p.x-tz*span*side,z=p.z+tx*span*side;
      if(isWater(x,z)||((near(x,z,38)?.d??0)<half+.65)||blocked(x,z))return null;
      const heights=[[0,0],[-.35,0],[.35,0],[0,-.35],[0,.35]].map(([dx,dz])=>ground(x+dx,z+dz));
      if(!heights.every(Number.isFinite)||Math.max(...heights)-Math.min(...heights)>.55)return null;
      posts.push({x,z,bottom:Math.min(...heights)-.14,ground:Math.max(...heights)});
    }
    const beamY=roadTop+5.36;
    if(posts.some(q=>q.ground>beamY-1.6))return null;
    return {name,style,edgeId:edge.id,station,direction,x:p.x,z:p.z,yaw,half,span,beamY,posts};
  }
  function place(edge,goal,direction,name,style,key,limit) {
    if(seen.has(key))return;
    seen.add(key);
    for(const offset of [0,-5,5,-10,10,-16,16]){
      const s=goal+offset;
      if(limit&&!limit(s))continue;
      const sign=candidate(edge,s,direction,name,style);
      if(!sign)continue;
      // Avoid duplicate gateways where neighbouring settlement plans overlap.
      if(signs.some(q=>Math.hypot(q.x-sign.x,q.z-sign.z)<28))continue;
      signs.push(sign);return;
    }
    skipped.push({name,edgeId:edge?.id,station:goal,reason:'no safe roadside site'});
  }
  for(const site of sites){
    const edge=edges.get(site.id),b=bounds(site);
    if(!edge||!b)continue;
    const key=site.id+':'+(site.fraction??site.name);
    place(edge,b[0]-24,1,site.name,site.style,key+':in',s=>s<b[0]-8);
    place(edge,b[1]+24,-1,site.name,site.style,key+':out',s=>s>b[1]+8);
    // A village close to a junction also has approaches on its other roads.
    if(site.style==='england')for(const [node,close] of [[edge.from,b[0]<120],[edge.to,edge.lengthMeters-b[1]<120]]){
      if(!close)continue;
      for(const other of edges.values()){
        if(other===edge||!(other.from===node||other.to===node)||other.lengthMeters<80)continue;
        const from=other.from===node,goal=from?32:other.lengthMeters-32;
        place(other,goal,from?-1:1,site.name,site.style,key+':'+other.id,s=>Math.abs(s-goal)<20);
      }
    }
  }
  return {signs,skipped};
}

function paintBoard(ctx,name,profile) {
  const w=512,h=128;
  ctx.fillStyle=profile.panel;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle=profile.border;ctx.lineWidth=4;ctx.strokeRect(7,7,w-14,h-14);
  if(profile.ornament==='timber'||profile.ornament==='gable'){
    ctx.lineWidth=2;ctx.strokeRect(13,13,w-26,h-26);
  }
  function emblem(x) {
    ctx.fillStyle=profile.accent;
    function polygon(points) {
      ctx.beginPath();ctx.moveTo(x+points[0][0],64+points[0][1]);
      for(const [u,v] of points.slice(1))ctx.lineTo(x+u,64+v);
      ctx.closePath();ctx.fill();
    }
    if(profile.emblem==='rosette'){
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3;
        ctx.beginPath();ctx.arc(x+Math.cos(a)*7,64+Math.sin(a)*7,4.2,0,Math.PI*2);ctx.fill();
      }
      ctx.beginPath();ctx.arc(x,64,3,0,Math.PI*2);ctx.fill();
    }else if(profile.emblem==='cypress'){
      polygon([[-3,12],[-5,4],[-3,-7],[0,-15],[3,-7],[5,4],[3,12]]);
      polygon([[-1,10],[1,10],[1,16],[-1,16]]);
    }else if(profile.emblem==='mountains'){
      polygon([[-15,9],[-5,-10],[1,0],[6,-13],[16,9]]);
    }
  }
  if(profile.emblem){emblem(32);emblem(w-32);}
  ctx.fillStyle=profile.ink;ctx.textAlign='center';ctx.textBaseline='middle';
  let size=78;
  const font=()=>`bold ${size}px ${profile.font}, serif`;
  ctx.font=font();
  while(size>24&&ctx.measureText(name).width>w-(profile.emblem?90:52)){size-=2;ctx.font=font();}
  ctx.fillText(name,w/2,h/2+2);
}

/** Mount shared instanced structure geometry and one readable face per name. */
export function mountVillageEntrySigns(T,scene,signs,canvas2d) {
  const root=new T.Group();root.name='Regional village entrance signs';scene.add(root);
  const boxes=[],boards=new Map(),textures=[],materials=[];
  const up=new T.Vector3(0,1,0),v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
  const point=(s,x,y,z)=>new T.Vector3(s.x+Math.cos(s.yaw)*x+Math.sin(s.yaw)*z,y,s.z-Math.sin(s.yaw)*x+Math.cos(s.yaw)*z);
  function box(s,x,y,z,w,h,d,color,roll=0){
    const q=new T.Quaternion().setFromEuler(new T.Euler(0,s.yaw,roll,'YXZ'));
    boxes.push({matrix:new T.Matrix4().compose(point(s,x,y,z),q,new T.Vector3(w,h,d)),color});
  }
  function beam(s,x1,y1,x2,y2,thickness,color,z=0){
    a.copy(point(s,x1,y1,z));b.copy(point(s,x2,y2,z));v.subVectors(b,a);
    const length=v.length();if(!length)return;
    const q=new T.Quaternion().setFromUnitVectors(up,v.normalize());
    boxes.push({matrix:new T.Matrix4().compose(a.clone().lerp(b,.5),q,new T.Vector3(thickness,length,thickness)),color});
  }
  const plane=new T.PlaneGeometry(1,1);
  for(const s of signs){
    const p=PROFILES[s.style]??PROFILES.borderlands,by=s.beamY;
    for(const side of [-1,1]){
      const post=s.posts[s.direction*side<0?0:1],x=side*s.span,top=post.ground+p.base;
      box(s,x,(post.bottom+top)/2,0,p.post+ .40,top-post.bottom,p.post+.40,p.stone);
      box(s,x,top+.035,0,p.post+.48,.10,p.post+.48,p.trim);
      const masonry=p.ornament==='stone',postWidth=masonry?p.post+.12:p.post;
      box(s,x,(top+by+.20)/2,0,postWidth,by+.20-top,postWidth,masonry?p.stone:p.wood);
      if(masonry){
        for(let y=top+.8;y<by-.3;y+=.8)box(s,x,y,0,postWidth+.012,.035,postWidth+.012,p.trim);
        box(s,x,by-.20,0,postWidth+.13,.15,postWidth+.13,p.trim);
      }
      // Braces remain outside the carriageway below the overhead beam.
      beam(s,x,by-1.05,side*(s.half+.30),by+(masonry ? .12 : -.10),p.post*.60,p.wood);
      if(p.ornament==='timber'||p.ornament==='gable'){
        box(s,x,by-.32,0,p.post+.09,.12,p.post+.09,p.trim);
        box(s,x,by+.28,0,p.post+.06,.16,p.post+.06,p.trim,Math.PI/4);
      }
    }
    if(p.ornament==='stone'){
      // Shallow masonry arch, entirely above the traffic clearance.
      for(let j=0;j<12;j++){
        const x1=-s.span+2*s.span*j/12,x2=-s.span+2*s.span*(j+1)/12;
        const arch=x=>by+.16+.75*(1-(x/s.span)**2);
        beam(s,x1,arch(x1),x2,arch(x2),.36,p.stone,-.30);
      }
    }else{
      box(s,0,by,0,2*s.span+p.post,.22,p.post+.05,p.wood);
    }
    if(p.ornament==='gable'){
      // A shallow timber roof protects the Alpine board and follows its ridge.
      const eave=by+.18,ridge=by+1.35,extent=s.span+.28;
      for(const side of [-1,1]){
        const dx=extent,dy=ridge-eave,length=Math.hypot(dx,dy);
        const angle=side<0?Math.atan2(dy,dx):Math.atan2(-dy,dx);
        box(s,side*extent/2,(eave+ridge)/2,-.48,length,.14,.82,p.trim,angle);
      }
    }
    if(p.ornament==='timber'){
      // Raised timber shoulders give the old English gate its shallow curve.
      for(const side of [-1,1])for(let j=0;j<4;j++){
        const x1=side*(s.span-j*(s.span-2.0)/4),x2=side*(s.span-(j+1)*(s.span-2.0)/4);
        const y=x=>by+.12+.54*(1-(x/s.span)**2);
        beam(s,x1,y(x1),x2,y(x2),.17,p.wood);
      }
    }
    const width=clamp(s.name.length*.26+1.45,3.8,5.7),height=.98;
    const cy=by+.11+height/2;
    box(s,0,cy,0,width+.14,height+.13,.23,p.trim);
    if(p.ornament==='gable'){
      beam(s,-width/2-.14,cy+height/2+.03,0,cy+height/2+.40,.13,p.wood);
      beam(s,0,cy+height/2+.40,width/2+.14,cy+height/2+.03,.13,p.wood);
    }
    if(p.ornament==='stone'){
      const crown=cy+height/2+.06,half=width/2+.13;
      for(let j=0;j<6;j++){
        const x1=-half+2*half*j/6,x2=-half+2*half*(j+1)/6;
        const y=x=>crown+.18*(1-(x/half)**2);
        beam(s,x1,y(x1),x2,y(x2),.12,p.trim);
      }
    }
    const key=s.style+':'+s.name;
    if(!boards.has(key)){
      const [canvas,ctx]=canvas2d(512,128);paintBoard(ctx,s.name,p);
      const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;textures.push(texture);
      const material=new T.MeshStandardMaterial({map:texture,roughness:.82});materials.push(material);boards.set(key,material);
    }
    const face=new T.Mesh(plane,boards.get(key));
    face.position.copy(point(s,0,cy,.122));
    face.rotation.y=s.yaw;face.scale.set(width,height,1);root.add(face);
    // A smaller matching roadside board sits on the traffic-side post.
    // This stays readable at eye level while the gateway frames the road.
    const side=s.style==='england'?-1:1,post=s.posts[s.direction*side<0?0:1];
    const smallWidth=Math.min(2.4,width*.62),smallHeight=smallWidth*128/512,smallY=post.ground+1.95;
    box(s,side*s.span,smallY,0,smallWidth+.10,smallHeight+.09,.20,p.trim);
    const roadside=new T.Mesh(plane,boards.get(key));
    roadside.position.copy(point(s,side*s.span,smallY,.107));
    roadside.rotation.y=s.yaw;roadside.scale.set(smallWidth,smallHeight,1);root.add(roadside);
  }
  const boxGeo=new T.BoxGeometry(1,1,1),structureMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.87});
  if(boxes.length){
    const structure=new T.InstancedMesh(boxGeo,structureMat,boxes.length);
    boxes.forEach((b,i)=>{structure.setMatrixAt(i,b.matrix);structure.setColorAt(i,new T.Color(b.color));});
    structure.instanceMatrix.needsUpdate=true;
    if(structure.instanceColor)structure.instanceColor.needsUpdate=true;
    structure.castShadow=true;structure.receiveShadow=true;root.add(structure);
  }
  return {root,dispose(){scene.remove(root);plane.dispose();boxGeo.dispose();structureMat.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();}};
}
