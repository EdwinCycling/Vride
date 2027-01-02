import {projectSiena,STRADE_2021} from './strade-bianche-2021.mjs';
import {localPoint,measurePlacement,stableHash} from './landscape-objects/placement-engine.mjs';

// GeoJSON is supplied by the caller with its actual source and attribution.
// The polygons are authoritative for land use. Surface peaks remain estimates.
const colors={forest:0x647544,orchard:0x858451,vineyard:0x928354,farmland:0xb6a16b,
  meadow:0x93955d,urban:0xa48a69,water:0x627d80,building:0x9d7152};
const priority={forest:1,farmland:1,meadow:1,orchard:2,vineyard:2,urban:3,water:4,building:5};
function classify(t){
  if(t.building&&t.building!=='no')return 'building';
  if(t.natural==='water'||t.waterway||t.landuse==='reservoir')return 'water';
  if(t.landuse==='vineyard')return 'vineyard';
  if(t.landuse==='orchard')return 'orchard';
  if(t.landuse==='forest'||t.natural==='wood')return 'forest';
  if(t.landuse==='farmland'||t.landuse==='farm')return 'farmland';
  if(t.landuse==='meadow'||t.natural==='grassland'||t.landuse==='grass')return 'meadow';
  if(['residential','commercial','retail','industrial'].includes(t.landuse))return 'urban';
  return null;
}
function insideRing(x,z,ring){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,az]=ring[i],[bx,bz]=ring[j];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
  }
  return inside;
}
const insidePolygon=(x,z,rings)=>insideRing(x,z,rings[0])&&!rings.slice(1).some(r=>insideRing(x,z,r));
function projectedRing(ring,project){
  if(!Array.isArray(ring)||ring.length<4)throw Error('Ongeldige landgebruikcontour');
  return ring.map(([lon,lat])=>{
    if(![lon,lat].every(Number.isFinite)||lon<6||lon>18||lat<35||lat>48)throw Error('Ongeldige Italiaanse coördinaat');
    const [x,z]=project(lon,lat);if(![x,z].every(Number.isFinite))throw Error("Ongeldige geprojecteerde landgebruikcontour");return [x,z];
  });
}
export function createStradeLandCover(collection,source,{project=(lon,lat)=>{const [x,,z]=projectSiena({lon,lat});return [x,z];}}={}){
  if(collection?.type!=='FeatureCollection'||!Array.isArray(collection.features)||
    !['url','license','attribution'].every(k=>typeof source?.[k]==='string'&&source[k].trim()))
    throw Error('Gemapt landgebruik met bronvermelding vereist');
  const cells=new Map(),cell=512;
  for(const f of collection.features){
    const kind=classify(f.properties??{}),g=f.geometry;
    if(!kind||!g||!['Polygon','MultiPolygon'].includes(g.type))continue;
    if(f.id===undefined||f.id===null)throw Error('Stabiele kaart-ID vereist');
    const polys=(g.type==='Polygon'?[g.coordinates]:g.coordinates).map(p=>p.map(r=>projectedRing(r,project)));
    for(const rings of polys){
      if(!rings.length)throw Error('Lege landgebruikcontour');
      const bounds=rings[0].reduce(([x0,z0,x1,z1],[x,z])=>
        [Math.min(x0,x),Math.min(z0,z),Math.max(x1,x),Math.max(z1,z)],
        [Infinity,Infinity,-Infinity,-Infinity]);
      const item={id:String(f.id),kind,rings,bounds};
      const [x0,z0,x1,z1]=bounds.map(v=>Math.floor(v/cell));
      if((x1-x0+1)*(z1-z0+1)>100000)throw Error('Landgebruikcontour te groot');
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
        const key=x+','+z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(item);
      }
    }
  }
  function at(x,z){
    if(![x,z].every(Number.isFinite))return null;
    let best=null;
    for(const p of cells.get(Math.floor(x/cell)+','+Math.floor(z/cell))??[]){
      if(x<p.bounds[0]||z<p.bounds[1]||x>p.bounds[2]||z>p.bounds[3]||!insidePolygon(x,z,p.rings))continue;
      if(!best||priority[p.kind]>priority[best.kind]||
        (priority[p.kind]===priority[best.kind]&&p.id<best.id))best=p;
    }
    return best?{id:best.id,kind:best.kind}:null;
  }
  // Test the whole rotated footprint, including holes smaller than a sample
  // interval. A boundary crossing the rectangle conservatively rejects it.
  function containsBox(id,kind,b){
    if(![b?.x,b?.z,b?.yaw,b?.width,b?.depth].every(Number.isFinite)||b.width<=0||b.depth<=0)return false;
    const corners=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([u,v])=>localPoint(b,u*b.width,v*b.depth));
    const x0=Math.floor(Math.min(...corners.map(p=>p.x))/cell),x1=Math.floor(Math.max(...corners.map(p=>p.x))/cell);
    const z0=Math.floor(Math.min(...corners.map(p=>p.z))/cell),z1=Math.floor(Math.max(...corners.map(p=>p.z))/cell);
    if((x1-x0+1)*(z1-z0+1)>1000)return false;
    const candidates=new Set();
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(const p of cells.get(x+','+z)??[])candidates.add(p);
    const c=Math.cos(b.yaw),s=Math.sin(b.yaw);
    const local=([x,z])=>[c*(x-b.x)-s*(z-b.z),s*(x-b.x)+c*(z-b.z)];
    function crosses(a,d){
      let lo=0,hi=1;
      for(let k=0;k<2;k++){
        const half=(k?b.depth:b.width)/2,delta=d[k]-a[k];
        if(Math.abs(delta)<1e-9){if(Math.abs(a[k])>half)return false;continue;}
        const v=(-half-a[k])/delta,w=(half-a[k])/delta;
        lo=Math.max(lo,Math.min(v,w));hi=Math.min(hi,Math.max(v,w));if(lo>hi)return false;
      }
      return true;
    }
    const boundary=p=>p.rings.some(r=>r.some((v,i)=>crosses(local(v),local(r[(i+1)%r.length]))));
    const fits=[...candidates].some(p=>p.id===id&&p.kind===kind&&
      corners.every(q=>insidePolygon(q.x,q.z,p.rings))&&!boundary(p));
    if(!fits)return false;
    for(const p of candidates){
      if(p.id===id||priority[p.kind]<priority[kind])continue;
      if(boundary(p)||corners.some(q=>insidePolygon(q.x,q.z,p.rings)))return false;
    }
    return true;
  }
  return {at,containsBox,source:{...source},colorAt(x,z){
    const p=at(x,z);if(!p)throw Error('Landgebruik ontbreekt op terreinpunt');
    return colors[p.kind];
  }};
}

