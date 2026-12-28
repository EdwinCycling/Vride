import {UID,RIDE_ID} from './model.mjs';
import {validateOrangeStatsAnnotation} from '../../../assets/orangestats-environment-import.mjs';
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const MAX_SESSION=14*86400000;
export function createEnvironmentHandler({verifyIdToken,store,now=Date.now,backgroundPaused=false}){
 return async request=>{
  const url=new URL(request.url);if(url.pathname!=='/api/ride-environment'||!['GET','POST'].includes(request.method))return json({error:'Not found'},404);
  const bearer=/^Bearer ([^\s]+)$/i.exec(request.headers.get('authorization')||'')?.[1];
  if(!bearer)return json({error:'Sign in first'},401);
  let token;try{token=await verifyIdToken(bearer,true);}catch{return json({error:'Sign in first'},401);}
  if(!UID.test(token?.uid??'')||!token.firebase?.sign_in_provider||token.firebase.sign_in_provider==='anonymous'||
   !Number.isSafeInteger(token.auth_time)||token.auth_time<1||now()-token.auth_time*1000>MAX_SESSION||token.auth_time*1000>now()+60000)return json({error:'Sign in first'},401);
  const uid=token.uid;
  try{
   if(request.method==='GET'){
    if(url.searchParams.has('id')){const id=url.searchParams.get('id');if(!RIDE_ID.test(id||''))return json({error:'Invalid ride'},400);return json({ride:await store.read(uid,id)});}
    if(url.searchParams.get('list')==='1'){
     const at=url.searchParams.get('at'),id=url.searchParams.get('cursor');
     if((at===null)!==(id===null)||at!==null&&(!/^\d{1,15}$/.test(at)||!RIDE_ID.test(id||'')))return json({error:'Invalid cursor'},400);
     return json(await store.list(uid,{cursor:at===null?null:{at:Number(at),id},limit:50}));
    }
    return json({...await store.status(uid),...(backgroundPaused?{backgroundPaused:true}:{})});
   }
   const reader=request.body?.getReader();if(!reader)return json({error:'Invalid request'},400);
   let size=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>98304){await reader.cancel();return json({error:'Invalid request'},400);}chunks.push(value);}
   let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return json({error:'Invalid request'},400);}
   if(body?.action==='import-legacy'){
    if(Object.keys(body).some(k=>!['action','rows'].includes(k))||!Array.isArray(body.rows)||body.rows.length<1||body.rows.length>25)return json({error:'Invalid import'},400);
    const rows=body.rows.map(validateOrangeStatsAnnotation);
    if(rows.some(r=>!r)||new Set(rows.map(r=>r.id)).size!==rows.length)return json({error:'Invalid import'},400);
    return json(await store.importLegacy(uid,rows));
   }
   if(body?.action==='lookup'){
    if(Object.keys(body).some(k=>!['action','ids'].includes(k))||!Array.isArray(body.ids)||body.ids.length<1||body.ids.length>25||
     new Set(body.ids).size!==body.ids.length||!body.ids.every(id=>typeof id==='string'&&RIDE_ID.test(id)))return json({error:'Invalid rides'},400);
    return json({rides:await store.lookup(uid,body.ids)});
   }
   if(!body||!['enable','pause','refresh','erase'].includes(body.action)||Object.keys(body).some(k=>!['action','usage'].includes(k))||
    body.action==='enable'&&body.usage!=='non-commercial'||body.action!=='enable'&&body.usage!==undefined)return json({error:'Invalid request'},400);
   if(backgroundPaused&&['enable','refresh'].includes(body.action))return json({error:'Automatic environment enrichment is temporarily paused.',backgroundPaused:true},409);
   return json({...await store.command(uid,body.action,body.usage),...(backgroundPaused?{backgroundPaused:true}:{})});
  }catch{return json({error:'Environment service unavailable'},503);}
 };
}
