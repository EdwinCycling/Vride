import {validateLidarManifest} from './strade-bianche-lidar.mjs';
import {utm32,withStradeLidarProfile} from './strade-bianche-2021.mjs';
import {createStradeLandCover} from './strade-bianche-landscape.mjs';
import {createStradeReviewRuntime} from './strade-bianche-review-runtime.mjs';
import {readStradeModelSites} from './strade-bianche-model-sites.mjs';
import {readStradePlantParcels} from './strade-bianche-plants.mjs';

// Reads only files explicitly selected in the local folder picker. The fake URL
// is an identifier for the existing tile loader and never makes a network request.
export async function loadStradeReviewBundle(files,{subtle=globalThis.crypto?.subtle}={}){
  if(!subtle)throw Error('Open de weergave via localhost voor SHA-256-controle');
  const paths=new Map();
  for(const file of files){
    const path=(file.webkitRelativePath||file.name).replaceAll('\\','/');
    if(!path||path.split('/').some(s=>!s||s==='.'||s==='..')||paths.has(path))throw Error('Ongeldig of dubbel bestandspad');
    paths.set(path,file);
  }
  const unique=name=>{
    const found=[...paths.keys()].filter(p=>p.split('/').at(-1)===name);
    if(found.length!==1)throw Error('Precies één bestand '+name+' vereist');
    return found[0];
  };
  const bytes=async p=>{
    const file=paths.get(p);if(!file)throw Error('Bestand ontbreekt: '+p);
    return file.arrayBuffer();
  };
  const json=async p=>JSON.parse(new TextDecoder().decode(await bytes(p)));
  const sha=async data=>Array.from(new Uint8Array(await subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
  const manifestPaths=[];
  for(const p of paths.keys())if(p.split('/').at(-1)==='manifest.json'){
    const m=await json(p);if(m.schema==='vride.strade-lidar.v1')manifestPaths.push(p);
  }
  if(manifestPaths.length!==1)throw Error('Precies één Strade LiDAR-manifest vereist');
  const manifestPath=manifestPaths[0],dir=manifestPath.slice(0,manifestPath.lastIndexOf('/')+1);
  const manifest=validateLidarManifest(await json(manifestPath));
  const [e,n]=utm32({lat:43.3186,lon:11.3316});
  if(Math.hypot(manifest.origin.easting-e,manifest.origin.northing-n)>.1)
    throw Error('LiDAR-origin komt niet overeen met het routecoördinatenstelsel');
  const routeBytes=await bytes(unique('last100.json'));
  if(await sha(routeBytes)!==manifest.routeSha256)throw Error('Routecontrolesom wijkt af');
  if(manifest.profile?.file!=='profile.json')throw Error('Ongeldige profielverwijzing');
  const profileBytes=await bytes(dir+'profile.json');
  if(await sha(profileBytes)!==manifest.profile.sha256)throw Error('Profielcontrolesom wijkt af');
  const parse=data=>JSON.parse(new TextDecoder().decode(data));
  const profile=parse(profileBytes);
  if(profile.heights?.length!==manifest.profile.count)throw Error('Onjuiste profiellengte');
  const review=withStradeLidarProfile(parse(routeBytes),profile.heights,manifest);
  review.lidarEvidence={routeSha256:manifest.routeSha256,profileSha256:manifest.profile.sha256};
  const surfaces=await json(unique('surface-intervals.json'));
  const intervals=Array.isArray(surfaces)?surfaces:surfaces.intervals;
  const runtime=createStradeReviewRuntime(review,intervals);
  const optional=name=>[...paths.keys()].some(p=>p.split('/').at(-1)===name);
  let land=null;
  if(optional('land.geojson')||optional('land-source.json')){
    land=createStradeLandCover(await json(unique('land.geojson')),await json(unique('land-source.json')));
  }
  let modelSites=[],readModel=null;
  if(optional('model-sites.json')){
    const path=unique('model-sites.json'),dir=path.slice(0,path.lastIndexOf('/')+1);
    modelSites=readStradeModelSites(await json(path));
    readModel=file=>bytes(dir+file);
  }
  const plantParcels=optional('planting-parcels.json')?readStradePlantParcels(await json(unique('planting-parcels.json'))):[];
  const known=new Set(manifest.tiles.map(t=>t.file));
  const fetcher=async url=>{
    const file=url.pathname.split('/').at(-1);
    if(!known.has(file)||!paths.has(dir+file))return {ok:false,status:404};
    return {ok:true,arrayBuffer:()=>bytes(dir+file)};
  };
  return {review,manifest,intervals,runtime,land,modelSites,readModel,plantParcels,fetcher,baseUrl:'https://strade.local/tiles/'};
}
