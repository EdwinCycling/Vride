import {createPolylineSampler} from './world-scenery.js?v=8';

// Authored short, intermittent cypress rows evoking the Val d'Orcia field
// boundaries. These are additions to the fictional Pienza return road only,
// not a claimed survey or a continuous avenue down every lane.
const SITES=Object.freeze([{id:'pienza-close-limestone-rise',station:3150,n:7,offset:19,side:-1,spacing:9.6},{id:'pienza-close-field-margin',station:6030,n:5,offset:24,side:1,spacing:10.4}]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function rand(n){let a=Math.imul(n^0x9e3779b9,0x85ebca6b);a=Math.imul(a^(a>>>13),0xc2b2ae35);return((a^(a>>>16))>>>0)/4294967296;}
export function planPienzaCypressAvenues({segments,nearest,ground,existing=[],protectedLand=()=>false}={}){
 if(!Array.isArray(segments)||typeof nearest!=='function'||typeof ground!=='function'||typeof protectedLand!=='function')return [];
 const edge=segments.find(s=>s.id==='pienza-close');if(!edge||edge.logicalOnly||edge.mapPoints?.length<2||!Number.isFinite(edge.lengthMeters))return [];
 const at=createPolylineSampler(edge.mapPoints),L=edge.lengthMeters,old=[];
 for(const p of existing){const x=Array.isArray(p)?p[0]:p.x,z=Array.isArray(p)?p[2]:p.z,r=Array.isArray(p)?4.3*(p[3]??1):p.radius??4.5;if([x,z,r].every(Number.isFinite)&&r>=0)old.push({x,z,radius:r});}
 const result=[];
 for(let k=0;k<SITES.length;k++){
  const site=SITES[k];if(site.station<100||site.station>L-100)continue;
  // Entire small row must work. Alternative sides/offsets remain close to the
  // same field, rather than a random fallback somewhere else on the route.
  for(const [side,offset,shift] of [[site.side,site.offset,0],[site.side,site.offset+9,0],[-site.side,site.offset+7,0],[site.side,site.offset+5,35]]){
   const siteStation=site.station+shift,t=siteStation/L,p=at(t),a=at(clamp((siteStation-8)/L,0,1)),b=at(clamp((siteStation+8)/L,0,1)),dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);if(d<.1)continue;
   const tx=dx/d,tz=dz/d,rows=[];let valid=true;
   for(let j=0;j<site.n;j++){
    const seed=1000*(k+1)+j,along=(j-(site.n-1)*.5)*site.spacing+(rand(seed+31)-.5)*1.8;
    const lateral=offset+(rand(seed+75)-.5)*2.1,x=p[0]+tx*along-tz*lateral*side,z=p[1]+tz*along+tx*lateral*side;
    const scale=.86+.25*rand(seed+3),width=1.9*scale,height=10.6*scale,radius=width*.51;
    const nr=nearest(x,z,70),y=ground(x,z);
    if(!nr||!Number.isFinite(nr.d)||nr.d<12+radius||!Number.isFinite(y)||y<2||y>900||[...old,...result,...rows].some(q=>Math.hypot(x-q.x,z-q.z)<radius+q.radius+1.1)){valid=false;break;}
    const reach=Math.max(2,radius*1.1);const probes=[[0,0],[reach,0],[-reach,0],[0,reach],[0,-reach],[reach,reach],[-reach,reach],[reach,-reach],[-reach,-reach]];
    const ys=probes.map(([u,v])=>ground(x+u,z+v));
    if(probes.some(([u,v])=>protectedLand(x+u,z+v))||!ys.every(Number.isFinite)||Math.max(...ys)-Math.min(...ys)>reach*.58){valid=false;break;}
    rows.push({avenueId:site.id,sourceStation:siteStation,type:'cypress',x,y:y-.09,z,width,height,radius,rotation:rand(seed+101)*Math.PI*2,rank:.07+.10*rand(seed+140),edge:edge.id,biome:'tuscan',range:'tall'});
   }
   if(valid&&rows.length===site.n){result.push(...rows);break;}
  }
 }
 return result;
}
