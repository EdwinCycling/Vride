import {distanceMeters} from './outdoor-routing-model.mjs';

// An approximate comparison with already loaded Strava summaries, kept on device.
export function estimateUnseenFraction(coordinates,history){
 if(!Array.isArray(history)||!history.length||coordinates.length<2)return null;
 const origin=coordinates[0],lat=origin[1]*Math.PI/180,scale=6371008.8*Math.PI/180;
 const project=([lon,y])=>{let dx=lon-origin[0];if(dx>180)dx-=360;if(dx< -180)dx+=360;return [dx*scale*Math.cos(lat),(y-origin[1])*scale];};
 const xy=coordinates.map(project),margin=160;
 const bounds=xy.reduce((b,[x,y])=>[Math.min(b[0],x-margin),Math.min(b[1],y-margin),Math.max(b[2],x+margin),Math.max(b[3],y+margin)],[Infinity,Infinity,-Infinity,-Infinity]);
 const grid=new Map(),cell=120,key=(x,y)=>Math.floor(x/cell)+','+Math.floor(y/cell);
 let count=0,segments=0;
 for(const line of history){
  if(!Array.isArray(line))continue;
  for(let i=1;i<line.length;i++){
   if(++segments>1500000)return null;
   const a=project(line[i-1]),b=project(line[i]);
   if(Math.max(a[0],b[0])<bounds[0]||Math.min(a[0],b[0])>bounds[2]||Math.max(a[1],b[1])<bounds[1]||Math.min(a[1],b[1])>bounds[3])continue;
   const steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/50));
   if(steps>4000)continue;
   for(let j=0;j<=steps;j++){
    const x=a[0]+(b[0]-a[0])*j/steps,y=a[1]+(b[1]-a[1])*j/steps;
    if(x<bounds[0]||x>bounds[2]||y<bounds[1]||y>bounds[3])continue;
    if(++count>300000)return null;
    const k=key(x,y);if(!grid.has(k))grid.set(k,[]);grid.get(k).push([x,y]);
   }
  }
 }
 let total=0,unseen=0;
 for(let i=1;i<coordinates.length;i++){
  const a=xy[i-1],b=xy[i],steps=Math.max(1,Math.ceil(distanceMeters(coordinates[i-1],coordinates[i])/100));
  if(steps>4000)return null;
  for(let j=0;j<steps;j++){
   const x=a[0]+(b[0]-a[0])*(j+.5)/steps,y=a[1]+(b[1]-a[1])*(j+.5)/steps;
   const gx=Math.floor(x/cell),gy=Math.floor(y/cell);let seen=false;
   for(let dx=-1;dx<=1&&!seen;dx++)for(let dy=-1;dy<=1&&!seen;dy++){
    for(const p of grid.get((gx+dx)+','+(gy+dy))||[])if(Math.hypot(x-p[0],y-p[1])<=120){seen=true;break;}
   }
   total++;if(!seen)unseen++;
  }
 }
 return total?Math.round(unseen/total*100):null;
}
