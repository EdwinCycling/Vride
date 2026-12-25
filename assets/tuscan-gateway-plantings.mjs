// Authored vegetation on three existing meadow passages of the fictional Bay–Pienza
// high gateway. Reuse local habitat atlas and 3D tree LOD; not real-world landmarks.
const EDGE='bay-to-pienza-high',MEADOW_PASSAGES=[10600,13500,16000],clamp=x=>Math.max(0,Math.min(1,x));
function rand(a,b){let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0xc2b2ae3d);n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);return ((n^(n>>>15))>>>0)/4294967296;}
function poseAt(line,m){if(m<line[0].segmentProgressMeters||m>line.at(-1).segmentProgressMeters)return null;let lo=0,hi=line.length-1;while(hi-lo>1){const j=(lo+hi)>>1;if(line[j].segmentProgressMeters<m)lo=j;else hi=j;}const a=line[lo],b=line[hi],t=clamp((m-a.segmentProgressMeters)/(b.segmentProgressMeters-a.segmentProgressMeters||1)),mix=(u,v)=>u+(v-u)*t,tx=mix(a.tx,b.tx),tz=mix(a.tz,b.tz),norm=Math.hypot(tx,tz);return norm>.8?{x:mix(a.x,b.x),z:mix(a.z,b.z),y:mix(a.y,b.y),tx:tx/norm,tz:tz/norm}:null;}
export function planTuscanGatewayPlantings({samples,nearest,ground,water=()=>false,occupied=[],sites=[]}){
 const road=samples.filter(p=>p.segmentId===EDGE);if(road.length<2)return [];
 const result=[],cells=new Map(),cell=16;
 function block(p,radius,clearance=.6){if(!Number.isFinite(p.x+p.z))return;const r=radius+clearance;for(let gz=Math.floor((p.z-r)/cell);gz<=Math.floor((p.z+r)/cell);gz++)for(let gx=Math.floor((p.x-r)/cell);gx<=Math.floor((p.x+r)/cell);gx++){const key=gx+','+gz;(cells.get(key)||cells.set(key,[]).get(key)).push({x:p.x,z:p.z,r});}}
 for(const o of occupied)block(o,o.radius??Math.hypot(o.w??0,o.d??0)/2);
 for(const s of sites){for(const o of s.objects??[])block(o,o.radius??Math.hypot(o.w??0,o.d??0)/2);for(const o of s.yard?.plants??[])block(o,.9);for(const o of s.yard?.fences??[])block(o,.8);for(const path of s.yard?.paths??[])for(const row of path.sections??[])for(const p of row)block(p,.5);}
 function candidate(station,side,offset,type,seed){const p=poseAt(road,station);if(!p)return null;const x=p.x-p.tz*side*offset,z=p.z+p.tx*side*offset,
  width=type==='cypress'?1.55+rand(seed,3)*.65:type==='oak'?3.45+rand(seed,3)*1.25:1.04+rand(seed,3)*.50,
  height=type==='cypress'?7.3+rand(seed,8)*2.8:type==='oak'?3.9+rand(seed,8)*1.25:.43+rand(seed,8)*.39,radius=width*.51;
  const n=nearest(x,z,65);if(!n||n.d-radius<8||Math.abs(n.y-p.y)>7)return null;
  const heights=[];for(const [dx,dz] of [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius],[radius*.707,radius*.707],[-radius*.707,radius*.707],[radius*.707,-radius*.707],[-radius*.707,-radius*.707]]){const u=x+dx,v=z+dz,y=ground(u,v);if(water(u,v)||!Number.isFinite(y)||y<.7)return null;heights.push(y);}
  const lo=Math.min(...heights),hi=Math.max(...heights);if(hi-lo>Math.max(.15,radius*.54)||Math.abs(p.y-heights[0])>7)return null;
  for(let gz=Math.floor((z-radius)/cell);gz<=Math.floor((z+radius)/cell);gz++)for(let gx=Math.floor((x-radius)/cell);gx<=Math.floor((x+radius)/cell);gx++)for(const o of cells.get(gx+','+gz)||[])if(Math.hypot(x-o.x,z-o.z)<radius+o.r)return null;
  return {type,x,z,y:lo-.04,width,height,radius,rotation:Math.atan2(p.tz,p.tx)+rand(seed,51)*Math.PI,rank:.04+rand(seed,29)*.61,edge:EDGE,biome:'tuscan',range:type==='grass'||type==='umbels'?'short':'tall'};
 }
 function append(p){if(!p||result.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<p.radius+q.radius))return;result.push(p);block(p,p.radius,0);}
 for(const [i,center] of MEADOW_PASSAGES.entries()){
  // Cypress groups radiate around existing road meadows, not a continuous avenue.
  // The earlier passage uses a sparse group; the Italian approach gains clearer rows.
  const seeds=[-83,-69,-56,-43,-29,-14,7,23,36,49,61,75,91,105],preferred=i%2?1:-1;
  const avenue=(side)=>seeds.filter((_,k)=>i!==0||k%3!==1).map((d,k)=>{const seed=center*7+d*83;return candidate(center+d+(rand(seed,19)-.5)*3.2,side,12+rand(seed,17)*3.4+(k%4===0?1.6:0),'cypress',seed);}).filter(Boolean);
  const a=avenue(preferred),b=avenue(-preferred),choice=b.length>a.length+1?b:a,side=choice===a?preferred:-preferred;
  if(choice.length>=4)choice.forEach(append);
  // A small group of shorter broadleaf trees, behind the opposite verge where
  // the existing terrain can support it. Retain the open vista between vignettes.
  const grove=(sign)=>{const rows=[];for(let row=0;row<2;row++)for(let k=0;k<4;k++){const delta=(k-1.5)*8.6+36+row*3.1,seed=center*13+row*197+k*37;const p=candidate(center+delta,sign,25+row*10+rand(seed,23)*2.4,'oak',seed);if(p)rows.push(p);}return rows;};
  const g=grove(-side),h=grove(side),orchard=h.length>g.length+2?h:g;if(orchard.length>=4)orchard.forEach(append);
  for(const delta of [-58,-34,27,65])for(let j=0;j<3;j++){const seed=center*17+delta*137+j*7;append(candidate(center+delta+j*2.7,side,10+rand(seed,43)*2.4,j===1?'umbels':'grass',seed));}
 }
 return result.slice(0,112);
}
