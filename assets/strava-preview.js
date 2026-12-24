// Temporary owner-only display. API results never enter the ride archive or browser persistence.
const isStravaArchive=r=>r?.source==='strava-export'||r?.source==='strava-api';
export function archiveCutoffSeconds(rows){
  const dates=(Array.isArray(rows)?rows:[]).filter(isStravaArchive).map(r=>Date.parse(r.startedAt||'')).filter(n=>Number.isFinite(n)&&n>0);
  return dates.length?Math.floor(dates.reduce((a,b)=>Math.max(a,b))/1000):null;
}
export const PREVIEW_DISPLAY_TTL_MS=15*60*1000;
const MAX_ARCHIVE_IDS=2000,MAX_NATIVE_IDS=1000,MAX_ARCHIVE_PAGES=18;
const inRange=(r,start,end)=>{const t=Date.parse(r?.startedAt||r?.endedAt||'');return t>=start&&t<end;};
const exactArchiveId=r=>{const value=r?.stravaActivityId;if(typeof value==='number'&&!Number.isSafeInteger(value))return null;const id=String(value??(typeof r?.id==='string'&&r.id.startsWith('strava-export-')?r.id.slice(14):''));return /^[1-9]\d{0,19}$/.test(id)?id:null;};
export function previewArchiveRange(rows,year,now=Date.now()){
  if(!Number.isInteger(year)||year<1900||year>new Date(now).getUTCFullYear())return null;
  const start=Date.UTC(year,0,1),end=Math.min(Date.UTC(year+1,0,1),now);
  const selected=(Array.isArray(rows)?rows:[]).filter(r=>inRange(r,start,end));
  const excludeIds=[...new Set(selected.filter(isStravaArchive).map(exactArchiveId).filter(Boolean))];
  const nativeRideIds=[...new Set(selected.filter(r=>!isStravaArchive(r)).map(r=>String(r.id??'')).filter(id=>/^[a-zA-Z0-9_-]{1,100}$/.test(id)&&!id.startsWith('strava-export-')))];
  if(excludeIds.length>MAX_ARCHIVE_IDS||nativeRideIds.length>MAX_NATIVE_IDS||end<=start)return null;
  return {after:start/1000-1,before:Math.floor(end/1000),excludeIds,...(nativeRideIds.length?{nativeRideIds}:{})};
}
// Calendar-year indexing may differ from UTC at New Year; previous/next boundary pages
// are examined only as needed and only summary records are retained in this request.
async function readArchiveRows(archive,year,now,assertActive){
  if(!archive||typeof archive.listYear!=='function')throw Error('Archive unavailable');
  const start=Date.UTC(year,0,1),end=Math.min(Date.UTC(year+1,0,1),now),rows=[],seenIds=new Set();let pages=0;
  const years=[year,year-1];if(end>=Date.UTC(year+1,0,1)-14*3600000)years.push(year+1);
  for(const indexedYear of years){let cursor=null;const seen=new Set();
    do{assertActive();if(++pages>MAX_ARCHIVE_PAGES)throw Error('Archive bound exceeded');
      const page=await archive.listYear(indexedYear,{pageSize:150,cursor});assertActive();
      if(!page||!Array.isArray(page.rides)||page.rides.length>150||!('cursor' in page))throw Error('Invalid archive page');
      for(const row of page.rides){if(!inRange(row,start,end))continue;if(!isStravaArchive(row)||!exactArchiveId(row))throw Error('Invalid archive ID');const id=exactArchiveId(row);if(!seenIds.has(id)){seenIds.add(id);rows.push(row);}if(rows.length>MAX_ARCHIVE_IDS)throw Error('Archive bound exceeded');}
      cursor=page.cursor;if(cursor!==null){if(!Number.isFinite(cursor?.startEpochMs)||typeof cursor.id!=='string'||!cursor.id)throw Error('Invalid archive cursor');const key=JSON.stringify([cursor.startEpochMs,cursor.id]);if(seen.has(key))throw Error('Archive pagination repeated');seen.add(key);if(cursor.startEpochMs<start)break;}
    }while(cursor);
  }
  return rows;
}
export function createStravaPreviewClient({getRides,getOwner=()=>null,getArchive=null,authorizedFetch,display,rangeYear=()=>new Date().getUTCFullYear(),now=Date.now,schedule=setTimeout,cancel=clearTimeout}){
  let attempted=false,generation=0,controller=null,expiryTimer=null;
  function stopExpiry(){if(expiryTimer!==null){cancel(expiryTimer);expiryTimer=null;}}
  function clear(){generation++;controller?.abort();controller=null;stopExpiry();attempted=false;display({status:'hidden'});}
  // Activity data is only a transient display, never a cache. Expiration does
  // not restart polling or reset the once-per-open attempt gate.
  function expireLater(id,owner){stopExpiry();expiryTimer=schedule(()=>{if(id!==generation||getOwner()!==owner)return;expiryTimer=null;generation++;display({status:'hidden'});},PREVIEW_DISPLAY_TTL_MS);expiryTimer?.unref?.();}
  async function check(state){
    if(attempted||!state?.previewAvailable||!state?.previewConsented)return;
    attempted=true;
    const lastSuccessfulAt=Number.isFinite(state.previewLastSuccessfulAt)?state.previewLastSuccessfulAt:null;
    if(Number(state.previewNextCheckAt)>now()){display({status:'waiting',retryAt:state.previewNextCheckAt,lastSuccessfulAt});return;}
    const id=++generation,owner=getOwner(),active=()=>id===generation&&getOwner()===owner;controller=new AbortController();display({status:'checking',lastSuccessfulAt});
    const assertActive=()=>{if(!active())throw Error('Preview owner changed');};
    let range;
    try{
      const year=Number(rangeYear()),at=now(),local=getRides();if(!Array.isArray(local))throw Error('Local archive unavailable');
      let rows=local;if(getArchive){if(!owner)throw Error('Archive owner unavailable');const start=Date.UTC(year,0,1),end=Math.min(Date.UTC(year+1,0,1),at);if(local.some(r=>isStravaArchive(r)&&inRange(r,start,end)&&!exactArchiveId(r)))throw Error('Local archive IDs incomplete');const archive=await getArchive(owner);assertActive();rows=[...local,...await readArchiveRows(archive,year,at,assertActive)];assertActive();}
      range=previewArchiveRange(rows,year,at);if(!range){display({status:'invalidRange'});if(id===generation)controller=null;return;}
    }catch{if(active())display({status:'archiveError',lastSuccessfulAt});if(id===generation)controller=null;return;}
    try{
      assertActive();const response=await authorizedFetch('/api/strava/recent-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(range),signal:controller.signal});
      const data=await response.json();if(!active())return;
      if(!response.ok){
        if(response.status===401||response.status===403){display({status:'withdrawn'});return;}
        if(response.status===429){const seconds=Number(response.headers.get('Retry-After')||data.retryAfter);display({status:'waiting',lastSuccessfulAt,retryAt:now()+Math.max(900,Math.min(86400,Number.isFinite(seconds)?seconds:900))*1000});return;}
        throw Error('preview unavailable');
      }
      if(!Number.isSafeInteger(data.count)||data.count<0||typeof data.complete!=='boolean')throw Error('preview unavailable');
      const activities=(Array.isArray(data.activities)?data.activities:[]).slice(0,20).filter(a=>typeof a?.startedAt==='string'&&typeof a?.sportType==='string').map(a=>({startedAt:a.startedAt,sportType:a.sportType}));
      display({status:'ready',count:data.count,complete:data.complete,activities,lastSuccessfulAt:now()});expireLater(id,owner);
    }catch{if(active())display({status:'error',lastSuccessfulAt});}
    finally{if(id===generation)controller=null;}
  }
  return {check,clear};
}

