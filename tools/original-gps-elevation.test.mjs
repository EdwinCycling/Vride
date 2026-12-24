import test from 'node:test';
import assert from 'node:assert/strict';
import {parseOriginalFitElevation,parseOriginalXmlElevation,validatedOriginalElevation} from '../assets/original-gps-elevation.mjs';
import {decodeOwnerOriginalGps} from '../assets/explore-original-gps.mjs';
const date='2026-07-04T10:00:00Z',epoch=631065600000,ts=(Date.parse(date)-epoch)/1000;
const crc=bytes=>{let c=0;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=c&1?(c>>>1)^0xa001:c>>>1;}return c};
function n(v,size,little=true){const a=new Uint8Array(size),d=new DataView(a.buffer);if(size===1)d.setUint8(0,v);else if(size===2)d.setUint16(0,v,little);else d.setUint32(0,v,little);return [...a]}
const defs=(local,global,fields,little=true)=>[0x40|local,0,little?0:1,...n(global,2,little),fields.length,...fields.flat()];
const msg=(local,fields,values,little=true)=>[local,...fields.flatMap((f,i)=>n(values[i],f[1],little))];
const semicircle=d=>Math.round(d*2**31/180);
function makeFit({little=true,compressed=false,altitudes=[[2500,2500],[2450,0xffffffff],[0xffff,2575],[0xffff,0xffffffff]],legacyType=0x84,includeEnhanced=true,includeLegacy=true}={}){
 const fileId=[[0,1,0]],session=[[2,4,0x86],[5,1,0],[6,1,0],[7,4,0x86],[9,4,0x86]],
 record=[[253,4,0x86],[0,4,0x85],[1,4,0x85],...(includeLegacy?[[2,2,legacyType]]:[]),...(includeEnhanced?[[78,4,0x86]]:[])];
 const values=i=>[ts+i,semicircle(-25+.00001*i),semicircle(-40+.00001*i),...(includeLegacy?[altitudes[i][0]]:[]),...(includeEnhanced?[altitudes[i][1]]:[])];
 const body=[...defs(0,0,fileId,little),...msg(0,fileId,[4],little),...defs(1,18,session,little),...msg(1,session,[ts,2,7,3000,400],little),...defs(2,20,record,little),...msg(2,record,values(0),little),...(compressed?[0x80|(2<<5)|((ts+1)%32),...record.slice(1).flatMap((f,i)=>n(values(1)[i+1],f[1],little))]:msg(2,record,values(1),little)),...msg(2,record,values(2),little),...msg(2,record,values(3),little)];
 const h=[14,0x20,0,0,...n(body.length,4),46,70,73,84];h.push(...n(crc(h),2));const data=[...h,...body];data.push(...n(crc(data),2));return new Uint8Array(data);
}
const activity={id:'synthetic-fit',source:'user-original',ownerId:'synthetic-owner',rideType:'outdoor',startedAt:date,elapsedSeconds:3,distanceMeters:4};
const decode=bytes=>decodeOwnerOriginalGps({activity,selectedActivityId:activity.id,ownerId:activity.ownerId,sourceKind:'user-supplied-original-gps',ownerDataConfirmed:true,confirmedMapping:true,format:'fit',bytes});
const altitude=p=>[p.elevationMeters,p.elevationSource];
test('FIT binary actual matched original: zero, negative, enhanced, invalid sentinel; little/big endian/compressed',()=>{
 for(const config of [{},{little:false},{compressed:true}]){
  const p=decode(makeFit(config));assert.deepEqual(p.ride.segments[0].map(altitude),[[0,'fit-record-enhanced-altitude'],[-10,'fit-record-altitude'],[15,'fit-record-enhanced-altitude'],[null,null]]);
  assert.equal(p.persistence,'none');assert.equal(p.coverage.coordinateCount,4);assert.equal(p.coverage.elevationPointCount,3);assert.equal(p.coverage.elevationMissingCount,1);
 }
});
test('FIT original legacy-only and enhanced-only preserve legitimate raw zero, missing remains null',()=>{
 let p=decode(makeFit({includeEnhanced:false,altitudes:[[0,0],[2500,0],[0xffff,0],[2600,0]]}));
 assert.deepEqual(p.ride.segments[0].map(altitude),[[-500,'fit-record-altitude'],[0,'fit-record-altitude'],[null,null],[20,'fit-record-altitude']]);
 p=decode(makeFit({includeLegacy:false,altitudes:[[0,2500],[0,2510],[0,0xffffffff],[0,999999999]]}));
 assert.deepEqual(p.ride.segments[0].map(altitude),[[0,'fit-record-enhanced-altitude'],[2,'fit-record-enhanced-altitude'],[null,null],[null,null]]);
});
test('FIT conflict and malformed optional altitude do not falsely fill or invalidate GPS position',()=>{
 const p=decode(makeFit({altitudes:[[2500,3000],[2500,2501],[0xffff,0xffffffff],[2500,0xffffffff]]}));
 assert.equal(p.ride.segments[0][0].elevationMeters,null);assert.equal(p.ride.segments[0][1].elevationSource,'fit-record-enhanced-altitude');assert.ok(Math.abs(p.ride.segments[0][1].elevationMeters-0.2)<1e-10);
 const wrong=decode(makeFit({legacyType:0x83,altitudes:[[2500,0xffffffff],[2500,2500],[2500,0xffffffff],[2500,0xffffffff]]}));
 assert.deepEqual(wrong.ride.segments[0].map(altitude),[[null,null],[0,'fit-record-enhanced-altitude'],[null,null],[null,null]]);
 assert.equal(wrong.coverage.coordinateCount,4);
});
test('FIT optional duplicate native field is ambiguous and wrong provenance cannot enter graph',()=>{
 const field={fieldNumber:2,baseType:0x84,size:2,bytes:new Uint8Array(n(2500,2))};
 assert.equal(parseOriginalFitElevation({globalMessageNumber:20,littleEndian:true,fields:[field,field]}).elevationMeters,null);
 assert.equal(parseOriginalFitElevation({globalMessageNumber:19,littleEndian:true,fields:[field]}).elevationMeters,null);
 assert.equal(validatedOriginalElevation({elevationMeters:12,elevationSource:'gpx-ele'},'user-original-gpx'),12);
 assert.equal(validatedOriginalElevation({elevationMeters:12,elevationSource:'gpx-ele'},'user-original-fit'),null);
 assert.equal(validatedOriginalElevation({elevationMeters:12},'user-original-gpx'),null);
});
const GPX='http://www.topografix.com/GPX/1/1',TCX='http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2';
const node=(ns,children)=>({namespaceURI:ns,children});
const child=(ns,name,text,children=[])=>({namespaceURI:ns,localName:name,textContent:text,children});
test('XML optional exact namespace, units, invalid nested/duplicates, GPX decimal vs TCX double',()=>{
 const g=(v)=>parseOriginalXmlElevation(node(GPX,[child(GPX,'ele',v)]),'gpx',GPX);
 assert.deepEqual(g('0'),{elevationMeters:0,elevationSource:'gpx-ele'});assert.equal(g('-12.25').elevationMeters,-12.25);
 for(const x of ['','NaN','Infinity','1e2','100000','abc'])assert.equal(g(x).elevationMeters,null);
 assert.equal(parseOriginalXmlElevation(node(GPX,[child(GPX,'ele','1'),child(GPX,'ele','2')]),'gpx',GPX).elevationMeters,null);
 assert.equal(parseOriginalXmlElevation(node(GPX,[child(GPX,'ele','12',[{}])]),'gpx',GPX).elevationMeters,null);
 assert.equal(parseOriginalXmlElevation(node(GPX,[child('other','ele','12')]),'gpx',GPX).elevationMeters,null);
 assert.equal(parseOriginalXmlElevation(node(TCX,[child(TCX,'AltitudeMeters','1.25e2')]),'tcx',TCX).elevationMeters,125);
});
