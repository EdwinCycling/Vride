import {createPolylineSampler} from './world-scenery.js?v=7';

// Small, separated copses on the virtual rural connections. Surveyed regions
// keep their own planting. Existing trees, settlements and road surfaces win.
const REGIONS={
 'greenfell-climb':'hill','greenfell-descent':'hill','hill-to-bay':'hill',
 'stelvio-gate-to-hill':'hill','greenfell-valley-link':'hill',
 'valley-link-to-a':'valley','valley-b-to-link':'valley',
 'valley-north-leck-link':'cotswold','leck-south-valley-link':'cotswold',
 'bay-to-pienza-high':'tuscany',
 'tuesday-flanders-route':'flanders','tuesday-flanders-close':'flanders',
 'tuesday-flanders-access':'flanders','leuven-to-tuesday-flanders':'flanders'
};
const FORMS={oak:[6.9,7.4],willow:[6.9,7.1],pollard:[4.7,4.65],spruce:[6.1,10.8],larch:[4.4,9.5],cypress:[1.9,10.6]};
const PROFILES={
 hill:{step:175,offset:[35,145],spread:24,trees:9,types:['oak','oak','spruce']},
 valley:{step:195,offset:[35,155],spread:28,trees:10,types:['oak','spruce','larch']},
 cotswold:{step:165,offset:[28,115],spread:22,trees:9,types:['oak','oak','oak','larch']},
 tuscany:{step:220,offset:[30,130],spread:22,trees:7,types:['oak','oak','cypress']},
 flanders:{step:175,offset:[28,125],spread:23,trees:8,types:['oak','oak','willow','pollard']},
 'flanders-woodland':{step:72,offset:[14,49],spread:14,trees:11,types:['oak','oak','oak','pollard']}
};
function flandersRegion(segment){
 if(!segment.flandersNetwork||/farm|access/.test(segment.id))return null;
 return /-(koppenberg|taaienberg)$/.test(segment.id)?'flanders-woodland':'flanders';
}
const hash=s=>[...s].reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619)>>>0,2166136261);
function random(a,b,c=0){
 let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0x85ebca77)^Math.imul(c|0,0xc2b2ae3d);
 n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);
 return ((n^(n>>>15))>>>0)/4294967296;
}
export function planRegionalWoodland({segments,nearest,ground,existing=[],protectedLand=()=>false,pineGroveAudit=null,pineGroveOriginalOnly=false}){
 const cells=new Map(),cell=16,key=(x,z)=>`${x},${z}`,result=[];
 function add(x,z,radius){
  if(![x,z,radius].every(Number.isFinite))return;
  const k=key(Math.floor(x/cell),Math.floor(z/cell));
  if(!cells.has(k))cells.set(k,[]);cells.get(k).push({x,z,radius});
 }
 for(const p of existing){
  if(Array.isArray(p))add(p[0],p[2],4.3*(p[3]??1));
  else add(p.x,p.z,p.radius??4.5);
 }
 function clear(x,z,radius){
  const ix=Math.floor(x/cell),iz=Math.floor(z/cell);
  for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)
   for(const p of cells.get(key(ix+dx,iz+dz))??[])
    if(Math.hypot(x-p.x,z-p.z)<radius+p.radius+1.1)return false;
  return true;
 }
 for(const segment of segments){
  const region=REGIONS[segment.id]??flandersRegion(segment),spec=PROFILES[region];
  if(!spec||segment.logicalOnly||!(segment.lengthMeters>50)||segment.mapPoints?.length<2)continue;
  const at=createPolylineSampler(segment.mapPoints),L=segment.lengthMeters,salt=hash(segment.id);
  for(let m=45,patch=0;m<L-45;patch++,m+=spec.step*(.72+random(salt,patch,1)*.65)){
   if(random(salt,patch,2)<.18)continue;
   const p=at(m/L),a=at((m-6)/L),b=at((m+6)/L),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
   if(len<.01)continue;
   const tx=(b[0]-a[0])/len,tz=(b[1]-a[1])/len,side=random(salt,patch,3)<.5?-1:1;
   const offset=spec.offset[0]+random(salt,patch,4)*(spec.offset[1]-spec.offset[0]);
   const cx=p[0]-tz*offset*side,cz=p[1]+tx*offset*side;
   const type=spec.types[Math.floor(random(salt,patch,5)*spec.types.length)];
   const count=3+Math.floor(random(salt,patch,6)*(spec.trees-2));
   for(let j=0;j<count;j++){
    const theta=random(salt,patch,20+j*4)*Math.PI*2,r=Math.sqrt(random(salt,patch,21+j*4));
    const along=Math.cos(theta)*spec.spread*r,across=Math.sin(theta)*spec.spread*.65*r;
    const x=cx+tx*along-tz*across,z=cz+tz*along+tx*across;
    const kind=random(salt,patch,22+j*4)<.18?spec.types[Math.floor(random(salt,patch,80+j)*spec.types.length)]:type;
    const scale=.82+random(salt,patch,23+j*4)*.68,[w,h]=FORMS[kind],radius=w*scale*.51;
    if(!clear(x,z,radius)||protectedLand(x,z))continue;
    const road=nearest(x,z,24);if(road&&road.d<12+radius)continue;
    const y=ground(x,z);if(!Number.isFinite(y)||y<2||y>900)continue;
    const d=Math.max(2,radius*.7),heights=[ground(x-d,z),ground(x+d,z),ground(x,z-d),ground(x,z+d)];
    if(!heights.every(Number.isFinite)||Math.hypot((heights[1]-heights[0])/(2*d),(heights[3]-heights[2])/(2*d))>.66)continue;
    const tree={type:kind,x,y:y-.09,z,width:w*scale,height:h*scale,radius,
     rotation:random(salt,patch,120+j)*Math.PI*2,rank:.08+random(salt,patch,140+j)*.5,
     edge:segment.id,biome:region.startsWith('flanders')?'flanders':region,range:'tall'};
    result.push(tree);add(x,z,radius);
   }
  }
 }
 // One previously bare Pine Hollow brook corridor. The known real virtual
 // bridge anchor must match; retain existing trail/bridge/pond/terrain owners.
 // This is a woodland pocket, not a second forest along the whole trail.
 const pine=segments.find(s=>s.id==='pine-hollow-mtb'),bridge=pine?.scenery?.footbridges?.[0];
 if(pine?.mapPoints?.length>1&&pine.lengthMeters>1000&&bridge?.deckLengthMeters===4.6&&bridge.streamWidthMeters===28&&bridge.streamLengthMeters===12){
  const L=pine.lengthMeters,at=createPolylineSampler(pine.mapPoints),root=at(bridge.at),mid=bridge.at*L;
  if(Math.hypot(root[0]-4003.4315622445,root[1]-91.92477029916166)<1){
   const grove=[[-63,-1,'spruce',24],[-71,-1,'spruce',36],[-82,-1,'larch',29],[-91,-1,'spruce',40],
    [62,1,'spruce',22],[72,1,'larch',34],[82,1,'spruce',25],[95,1,'larch',38]];
   for(const [j,[delta,side,type,offset]] of grove.entries()){
    const scale=.77+random(4174,j,4)*.31,[w,h]=FORMS[type],radius=w*scale*.51;
    const ownerId='pine-first-brook-grove-'+j,reasons={},audit=Array.isArray(pineGroveAudit)?{ownerId,tried:0,reasons,attempts:[],accepted:null}:null;
    // Retain original three alternatives first (including the verified id0),
    // then a bounded local search. Never relax the same clearance/slope guards.
    const options=[[0,0,side],[0,5,side],[0,10,side]];
    const more=[];
    for(const dir of [side,-side])for(const along of [0,-8,8,-16,16,-24,24])for(const off of [0,-5,5,-10,10,-15,15]){
     if(offset+off<16||offset+off>52||options.some(q=>q[0]===along&&q[1]===off&&q[2]===dir))continue;
     more.push([along,off,dir]);
    }
    more.sort((a,b)=>(a[2]===side?0:45)+(Math.abs(a[0])+Math.abs(a[1])*1.15)-((b[2]===side?0:45)+(Math.abs(b[0])+Math.abs(b[1])*1.15)));
    if(!(audit&&pineGroveOriginalOnly))options.push(...more);
    const reject=(why,attempt)=>{if(audit){reasons[why]=(reasons[why]??0)+1;audit.attempts.push({...attempt,rejected:why});}};
    for(const [shift,nudge,dir] of options){
     const m=mid+delta+shift,p=at(m/L),a=at((m-4)/L),b=at((m+4)/L),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
     if(length<.01){reject('source-frame',{m,offset:offset+nudge,dir});continue;}
     const tx=(b[0]-a[0])/length,tz=(b[1]-a[1])/length,x=p[0]-tz*(offset+nudge)*dir,z=p[1]+tx*(offset+nudge)*dir;
     const bridgeDistance=Math.hypot(x-root[0],z-root[1]),attempt={m,x,z,offset:offset+nudge,dir,bridgeDistance};if(audit)audit.tried++;
     if(bridgeDistance<40+radius){reject('bridge-support-buffer',attempt);continue;}
     if(!clear(x,z,radius)){reject('existing-owner',attempt);continue;}
     const reach=Math.max(2,radius),pts=[[0,0],[reach,0],[-reach,0],[0,reach],[0,-reach],[reach*.707,reach*.707],[-reach*.707,reach*.707],[reach*.707,-reach*.707],[-reach*.707,-reach*.707]];
     if(pts.some(([u,v])=>protectedLand(x+u,z+v))){reject('protected-land',attempt);continue;}
     const n=nearest(x,z,60);if(!n||n.kind!=='trail'||n.d<12+radius){reject('road-clearance',{...attempt,d:n?.d??null,kind:n?.kind??null});continue;}
     const heights=pts.map(([u,v])=>ground(x+u,z+v)),y=heights[0],relief=Math.max(...heights)-Math.min(...heights);
     if(!heights.every(Number.isFinite)||y<2){reject('invalid-ground',{...attempt,y});continue;}
     if(relief>1.1){reject('terrain-relief',{...attempt,ground:y,relief});continue;}
     const tree={ownerId,type,x,y:y-.09,z,width:w*scale,height:h*scale,radius,
      rotation:random(4174,j,13)*Math.PI*2,rank:.09+random(4174,j,23)*.10,edge:pine.id,biome:'forest',range:'tall',sourceStation:m};
     result.push(tree);add(x,z,radius);if(audit)audit.accepted={...attempt,ground:y,relief,roadDistance:n.d,tree};break;
    }
    if(audit)pineGroveAudit.push(audit);
   }
  }
 }
 return result;
}

