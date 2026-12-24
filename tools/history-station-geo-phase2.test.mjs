import test from 'node:test';
import assert from 'node:assert/strict';
import {parseUtcInstant,validateUtcDay,normalizeThreeCheckpoints,distanceKm,meteorologicalWindVector,vectorDirection} from '../assets/history-enrichment-policy.mjs';
import {parseKnmiHourlyAscii,normalizeVerifiedGhcnHourly,createHistoricalStationCatalog,createHistoricalObservationStore,planStationArchiveRequests,selectStationWeatherForRide,summarizeThreeStationSamples} from '../assets/history-station-weather.mjs';
import {planOptionalEra5Fallback,normalizeEra5ArchiveHourly,estimateOptionalEra5At,aggregateOptionalEra5Interval} from '../assets/history-weather-era5-fallback.mjs';
import {buildGeoNamesOfflineIndex} from '../assets/history-geonames-offline.mjs';
const approval={localLocationUse:true,stationArchiveLookup:true,optionalModelFallback:true,externalCoarseWeatherCoordinates:true,nonCommercialWeatherApiUse:true};
// All fixtures are fictional positions/stations, no actual rider/source coordinates.
const point=(kind,at,latitude=10,longitude=20,elevationM=100,sourceKind='user-original-file')=>({kind,at,latitude,longitude,elevationM,sourceKind});
const ride={rideKind:'outdoor',midpointDefinition:'user-selected-actual-sample',checkpoints:[point('start','2025-03-30T01:30:00+01:00'),point('midpoint','2025-03-30T03:30:00+02:00',10,20.25),point('end','2025-03-30T04:30:00+02:00',10,20.5)]};
const station=(stationId,latitude,longitude,elevationM=100,provider='KNMI',start='2024-01-01T00:00:00Z',end='2026-01-01T00:00:00Z')=>({provider,stationId,stationName:'Synthetic '+stationId,latitude,longitude,elevationM,coverageStart:start,coverageEndExclusive:end});
const knmi=(rows,quality='validated')=>parseKnmiHourlyAscii('# STN,YYYYMMDD,HH,T,DD,FF,RH,R,S\n'+rows.join('\n'),{datasetQuality:quality}).observations;
const approx=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`expected ${a} ~ ${b}`);
const noPrivateCoordinates=(value)=>{const s=JSON.stringify(value);assert.ok(!/"(?:latitude|longitude|lat|lon|rawCoordinates|gpx|fileName|requestUrl|activityId)"\s*:/i.test(s),s);};

