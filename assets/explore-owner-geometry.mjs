/** Ephemeral, owner-authorized original-file geographic geometry only.
 * Never persist outputs or send them to a map service without separate approval.
 * No Strava API input, no virtual route transform, no network/DOM/storage.
 * Original file parsing and same-owner binding must occur upstream in authenticated
 * scope; source labels are explicit contract checks, not authentication tokens.
 */
const MAX_LAT=85.0511287798066,EARTH_R=6371008.8,W=16384,HEAT_Z=17,HEAT_W=2**HEAT_Z;
const SOURCES=new Set(['user-original-gpx','user-original-tcx','user-original-fit','user-original-route-geometry']);
const MAX_RIDES=10000,MAX_TOTAL_POINTS=1000000,MAX_RIDE_POINTS=100000,MAX_CELLS=500000;
const mod=(n,d)=>((n%d)+d)%d;
const snap=n=>Math.abs(n-Math.round(n))<1e-10?Math.round(n):n;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const rad=n=>n*Math.PI/180;
const validCoord=(lat,lon)=>typeof lat==='number'&&Number.isFinite(lat)&&Math.abs(lat)<=MAX_LAT&&typeof lon==='number'&&Number.isFinite(lon)&&Math.abs(lon)<=180;
function requireOwner(options){if(options?.sourceKind!=='user-supplied-original-gps'||options.ownerDataConfirmed!==true||typeof options.ownerId!=='string'||!options.ownerId.trim())throw Error('Explicit authorized original owner geometry required');}
function config(options){requireOwner(options);const candidates={maxGapMeters:options.maxGapMeters??1500,maxGapSeconds:options.maxGapSeconds??120,maxSpeedKmh:options.maxSpeedKmh??120,maxUntimedGapMeters:options.maxUntimedGapMeters??500};
 for(const [key,value] of Object.entries(candidates)){const limits={maxGapMeters:5000,maxGapSeconds:600,maxSpeedKmh:250,maxUntimedGapMeters:1500};if(typeof value!=='number'||!Number.isFinite(value)||value<=0||value>limits[key])throw RangeError('Invalid '+key);}return {...candidates,allowUntimedGeometry:options.allowUntimedGeometry===true};}
