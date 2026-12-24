/** Incremental owner-original import orchestration; NO provider credentials,
 * network API integration, API-derived rows, or source-specific extraction.
 * An approved local/owner-original adapter must be supplied by the application.
 */
export const OWNER_ORIGINAL_YEAR=2026;
export const OWNER_ORIGINAL_KIND='owner-supplied-original';
const PAGE_LIMIT=25,MAX_PAGES=8,KEY='vride-owner-original-import-v1:';
const sourceIdValid=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]{0,47}$/.test(id);
const cursorValid=c=>c===null||typeof c==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(c);
const fresh=()=>({enabled:false,cursor:null,revision:0,retryNotBefore:0});
export class OwnerOriginalSourceError extends Error{constructor(message,options={}){super(message);this.name='OwnerOriginalSourceError';this.code=options.code;this.retryAfterMs=options.retryAfterMs;}}
const retryValid=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
function validOwner(uid){return typeof uid==='string'&&uid.length>0&&uid.length<=256&&!uid.includes('/');}
function validSource(s){return Boolean(s&&sourceIdValid(s.id)&&s.kind===OWNER_ORIGINAL_KIND&&s.approvedForDurableOwnerImport===true&&typeof s.readPage==='function');}
function controlKey(uid,id){if(!validOwner(uid)||!sourceIdValid(id))throw Error('Invalid import control owner/source.');return KEY+encodeURIComponent(uid)+':'+id+':'+OWNER_ORIGINAL_YEAR;}
/** Local preference/checkpoint only. Actual rides go through the owner archive DB.
 * The adapter contract prohibits secrets or activity payloads in checkpoint tokens.
 * This cache is per device; immutable archive IDs also dedupe across devices.
 */
export function createOwnerOriginalControlStore(storage){
 function read(uid,id){const raw=storage.getItem(controlKey(uid,id));if(raw===null)return fresh();let s;try{s=JSON.parse(raw);}catch{throw Error('Import control state unreadable.');}if(!s||typeof s.enabled!=='boolean'||!cursorValid(s.cursor)||!Number.isSafeInteger(s.revision)||s.revision<0||!retryValid(s.retryNotBefore??0)||Object.keys(s).some(k=>!['enabled','cursor','revision','retryNotBefore'].includes(k)))throw Error('Import control state invalid.');return {...s,retryNotBefore:s.retryNotBefore??0};}
 function write(uid,id,expected,patch){const old=read(uid,id);if(old.revision!==expected.revision||old.enabled!==expected.enabled||old.cursor!==expected.cursor||old.retryNotBefore!==(expected.retryNotBefore??0))throw Error('Import control state changed; retry without advancing.');const next={enabled:patch.enabled??old.enabled,cursor:Object.hasOwn(patch,'cursor')?patch.cursor:old.cursor,revision:old.revision+1,retryNotBefore:patch.retryNotBefore??old.retryNotBefore};if(typeof next.enabled!=='boolean'||!cursorValid(next.cursor)||!Number.isSafeInteger(next.revision)||!retryValid(next.retryNotBefore))throw Error('Invalid import checkpoint.');storage.setItem(controlKey(uid,id),JSON.stringify(next));return next;}
 return {read,write};
}
const count=n=>Number.isSafeInteger(n)&&n>=0;
function resultCounts(result,expected){const a=result?.added,d=result?.duplicates,c=result?.conflicts?.length,t=result?.deleted?.length;if(![a,d,c,t].every(count)||a+d+c+t!==expected)throw Error('Archive save confirmation incomplete; checkpoint not advanced.');return {added:a,duplicates:d,conflicts:c,deleted:t};}
/** Restricted source protocol: readPage({owner,year,afterCursor,limit,signal}) returns
 * {entries:[{owner,kind:'owner-supplied-original',activity:normalizedOwnerOriginal}],
 * nextCursor:string|null,complete:boolean}. The cursor is non-secret, stable,
 * resume-after-last-committed-entry, and MUST advance on any nonempty page.
 * No API cache/import or provider integration is registered by this module.
 */
