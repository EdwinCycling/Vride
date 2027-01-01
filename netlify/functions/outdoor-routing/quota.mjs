import {createHash} from 'node:crypto';
const DAY=86400000,MIN=60000,LEASE=25000,SHARDS=4;
const limits=Object.freeze({owner:30,ownerWind:6,orsDay:800,orsMinute:32,brouterDay:120,brouterMinute:20,windDay:100,windMinute:20});
// Defaults are hard ceilings; operators may lower but never disable or raise them here.
export function outdoorQuotaConfig(get=()=>undefined){return Object.fromEntries(Object.entries(limits).map(([k,max])=>{const value=get('OUTDOOR_QUOTA_'+k.replace(/[A-Z]/g,c=>'_'+c).toUpperCase());if(value==null||value==='')return [k,max];if(!/^\d+$/.test(String(value))||!Number.isSafeInteger(Number(value))||Number(value)<0||Number(value)>max)throw Error('Invalid outdoor quota configuration');return [k,Number(value)];}));}
const df=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'});
export function amsterdamDay(at){const parts=Object.fromEntries(df.formatToParts(at).map(({type,value})=>[type,value]));return `${parts.year}-${parts.month}-${parts.day}`;}
function midnight(at){const day=amsterdamDay(at);let a=at,b=at+26*3600000;while(b-a>1000){const mid=Math.floor((a+b)/2);if(amsterdamDay(mid)===day)a=mid;else b=mid;}return Math.ceil(b/1000);}
const validCount=n=>Number.isSafeInteger(n)&&n>=0;
function partition(cap,i){return Math.floor(cap/SHARDS)+(i<cap%SHARDS?1:0);}
function ring(raw,at,span,step,units,cap){
 if(!Array.isArray(raw)||raw.length>Math.ceil((span+LEASE)/step)+2)throw Error('Invalid budget state');
 const edge=at-span-LEASE,cur=Math.floor(at/step)*step,live=[];let total=0,previous=-1;
 for(const row of raw){if(!validCount(row?.at)||row.at%step||row.at<=previous||row.at>cur||!validCount(row.units)||row.units===0)throw Error('Invalid budget bucket');previous=row.at;if(row.at+step>edge){live.push({...row});total+=row.units;}}
 if(total+units>cap){let left=total,retry=at+span+LEASE;for(const row of live){left-=row.units;if(left+units<=cap){retry=row.at+step+span+LEASE;break;}}return {ok:false,retryAt:retry};}
 if(live.at(-1)?.at===cur)live.at(-1).units+=units;else live.push({at:cur,units});return {ok:true,live};
}
function budget(raw,at,units,day,minute){if(raw!==null&&(!Array.isArray(raw?.day)||!Array.isArray(raw?.minute)))throw Error('Invalid budget state');const a=ring(raw?.day??[],at,DAY,900000,units,day),b=ring(raw?.minute??[],at,MIN,10000,units,minute);return a.ok&&b.ok?{ok:true,state:{day:a.live,minute:b.live}}:{ok:false,retryAt:Math.max(a.ok?at:a.retryAt,b.ok?at:b.retryAt)};}
const key=uid=>createHash('sha256').update(uid).digest('hex');
function breaker(snapshot,at){if(!snapshot.exists)return 0;const until=snapshot.data().until;if(!validCount(until)||until>at+DAY+LEASE)throw Error('Invalid provider breaker');return until;}
export function createOutdoorQuota({db,clock=Date.now,config=outdoorQuotaConfig()}={}){
 if(!db?.runTransaction||!db?.collection)throw Error('Missing durable quota store');
 for(const [k,max] of Object.entries(limits))if(!validCount(config[k])||config[k]>max)throw Error('Invalid quota configuration');
 const providerRef=p=>db.collection('vrideOutdoorBreaker').doc(p),shardRef=(p,i)=>db.collection('vrideOutdoorQuota').doc(`${p}-${i}`);
 async function reserve({uid,provider,routeUnits,wantsWind}){
  if(typeof uid!=='string'||!uid||uid.length>128||!['ors','brouter'].includes(provider)||![1,5].includes(routeUnits)||typeof wantsWind!=='boolean')throw Error('Invalid budget reservation');
  const id=key(uid),shard=parseInt(id.slice(0,8),16)%SHARDS,ownerRef=db.collection('vrideOutdoorOwners').doc(id),routeRef=shardRef(provider,shard),windRef=shardRef('wind',shard);
  return db.runTransaction(async tx=>{
   const at=clock(),day=amsterdamDay(at),[ownerSnap,routeSnap,routeBreaker]=await Promise.all([tx.get(ownerRef),tx.get(routeRef),tx.get(providerRef(provider))]);
   const old=ownerSnap.exists?ownerSnap.data():null;if(old&&(!/^\d{4}-\d{2}-\d{2}$/.test(old.day)||!validCount(old.route)||!validCount(old.wind)||old.day>day))throw Error('Invalid owner budget');
   const owner=old?.day===day?{...old}:{day,route:0,wind:0};
   if(owner.route+routeUnits>config.owner)return {allowed:false,retryAt:midnight(at)*1000,reason:'owner'};
   const blocked=breaker(routeBreaker,at);if(blocked>at)return {allowed:false,retryAt:blocked,reason:'provider'};
   const route=budget(routeSnap.exists?routeSnap.data():null,at,routeUnits,partition(config[provider+'Day'],shard),partition(config[provider+'Minute'],shard));
   if(!route.ok)return {allowed:false,retryAt:route.retryAt,reason:'global'};
   let wind=null;
   if(wantsWind&&owner.wind<config.ownerWind){const [ws,wb]=await Promise.all([tx.get(windRef),tx.get(providerRef('wind'))]);if(breaker(wb,at)<=at){const w=budget(ws.exists?ws.data():null,at,1,partition(config.windDay,shard),partition(config.windMinute,shard));if(w.ok)wind=w;}}
   tx.set(ownerRef,{day,route:owner.route+routeUnits,wind:owner.wind+(wind?1:0)});tx.set(routeRef,route.state);if(wind)tx.set(windRef,wind.state);
   return {allowed:true,routeUnits,wind:!!wind,expiresAt:at+LEASE};
  },{maxAttempts:3});
 }
 async function block(provider,retryAfter){if(!['ors','brouter','wind'].includes(provider))throw Error('Invalid provider');const at=clock();let ms=/^\d+$/.test(retryAfter??'')?Number(retryAfter)*1000:Date.parse(retryAfter??'')-at;if(!Number.isFinite(ms))ms=15*MIN;const until=at+Math.min(DAY,Math.max(MIN,ms)),ref=providerRef(provider);return db.runTransaction(async tx=>{const s=await tx.get(ref);tx.set(ref,{until:Math.max(breaker(s,at),until)});},{maxAttempts:3});}
 return {reserve,block};
}
