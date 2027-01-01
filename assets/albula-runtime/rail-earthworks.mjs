import {triangleHeight} from '../ventoux-runtime/terrain-style.mjs';

// The surveyed terrain is coarser than a metre-gauge track. Refine only the
// cells near surface track so the bed can meet the sleepers without cutting
// through the rails. Tunnels retain the terrain above them.
const REACH=16, BED_HALF_WIDTH=1.35, FLAT_HALF_WIDTH=4.3;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>t*t*(3-2*t);
export function createRailEarthworks(segments){
  const grid=new Map(),cell=32,search=REACH+Math.SQRT2*10;
  const key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  for(const segment of segments||[]){
    if(segment.tunnel)continue;
    let previous=null;
    for(let i=1;i<segment.points.length;i++){
      const a=segment.points[i-1],b=segment.points[i],dx=b[0]-a[0],dz=b[1]-a[1];
      const length2=dx*dx+dz*dz;
      if(length2<.0001)continue;
      const s={a,b,dx,dz,length2,bridge:!!segment.bridge,previous,next:null};
      if(previous)previous.next=s;
      previous=s;
      for(let x=Math.floor((Math.min(a[0],b[0])-search)/cell);x<=Math.floor((Math.max(a[0],b[0])+search)/cell);x++)
        for(let z=Math.floor((Math.min(a[1],b[1])-search)/cell);z<=Math.floor((Math.max(a[1],b[1])+search)/cell);z++){
          const k=x+','+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s);
        }
    }
  }
  function nearest(x,z){
    let best=Infinity,height=0,bridge=false;
    for(const s of grid.get(key(x,z))||[]){
      const t=clamp(((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/s.length2,0,1);
      const d=(x-s.a[0]-t*s.dx)**2+(z-s.a[1]-t*s.dz)**2;
      if(d<best){best=d;height=s.a[2]+t*(s.b[2]-s.a[2]);bridge=s.bridge;}
    }
    return {distance:Math.sqrt(best),height,bridge};
  }
  function coversCell(x,z,size){
    return nearest(x,z).distance<=REACH+size*Math.SQRT1_2;
  }
  function heightAt(x,z,ground){
    const p=nearest(x,z);
    if(p.distance>=REACH)return ground;
    // The top of the ballast is 3 cm below the rail datum. Its bottom sits
    // slightly inside the ground. A bridge needs a cut at most, never fill.
    const bed=p.height-.19;
    const weight=(distance,level)=>{
      const reach=clamp(5+1.5*Math.abs(ground-level),5,REACH);
      return 1-smooth(clamp((distance-FLAT_HALF_WIDTH)/(reach-FLAT_HALF_WIDTH),0,1));
    };
    let result=p.bridge&&ground<=bed?ground:ground+(bed-ground)*weight(p.distance,bed);
    // At a spiral or crossing two tracks can have almost identical map
    // coordinates but different elevations. Keep the terrain below both.
    for(const s of grid.get(key(x,z))||[]){
      const t=clamp(((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/s.length2,0,1);
      const px=s.a[0]+t*s.dx,pz=s.a[1]+t*s.dz,distance=Math.hypot(x-px,z-pz);
      if(distance>=REACH)continue;
      if(t===0&&s.previous){
        const q=s.previous;
        if(((x-q.a[0])*q.dx+(z-q.a[1])*q.dz)/q.length2<1)continue;
      }
      if(t===1&&s.next){
        const q=s.next;
        if(((x-q.a[0])*q.dx+(z-q.a[1])*q.dz)/q.length2>0)continue;
      }
      const level=s.a[2]+t*(s.b[2]-s.a[2])-.19;
      if(level<ground)result=Math.min(result,ground+(level-ground)*weight(distance,level));
    }
    return result;
  }
  return {coversCell,heightAt,nearest};
}

// Build a fine patch only in marked cells. Vertices on the outside boundary
// interpolate the original triangles, so the surrounding terrain remains joined.
export function createRailTerrainPatch({earthworks,positions,colors,rockWeights,grassWeights,
    M,x0,z0,spacing,cells}){
  if(!cells.length)return null;
  const n=spacing>10?10:5, width=(M-1)*n+1;
  const p=[],c=[],r=[],g=[],indices=[],vertices=new Map();
  const component=(array,stride,channel,i,j,u,v)=>{
    const a=j*M+i;
    return triangleHeight(array[a*stride+channel],array[(a+1)*stride+channel],
      array[(a+M)*stride+channel],array[(a+M+1)*stride+channel],u,v);
  };
  function vertex(i,j,u,v){
    const fi=i*n+u,fj=j*n+v,k=fj*width+fi;
    if(vertices.has(k))return vertices.get(k);
    const fx=u/n,fz=v/n,x=x0+fi*spacing/n,z=z0+fj*spacing/n;
    const base=component(positions,3,1,i,j,fx,fz),index=p.length/3;
    p.push(x,earthworks.heightAt(x,z,base),z);
    for(let ch=0;ch<3;ch++)c.push(component(colors,3,ch,i,j,fx,fz));
    r.push(component(rockWeights,1,0,i,j,fx,fz));
    g.push(component(grassWeights,1,0,i,j,fx,fz));
    vertices.set(k,index);return index;
  }
  for(const [i,j] of cells){
    for(let v=0;v<=n;v++)for(let u=0;u<=n;u++){
      const a=vertex(i,j,u,v);
      if(u<n&&v<n){
        const b=vertex(i,j,u+1,v),d=vertex(i,j,u,v+1),e=vertex(i,j,u+1,v+1);
        indices.push(a,d,b,b,d,e);
      }
    }
  }
  function heightAtCell(i,j,fx,fz){
    const u=clamp(fx*n,0,n),v=clamp(fz*n,0,n);
    const ui=Math.min(n-1,Math.floor(u)),vi=Math.min(n-1,Math.floor(v));
    const at=(a,b)=>p[3*vertices.get((j*n+b)*width+i*n+a)+1];
    return triangleHeight(at(ui,vi),at(ui+1,vi),at(ui,vi+1),at(ui+1,vi+1),u-ui,v-vi);
  }
  return {positions:p,colors:c,rockWeights:r,grassWeights:g,indices,heightAtCell};
}
