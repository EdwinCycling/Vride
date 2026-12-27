// Original representative Alpine canopy assets. Source class is broadleaf or
// conifer, not a claim that a mapped individual is beech/spruce. Shape cues
// from forestry references; no copied image, texture or external mesh.
// All components are closed, indexed volumetric solids with smooth normals.

const TAU=Math.PI*2;
function rng(seed){return()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
const randomBetween=(r,a,b)=>a+(b-a)*r();
function builder(T,variant){
 const pos=[],colors=[],foliage=[],indices=[],v=(a)=>new T.Vector3(...a),wood=new T.Color(),up=new T.Vector3(0,1,0),axisX=new T.Vector3(1,0,0);
 function vertex(x,y,z,hex,phase,local=0){const c=wood.setHex(hex),shade=.86+.11*Math.sin(x*5.7+y*6.9+z*9.1+phase)+.055*Math.cos(x*13.7-z*11.3+phase)+.07*local;const i=pos.length/3;pos.push(x,y,z);foliage.push(c.g>c.r?1:0);colors.push(Math.min(1,c.r*shade),Math.min(1,c.g*shade),Math.min(1,c.b*shade));return i;}
 function tri(a,b,c){indices.push(a,b,c);}
 // A tapered closed curve sweep with a shared circular vertex ring, no
 // duplicated flat-shaded facets. Axis changes preserve actual branch shape.
 function loft(centers,radii,sides,hex,phase=0,rough=.08){
  const rings=[],pts=centers.map(v);
  for(let j=0;j<pts.length;j++){const point=pts[j],t=pts[Math.min(j+1,pts.length-1)].clone().sub(pts[Math.max(j-1,0)]).normalize(),u=t.clone().cross(Math.abs(t.dot(up))>.91?axisX:up).normalize(),w=t.clone().cross(u).normalize(),[a,b]=Array.isArray(radii[j])?radii[j]:[radii[j],radii[j]],ring=[];
   for(let i=0;i<sides;i++){const angle=TAU*i/sides,f=1+rough*Math.sin(angle*3+phase+j*.91)+rough*.44*Math.cos(angle*5-phase+j*.58),q=point.clone().addScaledVector(u,Math.cos(angle)*a*f).addScaledVector(w,Math.sin(angle)*b*f);ring.push(vertex(q.x,q.y,q.z,hex,phase,Math.sin(angle)*.4));}rings.push(ring);
  }
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<sides;i++){const k=(i+1)%sides,a=rings[j][i],d=rings[j][k],b=rings[j+1][i],c=rings[j+1][k];tri(a,d,b);tri(d,c,b);}
  const bottom=vertex(...centers[0],hex,phase),top=vertex(...centers.at(-1),hex,phase);for(let i=0;i<sides;i++){const k=(i+1)%sides;tri(bottom,rings[0][k],rings[0][i]);tri(top,rings.at(-1)[i],rings.at(-1)[k]);}
 }
 // Connected asymmetric foliage volume; shared angular/latitude vertices
 // allow a smooth leaf-mass normal field rather than an icosahedral ball.
 function crown(center,radius,sides,latitudes,hex,phase,tilt=0,lean=.1){
  const [x,y,z]=center,[sx,sy,sz]=radius,ct=Math.cos(tilt),st=Math.sin(tilt),rings=[],point=(a,b,c,local)=>{const xx=a*ct-c*st,zz=a*st+c*ct;return vertex(x+xx+lean*b,y+b,z+zz,hex,phase,local);};
  const bottom=point(0,-sy,0,-1),top=point(0,sy,0,1);
  for(let j=1;j<=latitudes;j++){const polar=Math.PI*j/(latitudes+1),t=-Math.cos(polar),r=Math.sin(polar),ring=[];
   for(let i=0;i<sides;i++){const a=TAU*i/sides,f=1+.17*Math.sin(a*3+phase+j*.9)+.10*Math.cos(a*5-phase+j*.5)+.045*Math.sin(a*7+j+phase),q=1+.08*Math.sin(a*2+phase+j);ring.push(point(Math.cos(a)*sx*r*f,t*sy*q,-Math.sin(a)*sz*r*f,t));}rings.push(ring);
  }
  for(let i=0;i<sides;i++){const k=(i+1)%sides;tri(bottom,rings[0][k],rings[0][i]);tri(top,rings.at(-1)[i],rings.at(-1)[k]);}
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<sides;i++){const k=(i+1)%sides,a=rings[j][i],d=rings[j][k],b=rings[j+1][i],c=rings[j+1][k];tri(a,d,b);tri(d,c,b);}
 }
 return {loft,crown,finish(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setAttribute('alpineFoliage',new T.Float32BufferAttribute(foliage,1));g.setIndex(indices);g.computeVertexNormals();return g;}};
}
export function treeAssetEnvelope(g){const p=g?.attributes?.position;if(!p)return null;let radius=0,minY=Infinity,maxY=-Infinity;for(let i=0;i<p.count;i++){radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i)));minY=Math.min(minY,p.getY(i));maxY=Math.max(maxY,p.getY(i));}return {radius,minY,maxY,triangles:(g.index?.count??p.count)/3,vertices:p.count};}
function fit(g,target){const a=treeAssetEnvelope(g),p=g.attributes.position,s=target.radius/a.radius,sy=(target.maxY-target.minY)/(a.maxY-a.minY);for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)*s,target.minY+(p.getY(i)-a.minY)*sy,p.getZ(i)*s);p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;}
// Fit an original full-volume representative asset to the exact measured old
// crown and trunk envelope. Do not copy/mutate the old mesh or any instance
// matrix, and never raise its triangle cost. Fail closed if budget unavailable.
export function fitAlpineTreeToExistingEnvelope(candidate,existing,{maxTriangles=Infinity}={}){const a=treeAssetEnvelope(candidate),b=treeAssetEnvelope(existing);if(!a||!b||!Number.isFinite(b.radius)||b.radius<=0||b.maxY<=b.minY||a.radius<=0||a.maxY<=a.minY||a.triangles>Math.min(b.triangles,maxTriangles))return null;return fit(candidate.clone(),b);}

