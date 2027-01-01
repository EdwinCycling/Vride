// Smooth, finite-width joins between the surveyed corridor and its background.
// The strip is only shown at a boundary whose adjacent survey tile is absent.
export const TRANSITION_METERS=90;
export function transitionHeight(a,b,sa,sb,t){
  const delta=b-a;
  const limit=s=>delta===0||s*delta<=0?0:Math.sign(delta)*Math.min(Math.abs(s),3*Math.abs(delta));
  const m=limit(sa),n=limit(sb),t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*a+(t3-2*t2+t)*m+(-2*t3+3*t2)*b+(t3-t2)*n;
}
export function makeTerrainTransition(T,edge,out,surface,material,adjust){
  if(!edge.length)return null;
  const [ox,oz]=out,W=TRANSITION_METERS,rows=5;
  const ends=edge.map(p=>surface(p.x+ox*W,p.z+oz*W));
  if(ends.some(p=>!p))return null;
  const pos=[],col=[],rock=[],grass=[],indices=[],endsNormals=[];
  const normal=(dx,dz)=>{const l=Math.hypot(dx,1,dz);return [-dx/l,1/l,-dz/l];};
  for(let i=0;i<edge.length;i++){
    const a=edge[i],b=ends[i],endNormal=normal(b.dx,b.dz);
    const slopeA=-(a.normal[0]*ox+a.normal[2]*oz)/Math.max(.15,a.normal[1])*W;
    const slopeB=(b.dx*ox+b.dz*oz)*W;
    for(let j=0;j<rows;j++){
      const t=j/(rows-1),u=t*t*(3-2*t),x=a.x+ox*W*t,z=a.z+oz*W*t;
      let y=transitionHeight(a.y,b.height-.08,slopeA,slopeB,t);
      if(adjust&&j>0&&j<rows-1)y=adjust(x,z,y);
      pos.push(x,y,z);
      col.push(...a.color.map((v,k)=>v+(b.color[k]-v)*u));
      rock.push(a.rock+(b.rock-a.rock)*u);grass.push(a.grass+(b.grass-a.grass)*u);
    }
    endsNormals.push([a.normal,endNormal]);
  }
  const tx=edge[1].x-edge[0].x,tz=edge[1].z-edge[0].z,forward=tz*ox-tx*oz>0;
  for(let i=0;i<edge.length-1;i++)for(let j=0;j<rows-1;j++){
    const a=i*rows+j,b=a+rows,c=a+1,d=b+1;
    if(forward)indices.push(a,b,c,b,d,c);else indices.push(a,c,b,b,c,d);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setAttribute('terrainRock',new T.Float32BufferAttribute(rock,1));
  g.setAttribute('terrainGrass',new T.Float32BufferAttribute(grass,1));
  g.setIndex(indices);g.computeVertexNormals();
  const n=g.attributes.normal;
  endsNormals.forEach(([a,b],i)=>{
    n.setXYZ(i*rows,...a);n.setXYZ(i*rows+rows-1,...b);
  });
  // Transition strips are visual ground between surveyed and background tiles.
  // The actual placement ground provider only accepts resident survey tiles.
  const mesh=new T.Mesh(g,material);mesh.userData.placementGround=true;return mesh;
}