export function createOwnerOriginalImportJob({getOwner,getApprovedSource,control,archive,canRun=()=>true,withLock,notify=()=>{},onProgress=()=>{},now=Date.now}){
 let generation=0,flight=null;const attempted=new Set();
 const resolve=()=>{const uid=getOwner(),source=getApprovedSource();return {uid,source:validSource(source)?source:null};};
 function status(){const {uid,source}=resolve();if(!validOwner(uid))return {state:'signed-out',available:false,enabled:false,year:OWNER_ORIGINAL_YEAR};if(!source)return {state:'source-unavailable',available:false,enabled:false,year:OWNER_ORIGINAL_YEAR};try{const s=control.read(uid,source.id),waiting=s.enabled&&(s.retryNotBefore??0)>now();return {state:flight?'running':waiting?'waiting-backoff':s.enabled?'enabled':'disabled',available:true,enabled:s.enabled,year:OWNER_ORIGINAL_YEAR,sourceId:source.id,...(waiting?{retryAt:s.retryNotBefore}:{})};}catch{return {state:'control-error',available:false,enabled:false,year:OWNER_ORIGINAL_YEAR};}}
 function reset(){generation++;flight?.abort.abort();flight=null;onProgress(status());}
 function setEnabled(flag){if(typeof flag!=='boolean')throw Error('Explicit import opt-in or opt-out required.');const {uid,source}=resolve();if(!validOwner(uid)||!source)throw Error('Approved owner-original source unavailable.');const old=control.read(uid,source.id);if(old.enabled!==flag)control.write(uid,source.id,old,{enabled:flag});if(!flag)reset();else onProgress(status());return status();}
 async function run({startup=false}={}){const {uid,source}=resolve();if(!validOwner(uid)||!source||!canRun()||flight)return status();let initial;try{initial=control.read(uid,source.id);}catch{return status();}if(!initial.enabled||(initial.retryNotBefore??0)>now())return status();const key=uid+':'+source.id+':'+OWNER_ORIGINAL_YEAR;if(startup&&attempted.has(key))return status();if(startup)attempted.add(key);
  if(typeof withLock!=='function')return {state:'lock-unavailable',available:false,enabled:true,year:OWNER_ORIGINAL_YEAR};
  const gen=++generation,abort=new AbortController();flight={abort,uid};let totals={pages:0,added:0,duplicates:0,conflicts:0,deleted:0},visible=true;const same=()=>generation===gen&&getOwner()===uid&&getApprovedSource()===source&&!abort.signal.aborted;const active=()=>{if(!same()||!canRun())throw Error('Owner, source or ride state changed.');const current=control.read(uid,source.id);if(!current.enabled)throw Error('Owner-original import disabled.');return current;};
  const progress=(state,extra={})=>{const report={state,available:true,enabled:true,year:OWNER_ORIGINAL_YEAR,...totals,...extra};if(same())onProgress(report);return report;};
  try{return await withLock('vride-owner-original-import:'+key,async()=>{let controlState=active(),prepared=false;if((controlState.retryNotBefore??0)>now())return progress('waiting-backoff',{retryAt:controlState.retryNotBefore});progress('running');const seenCursors=new Set([controlState.cursor]);
   for(let p=0;p<MAX_PAGES;p++){
    const latest=active();if(latest.revision!==controlState.revision||latest.cursor!==controlState.cursor)throw Error('Import checkpoint changed; retry.');
    let page;try{page=await source.readPage({owner:uid,year:OWNER_ORIGINAL_YEAR,afterCursor:controlState.cursor,limit:PAGE_LIMIT,signal:abort.signal});}catch(error){if(error?.code!=='rate-limited')throw error;active();const requested=Number(error.retryAfterMs),delay=Number.isSafeInteger(requested)&&requested>=0?Math.max(900000,requested):900000;const retryAt=Math.min(8640000000000000,Math.floor(now()+delay));controlState=control.write(uid,source.id,controlState,{retryNotBefore:retryAt});return progress('waiting-backoff',{retryAt,checkpointPreserved:true});}active();
    if(!page||!Array.isArray(page.entries)||page.entries.length>PAGE_LIMIT||typeof page.complete!=='boolean'||!Object.hasOwn(page,'nextCursor')||!cursorValid(page.nextCursor))throw Error('Invalid original-source page.');
    if((page.entries.length||!page.complete)&&(page.nextCursor===null||seenCursors.has(page.nextCursor)))throw Error('Original-source cursor did not advance.');
    if(!page.entries.length&&!page.complete)throw Error('Unbounded empty original-source pagination.');
    // Entire page checked before first archive write. Never accept API-derived,
    // differently owned, wrong-year or mismatched provenance records.
    if(page.entries.length&&!prepared){await archive.prepare({owner:uid,year:OWNER_ORIGINAL_YEAR});active();prepared=true;}
    const checked=[],ids=new Map();for(const entry of page.entries){active();if(!entry||entry.owner!==uid||entry.kind!==OWNER_ORIGINAL_KIND||!entry.activity||Object.hasOwn(entry,'apiData'))throw Error('Only same-owner original records are eligible.');const v=await archive.validate(entry.activity,{owner:uid,year:OWNER_ORIGINAL_YEAR});active();if(!v||typeof v.id!=='string'||typeof v.fingerprint!=='string')throw Error('Invalid original record validation.');const prior=ids.get(v.id);if(prior){if(prior!==v.fingerprint)throw Error('Conflicting original IDs in page; no write.');continue;}ids.set(v.id,v.fingerprint);checked.push(v);}
    active();if(checked.length){const committed=await archive.save(checked,{owner:uid,year:OWNER_ORIGINAL_YEAR});active();const r=resultCounts(committed,checked.length);for(const n of Object.keys(r))totals[n]+=r[n];totals.duplicates+=page.entries.length-checked.length;}
    active();if(page.entries.length&&page.nextCursor!==null&&page.nextCursor!==controlState.cursor){controlState=control.write(uid,source.id,controlState,{cursor:page.nextCursor,retryNotBefore:0});seenCursors.add(page.nextCursor);}totals.pages++;progress('running');
    if(page.complete){try{if(prepared){await archive.refresh({owner:uid,year:OWNER_ORIGINAL_YEAR});active();}}catch{if(!same())throw Error('Owner/source changed.');visible=false;}const report=progress('complete',{refreshConfirmed:visible});if(same()&&totals.added)notify(report);return report;}
   }
   try{if(prepared){await archive.refresh({owner:uid,year:OWNER_ORIGINAL_YEAR});active();}}catch{if(!same())throw Error('Owner/source changed.');visible=false;}const report=progress('paused-page-limit',{refreshConfirmed:visible});if(same()&&totals.added)notify(report);return report;
  });}catch{if(!same())return {state:'cancelled',year:OWNER_ORIGINAL_YEAR};return progress('retry-required',{checkpointPreserved:true});}finally{if(generation===gen)flight=null;}
 }
 return {status,setEnabled,run,reset};
}
