// Heading-up, schematic map for the ride HUD. Coordinates are the same X/Z
// metres used by the road renderer. All scenery is stable across redraws.
const TAU = Math.PI * 2;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

export function riderHeading(tangent) {
  const x = Number(tangent?.x) || 0, z = Number(tangent?.z) || 0;
  return Math.hypot(x, z) > 1e-8 ? Math.atan2(x, -z) : null;
}

export function approachHeading(from, to, amount = 1) {
  if (to == null) return from ?? 0;
  if (from == null) return to;
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + delta * clamp(amount, 0, 1);
}

export function createMapProjection(center, heading, scale, size = 480) {
  const c = Math.cos(heading), s = Math.sin(heading), half = size / 2;
  return {
    scale, size, center,
    point(x, z) {
      const dx = x - center.x, dz = z - center.z;
      return [half + scale * (c * dx + s * dz), half + scale * (-s * dx + c * dz)];
    }
  };
}

function hash(value) {
  let n = 2166136261;
  for (const ch of String(value)) n = Math.imul(n ^ ch.charCodeAt(0), 16777619);
  return n >>> 0;
}
function random(seed, n) {
  let x = Math.imul(seed ^ Math.imul(n + 1, 374761393), 668265263);
  x = Math.imul(x ^ x >>> 13, 1274126177);
  return ((x ^ x >>> 16) >>> 0) / 4294967296;
}
function bounds(points) {
  const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const [x, z] of points) {
    box.minX = Math.min(box.minX, x); box.maxX = Math.max(box.maxX, x);
    box.minZ = Math.min(box.minZ, z); box.maxZ = Math.max(box.maxZ, z);
  }
  return box;
}
function roadChunks(points) {
  const chunks=[];
  for(let i=0;i<points.length-1;i+=96){
    const part=points.slice(i,Math.min(points.length,i+97));
    chunks.push({points:part,box:bounds(part),levels:new Map()});
  }
  return chunks;
}
function simplifiedChunk(chunk,tolerance) {
  if(tolerance<.025||chunk.points.length<3)return chunk.points;
  const level=Math.min(2048,2**Math.floor(Math.log2(tolerance)));
  if(chunk.levels.has(level))return chunk.levels.get(level);
  const pts=chunk.points,keep=new Uint8Array(pts.length),stack=[[0,pts.length-1]],limit=level*level;
  keep[0]=keep[pts.length-1]=1;
  while(stack.length){
    const [a,b]=stack.pop(),[x,z]=pts[a],dx=pts[b][0]-x,dz=pts[b][1]-z,len=dx*dx+dz*dz;
    let far=-1,dist=limit;
    for(let i=a+1;i<b;i++){
      const px=pts[i][0]-x,pz=pts[i][1]-z,t=len?clamp((px*dx+pz*dz)/len,0,1):0;
      const d=(px-t*dx)**2+(pz-t*dz)**2;
      if(d>dist){dist=d;far=i;}
    }
    if(far>=0){keep[far]=1;stack.push([a,far],[far,b]);}
  }
  const result=pts.filter((_,i)=>keep[i]);chunk.levels.set(level,result);return result;
}
function atDistance(points, lengths, distance) {
  let lo = 1, hi = lengths.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (lengths[mid] < distance) lo = mid + 1; else hi = mid; }
  const a = points[lo - 1], b = points[lo], span = lengths[lo] - lengths[lo - 1];
  const t = span ? clamp((distance - lengths[lo - 1]) / span, 0, 1) : 0;
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz) || 1;
  return { x: a[0] + dx * t, z: a[1] + dz * t, tx: dx / length, tz: dz / length };
}
const FEATURE_TYPES = {
  forest: ['forest','forest','forest','scrub'], urban: ['buildings','buildings','garden'],
  alpine: ['rock','rock','scrub','contours'], canyon: ['rock','contours','rock','scrub'],
  coastal: ['field','scrub','garden','scrub'], sand: ['dunes','dunes','dunes','rock'],
  flanders: ['field','forest','buildings','garden'], tuscan: ['field','field','forest','buildings'],
  borderlands: ['field','forest','scrub','buildings'], track: ['field','garden','scrub'],
  foothills: ['field','forest','contours','scrub'], countryside: ['field','forest','garden','buildings']
};

