import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {STRADE_2021,cropStrade2021,geographicDistance,projectSiena} from '../assets/strade-bianche-2021.mjs';

// Read an explicitly ordered, roadbook-reviewed OSM or other licensed road
// centreline. Geometry is retained. Extra points only subdivide source edges.
export function readMappedStrade(collection,source){
  if(collection?.type!=='FeatureCollection'||!Array.isArray(collection.features)||!collection.features.length||
    source?.edition!==2021||!['url','license','attribution'].every(k=>typeof source[k]==='string'&&source[k].trim())||
    source.review?.roadbook!==STRADE_2021.roadbook||!Array.isArray(source.review.sectorChecks))
    throw Error('Geordende kaartlijn, bronrechten en wedstrijdboekcontrole vereist');
  const features=[...collection.features].sort((a,b)=>a.properties?.order-b.properties?.order);
  const ids=new Set(),points=[];
  for(const [i,f] of features.entries()){
    const id=f.properties?.sourceId,coords=f.geometry?.coordinates;
    if(f.type!=='Feature'||f.geometry?.type!=='LineString'||f.properties?.order!==i||
      typeof id!=='string'||!id||ids.has(id)||!Array.isArray(coords)||coords.length<2)
      throw Error('Ongeldige volgorde of kaartweg-ID');
    ids.add(id);
    for(let j=0;j<coords.length;j++){
      const c=coords[j],p={lon:c?.[0],lat:c?.[1],ele:null};
      if(![p.lat,p.lon].every(Number.isFinite)||Math.abs(p.lat)>90||Math.abs(p.lon)>180)
        throw Error('Ongeldige WGS84-kaartcoördinaat');
      if(!j&&i){if(geographicDistance(points.at(-1),p)>.05)throw Error('Onderbreking tussen kaartwegen');continue;}
      if(!points.length){points.push(p);continue;}
      const a=points.at(-1),d=geographicDistance(a,p);
      if(d<.01)throw Error('Dubbel kaartpunt');
      const count=Math.ceil(d/100);
      if(points.length+count>1000000)throw Error('Kaartlijn is te groot');
      for(let k=1;k<=count;k++){const t=k/count;points.push({lat:a.lat+(p.lat-a.lat)*t,lon:a.lon+(p.lon-a.lon)*t,ele:null});}
    }
  }
  const mappedSource={...source,kind:'mapped',featureIds:[...ids]};
  cropStrade2021({points,source:mappedSource});
  const stations=[0];for(let i=1;i<points.length;i++)stations.push(stations.at(-1)+geographicDistance(points[i-1],points[i]));
  const xy=points.map(p=>{const [x,,z]=projectSiena(p);return [x,z];});
  let previous=-1;
  for(const sector of STRADE_2021.sectors){
    const matches=source.review.sectorChecks.filter(c=>c.number===sector.number);
    if(matches.length!==1||![matches[0]?.lat,matches[0]?.lon].every(Number.isFinite))throw Error('Sectorcontrole ontbreekt');
    const atEnd=source.scope==='last-100'&&sector.number===5;
    if(atEnd&&matches[0].at!=='end')throw Error('Einde van gedeeltelijke sector 5 vereist');
    const [x,,z]=projectSiena(matches[0]);let best={distance:Infinity,station:NaN};
    for(let i=1;i<xy.length;i++){
      const [ax,az]=xy[i-1],[bx,bz]=xy[i],dx=bx-ax,dz=bz-az;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
      const distance=Math.hypot(x-ax-t*dx,z-az-t*dz);
      if(distance<best.distance)best={distance,station:stations[i-1]+t*(stations[i]-stations[i-1])};
    }
    const expected=(STRADE_2021.finishKm-(atEnd?sector.toKm:sector.fromKm))*1000;
    if(best.distance>150||best.station<=previous||Math.abs(stations.at(-1)-best.station-expected)>2000)
      throw Error('Sectorcontrole past niet bij kaartlijn: '+sector.number);
    previous=best.station;
  }
  return {source:mappedSource,points};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [lineFile,sourceFile,output]=process.argv.slice(2);
  if(!lineFile||!sourceFile||!output)throw Error('Gebruik node tools/read-strade-bianche-mapped.mjs lijn.geojson bron.json uitvoer.json');
  const bytes=await readFile(lineFile);
  const result=readMappedStrade(JSON.parse(bytes.toString('utf8')),JSON.parse(await readFile(sourceFile,'utf8')));
  result.source.geometrySha256=createHash('sha256').update(bytes).digest('hex');
  await writeFile(output,JSON.stringify(result),{flag:'wx',encoding:'utf8'});
  console.log(`HOLD – ${result.points.length} gemapte bronpunten`);
}