function requireRide(ride,options){if(!ride||ride.ownerId!==options.ownerId||typeof ride.id!=='string'||!ride.id.trim()||ride.id.length>200)throw Error('Invalid or different owner ride');if(ride.rideType==='outdoor'&&ride.virtual!==true&&!SOURCES.has(ride.source))throw Error('Original-file source required; no API-derived geometry');}
function mercator(lat,lon,w){if(!validCoord(lat,lon))throw RangeError('Unsupported WGS84 coordinate');const y=(1-Math.asinh(Math.tan(rad(lat)))/Math.PI)/2*w;return [snap((lon+180)/360*w),clamp(snap(y),0,w-1e-8)];}
export function mercatorTile(lat,lon){const [x,y]=mercator(lat,lon,W);return 'Z14:'+mod(Math.floor(x),W)+':'+Math.floor(y);}
function legacyCoord(lat,lon){if(!validCoord(lat,lon))throw RangeError('Unsupported WGS84 coordinate');return [snap(lon*20),snap(lat*20)];}
export function legacyTile(lat,lon){const [x,y]=legacyCoord(lat,lon);return 'T:'+Math.floor(y)+':'+(mod(Math.floor(x)+3600,7200)-3600);}
function haversine(a,b){const dlat=rad(b.lat-a.lat),dlon=rad(mod(b.lon-a.lon+180,360)-180),h=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlon/2)**2;return EARTH_R*2*Math.asin(Math.sqrt(clamp(h,0,1)));}
function parseTimestamp(v){if(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=8640000000000000)return v;if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(v)){const m=Date.parse(v);return Number.isFinite(m)?m:null;}return null;}
function point(raw){if(!raw||!validCoord(raw.lat,raw.lon))return null;return {lat:raw.lat,lon:raw.lon===180?-180:raw.lon,recordedAt:parseTimestamp(raw.recordedAt)};}
function unwrap(x1,x2,width){const dx=x2-x1;if(dx>width/2)return x2-width;if(dx< -width/2)return x2+width;return x2;}
function addBounded(set,v){if(!set.has(v)&&set.size>=MAX_CELLS)throw RangeError('Geographic cell coverage exceeds limit');set.add(v);}
// Traverse positive length intersections with half-open grid cells. A diagonal
// corner touch advances both axes, not either zero-length orthogonal neighbor.
// Endpoints use floor bins. The tiny tolerance handles floating projection error.
function traverse(x0,y0,x1,y1,visit){
 let x=Math.floor(x0),y=Math.floor(y0),endX=Math.floor(x1),endY=Math.floor(y1);
 const dx=x1-x0,dy=y1-y0,sx=Math.sign(dx),sy=Math.sign(dy),dtX=sx?1/Math.abs(dx):Infinity,dtY=sy?1/Math.abs(dy):Infinity;
 let tx=sx>0?(x+1-x0)*dtX:sx<0?(x0-x)*dtX:Infinity,ty=sy>0?(y+1-y0)*dtY:sy<0?(y0-y)*dtY:Infinity;
 visit(x,y);
 const limit=Math.abs(endX-x)+Math.abs(endY-y)+3;
 for(let i=0;(x!==endX||y!==endY)&&i<limit;i++){
  // Axes already at target must not advance, including exact endpoint corners.
  const a=x===endX?Infinity:tx,b=y===endY?Infinity:ty;
  if(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8){x+=sx;y+=sy;tx+=dtX;ty+=dtY;}
  else if(a<b){x+=sx;tx+=dtX;}else if(b<a){y+=sy;ty+=dtY;}else break;
  visit(x,y);
 }
 if(x!==endX||y!==endY)throw Error('Grid traversal failed');
}
function traversePair(a,b,zCells,legacyCells,heatCells){
 const [x0,y0]=mercator(a.lat,a.lon,W),[x1,y1]=mercator(b.lat,b.lon,W);
 traverse(x0,y0,unwrap(x0,x1,W),y1,(x,y)=>addBounded(zCells,'Z14:'+mod(x,W)+':'+clamp(y,0,W-1)));
 const [lx0,ly0]=legacyCoord(a.lat,a.lon),[lx1,ly1]=legacyCoord(b.lat,b.lon);
 traverse(lx0,ly0,unwrap(lx0,lx1,7200),ly1,(x,y)=>addBounded(legacyCells,'T:'+y+':'+(mod(x+3600,7200)-3600)));
 const [hx0,hy0]=mercator(a.lat,a.lon,HEAT_W),[hx1,hy1]=mercator(b.lat,b.lon,HEAT_W);
 traverse(hx0,hy0,unwrap(hx0,hx1,HEAT_W),hy1,(x,y)=>addBounded(heatCells,clamp(y,0,HEAT_W-1)*HEAT_W+mod(x,HEAT_W)));
}
// Render-only boundary vertices split antimeridian lines to avoid a whole-world
// diagonal. They are NOT measurements and never enter tile/heat calculations.
function splitRender(points){const out=[];let current=[{...points[0],renderInterpolated:false}];
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],delta=b.lon-a.lon;
  if(Math.abs(delta)>180){const bx=delta>0?b.lon-360:b.lon+360,boundary=delta>0?-180:180,t=(boundary-a.lon)/(bx-a.lon);const ya=Math.asinh(Math.tan(rad(a.lat))),yb=Math.asinh(Math.tan(rad(b.lat)));const lat=Math.atan(Math.sinh(ya+(yb-ya)*t))*180/Math.PI;
   current.push({lat,lon:boundary,recordedAt:null,renderInterpolated:true});out.push(current);current=[{lat,lon:-boundary,recordedAt:null,renderInterpolated:true}];
  }
  current.push({...b,renderInterpolated:false});
 }out.push(current);return out;
}
function empty(ride,status,coverage){return {id:ride.id,status,sourceKind:'user-supplied-original-gps',persistence:'none',tiles:{z14:[],legacy:[]},segments:[],routeRenderSegments:[],heatCells:new Set(),coverage};}
export function projectOwnerRideGeometry(ride,options={}){
 const limits=config(options);requireRide(ride,options);const coverage={inputPoints:0,validPoints:0,invalidPoints:0,gapBreaks:0,excludedSinglePoints:0,measuredSegments:0,untimedGeometry:false};
 if(ride.rideType!=='outdoor'||ride.virtual===true)return empty(ride,'excluded-virtual',coverage);
 if(!Array.isArray(ride.segments))return empty(ride,'no-geometry',coverage);
 if(ride.segments.length>MAX_RIDE_POINTS)throw RangeError('Too many track segments');
 const segments=[],renderSegments=[],zCells=new Set(),legacyCells=new Set(),heatCells=new Set();
 const untimed=ride.source==='user-original-route-geometry'&&limits.allowUntimedGeometry;coverage.untimedGeometry=untimed;
 function flush(current){if(current.length<2){coverage.excludedSinglePoints+=current.length;return;}
  // A repeated stationary pair is a location observation but not a ridden line.
  if(!current.some((p,i)=>i>0&&haversine(current[i-1],p)>0.01)){coverage.excludedSinglePoints+=current.length;return;}
  segments.push(current);renderSegments.push(...splitRender(current));coverage.measuredSegments++;for(let i=1;i<current.length;i++)traversePair(current[i-1],current[i],zCells,legacyCells,heatCells);
 }
 for(const source of ride.segments){if(!Array.isArray(source))throw TypeError('Expected segmented original track');let current=[];
  for(const raw of source){if(++coverage.inputPoints>MAX_RIDE_POINTS)throw RangeError('Original track point capacity exceeded');const p=point(raw);
   if(!p||(!untimed&&p.recordedAt===null)){coverage.invalidPoints++;if(current.length)coverage.gapBreaks++;flush(current);current=[];continue;}
   coverage.validPoints++;
   const prior=current.at(-1);if(prior){const distance=haversine(prior,p),time=prior.recordedAt!==null&&p.recordedAt!==null?(p.recordedAt-prior.recordedAt)/1000:null;
    const valid=time===null?untimed&&distance<=limits.maxUntimedGapMeters:time>0&&time<=limits.maxGapSeconds&&distance<=limits.maxGapMeters&&distance/time*3.6<=limits.maxSpeedKmh;
    if(!valid){coverage.gapBreaks++;flush(current);current=[];}
   }
   current.push(p);
  }flush(current);
 }
 return segments.length?{id:ride.id,status:'available',sourceKind:'user-supplied-original-gps',persistence:'none',tiles:{z14:[...zCells].sort(),legacy:[...legacyCells].sort()},segments,routeRenderSegments:renderSegments,heatCells,coverage}:empty(ride,'no-geometry',coverage);
}
// Per-ride deduplicated traversed z17 cells, then 3x3 isotropic-ish kernel in
// projected pixels. One ride contributes at most 1 to any cell, so dense sampling
// or looping within one tile does not inflate ride visit heat. Kernel reflects
// visualization intensity, NOT actual visited tiles or measurement locations.
function smoothedRideHeat(cells){const map=new Map();for(const id of cells){const x=id%HEAT_W,y=Math.floor(id/HEAT_W);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const yy=y+dy;if(yy<0||yy>=HEAT_W)continue;const key=yy*HEAT_W+mod(x+dx,HEAT_W),weight=dx===0&&dy===0?1:dx===0||dy===0?.45:.2;if(!map.has(key)&&map.size>=MAX_CELLS)throw RangeError('Heatmap capacity exceeded');map.set(key,Math.max(map.get(key)??0,weight));}}return map;}
function accumulate(map,key,value){if(!map.has(key)&&map.size>=MAX_CELLS)throw RangeError('Aggregate map capacity exceeded');map.set(key,(map.get(key)??0)+value);}
export function ownerGeoCoverage(rides,options={}){
 config(options);if(!Array.isArray(rides)||rides.length>MAX_RIDES)throw RangeError('Original ride collection invalid');const ids=new Set(),results=[],z14=new Map(),legacy=new Map(),heat=new Map(),counts={available:0,excludedVirtual:0,noGeometry:0};let totalPoints=0;
 for(const ride of rides){requireRide(ride,options);if(ids.has(ride.id))throw Error('Duplicate original ride ID');ids.add(ride.id);
  if(Array.isArray(ride.segments))for(const seg of ride.segments){if(Array.isArray(seg))totalPoints+=seg.length;if(totalPoints>MAX_TOTAL_POINTS)throw RangeError('Original archive point capacity exceeded');}
  const out=projectOwnerRideGeometry(ride,options);if(out.status==='available'){counts.available++;for(const id of out.tiles.z14)accumulate(z14,id,1);for(const id of out.tiles.legacy)accumulate(legacy,id,1);for(const [key,value] of smoothedRideHeat(out.heatCells))accumulate(heat,key,value);}else if(out.status==='excluded-virtual')counts.excludedVirtual++;else counts.noGeometry++;
  // Raw records and all unrecognized metadata stay outside this projection.
  const {heatCells,...render}=out;results.push(render);
 }
 const cells=[...heat.entries()].sort((a,b)=>a[0]-b[0]).map(([key,intensity])=>({x:key%HEAT_W,y:Math.floor(key/HEAT_W),intensity:Math.round(intensity*1000)/1000}));
 return {sourceKind:'user-supplied-original-gps',persistence:'none',rides:results,counts,visits:{z14,legacy},heatmap:{zoom:HEAT_Z,kernel:'per-ride-max-3x3',units:'relative unique-ride intensity',notVisitedTiles:true,cells}};
}
