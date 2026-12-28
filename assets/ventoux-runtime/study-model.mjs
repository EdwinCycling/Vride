import {virtualClimbCategory} from '../simulated-climb-gates.mjs';
export const VENTOUX_ROUTES = Object.freeze([
  {id:'bedoin-up',name:'Mont Ventoux via Bédoin',kind:'climb',parts:['bedoin-reynard','reynard-summit']},
  {id:'malaucene-up',name:'Mont Ventoux via Malaucène',kind:'climb',parts:['malaucene-summit']},
  {id:'sault-up',name:'Mont Ventoux via Sault',kind:'climb',parts:['sault-reynard','reynard-summit']},
  {id:'bedoin-down',name:'Afdaling naar Bédoin',kind:'descent',parts:['reynard-summit-back','bedoin-reynard-back']},
  {id:'malaucene-down',name:'Afdaling naar Malaucène',kind:'descent',parts:['malaucene-summit-back']},
  {id:'sault-down',name:'Afdaling naar Sault',kind:'descent',parts:['reynard-summit-back','sault-reynard-back']},
  {id:'bedoin-malaucene-loop',name:'Bédoin – Ventoux – Malaucène',kind:'loop',parts:['bedoin-reynard','reynard-summit','malaucene-summit-back','bedoin-malaucene-back']},
  {id:'bedoin-sault-loop',name:'Bédoin – Ventoux – Sault',kind:'loop',parts:['bedoin-reynard','reynard-summit','reynard-summit-back','sault-reynard-back','bedoin-sault-back']},
  {id:'sault-malaucene-loop',name:'Sault – Ventoux – Malaucène',kind:'loop',parts:['sault-reynard','reynard-summit','malaucene-summit-back','bedoin-malaucene-back','bedoin-sault']},
  {id:'three-summits',name:'Mont Ventoux – drie beklimmingen',kind:'loop',parts:[
    'bedoin-reynard','reynard-summit','malaucene-summit-back','bedoin-malaucene-back',
    'bedoin-sault','sault-reynard','reynard-summit','reynard-summit-back','bedoin-reynard-back',
    'bedoin-malaucene','malaucene-summit','reynard-summit-back','bedoin-reynard-back'
  ]}
]);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const stationCache=new WeakMap();
export function routeLegs(source,definition){
  const edges=new Map(source.edges.map(e=>[e.id,e]));
  let previous=null, length=0;
  const tokens=definition.parts.flatMap(part=>{
    if(!Array.isArray(source.itineraries[part]))throw Error('Onbekend traject '+part);
    return source.itineraries[part];
  });
  const legs=tokens.map(token=>{
    const reverse=token.startsWith('-'),edge=edges.get(reverse?token.slice(1):token);
    if(!edge||!edge.allowedDirections?.[reverse?'reverse':'forward'])throw Error('Ongeldige rijrichting '+token);
    const from=reverse?edge.to:edge.from,to=reverse?edge.from:edge.to;
    if(previous!==null&&previous!==from)throw Error('Onderbroken route '+definition.id+' bij '+token);
    const leg={edge,reverse,from,to,start:length};length+=edge.lengthMeters;previous=to;return leg;
  });
  if(!legs.length)throw Error('Lege route');
  const closed=legs[0].from===legs.at(-1).to;
  if(closed!==(definition.kind==='loop'))throw Error('Onjuiste routeafsluiting '+definition.id);
  return {definition,legs,lengthMeters:length,closed};
}
export function profileHeight(profile,d){
  if(!profile?.length)return null;
  let lo=0,hi=profile.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(profile[mid][0]<d)lo=mid;else hi=mid;}
  const [a,y]=profile[lo],[b,z]=profile[hi];
  return y+(z-y)*Math.max(0,Math.min(1,(d-a)/(b-a||1)));
}
export function pointAt(edge,d){
  const p=edge.points;
  let stations=edge.stations?.length===p.length?edge.stations:stationCache.get(edge);
  if(!stations){
    stations=[0];
    for(let i=1;i<p.length;i++)stations.push(stations.at(-1)+distance(p[i-1],p[i]));
    const total=stations.at(-1)||1;
    stations=stations.map(s=>s/total*edge.lengthMeters);stationCache.set(edge,stations);
  }
  let lo=0,hi=p.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(stations[mid]<d)lo=mid;else hi=mid;}
  const t=Math.max(0,Math.min(1,(d-stations[lo])/(stations[hi]-stations[lo]||1)));
  return [p[lo][0]+(p[hi][0]-p[lo][0])*t,p[lo][1]+(p[hi][1]-p[lo][1])*t];
}
export function sampleRoute(route,meters){
  const d=Math.max(0,Math.min(route.lengthMeters,meters));
  const leg=route.legs.find(l=>d<=l.start+l.edge.lengthMeters)||route.legs.at(-1);
  const local=Math.max(0,Math.min(leg.edge.lengthMeters,d-leg.start)),s=leg.reverse?leg.edge.lengthMeters-local:local;
  return {point:pointAt(leg.edge,s),height:profileHeight(leg.edge.elevationProfile,s),leg};
}
export function routeStats(route){
  const heights=route.legs.map(l=>l.edge.elevationProfile);
  if(heights.some(p=>!p?.length))return {ascentMeters:null,netMeters:null,category:null};
  let ascent=0;
  for(const leg of route.legs){
    const p=leg.reverse?[...leg.edge.elevationProfile].reverse():leg.edge.elevationProfile;
    for(let i=1;i<p.length;i++)ascent+=Math.max(0,p[i][1]-p[i-1][1]);
  }
  const net=sampleRoute(route,route.lengthMeters).height-sampleRoute(route,0).height;
  const grade=Math.max(0,net/route.lengthMeters*100);
  const category=route.definition.kind==='climb'?virtualClimbCategory(route.lengthMeters,Math.max(0,net)):null;
  return {ascentMeters:Math.round(ascent),netMeters:Math.round(net),grade,category};
}
export function validateCompiled(source,{allowSynthetic=false}={}){
  const terrain=source?.terrain;
  if(source?.schema!=='vride.ventoux.compiled.v1'||terrain?.sourceResolutionMeters!==.5||!terrain?.tiles?.length)
    throw Error('Gevalideerde LiDAR ontbreekt');
  if(!allowSynthetic){
    if(terrain.source!=='IGN LiDAR HD MNT, Licence Ouverte 2.0'||terrain.coverage!=='complete corridor'||
      !Array.isArray(terrain.requiredTileIds)||terrain.requiredTileIds.length!==terrain.tiles.length||
      terrain.requiredTileIds.length!==169)
      throw Error('Gevalideerde IGN-bron ontbreekt');
    const ids=new Set();
    for(const tile of terrain.tiles){
      if(!/^\d{4}_\d{4}$/.test(tile.id)||ids.has(tile.id)||!/^([a-f0-9]{64})$/i.test(tile.sourceSha256??'')||
        !/^LHD_FXX_\d{4}_\d{4}_MNT_(?:O_)?0M50_LAMB93_IGN69\.tif$/.test(tile.sourceFilename??'')||
        !Array.isArray(tile.bounds)||tile.bounds.length!==4||!tile.bounds.every(Number.isFinite))
        throw Error('Ongeldige IGN-herkomst '+(tile.id??''));
      ids.add(tile.id);
    }
    if(terrain.requiredTileIds.some(id=>!ids.has(id))||new Set(terrain.requiredTileIds).size!==ids.size)
      throw Error('Onvolledige IGN-dekking');
  }
  if(!Array.isArray(source.edges)||!source.edges.length||!source.nodes)throw Error('Lege wegengraaf');
  const nodeHeights=new Map(),edgeIds=new Set();
  for(const e of source.edges){
    const p=e.elevationProfile;
    if(edgeIds.has(e.id)||!source.nodes[e.from]||!source.nodes[e.to]||!p||p.length<2||
      p.some(([d,h],i)=>!Number.isFinite(d)||!Number.isFinite(h)||h<0||h>4000||(i&&d<=p[i-1][0])))
      throw Error('Ongeldig hoogteprofiel '+e.id);
    edgeIds.add(e.id);
    if(Math.abs(p[0][0])>.01||Math.abs(p.at(-1)[0]-e.lengthMeters)>.05)
      throw Error('Onvolledig hoogteprofiel '+e.id);
    for(const [id,height] of [[e.from,p[0][1]],[e.to,p.at(-1)[1]]]){
      if(nodeHeights.has(id)&&Math.abs(nodeHeights.get(id)-height)>.1)throw Error('Hoogtesprong op knooppunt '+id);
      nodeHeights.set(id,height);
    }
  }
  for(const r of VENTOUX_ROUTES)routeLegs(source,r);
  return source;
}
export function validatePreview(source){
  if(source.schema!=='vride.ventoux.preview.v1'||source.terrain?.sourceResolutionMeters!==.5||
    !source.terrain?.tiles?.length||!source.previewRoutes?.length)throw Error('Gedeeltelijke LiDAR-proef ontbreekt');
  for(const e of source.edges){
    const p=e.elevationProfile;
    if(!p||p.length<2||p.some(([d,h],i)=>!Number.isFinite(d)||!Number.isFinite(h)||(i&&d<=p[i-1][0]))||
      Math.abs(p[0][0])>.01||Math.abs(p.at(-1)[0]-e.lengthMeters)>.05)throw Error('Ongeldig proefprofiel '+e.id);
  }
  for(const r of source.previewRoutes)routeLegs(source,r);
  return source;
}