// Plan in globally aligned 8 m cells, so adjacent tile requests have the
// same candidates. The caller supplies real ground/obstacle/road owners and
// the same shared object index as the other planners. DSM peaks are interpreted
// as woodland trees only inside mapped woodland, outside buildings and water.
export function planStradeWoodland({routeId,bounds,land,scanSurface,env}={}){
  const items=[],decisions=[];
  if(routeId!==STRADE_2021.id||!Array.isArray(bounds)||bounds.length!==4||!bounds.every(Number.isFinite)||
    bounds[2]<=bounds[0]||bounds[3]<=bounds[1]||!land?.at||typeof scanSurface!=='function'||!env?.index||
    !['ground','roadDistance','obstacleAt'].every(k=>typeof env[k]==='function'))
    return {items,decisions};
  const [x0,z0,x1,z1]=bounds,step=8;
  if((x1-x0)*(z1-z0)>4e6)throw Error('Plan bos per terreinvenster van maximaal 4 km²');
  for(let ix=Math.floor((x0-1.5)/step);ix*step<x1+1.5;ix++)
    for(let iz=Math.floor((z0-1.5)/step);iz*step<z1+1.5;iz++){
    const seed=stableHash('strade-wood:'+ix+':'+iz);
    const x=ix*step+((seed&255)/255-.5)*3,z=iz*step+(((seed>>>8)&255)/255-.5)*3;
    if(x<x0||z<z0||x>=x1||z>=z1)continue;
    const cover=land.at(x,z),s=scanSurface(x,z);
    if(cover?.kind!=='forest'||!s||![s.ground,s.surface,s.height].every(Number.isFinite)||s.height<3||s.height>30)continue;
    let peak=true,lower=false;
    for(let n=0;n<8;n++){
      const a=n*Math.PI/4,q=scanSurface(x+Math.cos(a)*3,z+Math.sin(a)*3);
      if(!q||!Number.isFinite(q.surface)||q.surface>s.surface+.05||
        land.at(x+Math.cos(a)*3,z+Math.sin(a)*3)?.kind!=='forest'){peak=false;break;}
      if(q.surface<s.surface-.05)lower=true;
    }
    if(!peak||!lower)continue;
    // Oak is a visual interpretation of the canopy. Species is not measured.
    const height=s.height,width=Math.min(15,Math.max(3,height*(.57+(seed>>>16)/65535*.12)));
    const yaw=(seed/4294967296)*Math.PI*2,frame={x,z,yaw};
    if(!Number.isFinite(env.roadDistance(x,z))||env.roadDistance(x,z)<width/2+1||
      env.index.conflict({...frame,width,depth:width})){
      decisions.push({x,z,ok:false,reason:'canopy clearance'});continue;
    }
    const m=measurePlacement(frame,{width:.8,depth:.8,height},env,{relief:.2,align:true});
    decisions.push({x,z,ok:m.ok,reason:m.reason??'approved'});if(!m.ok)continue;
    const item=env.index.reserve({...frame,...m,width,depth:width,height,kind:'habitatTree',type:'oak',
      range:'tall',biome:'tuscan',rotation:yaw,rank:seed/4294967296,edge:cover.id,
      objectId:'strade-wood:'+ix+':'+iz,animationSeed:seed,provenance:'interpreted canopy'});
    items.push(item);
  }
  return {items,decisions};
}

// Use the existing habitat atlas and close-tree owner. The caller owns the
// lifecycle of the atlas and near-tree layer for the whole scene.
export async function mountStradeWoodland(T,scene,items,{texture,nearLayer,detail=55}={}){
  if(!texture||!nearLayer?.addEntry||!nearLayer?.removeOwner)throw Error('Habitatatlas en gedeelde boom-LOD vereist');
  const {mountHabitatLayer}=await import('./landscape-habitats.js');
  const owners=new Set();
  const layer=mountHabitatLayer(T,scene,texture,items,{registerTree:(mesh,index,p,m)=>{
    owners.add(mesh);
    const position=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3();
    m.decompose(position,rotation,scale);
    nearLayer.addEntry({mesh,index,owner:mesh,worldPosition:position.toArray(),width:p.width,
      height:p.height,rotation,biome:'tuscan',region:'strade-toscana',type:p.type,sourceKind:'exact-broadleaf'});
  }});
  layer.setDetail(detail);
  return {...layer,dispose(){for(const mesh of owners)nearLayer.removeOwner(mesh);owners.clear();layer.dispose();}};
}
