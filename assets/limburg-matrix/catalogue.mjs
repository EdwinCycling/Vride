// Loopback-only ride catalogue. Distances are matrix stations.
import {limburgItineraries} from './itineraries.mjs';
import {prepareDesignedMatrix} from './model-adapter.mjs';
const slug=(kind,n)=>'agr-'+kind+'-'+String(n+1).padStart(2,'0');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const stageDescriptions=[
  'Van de Rijksweg langs de Geulhemmerberg en de Bemelerberg, tussen de dorpen en het golvende akkerland.',
  'Volg de wegen van Voeren en het Zuid-Limburgse heuvelland over de Heiweg, Bukel en richting Loorberg.',
  'Door het landschap rond Epen, over de Camerig en door het Vijlenerbos naar het Drielandenpunt.',
  'Van Holset en Vijlenberg naar de Kruisberg, Eyserbosweg en Huls, met afwisselend bos en open veld.',
  'Van Huls via Fromberg en Keutenberg naar de Cauberg. Na de top volgt de lange uitloop naar de Rijksweg.'
];

export function limburgParts(matrix,descents,streets=[]){
  const streetAt=s=>{
    const t=matrix.transforms.find(t=>s>=t.start&&s<t.end)??matrix.transforms.at(-1);
    const names=new Map();
    for(const road of streets){
      const overlap=Math.min(t.end,road.end)-Math.max(t.start,road.start);
      if(overlap>0&&road.name)names.set(road.name,(names.get(road.name)??0)+overlap);
    }
    return [...names].sort((a,b)=>b[1]-a[1]).slice(0,2).map(([name])=>name).join(' / ')||
      (t.status==='ontworpen'?'Verbindingsweg':'Wegvak');
  };
  const parts=[{id:'limburgs-mooiste',kind:'route',name:'Amstel Gold Race parcours',start:0,end:matrix.distanceMeters}];
  parts.push(...limburgItineraries(matrix,streets));
  for(const [i,t] of matrix.transforms.entries())parts.push({
    id:slug('wegvak',i),kind:'wegvak',name:String(i+1).padStart(2,'0')+' · '+streetAt((t.start+t.end)/2),
    start:t.start,end:t.end
  });
  for(const [i,c] of matrix.climbs.entries())parts.push({
    id:slug('klim',i),kind:'klim',name:c.name,start:c.start,end:c.end,streets:c.streets
  });
  for(const [i,c] of descents.entries())parts.push({
    id:slug('afdaling',i),kind:'afdaling',name:c.streets,start:c.start,end:c.end,streets:c.streets
  });
  return parts;
}

export function limburgPartName(part,reverse=false){
  if(reverse&&part.reverseName)return part.reverseName;
  const kind=reverse&&part.kind==='klim'?'Afdaling':reverse&&part.kind==='afdaling'?'Klim':
    ({wegvak:'Wegvak',klim:'Klim',afdaling:'Afdaling'})[part.kind];
  const name=kind?kind+' · '+part.name:part.name;
  return name+(reverse?' · terug':'');
}

function pointAt(points,s){
  s=clamp(s,0,points.at(-1)[0]);
  let a=0,b=points.length-1;
  while(b-a>1){const m=(a+b)>>1;if(points[m][0]<=s)a=m;else b=m;}
  const p=points[a],q=points[b],u=(s-p[0])/(q[0]-p[0]||1);
  return p.map((v,i)=>v+(q[i]-v)*u);
}

