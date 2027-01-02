import {limburgParts,limburgPartName} from './catalogue.mjs';
import {createMatrixModel} from '../limburg-ride/model.mjs';
import {adaptDesignedMatrix,prepareDesignedMatrix} from './model-adapter.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function pointAt(points,s){
  s=clamp(s,0,points.at(-1)[0]);
  let a=0,b=points.length-1;
  while(b-a>1){const m=(a+b)>>1;if(points[m][0]<=s)a=m;else b=m;}
  const p=points[a],q=points[b],t=(s-p[0])/(q[0]-p[0]||1);
  return p.map((v,i)=>v+(q[i]-v)*t);
}

// The matrix is the ride source. No GPX file is read by the ride loader.
export function createLimburgRide(matrix,descents,streets,id){
  matrix=prepareDesignedMatrix(matrix);
  const parts=limburgParts(matrix,descents,streets);
  const reverse=id.endsWith('-reverse'),partId=reverse?id.slice(0,-8):id;
  const part=parts.find(p=>p.id===partId);
  if(!part)throw Error('Onbekende Limburgse deelrit');
  const length=part.end-part.start,sign=reverse?-1:1,first=reverse?part.end:part.start;
  const stations=[];
  // Keep the source stations explicit, including the precise part endpoints.
  const count=Math.max(1,Math.ceil(length/10));
  for(let i=0;i<=count;i++)stations.push(length*i/count);
  const sourceAt=s=>first+sign*clamp(Number(s)||0,0,length);
  const sourcePoint=s=>pointAt(matrix.points,sourceAt(s));
  const model=createMatrixModel(adaptDesignedMatrix(matrix));
  const road=stations.map(s=>{const p=model.position(sourceAt(s));return [p.x,p.y,p.z];});
  const rowAtStation=s=>clamp(Number(s)||0,0,length)/length*count;
  const stationAtRow=r=>clamp(Number(r)||0,0,count)/count*length;
  const elevationAt=s=>sourcePoint(s)[3];
  const gradeAt=(s,windowM=24)=>{
    const a=clamp(s-windowM/2,0,length),b=clamp(s+windowM/2,0,length);
    return b>a?100*(elevationAt(b)-elevationAt(a))/(b-a):0;
  };
  const horizontalLengthM=road.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-road[i][0],p[2]-road[i][2]),0);
  const stationModel={lengthM:length,horizontalLengthM,rowAtStation,stationAtRow,elevationAt,gradeAt};
  const candidates=reverse?descents.map((c,i)=>({name:c.streets,start:c.start,end:c.end,id:i+1})):matrix.climbs;
  const direction=reverse?'reverse':'forward';
  const climbs=candidates.flatMap((c,i)=>{
    const a=Math.max(c.start,part.start),b=Math.min(c.end,part.end);
    if(b<=a)return [];
    const startMeters=reverse?part.end-b:a-part.start,summitMeters=reverse?part.end-a:b-part.start;
    const ascentMeters=elevationAt(summitMeters)-elevationAt(startMeters);
    if(ascentMeters<=0||summitMeters<=startMeters)return [];
    return [{id:id+':'+i,name:c.name+(a>c.start||b<c.end?' · deel':''),segmentId:id,direction,
      startMeters,summitMeters,lengthMeters:summitMeters-startMeters,ascentMeters,
      summitElevationMeters:elevationAt(summitMeters),categoryStatus:'provisional',
      sourceKind:'terrain-derived-virtual',profileKey:[id,c.id??i,startMeters,summitMeters].join(':')}];
  }).sort((a,b)=>a.startMeters-b.startMeters);
  const ascentMeters=road.slice(1).reduce((sum,p,i)=>sum+Math.max(0,p[1]-road[i][1]),0);
  // The legacy ride scene requires a small terrain grid. The visible scene uses
  // the source terrain tiles in landscape-world.mjs.
  const cells=32;
  const extent=matrix.points.reduce((m,p)=>Math.max(m,Math.abs(p[1]),Math.abs(p[2])),0);
  const size=2*Math.ceil((extent+2000)/1000)*1000,h=new Float32Array((cells+1)**2);
  for(let z=0;z<=cells;z++)for(let x=0;x<=cells;x++){
    const n=model.nearest((x/cells-.5)*size,(z/cells-.5)*size,600);
    h[z*(cells+1)+x]=n?model.position(n.station).y:120;
  }
  const countPreview=Math.max(2,Math.min(500,Math.ceil(length/50)+1));
  const preview=Array.from({length:countPreview},(_,i)=>{
    const distance=length*i/(countPreview-1),p=sourcePoint(distance);
    return {distance,elevation:p[3],mapPoint:[p[1],p[2]]};
  });
  const map=preview.map(p=>p.mapPoint),profile=preview.map(({distance,elevation})=>({distance,elevation}));
  const maxGrade=stations.reduce((max,s)=>Math.max(max,gradeAt(s,100)),0);
  return {name:limburgPartName(part,reverse),size,cells,h,road,stations:stationModel,climbs,profileClimbs:[],loop:false,
    simulation:{id,name:limburgPartName(part,reverse),originKey:'limburg-matrix',region:'limburg',distanceMeters:length,ascentMeters,loop:false,map,mapParts:[map],profile,maxGrade,description:'Amstel Gold Race parcours in Zuid-Limburg.'},
    osm:{buildings:[],trees:[],lines:[],woods:'',credit:''},wood:()=>false,
    credit:'Amstel Gold Race · OpenStreetMap, AHN, Geobasis NRW en Copernicus'};
}

export async function loadLimburgRide(id){
  if(!/^(?:limburgs-mooiste|agr-(?:etappe|helft|finishrit|wegvak|klim|afdaling)-\d+)(?:-reverse)?$/.test(id))
    throw Error('Onbekende Limburgse route');
  const read=async path=>{const r=await fetch(new URL(path,import.meta.url),{cache:'no-store'});if(!r.ok)throw Error('Limburgse routegegevens ontbreken');return r.json();};
  const [matrix,descents,manifest]=await Promise.all([read('./matrix.json'),read('./descents.json'),read('./scene/manifest.json')]);
  return createLimburgRide(matrix,descents,manifest.streets,id);
}
