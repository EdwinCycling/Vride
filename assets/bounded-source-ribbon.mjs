const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mod=(v,n)=>((v%n)+n)%n;
const hdist=(a,b)=>Math.hypot(b[0]-a[0],b[2]-a[2]);
const unit=(dx,dz)=>{const d=Math.hypot(dx,dz);return d>1e-8?[dx/d,dz/d]:[0,0];};
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const harmonic=(a,b)=>a*b>0?2*a*b/(a+b):0;
const cubic=(a,b,da,db,t)=>{const t2=t*t,t3=t2*t;return (2*t3-3*t2+1)*a+(t3-2*t2+t)*da+(-2*t3+3*t2)*b+(t3-t2)*db;};
/** A render-only ribbon through exact surveyed anchors. Control points stay
 * in a narrow corridor around every chord; grade/chainage remain separate.
 * Adaptive subdivision avoids adding rows to already straight portions. */
export function buildBoundedSourceRibbon(source,{loop=false,maxLateralM=.6,maxVerticalM=.25,maxStepM=3,maxSubdivisions=10}={}){
 if(!Array.isArray(source)||source.length<2||source.some(p=>!Array.isArray(p)||p.length!==3||p.some(x=>!Number.isFinite(x)))||!(maxLateralM>=0)||!(maxVerticalM>=0)||!(maxStepM>0)||!Number.isInteger(maxSubdivisions)||maxSubdivisions<1)throw new TypeError('Invalid surveyed ribbon inputs');
 const size=source.length,spans=loop?size:size-1;
 const direction=(a,b)=>unit(b[0]-a[0],b[2]-a[2]);
 const tangents=source.map((p,i)=>{const prev=i>0?source[i-1]:loop?source.at(-1):null,next=i<size-1?source[i+1]:loop?source[0]:null;const a=prev?direction(prev,p):null,b=next?direction(p,next):null;let u=a&&b?unit(a[0]+b[0],a[1]+b[1]):a??b;let length=Math.min(prev?hdist(prev,p):Infinity,next?hdist(p,next):Infinity);
 if(!u||!Number.isFinite(length)||a&&dot(a,u)<=0||b&&dot(b,u)<=0)length=0;
 for(const c of [a,b])if(c){const side=Math.abs(cross(c,u));if(side>1e-9)length=Math.min(length,3*maxLateralM/side);}
 const before=prev?p[1]-prev[1]:null,after=next?next[1]-p[1]:null,dy=before!==null&&after!==null?harmonic(before,after):before??after??0;
 return [u[0]*length,dy,u[1]*length];});
 const points=[],offsets=[],steps=[];let maxObservedLateralM=0,maxObservedVerticalM=0;
 for(let i=0;i<spans;i++){const j=(i+1)%size,a=source[i],b=source[j],m=tangents[i],n=tangents[j],chord=direction(a,b),dy=b[1]-a[1];offsets.push(points.length);
 // The horizontal Bezier controls are bounded by the tangent cap and point
 // forwards along the source chord. Subdivide only enough to render curvature.
 const curved=Math.abs(cross(chord,[m[0],m[2]]))>.015||Math.abs(cross(chord,[n[0],n[2]]))>.015||Math.abs(m[1]-dy)>.015||Math.abs(n[1]-dy)>.015;
 const count=curved?clamp(Math.ceil(Math.max(hdist(a,b),Math.abs(dy))/maxStepM),2,maxSubdivisions):1;steps.push(count);
 for(let k=0;k<count;k++){if(k===0){points.push(a.slice());continue;}const t=k/count,linear=a[1]+dy*t;const y=clamp(cubic(a[1],b[1],m[1],n[1],t),Math.max(Math.min(a[1],b[1]),linear-maxVerticalM),Math.min(Math.max(a[1],b[1]),linear+maxVerticalM));let x=cubic(a[0],b[0],m[0],n[0],t),z=cubic(a[2],b[2],m[2],n[2],t);
 // Cap any along-chord displacement too; never let a short source span move
 // backwards or wander beyond the local measured corridor.
 const lx=a[0]+(b[0]-a[0])*t,lz=a[2]+(b[2]-a[2])*t,offset=Math.hypot(x-lx,z-lz);if(offset>maxLateralM&&offset>0){const f=maxLateralM/offset;x=lx+(x-lx)*f;z=lz+(z-lz)*f;}
 maxObservedLateralM=Math.max(maxObservedLateralM,Math.hypot(x-lx,z-lz));maxObservedVerticalM=Math.max(maxObservedVerticalM,Math.abs(y-linear));points.push([x,y,z]);}}
 offsets.push(points.length);if(!loop)points.push(source.at(-1).slice());
 const renderRowAt=rawRow=>{const r=loop?mod(Number(rawRow)||0,spans):clamp(Number(rawRow)||0,0,spans);if(r===spans)return offsets[spans];const i=Math.floor(r);return offsets[i]+(r-i)*steps[i];};
 const sourceRowAt=renderRow=>{const r=loop?mod(Number(renderRow)||0,offsets[spans]):clamp(Number(renderRow)||0,0,offsets[spans]);if(r===offsets[spans])return spans;let lo=0,hi=spans;while(hi-lo>1){let m=(lo+hi)>>1;if(offsets[m]>r)hi=m;else lo=m;}return lo+(r-offsets[lo])/steps[lo];};
 return {points,offsets,steps,renderRowAt,sourceRowAt,sourceRows:size,renderRows:points.length,maxObservedLateralM,maxObservedVerticalM};
}
/** Local spatial grade easing: retain the raw profile, use a small symmetric
 * averaging kernel and monotone interpolation of 3m filtered anchors. */
export function smoothStationGrade(sourceGrade,{lengthM,loop=false,windowM=24,gridM=3}={}){
 if(typeof sourceGrade!=='function'||!(lengthM>0)||!(windowM>0)||!(gridM>0))throw TypeError('Invalid source grade sampler');
 const spans=Math.max(1,Math.ceil(lengthM/gridM)),step=lengthM/spans,station=s=>loop?mod(s,lengthM):clamp(s,0,lengthM);
 const cache=new Map(),sample=i=>{const k=loop?mod(i,spans):clamp(i,0,spans);if(cache.has(k))return cache.get(k);const s=k*step,weights=[1,4,6,4,1],raw=weights.map((_,j)=>sourceGrade(station(s+(j-2)*windowM/4)));const g=raw.every(Number.isFinite)?raw.reduce((sum,v,j)=>sum+v*weights[j],0)/16:null;cache.set(k,g);return g;};
 return meters=>{const f=station(Number(meters)||0)/step,i=Math.floor(f),t=f-i,a=sample(i),b=sample(i+1);if(!Number.isFinite(a)||!Number.isFinite(b))return sourceGrade(station(meters));const prev=sample(i-1),next=sample(i+2),m=Number.isFinite(prev)?harmonic(a-prev,b-a):0,n=Number.isFinite(next)?harmonic(b-a,next-b):0;return clamp(cubic(a,b,m,n,t),Math.min(a,b),Math.max(a,b));};
}