// Broken field boundaries give the lowland links a foreground and a middle
// distance. Keep the entrances open and leave steep, wet and surveyed land alone.
export function planRegionalFieldMargins({segments,nearest,ground,existing=[],protectedLand=()=>false}){
 const cells=new Map(),cell=16,result=[],key=(x,z)=>`${x},${z}`;
 function block(x,z,radius,group=null){
  if(![x,z,radius].every(Number.isFinite))return;
  const k=key(Math.floor(x/cell),Math.floor(z/cell));
  if(!cells.has(k))cells.set(k,[]);cells.get(k).push({x,z,radius,group});
 }
 for(const p of existing){
  if(Array.isArray(p))block(p[0],p[2],4.3*(p[3]??1));
  else block(p.x,p.z,p.radius??4.5);
 }
 function clear(x,z,r,group){
  const ix=Math.floor(x/cell),iz=Math.floor(z/cell);
  for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)
   for(const p of cells.get(key(ix+dx,iz+dz))??[])
    if(p.group!==group&&Math.hypot(x-p.x,z-p.z)<r+p.radius+.65)return false;
  return true;
 }
 for(const s of segments){
  const region=REGIONS[s.id]??flandersRegion(s);
  if(!['hill','valley','cotswold','flanders','flanders-woodland'].includes(region)||s.logicalOnly||s.mapPoints?.length<2)continue;
  const at=createPolylineSampler(s.mapPoints),L=s.lengthMeters,salt=hash(s.id)^0x4ab312;
  if(!(L>100))continue;
  for(let m=75,patch=0;m<L-55;patch++,m+=300+random(salt,patch,1)*200){
   const side=random(salt,patch,2)<.5?-1:1,offset=15+random(salt,patch,3)*18;
   const length=19+random(salt,patch,4)*30,bow=(random(salt,patch,5)-.5)*5;
   // Most boundaries lead into a field. A minority follow the road contour.
   const slant=random(salt,patch,6)<.28?0:(random(salt,patch,7)<.5?-1:1)*(.35+random(salt,patch,8)*.55);
   for(let d=0,j=0;d<length;d+=2.35,j++){
    // Occasional gateways and thin sections break the line into field edges.
    if((j>2&&random(salt,patch,10+Math.floor(j/3))<.12)||random(salt,patch,50+j)<.045)continue;
    const station=m+d,a=at((station-5)/L),b=at((station+5)/L),p=at(station/L);
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.01)continue;
    const tx=(b[0]-a[0])/len,tz=(b[1]-a[1])/len,t=d/length;
    const off=offset+d*slant+Math.sin(t*Math.PI)*bow+Math.sin(t*5.2)*.7;
    const x=p[0]-tz*off*side,z=p[1]+tx*off*side,scale=.84+random(salt,patch,90+j)*.31;
    const radius=1.55*scale,road=nearest(x,z,24),group=`${s.id}:${patch}`;
    if(protectedLand(x,z)||road&&road.d<9+radius||!clear(x,z,radius,group))continue;
    const heights=[ground(x,z),ground(x+tx*radius,z+tz*radius),ground(x-tx*radius,z-tz*radius),
     ground(x-tz*.65,z+tx*.65),ground(x+tz*.65,z-tx*.65)];
    if(!heights.every(Number.isFinite)||heights[0]<2||heights[0]>650)continue;
    const low=Math.min(...heights),high=Math.max(...heights);if(high-low>.65)continue;
    const turn=slant+Math.cos(t*Math.PI)*bow*Math.PI/length+Math.cos(t*5.2)*3.64/length;
    const item={kind:'hedge',x,y:low-.06,z,scale,rot:-Math.atan2(tz+tx*side*turn,tx-tz*side*turn),biome:region.startsWith('flanders')?'flanders':'borderlands',
     radius,edge:s.id,group,station,rank:random(salt,patch,130+j)};
    result.push(item);
    // Adjacent shrubs meet, while unrelated objects and other rows remain clear.
    block(x,z,radius,group);
   }
  }
 }
 return result;
}