export function limburgCatalogue(matrix,descents,streets=[],{publicRelease=false}={}){
  matrix=prepareDesignedMatrix(matrix);
  const parts=limburgParts(matrix,descents,streets),rows=[];
  // Measure ascent on a consistent 25 m grid, including short hills in the full route.
  const grid=[{s:0,up:0,down:0}];let h=pointAt(matrix.points,0)[3];
  for(let s=25;;s+=25){
    const at=Math.min(s,matrix.distanceMeters),next=pointAt(matrix.points,at)[3],prev=grid.at(-1);
    grid.push({s:at,up:prev.up+Math.max(0,next-h),down:prev.down+Math.max(0,h-next)});h=next;
    if(at>=matrix.distanceMeters)break;
  }
  const cumulative=(s,key)=>{
    let a=0,b=grid.length-1;
    while(b-a>1){const m=(a+b)>>1;if(grid[m].s<=s)a=m;else b=m;}
    const p=grid[a],q=grid[b];return p[key]+(q[key]-p[key])*clamp((s-p.s)/(q.s-p.s||1),0,1);
  };
  for(const part of parts)for(const direction of ['forward','reverse']){
    const reverse=direction==='reverse',length=part.end-part.start;
    const elevationAt=d=>pointAt(matrix.points,reverse?part.end-d:part.start+d)[3];
    // Measure the steepest 100 m independently of the chart's display resolution.
    const window=Math.min(100,length),lastWindow=length-window;
    let maxGrade=-Infinity;
    for(let d=0;;d=Math.min(lastWindow,d+25)){
      maxGrade=Math.max(maxGrade,100*(elevationAt(d+window)-elevationAt(d))/(window||1));
      if(d>=lastWindow)break;
    }
    const count=Math.max(2,Math.min(500,Math.ceil(length/50)+1));
    const samples=Array.from({length:count},(_,i)=>{
      const d=length*i/(count-1),s=reverse?part.end-d:part.start+d;
      return {distance:d,p:pointAt(matrix.points,s)};
    });
    const profile=samples.map(({distance,p},i)=>{
      const lo=samples[Math.max(0,i-1)],hi=samples[Math.min(count-1,i+1)];
      return {distance,elevation:p[3],grade:100*(hi.p[3]-lo.p[3])/(hi.distance-lo.distance||1)};
    });
    const key=reverse?'down':'up',ascent=cumulative(part.end,key)-cumulative(part.start,key);
    const uphill=reverse?descents.map(c=>({name:c.streets,start:c.start,end:c.end})):matrix.climbs;
    const climbs=uphill.flatMap(c=>{
      const a=Math.max(part.start,c.start),b=Math.min(part.end,c.end);if(b<=a)return [];
      return [{name:c.name+(a>c.start||b<c.end?' · deel':''),start:reverse?part.end-b:a-part.start,
        end:reverse?part.end-a:b-part.start,categoryStatus:'provisional'}];
    }).sort((a,b)=>a.start-b.start);
    const id=part.id+(reverse?'-reverse':'');
    const related=part.kind==='route'?parts.slice(1).map(p=>p.id+(reverse?'-reverse':'')):
      ['limburgs-mooiste'+(reverse?'-reverse':'' )];
    const climbDirection=part.kind==='klim'?(reverse?'down':'up'):part.kind==='afdaling'?(reverse?'up':'down'):undefined;
    const descriptions={
      route:reverse?'Rijd vanaf de Rijksweg over de Cauberg en door het Zuid-Limburgse heuvelland.':'Van de Rijksweg door de Zuid-Limburgse dorpen, langs boomgaarden, akkers en bossen. Beklim de Cauberg en rijd uit naar de finish op de Rijksweg.',
      etappe:reverse?'Volg de etappe in omgekeerde richting door het Zuid-Limburgse heuvelland.':stageDescriptions[Number(part.id.split('-').at(-1))-1],
      'halve-rit':reverse?'Rijd deze helft vanaf het andere uiteinde door Zuid-Limburg.':part.id==='agr-helft-1'?'Van de Rijksweg via Bemelerberg, Heiweg en Loorberg naar het zuidelijke heuvelland.':'Van het Vijlenerbos via de Eifellandse heuvels, Kruisberg en Keutenberg naar de Cauberg en de Rijksweg.',
      finishrit:reverse?'Vertrek vanaf de finish aan de Rijksweg.':'Volg het Amstel Gold Race parcours naar de finish aan de Rijksweg.',
      wegvak:'Een wegvak van het Amstel Gold Race parcours.',
      klim:reverse?'Een afdaling op het Amstel Gold Race parcours.':'Een beklimming op het Amstel Gold Race parcours.',
      afdaling:reverse?'Een beklimming op het Amstel Gold Race parcours.':'Een afdaling op het Amstel Gold Race parcours.'
    };
    const map=samples.map(({p})=>[p[1],p[2]]);
    rows.push({
      id,partId:part.id,partKind:part.kind,qaDirection:direction,
      name:limburgPartName(part,reverse),
      description:descriptions[part.kind],
      region:'Zuid-Limburg',countryCodes:['NL'],source:'Amstel Gold Race',
      originKey:'limburg-matrix',collectionId:'amstel-gold-race',availability:'rideable',startable:true,
      type:part.kind==='route'||part.kind==='wegvak'?'standalone':climbDirection==='up'?'climb':climbDirection==='down'?'descent':'segment',
      direction:climbDirection,
      terrain:'hills',surface:'road',distanceMeters:length,ascentMeters:Math.round(ascent),
      descentMeters:Math.round(cumulative(part.end,reverse?'up':'down')-cumulative(part.start,reverse?'up':'down')),
      maxGrade:Math.max(0,maxGrade),profile,map,mapParts:[map],
      climbs,startMeters:part.start,endMeters:part.end,
      qaRelatedIds:[part.id+(reverse?'':'-reverse'),...related]
    });
  }
  return rows;
}

export const MIN_LIMBURG_PICKER_DISTANCE_METERS=10000;
export function selectLimburgCatalogueRows(rows){return rows.filter(r=>Number.isFinite(r.distanceMeters)&&r.distanceMeters>=MIN_LIMBURG_PICKER_DISTANCE_METERS);}

export async function loadMatrixCatalogue(){
 const read=async p=>{const r=await fetch(new URL(p,import.meta.url));if(!r.ok)throw Error(p);return r.json();};
 const [m,d,scene]=await Promise.all([read("./matrix.json"),read("./descents.json"),read("./scene/manifest.json")]);
 return selectLimburgCatalogueRows(limburgCatalogue(m,d,scene.streets));
}