test('zoned timestamps are actual instants across CET/CEST; no guessed midpoint or borrowed API geo',()=>{
 const n=normalizeThreeCheckpoints(ride,approval);assert.deepEqual(n.points.map(p=>new Date(p.atMs).toISOString()),['2025-03-30T00:30:00.000Z','2025-03-30T01:30:00.000Z','2025-03-30T02:30:00.000Z']);
 assert.throws(()=>parseUtcInstant('2025-03-30T02:30:00'),/zoned/);assert.throws(()=>parseUtcInstant('2025-02-30T09:00:00Z'),/Invalid UTC day/);assert.throws(()=>validateUtcDay('2025-02-29'));
 assert.throws(()=>normalizeThreeCheckpoints({...ride,midpointDefinition:''},approval),/midpoint definition/);assert.throws(()=>normalizeThreeCheckpoints({...ride,rideKind:'virtual'},approval),/outdoor/);
 assert.throws(()=>normalizeThreeCheckpoints(ride,{localLocationUse:false}),/consent/);assert.throws(()=>normalizeThreeCheckpoints({...ride,checkpoints:ride.checkpoints.map((p,i)=>i===1?{...p,sourceKind:'strava-api'}:p)},approval),/provenance/);
});
test('KNMI real documented codes: UTC HH24, tenths units, variable direction, calm, missing and precipitation trace',()=>{
 const parsed=parseKnmiHourlyAscii('# archive fixture\n# STN,YYYYMMDD,HH,T,DD,FF,RH,R,S\n201,20251231,24,-15,360,35,12,1,0\n201,20260101,01,0,990,40,-1,1,0\n201,20260101,2,,0,0,0,0,0\n201,20260101,3,121,0,38,,1,\n201,20260101,25,100,180,40,0,0,0\n201,20250230,1,100,180,40,0,0,0',{datasetQuality:'validated'});
 assert.equal(parsed.rejectedRows,2);const [north,variable,calm,missing]=parsed.observations;
 assert.equal(north.observedAt,'2026-01-01T00:00:00.000Z');assert.equal(north.temperatureC,-1.5);approx(north.windSpeedMps,3.5);assert.equal(north.windFromDeg,0);approx(north.windVector.northwardMps,-3.5);approx(north.precipitation.amountMm,1.2);assert.equal(north.precipitation.kind,'total-precipitation');assert.equal(north.phenomena.rainObserved,true);
 assert.equal(variable.windDirectionStatus,'variable');assert.equal(variable.windVector,null);assert.equal(variable.precipitation.amountMm,null);assert.equal(variable.precipitation.trace,true);assert.equal(variable.precipitation.traceUpperBoundMm,.05);
 assert.equal(calm.temperatureC,null);assert.equal(calm.windDirectionStatus,'calm');assert.equal(calm.windFromDeg,null);assert.deepEqual(calm.windVector,{eastwardMps:0,northwardMps:0});assert.equal(calm.precipitation.amountMm,0);
 assert.equal(missing.windDirectionStatus,'missing');assert.equal(missing.precipitation,null);assert.equal(missing.phenomena.rainObserved,true);
 assert.throws(()=>parseKnmiHourlyAscii('# STN,YYYYMMDD,HH,T\n201,20250101,1,0'),/quality provenance/);assert.throws(()=>parseKnmiHourlyAscii('201,20250101,1,0',{datasetQuality:'validated'}),/header/);
});
test('NOAA requires a verified decoded SI row, rejects unknown quality flags and never assumes rain periods',()=>{
 const row={stationId:'XXSYNTH0001',observedAt:'2025-03-30T01:00:00Z',decodedSchema:'GHCNh-v1-verified-SI',datasetQuality:'validated',temperature:{value:12,unit:'C',quality:'accepted'},windSpeed:{value:5,unit:'m/s',quality:'accepted'},windDirection:{value:270,unit:'deg',quality:'accepted'},precipitation:{value:3,unit:'mm',quality:'accepted',periodMinutes:180}};
 const n=normalizeVerifiedGhcnHourly(row);assert.equal(n.temperatureC,12);approx(n.windVector.eastwardMps,5);assert.equal(n.precipitation.periodMinutes,180);assert.equal(n.precipitation.kind,'total-precipitation');
 const bad=normalizeVerifiedGhcnHourly({...row,temperature:{value:12,unit:'C',quality:'unmapped raw Q7'},windSpeed:{value:5,unit:'km/h',quality:'accepted'},precipitation:{value:3,unit:'mm',quality:'accepted'}});assert.equal(bad.temperatureC,null);assert.equal(bad.windSpeedMps,null);assert.equal(bad.precipitation,null);
 const trace=normalizeVerifiedGhcnHourly({...row,precipitation:{quality:'accepted',unit:'mm',trace:true,periodMinutes:60,traceUpperBoundMm:.1}});assert.equal(trace.precipitation.trace,true);assert.equal(trace.precipitation.amountMm,null);assert.equal(trace.precipitation.traceUpperBoundMm,.1);
 assert.throws(()=>normalizeVerifiedGhcnHourly({...row,decodedSchema:'raw-psv-unknown'}),/verified decoder/);
});
test('station ID/day/year-only request planning deduplicates and crosses reported midnight without sending GPS',()=>{
 const crossing={...ride,checkpoints:[point('start','2025-12-31T23:50:00Z'),point('midpoint','2026-01-01T00:10:00Z'),point('end','2026-01-01T00:30:00Z')]};
 const stations=[station('201',10,20,100,'KNMI','2024-01-01T00:00:00Z','2027-01-01T00:00:00Z'),station('XXSYNTH0001',10,20,100,'NOAA_GHCNH','2024-01-01T00:00:00Z','2027-01-01T00:00:00Z')];
 const req=planStationArchiveRequests({ride:crossing,stations,approval});noPrivateCoordinates(req);
 assert.deepEqual(new Set(req.map(r=>r.cacheKey)),new Set(['KNMI:201:2025-12-31','KNMI:201:2026-01-01','NOAA_GHCNH:XXSYNTH0001:2025','NOAA_GHCNH:XXSYNTH0001:2026']));assert.equal(req.length,4);
 assert.throws(()=>planStationArchiveRequests({ride:crossing,stations,approval:{localLocationUse:true}}),/archive lookup consent/);
});
test('each checkpoint independently chooses real archived station and actual observation time, respecting distance/elevation/coverage/QC',()=>{
 const stations=[station('201',10,20),station('202',10,20.25),station('203',10,20.5),station('204',10,20.25,850),station('205',10,20.25,100,'KNMI','2020-01-01T00:00:00Z','2021-01-01T00:00:00Z')];
 const observations=knmi(['201,20250330,1,101,350,50,0,0,0','202,20250330,2,111,10,50,4,1,0','203,20250330,3,121,90,30,-1,1,0','204,20250330,2,777,360,0,0,0,0','205,20250330,2,888,360,0,0,0,0']);
 const out=selectStationWeatherForRide({ride,stations,observations,approval});noPrivateCoordinates(out);
 assert.deepEqual(out.checkpoints.map(c=>c.station.id),['201','202','203']);assert.deepEqual(out.checkpoints.map(c=>c.station.name),['Synthetic 201','Synthetic 202','Synthetic 203']);
 assert.deepEqual(out.checkpoints.map(c=>c.observation.timeOffsetMinutes),[30,30,30]);assert.deepEqual(out.checkpoints.map(c=>c.observation.observedAt),['2025-03-30T01:00:00.000Z','2025-03-30T02:00:00.000Z','2025-03-30T03:00:00.000Z']);
 approx(out.sampleSummary.meanTemperatureC,11.1);assert.equal(out.sampleSummary.rideRainTotalMm,null);assert.equal(out.sampleSummary.precipitationSampleCount,3);assert.equal(out.sampleSummary.kind,'equal-weight-checkpoint-samples-not-ride-average');
 const result=selectStationWeatherForRide({ride,stations,observations:observations.slice(0,1),approval,rules:{maxDistanceKm:10}});assert.equal(result.checkpoints[1].status,'missing');assert.equal(result.checkpoints[1].station,null);assert.equal(result.sampleSummary.meanTemperatureC,null);
});
test('selection prefers complete quality/time/distance rather than false station0 label; conflicting duplicate observations are dropped',()=>{
 const stations=[station('201',10,20),station('202',10,20.03),station('203',10,20.5)];
 const obs=knmi(['201,20250330,1,100,90,30,,0,0','202,20250330,1,110,90,30,5,1,0','203,20250330,3,130,90,20,0,0,0']);
 const result=selectStationWeatherForRide({ride,stations,observations:obs,approval});assert.equal(result.checkpoints[0].station.id,'202');assert.equal(result.checkpoints[0].station.name,'Synthetic 202');
 const duplicate={...obs[1],temperatureC:30};const result2=selectStationWeatherForRide({ride,stations,observations:[...obs,duplicate],approval});assert.equal(result2.qualityAudit.conflictingObservationKeys,1);assert.equal(result2.checkpoints[0].station.id,'201');assert.equal(result2.checkpoints[0].status,'partial');
 const provisional=knmi(['201,20250330,1,100,90,30,0,0,0'],'provisional');assert.equal(selectStationWeatherForRide({ride,stations,observations:provisional,approval}).checkpoints[0].status,'missing');assert.equal(selectStationWeatherForRide({ride,stations,observations:provisional,approval,rules:{allowProvisional:true}}).checkpoints[0].observation.datasetQuality,'provisional');
});
test('vector averaging does not average compass angle across north or invent direction for variable/calm',()=>{
 const v=[350,10,0].map(d=>({observation:{windSpeedMps:5,windVector:meteorologicalWindVector(5,d),temperatureC:10,precipitation:null}}));const summary=summarizeThreeStationSamples(v);assert.ok(summary.dominantWindFromDeg<1||summary.dominantWindFromDeg>359);
 assert.equal(vectorDirection(meteorologicalWindVector(0,0)),null);assert.equal(meteorologicalWindVector(5,990,'variable'),null);
 const opp=summarizeThreeStationSamples([{observation:{windSpeedMps:5,windVector:meteorologicalWindVector(5,90)}},{observation:{windSpeedMps:5,windVector:meteorologicalWindVector(5,270)}},{observation:{windSpeedMps:0,windVector:meteorologicalWindVector(0,null)}}]);assert.equal(opp.dominantWindFromDeg,null);
});

