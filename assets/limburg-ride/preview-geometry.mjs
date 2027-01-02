import {surfaceUV} from '../../assets/ventoux-runtime/surface-materials.mjs';

const hash=(x,z,s=0)=>{
  let a=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^Math.imul(s+1,1274126177);
  a=Math.imul(a^(a>>>13),1274126177);
  return ((a^(a>>>16))>>>0)/4294967296;
};
export const randomAt=hash;
// Winding also works for recessed outlines, where a centroid may be outside
// the solid part of a building.
export function ringWinding(ring){
  return Math.sign(ring.reduce((sum,a,i)=>{const b=ring[(i+1)%ring.length];return sum+a[0]*b[1]-b[0]*a[1];},0))||1;
}
export function edgeNormal(a,b,winding){
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)||1;
  return [winding*dz/length,-winding*dx/length];
}

export function terrainGeometry(T,tile,refined=null,bounds=[0,100,0,100]){
  const n=tile.n,step=1000/(n-1),p=[],c=[],uv=[],ix=[];
  const [i0,i1,j0,j1]=bounds,stride=i1-i0+1;
  const palette=[0x71834d,0x435d31,0x97874e,0x718d48,0x758647,0x527f89,0x587039].map(v=>new T.Color(v));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const k=j*n+i,local=(j-j0)*stride+i-i0,x=tile.x+i*step,z=-tile.north-j*step;
    const color=palette[tile.cover[k]]??palette[0],v=.88+.16*hash(Math.round(x/10),Math.round(z/10));
    p.push(x,tile.height[k]/10,z);c.push(color.r*v,color.g*v,color.b*v);uv.push(x/12,z/12);
    if(i<i1&&j<j1){const a=k,b=k+1,d=k+n,e=d+1;
      if(!refined?.hasCell(x,-z)&&tile.quality[a]&&tile.quality[b]&&tile.quality[d]&&tile.quality[e])
        ix.push(local,local+1,local+stride,local+1,local+stride+1,local+stride);}
  }
  const g=new T.BufferGeometry();
  g.setIndex(ix);g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();return g;
}

function geometry(T,p,ix,colors=null,uvKind='ground',scale=8){
  const g=new T.BufferGeometry();g.setIndex(ix);g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();surfaceUV(T,g,uvKind,scale);return g;
}

// Each cross-section follows the actual ride height or the sampled terrain.
export function ribbon(T,sections){
  const p=[],ix=[];
  for(const [a,b] of sections){
    const k=p.length/3;p.push(...a,...b);
    if(k>0)ix.push(k-2,k-1,k,k-1,k+1,k);
  }
  return geometry(T,p,ix,null,'ground',5);
}
export function mainRibbon(T,model,start,end,left,right,lift=0){
  const sections=[];
  for(let s=start;;s=Math.min(end,s+2)){
    const f=model.frameAt(s),r=[f.tz,-f.tx];
    const pt=(d)=>[f.x+r[0]*d,f.y+lift-Math.abs(d)*.008,f.z+r[1]*d];
    sections.push([pt(left),pt(right)]);if(s>=end)break;
  }
  return ribbon(T,sections);
}
export function shoulderRibbon(T,model,start,end,side,ground){
  const sections=[];
  for(let s=start;;s=Math.min(end,s+2)){
    const f=model.frameAt(s),r=[f.tz,-f.tx];
    const x=f.x+r[0]*side*4.8,z=f.z+r[1]*side*4.8,h=ground(x,z);
    sections.push([[f.x+r[0]*side*2.8,f.y-.008,f.z+r[1]*side*2.8],
      [x,Number.isFinite(h)?h+.025:f.y-.3,z]]);
    if(s>=end)break;
  }
  return ribbon(T,sections);
}

