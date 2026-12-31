import {projectSiena} from './strade-bianche-2021.mjs';
import {localPoint} from './landscape-objects/placement-engine.mjs';
import {stradeNativeParts,nativeStradeSpec} from './strade-bianche-native-models.mjs';

const sourceOK=s=>['url','license','attribution'].every(k=>typeof s?.[k]==='string'&&s[k].trim());
const inside=(x,z,ring)=>{
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,az]=ring[i],[bx,bz]=ring[j];
    const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
    if(Math.hypot(x-ax-t*dx,z-az-t*dz)<=.02)return true;
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)hit=!hit;
  }
  return hit;
};
export function readStradeModelSites(data){
  if(!Array.isArray(data)||data.length>5000)throw Error('Ongeldige lijst met modelplaatsen');
  const ids=new Set();
  return data.map(s=>{
    const validFile=f=>typeof f==='string'&&/^[a-zA-Z0-9_./-]+\.glb$/i.test(f)&&
      !f.split('/').some(v=>!v||v==='.'||v==='..');
    const native=!!s?.spec;
    if(!s||typeof s.id!=='string'||!s.id||ids.has(s.id)||s.reviewed!==true||
      !sourceOK(s.modelSource)||!sourceOK(s.footprintSource)||(!native&&!validFile(s.file))||
      (!native&&s.farFile!==undefined&&!validFile(s.farFile))||
      ![s.anchor?.lat,s.anchor?.lon,s.yaw,s.heightM,s.baseOffsetM].every(Number.isFinite)||
      s.anchor.lat<35||s.anchor.lat>48||s.anchor.lon<6||s.anchor.lon>18||s.heightM<=0||s.heightM>120||
      Math.abs(s.baseOffsetM)>5||!Array.isArray(s.footprint)||s.footprint.length<4||
      (!native&&(!Array.isArray(s.parts)||!s.parts.length||s.parts.length>100)))
      throw Error('Onvolledige modelplaats of bronvermelding');
    const campo=s?.spec?.kind==='campo';
    const parts=native&&!campo?stradeNativeParts(s.spec):s.parts;
    if(campo&&(!s.modelSource.verified||!s.modelSource.date||!Array.isArray(parts)||!parts.length||parts.length>100))
      throw Error('Gecontroleerde Campo-contouren vereist');
    if(s.spec?.kind==='porta'&&(!Number.isFinite(s.stationM)||s.stationM<0||!s.corridor?.verified||
      !['left','right','top','depth'].every(k=>Number.isFinite(s.corridor[k]))||
      typeof s.footprintId!=='string'||!s.footprintId||
      !s.modelSource.verified||!s.modelSource.date))throw Error('Gecontroleerde poortmetingen vereist');
    const ring=s.footprint.map(p=>{
      if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[0]<6||p[0]>18||p[1]<35||p[1]>48)
        throw Error('Ongeldige gebouwcontour');
      const [x,,z]=projectSiena({lon:p[0],lat:p[1]});return [x,z];
    });
    for(const p of parts)if(![p.x,p.z,p.widthM,p.depthM].every(Number.isFinite)||
      (p.yaw!==undefined&&!Number.isFinite(p.yaw))||
      p.widthM<=0||p.depthM<=0||p.widthM>250||p.depthM>250)throw Error('Ongeldig botsingsvolume');
    const [x,,z]=projectSiena(s.anchor);ids.add(s.id);
    return {...s,parts,x,z,ring};
  });
}

// Each solid part must fit its mapped footprint and clear the road and other
// owners. Separate parts allow an actual gate opening to remain free.
export function planStradeModelSite(site,{ground,roadDistance,roadClearance,index,land}){
  const reject=reason=>({ok:false,reason});
  const base=ground(site.x,site.z);
  if(!Number.isFinite(base))return reject('ground unavailable');
  const frame={x:site.x,z:site.z,yaw:site.yaw},parts=[];
  for(const p of site.parts){
    const center=localPoint(frame,p.x,p.z);
    const box={...center,yaw:site.yaw+(p.yaw??0),width:p.widthM,depth:p.depthM};
    if(index.conflict(box,.2))return reject('reserved');
    const nx=Math.max(2,Math.ceil(p.widthM)),nz=Math.max(2,Math.ceil(p.depthM));
    if(nx*nz>25000)return reject('part too large');
    for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
      const q=localPoint(box,(i/nx-.5)*box.width,(j/nz-.5)*box.depth);
      if(!inside(q.x,q.z,site.ring))return reject('outside footprint');
      const cover=land?.at(q.x,q.z);
      if(cover?.kind==='water'||(cover?.kind==='building'&&cover.id!==site.footprintId))
        return reject('mapped obstacle');
      if(['olive','vine'].includes(site.spec?.kind)){
        if(!site.parcelId||cover?.id!==site.parcelId||cover.kind!==(site.spec.kind==='olive'?'orchard':'vineyard'))
          return reject('parcel unavailable');
      }
      const h=ground(q.x,q.z),d=roadClearance?roadClearance(q.x,q.z):roadDistance(q.x,q.z)-6;
      if(!Number.isFinite(h)||Math.abs(h-base)>1.2)return reject('ground relief');
      if(!Number.isFinite(d)||d<1)return reject('road clearance');
    }
    parts.push(box);
  }
  for(const part of parts)index.reserve({...part,objectId:site.id});
  return {ok:true,site:{...site,y:base+site.baseOffsetM,localParts:site.parts,parts}};
}

