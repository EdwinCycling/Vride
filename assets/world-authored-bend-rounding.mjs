// Authored shared WORLD connectors only. Measured GPX/native roads and joint
// ownership are untouchable here. Guards fail closed on changed baseline data.
const WINDOWS=Object.freeze({
  'east-bay-to-pine-trailhead':Object.freeze({start:3,end:91,startM:2.2159041904115253,endM:48.102120967519504,a:[4622.1850924,1716.36815032],b:[4646.42208403,1683.12624995],handle:21.255391022817822,maxOffset:2.55,source:false}),
  'leck-south-valley-link':Object.freeze({start:441,end:474,startM:617.3634701845203,endM:663.5527232310317,a:[-9569.13293989,-7676.57677353],b:[-9563.77276363,-7633.57293226],handle:10.834152752298086,maxOffset:2.55,source:'Authored virtual connection, not GPS.'})
});
const EPS=1e-8,dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),unit=(a,b)=>{const d=dist(a,b);return d>EPS?[(b[0]-a[0])/d,(b[1]-a[1])/d]:[0,0];},dot=(a,b)=>a[0]*b[0]+a[1]*b[1],clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function line(points){const sum=[0];for(let i=1;i<points.length;i++)sum.push(sum[i-1]+dist(points[i-1],points[i]));const length=sum.at(-1);return {sum,length,at(m){m=clamp(m,0,length);let a=1,b=points.length-1;while(a<b){const j=(a+b)>>1;if(sum[j]<m)a=j+1;else b=j;}const t=(m-sum[a-1])/(sum[a]-sum[a-1]||1),p=points[a-1],q=points[a];return [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];}};}
function cubic(a,b,t0,t1,h0,h1,n){return Array.from({length:n+1},(_,i)=>{if(!i)return a.slice();if(i===n)return b.slice();const t=i/n,u=1-t;return [0,1].map(k=>u*u*u*a[k]+3*u*u*t*(a[k]+h0*t0[k])+3*u*t*t*(b[k]-h1*t1[k])+t*t*t*b[k]);});}
function distToSegment(p,a,b){const x=b[0]-a[0],z=b[1]-a[1],t=clamp(((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z||1),0,1);return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*z);}
// Check the full affected tube against all other physical roads, including old
// same-edge portions well beyond this small window. No new crossing or overlap.
function nearbyRoads(graph,segment,old,w){const rows=[],lo=old.sum[w.start],hi=old.sum[w.end],box=[Math.min(w.a[0],w.b[0])-50,Math.min(w.a[1],w.b[1])-50,Math.max(w.a[0],w.b[0])+50,Math.max(w.a[1],w.b[1])+50];for(const e of graph.segments){if(e.logicalOnly)continue;const p=e.mapPoints??[];for(let i=1;i<p.length;i++){if(e===segment&&old.sum[i]>=lo-45&&old.sum[i-1]<=hi+45)continue;const a=p[i-1],b=p[i];if(dist(a,b)<EPS||Math.max(a[0],b[0])<box[0]||Math.max(a[1],b[1])<box[1]||Math.min(a[0],b[0])>box[2]||Math.min(a[1],b[1])>box[3])continue;rows.push([a,b]);}}return rows;}
function nearest(p,roads){let d=Infinity;for(const [a,b] of roads)d=Math.min(d,distToSegment(p,a,b));return d;}
function turnAt(line,station,offset){const p=line.at(station),a=line.at(station-offset),b=line.at(station+offset);return Math.acos(clamp(dot(unit(a,p),unit(p,b)),-1,1))*180/Math.PI;}
function windowTurn(l,start,end,offset){let max=0;for(let m=Math.max(offset,start-10);m<=Math.min(l.length-offset,end+10);m+=.5)max=Math.max(max,turnAt(l,m,offset));return max;}
function fit(segment,graph,w){
 if(segment.nativeRouteSection||segment.sharedRoad||!['connector','gpx-connector'].includes(segment.kind)||((segment.source??false)!==w.source))return null;
 const p=segment.mapPoints;if(!p?.[w.end+1]||!p[w.start-1])return null;
 const old=line(p),lo=old.sum[w.start],hi=old.sum[w.end],L=hi-lo;
 if(dist(p[w.start],w.a)>1e-5||dist(p[w.end],w.b)>1e-5||Math.abs(lo-w.startM)>1e-5||Math.abs(hi-w.endM)>1e-5)return null;
 const a=p[w.start],b=p[w.end],t0=unit(p[w.start-1],a),t1=unit(b,p[w.end+1]),chord=dist(a,b),n=Math.ceil(L/.70),make=h1=>cubic(a,b,t0,t1,w.handle,h1,n);
 let low=.1*chord,high=1.05*chord;if(line(make(low)).length>L||line(make(high)).length<L)return null;
 for(let i=0;i<42;i++){const m=(low+high)/2;if(line(make(m)).length<L)low=m;else high=m;}
 const patch=make((low+high)/2),curve=line(patch);if(Math.abs(curve.length-L)>1e-7)return null;
 const merged=[...p.slice(0,w.start),...patch,...p.slice(w.end+1)],next=line(merged);
 if(Math.abs(next.length-old.length)>1e-6||dist(merged[0],p[0])>EPS||dist(merged.at(-1),p.at(-1))>EPS)return null;
 const roads=nearbyRoads(graph,segment,old,w),nProbe=Math.ceil(L/.5);let maxOffset=0,minClearance=Infinity,minNewBeyond=Infinity,maxDegreesPerM=0;
 for(let i=0;i<=nProbe;i++){const d=L*i/nProbe,prior=old.at(lo+d),candidate=curve.at(d),offset=dist(prior,candidate);maxOffset=Math.max(maxOffset,offset);const pre=nearest(prior,roads),post=nearest(candidate,roads);minClearance=Math.min(minClearance,post);
  // Existing shared endpoint is preserved; do not make a new 7m road-envelope
  // overlap away from it. Existing close point cannot become materially closer.
  if(lo+d>9){minNewBeyond=Math.min(minNewBeyond,post);if(pre>=8.5&&post<8.5||pre<8.5&&post<pre-.20)return null;}
 }
 for(let i=1;i<patch.length-1;i++){const t= Math.acos(clamp(dot(unit(patch[i-1],patch[i]),unit(patch[i],patch[i+1])),-1,1))*180/Math.PI;maxDegreesPerM=Math.max(maxDegreesPerM,t/((dist(patch[i-1],patch[i])+dist(patch[i],patch[i+1]))/2));}
 if(maxOffset>w.maxOffset||maxDegreesPerM>6||patch.slice(1).some((q,i)=>dot(unit(patch[i],q),unit(a,b))<=0))return null;
 const before4=windowTurn(old,lo,hi,4),after4=windowTurn(next,lo,hi,4),before8=windowTurn(old,lo,hi,8),after8=windowTurn(next,lo,hi,8);
 if(!(after4<before4*.80&&after8<before8*.85))return null;
 return {points:merged,proof:{from:lo,to:hi,oldLength:old.length,newLength:next.length,maxOffset,minClearance,minNewBeyond,maxDegreesPerM,before4,after4,before8,after8}};
}
export function roundAuthoredWorldBends(graph){const proof={};let result=graph;for(const [id,w] of Object.entries(WINDOWS)){const segment=result.segments.find(e=>e.id===id);if(!segment)continue;const candidate=fit(segment,result,w);if(!candidate){proof[id]={held:true};continue;}proof[id]=candidate.proof;result={...result,segments:result.segments.map(e=>e===segment?{...e,mapPoints:candidate.points}:e)};}return {graph:result,proof};}
