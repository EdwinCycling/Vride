// Authored local weather scenario, never an observed or forecast condition.
// Geographic summit from official OSM node: 60726578 v9, 2017-09-25.
export const TELEGRAPHE_RAIN_SOURCE=Object.freeze({name:'Col du Télégraphe',node:'60726578',version:9,latitude:45.2026999,longitude:6.4446143,lambert93:[970365.6212926218,6461829.309000054],source:'https://api.openstreetmap.org/api/0.6/node/60726578',license:'https://www.openstreetmap.org/copyright',innerRadiusM:220,outerRadiusM:1100,scenario:true});
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
// No new live API, no dependence on climb direction or named timing gate.
export function planSimulatedTelegrapheRain({origin,road,stations}){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||!road?.length||!stations||typeof stations.rowAtStation!=='function')return null;
 const [e,n]=TELEGRAPHE_RAIN_SOURCE.lambert93,center=[e-origin[0],origin[1]-n];let best=Infinity,anchorM=0;
 for(let i=1;i<road.length;i++){const a=road[i-1],b=road[i],dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((center[0]-a[0])*dx+(center[1]-a[2])*dz)/(dx*dx+dz*dz||1))),d=Math.hypot(center[0]-a[0]-t*dx,center[1]-a[2]-t*dz);if(d<best){best=d;anchorM=stations.stationAtRow(i-1+t);}}
 // Only courses that physically traverse this pass, not other nearby regions.
 if(best>75)return null;
 const amountAt=s=>{const r=stations.rowAtStation(s),i=Math.floor(r),j=Math.min(road.length-1,i+1),t=r-i,x=road[i][0]+(road[j][0]-road[i][0])*t,z=road[i][2]+(road[j][2]-road[i][2])*t,d=Math.hypot(x-center[0],z-center[1]);return 1-smooth(TELEGRAPHE_RAIN_SOURCE.innerRadiusM,TELEGRAPHE_RAIN_SOURCE.outerRadiusM,d);};
 return {center,anchorM,anchorDistanceM:best,amountAt,scenario:true,visualOnly:true};
}
export function telegrapheScenarioEnabled(preference,mode){return mode!=='off'&&(preference===true||(preference==null&&mode==='golden'));}
// Preserve base weather exactly outside the local zone / when opted out.
// Reuse existing visualWx keys only; no grade, wind or trainer data.
export function blendTelegrapheScenarioRain(out,base,rain,amount){
 const a=Math.max(0,Math.min(1,Number(amount)||0));if(!a)return base;
 for(const key of Object.keys(base)){const b=base[key],v=rain[key];if(Array.isArray(b)){const row=Array.isArray(out[key])&&out[key].length===b.length?out[key]:new Array(b.length);for(let i=0;i<b.length;i++)row[i]=Number.isFinite(v?.[i])?b[i]+(v[i]-b[i])*a:b[i];out[key]=row;}else if(Number.isFinite(b)&&Number.isFinite(v))out[key]=b+(v-b)*a;else out[key]=b;}
 return out;
}