export function buildRideMapModel(input, biomeFor = () => 'countryside', mapped = null) {
  const roads = [], features = [];
  for (const segment of input || []) {
    if (!segment || segment.logicalOnly) continue;
    const raw = segment.mapPoints || segment.points || [];
    const points = [];
    for (const p of raw) {
      const x = Number(Array.isArray(p) ? p[0] : p.x), z = Number(Array.isArray(p) ? p[1] : p.z);
      if (Number.isFinite(x) && Number.isFinite(z)) points.push([x, z]);
    }
    if (points.length < 2) continue;
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i-1] + Math.hypot(points[i][0]-points[i-1][0], points[i][1]-points[i-1][1]));
    const total = lengths.at(-1), biome = biomeFor(segment), seed = hash(segment.id);
    roads.push({ id: segment.id, points, chunks:roadChunks(points), box: bounds(points), name: segment.name || '', kind:segment.kind, biome:biomeFor(segment) });
    if (total < 1) continue;
    const kinds = biome === 'unknown' ? [] : FEATURE_TYPES[biome] || FEATURE_TYPES.countryside;
    const step = Math.max(135, total / 180);
    let index = 0;
    for (let d = step * (.3 + random(seed, 0) * .5); kinds.length && d < total; d += step) {
      for (const side of [-1, 1]) {
        const k = ++index, q = atDistance(points, lengths, d + (random(seed,k*9)-.5)*step*.35);
        const offset = side * (55 + random(seed,k*9+1)*160);
        const type = kinds[Math.floor(random(seed,k*9+2)*kinds.length)];
        features.push({ type, segmentId:segment.id, x:q.x-q.tz*offset, z:q.z+q.tx*offset,
          tx:q.tx, tz:q.tz, anchorX:q.x, anchorZ:q.z, along:25+random(seed,k*9+3)*47,
          across:17+random(seed,k*9+4)*30, seed:seed ^ k, schematic:true });
      }
    }
    if(typeof mapped?.woodAt==='function'){
      const spacing=Math.max(65,total/400);
      for(let d=spacing;d<total;d+=spacing){const q=atDistance(points,lengths,d);
        for(const offset of [-180,-85,85,180]){const x=q.x-q.tz*offset,z=q.z+q.tx*offset;
          if(mapped.woodAt(x,z))features.push({type:'forest',segmentId:segment.id,x,z,tx:q.tx,tz:q.tz,along:24,across:20,seed:seed^Math.round(d),mapped:true});
        }
      }
    }
    // Authored ponds and stream crossings use their actual route-relative position.
    const pond = segment.scenery?.pond;
    if (pond && Number.isFinite(pond.at)) {
      const q = atDistance(points, lengths, total * clamp(pond.at,0,1)), offset = (pond.side || 1) * (pond.offsetMeters || 45);
      features.push({type:'water',segmentId:segment.id,x:q.x-q.tz*offset,z:q.z+q.tx*offset,tx:q.tx,tz:q.tz,
        along:pond.radiusAlongMeters||35,across:pond.radiusAcrossMeters||25,seed,authored:true});
    }
    for (const bridge of segment.scenery?.footbridges || []) {
      if (!Number.isFinite(bridge.at)) continue;
      const q = atDistance(points,lengths,total*clamp(bridge.at,0,1));
      features.push({type:'stream',segmentId:segment.id,x:q.x,z:q.z,tx:q.tx,tz:q.tz,
        along:(bridge.streamWidthMeters||20)/2,across:(bridge.streamLengthMeters||25)/2,seed,authored:true});
    }
  }
  if(mapped){
    const segmentId=roads[0]?.id;
    for(const [x,z,w,d,angle] of mapped.buildings||[]){
      if(![x,z,w,d,angle].every(Number.isFinite)||w<=0||d<=0)continue;
      features.push({type:'mapped-building',segmentId,x,z,tx:Math.cos(angle),tz:Math.sin(angle),along:w/2,across:d/2,mapped:true});
    }
    for(const [x,z] of mapped.trees||[]){if(!Number.isFinite(x)||!Number.isFinite(z))continue;
      features.push({type:'mapped-tree',segmentId,x,z,tx:1,tz:0,along:2.5,across:2.5,mapped:true});
    }
    for(const [x,z,ex,ez,kind] of mapped.lines||[]){const dx=ex-x,dz=ez-z,len=Math.hypot(dx,dz);
      if(![x,z,ex,ez].every(Number.isFinite)||!len)continue;
      features.push({type:'mapped-line',segmentId,x:(x+ex)/2,z:(z+ez)/2,tx:dx/len,tz:dz/len,along:len/2,across:.6,kind,mapped:true});
    }
  }
  const cell = 300, grid = new Map();
  for (const f of features) {
    const key = Math.floor(f.x/cell)+','+Math.floor(f.z/cell);
    if (!grid.has(key)) grid.set(key,[]);
    grid.get(key).push(f);
  }
  return { roads, features, grid, cell, heights:new Map() };
}

