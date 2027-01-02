import {localPoint,placeMeasured,stableHash} from './landscape-objects/placement-engine.mjs';

// Official 2021 men's race roadbook, pp. 17–21. Distances are race chainage.
export const STRADE_2021={
  id:'strade-bianche-2021-last-100', name:'Strade Bianche 2021 · laatste 100 km',
  country:'IT', finishKm:184, lengthM:100000,
  roadbook:'https://www.strade-bianche.it/wp-content/uploads/2021/03/SB_2021_sito.pdf',
  sectors:[
    {number:5,name:'Lucignano d’Asso',fromKm:75.8,toKm:87.7},
    {number:6,name:'Pieve a Salti',fromKm:88.7,toKm:96.7},
    {number:7,name:'San Martino in Grania',fromKm:111.7,toKm:121.2},
    {number:8,name:'Monte Sante Marie',fromKm:130,toKm:141.5},
    {number:9,name:'Monteaperti',fromKm:160,toKm:160.8},
    {number:10,name:'Colle Pinzuto',fromKm:164.6,toKm:167},
    {number:11,name:'Le Tolfe',fromKm:171,toKm:172.1}
  ],
  towns:[['Lucignano d’Asso',85.8],['Pieve a Salti',96.2],['Buonconvento',98.9],
    ['Ponte d’Arbia',102.6],['Lucignano d’Arbia',108.3],['Monteroni d’Arbia',111.3],
    ['San Martino in Grania',117.1],['Asciano',130],['Monte Sante Marie',136.2],
    ['Castelnuovo Berardenga',147.5],['San Piero',155.7],['Monteaperti',159.3],
    ['Vico d’Arbia',161.2],['Pieve a Bozzone',null],['Colle Pinzuto',167],
    ['Monteliscai',168.4],['Le Tolfe',172.1],['Siena',174.7],['Piazza del Campo',184]]
};

const R=6371008.8,rad=n=>n*Math.PI/180;
export function geographicDistance(a,b){
  const dLat=rad(b.lat-a.lat),dLon=rad(b.lon-a.lon);
  const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
}
const validPoint=p=>p&&[p.lat,p.lon].every(Number.isFinite)&&
  Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
const lerpPoint=(a,b,t)=>({lat:a.lat+(b.lat-a.lat)*t,lon:a.lon+(b.lon-a.lon)*t,
  ele:[a.ele,b.ele].every(Number.isFinite)?a.ele+(b.ele-a.ele)*t:null});

// WGS84 / UTM 32N (EPSG:32632), shared with the LiDAR importer.
export function utm32(point){
  const a=6378137,e2=0.0066943799901413165,k=.9996,p=rad(point.lat),l=rad(point.lon);
  const ep=e2/(1-e2),n=a/Math.sqrt(1-e2*Math.sin(p)**2),t=Math.tan(p)**2;
  const c=ep*Math.cos(p)**2,A=Math.cos(p)*(l-rad(9));
  const m=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p
    -(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)
    +(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-35*e2**3/3072*Math.sin(6*p));
  return [500000+k*n*(A+(1-t+c)*A**3/6+(5-18*t+t*t+72*c-58*ep)*A**5/120),
    k*(m+n*Math.tan(p)*(A*A/2+(5-t+9*c+4*c*c)*A**4/24+(61-58*t+t*t+600*c-330*ep)*A**6/720))];
}
// X east, Z south, Y source elevation. Origin is shared with the raster manifest.
export function projectSiena(point,origin={lat:43.3186,lon:11.3316}){
  const [e,n]=utm32(point),[e0,n0]=utm32(origin);
  return [e-e0,point.ele,n0-n];
}

// The caller supplies authorized, reviewed track or mapped road points. A date or a filename
// alone cannot establish that the track is the 2021 race. Keep the result HOLD.
export function cropStrade2021({points,source}={}){
  if(!source||source.edition!==2021||!['url','license','attribution'].every(k=>typeof source[k]==='string'&&source[k].trim()))
    throw Error('Bron, editie, rechten en naamsvermelding vereist');
  if(!Array.isArray(points)||points.length<2||points.length>1000000||!points.every(validPoint))throw Error('Ongeldige bronpunten');
  const stations=[0];
  for(let i=1;i<points.length;i++){
    const d=geographicDistance(points[i-1],points[i]);
    if(d>500)throw Error('Onderbreking in bronlijn groter dan 500 m');
    if(d<.01)throw Error('Dubbel bronpunt');
    stations.push(stations.at(-1)+d);
  }
  const total=stations.at(-1),end=points.at(-1),scope=source.scope??'full-race';
  if(scope==='full-race'?(total<175000||total>195000):
    scope==='last-100'?(total<100000-.0001||total>100500):true)
    throw Error('Volledige 2021-lijn of laatste 100 km verwacht');
  if(geographicDistance(end,{lat:43.3186,lon:11.3316})>350)throw Error('Finish ligt niet bij Piazza del Campo');
  const start=Math.max(0,total-STRADE_2021.lengthM);
  let i=1;while(stations[i]<start)i++;
  const t=(start-stations[i-1])/(stations[i]-stations[i-1]);
  const cropped=[lerpPoint(points[i-1],points[i],t),...points.slice(i+(t===1?1:0))];
  const chain=[0];for(let j=1;j<cropped.length;j++)chain.push(chain.at(-1)+geographicDistance(cropped[j-1],cropped[j]));
  return {id:STRADE_2021.id,status:'HOLD',source:{...source},totalSourceM:total,
    lengthM:chain.at(-1),points:cropped,stations:chain,
    // Roadbook boundaries are approximate until matched to the physical track.
    sectorReview:STRADE_2021.sectors.map(s=>({...s,reviewRequired:true}))};
}

