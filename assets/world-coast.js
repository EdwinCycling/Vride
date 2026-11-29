/** Shoreline south of the road network; positive z points toward the sea. */
export function baseCoastline(x) {
 const shore=[[-6000,2310],[-4800,2040],[-4200,1785],[-3600,1635],[-3000,1515],[-2400,1365],[-1920,1320],[1500,1545],[4200,1890],[6000,2280]];
 for(let i=1;i<shore.length;i++) if(x<=shore[i][0]) {const a=shore[i-1],b=shore[i],t=Math.max(0,(x-a[0])/(b[0]-a[0]));return a[1]+(b[1]-a[1])*t+30;}
 return shore.at(-1)[1]+30;
}
/** Precompute a smooth coastal envelope with a beach beyond every road. */
export function createWorldCoastline(points,{step=80,reach=800,margin=90,slope=.7}={}) {
 const bins=new Map();
 for(const p of points) {
  if(!Number.isFinite(p.x)||!Number.isFinite(p.z))continue;
  const localReach=Math.max(reach,(p.z+margin-baseCoastline(p.x)+400)/slope),r=Math.ceil(localReach/step);
  const center=Math.round(p.x/step);
  for(let i=center-r;i<=center+r;i++) {const x=i*step,dist=Math.abs(x-p.x);if(dist>localReach)continue;const h=p.z+margin-dist*slope;if(h>(bins.get(i)??-Infinity))bins.set(i,h);}
 }
 return x=>{const f=x/step,i=Math.floor(f),t=f-i;const a=Math.max(baseCoastline(i*step),bins.get(i)??-Infinity),b=Math.max(baseCoastline((i+1)*step),bins.get(i+1)??-Infinity);return a+(b-a)*t;};
}
