// Small, connected beds of limestone rise out of the surveyed ground. The
// boundary is buried in the terrain; only the gently fractured interior shows.
import {landNoise} from './terrain-style.mjs';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
// Fine limestone relief follows the surveyed surface, fading out at roads and
// in mapped vegetation. The broad IGN elevation remains unchanged.
export function karstReliefAt(x,z,height,roadDistance,habitat){
  if(['forest','wood','orchard','vineyard','meadow','farmland','scrub'].includes(habitat))return 0;
  const exposure=smooth(1460,1720,height)*smooth(10.5,18,roadDistance);
  if(!exposure)return 0;
  const warp=landNoise(x/31+12,z/31-4)-.5;
  const across=(.82*x+.57*z)/8+warp*.9,along=(-.57*x+.82*z)/26;
  const ridge=1-Math.abs(2*landNoise(across,along+17)-1);
  const fracture=landNoise(x/3.7-9,z/3.7+24);
  // Continuous weathered joints separate the broad exposed beds.
  const bend=landNoise(x/53-21,z/53+8);
  const bed=landNoise((.82*x+.57*z)/13+bend*.7,(-.57*x+.82*z)/51+42);
  const joint=(1-smooth(.015,.095,Math.abs(bed-.47)))*smooth(.28,.65,fracture);
  return exposure*Math.max(.015,.07+1.05*ridge*ridge*ridge+.24*fracture+.22*bed-.28*joint);
}
function hash(x,z){
  let n=Math.imul(Math.round(x*19),0x632be5ab)^Math.imul(Math.round(z*23),0x85157af5);
  n=Math.imul(n^(n>>>16),0x7feb352d);return ((n^(n>>>15))>>>0)/4294967296;
}

export function makeKarstPatches(T,sites,{heightAt,clearAt,appearanceAt,uvAt}){
  const pos=[],col=[],rock=[],grass=[],uv=[],ortho=[],index=[];
  function vertex(x,z,y){
    const i=pos.length/3,a=appearanceAt(x,z,y),v=uvAt(x,z);
    pos.push(x,y,z);col.push(...a.color);rock.push(a.rock);grass.push(a.grass);
    ortho.push(...v);uv.push(x/32,z/32);return i;
  }
  for(const [x,z,dx,dz] of sites){
    const slope=Math.hypot(dx,dz),seed=hash(x,z);
    const theta=slope>.035?Math.atan2(dx,-dz):landNoise(x/48+12,z/48-7)*Math.PI;
    const ux=Math.cos(theta),uz=Math.sin(theta),vx=-uz,vz=ux;
    const length=4.8+seed*5.2,width=1.35+hash(z+17,x)*1.85,
      rise=.36+seed*.86,phase=hash(x-9,z+11)*Math.PI*2;
    const rings=[.20,.43,.68,.86,1],sides=18,points=[];
    for(const r of rings)for(let k=0;k<sides;k++){
      const a=k*Math.PI*2/sides,edge=1+.14*Math.sin(a*3+phase)+.10*Math.sin(a*5-phase);
      const along=Math.cos(a)*length*r*edge,
        across=Math.sin(a)*width*r*edge+.16*width*Math.sin(along*.8+phase)*r;
      points.push([x+ux*along+vx*across,z+uz*along+vz*across,r,along,across]);
    }
    if(!clearAt(x,z)||points.some(([xx,zz])=>!clearAt(xx,zz)))continue;
    const h=heightAt(x,z);
    if(!Number.isFinite(h))continue;
    const middle=vertex(x,z,h+rise*.83),base=pos.length/3;
    let valid=true;
    const heights=points.map(([xx,zz])=>heightAt(xx,zz));
    if(heights.some(y=>!Number.isFinite(y))){pos.length=middle*3;col.length=middle*3;rock.length=grass.length=middle;
      uv.length=ortho.length=middle*2;continue;}
    points.forEach(([xx,zz,r,along,across],k)=>{
      const grain=landNoise(xx/1.7+31,zz/1.7-18),
        seam=.5+.5*Math.sin(along*2.7+across*1.1+phase),
        interior=1-smooth(.20,1,r),
        y=heights[k]-.075+interior*(.075+rise*(.57+.28*grain+.15*seam));
      vertex(xx,zz,y);
    });
    for(let k=0;k<sides;k++){
      const next=(k+1)%sides;index.push(middle,base+next,base+k);
      for(let j=1;j<rings.length;j++){
        const a=base+(j-1)*sides+k,b=base+(j-1)*sides+next,c=base+j*sides+k,d=base+j*sides+next;
        index.push(a,b,c,b,d,c);
      }
    }
  }
  if(!index.length)return null;
  const g=new T.BufferGeometry();
  for(const [name,arr,size] of [['position',pos,3],['color',col,3],['terrainRock',rock,1],
    ['terrainGrass',grass,1],['uv',uv,2],['orthoUv',ortho,2]])
    g.setAttribute(name,new T.Float32BufferAttribute(arr,size));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
