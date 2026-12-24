const W=16384, H=131072, MAX_POINTS=20000, MAX_CELLS=12000;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/** Decode the Google-format summary supplied by Strava. Invalid or incomplete
 * polylines are rejected in full. No missing locations are reconstructed. */
export function decodeStravaPolyline(value) {
  if(typeof value!=='string'||value.length<2||value.length>24000)return [];
  let at=0,lat=0,lon=0;const points=[];
  function part(){
    let result=0,shift=0;
    for(let i=0;i<7&&at<value.length;i++){
      const b=value.charCodeAt(at++)-63;if(b<0||b>63)throw Error();
      result+=(b&31)*2**shift;
      if(b<32)return result%2?-(Math.floor(result/2)+1):result/2;
      shift+=5;
    }
    throw Error();
  }
  try{
    while(at<value.length){
      lat+=part();lon+=part();
      const p=[lat/1e5,lon/1e5];
      if(Math.abs(p[0])>85.05112878||Math.abs(p[1])>180||points.length>=MAX_POINTS)return [];
      points.push(p);
    }
  }catch{return [];}
  return points.length>=2?points:[];
}
function tile([lat,lon],w){
  return [clamp(Math.floor((lon+180)/360*w),0,w-1),
    clamp(Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*w),0,w-1)];
}
function bounds(x,y,w){
  const lat=n=>Math.atan(Math.sinh(Math.PI*(1-2*n/w)))*180/Math.PI;
  return [[lat(y+1),x/w*360-180],[lat(y),(x+1)/w*360-180]];
}
function sample(points,max=180){
  if(points.length<=max)return points;
  return Array.from({length:max},(_,i)=>points[Math.round(i*(points.length-1)/(max-1))]);
}
/** Use a coarser heat grid for large selections. Each ride counts once per
 * cell, even when several of its points fall in the same coarser cell. */
export function aggregateStravaHeat(rideCells,maxCells=MAX_CELLS){
  let w=H,scale=1,counts;
  do{
    counts=new Map();
    for(const keys of rideCells){
      const unique=new Set();
      for(const k of keys){
        const x=Math.floor((k%H)/scale),y=Math.floor(Math.floor(k/H)/scale);
        unique.add(y*w+x);
      }
      for(const k of unique)counts.set(k,(counts.get(k)||0)+1);
    }
    if(counts.size<=maxCells||w<=8)break;
    w/=2;scale*=2;
  }while(true);
  return {width:w,counts};
}
/** One visit per ride and cell, based on the returned summary vertices. */
export function buildStravaMapLayers(rides,{selectedId=null,cache=new Map()}={}){
  const routes=[],visited=new Map(),heatRides=[],fresh=new Map();let usable=0;
  const ordered=[...rides].sort((a,b)=>Date.parse(a.startedAt)-Date.parse(b.startedAt)||a.id.localeCompare(b.id));
  for(const ride of ordered){
    let item=cache.get(ride.id);
    if(!item||item.line!==ride.polyline){
      const points=decodeStravaPolyline(ride.polyline),z=new Set(),h=new Set();
      for(const p of points){const [x,y]=tile(p,W),[hx,hy]=tile(p,H);z.add(y*W+x);h.add(hy*H+hx);}
      item={line:ride.polyline,points,z,h};cache.set(ride.id,item);
    }
    if(!item.points.length)continue;
    usable++;
    routes.push({active:ride.id===selectedId,points:sample(item.points,selectedId===ride.id?2000:180),id:ride.id});
    for(const k of item.z){if(ride.id===selectedId&&!visited.has(k))fresh.set(k,1);visited.set(k,(visited.get(k)||0)+1);}
    heatRides.push(item.h);
  }
  const cells=(m,w)=>m.size>MAX_CELLS?[]:[...m].map(([k,count])=>({bounds:bounds(k%w,Math.floor(k/w),w),count}));
  const heat=aggregateStravaHeat(heatRides);
  return {routes,cells:cells(visited,W),newCells:cells(fresh,W),heatCells:cells(heat.counts,heat.width),usable,
    heatZoom:Math.log2(heat.width),omitted:{visited:visited.size>MAX_CELLS,heat:heat.counts.size>MAX_CELLS},cache};
}
