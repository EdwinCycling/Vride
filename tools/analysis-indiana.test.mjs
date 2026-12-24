import {test} from 'node:test';
import assert from 'node:assert/strict';
import {indianaPointsTenths,loadIndianaHistory,analyzeIndiana,indianaMapCells,summarizeIndiana} from '../assets/analysis-indiana-model.mjs';
import {connectedLegacyTiles} from '../assets/analytics-explorer.mjs';

const tile='T:1040:100';
const ride=(id,day,time,tileIds=[tile])=>({id,day,startEpochMs:Date.parse(day+'T'+time+'Z'),tileIds});
const selection={start:'2026-01-01',end:'2027-01-01'};

test('Indiana scores follow the script and the alternate sheet thresholds',()=>{
 assert.equal(indianaPointsTenths(0,1),210);
 assert.equal(indianaPointsTenths(0,2),130);
 assert.equal(indianaPointsTenths(6,1),10);
 assert.equal(indianaPointsTenths(7,1),1);
 assert.equal(indianaPointsTenths(7,1,'sheet'),10);
 assert.equal(indianaPointsTenths(9,1,'sheet'),1);
 assert.equal(indianaPointsTenths(6,2),1);
 assert.equal(indianaPointsTenths(0,null),null);
 assert.throws(()=>indianaPointsTenths(-1,1));
 assert.throws(()=>indianaPointsTenths(0,0));
});

test('earlier rides count toward visits, duplicates within a ride count once',()=>{
 const rides=[ride('later','2026-02-01','10:00:00',[tile,tile,'T:1040:101']),ride('early','2025-12-01','10:00:00')];
 const result=analyzeIndiana(rides,{...selection,defaultGroup:1});
 assert.equal(result.rides.length,1);
 assert.equal(result.rides[0].tileCount,2);
 assert.equal(result.rides[0].newTiles,1);
 assert.equal(result.rides[0].points,34);
 assert.equal(result.uniqueTiles,2);
 assert.equal(result.snake.size,2);
 assert.equal(result.totalPoints,34);
});

test('unknown group and ambiguous equal-start visits are not scored',()=>{
 const rides=[ride('a','2026-02-01','10:00:00'),ride('b','2026-02-01','10:00:00'),ride('c','2026-02-02','10:00:00')];
 const result=analyzeIndiana(rides,{...selection,defaultGroup:1,overrides:new Map([['c',null]])});
 assert.equal(result.scored,0);
 assert.equal(result.unscored,3);
 assert.equal(result.rides[0].newTiles,null);
 assert.equal(result.rides[2].newTiles,0);
 assert.equal(result.totalPoints,null);
 assert.throws(()=>analyzeIndiana([...rides,rides[0]],selection));
});

test('calendar summaries retain historical visits and split points by tile country',()=>{
 const [a,b,c,d,e]=[0,1,2,3,4].map(i=>'T:100:'+i);
 const rides=[
  ride('old','2025-12-01','10:00:00',[a]),
  ride('excluded','2026-01-01','10:00:00',[a,b]),
  ride('feb','2026-02-01','10:00:00',[b,c,c]),
  ride('mar','2026-03-01','10:00:00',[c,d]),
  ride('next','2027-01-01','10:00:00',[d,e])
 ];
 const codes=new Map([[a,'NL'],[b,'NL'],[c,'BE'],[e,'NL']]);
 const data=analyzeIndiana(rides,{start:'2026-01-01',end:'2028-01-01',
  selectedIds:new Set(['feb','mar','next']),defaultGroup:1,countryForTile:id=>codes.get(id)??null});
 assert.equal(data.totalPoints,102);
 assert.deepEqual([...data.countryPoints].sort(),[['BE',34],['NL',34]]);
 assert.equal(data.unassignedCountryPoints,34);
 const summary=summarizeIndiana(data,rides);
 assert.deepEqual(summary.years.map(y=>[y.key,y.uniqueTiles,y.cumulativeTiles,y.newTiles,y.knownTenths,y.bestTies]),
  [['2027',2,4,1,340,1],['2026',3,3,2,680,2]]);
 assert.deepEqual(summary.months.map(m=>[m.key,m.newTiles,m.best.id]),[['2027-01',1,'next'],['2026-03',1,'mar'],['2026-02',1,'feb']]);
 assert.equal(summary.mostAdventurous.length,3);
 assert.equal(summary.weekdays.reduce((sum,b)=>sum+b.knownTenths,0),1020);
});

