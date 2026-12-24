import {test} from 'node:test';import assert from 'node:assert/strict';import {decodeOwnerOriginalGps,readOwnerOriginalGpsFile,MAX_ORIGINAL_GPS_BYTES} from '../assets/explore-original-gps.mjs';
import {weatherRideChoices,readLocalWeatherCheckpoints} from '../assets/history-weather-owner-gps.mjs';
const date='2026-07-04T10:00:00Z',epoch=631065600000,ts=(Date.parse(date)-epoch)/1000;
const crc=bytes=>{let c=0;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=c&1?(c>>>1)^0xa001:c>>>1;}return c};
function n(v,size,little=true){const a=new Uint8Array(size),d=new DataView(a.buffer);if(size===1)d.setUint8(0,v);else if(size===2)d.setUint16(0,v,little);else d.setUint32(0,v,little);return [...a]}
const defs=(local,global,fields,little=true)=>[0x40|local,0,little?0:1,...n(global,2,little),fields.length,...fields.flat()];
const msg=(local,fields,values,little=true)=>[local,...fields.flatMap((f,i)=>n(values[i],f[1],little))];
const semicircle=d=>Math.round(d*2**31/180);
export function makeFit({little=true,compressed=false,sport=2,subSport=7,missing=false,gap=false,badTime=false,secondSession=false,positionType=0x85,step=1,distance=400}={}){const fileId=[[0,1,0]],session=[[2,4,0x86],[5,1,0],[6,1,0],[7,4,0x86],[9,4,0x86]],record=[[253,4,0x86],[0,4,positionType],[1,4,positionType]];
const t1=ts+step,t2=t1+(gap?60:step),t3=t2+step;const values=(t,i)=>[t,semicircle(-25+.00001*i),semicircle(-40+.00001*i)];let r2=values(badTime?ts-1:t1,1);if(missing)r2[1]=0x7fffffff;
const body=[...defs(0,0,fileId,little),...msg(0,fileId,[4],little),...defs(1,18,session,little),...msg(1,session,[ts,sport,subSport,(t3-ts)*1000,distance],little),...(secondSession?msg(1,session,[ts,sport,subSport,(t3-ts)*1000,distance],little):[]),...defs(2,20,record,little),...msg(2,record,values(ts,0),little),...(compressed?[0x80|(2<<5)|(t1%32),...record.slice(1).flatMap((f,i)=>n(r2[i+1],f[1],little))]:msg(2,record,r2,little)),...msg(2,record,values(t2,2),little),...msg(2,record,values(t3,3),little)];
const h=[14,0x20,0,0,...n(body.length,4),46,70,73,84];h.push(...n(crc(h),2));const data=[...h,...body];data.push(...n(crc(data),2));return new Uint8Array(data);}
const activity={id:'strava-export-1234',source:'strava-export',ownerId:'owner-A',rideType:'outdoor',startedAt:date,elapsedSeconds:3,distanceMeters:4};
const opts={activity,selectedActivityId:activity.id,ownerId:'owner-A',sourceKind:'user-supplied-original-gps',ownerDataConfirmed:true,confirmedMapping:true,format:'fit'};
const decode=(bytes=makeFit(),over={})=>decodeOwnerOriginalGps({...opts,bytes,...over});
test('FIT GPS-only native signed semicircle and time',()=>{let p=decode();assert.equal(p.ride.source,'user-original-fit');assert.equal(p.ride.segments[0].length,4);assert.ok(Math.abs(p.ride.segments[0][0].lat+25)<1e-6);assert.ok(Math.abs(p.ride.segments[0][0].lon+40)<1e-6);assert.equal(p.ride.segments[0][0].recordedAt,Date.parse(date));assert.equal(p.persistence,'none');assert.equal(p.coverage.coordinateCount,4);});
test('FIT big endian and compressed timestamp',()=>{for(const cfg of [{little:false},{compressed:true}]){let p=decode(makeFit(cfg));assert.equal(p.ride.segments[0][1].recordedAt,Date.parse(date)+1000);assert.ok(p.ride.segments[0][1].lat<0)}});
test('FIT missing coordinate retains null sentinel break',()=>{let p=decode(makeFit({missing:true}));assert.equal(p.ride.segments[0][1],null);assert.equal(p.coverage.invalidPoints,1);assert.equal(p.coverage.validRiddenSegments,1)});
test('FIT physical gap splits separate tracks',()=>{let p=decode(makeFit({gap:true}),{activity:{...activity,elapsedSeconds:62}});assert.equal(p.ride.segments.length,2)});
test('FIT strict malformed, indoor/virtual, noncycling, timestamp, duplicate session',()=>{let x=makeFit();x[25]^=1;assert.throws(()=>decode(x),/crc/);for(const cfg of [{sport:1},{subSport:6},{subSport:58},{badTime:true},{secondSession:true},{positionType:0x86}])assert.throws(()=>decode(makeFit(cfg)));assert.throws(()=>decode(makeFit().slice(0,-1)));});
test('own consent, selected owner, API provenance, mismatching activity rejected',()=>{for(const over of [{ownerDataConfirmed:false},{confirmedMapping:false},{ownerId:'B'},{selectedActivityId:'other'},{activity:{...activity,source:'strava-api'}},{activity:{...activity,rideType:'indoor'}},{activity:{...activity,startedAt:'2026-07-05T10:00:00Z'}},{activity:{...activity,elapsedSeconds:1000}},{activity:{...activity,distanceMeters:1000}}])assert.throws(()=>decode(makeFit(),over));});
test('read local File no filename or raw fields, owner change prevents result',async()=>{const file=new File([makeFit()],'private.fit');let owner='owner-A';let p=await readOwnerOriginalGpsFile({...opts,file,getOwner:()=>owner});assert.equal(p.format,'fit');assert.ok(!JSON.stringify(p).includes('private.fit'));await assert.rejects(()=>readOwnerOriginalGpsFile({...opts,file,getOwner:()=> 'B'}));let calls=0;await assert.rejects(()=>readOwnerOriginalGpsFile({...opts,file,getOwner:()=>++calls===1?'owner-A':'B'}));await assert.rejects(()=>readOwnerOriginalGpsFile({...opts,file:new File(['x'],'activities.csv'),getOwner:()=>owner}));});
test('hard max bytes before arrayBuffer',async()=>{assert.throws(()=>decode(new Uint8Array(MAX_ORIGINAL_GPS_BYTES+1)));let file=new File([new Uint8Array(MAX_ORIGINAL_GPS_BYTES+1)],'large.fit');await assert.rejects(()=>readOwnerOriginalGpsFile({...opts,file,getOwner:()=> 'owner-A'}));});
test('synced summaries can match a confirmed local original for weather only',async()=>{
 const row={...activity,source:'strava-api',type:'outdoor',day:'2026-07-04'};
 assert.throws(()=>decode(makeFit(),{activity:row}));
 assert.equal(decode(makeFit(),{activity:row,localWeatherSummaryOnly:true}).ride.source,'user-original-fit');
 const file=new File([makeFit()],'private.fit'),args={file,row,owner:'owner-A',getOwner:()=> 'owner-A',confirmed:true};
 const points=await readLocalWeatherCheckpoints(args);
 assert.equal(points.rideId,row.id);assert.equal(points.checkpoints.length,3);
 assert.ok(!JSON.stringify(points).includes(file.name));
 await assert.rejects(()=>readLocalWeatherCheckpoints({...args,confirmed:false}));
 await assert.rejects(()=>readLocalWeatherCheckpoints({...args,getOwner:()=> 'owner-B'}));
 await assert.rejects(()=>readLocalWeatherCheckpoints({...args,row:{...row,startedAt:'2026-07-05T10:00:00Z'}}));
});

test('a synced summary can identify an explicitly selected original file without supplying GPS',()=>{
 const row={...activity,source:'strava-api'};
 assert.throws(()=>decode(makeFit(),{activity:row}));
 const result=decode(makeFit(),{activity:row,localOriginalSummaryTarget:true});
 assert.equal(result.ride.source,'user-original-fit');
 assert.equal(result.sourceKind,'user-supplied-original-gps');
});
test('weather choices distinguish saved GPS from outdoor summaries',()=>{
 const rows=[{id:'strava-export-1',source:'strava-api',type:'outdoor',day:'2026-01-02'},
  {id:'strava-export-2',source:'strava-export',type:'outdoor',day:'2026-01-01'},
  {id:'strava-export-3',source:'strava-api',type:'indoor',day:'2026-01-03'}];
 assert.deepEqual(weatherRideChoices(rows,[{id:'strava-export-2'}]).map(r=>[r.id,r.hasActualCheckpoints]),[['strava-export-1',false],['strava-export-2',true]]);
});
