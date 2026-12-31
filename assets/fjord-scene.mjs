import {roundFjordDistantCrest} from './fjord-crest-rounding.mjs';
import {createFjordTreeContact} from './fjord-tree-contact.mjs';
import {installExpeditionSurface} from './expedition-surface.mjs?v=1';
import {expeditionForest} from './expedition-forest.mjs?v=2';
import {expeditionForkClear} from './expedition-floor.mjs?v=2';
// Procedural Norwegian winter scenery, in metres along a 10 km loop.
// Lower only the final two cliff rows; cliff crest, footprint and clear-road
// topology remain unchanged. The last row is buried in conservative terrain.
export function fjordRimY(y,x,z,groundFoot,weight,reference=y){
  if(!groundFoot||weight<=0)return y;
  const foot=groundFoot(x,z);
  return Number.isFinite(foot)?y+Math.min(0,foot-reference)*weight:y;
}
export function createFjord(T,group,sample,renderer,accessSample=()=>null,groundAt,groundFoot,groundSurface,{crestSmoothing=false}={}) {
  const root=new T.Group();root.name='Norwegian fjord';group.add(root);
  const length=10000, V=(x,y,z)=>new T.Vector3(x,y,z), C=c=>new T.Color(c);
  const wrap=s=>((s%length)+length)%length;
  const rng=seed=>()=>{seed=(seed+0x6D2B79F5)|0;let n=Math.imul(seed^seed>>>15,1|seed);n=n+Math.imul(n^n>>>7,61|n)^n;return ((n^n>>>14)>>>0)/4294967296;};
  const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
  // Periodic noise avoids a seam at the start of the loop.
  const wave=(s,side)=> {
    const a=wrap(s)*Math.PI*2/length;
    return .50+.22*Math.sin(13*a+side*2)+.16*Math.sin(31*a-side)+.10*Math.cos(57*a+side*3);
  };
  const points=[],grid=new Map(),cell=20,key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  for(let s=0;s<length;s+=4){const p=sample(s);if(!p)continue;points.push(p);const k=key(p.x,p.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);}
  const fork=sample(0);
  for(let i=0;i<=200;i++){
    const p=accessSample(i/200);if(!p)continue;
    const k=key(p.x,p.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);
  }
  function clearance(x,z){
    let best=60*60,cx=Math.floor(x/cell),cz=Math.floor(z/cell);
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)for(const p of grid.get((cx+i)+','+(cz+j))||[]){
      const d=(p.x-x)**2+(p.z-z)**2;if(d<best)best=d;
    }
    return Math.sqrt(best);
  }
  // The inside of the final Fjord hairpin only has an 11m radius. Its
  // old 56m normal-offset cliff crossed the opposite limb and folded over
  // itself (actual rider rays at station 7160 of the combined route).
  // Fit the authored profile into its actual medial corridor. The mountain
  // amplitude follows available width, and a zero-width section meets the
  // existing snow ground instead of making a wall across the road.
  const innerCap=new Map();
  for(let m=9800;m<=10000;m+=4){
    const p=sample(wrap(m)),a=sample(wrap(m-2)),b=sample(wrap(m+2));
    const curv=Math.atan2(a.tx*b.tz-a.tz*b.tx,a.tx*b.tx+a.tz*b.tz)/4;
    let cap=curv>0?Math.min(56,.8/curv):56;
    for(let d=8;d<=cap;d+=.5){if(clearance(p.x-p.tz*d,p.z+p.tx*d)<d-.9){cap=Math.min(cap,d-1);break;}}
    innerCap.set(m,cap);
  }
  const fitInner=m=>{if(m<9800)return 56;let cap=56;for(let k=Math.max(9800,m-80);k<=Math.min(10000,m+80);k+=4)cap=Math.min(cap,innerCap.get(k)+.65*Math.abs(k-m));return cap;};
  const landMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide});
  const cliffMat=installExpeditionSurface(T,landMat.clone(),'fjord-frost','cliff');
  const bankMat=installExpeditionSurface(T,landMat.clone(),'fjord-frost','bank');
  const obj=new T.Object3D();
  function geometry(pos,col,idx){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g;
  }
  const rock=[C(0x515764),C(0x626b78),C(0x777e89),C(0x9299a3)],snow=[C(0xdce9f1),C(0xf1f6fa),C(0xc5d5e0)];
  const cliffOwners=[];
  // Short independently culled sections allow the renderer to discard distant cliffs.
  for(let start=0;start<length;start+=100)for(const side of [-1,1]){
    const pos=[],col=[],idx=[],rows=26,levels=[0,.035,.11,.18,.42,.49,.53,.76,.82,1,.87,.40,0];
    const offsets=[12,14,17,20,23,26,28,31,34,37,42,49,56],n=offsets.length;
    for(let i=0;i<rows;i++){
      const s=wrap(start+i*4),p=sample(s),w=wave(s,side);
      if(!p)continue;
      const cap=side===1?fitInner(start+i*4):56,fit=Math.max(0,Math.min(1,(cap-12)/44));
      const height=(2+smooth(.20,.87,w)*39)*fit;
      for(let j=0;j<n;j++){
        const a=s*2*Math.PI/length;
        const jitter=Math.sin(149*a+side*4+j*.65)*.55+Math.sin(307*a+j*2)*.34;
        const original=offsets[j]+jitter*(j>0?1:0),d=fit===1?original:12+(original-12)*fit,x=p.x-p.tz*side*d,z=p.z+p.tx*side*d;
        const clear=clearance(x,z),guard=smooth(7,18,clear)*(fork?smooth(14,22,Math.hypot(x-fork.x,z-fork.z)):1);
        const h=height*levels[j]*guard*(1+.075*Math.sin(233*a+j*1.7));
        const y=p.y-.19+h;
        // At the pinched centre all rows meet at one grounded point, not
        // a vertical zero-width curtain. Adjacent valid faces form the fan.
        const yFit=fit===0?fjordRimY(p.y-.19,x,z,groundFoot,1):fjordRimY(y,x,z,groundFoot,j===n-1?1:j===n-2?.5:0,p.y-.19);
        pos.push(x,yFit,z);
        const rocky=j>=3&&j<=7&&levels[j]<.78;
        const isSnow=!rocky||Math.sin(107*a+j*1.7)>.70&&j>=5;
        const palette=isSnow?snow:rock;
        const shade=palette[Math.abs(Math.floor(2+1.6*Math.sin(71*a+j*.9)))%palette.length];
        col.push(shade.r,shade.g,shade.b);
      }
    }
    for(let i=0;i<rows-1;i++)for(let j=0;j<n-1;j++){
      const a=i*n+j,b=a+n;
      // Do not lay a wall across a second road at a hairpin.
      if(a+n+1>=pos.length/3)continue;
      const x=(pos[a*3]+pos[(b+1)*3])*.5,z=(pos[a*3+2]+pos[(b+1)*3+2])*.5;
      if(clearance(x,z)<7)continue;
      const fitted=side===1&&(fitInner(start+i*4)<56||fitInner(start+(i+1)*4)<56);
      if(!fitted)idx.push(a,b,a+1,a+1,b,b+1);
      else for(const [u,v,w] of [[a,b,a+1],[a+1,b,b+1]]){
        const area=(pos[v*3]-pos[u*3])*(pos[w*3+2]-pos[u*3+2])-(pos[v*3+2]-pos[u*3+2])*(pos[w*3]-pos[u*3]);
        if(area>1e-8)idx.push(u,v,w);
      }
    }
    if(idx.length){const m=new T.Mesh(geometry(pos,col,idx),cliffMat);m.name='Snow and granite wall';m.receiveShadow=true;root.add(m);cliffOwners.push({start,side,rows,n,mesh:m});}
  }
  if(crestSmoothing)root.userData.fjordCrestRound=roundFjordDistantCrest(cliffOwners,sample);
  // Snowplough berms wind with the road and taper off at the shared junction.
  for(let side of [-1,1]){
    const pos=[],col=[],idx=[];
    for(let i=0;i<=5000;i++){
      const s=i*2,p=sample(s),w=wave(s,side);
      const h=(.19+smooth(.26,.9,w)*3.25)*smooth(30,140,Math.min(s,10000-s));
      const drift=.27*Math.sin(s*.11)+.09*Math.cos(s*.46);
      for(const [d,f] of [[3.52,0],[4.28,.73],[4.8,.94],[5.3,1],[6.4,.74],[8,0]]){
        const off=side*(d+drift*f),x=p.x-p.tz*off,z=p.z+p.tx*off,j=pos.length/3;
        pos.push(x,p.y-.15+h*f*smooth(3.5,4.2,clearance(x,z)),z);
        const lum=.68+.22*f+.04*Math.sin(s*3+d);
        col.push(lum*.88,lum*.95,lum);
        if(i&&j%6)idx.push(j-7,j-1,j,j-7,j,j-6);
      }
    }
    const bank=new T.Mesh(geometry(pos,col,idx),bankMat);bank.receiveShadow=true;root.add(bank);
  }
  const treeContact=createFjordTreeContact({groundAt,groundSurface,staticMeshes:root.children.filter(o=>o.isMesh&&!o.isInstancedMesh),clearance});
  root.userData.fjordTreeContactAudit=treeContact.audit;
  // Snow-covered spruce with irregular, drooping boughs and white upper surfaces.
  function spruce(seed,short=false){
    const r=rng(seed),pos=[],col=[],idx=[];
    function vertex(x,y,z,c){const k=pos.length/3;pos.push(x,y,z);col.push(c.r,c.g,c.b);return k;}
    const bark=C(0x665342),needle=C(0x28564c),light=C(0x40746a),white=C(0xe4eff4),shade=C(0xb9cdd9);
    function cone(y,rad,top,c1,c2,phase,segments=9){
      const bottom=[],upper=[];
      for(let j=0;j<segments;j++){
        const a=phase+j*Math.PI*2/segments,rr=rad*(.82+r()*.28),dy=(r()-.5)*rad*.26;
        bottom.push(vertex(Math.cos(a)*rr,y+dy,Math.sin(a)*rr,c1));
        upper.push(vertex(Math.cos(a)*rr*.08,top,Math.sin(a)*rr*.08,c2));
      }
      for(let j=0;j<segments;j++){const k=(j+1)%segments;idx.push(bottom[j],upper[j],bottom[k],bottom[k],upper[j],upper[k]);}
    }
    const h=short?4.8:7.8;
    cone(-.3,.22,h*.65,bark,bark,0,6);
    for(let layer=0;layer<6;layer++){
      const t=layer/6,y=.65+t*(h-.8),rad=(1-t)*(short?1.38:1.75)+.10;
      cone(y,rad,y+h*.32,layer%2?needle:light,needle,layer*.43);
      cone(y+rad*.17,rad*.87,y+h*.33,shade,white,layer*.43);
    }
    return geometry(pos,col,idx);
  }
  const treeGeo=[spruce(17),spruce(42),spruce(82,true)];
  const treePools=treeGeo.map((g,i)=>{const m=new T.InstancedMesh(g,landMat,3000);m.name='Snow spruce '+i;m.count=0;m.frustumCulled=false;root.add(m);return m;});
  function instances(geo,material,capacity,name){
    const m=new T.InstancedMesh(geo,material,capacity);m.name=name;m.count=0;m.frustumCulled=false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(m);return m;
  }
  const iceMat=new T.MeshStandardMaterial({color:0x84b7cf,roughness:.25,metalness:.18,flatShading:true});
  const ice=instances(new T.CylinderGeometry(1,1,.035,17),iceMat,150,'Frozen tarns');
  // Thin pale fissures lie on top of each frozen lake.
  const crackGeo=new T.BufferGeometry(),cracks=[];
  for(const [x,z,dx,dz] of [[-.8,.1,.8,.2],[-.2,.2,.2,-.55],[.2,.1,.64,.56],[.2,.1,.42,-.34]]){
    const w=.009;
    cracks.push(x-w,0,z,x+w,0,z,x+dx,0,z+dz);
  }
  crackGeo.setAttribute('position',new T.Float32BufferAttribute(cracks,3));crackGeo.computeVertexNormals();
  const fissures=instances(crackGeo,new T.MeshBasicMaterial({color:0xd9f0f7,side:T.DoubleSide}),150,'Ice fissures');
  const pole=instances(new T.CylinderGeometry(.055,.065,1.8,6),new T.MeshStandardMaterial({color:0xe65732}),500,'Snow poles');
  const bands=instances(new T.CylinderGeometry(.061,.061,.28,6),new T.MeshStandardMaterial({color:0xf5ebcc}),500,'Pole reflectors');
  function put(m,x,y,z,yaw,sx,sy,sz){
    if(m.count>=m.instanceMatrix.count)return;
    obj.position.set(x,y,z);obj.rotation.set(0,yaw,0);obj.scale.set(sx,sy,sz);obj.updateMatrix();m.setMatrixAt(m.count++,obj.matrix);
  }
  let last=-1,lastDetail=-1;
  const forest=expeditionForest(T,root,renderer,true);
  let rich=false;
  function rebuild(s,detail){
    rich=forest.begin(detail);
    for(const m of [...treePools,ice,fissures,pole,bands])m.count=0;
    const tile=Math.floor(wrap(s)/40),range=detail<30?5:detail<65?9:14;
    for(let t=-3;t<=range;t++){
      const k=(tile+t+250)%250,r=rng(k*7123+151);
      for(const side of [-1,1]){
        const w=wave(k*40+20,side);
        const count=detail<30?12:detail<65?23:38;
        for(let i=0;i<count;i++){
          const p=sample(wrap(k*40+r()*40));if(!p)continue;
          const d=side*(7+r()*28),x=p.x-p.tz*d,z=p.z+p.tx*d;
          if(clearance(x,z)<10||fork&&Math.hypot(x-fork.x,z-fork.z)<24||w>.48&&Math.abs(d)>15)continue;
          const scale=.62+r()*.67;
          const variant=Math.floor(r()*3),yaw=r()*6.28;
          const contact=treeContact.resolve(x,z,p.y-.24,scale,variant);
          if(rich)forest.place(variant,x,contact?.richY??p.y-.2,z,yaw,scale*10.4,Math.abs(t)<=1&&Math.abs(d)<20);
          else put(treePools[variant],x,contact?.fallbackY??p.y-.24,z,yaw,scale,scale,scale);
        }
        const p=sample(wrap(k*40+20));
        if(p&&w<.46&&r()<.65){
          const d=side*(16+r()*5),x=p.x-p.tz*d,z=p.z+p.tx*d;
          // Keep the entire lake away from the roadway.
          if(clearance(x,z)>13){
            const yaw=Math.atan2(p.tx,p.tz),rx=2.5+r()*1.8,rz=4+r()*2;
            put(ice,x,p.y-.075,z,yaw,rx,1,rz);
            put(fissures,x,p.y-.052,z,yaw,rx,1,rz);
          }
        }
      }
      for(const station of [k*40+5,k*40+25]){
        const p=sample(wrap(station));if(!p)continue;
        for(const side of [-1,1]){
          const d=side*5.15,x=p.x-p.tz*d,z=p.z+p.tx*d;
          // The junction apron is wider than a road strip. Snow poles must stay outside its full 12.5 m radius.
          if(clearance(x,z)<4.4||!expeditionForkClear(x,z,fork))continue;
          put(pole,x,p.y+.74,z,0,1,1,1);
          put(bands,x,p.y+1.24,z,0,1,1,1);
        }
      }
    }
    for(const m of [...treePools,ice,fissures,pole,bands])m.instanceMatrix.needsUpdate=true;
    forest.end();last=tile;lastDetail=detail;
  }
  function update(s,time,detail=70){
    if(!Number.isFinite(s))return;
    detail=Math.max(0,Math.min(100,Number(detail)||0));
    if(Math.floor(wrap(s)/40)!==last||detail!==lastDetail||rich!==(forest.ready()&&detail>=35))rebuild(s,detail);
  }
  return {update,root,treeContactAudit:treeContact.audit};
}
