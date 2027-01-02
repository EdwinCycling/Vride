// Local designed road-height adjustments clear two terrain intrusions.
// The original source matrix remains untouched.
export function prepareDesignedMatrix(matrix){
  if(matrix.designedHeightRevision)return matrix;
  const corrections=[{centre:7095,radius:90,lift:3},{centre:77152.5,radius:45,lift:.65}];
  const points=matrix.points.map(p=>{
    const lift=corrections.reduce((sum,c)=>{
      const d=Math.abs(p[0]-c.centre);
      return sum+(d<c.radius?c.lift*.5*(1+Math.cos(Math.PI*d/c.radius)):0);
    },0);
    return [p[0],p[1],p[2],p[3]+lift,...p.slice(4)];
  });
  const height=s=>{
    let a=0,b=points.length-1;
    while(b-a>1){const m=(a+b)>>1;if(points[m][0]<=s)a=m;else b=m;}
    const p=points[a],q=points[b];return p[3]+(q[3]-p[3])*(s-p[0])/(q[0]-p[0]||1);
  };
  const climbs=matrix.climbs.map(c=>{
    if(!corrections.some(v=>c.end>=v.centre-v.radius&&c.start<=v.centre+v.radius))return c;
    const rise=height(c.end)-height(c.start);
    let ascent=0,last=height(c.start);
    for(const p of points)if(p[0]>c.start&&p[0]<c.end){ascent+=Math.max(0,p[3]-last);last=p[3];}
    ascent+=Math.max(0,height(c.end)-last);
    return {...c,rise,ascentMeters:ascent,averageGrade:100*rise/(c.end-c.start)};
  });
  return {...matrix,points,climbs,designedHeightRevision:'local-road-contact-v2'};
}

// Convert the existing designed matrix to the shared Limburg road owner.
// The original matrix and terrain remain unchanged.
export function adaptDesignedMatrix(matrix){
  matrix=prepareDesignedMatrix(matrix);
  if(matrix.schema!=='vride.limburgs-mooiste.matrix.v1')throw Error('Ongeldige Limburg-matrix');
  const raw=matrix.points,total=raw.at(-1)[0],weights=[1,6,15,20,15,6,1];
  const clamp=s=>Math.max(0,Math.min(total,s));
  function xy(s){
    s=clamp(s);let a=0,b=raw.length-1;
    while(b-a>1){const m=(a+b)>>1;if(raw[m][0]<=s)a=m;else b=m;}
    const p=raw[a],q=raw[b],t=(s-p[0])/(q[0]-p[0]||1);
    return [p[1]+t*(q[1]-p[1]),p[2]+t*(q[2]-p[2])];
  }
  const fair=raw.map(p=>{
    const blend=Math.min(1,Math.min(p[0],total-p[0])/16);let x=0,n=0;
    for(let i=0;i<7;i++){const q=xy(p[0]+(i-3)*4);x+=q[0]*weights[i];n+=q[1]*weights[i];}
    return [p[0],p[1]+blend*(x/64-p[1]),p[2]+blend*(n/64-p[2]),p[3]];
  });
  const points=fair.map((p,i)=>{
    const a=fair[Math.max(0,i-1)],b=fair[Math.min(fair.length-1,i+1)],span=b[0]-a[0]||1;
    // Designed 5.6 m road width for virtual connections and shared road rendering.
    return [...p,2.8,2.8,(b[1]-a[1])/span,(b[2]-a[2])/span,p[0]];
  });
  return {...matrix,schema:'vride.limburg-ride.v1',originRd:matrix.sourceOrigin,points};
}
