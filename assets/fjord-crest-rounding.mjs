// A single existing Fjord cliff ridge, canonical right-hand 2940–3180m.
// This is a bounded vertical fairing of the already emitted snow/granite mesh,
// not a new landform. Camera-ray evidence locates the end-on double crest at
// 3040 and 3084m. Preserve its footprint, all topology and grounded toe rows.
const SMOOTH_MIN=2940,SMOOTH_MAX=3180,ROWS=[0,0,0,0,0,0,.15,.38,.76,1,.65,0,0];
const KERNEL=[1,2,4,7,9,10,9,7,4,2,1],WEIGHT=KERNEL.reduce((n,k)=>n+k,0);
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function roundFjordDistantCrest(owners,sample){
 // Build the source witnesses from the real emitted positions, not a second
 // procedural terrain recipe. Duplicate chunk seam rows must be identical.
 const chosen=owners.filter(o=>o.side===1&&o.start>=2900&&o.start<=3200),raw=new Map(),affected=[];
 if(chosen.length!==4||!chosen.every(o=>o.rows===26&&o.n===13))return {ok:false,reason:'source topology'};
 for(const o of chosen){const p=o.mesh.geometry.attributes.position;if(p.count!==26*13)return {ok:false,reason:'source mesh count'};
  for(let i=0;i<26;i++){const m=o.start+i*4,base=sample(m)?.y;if(!Number.isFinite(base))return {ok:false,reason:'source elevation'};
   const row=Array.from({length:13},(_,j)=>p.getY(i*13+j)-base),previous=raw.get(m);
   if(previous&&row.some((v,j)=>Math.abs(v-previous[j])>1e-5))return {ok:false,reason:'source seam mismatch'};
   raw.set(m,row);
  }
 }
 const owner=chosen.find(o=>o.start===3000),p=owner?.mesh.geometry.attributes.position,index=(3084-3000)/4*13+9;
 if(!p||Math.hypot(p.getX(index)-415.2623291015625,p.getZ(index)+6379.94140625)>.02||Math.abs(raw.get(3084)?.[9]-43.7771736328125)>.035)return {ok:false,reason:'crest witness changed'};
 function along(m,j){let sum=0;for(let k=0;k<KERNEL.length;k++){const a=raw.get(m+(k-5)*4);if(!a)return null;sum+=a[j]*KERNEL[k];}return sum/WEIGHT;}
 let maxDown=0,maxUp=0,changed=0,minOld=Infinity,maxOld=-Infinity,minNew=Infinity,maxNew=-Infinity;
 const updates=[];
 for(const o of chosen){const p=o.mesh.geometry.attributes.position;const rows=[];
  for(let i=0;i<26;i++){const m=o.start+i*4;if(m<=SMOOTH_MIN||m>=SMOOTH_MAX)continue;
   const blend=smooth(SMOOTH_MIN,2990,m)*(1-smooth(3130,SMOOTH_MAX,m)),base=sample(m).y;
   for(let j=6;j<=10;j++){
    const old=raw.get(m)[j],left=along(m,j-1),center=along(m,j),right=along(m,j+1);if([left,center,right].some(v=>!Number.isFinite(v)))return {ok:false,reason:'source filter support'};
    const value=old+((.18*left+.64*center+.18*right)-old)*blend*ROWS[j],delta=value-old;
    if(!Number.isFinite(value)||value<0||delta>5.5||delta< -8)return {ok:false,reason:'fairing envelope'};
    if(Math.abs(delta)<.00001)continue;rows.push({index:i*13+j,y:base+value});changed++;maxUp=Math.max(maxUp,delta);maxDown=Math.min(maxDown,delta);
    if(j===9){minOld=Math.min(minOld,old);maxOld=Math.max(maxOld,old);minNew=Math.min(minNew,value);maxNew=Math.max(maxNew,value);}
   }
  }
  if(rows.length)updates.push({o,rows});
 }
 // Atomic: no prior mutation before every existing vertex witness is valid.
 for(const {o,rows} of updates){const g=o.mesh.geometry,p=g.attributes.position;for(const {index,y} of rows)p.setY(index,y);p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();affected.push(o.start);}
 // The original independent 100m chunks also produced a 40–56° normal
 // discontinuity at identical crest vertices. Share only the matching normals
 // in the already revised inner section; no geometry crosses a chunk edge.
 let seamNormals=0;
 for(const boundary of [3000,3100]){
  const a=chosen.find(o=>o.start===boundary-100)?.mesh.geometry,b=chosen.find(o=>o.start===boundary)?.mesh.geometry;if(!a||!b)continue;
  const ap=a.attributes.position,bp=b.attributes.position,an=a.attributes.normal,bn=b.attributes.normal;
  for(let j=5;j<=11;j++){
   const i=25*13+j;if(Math.hypot(ap.getX(i)-bp.getX(j),ap.getY(i)-bp.getY(j),ap.getZ(i)-bp.getZ(j))>1e-5)continue;
   const x=an.getX(i)+bn.getX(j),y=an.getY(i)+bn.getY(j),z=an.getZ(i)+bn.getZ(j),n=Math.hypot(x,y,z);if(n<1e-5)continue;
   an.setXYZ(i,x/n,y/n,z/n);bn.setXYZ(j,x/n,y/n,z/n);seamNormals++;
  }an.needsUpdate=bn.needsUpdate=true;
 }
 return {ok:true,affected,changed,maxDown,maxUp,minOld,maxOld,minNew,maxNew,seamNormals,bounds:[SMOOTH_MIN,SMOOTH_MAX]};
}