test('ERA5 fallback is a distinct, consensual coarse request only; never station data or precise ride geo',()=>{
 const checkpoint=point('midpoint','2025-12-31T23:30:00Z',10.123456,20.123456),args={rideKind:'outdoor',checkpoint,missingStationResult:true,approval,asOf:'2026-01-10T00:00:00Z'};
 const req=planOptionalEra5Fallback(args),u=new URL(req.requestUrl);assert.equal(req.status,'planned');assert.equal(u.searchParams.get('latitude'),'10');assert.equal(u.searchParams.get('longitude'),'20');assert.equal(u.searchParams.get('end_date'),'2026-01-01');assert.equal(u.searchParams.get('models'),'era5');assert.equal(req.source.estimated,true);
 assert.throws(()=>planOptionalEra5Fallback({...args,missingStationResult:false}),/missing station/);assert.throws(()=>planOptionalEra5Fallback({...args,approval:{...approval,externalCoarseWeatherCoordinates:false}}),/consent/);assert.throws(()=>planOptionalEra5Fallback({...args,rideKind:'virtual'}),/outdoor/);assert.equal(planOptionalEra5Fallback({...args,asOf:'2026-01-03T00:00:00Z'}).status,'unavailable');
});
const modelFixture=(temps=[10,20,30],directions=[350,10,0],rain=[0,2,4])=>({timezone:'GMT',utc_offset_seconds:0,latitude:10.123456,longitude:20.123456,hourly_units:{temperature_2m:'°C',wind_speed_10m:'m/s',wind_direction_10m:'°',rain:'mm'},hourly:{time:['2025-01-01T00:00','2025-01-01T01:00','2025-01-01T02:00'],temperature_2m:temps,wind_speed_10m:[5,5,5],wind_direction_10m:directions,rain}});
test('ERA5 model interpolation uses vectors and correct preceding-hour rain, interval aggregation time-weights and preserves nulls',()=>{
 const normalized=normalizeEra5ArchiveHourly(modelFixture());const at=estimateOptionalEra5At(normalized,'2025-01-01T00:30:00Z');noPrivateCoordinates(at);assert.equal(at.temperatureC,15);assert.ok(at.windFromDeg<1||at.windFromDeg>359);assert.equal(at.rainArchiveHour.amountMm,2);assert.equal(at.rainArchiveHour.intervalEnd,'2025-01-01T01:00:00.000Z');
 const a=aggregateOptionalEra5Interval(normalized,'2025-01-01T00:30:00Z','2025-01-01T01:30:00Z');assert.equal(a.meanTemperatureC,20);assert.equal(a.rainMm,3);assert.equal(a.coverage.rain,1);noPrivateCoordinates(a);
 const partial=aggregateOptionalEra5Interval(normalizeEra5ArchiveHourly(modelFixture([10,null,30],[350,null,0],[0,2,null])),'2025-01-01T00:30:00Z','2025-01-01T01:30:00Z');assert.equal(partial.meanTemperatureC,null);assert.equal(partial.meanWindVector,null);assert.equal(partial.rainMm,null);assert.equal(partial.coverage.rain,.5);assert.equal(partial.observedPortion.estimatedRainMm,1);
 assert.throws(()=>normalizeEra5ArchiveHourly({...modelFixture(),utc_offset_seconds:3600}),/UTC/);assert.throws(()=>normalizeEra5ArchiveHourly({...modelFixture(),hourly_units:{...modelFixture().hourly_units,wind_speed_10m:'km/h'}}),/unit/);
});

