import {createWorldMountainWindow} from './world-mountain-window.mjs';
import {virtualClimbCategory} from './simulated-climb-gates.mjs';

const SIDES=[
  {key:'bedoin',town:'Bédoin',lower:'ventoux-road-20',upper:'ventoux-road-6',landmark:'Chalet Reynard'},
  {key:'malaucene',town:'Malaucène',lower:'ventoux-road-9',upper:'ventoux-road-10'},
  {key:'sault',town:'Sault',lower:'ventoux-road-11',upper:'ventoux-road-6',landmark:'Chalet Reynard'}
];
const km=d=>(d/1000).toFixed(1).replace('.',',')+' km';
function clipSections(sections,from,to){
  if(!sections?.length)return null;
  let pos=0;const result=[];
  for(const [length,mask] of sections){
    const end=pos+length,a=Math.max(pos,from),b=Math.min(end,to);
    if(b>a)result.push([b-a,mask]);pos=end;
  }
  return result.length?result:null;
}
/** Named thirds of each side, split at the same physical points in both
 * directions where possible. The top section from Bédoin/Sault starts at the
 * mapped Chalet junction. Intermediate points are chainages, not landmarks. */
export function createVentouxStageTrials(routes,graph,landscapes){
  const edges=new Map(graph.segments.map(e=>[e.id,e])),out=[];
  for(const side of SIDES)for(const down of [false,true]){
    const route=routes.find(r=>r.id==='ventoux-'+side.key+(down?'-down':'-up'));
    if(!route)throw Error('Ventoux-hoofdroute ontbreekt '+side.key);
    let distance=0,mid=null,upper=null;
    for(const token of route.edges){
      const reverse=token.startsWith('-'),edge=edges.get(token.replace(/^-/,''));
      if(!edge)throw Error('Ventoux-weg ontbreekt '+token);
      if(edge.id===side.lower)mid=distance+edge.lengthMeters/2;
      if(edge.id===side.upper)upper=distance+(down?edge.lengthMeters:0);
      distance+=edge.lengthMeters;
    }
    if(mid===null||upper===null)throw Error('Ventoux-deelgrenzen ontbreken '+side.key);
    const cuts=down?[0,upper,mid,distance]:[0,mid,upper,distance];
    if(!cuts.every((v,i)=>!i||v>cuts[i-1]))throw Error('Ongeldige Ventoux-deelgrenzen');
    const middleLabel='Tussenpunt '+km(down?distance-mid:mid);
    const upperLabel=side.landmark??('Tussenpunt '+km(down?distance-upper:upper));
    const labels=down?['Top',upperLabel,middleLabel,side.town]:[side.town,middleLabel,upperLabel,'Top'];
    for(let i=0;i<3;i++){
      const key=side.key+(down?'-down':'-up')+'-'+(i+1),prefix='ventoux-stage-'+key;
      const window=createWorldMountainWindow(graph,route,cuts[i],cuts[i+1],prefix);
      const sections={};
      for(const token of window.edges){
        const id=token.replace(/^-/,'');
        const slice=window.mountainSlices.find(s=>s.id===id);
        const source=slice?.edgeId??id,original=landscapes[source];
        const clipped=slice?clipSections(original,slice.from,slice.to):original;
        if(clipped)sections[id]=clipped;
      }
      const {netMeters,lengthMeters,...windowRoute}=window;
      const category=down?null:virtualClimbCategory(lengthMeters,Math.max(0,netMeters));
      out.push({id:'tt-'+prefix,name:'Mont Ventoux via '+side.town+' · '+(down?'afdaling · ':'')+
        'deel '+(i+1)+'/3 · '+labels[i]+' – '+labels[i+1],
        region:'Provence',countryCodes:['FR'],geographicSource:'ign-osm',source:'IGN LiDAR HD / OpenStreetMap',
        description:'Deel '+(i+1)+' van de '+(down?'afdaling':'beklimming')+' via '+side.town+
          '. Begin en einde volgen het gemeten wegprofiel. Tussenpunten zijn op afstand gekozen.',
        category:'mountain',mountainRoute:true,catalogueKind:down?'descent':'climb',terrainType:'alpine-climb',
        startLabel:labels[i],finishLabel:labels[i+1],...windowRoute,landscapeSections:sections,
        climbCategory:category,...(category!==null?{climbCategoryStatus:'source-derived'}:{})});
    }
  }
  return out;
}