export function mapOverviewRadius(model, ids = []) {
  const wanted = new Set(ids), chosen = wanted.size ? model.roads.filter(r=>wanted.has(r.id)) : model.roads;
  const box = { minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity };
  for (const {box:b} of chosen) {
    box.minX=Math.min(box.minX,b.minX);box.maxX=Math.max(box.maxX,b.maxX);
    box.minZ=Math.min(box.minZ,b.minZ);box.maxZ=Math.max(box.maxZ,b.maxZ);
  }
  return Number.isFinite(box.minX) ? Math.max(150, Math.hypot(box.maxX-box.minX,box.maxZ-box.minZ)*1.12) : 150;
}

function visibleFeatures(model, center, radius) {
  const {cell,grid,features} = model;
  const x0=Math.floor((center.x-radius-100)/cell), x1=Math.floor((center.x+radius+100)/cell);
  const z0=Math.floor((center.z-radius-100)/cell), z1=Math.floor((center.z+radius+100)/cell);
  if ((x1-x0+1)*(z1-z0+1) > Math.max(100,grid.size*2)) return features;
  const result=[];
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(const f of grid.get(x+','+z)||[])result.push(f);
  return result;
}
function featurePoint(f, along, across) {
  return [f.x+f.tx*along-f.tz*across, f.z+f.tz*along+f.tx*across];
}
function featureShape(ctx, f, project, size=1, rectangular=false) {
  const count=rectangular?4:12;
  ctx.beginPath();
  for(let i=0;i<count;i++){
    const angle=TAU*i/count;
    const jitter=rectangular?1:.8+random(f.seed,i+90)*.25;
    const a=rectangular?([1,-1,-1,1][i])*f.along*size:Math.cos(angle)*f.along*size*jitter;
    const b=rectangular?([1,1,-1,-1][i])*f.across*size:Math.sin(angle)*f.across*size*jitter;
    const [x,y]=project(...featurePoint(f,a,b));
    i?ctx.lineTo(x,y):ctx.moveTo(x,y);
  }
  ctx.closePath();
}
const PALETTE = {
  forest:['#284f3b','#426b48'], field:['#657443','#889153'], garden:['#426c4d','#64845a'],
  buildings:['#735d4e','#9e8066'], rock:['#666c68','#89918a'], scrub:['#4c6542','#698052'],
  contours:['#4c594a','#74806a'], dunes:['#93784e','#b29562'], water:['#236277','#4092a1'], stream:['#286c7e','#50a0ac']
};
function tree(ctx,x,y,r,pine) {
  ctx.fillStyle=pine?'#173d30':'#214932';
  if(pine){ctx.beginPath();ctx.moveTo(x,y-r*1.25);ctx.lineTo(x+r*.86,y+r*.65);ctx.lineTo(x-r*.86,y+r*.65);ctx.closePath();ctx.fill();
    ctx.fillStyle='#638d55';ctx.beginPath();ctx.moveTo(x,y-r*1.15);ctx.lineTo(x+.1*r,y+r*.25);ctx.lineTo(x-r*.55,y+r*.25);ctx.closePath();ctx.fill();}
  else{ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.fillStyle='#6d9757';ctx.beginPath();ctx.arc(x-r*.25,y-r*.25,r*.65,0,TAU);ctx.fill();}
}