// Synthetic places + country metadata, with intentionally made-up names and IDs.
const country=(code,name,id)=>[code,'','','',name,'','','','','','','','','','','',String(id),'',''].join('\t');
const place=(id,name,lat,lon,code,feature='PPL',klass='P')=>[id,name,name,'',lat,lon,klass,feature,code,'','','','','','1000','100','100','Etc/UTC','2025-01-01'].join('\t');
const countries=[country('XA','Fictional A',1001),country('XB','Fictional B',1002)].join('\n');
const places=[place(1,'Fictional A village',10,20,'XA'),place(2,'Fictional B village',10,20.2,'XB'),place(3,'Date-line town',0,179.8,'XB'),place(4,'Abandoned location',10,20.01,'XA','PPLQ'),place(5,'Not a city',10,20.01,'XA','MT','T')].join('\n');
const dataset={dataset:'cities500',snapshotDate:'2025-01-01',synthetic:true};
const location=(lat,lon)=>({latitude:lat,longitude:lon,sourceKind:'user-original-file'});
const polygon=(countryId,rings)=>({type:'Feature',properties:{geonameId:countryId},geometry:{type:'Polygon',coordinates:rings}});
const ring=(west,south,east,north)=>[[west,south],[east,south],[east,north],[west,north],[west,south]];
test('offline GeoNames nearest place exact geodesic/dateline, filters inactive features and never claims the city country at a border',async()=>{
 const index=await buildGeoNamesOfflineIndex({placesTsv:places,countryInfoTsv:countries,metadata:dataset});assert.equal(index.counts.places,3);assert.equal(index.counts.rejectedPlaces,2);assert.equal(index.metadata.license,'CC-BY-4.0');assert.equal(index.metadata.synthetic,true);assert.match(index.metadata.placesSha256,/^[a-f0-9]{64}$/);
 const near=index.lookup(location(10,20.095),approval);noPrivateCoordinates(near);assert.equal(near.nearestPlace.name,'Fictional A village');assert.equal(near.country,null);assert.equal(near.countryCandidateFromPlace.code,'XA');assert.equal(near.nearbyOtherCountry.country.code,'XB');
 const date=index.lookup(location(0,-179.95),approval,{maxPlaceDistanceKm:50});assert.equal(date.nearestPlace.name,'Date-line town');assert.ok(date.nearestPlace.distanceKm<30);assert.equal(index.lookup(location(-20,-20),approval).nearestPlace,null);
 const manual=index.lookup(location(10,20.095),{...approval,manualCountryConfirmation:true},{confirmedCountryCode:'XB'});assert.equal(manual.countryStatus,'user-confirmed');assert.equal(manual.country.code,'XB');assert.equal(manual.nearestPlace.country.code,'XB');
 assert.throws(()=>index.lookup(location(10,20),approval,{confirmedCountryCode:'XA'}),/manual|confirmed/);assert.throws(()=>index.lookup({...location(10,20),sourceKind:'strava-api'},approval),/provenance/);
 await assert.rejects(()=>buildGeoNamesOfflineIndex({placesTsv:places,countryInfoTsv:countries,metadata:{...dataset,placesSha256:'0'.repeat(64)}}),/checksum/);
});
test('simplified GeoNames polygons mark border/holes/antimeridian uncertainty rather than legal country assignment',async()=>{
 const shapes=JSON.stringify({type:'FeatureCollection',features:[polygon(1001,[ring(19,9,20.1,11),ring(19.2,9.2,19.5,9.5)]),polygon(1002,[ring(20.1,9,21,11)]),polygon(1002,[ring(179,-1,-179,1)])]});
 const index=await buildGeoNamesOfflineIndex({placesTsv:places,countryInfoTsv:countries,metadata:dataset,boundariesGeoJson:shapes});assert.equal(index.counts.boundaryFeatures,3);
 const deep=index.lookup(location(10,19.8),approval);assert.equal(deep.country.code,'XA');assert.equal(deep.countryStatus,'approximate-boundary-match');
 const border=index.lookup(location(10,20.1),approval);assert.equal(border.country,null);assert.equal(border.countryStatus,'border-uncertain');assert.ok(border.borderAlternatives.some(c=>c.code==='XA')&&border.borderAlternatives.some(c=>c.code==='XB'));
 const hole=index.lookup(location(9.35,19.35),approval);assert.equal(hole.country,null);const dateline=index.lookup(location(0,-179.8),approval);assert.equal(dateline.country.code,'XB');
});

