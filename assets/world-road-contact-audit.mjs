// Development-only inspection of the rendered road and its actual earth mesh.
// The terrain gap alone cannot distinguish a floating road from a supported bank.
const EDGE_TOLERANCE=.02;
function triangleSupports(x,z,y,ax,ay,az,bx,by,bz,cx,cy,cz){
  const ux=bx-ax,uz=bz-az,vx=cx-ax,vz=cz-az,det=ux*vz-uz*vx;
  if(Math.abs(det)<1e-8)return false;
  const u=((x-ax)*vz-(z-az)*vx)/det,v=(ux*(z-az)-uz*(x-ax))/det;
  if(u>=0&&v>=0&&u+v<=1){
    const h=ay+u*(by-ay)+v*(cy-ay);
    return y-h>=-.20&&y-h<=.8;
  }
  // Float32 world coordinates can put a shared endpoint a fraction of a
  // millimetre outside its mesh. Only accept points within two centimetres.
  const edge=(x0,y0,z0,x1,y1,z1)=>{
    const dx=x1-x0,dz=z1-z0,t=Math.max(0,Math.min(1,((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz||1)));
    const h=y0+t*(y1-y0);
    return (x-x0-t*dx)**2+(z-z0-t*dz)**2<=EDGE_TOLERANCE**2&&y-h>=-.20&&y-h<=.8;
  };
  return edge(ax,ay,az,bx,by,bz)||edge(bx,by,bz,cx,cy,cz)||edge(cx,cy,cz,ax,ay,az);
}
function earthIndex(supports,id,cell=24){
  const bins=new Map(),key=(x,z)=>`${x}:${z}`;
  for(const s of supports){
    if(s.segmentId!==id)continue;
    const p=s.positions,ix=s.indices;
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
      const t=[p[a],p[a+1],p[a+2],p[b],p[b+1],p[b+2],p[c],p[c+1],p[c+2]];
      for(let z=Math.floor((Math.min(t[2],t[5],t[8])-EDGE_TOLERANCE)/cell);z<=Math.floor((Math.max(t[2],t[5],t[8])+EDGE_TOLERANCE)/cell);z++){
        for(let x=Math.floor((Math.min(t[0],t[3],t[6])-EDGE_TOLERANCE)/cell);x<=Math.floor((Math.max(t[0],t[3],t[6])+EDGE_TOLERANCE)/cell);x++){
          const k=key(x,z);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(t);
        }
      }
    }
  }
  return (x,z,y)=>{
    for(const t of bins.get(key(Math.floor(x/cell),Math.floor(z/cell)))??[]){
      if(triangleSupports(x,z,y,...t))return true;
    }
    return false;
  };
}

// Junctions may be physically supported by the adjoining segment's mesh.
// Check the actual triangles at the point, including their height, before
// reporting a gap. Cache only the mesh bounds to keep the audit lightweight.
const meshBounds=new WeakMap();
function otherEarthAt(supports,id,x,z,y){
  for(const s of supports){
    if(s.segmentId===id)continue;
    const p=s.positions,ix=s.indices;
    let b=meshBounds.get(s);
    if(!b){
      b=[Infinity,Infinity,-Infinity,-Infinity];
      for(let i=0;i<p.length;i+=3){b[0]=Math.min(b[0],p[i]);b[1]=Math.min(b[1],p[i+2]);b[2]=Math.max(b[2],p[i]);b[3]=Math.max(b[3],p[i+2]);}
      meshBounds.set(s,b);
    }
    if(x<b[0]-EDGE_TOLERANCE||z<b[1]-EDGE_TOLERANCE||x>b[2]+EDGE_TOLERANCE||z>b[3]+EDGE_TOLERANCE)continue;
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i]*3,c=ix[i+1]*3,d=ix[i+2]*3;
      if(triangleSupports(x,z,y,p[a],p[a+1],p[a+2],p[c],p[c+1],p[c+2],p[d],p[d+1],p[d+2]))return true;
    }
  }
  return false;
}

export async function auditWorldRoadContact({segment,surface,ground,supports=[],bridges=[],spacing=4}){
  if(!segment||!Number.isFinite(segment.lengthMeters)||segment.lengthMeters<=0)throw new TypeError('Expected a physical road segment');
  if(!Number.isFinite(spacing)||spacing<.5||spacing>25)throw new RangeError('Spacing must be between 0.5 and 25 metres');
  const {id,kind,lengthMeters}=segment,earthAt=earthIndex(supports,id);
  const spans=bridges.filter(b=>b.segmentId===id);
  const lanes=kind==='trail'?[-.2,0,.2]:[-3.1,-1.75,0,1.75,3.1];
  const result={id,kind,lengthMeters,checks:0,missing:0,belowGround:0,minimum:Infinity,
    elevated:0,earth:0,bridge:0,uncovered:0,uncoveredRuns:[]};
  const steps=Math.ceil(lengthMeters/spacing),out={};
  let run=null;
  for(let i=0;i<=steps;i++){
    const station=lengthMeters*i/steps,ref={id,ratio:i/steps,direction:1};
    let center=null;
    for(const lane of lanes){
      const p=surface(ref,lane,out);
      if(!p){result.missing++;continue;}
      const gap=p.y-ground(p.x,p.z);
      result.checks++;result.minimum=Math.min(result.minimum,gap);
      if(gap<-.02)result.belowGround++;
      if(lane===0)center={x:p.x,z:p.z,y:p.y,gap,kind:p.kind};
    }
    if(center?.gap>2.5){
      result.elevated++;
      if(center.kind==='deck'||spans.some(b=>station>=b.from&&station<=b.to)){result.bridge++;run=null;}
      else if(earthAt(center.x,center.z,center.y)||otherEarthAt(supports,id,center.x,center.z,center.y)){result.earth++;run=null;}
      else{
        result.uncovered++;
        if(!run){run={from:station,to:station,maxGap:center.gap};result.uncoveredRuns.push(run);}
        run.to=station;run.maxGap=Math.max(run.maxGap,center.gap);
      }
    }else run=null;
    if(i&&i%4096===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
  if(!result.checks)result.minimum=null;
  return result;
}