const GROUND = { forest:['#344e38','#203728'], alpine:['#586054','#333d39'], canyon:['#76533e','#49382d'], sand:['#8c734b','#51422d'], coastal:['#4b6754','#293e36'], urban:['#57564f','#383b37'], tuscan:['#686b43','#3e482f'], flanders:['#4f6342','#2d412f'], borderlands:['#495c40','#2b3d2c'] };
export function drawRideMap(ctx, model, projection, { selectedIds = [], currentId = '', heightAt = null, shorelineAtX = null } = {}) {
  const {size,scale,center,point:project}=projection, radius=size/2/scale, half=size/2;
  const ground=GROUND[model.roads.find(r=>r.id===currentId)?.biome]||['#394e39','#24392c'];
  const bg=ctx.createRadialGradient(half,half,10,half,half,size*.72);
  bg.addColorStop(0,ground[0]);bg.addColorStop(1,ground[1]);
  ctx.fillStyle=bg;ctx.fillRect(0,0,size,size);
  ctx.save();ctx.beginPath();ctx.arc(half,half,half,0,TAU);ctx.clip();
  if(typeof heightAt==='function')drawTerrainContours(ctx,model,projection,heightAt);
  if(typeof shorelineAtX==='function')drawMapCoast(ctx,projection,shorelineAtX);
  const selected=new Set(selectedIds),features=visibleFeatures(model,center,radius+45/scale), bins=new Set();
  for(const original of features){
    if(selected.size ? !selected.has(original.segmentId) : currentId && original.segmentId!==currentId)continue;
    let f=original;
    if(f.schematic){
      // At overview scale use a small, separated map symbol for the landscape.
      const offset=Math.hypot(f.x-f.anchorX,f.z-f.anchorZ)*scale;
      if(offset<22 && offset>0){const k=22/offset;f={...f,x:f.anchorX+(f.x-f.anchorX)*k,z:f.anchorZ+(f.z-f.anchorZ)*k};}
      const extent=Math.max(f.along,f.across)*scale;
      if(extent<12){
        const [bx,by]=project(f.x,f.z),bin=Math.floor(bx/30)+','+Math.floor(by/30);
        if(bins.has(bin))continue;bins.add(bin);
        const k=12/Math.max(.000001,extent);f={...f,along:f.along*k,across:f.across*k};
      }
    }
    const [x,y]=project(f.x,f.z), extent=Math.max(f.along,f.across)*scale;
    if(f.type==='mapped-tree'){
      if(x<0||y<0||x>size||y>size)continue;
      const bin='tree:'+Math.floor(x/9)+','+Math.floor(y/9);if(bins.has(bin))continue;bins.add(bin);
      tree(ctx,x,y,clamp(extent,2.5,7),(Math.floor(f.x+f.z)&1)===0);continue;
    }
    if(f.type==='mapped-line'){
      if(extent<2)continue;const a=project(...featurePoint(f,-f.along,0)),b=project(...featurePoint(f,f.along,0));
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=f.kind?'#a69981':'#4c754b';ctx.lineWidth=clamp(scale*1.3,1,3);ctx.stroke();continue;
    }
    if(f.type==='mapped-building'){
      if(x < -extent || y < -extent || x > size+extent || y > size+extent)continue;
      const bin='building:'+Math.floor(x/6)+','+Math.floor(y/6);if(extent<4&&bins.has(bin))continue;if(extent<4)bins.add(bin);
      const k=Math.max(1,2.7/Math.max(.001,extent)),b={...f,along:f.along*k,across:f.across*k};
      featureShape(ctx,b,project,1,true);ctx.fillStyle='#a18970';ctx.fill();ctx.strokeStyle='#594d42';ctx.lineWidth=1;ctx.stroke();
      if(extent>5){ctx.beginPath();ctx.moveTo(...project(...featurePoint(b,-b.along,0)));ctx.lineTo(...project(...featurePoint(b,b.along,0)));ctx.stroke();}continue;
    }
    if(x < -extent || y < -extent || x > size+extent || y > size+extent)continue;
    const colors=PALETTE[f.type]||PALETTE.scrub;
    // Keep broad patches legible at all zooms without enlarging their footprint.
    featureShape(ctx,f,project,1,f.type==='field'||f.type==='buildings');
    ctx.fillStyle=colors[0];ctx.fill();
    ctx.strokeStyle=colors[1];ctx.lineWidth=1.2;ctx.stroke();
    if(['contours','rock','dunes'].includes(f.type) && extent>12){
      for(const ratio of [.72,.47,.23]){featureShape(ctx,f,project,ratio);ctx.strokeStyle=colors[1];ctx.lineWidth=1;ctx.stroke();}
    } else if(f.type==='field' && extent>14){
      ctx.strokeStyle=colors[1];ctx.globalAlpha=.7;ctx.lineWidth=1;
      for(let j=-2;j<=2;j++){const a=project(...featurePoint(f,-f.along*.8,j*f.across*.3)),b=project(...featurePoint(f,f.along*.8,j*f.across*.3));
        ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();}
      ctx.globalAlpha=1;
    } else if(f.type==='water'||f.type==='stream'){
      if(extent>10){ctx.strokeStyle='#8bc7c3';ctx.globalAlpha=.7;ctx.lineWidth=1.1;
        for(let j=-1;j<=1;j++){const a=project(...featurePoint(f,-f.along*.36,j*f.across*.32)),b=project(...featurePoint(f,f.along*.36,j*f.across*.32));
          ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();}ctx.globalAlpha=1;}
    }
    if(extent>7 && (f.type==='forest'||f.type==='garden'||f.type==='buildings')){
      const count=f.type==='buildings'?3:4, r=clamp(extent*.17,5,9);
      for(let i=0;i<count;i++){
        const [px,py]=project(...featurePoint(f,(random(f.seed,i+120)-.5)*f.along*1.3,(random(f.seed,i+130)-.5)*f.across*1.3));
        if(f.type==='buildings'){ctx.fillStyle='#d2ae86';ctx.fillRect(px-r,py-r*.65,r*2,r*1.5);
          ctx.fillStyle='#8f4836';ctx.beginPath();ctx.moveTo(px-r*1.2,py-r*.35);ctx.lineTo(px,py-r*1.35);ctx.lineTo(px+r*1.2,py-r*.35);ctx.closePath();ctx.fill();}
        else tree(ctx,px,py,r,i%2===0);
      }
    }
  }
  const visibleRoads=model.roads.filter(({box:b})=>b.maxX>=center.x-radius && b.minX<=center.x+radius && b.maxZ>=center.z-radius && b.minZ<=center.z+radius);
  const visibleBox=b=>b.maxX>=center.x-radius-15/scale&&b.minX<=center.x+radius+15/scale&&b.maxZ>=center.z-radius-15/scale&&b.minZ<=center.z+radius+15/scale;
  const path=road=>{ctx.beginPath();let previous=null;for(const chunk of road.chunks){if(!visibleBox(chunk.box)){previous=null;continue;}const pts=simplifiedChunk(chunk,.65/scale);for(let i=0;i<pts.length;i++){if(i===0&&previous===pts[i])continue;const p=project(...pts[i]);i?ctx.lineTo(...p):ctx.moveTo(...p);}previous=pts.at(-1);}};
  ctx.lineJoin='round';ctx.lineCap='round';
  for(const road of visibleRoads){path(road);ctx.strokeStyle='#a5a58b';ctx.lineWidth=2.8;ctx.globalAlpha=.42;ctx.stroke();}
  ctx.globalAlpha=1;
  for(const road of visibleRoads.filter(r=>selected.has(r.id)||r.id===currentId)){
    path(road);ctx.strokeStyle='#57392a';ctx.lineWidth=9;ctx.stroke();
    ctx.strokeStyle=road.id===currentId?'#ffae63':'#f18b53';ctx.lineWidth=5.5;ctx.stroke();
    ctx.strokeStyle='#ffe0a2';ctx.lineWidth=1.2;ctx.stroke();
  }
  ctx.restore();
}