// Paved village footways are designed only beside mapped buildings and stop
// at side roads and other reserved ground.
export function villagePavements(T,model,station,buildingAt,roadDistance,obstacles,
  start=Math.max(0,Math.floor((station-600)/4)*4),end=Math.min(model.length-4,station+600)){
  const p=[],uv=[],ix=[],cp=[],ci=[];
  function quad(pos,indices,points,tex=null){
    const n=pos.length/3;for(const q of points){pos.push(...q);if(tex)tex.push(q[0]/2,q[2]/2);}
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  for(let s=start;s<end;s+=4){
    const f=model.frameAt(s+2);
    for(const side of [-1,1]){
      const rx=f.tz*side,rz=-f.tx*side,x=f.x+rx*3.65,z=f.z+rz*3.65;
      if(roadDistance(x,z,6)<.60||obstacles.conflict({x,z,width:1.15,depth:3.8,yaw:f.yaw},.05))continue;
      if(!buildingAt(x,z,24).some(b=>b.ring.some(([bx,bn])=>Math.hypot(bx-x,-bn-z)<24)))continue;
      const pt=(at,d,dy)=>{
        const q=model.frameAt(at);return [q.x+q.tz*side*d,q.y+dy,q.z-q.tx*side*d];
      };
      quad(p,ix,[pt(s,3.04,.13),pt(s+4,3.04,.13),pt(s+4,4.27,.13),pt(s,4.27,.13)],uv);
      quad(cp,ci,[pt(s,2.80,-.025),pt(s+4,2.80,-.025),pt(s+4,3.04,.13),pt(s,3.04,.13)]);
    }
  }
  function make(pos,indices,tex){
    if(!pos.length)return null;
    const g=new T.BufferGeometry();g.setIndex(indices);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    if(tex)g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
    g.computeVertexNormals();return g;
  }
  return {paving:make(p,ix,uv),curb:make(cp,ci,null)};
}
export function sideRibbon(T,points,width,ground){
  const sections=[];
  for(let i=0;i<points.length;i++){
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],p=points[i];
    const dx=b[0]-a[0],dz=a[1]-b[1],len=Math.hypot(dx,dz)||1,rx=dz/len,rz=-dx/len;
    const pt=d=>{const x=p[0]+rx*d,z=-p[1]+rz*d;return [x,ground(x,z)+.12,z];};
    const section=[pt(-width/2),pt(width/2)];
    if(section.flat().every(Number.isFinite))sections.push(section);
  }
  return sections.length>1?ribbon(T,sections):null;
}

