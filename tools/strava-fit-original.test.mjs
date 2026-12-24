import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseStravaFitOriginal, MAX_FIT_BYTES} from '../assets/strava-fit-original.mjs';
const epoch=631065600000;
const ts=Math.floor((Date.parse('2026-07-04T10:00:00Z')-epoch)/1000);
const crc=(bytes)=>{let c=0; for(const b of bytes){c^=b; for(let i=0;i<8;i++) c=c&1 ? (c>>>1)^0xa001 : c>>>1;} return c;};
function n(v,size,little=true){const a=new Uint8Array(size), d=new DataView(a.buffer); if(size===1)d.setUint8(0,v); else if(size===2)d.setUint16(0,v,little); else d.setUint32(0,v,little);return [...a];}
const defs=(local,global,fields,little=true)=>[0x40|local,0,little?0:1,...n(global,2,little),fields.length,...fields.flat()];
const msg=(local,fields,values,little=true)=>[local,...fields.flatMap((f,i)=>n(values[i],f[1],little))];
const fileId=[[0,1,0]];
const session=[[2,4,0x86],[5,1,0],[7,4,0x86],[8,4,0x86],[9,4,0x86]];
const record=[[253,4,0x86],[0,4,0x85],[1,4,0x85],[2,2,0x84],[3,1,2],[4,1,2],[5,4,0x86],[6,2,0x84],[7,2,0x84],[73,4,0x86],[78,4,0x86]];
function make({sport=2,type=4,little=true,secondSession=false,compressed=false,badTime=false,badDistance=false,empty=false,gap=false}={}){
 const t1=ts+(gap?60:1), t2= t1+1;
 const values=(t,d,p)=>[t,1100000000,220000000, (15+500)*5,137,90,d,2500,p,10000,(150+500)*5];
 const r1=values(ts,0,0),r2=values(badTime?ts-1:t1,1000,220),r3=values(t2,badDistance?1:2000,65535);
 if(empty){for(const r of [r1,r2,r3])for(let i=3;i<r.length;i++)r[i]=record[i][1]===1?255:record[i][1]===2?65535:4294967295;}
 const body=[...defs(0,0,fileId,little),...msg(0,fileId,[type],little),...defs(1,18,session,little),...msg(1,session,[ts,sport,(t2-ts)*1000,(t2-ts)*1000,2000],little),...(secondSession?msg(1,session,[ts,sport,(t2-ts)*1000,(t2-ts)*1000,2000],little):[]),...defs(2,20,record,little),...msg(2,record,r1,little),...(compressed?[0x80|(2<<5)|(t1%32),...record.slice(1).flatMap((f,i)=>n(r2[i+1],f[1],little))]:msg(2,record,r2,little)),...msg(2,record,r3,little)];
 const header=[14,0x20,0,0,...n(body.length,4),46,70,73,84];header.push(...n(crc(header),2));const data=[...header,...body];data.push(...n(crc(data),2));return new Uint8Array(data);
}
const parse=(bytes,over={})=>parseStravaFitOriginal({sourceKind:'user-supplied-strava-original-file',ownDataConfirmed:true,bytes,...over});
test('valid FIT little endian values, privacy and sentinel null',()=>{let r=parse(make());assert.equal(r.samples.length,3);assert.equal(r.samples[0].power,0);assert.equal(r.samples[2].power,null);assert.equal(r.samples[1].distanceMeters,10);assert.equal(r.samples[1].elevation,150);assert.equal(r.samples[1].speed,36);assert.equal(r.samples[1].recordedAt,'2026-07-04T10:00:01.000Z');assert.deepEqual(Object.keys(r.samples[1]),['recordedAt','elapsed','distanceMeters','power','speed','cadence','heartRate','elevation','segment']);assert.equal(JSON.stringify(r).includes('1100000000'),false);assert.equal(r.session.distanceMeters,20);});
test('big endian',()=>assert.equal(parse(make({little:false})).samples[1].power,220));
test('compressed timestamp',()=>assert.equal(parse(make({compressed:true})).samples[1].elapsed,1));
test('gap segment',()=>assert.equal(parse(make({gap:true})).samples[1].segment,1));
test('CRC corruption rejected',()=>{let x=make();x[25]^=1;assert.throws(()=>parse(x),/invalid_crc/)});
test('header CRC corruption rejected',()=>{let x=make();x[12]^=1;assert.throws(()=>parse(x),/invalid_crc/)});
test('truncated & trailing data rejected',()=>{let x=make();assert.throws(()=>parse(x.slice(0,-1)),/invalid_header/);assert.throws(()=>parse(Uint8Array.from([...x,0])),/invalid_header/)});
test('size capped before parse',()=>assert.throws(()=>parse(new Uint8Array(MAX_FIT_BYTES+1)),/fit-size-limit/));
test('reject noncycling, nonactivity, multiple sessions',()=>{assert.throws(()=>parse(make({sport:1})),/cycling-session/);assert.throws(()=>parse(make({type:6})),/not-activity-file/);assert.throws(()=>parse(make({secondSession:true})),/cycling-session/)});
test('reject time reversal and decreasing distance',()=>{assert.throws(()=>parse(make({badTime:true})),/record-time/);assert.throws(()=>parse(make({badDistance:true})),/nonmonotonic-distance/)});
test('missing measurements not synthesized',()=>assert.throws(()=>parse(make({empty:true})),/no-measured-telemetry/));
test('only explicitly confirmed user-supplied originals',()=>{assert.throws(()=>parse(make(),{ownDataConfirmed:false}),/confirmation-required/);assert.throws(()=>parse(make(),{sourceKind:'strava-api'}),/confirmation-required/)});
import {planStravaOriginalDetails} from '../assets/strava-original-details.mjs';
import {addOriginalDetailToRide,commitStravaOriginalDetails} from '../assets/strava-original-detail-store.mjs';
const ownRide=()=>({id:'strava-export-90001',source:'strava-export',stravaActivityId:'90001',rideType:'outdoor',routeName:'Synthetic FIT',startedAt:'2026-07-04T10:00:00Z',elapsedSeconds:2,movingSeconds:2,durationSeconds:2,distanceMeters:20,samples:[],summaryMetrics:{averagePower:199}});
const plan=(activity=ownRide(),bytes=make(),over={})=>planStravaOriginalDetails({activity,selectedActivityId:'90001',selectedFilename:'own.fit',confirmedMapping:true,format:'fit',sourceKind:'user-supplied-strava-original-file',ownDataConfirmed:true,bytes,...over});
test('FIT integration exact selected summary match, measured data, no raw filename or GPS',()=>{const ride=ownRide(),p=plan(ride);assert.equal(p.status,'ready');assert.equal(p.sourceDetails.geometryRetained,false);assert.equal(p.sourceDetails.format,'fit');const next=addOriginalDetailToRide(ride,p);assert.deepEqual(next.summaryMetrics,ride.summaryMetrics);assert.equal(next.samples.length,3);assert.equal(next.samples[2].power,null);assert.equal(next.samples[1].speed,36);assert.ok(!JSON.stringify(next).includes('own.fit'));assert.ok(!JSON.stringify(next).includes('1100000000'));assert.equal(plan(next).status,'review');});
test('FIT mismatch, selected ID, malformed binary and reimport rejected',()=>{assert.equal(plan({...ownRide(),startedAt:'2026-07-03T10:00:00Z'}).status,'review');assert.equal(plan({...ownRide(),durationSeconds:600,movingSeconds:600,elapsedSeconds:600}).status,'review');assert.equal(plan({...ownRide(),distanceMeters:1000}).status,'review');assert.throws(()=>plan(ownRide(),make(),{selectedActivityId:'90002'}),/Explicitly select/);let broken=make();broken[25]^=1;assert.throws(()=>plan(ownRide(),broken),/invalid_crc/);});
test('FIT commit repeats owner confirmation and rejects overwrite',()=>{let raw=JSON.stringify([ownRide()]),writes=0,who='a';const storage={getItem:()=>raw,setItem:(key,newRaw)=>{raw=newRaw;writes++;}};const opts={storage,owner:'a',getOwner:()=>who,targetId:'strava-export-90001',planFor:plan};assert.throws(()=>commitStravaOriginalDetails({...opts,owner:'b'}),/account changed/);assert.equal(writes,0);const result=commitStravaOriginalDetails(opts);assert.equal(result.samples,3);assert.equal(writes,1);assert.throws(()=>commitStravaOriginalDetails(opts),/already has/);assert.equal(writes,1);});
test('FIT allocation budget rejects excessive selected record density before decoding',()=>{const body=[...defs(0,20,[[253,4,0x86]])];for(let i=0;i<80001;i++)body.push(...msg(0,[[253,4,0x86]],[ts+i]));const h=[14,0x20,0,0,...n(body.length,4),46,70,73,84];h.push(...n(crc(h),2));const data=[...h,...body];data.push(...n(crc(data),2));assert.throws(()=>parse(Uint8Array.from(data)),/fit-record-budget/);});
