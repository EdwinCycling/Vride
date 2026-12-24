import {ownLocation} from './history-enrichment-policy.mjs';
import {createCountryBoundaryLookup} from './indiana-countries.mjs?v=2';
import {loadFixedBagPlaces} from './history-bag-place-index.mjs';
import {stravaOwnerLocation} from './history-strava-geo-policy.mjs';

export const REVERSE_GEO_VERSION='geonames500-20261224-ne50m-bag20261223-v1';
const BASE=new URL('./geo-public/',import.meta.url);
const GAZETTEER='geonames-cities500-20261224.json.gz';
const COUNTRY='ne-countries-50m-v1.json';
const PACKED_SHA='d76fd41eccadbe5fef37c1dc48807288d34d58eb75c844d135302a4e946dd402';
const PLAIN_SHA='7a2ff7ec28d11f3beff45b1974553b70beb742b762d86ad829646a03d8c6edaa';
const R=6371.0088,RAD=Math.PI/180,mod=(x,n)=>((x%n)+n)%n;
const validCode=x=>typeof x==='string'&&/^[A-Z]{2}$/.test(x);
const distance=(a,b,c,d)=>{
 const h=Math.sin((c-a)*RAD/2)**2+Math.cos(a*RAD)*Math.cos(c*RAD)*Math.sin((d-b)*RAD/2)**2;
 return 2*R*Math.asin(Math.min(1,Math.sqrt(Math.max(0,h))));
};

/** Search a public gazetteer. No queried coordinates are retained or returned. */
export function createReverseGeoIndex({places,countryAt=()=>null,bag=null}={}){
 if(!Array.isArray(places)||typeof countryAt!=='function')throw Error('Invalid public gazetteer');
 const bins=new Map(),key=(lat,lon)=>Math.max(0,Math.min(179,Math.floor(lat+90)))*360+mod(Math.floor(lon+180),360);
 for(const p of places){
  if(!Array.isArray(p)||p.length!==5||!Number.isInteger(p[0])||Math.abs(p[0])>9000000||
   !Number.isInteger(p[1])||Math.abs(p[1])>18000000||typeof p[2]!=='string'||!p[2]||!validCode(p[3])||typeof p[4]!=='string')throw Error('Invalid public place');
  const lat=p[0]/100000,lon=p[1]/100000,k=key(lat,lon);
  if(!bins.has(k))bins.set(k,[]);bins.get(k).push(p);
 }
 function nearest(lat,lon,code,radius){
  const angular=radius/R,latPad=angular/RAD;
  const lonPad=Math.abs(lat)+latPad>=90?180:Math.asin(Math.min(1,Math.sin(angular)/Math.cos(lat*RAD)))/RAD;
  const south=Math.max(-90,lat-latPad),north=Math.min(90,lat+latPad);
  const lo=Math.floor(lon-lonPad+180),hi=Math.floor(lon+lonPad+180);
  let best=null,limit=radius;
  for(let y=Math.max(0,Math.floor(south+90));y<=Math.min(179,Math.floor(north+90));y++){
   for(let x=lo;x<=hi&&x<lo+360;x++)for(const p of bins.get(y*360+mod(x,360))??[]){
    if(code&&p[3]!==code)continue;
    const d=distance(lat,lon,p[0]/100000,p[1]/100000);
    if(d<limit||(d===limit&&best&&p[2].localeCompare(best[2])<0)){best=p;limit=d;}
   }
  }
  return best?{name:best[2],countryCode:best[3],region:best[4]||null,distanceKm:Math.round(limit*10)/10,source:'GeoNames'}:null;
 }
 function lookupCoordinates(p,local){
  if(local?.status==='matched')return {countryCode:'NL',countryStatus:'bag-boundary',
   place:{name:local.name,countryCode:'NL',region:local.province,municipality:local.municipality,distanceKm:null,source:'BAG'}};
  const code=countryAt(p.latitude,p.longitude);
  const place=nearest(p.latitude,p.longitude,code,30);
  return {countryCode:code,countryStatus:code?'approximate-boundary':'unknown',place};
 }
 return Object.freeze({placeCount:places.length,lookup(point,approval){
  const p=ownLocation(point,approval);
  if(p.sourceKind!=='user-original-file')throw Error('Original location required');
  return lookupCoordinates(p,bag?.lookup(point,approval));
 },lookupStravaOwner(point,approval){
  const p=stravaOwnerLocation(point,approval);
  return lookupCoordinates(p,bag?.lookupStravaOwner(p,approval));
 }});
}

async function hash(bytes){
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function fixedBytes(name,limit,read){
 const response=await read(new URL(name,BASE),{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
 if(!response.ok||!response.body)throw Error('Public geo dataset unavailable');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error('Public geo dataset too large');chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}return bytes;
}
/** Only fixed public asset URLs are fetched. Run this in the geo worker. */
export async function loadFixedReverseGeo({readPublicAsset=fetch}={}){
 const [packed,countryBytes,bag]=await Promise.all([
  fixedBytes(GAZETTEER,3661434,readPublicAsset),fixedBytes(COUNTRY,2200000,readPublicAsset),
  loadFixedBagPlaces({readPublicAsset})
 ]);
 if(packed.length!==3661434||await hash(packed)!==PACKED_SHA)throw Error('GeoNames checksum mismatch');
 if(await hash(countryBytes)!=='dc7f66fb795b79c209a2b9c8daf04e48b1d9519962bc769b83909edd10a37e4e')throw Error('Country boundary checksum mismatch');
 const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
 const plain=new Uint8Array(await new Response(stream).arrayBuffer());
 if(plain.length!==11885086||await hash(plain)!==PLAIN_SHA)throw Error('GeoNames decoded checksum mismatch');
 const gaz=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
 const countries=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(countryBytes));
 if(gaz.schema!==1||gaz.places?.length!==237769||countries.sourceSha256!=='3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb')throw Error('Public geo dataset version mismatch');
 return createReverseGeoIndex({places:gaz.places,countryAt:createCountryBoundaryLookup(countries.countries),bag});
}