function broad(T,high,variant){
 const r=rng(22581+variant*5947),g=builder(T,variant),bark=variant?0x756f63:0x79796d,palette=[0x4c6437,0x57713e,0x648047,0x536d3b,0x71884c,0x465e34],lean=variant?-.20:.17;
 const stem=[[0,-.25,0],[lean*.25,1.9,-.08],[lean,3.8,.14],[lean*.8,5.8,.18],[lean*1.6,7.8,.09]];
 if(high)g.loft(stem,[.34,.235,.17,.086,.025],6,bark,1.4,.035);else g.loft([stem[0],stem[4]],[.34,.025],5,bark,1.4,.03);
 const branches=[];
 // Uneven six main limbs rooted on the stem; smaller leaf masses tiered
 // around actual forks rather than eight detached balls above a stick.
 for(let i=0;i<6;i++){
  const a=i*2.399963+variant*.86+randomBetween(r,-.27,.25),level=i/5,stemY=3.35+level*3.1+randomBetween(r,-.22,.25),reach=2.16-1.11*level+randomBetween(r,-.18,.32),root=[lean*.7,stemY,.10],mid=[Math.cos(a)*reach*.52+lean,stemY+.74,Math.sin(a)*reach*.53+.10],tip=[Math.cos(a)*reach+lean,Math.min(8.35,stemY+1.35+randomBetween(r,-.15,.42)),Math.sin(a)*reach+.05];
  const sx=randomBetween(r,1.12,1.48)*(1-.11*level),sy=randomBetween(r,.96,1.37),sz=randomBetween(r,.86,1.26),second=[tip[0]*.63+Math.cos(a+1.0)*.62,tip[1]+.58+randomBetween(r,-.1,.22),tip[2]*.63+Math.sin(a+1.0)*.55];branches.push({root,mid,tip,second,a,sx,sy,sz,phase:r()*TAU,color:palette[(i+variant)%palette.length]});
 }
 const heart=[lean,6.65,.10];
 if(high){
  // 23 foliage volumes on six forked branches; no large spherical canopy
  // pieces, no camera-facing leaves. Small overlapping lobes create a
  // multi-scale silhouette within the existing high-template budget.
  g.crown(heart,[1.78,1.58,1.57],6,3,palette[variant],1.3+variant,.30,.15);
  for(const [i,b] of branches.entries()){
   g.loft([b.root,b.mid,b.tip],[.13-i*.009,.082-i*.006,.026],3,bark,b.phase,.035);
   const tip=b.tip,a=b.a,inner=b.second,side=[Math.cos(a+1.24),0,Math.sin(a+1.24)],jitter=(i%2===0?1:-1);
   const clusters=[
    {p:[tip[0],tip[1],tip[2]],r:[b.sx*.65,b.sy*.78,b.sz*.80]},
    {p:[tip[0]+side[0]*.63,tip[1]+.11+jitter*.12,tip[2]+side[2]*.63],r:[b.sx*.48,b.sy*.48,b.sz*.60]},
    {p:[tip[0]-side[0]*.55,tip[1]+.36-jitter*.16,tip[2]-side[2]*.55],r:[b.sx*.50,b.sy*.54,b.sz*.48]},
    {p:[inner[0],inner[1],inner[2]],r:[b.sx*.67,b.sy*.58,b.sz*.65]}
   ];
   for(const [j,l] of clusters.entries()){if(i===5&&j===3)continue;g.crown(l.p,l.r,5,2,palette[(i+j+variant)%palette.length],b.phase+j*1.1,a+j*.44,.10-j*.04);}
  }}
 else{const branch=branches[1];g.loft([branch.root,branch.tip],[.12,.025],3,bark,branch.phase,.025);g.crown(heart,[2.15,1.97,1.88],6,2,palette[variant],1.3+variant,.30,.15);for(const i of [0,2,4]){const b=branches[i],center=[(b.tip[0]+b.second[0])*.5,(b.tip[1]+b.second[1])*.5,(b.tip[2]+b.second[2])*.5];g.crown(center,[b.sx*1.32,b.sy*1.36,b.sz*1.49],4,2,b.color,b.phase,b.a,.08);}}
 return fit(g.finish(),{radius:variant?3.72:3.78,minY:-.25,maxY:variant?9.04:9.16});
}