test('reusable station catalogue/index selects historic station epoch and excludes mountains with excessive elevation mismatch',()=>{
 const hist=[station('211',10,20,110,'KNMI','2020-01-01T00:00:00Z','2025-01-01T00:00:00Z'),station('211',10.6,20.6,110,'KNMI','2025-01-01T00:00:00Z','2027-01-01T00:00:00Z')];
 const oldRide={...ride,checkpoints:[point('start','2024-06-01T00:10:00Z'),point('midpoint','2024-06-01T01:10:00Z'),point('end','2024-06-01T02:10:00Z')]};
 const stations=[...hist,station('212',10,20,950,'KNMI','2020-01-01T00:00:00Z','2027-01-01T00:00:00Z'),station('213',10,20.1,150,'KNMI','2020-01-01T00:00:00Z','2027-01-01T00:00:00Z')];
 const decoded=knmi(['211,20240601,1,100,180,30,0,0,0','211,20240601,2,110,180,30,0,0,0','211,20240601,3,120,180,30,0,0,0','212,20240601,1,80,360,0,0,0,0','212,20240601,2,85,360,0,0,0,0','213,20250330,1,150,360,0,0,0,0']);
 const stationCatalog=createHistoricalStationCatalog(stations),observationStore=createHistoricalObservationStore(decoded);
 const a=selectStationWeatherForRide({ride:oldRide,stationCatalog,observationStore,approval,rules:{maxDistanceKm:30,maxElevationDeltaM:400}});assert.deepEqual(a.checkpoints.map(c=>c.station.id),['211','211','211']);assert.equal(a.checkpoints[0].station.distanceKm,0);
 const b=selectStationWeatherForRide({ride,stationCatalog,observationStore,approval,rules:{maxDistanceKm:30,maxElevationDeltaM:400}});assert.equal(b.checkpoints[0].station.id,'213');assert.notEqual(b.checkpoints[0].station.id,'211');
 assert.throws(()=>createHistoricalStationCatalog([...hist,station('211',10,20,100,'KNMI','2024-01-01T00:00:00Z','2026-01-01T00:00:00Z')]),/Overlapping station/);
 assert.throws(()=>selectStationWeatherForRide({ride,stationCatalog:{range:()=>[]},observationStore,approval}),/Unverified station catalogue/);
});
test('station plan can retry missing midpoint only while reusing public cached station keys',()=>{
 const stations=[station('201',10,20.25),station('202',10,20.26),station('203',10,20.27)],stationCatalog=createHistoricalStationCatalog(stations);
 const first=planStationArchiveRequests({ride,stationCatalog,approval,checkpointKinds:['midpoint'],rules:{maxStationsPerCheckpoint:1}});assert.ok(first.length>0&&first.every(r=>r.stationId==='201'));
 const second=planStationArchiveRequests({ride,stationCatalog,approval,checkpointKinds:['midpoint'],alreadyCachedKeys:first.map(r=>r.cacheKey),rules:{maxStationsPerCheckpoint:1}});assert.ok(second.length>0&&second.every(r=>r.stationId==='202'));assert.equal(second.some(r=>first.some(f=>f.cacheKey===r.cacheKey)),false);noPrivateCoordinates(second);
});
test('user-original location data stays transient; unrecognized observations cannot be rebranded as station weather',()=>{
 const stations=[station('201',10,20)],external={provider:'KNMI',stationId:'201',observedAt:'2025-03-30T01:00:00Z',datasetQuality:'validated',temperatureC:15,windSpeedMps:5,windFromDeg:180,precipitation:{amountMm:1,periodMinutes:60},source:'OpenWeatherMap visual overlay'};
 const altered={...ride,activityId:'private-id',checkpoints:ride.checkpoints.map(p=>({...p,filename:'private-original.fit',rawCoordinates:[1.234567,2.345678],preciseTrack:'never retain'}))};
 const out=selectStationWeatherForRide({ride:altered,stations,observations:[external],approval});assert.equal(out.qualityAudit.rejectedObservations,1);assert.ok(out.checkpoints.every(c=>c.status==='missing'));const json=JSON.stringify(out);assert.ok(!json.includes('private-id')&&!json.includes('private-original.fit')&&!json.includes('never retain')&&!json.includes('1.234567'));noPrivateCoordinates(out);
});
test('optional model rain-only observation and missing hours stay partial or missing, never zero-filled',()=>{
 const model=modelFixture([null,null,null],[null,null,null],[0,2,4]);model.hourly.wind_speed_10m=[null,null,null];const normalized=normalizeEra5ArchiveHourly(model);
 const at=estimateOptionalEra5At(normalized,'2025-01-01T00:30:00Z');assert.equal(at.status,'partial');assert.equal(at.rainArchiveHour.amountMm,2);assert.equal(at.temperatureC,null);
 const broken=modelFixture();for(const key of Object.keys(broken.hourly))broken.hourly[key].splice(1,1);const sparse=normalizeEra5ArchiveHourly(broken);assert.equal(estimateOptionalEra5At(sparse,'2025-01-01T01:00:00Z').status,'missing');assert.equal(aggregateOptionalEra5Interval(sparse,'2025-01-01T00:00:00Z','2025-01-01T02:00:00Z').meanTemperatureC,null);
});
