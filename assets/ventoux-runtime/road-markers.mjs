import {pointAt} from './study-model.mjs';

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
