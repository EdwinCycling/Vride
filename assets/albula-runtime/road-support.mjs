import {triangleHeight} from '../ventoux-runtime/terrain-style.mjs';

// A source-measured valley road wedge at km 11.0. Keep the surveyed data,
// centreline, grade and rail earthworks untouched. Only these two native
// survey tiles and the measured road corridor are eligible for replacement.
const tiles=new Set(['2772_1171','2773_1171']), sharedX=-7000;
const seamMin=-3340,seamMax=-3220,reach=5.2;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const along=z=>smooth((z+3740)/30)*smooth((-3180-z)/30);

export function retessellateAlbulaRoadSupport({tileId,origin,stride,gridStep,M,heights,positions,colors,rockWeights,grassWeights,visibleIndices,railMask,nearest,roadGroundWeight,railEarthworks,x0,z0}){
  if(!tiles.has(tileId)||origin[0]!==2780000||origin[1]!==1167000||gridStep!==5||![1,2,4].includes(stride)||M!==200/stride+1||heights.length!==201*201||z0!==-4000||x0!==(tileId==='2772_1171'?-8000:-7000)||positions.length!==M*M*3||colors.length!==positions.length||rockWeights.length!==M*M||grassWeights.length!==M*M||railMask.length!==(M-1)*(M-1))return null;
  const spacing=gridStep*stride,n=spacing,side=tileId==='2772_1171'?'east':'west',col=side==='east'?M-1:0,seamCell=side==='east'?M-2:0;
  const interp=(array,dim,ch,i,j,u,v)=>{const a=j*M+i;return triangleHeight(array[a*dim+ch],array[(a+1)*dim+ch],array[(a+M)*dim+ch],array[(a+M+1)*dim+ch],u,v);};
  const cutHeight=(old,nr,x,z)=>{
    const w=nr.edgeId==='albula-road-2'?(1-smooth((nr.distance-3.8)/(reach-3.8)))*along(z)*smooth((railEarthworks.nearest(x,z).distance-18)/6):0;
    const target=nr.height-.08-.16*smooth((nr.distance-3.1)/.7);
    return Math.min(old,old+(target-old)*w);
  };
  function needsCut(i,j,u0=0,v0=0,size=n){
    for(let v=v0;v<=v0+size;v++)for(let u=u0;u<=u0+size;u++){
      const x=x0+i*spacing+u,z=z0+j*spacing+v,nr=nearest(x,z),old=interp(positions,3,1,i,j,u/n,v/n);
      if(old-cutHeight(old,nr,x,z)>1e-6)return true;
    }
    return false;
  }
  const cells=new Set(),cellKey=(i,j)=>j*(M-1)+i,hasCell=(i,j)=>i>=0&&i<M-1&&j>=0&&j<M-1&&cells.has(cellKey(i,j));
  for(let j=0;j<M-1;j++)for(let i=0;i<M-1;i++){
    const x=x0+(i+.5)*spacing,z=z0+(j+.5)*spacing,nr=nearest(x,z),radius=spacing*Math.SQRT1_2;
    const shared=i===seamCell&&z-spacing/2>=seamMin&&z+spacing/2<=seamMax;
    const relevant=nr.edgeId==='albula-road-2'&&nr.distance<=reach+radius&&z+radius>=-3740&&z-radius<=-3180;
    if(!shared&&(!relevant||!needsCut(i,j)))continue;
    // Fail closed rather than carve a railway or supersede any rail cell.
    if(railMask[cellKey(i,j)]||railEarthworks.coversCell(x,z,spacing))return null;
    cells.add(cellKey(i,j));
  }
  if(!cells.size)return null;
  // Coarse terrain cells need not all become metre-resolution triangles.
  // Start with exact 5 m subdivisions of the original planes, and refine only
  // the affected subcells (plus the shared, canonical border interval).
  const microSize=5,microCells=new Set(),microKey=(I,J)=>J/5*201+I/5;
  const isFine=(I,J)=>I>=0&&I<1000&&J>=0&&J<1000&&microCells.has(microKey(I,J));
  for(let j=0;j<M-1;j++)for(let i=0;i<M-1;i++)if(hasCell(i,j))for(let v=0;v<n;v+=microSize)for(let u=0;u<n;u+=microSize){
    const I=i*n+u,J=j*n+v,z=z0+J;
    const shared=(side==='east'?I+microSize===1000:I===0)&&z>=seamMin&&z+microSize<=seamMax;
    if(shared||needsCut(i,j,u,v,microSize))microCells.add(microKey(I,J));
  }
  const pos=Array.from(positions),rgb=Array.from(colors),rock=Array.from(rockWeights),grass=Array.from(grassWeights),indices=[],vertexIds=new Map(),borderVertices=[];

  const canonicalEdge=z=>{
    const q=(z-z0)/gridStep,j=Math.min(199,Math.max(0,Math.floor(q))),t=q-j,c=side==='east'?200:0;
    const point=j=>{const y=heights[j*201+c]/10,nr=nearest(sharedX,z0+j*gridStep),w=roadGroundWeight(sharedX,z0+j*gridStep,nr.distance);return Math.fround(y+(nr.height-.18-y)*w);};
    const a=point(j),b=point(j+1);return a+(b-a)*t;
  };
  const fineKey=(I,J)=>J*(1001)+I;
  function vertex(i,j,u,v){
    const I=i*n+u,J=j*n+v,key=fineKey(I,J);if(vertexIds.has(key))return vertexIds.get(key);
    const fx=u/n,fz=v/n,x=x0+I,z=z0+J,nr=nearest(x,z);
    const base=interp(positions,3,1,i,j,fx,fz),shared=x===sharedX&&z>=seamMin&&z<=seamMax;
    const old=shared?canonicalEdge(z):base;
    const y=cutHeight(old,nr,x,z);
    const id=pos.length/3;pos.push(x,y,z);vertexIds.set(key,id);
    for(let c=0;c<3;c++)rgb.push(interp(colors,3,c,i,j,fx,fz));
    rock.push(interp(rockWeights,1,0,i,j,fx,fz));grass.push(interp(grassWeights,1,0,i,j,fx,fz));
    // Only at fine/coarse perimeter vertices where no correction is needed.
    // Match old interpolated normals there, avoiding an artificial shading line.
    const adjacent=[];
    if(I%microSize===0||J%microSize===0)for(const dI of [-.01,.01])for(const dJ of [-.01,.01])adjacent.push(isFine(Math.floor((I+dI)/microSize)*microSize,Math.floor((J+dJ)/microSize)*microSize));
    const microBoundary=adjacent.includes(true)&&adjacent.includes(false);
    if(!shared&&(microBoundary||(u===0&&!hasCell(i-1,j))||(u===n&&!hasCell(i+1,j))||(v===0&&!hasCell(i,j-1))||(v===n&&!hasCell(i,j+1)))){
      if(Math.abs(y-base)>1e-5)throw new Error('Albula road-support perimeter cut would open terrain');
      borderVertices.push({id,i,j,fx,fz});
    }
    return id;
  }
  let cursor=0;
  for(let j=0;j<M-1;j++)for(let i=0;i<M-1;i++){
    if(railMask[cellKey(i,j)])continue;
    const k=j*M+i,regular=[k,k+M,k+1,k+1,k+M,k+M+1];
    if(!regular.every((v,n)=>visibleIndices[cursor+n]===v))return null;cursor+=6;
    if(!hasCell(i,j)){indices.push(...regular);continue;}
    for(let mv=0;mv<n;mv+=microSize)for(let mu=0;mu<n;mu+=microSize){
      const step=isFine(i*n+mu,j*n+mv)?1:microSize;
      for(let v=mv;v<mv+microSize;v+=step)for(let u=mu;u<mu+microSize;u+=step){
        const a=vertex(i,j,u,v),b=vertex(i,j,u+step,v),c=vertex(i,j,u,v+step),d=vertex(i,j,u+step,v+step);indices.push(a,c,b,b,c,d);
      }
    }
  }
  if(cursor!==visibleIndices.length)return null;
  const p=new Float32Array(pos),heightAtCell=(i,j,fx,fz)=>{
    if(!hasCell(i,j))return null;
    const u=clamp(fx*n,0,n),v=clamp(fz*n,0,n),mu=Math.min(n-microSize,Math.floor(u/microSize)*microSize),mv=Math.min(n-microSize,Math.floor(v/microSize)*microSize);
    const step=isFine(i*n+mu,j*n+mv)?1:microSize,a=Math.min(n-step,Math.floor(u/step)*step),b=Math.min(n-step,Math.floor(v/step)*step);
    const at=(s,t)=>p[3*vertexIds.get(fineKey(i*n+s,j*n+t))+1];
    return triangleHeight(at(a,b),at(a+step,b),at(a,b+step),at(a+step,b+step),(u-a)/step,(v-b)/step);
  };
  // The adjacent source tile sees these same, source-derived 1 m heights.
  // Keep the transition-strip owner consistent when that tile is not resident.
  const edgeIndices=[];for(let j=0;j<M-1;j++){
    if(hasCell(seamCell,j)){for(let v=0;v<n;v++){const id=vertexIds.get(fineKey(side==='east'?1000:0,j*n+v));if(id!==undefined)edgeIndices.push(id);}}
    else edgeIndices.push(j*M+col);
  }
  edgeIndices.push((M-1)*M+col);
  return {positions:p,colors:new Float32Array(rgb),rock:new Float32Array(rock),grass:new Float32Array(grass),indices,hasCell,heightAtCell,side,edgeIndices,borderVertices,addedTriangles:(indices.length-visibleIndices.length)/3};
}
