import {ownLocation,coordinatePair,finiteCoordinate,unitSphere,chordSquared,distanceKmFromChord,validateUtcDay} from './history-enrichment-policy.mjs';

// GeoNames data is an offline gazetteer, not a reverse-geocoding web API.
// A nearest place is an approximate label; its country is not automatically
// the country of the activity. Optional simplified polygons improve the
// country estimate but are not cadastral/legal borders.
const datasets=new Set(['cities500','cities1000','cities5000','cities15000']);
const BASE='https://download.geonames.org/export/dump/';
const rad=Math.PI/180,R=6371.0088;
const toNum=v=>typeof v==='string'&&v.trim()!==''&&/^-?\d+(?:\.\d+)?$/.test(v.trim())?Number(v):null;
const validName=v=>typeof v==='string'&&v.trim()&&v.length<=200&&!/[\x00-\x1f]/.test(v)?v.trim():null;
const validCode=v=>typeof v==='string'&&/^[A-Z]{2}$/.test(v);
const goodFeature=code=>/^PPL(?:$|A[1-5]?$|C$|G$|L$|S$|X$)/.test(code);
const comparePlace=(a,b)=>a.id-b.id;
const publicMetadata=(dataset,snapshotDate,synthetic,placesSha256,countriesSha256,boundariesSha256)=>Object.freeze({provider:'GeoNames',dataset,snapshotDate,synthetic:!!synthetic,license:'CC-BY-4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',attribution:'GeoNames (geonames.org)',source:BASE+dataset+'.zip',countryInfoSource:BASE+'countryInfo.txt',...(boundariesSha256?{boundarySource:BASE+'shapes_simplified_low.json'}:{}),placesSha256,countriesSha256,boundariesSha256});
async function sha256(data){
 if(!globalThis.crypto?.subtle)throw new Error('Secure context required for dataset verification');
 const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(data));return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function parseCountries(tsv){
 const countries=new Map(),ids=new Map();let rejected=0;
 for(const row of tsv.replace(/^\uFEFF/,'').split(/\r?\n/)){
  if(!row.trim()||row.trimStart().startsWith('#'))continue;
  const columns=row.split('\t'),code=columns[0],name=validName(columns[4]),geonameId=toNum(columns[16]);
  if(columns.length<17||!validCode(code)||!name||!Number.isSafeInteger(geonameId)||geonameId<=0){rejected++;continue;}
  if(countries.has(code)||ids.has(geonameId))throw new Error('Duplicate country metadata');
  const c={code,name,id:geonameId};countries.set(code,c);ids.set(geonameId,c);
 }
 if(!countries.size)throw new Error('No valid country metadata');return {countries,ids,rejected};
}
function parsePlaces(tsv,countries){
 const places=[],ids=new Set();let rejected=0;
 for(const row of tsv.replace(/^\uFEFF/,'').split(/\r?\n/)){
  if(!row.trim()||row.trimStart().startsWith('#'))continue;
  const f=row.split('\t'),id=toNum(f[0]),name=validName(f[1]),latitude=toNum(f[4]),longitude=toNum(f[5]),code=f[8];
  if(f.length!==19||!Number.isSafeInteger(id)||id<=0||!name||!finiteCoordinate(latitude,-90,90)||!finiteCoordinate(longitude,-180,180)||f[6]!=='P'||!goodFeature(f[7]||'')||!countries.has(code)||ids.has(id)){rejected++;continue;}
  ids.add(id);places.push({id,name,country:countries.get(code),xyz:unitSphere(latitude,longitude)});
 }
 if(!places.length)throw new Error('No populated places');return {places,rejected};
}
// 3-D unit-sphere KD tree: Euclidean chord distance ranks precisely like
// great-circle distance and naturally handles the antimeridian and poles.
function kdBuild(places,depth=0){
 if(!places.length)return null;const axis=depth%3;places.sort((a,b)=>a.xyz[axis]-b.xyz[axis]||comparePlace(a,b));const i=places.length>>1;
 return {p:places[i],axis,left:kdBuild(places.slice(0,i),depth+1),right:kdBuild(places.slice(i+1),depth+1)};
}
function nearest(root,xyz,maxKm,predicate=()=>true){
 let best=null,limit=(2*Math.sin(maxKm/(2*R)))**2;
 function walk(node){if(!node)return;const d=chordSquared(node.p.xyz,xyz),delta=xyz[node.axis]-node.p.xyz[node.axis];
  if(predicate(node.p)&&(d<limit||(d===limit&&(!best||node.p.id<best.p.id)))){best={p:node.p,d};limit=d;}
  const first=delta<0?node.left:node.right,second=delta<0?node.right:node.left;walk(first);if(delta*delta<=limit)walk(second);
 }walk(root);return best?{p:best.p,distanceKm:distanceKmFromChord(best.d)}:null;
}
const normNear=(lon,ref)=>ref+(((lon-ref+180)%360+360)%360-180);
function parseBoundaries(json,countryIds){
 const root=JSON.parse(json);if(root?.type!=='FeatureCollection'||!Array.isArray(root.features))throw new Error('Expected GeoNames simplified FeatureCollection');const out=[];let rejected=0;
 for(const f of root.features){
  const raw=f?.properties?.geonameId,number=typeof raw==='number'?raw:toNum(String(raw??'')),country=countryIds.get(number);if(!country)continue;
  const poly=f.geometry?.type==='Polygon'?[f.geometry.coordinates]:f.geometry?.type==='MultiPolygon'?f.geometry.coordinates:null;
  if(!Array.isArray(poly)||!poly.length||poly.some(p=>!Array.isArray(p)||!p.length||p.some(r=>!Array.isArray(r)||r.length<4||r.some(pt=>!Array.isArray(pt)||!finiteCoordinate(pt[0],-180,180)||!finiteCoordinate(pt[1],-90,90))||r[0][0]!==r.at(-1)[0]||r[0][1]!==r.at(-1)[1]))){rejected++;continue;}
  // Unwrap each ring, preserving all holes. Country shape data can cross the
  // date line, so using plain min/max lon bounds would be wrong.
  const polygons=poly.map(p=>p.map(r=>{let ref=r[0][0];const pts=r.map(([lon,lat])=>{ref=normNear(lon,ref);return [ref,lat];});let minLon=Infinity,maxLon=-Infinity,minLat=Infinity,maxLat=-Infinity;for(const [lon,lat] of pts){minLon=Math.min(minLon,lon);maxLon=Math.max(maxLon,lon);minLat=Math.min(minLat,lat);maxLat=Math.max(maxLat,lat);}return {pts,ref:(minLon+maxLon)/2,minLon,maxLon,minLat,maxLat};}));
  out.push({country,polygons});
 }if(!out.length)throw new Error('No countries with usable simplified boundary shapes');return {out,rejected};
}
function ringAt(r,lat,lon,bufferKm){
 const x=normNear(lon,r.ref),y=lat,cos=Math.max(.02,Math.cos(lat*rad)),padLat=bufferKm/(R*rad),padLon=padLat/cos;
 // A near-border candidate is still useful just outside the polygon; include
 // a conservative buffer in the bounding test. Scan line segments only for
 // the handful of nearby global rings.
 if(x<r.minLon-padLon||x>r.maxLon+padLon||y<r.minLat-padLat||y>r.maxLat+padLat)return {inside:false,near:false};
 let inside=false,min2=Infinity;const scaleX=R*rad*cos,scaleY=R*rad;
 for(let i=1;i<r.pts.length;i++){
  const [a,b]=r.pts[i-1],[c,d]=r.pts[i];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  const px=(a-x)*scaleX,py=(b-y)*scaleY,dx=(c-a)*scaleX,dy=(d-b)*scaleY,t=Math.max(0,Math.min(1,-(px*dx+py*dy)/(dx*dx+dy*dy||1)));
  min2=Math.min(min2,(px+t*dx)**2+(py+t*dy)**2);
 }return {inside,near:min2<=bufferKm**2};
}
function boundaryAt(countries,lat,lon,bufferKm){
 // Polar simplifications and planar border buffers are unreliable. Stay
 // unclassified rather than fabricating a sovereign country at extreme latitudes.
 if(Math.abs(lat)>85)return {status:'unknown',candidate:null,near:[]};
 const inside=new Map(),near=new Map();
 for(const c of countries)for(const poly of c.polygons){
  const outer=ringAt(poly[0],lat,lon,bufferKm);if(outer.near)near.set(c.country.code,c.country);
  if(!outer.inside&&!outer.near)continue;
  let inHole=false;for(const hole of poly.slice(1)){const h=ringAt(hole,lat,lon,bufferKm);if(h.near)near.set(c.country.code,c.country);if(h.inside)inHole=true;}
  if(outer.inside&&!inHole)inside.set(c.country.code,c.country);
 }
 if(inside.size!==1||near.size)return {status:inside.size>1||near.size?'border-uncertain':'unknown',candidate:null,near:[...new Map([...inside,...near]).values()]};
 return {status:'approximate-boundary-match',candidate:[...inside.values()][0],near:[]};
}
const publicCountry=c=>c?{code:c.code,name:c.name}:null;
export async function buildGeoNamesOfflineIndex({placesTsv,countryInfoTsv,metadata,boundariesGeoJson=null}){
 if(typeof placesTsv!=='string'||typeof countryInfoTsv!=='string'||!datasets.has(metadata?.dataset)||typeof metadata.synthetic!=='boolean')throw new Error('Versioned GeoNames data and synthetic flag required');
 validateUtcDay(metadata.snapshotDate);if(boundariesGeoJson!==null&&typeof boundariesGeoJson!=='string')throw new Error('Invalid GeoNames boundaries');
 const [placesSha256,countriesSha256,boundariesSha256]=await Promise.all([sha256(placesTsv),sha256(countryInfoTsv),boundariesGeoJson===null?null:sha256(boundariesGeoJson)]);
 const checks={placesSha256,countriesSha256,boundariesSha256};for(const [name,actual] of Object.entries(checks))if(metadata[name]!==undefined&&metadata[name]!==actual)throw new Error('GeoNames checksum mismatch: '+name);
 const c=parseCountries(countryInfoTsv),p=parsePlaces(placesTsv,c.countries),shapes=boundariesGeoJson===null?{out:[],rejected:0}:parseBoundaries(boundariesGeoJson,c.ids),tree=kdBuild(p.places);
 const provenance=publicMetadata(metadata.dataset,metadata.snapshotDate,metadata.synthetic,placesSha256,countriesSha256,boundariesSha256);
 // No persistent raw location or coordinate is returned, even in a failure.
 // The tree is private gazetteer data only; it holds no queried personal points.
 return Object.freeze({metadata:provenance,counts:Object.freeze({countries:c.countries.size,places:p.places.length,boundaryFeatures:shapes.out.length,rejectedCountries:c.rejected,rejectedPlaces:p.rejected,rejectedBoundaries:shapes.rejected}),lookup(location,approval,{maxPlaceDistanceKm=30,borderBufferKm=5,confirmedCountryCode=null}={}){
  const point=ownLocation(location,approval);
  if(!finiteCoordinate(maxPlaceDistanceKm,1,100)||!finiteCoordinate(borderBufferKm,1,30))throw new Error('Invalid location lookup bounds');
  const manual=confirmedCountryCode!==null;
  if(manual&&(approval?.manualCountryConfirmation!==true||!c.countries.has(confirmedCountryCode)))throw new Error('Explicit valid user-confirmed country required');
  const xyz=unitSphere(point.latitude,point.longitude),boundary=shapes.out.length?boundaryAt(shapes.out,point.latitude,point.longitude,borderBufferKm):{status:'not-loaded',candidate:null,near:[]};
  const country=manual?c.countries.get(confirmedCountryCode):boundary.candidate;
  const closest=nearest(tree,xyz,maxPlaceDistanceKm,p=>!country||p.country.code===country.code);
  const another=closest?nearest(tree,xyz,Math.min(maxPlaceDistanceKm,closest.distanceKm+borderBufferKm),p=>p.country.code!==closest.p.country.code):null;
  const nearestPlace=closest?{name:closest.p.name,country:publicCountry(closest.p.country),distanceKm:Math.round(closest.distanceKm)}:null;
  // Border alternatives are explicitly uncertain and never presented as a
  // confirmed national location. If no polygons are loaded, country is null;
  // the city country appears only as the place's own metadata/candidate.
  return {kind:'approximate-offline-gazetteer',locationSource:point.sourceKind,nearestPlace,country:publicCountry(country),countryStatus:manual?'user-confirmed':boundary.status,countryCandidateFromPlace:!country&&nearestPlace?nearestPlace.country:null,borderAlternatives:boundary.near.map(publicCountry),nearbyOtherCountry:another?{country:publicCountry(another.p.country),distanceKm:Math.round(another.distanceKm)}:null,metadata:provenance};
 }});
}
