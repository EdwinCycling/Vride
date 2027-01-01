import {floraLibrary,treeNames,shrubNames,grassNames} from '../flora-library.mjs';
import {landNoise} from './terrain-style.mjs';

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));

// Tree rows use angle before optional depth. Plant rows use depth before angle.
export function treeRowToPlantRow([x,y,z,width,height,angle,depth=width]){
  return [x,y,z,width,height,depth,angle];
}
const hash=(x,z)=>{
  let n=Math.imul(Math.round(x*37),0x632be5ab)^Math.imul(Math.round(z*41),0x85157af5);
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
};

// Species occur in patches, with a small amount of variation within each stand.
// These are habitat-based choices, not a survey of individual trees.
export function ventouxTreeSpecies(group,x,z,y){
  const wet=.70*landNoise(x/125+7,z/125-12)+.30*landNoise(x/35-8,z/35+3);
  const local=hash(x,z);
  if(group==='cedar')return wet>.79&&y>920?'fir':'cedar';
  if(group==='aleppo')return 'pine';
  if(group==='pine')return wet>.62?'fir':wet<.26?'pine':'spruce';
  // Mixed stands follow moisture and exposure over tens of metres. A
  // minority of pioneer trees occupies the edges of these stands.
  const edge=landNoise(x/46-14,z/46+21),stand=landNoise(x/240+19,z/240-8);
  if(group==='beech')return wet>.66&&local>.42?'maple':edge<.29&&local>.66?'ash':'beech';
  if(group==='oak')return wet>.69&&local>.50?'ash':stand>.64&&y<950&&local>.55?'chestnut':
    edge<.26&&local>.66?'birch':'oak';
  if(group==='sapling')return wet>.57?'beech':edge<.34?'birch':'oak';
  return wet>.72?'ash':wet>.56?'maple':edge<.27&&local>.52?'birch':'oak';
}

export function ventouxUnderstorySpecies(x,z,y,habitat){
  const wet=.65*landNoise(x/27+3,z/27-8)+.35*landNoise(x/9-6,z/9+14);
  const v=hash(x,z);
  if(y>1450||habitat==='scrub')return wet<.48?'broom':v<.68?'juniper':'hawthorn';
  if(wet>.68)return v<.55?'hazel':'dogwood';
  if(wet<.32)return v<.6?'broom':'juniper';
  return v<.42?'hawthorn':v<.75?'blackthorn':'dogwood';
}

// Flora packs contain individual textured leaf quads. Retain a deterministic
// subset for distant crowns, enlarging each spray slightly to keep coverage.
// The full original model is still used by the near-tree layer.
export function reduceFloraCrown(T,source,keep,spread,variant=0){
  const pos=source.getAttribute('position'),uv=source.getAttribute('uv'),
    col=source.getAttribute('color'),normal=source.getAttribute('normal');
  if(pos.count%4||!uv||!col||!normal)throw Error('Ongeldige flora-kroon');
  const p=[],u=[],c=[],n=[],ix=[];
  for(let q=0;q<pos.count/4;q++){
    let h=Math.imul(q+1+variant*7919,0x45d9f3b);h=Math.imul(h^(h>>>16),0x45d9f3b);
    if(((h^(h>>>16))>>>0)/4294967296>keep)continue;
    const first=q*4,centre=[0,0,0];
    for(let j=0;j<4;j++)for(let k=0;k<3;k++)centre[k]+=pos.array[(first+j)*3+k]*.25;
    const start=p.length/3;
    for(let j=0;j<4;j++){
      const i=first+j;
      for(let k=0;k<3;k++){
        p.push(centre[k]+(pos.array[i*3+k]-centre[k])*spread);
        c.push(col.array[i*3+k]);n.push(normal.array[i*3+k]);
      }
      u.push(uv.getX(i),uv.getY(i));
    }
    ix.push(start,start+1,start+2,start,start+2,start+3);
  }
  const g=new T.BufferGeometry();
  for(const [key,a,size] of [['position',p,3],['uv',u,2],['color',c,3],['normal',n,3]])
    g.setAttribute(key,new T.Float32BufferAttribute(a,size));
  g.setIndex(ix);g.computeBoundingBox();g.computeBoundingSphere();return g;
}

