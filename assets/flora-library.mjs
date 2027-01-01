export const treeNames=['spruce','pine','larch','fir','cedar','cypress','oak','birch','poplar','willow','beech','maple','alder','ash','chestnut','plane'];
// The measured library spruce/fir have low natural branches. A roadside
// presentation can opt into mature conifers whose visible bole matches the
// established distant pine proxy; deep forest trees retain their species.
export const MATURE_CONIFER_ROADSIDE_METERS=45;
export function matureRoadsideConifer(species,seed,roadDistance){
  if(!Number.isFinite(roadDistance)||roadDistance<0||roadDistance>MATURE_CONIFER_ROADSIDE_METERS||![0,3].includes(species))return species;
  const pool=[1,2,4]; // pine, larch, cedar; existing shared meshes
  const h=Math.imul(seed^0x9e3779b9,0x85ebca6b);return pool[((h^(h>>>16))>>>0)%pool.length];
}
export const shrubNames=['hawthorn','juniper','hazel','elder','broom','dogwood','blackthorn','rhododendron','dwarf-pine'];
export const grassNames=['fescue','ryegrass','marram','tufted-hairgrass','cocksfoot'];

const families={
  pine:[0,1,2,3,4],alpine:[0,2,3],coastal:[1,4],urban:[15,14,11,8],
  forest:[6,7,10,12,13],wet:[8,9,12],broad:[6,7,8,9,10,11,12,13,14,15]
};
export function treeSpecies(kind,seed,biome='',region='',type=''){
  if(kind==='cypress')return 5;
  if(type==='pollard')return 9;
  const exact=treeNames.indexOf(type);
  if(exact>=0)return exact;
  const place=(biome+' '+region).toLowerCase();
  const pool=kind==='pine'
    ? /alpine|sella|stelvio|mountain/.test(place)?families.alpine:/coast|tuscan/.test(place)?families.coastal:families.pine
    : /urban|leuven/.test(place)?families.urban:/river|wet|canal/.test(place)?families.wet:/forest/.test(place)?families.forest:families.broad;
  return pool[seed%pool.length];
}

// Blender exports pairs of quad streams. Positions are signed millimetres, followed by RGB.
export function floraLibrary(T,bytes,count=16){
  const view=new DataView(bytes),offsets=[];
  let p=0;
  for(let i=0;i<count*2;i++){
    const quads=view.getUint32(p,true);
    offsets.push([p+4,quads]);
    p+=4+quads*36;
  }
  if(p!==bytes.byteLength)throw Error('Incomplete flora pack');
  function geometry(id){
    const [start,n]=offsets[id],pos=new Float32Array(n*12),color=new Float32Array(n*12),uv=new Float32Array(n*8),indices=new Uint16Array(n*6);
    if(n>16383)throw Error('Oversized flora geometry');
    for(let i=0;i<n*4;i++){
      const j=start+i*9;
      for(let k=0;k<3;k++){
        pos[i*3+k]=view.getInt16(j+k*2,true)*.001;
        color[i*3+k]=view.getUint8(j+6+k)/(id%2?124:168);
      }
      uv[2*i]=(i%4===1||i%4===2)?1:0;
      uv[2*i+1]=i%4>1?1:0;
      if(i%4===0)indices.set([i,i+1,i+2,i,i+2,i+3],i/4*6);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(pos,3));
    g.setAttribute('color',new T.BufferAttribute(color,3));
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
    g.setIndex(new T.BufferAttribute(indices,1));
    g.computeVertexNormals();
    g.computeBoundingBox();
    return g;
  }
  return index=>{
    const trunk=geometry(index*2),crown=geometry(index*2+1);
    const box=crown.boundingBox.clone().union(trunk.boundingBox);
    const width=2*Math.max(box.max.x,box.max.z,-box.min.x,-box.min.z);
    const height=box.max.y;
    return {trunk,crown,width,height,triangles:(trunk.index.count+crown.index.count)/3};
  };
}