function pine(T,high,variant){
 const r=rng(74021+variant*6113),g=builder(T,variant),bark=variant?0x6d5140:0x715743,leaves=[0x385233,0x415c37,0x496a40,0x3c5635,0x547347,0x617b4e],lean=variant?-.08:.06;
 const stem=[[0,-.22,0],[.018,1.9,0],[lean*.4,3.9,.04],[lean*.9,6.1,.09],[lean,8.5,.04],[lean*.7,10.75,.01]];
 if(high)g.loft(stem,[.23,.18,.13,.09,.049,.017],6,bark,1,.045);else g.loft([stem[0],stem[3],stem[5]],[.23,.09,.017],5,bark,1,.04);
 const core=[[0,1.38,0],[lean*.1,2.4,.02],[lean*.3,3.9,.08],[lean*.5,5.6,.02],[lean*.8,7.25,.04],[lean,9.1,.04],[lean*.7,10.8,.01]];
 if(high)g.loft(core,[.48,1.05,.86,.63,.42,.18,.012],7,0x405e37,variant+2,.16);else{const jagged=[[0,1.38,0],[lean*.1,2.1,.04],[lean*.2,2.9,-.08],[lean*.3,3.55,.04],[lean*.45,4.35,.10],[lean*.55,5.25,-.04],[lean*.7,6.35,.08],[lean*.8,7.45,.02],[lean,9.1,.04],[lean*.7,10.8,.01]];g.loft(jagged,[.40,1.82,1.14,1.62,1.03,1.35,.66,.77,.24,.012],6,0x405e37,variant+2,.17);}
 const sprays=[];for(let tier=0;tier<7;tier++){const t=tier/6,y=2.1+t*7.45+randomBetween(r,-.12,.14),span=2.98*Math.pow(1-t,.93)+.20,a0=r()*TAU+t*1.7,count=tier<4?4:3;
  for(let j=0;j<count;j++){const a=a0+(j+randomBetween(r,-.17,.23))*TAU/count,reach=span*randomBetween(r,.76,1.0),root=[lean*t, y+.28,.02],mid=[Math.cos(a)*reach*.58, y-.02+randomBetween(r,-.21,.13),Math.sin(a)*reach*.58],tip=[Math.cos(a)*reach,y-.19+randomBetween(r,-.30,.26)+.24*t,Math.sin(a)*reach],width=(.57-.29*t)*randomBetween(r,.8,1.08);sprays.push({tier,j,root,mid,tip,width,a,t,phase:r()*TAU,color:leaves[(tier*2+j+variant)%leaves.length]});}
 }
 // Several sloping branch plates, side drapes and deliberate gaps between
 // uneven whorls. The profile is not a stack of complete circular cones.
 if(high){for(const b of sprays)g.loft([b.root,b.mid,b.tip],[[b.width*.45,b.width*.60],[b.width*.95,b.width*.68],[.035,.045]],4,b.color,b.phase,.18);
  let count=0;for(const b of sprays){if(b.tier>=5||b.j%2!==0||count>=10)continue;const a=b.a+(b.j===0?-.74:.69),start=b.mid,reach=Math.hypot(b.tip[0]-b.mid[0],b.tip[2]-b.mid[2])*.85,end=[start[0]+Math.cos(a)*reach,start[1]-.23,start[2]+Math.sin(a)*reach],middle=[(start[0]+end[0])*.5,(start[1]+end[1])*.5-.12,(start[2]+end[2])*.5];g.loft([start,middle,end],[[b.width*.42,b.width*.52],[b.width*.71,b.width*.68],[.028,.028]],3,leaves[(b.tier+3)%leaves.length],b.phase+.8,.14);count++;}
  // Short secondary drooping sprays around peripheral branch tips. The
  // slender solid volumes overlap the parent bough, not detached spikes.
  // Alternating side/angle gives irregular needle-skirt edges.
  for(const b of sprays){const sign=(b.j+b.tier)%2?1:-1,a=b.a+sign*(.68+.21*Math.sin(b.phase)),start=[b.mid[0]*.27+b.tip[0]*.73,b.mid[1]*.27+b.tip[1]*.73,b.mid[2]*.27+b.tip[2]*.73],reach=.36+.24*(1-b.t),end=[start[0]+Math.cos(a)*reach,start[1]-.14-.14*(1-b.t),start[2]+Math.sin(a)*reach];g.loft([start,end],[[b.width*.57,b.width*.58],[.035,.028]],3,leaves[(b.tier+b.j+2)%leaves.length],b.phase+2.7,.11);}}
 else{for(let tier=0;tier<7;tier++){const bs=sprays.filter(b=>b.tier===tier),js=tier<4?[tier%bs.length,(tier+2)%bs.length]:[tier%bs.length];for(const j of js){const b=bs[j];g.loft([b.root,b.tip],[[b.width*1.15,b.width*.92],[.075,.07]],3,b.color,b.phase,.19);}}}
 return fit(g.finish(),{radius:variant?3.21:3.32,minY:-.22,maxY:10.8});
}
export function makeAlpineTreeAsset(THREE,{kind='pine',high=true,variant=0}={}){if(!['pine','broad'].includes(kind)||![0,1].includes(variant))throw Error('Unknown Alpine tree form');return kind==='pine'?pine(THREE,Boolean(high),variant):broad(THREE,Boolean(high),variant);}