// Road heights must be supplied by the validated DTM, never filled with zero
// or the GPS device's noisy elevation. This remains a review package.
export function withStradeLidarProfile(cropped,heights,manifest){
  if(cropped?.id!==STRADE_2021.id||!Array.isArray(heights)||heights.length!==cropped.points.length||
    !heights.every(Number.isFinite)||manifest?.schema!=='vride.strade-lidar.v1'||manifest.coverage?.complete!==true||
    typeof manifest.verticalDatum!=='string')throw Error('Gevalideerd LiDAR-rijprofiel vereist');
  const points=cropped.points.map((p,i)=>({...p,ele:heights[i]}));
  // Keep the measured profile intact. A short triangular filter is a separate
  // candidate for riding and still needs bridge and road-contact review.
  const radius=8,stations=cropped.stations;
  if(!Array.isArray(stations)||stations.length!==points.length||!stations.every(Number.isFinite)||
    stations.some((s,i)=>i>0&&s<=stations[i-1]))throw Error('Ongeldige rijafstanden');
  let left=0,right=0;
  const rideHeights=stations.map((s,i)=>{
    if(i===0||i===stations.length-1)return heights[i];
    while(left<i&&stations[left]<s-radius)left++;
    right=Math.max(right,i);while(right+1<stations.length&&stations[right+1]<=s+radius)right++;
    let sum=0,weight=0;
    for(let j=left;j<=right;j++){
      const w=Math.max(0,1-Math.abs(stations[j]-s)/radius);sum+=heights[j]*w;weight+=w;
    }
    return sum/weight;
  });
  return {...cropped,points,verticalDatum:manifest.verticalDatum,road:points.map(p=>projectSiena(p)),
    rideHeights,profileFilter:{kind:'triangular',radiusM:radius,reviewRequired:true},
    ascentRawM:points.slice(1).reduce((s,p,i)=>s+Math.max(0,p.ele-points[i].ele),0)};
}

// Four optional supporter panels, interleaved with long quiet stretches. They
// reuse the race kit's barrier and crowd. No site is accepted without the
// shared terrain, road, obstacle and reservation checks.
export function planStrade2021Supporters({routeId,length,frameAt,env,existingIds=new Set()}={}){
  const items=[],decisions=[];
  if(routeId!==STRADE_2021.id||!Number.isFinite(length)||length<95000||length>105000||typeof frameAt!=='function'||!env?.index)
    return {items,decisions};
  const locations=[{km:112.1,text:'FORZA MATHIEU'}, {km:131.5,text:'VAN DER POEL'},
    {km:165.1,text:'FORZA MATHIEU'}, {km:171.6,text:'M. VAN DER POEL'}];
  for(const [n,location] of locations.entries()){
    if(existingIds.has(routeId+':support:'+n))continue;
    // Official chainage is a search centre, never a surveyed placement.
    const centre=length*(1-(184-location.km)/100);let accepted=false;
    for(const delta of [0,12,-12,30,-30]){
      const station=centre+delta,f=frameAt(station);
      if(!f||![f.x,f.z,f.y,f.yaw,f.halfWidth].every(Number.isFinite)||f.halfWidth<1)continue;
      for(const side of [n%2?1:-1,n%2?-1:1]){
        for(const offset of [2.4,3.3,4.2]){
          const pos=localPoint(f,side*(f.halfWidth+offset),0);
          const frame={...pos,yaw:f.yaw+(side<0?Math.PI:0)};
          const sight=[-40,-15,15,40].map(d=>frameAt(Math.max(0,Math.min(length,station+d))))
            .filter(Boolean).map(p=>({x:p.x,y:p.y+1.6,z:p.z}));
          const kind=n%2?'supporterSign':'supporterBanner';
          const meta={routeId,segment:f.segmentId??routeId,station,side,fenced:true,label:location.text,
            brand:{text:location.text,color:'#176b47',ink:'#ffffff'},
            objectId:`${routeId}:support:${n}`,animationSeed:stableHash(`${routeId}:${n}`)};
          const spec={width:.9,depth:2.8,height:2.25};
          const r=placeMeasured(kind,frame,spec,env,{relief:.12,align:true,sight,meta});
          decisions.push({station,side,ok:r.ok,reason:r.reason??'approved'});
          if(r.ok){items.push(r.item);accepted=true;break;}
        }
        if(accepted)break;
      }
      if(accepted)break;
    }
  }
  return {items,decisions};
}