// The distant trunk is a tapered stem and irregular forks rather than the
// thousands of bark faces in the near model.
function distantStem(T,height,width,pine,shrub=false){
  const p=[],c=[],ix=[],V=(x,y,z)=>new T.Vector3(x,y,z),up=V(0,1,0);
  function tube(a,b,r,s,sides){
    const dir=b.clone().sub(a).normalize(),u=new T.Vector3().crossVectors(dir,Math.abs(dir.y)>.9?V(1,0,0):up).normalize(),
      v=new T.Vector3().crossVectors(dir,u).normalize(),start=p.length/3;
    for(let j=0;j<2;j++)for(let k=0;k<sides;k++){
      const t=k*2*Math.PI/sides,point=(j?b:a).clone().addScaledVector(u,Math.cos(t)*(j?s:r))
        .addScaledVector(v,Math.sin(t)*(j?s:r));
      p.push(point.x,point.y,point.z);c.push(.20,.135,.083);
    }
    for(let k=0;k<sides;k++){
      const a=start+k,b=start+(k+1)%sides;ix.push(a,b,a+sides,b,b+sides,a+sides);
    }
  }
  const top=V(width*.035,height*(shrub?.48:.84),0);
  tube(V(0,-.16,0),top,height*(shrub?.026:.023),height*.006,6);
  for(let i=0;i<(shrub?6:4);i++){
    const a=i*2.39996+.3,y=height*(shrub?.10+i*.055:pine?.40+i*.095:.36+i*.092);
    tube(V(0,y,0),V(Math.cos(a)*width*(pine?.12:.16),y+height*.18,Math.sin(a)*width*(pine?.12:.16)),
      height*.009,height*.003,4);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);g.computeVertexNormals();return g;
}

export function createVentouxFlora(T,base){
  let trees=null,under=null,materials=null,disposed=false;
  const models=new Map(),owned=new Set(),textures=new Set(),loader=new T.TextureLoader();
  const own=x=>(owned.add(x),x);
  const url=p=>new URL('../'+p,base).href;
  const pack=async(name,count)=>{
    const r=await fetch(url(name));if(!r.ok)throw Error('Flora ontbreekt: '+name);
    return floraLibrary(T,await r.arrayBuffer(),count);
  };
  const texture=async(name)=>{
    const t=await loader.loadAsync(url(name));textures.add(t);
    t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
  };
  const ready=Promise.all([pack('flora-trees.bin',16),pack('flora-understory.bin',14),
    texture('near-tree-pine-spray.png'),texture('near-tree-broadleaf-spray.png'),texture('verge-bark.jpg')])
    .then(([treePack,underPack,pine,broad,bark])=>{
      if(disposed){for(const t of textures)t.dispose();return false;}
      trees=treePack;under=underPack;
      bark.wrapS=bark.wrapT=T.RepeatWrapping;
      const leaf=map=>own(new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,
        alphaTest:.34,alphaToCoverage:true,roughness:.97,
        emissive:0xc2d198,emissiveMap:map,emissiveIntensity:.25}));
      materials={
        wood:own(new T.MeshStandardMaterial({map:bark,vertexColors:true,roughness:1})),
        distantWood:own(new T.MeshStandardMaterial({vertexColors:true,roughness:1})),
        pine:leaf(pine),broad:leaf(broad),
        grass:own(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1}))
      };return true;
    }).catch(error=>{console.warn('Ventoux flora terugval:',error);return false;});
  function model(name,level='mid',plant=false,variant=0){
    if(!materials)return null;
    const key=(plant?'plant:':'tree:')+name+':'+level+':'+variant;
    if(models.has(key))return models.get(key);
    const names=plant?[...shrubNames,...grassNames]:treeNames,index=names.indexOf(name);
    if(index<0)throw Error('Onbekende Ventoux plant '+name);
    const raw=(plant?under:trees)(index),grass=plant&&index>=shrubNames.length,pine=plant?[1,8].includes(index):index<6;
    let trunk,crown;
    if(grass){
      trunk=raw.trunk;crown=raw.crown;
    }else{
      // Distant models share the botanical silhouettes, using fewer and larger
      // leaf sprays. Close trees switch to the full library in the rider LOD.
      trunk=distantStem(T,raw.height,raw.width,pine,plant);
      crown=reduceFloraCrown(T,raw.crown,plant?(level==='far'?.12:.27):
        level==='distant'?.012:level==='far'?.045:.16,
        plant?(level==='far'?1.9:1.5):level==='distant'?3.5:level==='far'?2.4:1.9,variant);
      raw.trunk.dispose();raw.crown.dispose();
    }
    own(trunk);own(crown);
    const result={trunk,crown,width:raw.width,height:raw.height,
      trunkMaterial:grass?materials.wood:materials.distantWood,
      crownMaterial:grass?materials.grass:pine?materials.pine:materials.broad};
    models.set(key,result);return result;
  }
  return {ready,get available(){return !!materials;},model,
    dispose(){disposed=true;for(const x of owned)x.dispose();for(const t of textures)t.dispose();models.clear();}};
}
