import {compileFtpTimeline} from '../assets/training-power-core.mjs';
export const FTP_TIMELINE_MAX_ENTRIES=365;
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>='1900-01-01'&&d<='2099-12-31'&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(Date.parse(d+'T00:00:00Z')).toISOString().slice(0,10)===d;
const validWatts=w=>Number.isInteger(w)&&w>=1&&w<=2000;
function decode(snapshot){const x=snapshot.data(),day=snapshot.id;if(!validDay(day)||!x||Object.keys(x).sort().join(',')!=='createdAt,effectiveDay,schemaVersion,watts'||x.schemaVersion!==1||x.effectiveDay!==day||!validWatts(x.watts)||typeof x.createdAt?.isEqual!=='function')throw Error('Stored FTP entry is invalid; refusing changes.');return {day,watts:x.watts,createdAt:x.createdAt};}
const timeline=rows=>compileFtpTimeline(rows.map(x=>({effectiveAt:x.day+'T00:00:00.000Z',watts:x.watts}))).map(({effectiveAt,watts})=>({effectiveAt,watts}));
export function createOwnerFtpHistoryStore({db,sdk,owner,getOwner,now=()=>Date.now()}={}){
 if(typeof owner!=='string'||!owner||owner.includes('/')||owner.length>128||!db||!sdk||typeof getOwner!=='function')throw Error('Authenticated owner required.');
 const col=sdk.collection(db,'users',owner,'ftpHistory');let loaded=null,busy=false;
 const check=()=>{if(getOwner()!==owner){loaded=null;throw Error('Account changed while accessing FTP history.');}};
 const today=()=>new Date(now()).toISOString().slice(0,10),ref=day=>sdk.doc(db,'users',owner,'ftpHistory',day);
 async function loadTimeline(){check();if(busy)throw Error('FTP change pending.');loaded=null;const snap=await sdk.getDocsFromServer(sdk.query(col,sdk.orderBy(sdk.documentId()),sdk.limit(FTP_TIMELINE_MAX_ENTRIES+1)));check();if(snap.size>FTP_TIMELINE_MAX_ENTRIES)throw Error('FTP history exceeds supported limit; refusing partial history.');const rows=snap.docs.map(decode);if(rows.some(x=>x.day>today()))throw Error('Stored FTP entry is in the future.');loaded=new Map(rows.map(x=>[x.day,x]));return timeline(rows);}
 async function addEntry({day,watts,confirmed=false}={}){check();if(!confirmed||!validDay(day)||day>today()||!validWatts(watts))throw Error('Explicit valid dated FTP save required.');if(!loaded||busy)throw Error('Load FTP history before modifying.');if(loaded.has(day))throw Error('FTP date already exists. Delete explicitly before replacing.');if(loaded.size>=FTP_TIMELINE_MAX_ENTRIES)throw Error('FTP history entry limit.');busy=true;
 try{await sdk.runTransaction(db,async tx=>{check();const existing=await tx.get(ref(day));check();if(existing.exists())throw Error('FTP date already exists. Reopen Training.');tx.set(ref(day),{schemaVersion:1,effectiveDay:day,watts,createdAt:sdk.serverTimestamp()});});check();}finally{busy=false;loaded=null;}return loadTimeline();}
 async function deleteEntry({day,confirmed=false}={}){check();if(!confirmed||!validDay(day)||!loaded||busy||!loaded.has(day))throw Error('Explicit deletion of a loaded FTP entry required.');const expected=loaded.get(day);busy=true;
 try{await sdk.runTransaction(db,async tx=>{check();const snap=await tx.get(ref(day));check();if(!snap.exists())throw Error('FTP entry changed elsewhere. Reopen Training.');const current=decode(snap);if(current.watts!==expected.watts||!current.createdAt.isEqual(expected.createdAt))throw Error('FTP entry changed elsewhere. Reopen Training.');tx.delete(ref(day));});check();}finally{busy=false;loaded=null;}return loadTimeline();}
 return Object.freeze({loadTimeline,addEntry,deleteEntry});
}
