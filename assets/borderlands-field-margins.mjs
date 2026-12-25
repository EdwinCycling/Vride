// Authored field margins for the fictional Borderlands landscape, not surveyed landmarks.
// Plants reuse the existing habitat atlas and near-tree LOD; no road/terrain mutations.
const IDS=new Set(['tuesday-border-route','tuesday-border-close']);
const clamp=x=>Math.max(0,Math.min(1,x));
function rand(a,b){let n=Math.imul(a|0,0x9e3779b1)^Math.imul(b|0,0xc2b2ae3d);n=Math.imul(n^(n>>>16),0x21f0aaad);n=Math.imul(n^(n>>>15),0x735a2d97);return ((n^(n>>>15))>>>0)/4294967296;}
function poseAt(line,m){if(m<line[0].segmentProgressMeters||m>line.at(-1).segmentProgressMeters)return null;let lo=0,hi=line.length-1;while(hi-lo>1){const j=(lo+hi)>>1;if(line[j].segmentProgressMeters<m)lo=j;else hi=j;}const a=line[lo],b=line[hi],t=clamp((m-a.segmentProgressMeters)/(b.segmentProgressMeters-a.segmentProgressMeters||1)),mix=(u,v)=>u+(v-u)*t,tx=mix(a.tx,b.tx),tz=mix(a.tz,b.tz),norm=Math.hypot(tx,tz);return norm>.8?{x:mix(a.x,b.x),z:mix(a.z,b.z),y:mix(a.y,b.y),tx:tx/norm,tz:tz/norm}:null;}
export function planBorderlandsFieldMargins({samples,sites,nearest,ground,water=()=>false,occupied=[]}){
 const result=[],cells=new Map(),cell=16;
 function block(p,radius,clearance=.5){if(!Number.isFinite(p.x+p.z))return;const r=radius+clearance;for(let gz=Math.floor((p.z-r)/cell);gz<=Math.floor((p.z+r)/cell);gz++)for(let gx=Math.floor((p.x-r)/cell);gx<=Math.floor((p.x+r)/cell);gx++){const key=gx+','+gz;(cells.get(key)||cells.set(key,[]).get(key)).push({x:p.x,z:p.z,r});}}
 for(const o of occupied)block(o,Number.isFinite(o.radius)?o.radius:Math.hypot(o.w??0,o.d??0)/2);
 for(const s of sites){for(const o of s.objects??[])block(o,o.radius??Math.hypot(o.w??0,o.d??0)/2);for(const o of s.yard?.plants??[])block(o,.9);for(const o of s.yard?.fences??[])block(o,.8);for(const path of s.yard?.paths??[])for(const row of path.sections??[])for(const p of row)block(p,.5);}
 const lines=new Map([...IDS].map(id=>[id,samples.filter(p=>p.segmentId===id)]));
 function add(s,line,delta,offset,type,seed){const p=poseAt(line,s.station+delta);if(!p)return;const x=p.x+p.tz*s.side*offset,z=p.z-p.tx*s.side*offset;
  const tree=type==='oak'||type==='pollard',width=type==='hedge'?2.9+rand(seed,3)*.65:type==='oak'?5.2+rand(seed,3)*2:type==='pollard'?3.8+rand(seed,3)*1.3:1.04+rand(seed,3)*.42;
  const height=type==='hedge'?1.05+rand(seed,8)*.55:type==='oak'?6.1+rand(seed,8)*2.1:type==='pollard'?4.1+rand(seed,8)*1.3:.52+rand(seed,8)*.27,radius=width*.51;
  const n=nearest(x,z,55);if(!n||n.d-radius<8||Math.abs(n.y-p.y)>7)return;
  const heights=[];for(const [dx,dz] of [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius],[radius*.707,radius*.707],[-radius*.707,radius*.707],[radius*.707,-radius*.707],[-radius*.707,-radius*.707]]){const u=x+dx,v=z+dz,y=ground(u,v);if(water(u,v)||!Number.isFinite(y)||y<.7)return;heights.push(y);}
  const lo=Math.min(...heights),hi=Math.max(...heights);if(hi-lo>Math.max(.15,radius*(tree?.68:.48))||Math.abs(p.y-heights[0])>7)return;
  for(let gz=Math.floor((z-radius)/cell);gz<=Math.floor((z+radius)/cell);gz++)for(let gx=Math.floor((x-radius)/cell);gx<=Math.floor((x+radius)/cell);gx++)for(const o of cells.get(gx+','+gz)||[])if(Math.hypot(x-o.x,z-o.z)<radius+o.r)return;
  // Adjacent hedge crowns may touch within a planted patch; occupied pre-existing plants and structures retain their full footprint.
  const item={type,x,z,y:lo-.04,width,height,radius,rotation:Math.atan2(p.tz,p.tx)+(rand(seed,61)-.5)*.8,rank:.05+rand(seed,41)*.70,edge:s.id,biome:'borderlands',range:tree?'tall':'short'};
  result.push(item);block(item,radius*(type==='hedge'?.50:.86),0);
 }
 for(const s of sites){if(!IDS.has(s.id)||s.style!=='borderlands'||!['farm','village','hamlet'].includes(s.type)||![-1,1].includes(s.side))continue;const line=lines.get(s.id);if(line.length<2)continue;
  const salt=Math.round(s.station*9)+(s.id==='tuesday-border-close'?977:0),offset=12+rand(salt,3)*3;
  // Two discontinuous field edges across from a settlement. Keep the centre open
  // as a meadow/driveway view and avoid a uniform tree tunnel.
  for(const [a,b] of [[-65,-23],[20,64]])for(let d=a;d<=b;d+=3.7){const seed=salt+Math.round(d*17);if(rand(seed,31)<.18)continue;add(s,line,d,offset+rand(seed,15)*1.25,'hedge',seed);}
  for(const delta of [-58,-39,33,57]){const seed=salt+delta*23;add(s,line,delta,offset+9+rand(seed,11)*7,delta===-39||delta===57?'pollard':'oak',seed);}
  for(const delta of [-51,-32,23,48]){const seed=salt+delta*73;for(let j=0;j<3;j++)add(s,line,delta+j*2,9.5+rand(seed+j,19)*2.4,j===1?'umbels':'grass',seed+j);}
 }
 return result.slice(0,140);
}