// Wall and roof volumes retain the mapped footprints. Heights without tags are estimates.
export function buildingsGeometry(T,buildings,ground,frontAt=()=>Infinity,styles=new Map(),regional=false){
  const p=[],ix=[],colors=[],bp=[],bi=[],bc=[],rp=[],ri=[],rc=[],windows=[],doors=[],chimneys=[],gutters=[],archPanels=[];
  let brickWall=false;
  const bricks=(regional?[0xc58565,0xaf7058,0xd39b75,0xd8c8a9,0xe0d4b8,0xb28b6e,0xc0a891]:[0xa4664d,0x965843,0xb47c60,0xc0ad8e,0xd4c4a4,0x9b775e]).map(v=>new T.Color(v));
  const roofs=(regional?[0x985e45,0x805645,0x686366,0x796456,0x696b70]:[0x6a483d,0x73483a,0x564f49,0x68544a,0x545353]).map(v=>new T.Color(v));
  function face(points,color,roof=false){
    const pp=roof?rp:brickWall?bp:p,ii=roof?ri:brickWall?bi:ix,cc=roof?rc:brickWall?bc:colors;
    const k=pp.length/3;for(const q of points){pp.push(...q);cc.push(color.r,color.g,color.b);}
    for(let i=1;i<points.length-1;i++)ii.push(k,k+i,k+i+1);
  }
  for(const b of buildings){
    const style=styles.get(b.id);
    const ring=b.ring.slice(0,-1).map(([x,n])=>[x,-n]);if(ring.length<3)continue;
    const holes=(b.holes??[]).map(h=>h.slice(0,-1).map(([x,n])=>[x,-n])).filter(h=>h.length>=3);
    const rings=[ring,...holes],flat=rings.flat(),windings=rings.map(ringWinding);
    const triangles=()=>T.ShapeUtils.triangulateShape(ring.map(([x,z])=>new T.Vector2(x,z)),
      holes.map(h=>h.map(([x,z])=>new T.Vector2(x,z))));
    const heights=ring.map(([x,z])=>ground(x,z));if(!heights.every(Number.isFinite))continue;
    const base=Math.min(...heights)-.65,level=Math.max(...heights);
    const area=Math.abs(ring.reduce((sum,a,i)=>{
      const q=ring[(i+1)%ring.length];return sum+a[0]*q[1]-q[0]*a[1];
    },0))/2;
    const inferred=b.heightStatus==='afgeleid'&&!style;
    const h=Math.max(2.5,Math.min(style?.height??b.height,
      inferred&&area<25?2.45+Math.sqrt(area)*.22:Infinity));
    // A single ridge is appropriate only for a near-rectangular footprint.
    // Complex footprints get a triangulated flat roof inside the actual outline.
    const rectangular=!holes.length&&ring.length===4&&ring.every((a,i)=>{
      const b=ring[(i+1)%4],c=ring[(i+2)%4],ux=b[0]-a[0],uz=b[1]-a[1],vx=c[0]-b[0],vz=c[1]-b[1];
      return Math.abs(ux*vx+uz*vz)<.25*Math.hypot(ux,uz)*Math.hypot(vx,vz);
    });
    const color=style?new T.Color(style.wall):bricks[(Math.floor(hash(b.id,13)*bricks.length))%bricks.length];
    brickWall=!!style||['house','detached','yes','apartments'].includes(b.kind)&&hash(b.id,48)>.3;
    const roof=style?new T.Color(style.roof):roofs[Math.floor(hash(b.id,77)*roofs.length)];
    if(b.kind==='ruins'&&!style){
      brickWall=true;
      const top=ring.map(([x,z])=>level+Math.min(h,4.2)*(.6+.4*hash(b.id,Math.round(x+z))));
      for(let i=0;i<ring.length;i++){
        const j=(i+1)%ring.length,a=ring[i],q=ring[j];
        face([[a[0],base,a[1]],[q[0],base,q[1]],[q[0],top[j],q[1]],[a[0],top[i],a[1]]],color);
      }
      continue;
    }
    const commercial=!style&&['industrial','warehouse','commercial','retail','factory','silo'].includes(b.kind);
    let cx=0,cz=0;for(const [x,z] of ring){cx+=x;cz+=z;}cx/=ring.length;cz/=ring.length;
    let longest=0,dx=1,dz=0;
    for(let i=0;i<ring.length;i++){
      const a=ring[i],q=ring[(i+1)%ring.length],d=Math.hypot(q[0]-a[0],q[1]-a[1]);
      if(d>longest){longest=d;dx=(q[0]-a[0])/d;dz=(q[1]-a[1])/d;}
    }
    // Clip a pitched roof to the mapped outline, including recessed wings.
    const across=([x,z])=>-(x-cx)*dz+(z-cz)*dx;
    const cross=ring.map(across),v0=Math.min(...cross),v1=Math.max(...cross),spanV=v1-v0,mid=(v0+v1)/2;
    const pitched=!commercial&&!rectangular&&h>=4.5&&spanV>=2&&spanV<=24&&
      ['yes','house','detached','residential','apartments','semidetached_house','terrace'].includes(b.kind);
    const hip=style?.hip===true;
    const roofH=style?.flat?.18:hip?Math.min(2.5,h*.35):commercial?.22:
      rectangular||pitched?Math.min(3.2,h*.33,spanV*.35):.18;
    const eave=level+h-roofH;
    const roofY=p=>eave+roofH*Math.max(0,1-Math.abs(across(p)-mid)/(spanV/2||1));
    function clipRidge(poly,side){
      const out=[];
      for(let i=0;i<poly.length;i++){
        const a=poly[i],q=poly[(i+1)%poly.length],va=side*(across(a)-mid),vq=side*(across(q)-mid);
        if(va>=0)out.push(a);
        if((va<0)!==(vq<0)){
          const t=va/(va-vq);out.push([a[0]+t*(q[0]-a[0]),a[1]+t*(q[1]-a[1])]);
        }
      }
      return out;
    }
    let span=0;for(const [x,z] of ring)span=Math.max(span,Math.abs((x-cx)*dx+(z-cz)*dz));
    const gable=!commercial&&rectangular&&!style?.flat&&(style?.feature==='chapel'||hash(b.id,91)>.27),extent=gable?.94:.55;
    const ridge=[[-1,cx-dx*span*extent,cz-dz*span*extent],[1,cx+dx*span*extent,cz+dz*span*extent]];
    let front=0,best=Infinity;
    for(let i=0;i<ring.length;i++){
      const a=ring[i],q=ring[(i+1)%ring.length],d=frontAt((a[0]+q[0])/2,(a[1]+q[1])/2);
      const len=Math.hypot(q[0]-a[0],q[1]-a[1]);
      if(len<1.6)continue;
      if(style?.feature==='kiln'&&len<longest*.8)continue;
      if(style?.feature==='chapel'&&((a[0]-cx)*dx+(a[1]-cz)*dz)*((q[0]-cx)*dx+(q[1]-cz)*dz)<0)continue;
      if(d<best){best=d;front=i;}
    }
    if(!style?.feature&&!commercial&&rectangular&&h>4&&longest>5)chimneys.push({x:cx+dx*span*.34,y:eave+roofH+.38,z:cz+dz*span*.34,yaw:Math.atan2(dx,dz)});
    if(hip){
      // Distance to the actual outline creates ridges along each wing and leaves the courtyard open.
      const roofAt=([x,z])=>{
        let d=Infinity;
        for(const boundary of rings)for(let i=0;i<boundary.length;i++){
          const a=boundary[i],q=boundary[(i+1)%boundary.length],dx=q[0]-a[0],dz=q[1]-a[1];
          const u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
          d=Math.min(d,Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz));
        }
        return [x,eave+Math.min(roofH,d*.72),z];
      };
      const subdivide=(a,b,c,depth=0)=>{
        const dist=(u,v)=>Math.hypot(u[0]-v[0],u[1]-v[1]);
        const sides=[dist(a,b),dist(b,c),dist(c,a)],longest=Math.max(...sides);
        if(longest<1.3||depth>=14){face([a,b,c].map(roofAt),roof,true);return;}
        const index=sides.indexOf(longest),v=[a,b,c],p=v[index],q=v[(index+1)%3],r=v[(index+2)%3];
        const m=[(p[0]+q[0])/2,(p[1]+q[1])/2];subdivide(p,m,r,depth+1);subdivide(m,q,r,depth+1);
      };
      for(const tri of triangles())subdivide(...tri.map(i=>flat[i]));
    }else if(!rectangular){
      for(const tri of triangles()){
        const polygon=tri.map(i=>flat[i]);
        if(pitched){
          for(const side of [-1,1]){
            const clipped=clipRidge(polygon,side);
            if(clipped.length>=3)face(clipped.map(p=>[p[0],roofY(p),p[1]]),roof,true);
          }
        }else face(polygon.map(([x,z])=>[x,eave+.04,z]),roof,true);
      }
    }
    if(rectangular&&style?.flat){
      for(const tri of triangles())face(tri.map(i=>[flat[i][0],eave+.04,flat[i][1]]),roof,true);
    }
    for(const [boundaryIndex,boundary] of rings.entries())for(let i=0;i<boundary.length;i++){
      const a=boundary[i],q=boundary[(i+1)%boundary.length],vx=q[0]-a[0],vz=q[1]-a[1],len=Math.hypot(vx,vz);
      if(len<.1)continue;
      const [nx,nz]=edgeNormal(a,q,windings[boundaryIndex]*(boundaryIndex===0?1:-1));
      face([[a[0],base,a[1]],[q[0],base,q[1]],[q[0],eave,q[1]],[a[0],eave,a[1]]],color);
      if(pitched){
        const edge=[a],va=across(a)-mid,vq=across(q)-mid;
        if(va*vq<0){const t=va/(va-vq);edge.push([a[0]+t*vx,a[1]+t*vz]);}
        edge.push(q);
        for(let j=1;j<edge.length;j++){
          const u=edge[j-1],v=edge[j];
          face([[u[0],eave,u[1]],[v[0],eave,v[1]],[v[0],roofY(v),v[1]],[u[0],roofY(u),u[1]]],color);
        }
      }
      const pick=(v)=>((v[0]-cx)*dx+(v[1]-cz)*dz)<0?ridge[0]:ridge[1];
      const ra=pick(a),rb=pick(q),top=r=>[r[1],eave+roofH,r[2]];
      if(rectangular&&!hip&&!style?.flat)face(ra===rb?[[a[0],eave,a[1]],[q[0],eave,q[1]],top(ra)]:
        [[a[0],eave,a[1]],[q[0],eave,q[1]],top(rb),top(ra)],gable&&ra===rb?color:roof,!(gable&&ra===rb));
      if(!hip&&!pitched&&(!gable||ra!==rb)){
        const over=.22;
        face([[a[0],eave,a[1]],[q[0],eave,q[1]],
          [q[0]+nx*over,eave-.07,q[1]+nz*over],[a[0]+nx*over,eave-.07,a[1]+nz*over]],roof,true);
        gutters.push({x:(a[0]+q[0])/2+nx*over,y:eave-.13,z:(a[1]+q[1])/2+nz*over,
          yaw:Math.atan2(vx,vz),w:.14,h:.14,d:len+.18});
      }
      if(!style?.feature&&gable&&ra===rb&&len>3.5&&roofH>1.3){
        windows.push({x:(a[0]+q[0])/2+nx*.035,y:eave+roofH*.36,z:(a[1]+q[1])/2+nz*.035,
          yaw:Math.atan2(nx,nz),w:.59,h:.70,shutters:false});
      }
      if(boundaryIndex===0&&i===front&&['chapel','kiln'].includes(style?.feature)){
        const count=style.feature==='kiln'?6:1;
        for(let j=0;j<count;j++){
          const u=(j+.5)/count,x=a[0]+vx*u+nx*.025,z=a[1]+vz*u+nz*.025,y=ground(x,z)+.04;
          const width=Math.min(style.feature==='chapel'?1.35:1.55,len/count*.62),height=style.feature==='chapel'?2.35:2.05;
          if(Number.isFinite(y)&&width>=.65&&y+height<eave-.1)archPanels.push({x,y,z,yaw:Math.atan2(nx,nz),width,height,kind:style.feature});
        }
      }
      if(style?.feature==='chapel'&&boundaryIndex===0&&i!==front&&len>=longest*.8){
        const count=Math.max(1,Math.floor(len/3.2));
        for(let j=0;j<count;j++){
          const u=(j+.5)/count,x=a[0]+vx*u+nx*.025,z=a[1]+vz*u+nz*.025,y=ground(x,z)+1.05;
          if(Number.isFinite(y)&&y+1.35<eave-.1)archPanels.push({x,y,z,yaw:Math.atan2(nx,nz),width:.72,height:1.35,kind:'chapelWindow'});
        }
      }
      if(style?.feature||len<1.6||h<3||commercial&&area<25)continue;
      const floors=Math.max(1,Math.min(4,Math.floor((eave-level+.55)/2.35)));
      const count=Math.max(1,Math.floor(len/(commercial?4.8:3.2)));
      for(let f=0;f<floors;f++)for(let w=0;w<count;w++){
        const u=(w+.5)/count;
        const yaw=Math.atan2(nx,nz);
      if(boundaryIndex===0&&i===front&&f===0&&w===Math.floor(count/2)){
          doors.push({x:a[0]+vx*u+nx*.04,y:level+1.05,z:a[1]+vz*u+nz*.04,yaw});continue;
        }
        windows.push({x:a[0]+vx*u+nx*.035,y:level+(f+.5)*(eave-level)/floors+.05,z:a[1]+vz*u+nz*.035,
          yaw,w:Math.min(commercial?1.8:1.05,len/count*.48),h:commercial?.9:1.25,
          shutters:!commercial&&len/count>2.5&&hash(b.id,i,4)>.42});
      }
    }
  }
  const masonry=geometry(T,bp,bi,bc,'wall',1.3);
  const mp=masonry.getAttribute('position'),mu=masonry.getAttribute('uv');
  for(let i=0;i<mp.count;i++)mu.setX(i,(mp.getX(i)+mp.getZ(i))/4.4);
  return {geometry:geometry(T,p,ix,colors,'wall',3),masonryGeometry:masonry,roofGeometry:geometry(T,rp,ri,rc,'ground',2.4),
    windows,doors,chimneys,gutters,archPanels};
}

export function instances(T,geometry,material,items,transform){
  if(!items.length)return null;
  const mesh=new T.InstancedMesh(geometry,material,items.length),o=new T.Object3D();
  items.forEach((v,i)=>{o.position.set(0,0,0);o.rotation.set(0,0,0);o.scale.set(1,1,1);
    transform(o,v);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
    if(v.color!==undefined)mesh.setColorAt(i,new T.Color(v.color));
  });
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();return mesh;
}