export function drawMapPacers(ctx, projection, pacers) {
  const {size,point:project}=projection, half=size/2;
  ctx.save();ctx.beginPath();ctx.arc(half,half,half-5,0,TAU);ctx.clip();
  for(const p of pacers||[]){
    if(!Number.isFinite(p.x)||!Number.isFinite(p.z))continue;
    const [x,y]=project(p.x,p.z);
    if(Math.hypot(x-half,y-half)>half-8)continue;
    ctx.beginPath();ctx.arc(x,y,7,0,TAU);ctx.fillStyle='#fff5dd';ctx.fill();
    ctx.beginPath();ctx.arc(x,y,4.7,0,TAU);ctx.fillStyle=p.color||'#60c9e8';ctx.fill();
  }
  ctx.restore();
}

// Contours are sampled from the same terrain used by the ride. Samples are
// cached and filled in small batches to keep the HUD responsive during a ride.
function drawTerrainContours(ctx,model,projection,heightAt) {
  const {size,scale,center,point:project}=projection, radius=size/2/scale;
  if(!Number.isFinite(radius)||radius<=0)return;
  if(model.heightAt!==heightAt){model.heights.clear();model.heightAt=heightAt;}
  if(model.heights.size>40000)model.heights.clear();
  const spacing=2**Math.floor(Math.log2(32/scale));
  const x0=Math.floor((center.x-radius)/spacing),x1=Math.ceil((center.x+radius)/spacing);
  const z0=Math.floor((center.z-radius)/spacing),z1=Math.ceil((center.z+radius)/spacing);
  const width=x1-x0+1,rows=z1-z0+1;
  if(!Number.isFinite(spacing)||width>70||rows>70)return;
  const values=new Float64Array(width*rows);values.fill(NaN);
  const deadline=performance.now()+3;
  for(let j=0;j<rows;j++)for(let i=0;i<width;i++){
    const ix=x0+i,iz=z0+j,key=spacing+':'+ix+':'+iz;
    let value=model.heights.get(key);
    if(value===undefined){
      if(performance.now()>deadline)continue;
      value=heightAt(ix*spacing,iz*spacing);
      if(!Number.isFinite(value))value=null;
      model.heights.set(key,value);
    }
    if(value!==null)values[j*width+i]=value;
  }
  const rawStep=Math.max(1,radius/100),power=10**Math.floor(Math.log10(rawStep));
  const interval=([1,2,5,10].find(n=>n*power>=rawStep)||10)*power;
  const minor=[],major=[];
  for(let j=0;j<rows-1;j++)for(let i=0;i<width-1;i++){
    const k=j*width+i,h=[values[k],values[k+1],values[k+width+1],values[k+width]];
    if(!h.every(Number.isFinite))continue;
    const min=Math.min(...h),max=Math.max(...h);
    if(max-min<1e-8||(max-min)/interval>12)continue;
    const x=(x0+i)*spacing,z=(z0+j)*spacing;
    const corners=[[x,z],[x+spacing,z],[x+spacing,z+spacing],[x,z+spacing]];
    for(let n=Math.ceil(min/interval);n*interval<max;n++){
      const level=n*interval,cross=[];
      for(let edge=0;edge<4;edge++){
        const next=(edge+1)%4;
        if((h[edge]<=level)===(h[next]<=level))continue;
        const t=(level-h[edge])/(h[next]-h[edge]),a=corners[edge],b=corners[next];
        cross.push(project(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t));
      }
      const list=n%5===0?major:minor;
      for(let c=0;c+1<cross.length;c+=2)list.push([cross[c],cross[c+1]]);
    }
  }
  ctx.save();ctx.strokeStyle='#c9d0ad';
  for(const [lines,alpha,width] of [[minor,.19,1],[major,.28,1.6]]){
    ctx.globalAlpha=alpha;ctx.lineWidth=width;ctx.beginPath();
    for(const [a,b] of lines){ctx.moveTo(...a);ctx.lineTo(...b);}
    ctx.stroke();
  }
  ctx.restore();
}

