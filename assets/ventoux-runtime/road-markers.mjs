import {pointAt,profileHeight,routeLegs,sampleRoute,VENTOUX_ROUTES} from './study-model.mjs';

// The photographed D974 marker is located approximately using its elevation
// and the measured road profile. Its precise roadside offset is interpreted.
export const VENTOUX_MARKERS=[{edgeId:'ventoux-road-20',elevation:1077,road:'D 974',
  number:'26',slope:'9%',summit:'10 Km',
  reference:'https://commons.wikimedia.org/wiki/File:Borne_kilom%C3%A9trique_D974_-_10_km_Sommet.jpg'}];

export function locateVentouxMarkers(edges){
  return VENTOUX_MARKERS.flatMap(marker=>{
    const edge=edges.find(e=>e.id===marker.edgeId);if(!edge)return [];
    const p=edge.elevationProfile;
    for(let i=1;i<p.length;i++){
      const [a,y]=p[i-1],[b,z]=p[i];
      if((marker.elevation-y)*(marker.elevation-z)>0||y===z)continue;
      const d=a+(b-a)*(marker.elevation-y)/(z-y);
      const xy=pointAt(edge,d),before=pointAt(edge,Math.max(0,d-2)),after=pointAt(edge,Math.min(edge.lengthMeters,d+2));
      const dx=after[0]-before[0],dz=after[1]-before[1],len=Math.hypot(dx,dz)||1;
      return [{...marker,x:xy[0]-dz/len*4.8,z:xy[1]+dx/len*4.8,
        angle:Math.atan2(-dx,-dz)}];
    }
    return [];
  });
}

// OSM node 1334315594, converted from WGS84 to Lambert-93. The mapped
// location is retained, including the offset from the road centreline.
export const TOM_SIMPSON_SITE=Object.freeze({
  lambert93:[882794.321805287,6343835.491587027],
  reference:'https://www.openstreetmap.org/node/1334315594'
});
export function locateTomSimpsonMemorial(origin,edges){
  if(!origin||!edges)return null;
  const [east,north]=TOM_SIMPSON_SITE.lambert93,x=east-origin[0],z=origin[1]-north;
  const edge=edges.find(e=>e.id==='ventoux-road-6');if(!edge)return null;
  let best=null,travel=0;
  const lengths=edge.points.slice(1).map((b,i)=>Math.hypot(b[0]-edge.points[i][0],b[1]-edge.points[i][1]));
  const total=lengths.reduce((a,b)=>a+b,0);
  for(let i=0;i<lengths.length;i++){
    const a=edge.points[i],b=edge.points[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=lengths[i];
    if(!l)continue;
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(l*l)));
    const qx=a[0]+t*dx,qz=a[1]+t*dz,distance=Math.hypot(x-qx,z-qz);
    if(!best||distance<best.distance)best={distance,roadPoint:[qx,qz],station:(travel+t*l)/total*edge.lengthMeters};
    travel+=l;
  }
  if(!best||best.distance>35)return null;
  return {x,z,...best,edgeId:edge.id,elevation:profileHeight(edge.elevationProfile,best.station),
    angle:Math.atan2(best.roadPoint[0]-x,best.roadPoint[1]-z),...TOM_SIMPSON_SITE};
}

function roadFrame(route,station){
  const p=sampleRoute(route,station).point;
  const a=sampleRoute(route,Math.max(0,station-3)).point,b=sampleRoute(route,Math.min(route.lengthMeters,station+3)).point;
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
  return {p,dx:dx/len,dz:dz/len};
}

// Supplementary Vride stones use the measured next-kilometre elevation
// difference. They are illustrative, unlike the separately documented D974 stone.
export function locateCalculatedClimbStones(source){
  if(!source?.edges||!source?.itineraries)return [];
  const stones=[],documented=locateVentouxMarkers(source.edges);
  for(const id of ['bedoin-up','malaucene-up','sault-up']){
    const definition=VENTOUX_ROUTES.find(r=>r.id===id);
    const route=routeLegs(source,definition),last=Math.floor((route.lengthMeters-350)/1000);
    for(let km=last;km>=1;km--){
      const station=route.lengthMeters-km*1000,s=sampleRoute(route,station);
      const local=station-s.leg.start;
      if(local<40||s.leg.edge.lengthMeters-local<40)continue;
      const {p,dx,dz}=roadFrame(route,station),x=p[0]-dz*4.8,z=p[1]+dx*4.8;
      if([...stones,...documented].some(m=>Math.hypot(m.x-x,m.z-z)<55))continue;
      const next=sampleRoute(route,Math.min(route.lengthMeters,station+1000)).height;
      const grade=Math.round((next-s.height)/10);
      stones.push({x,z,angle:Math.atan2(-dx,-dz),routeId:id,station,edgeId:s.leg.edge.id,
        elevation:s.height,slope:grade+'%',summit:km+' km',
        road:id==='sault-up'&&s.leg.edge.id==='ventoux-road-11'?'D 164':'D 974',kind:'calculated'});
    }
  }
  return stones;
}

export function locateVentouxSummitSign(source){
  const route=routeLegs(source,VENTOUX_ROUTES.find(r=>r.id==='bedoin-up'));
  const {p,dx,dz}=roadFrame(route,route.lengthMeters-30);
  return {x:p[0]-dz*6.5,z:p[1]+dx*6.5,angle:Math.atan2(-dx,-dz)};
}

export function createVentouxMarker(T,marker){
  function label(lines,background){
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=384;
    const c=canvas.getContext('2d');c.fillStyle=background;c.fillRect(0,0,256,384);
    c.fillStyle='#252724';c.textAlign='center';c.textBaseline='middle';
    const line=384/(lines.length+1);c.font='bold 47px sans-serif';
    lines.forEach((s,i)=>c.fillText(s,128,line*(i+1),244));
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return new T.MeshStandardMaterial({map,roughness:.95});
  }
  const group=new T.Group(),white=new T.MeshStandardMaterial({color:0xe6e1d5,roughness:1}),
    yellow=new T.MeshStandardMaterial({color:0xc9a642,roughness:.86}),
    concrete=new T.MeshStandardMaterial({color:0x958e7f,roughness:1});
  function part(geometry,material,x,y,z,angle=0){
    const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.rotation.y=angle;
    mesh.userData.sharedGeometry=true;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
  part(new T.BoxGeometry(.65,.12,.65),concrete,0,.03,0);
  part(new T.BoxGeometry(.34,.51,.34),white,0,.345,0);
  const shape=new T.Shape();shape.moveTo(-.17,0);shape.lineTo(.17,0);
  shape.absarc(0,0,.17,0,Math.PI,false);shape.closePath();
  const cap=new T.ExtrudeGeometry(shape,{depth:.34,bevelEnabled:false});cap.translate(0,0,-.17);
  part(cap,yellow,0,.60,0);
  part(new T.PlaneGeometry(.31,.47),label(['Pente à',marker.slope,'Sommet à',marker.summit],'#e6e1d5'),0,.35,.171);
  part(new T.PlaneGeometry(.30,.13),label([marker.road],'#c9a642'),0,.675,.171);
  part(new T.PlaneGeometry(.31,.47),label(['▶',marker.number,'alt. '+marker.elevation],'#e6e1d5'),-.171,.35,0,-Math.PI/2);
  return group;
}