// GLB files are read from the selected local folder. Disallow external model
// resources so a preview cannot issue unexpected network requests.
export function validateStradeGlb(bytes){
  const v=new DataView(bytes);
  if(v.byteLength<20||v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||
    v.getUint32(8,true)!==v.byteLength||v.getUint32(16,true)!==0x4e4f534a)throw Error('Ongeldig GLB-bestand');
  const n=v.getUint32(12,true);
  if(20+n>v.byteLength)throw Error('Ongeldig GLB-JSON');
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,n)).trim());
  if([...json.buffers??[],...json.images??[]].some(v=>v.uri&&!v.uri.startsWith('data:')))
    throw Error('GLB verwijst naar externe bestanden');
  return bytes;
}

export function createStradeModelStream(T,scene,readModel,loadGltf,{loadKit,loadSiena,ground}={}){
  const active=new Map();let disposed=false;
  function release(object){
    if(!object)return;
    object.removeFromParent();const resources=new Set();
    object.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){
        resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);
      }
    });
    for(const r of resources)r.dispose?.();
  }
  function update(sites,position){
    if(disposed||!position)return;
    const distance=s=>Math.hypot(s.x-position.x,s.z-position.z);
    const wanted=new Map([...sites].filter(s=>distance(s)<300).sort((a,b)=>distance(a)-distance(b))
      .slice(0,24).map(s=>[s.id,{site:s,file:s.spec?(distance(s)>100?'native-far':'native-near'):
        s.farFile&&distance(s)>100?s.farFile:s.file}]));
    for(const [id,a] of active)if(!wanted.has(id)||wanted.get(id).file!==a.file){
      a.cancelled=true;if(a.kit){a.object?.removeFromParent();a.kit.dispose();}else release(a.object);active.delete(id);
    }
    for(const [id,{site,file}] of wanted)if(!active.has(id)){
      const a={file,cancelled:false,object:null};active.set(id,a);
      void (async()=>{
        let object;
        if(site.spec?.kind==='campo'){
          if(!loadSiena)throw Error('Siena-studie ontbreekt');
          const mod=await loadSiena();if(a.cancelled||disposed)return;
          const study=mod.createSienaCampoStudy(T,file==='native-far'?'far':'near');
          a.kit={dispose:()=>study.dispose()};object=study.group;
        }else if(site.spec){
          if(!loadKit||typeof ground!=='function')throw Error('Gedeelde Strade-bibliotheek ontbreekt');
          const mod=await loadKit();if(a.cancelled||disposed)return;
          a.kit=mod.createStradeKit();
          try{object=a.kit.make(nativeStradeSpec(site,ground),file==='native-far'?'far':'near');}
          catch(error){a.kit.dispose();a.kit=null;throw error;}
        }else{
          const bytes=validateStradeGlb(await readModel(file));
          if(a.cancelled||disposed)return;
          const gltf=await loadGltf(bytes);object=gltf.scene;
        }
        if(a.cancelled||disposed){if(a.kit)a.kit.dispose();else release(object);return;}
        const bounds=new T.Box3().setFromObject(object),size=bounds.getSize(new T.Vector3());
        const maxRadius=Math.max(...(site.localParts??site.parts).map(p=>Math.hypot(p.x,p.z)+Math.hypot(p.widthM,p.depthM)/2));
        if(bounds.isEmpty()||!Number.isFinite(size.y)||size.y>site.heightM+.5||
          Math.max(Math.abs(bounds.min.x),Math.abs(bounds.max.x),Math.abs(bounds.min.z),Math.abs(bounds.max.z))>maxRadius+.5||
          bounds.min.y<(site.spec?-2:-.5)){
          if(a.kit){a.kit.dispose();a.kit=null;}else release(object);
          throw Error('Model past niet binnen de opgegeven maten');
        }
        object.position.set(site.x,site.y,site.z);object.rotation.y=site.yaw;
        object.name='Strade model '+id;scene.add(object);a.object=object;
      })().catch(error=>{a.error=error.message;});
    }
  }
  return {update,stats:()=>({ready:[...active.values()].filter(a=>a.object).length,
    errors:[...active.values()].filter(a=>a.error).map(a=>a.error)}),
    dispose(){disposed=true;for(const a of active.values()){a.cancelled=true;
      if(a.kit){a.object?.removeFromParent();a.kit.dispose();}else release(a.object);
    }active.clear();}};
}