function drawMapCoast(ctx,projection,shorelineAtX) {
  const {size,scale,center,point:project}=projection,radius=size/2/scale;
  if(!Number.isFinite(radius)||radius<=0)return;
  const shore=[];
  for(let i=0;i<=64;i++){
    const x=center.x-radius+2*radius*i/64,z=shorelineAtX(x);
    if(!Number.isFinite(z))return;
    shore.push([x,Math.max(center.z-2*radius,Math.min(center.z+2*radius,z))]);
  }
  ctx.save();ctx.beginPath();
  shore.forEach(([x,z],i)=>{const p=project(x,z);i?ctx.lineTo(...p):ctx.moveTo(...p);});
  ctx.lineTo(...project(center.x+radius,center.z+3*radius));
  ctx.lineTo(...project(center.x-radius,center.z+3*radius));ctx.closePath();
  const sea=ctx.createRadialGradient(size/2,size/2,12,size/2,size/2,size*.8);
  sea.addColorStop(0,'#367d88');sea.addColorStop(1,'#205465');ctx.fillStyle=sea;ctx.fill();
  const line=offset=>{
    ctx.beginPath();shore.forEach(([x,z],i)=>{const p=project(x,z+offset/scale);i?ctx.lineTo(...p):ctx.moveTo(...p);});
  };
  ctx.lineJoin='round';ctx.lineCap='round';line(0);ctx.strokeStyle='#c7b58c';ctx.lineWidth=6;ctx.stroke();
  ctx.strokeStyle='#a5d6cd';ctx.globalAlpha=.38;ctx.lineWidth=1.2;
  for(const offset of [9,20,36]){line(offset);ctx.stroke();}
  ctx.restore();
}