test('summaries and country totals do not invent scores for unknown groups or simultaneous rides',()=>{
 const rides=[ride('a','2026-02-01','10:00:00'),ride('b','2026-02-01','10:00:00'),
  ride('c','2026-02-02','10:00:00',['T:1040:101'])];
 const data=analyzeIndiana(rides,{...selection,countryForTile:()=> 'NL'});
 const summary=summarizeIndiana(data,rides);
 assert.equal(data.countryPoints.size,0);assert.equal(data.unassignedCountryPoints,0);
 assert.equal(summary.years[0].newTiles,2);assert.equal(summary.years[0].best,null);
 assert.equal(summary.mostAdventurous.length,0);
});

test('geographic components connect across the antimeridian only when requested',()=>{
 const ids=['T:0:-3600','T:0:3599','T:1:-3600','T:4:4'];
 assert.equal(connectedLegacyTiles(ids).componentCount,3);
 const wrapped=connectedLegacyTiles(ids,{wrapLongitude:true});
 assert.equal(wrapped.componentCount,2);
 assert.equal(wrapped.largestSize,3);
});

test('map bounds retain geographic cells and cap drawing without changing analysis',()=>{
 const visits=new Map([['T:1040:100',1],['T:1041:101',4],['T:-1702:-3600',2]]);
 const mapped=indianaMapCells(visits,new Set(['T:1041:101']),2);
 assert.equal(mapped.total,3);assert.equal(mapped.cells.length,2);
 assert.equal(mapped.cells[0].id,'T:1041:101');
 assert.deepEqual(mapped.cells[0].bounds,[[52.05,5.05],[52.1,5.1]]);
 assert.equal(mapped.newCells.length,1);assert.equal(mapped.heatCells,mapped.cells);
 assert.ok(mapped.cells[1].bounds[0][0]>=-85.05112878);
 assert.equal(visits.size,3);
 assert.throws(()=>indianaMapCells(visits,new Set(),12001));
});

test('archive reads require matching owner and source hash, and never synthesize missing indices',async()=>{
 const ms=Date.parse('2026-01-02T10:00:00Z');
 const records=['ok','missing','wrong','broken'].map(id=>({id,startEpochMs:ms,ready:id!=='missing',sourceGpsHash:'hash'}));
 let reads=0;
 const service={
  async listPage(year,{cursor}){assert.equal(year,2026);return cursor?{rides:records.slice(2),cursor:null}:{rides:records.slice(0,2),cursor:{id:'next'}};},
  async readDerivedIndex(id){reads++;if(id==='broken')throw Error('offline');return {id,ownerId:id==='wrong'?'other':'owner',source:'owner-original-gps-derived-v1',sourceGpsHash:'hash',entries:[['l',tile,1]]};}
 };
 const result=await loadIndianaHistory({service,years:[2026],owner:'owner',getOwner:()=> 'owner',untilDay:'2027-01-01'});
 assert.equal(reads,3);
 assert.deepEqual(result.coverage,{gpsRides:4,indexed:1,missing:1,unavailable:2});
 assert.deepEqual(result.rides.map(r=>r.id),['ok']);
});

test('account changes and repeated cursors abort archive reads',async()=>{
 let owner='owner';
 const service={async listPage(){owner='other';return {rides:[],cursor:null};},async readDerivedIndex(){}};
 await assert.rejects(loadIndianaHistory({service,years:[2026],owner,getOwner:()=>owner,untilDay:'2027-01-01'}),/Owner or view changed/);
 const loop={async listPage(){return {rides:[],cursor:{id:'same'}};},async readDerivedIndex(){}};
 await assert.rejects(loadIndianaHistory({service:loop,years:[2026],owner:'owner',getOwner:()=> 'owner',untilDay:'2027-01-01'}),/Repeated archive cursor/);
});
