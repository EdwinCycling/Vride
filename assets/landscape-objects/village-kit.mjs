// Metres, Y up, front faces +Z. One shared vertex-colour mesh per design.
export const sites={
 bench:{width:2,depth:.88,height:1.04,gap:85,places:['square','view','village']},
 flowers:{width:1.65,depth:.86,height:1.1,gap:35,places:['square','terrace','village']},
 fountain:{width:2.1,depth:1.24,height:1.67,gap:1500,places:['square','village']},
 shade:{width:2.65,depth:2.65,height:2.95,gap:4,places:['terrace']}
};
// The existing 6m paved settlement square previously had cube furniture. Use
// the shared models on its measured slab, preserving a 2m central walkway.
// This is an authored platform layout, not a proposal for a sloped roadside.
export function squareFurnitureLayout(width,depth,{fountain=false}={}){
  const positions=[{kind:'bench',x:-1.8,z:.6,scaleX:.75},{kind:'flowers',x:1.9,z:-1.1,scaleX:1}]
    .map(p=>({...p,y:.085,width:sites[p.kind].width*p.scaleX,depth:sites[p.kind].depth}));
  const fit=p=>Math.abs(p.x)-p.width/2>=1&&Math.abs(p.x)+p.width/2+.1<=width/2-.06&&Math.abs(p.z)+p.depth/2+.1<=depth/2-.06;
  if(!positions.every(fit))return [];
  if(fountain){
    // Rotated wall fountain faces inward from the opposite corner; its
    // measured transverse extent is the original model depth. Keep the
    // central 2m circulation lane and an extra .2m furniture gap.
    const candidate={kind:'fountain',x:2.1,z:1.6,y:.085,scaleX:1,rotationY:-Math.PI/2,width:sites.fountain.depth,depth:sites.fountain.width};
    const clear=positions.every(p=>Math.abs(p.x-candidate.x)>=(p.width+candidate.width)/2+.2||Math.abs(p.z-candidate.z)>=(p.depth+candidate.depth)/2+.2);
    if(fit(candidate)&&candidate.x-candidate.width/2>=1.15&&clear)positions.push(candidate);
  }
  return positions;
}
function rng(key){
 let n=2166136261;
 for(const c of String(key))n=Math.imul(n^c.charCodeAt(0),16777619);
 return ()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);
}
// Feed the full route in canonical station order, before splitting into streaming tiles.
export function planVillage(route,candidates){
 if(!route)throw Error('Missing route');
 const out=[],last=new Map();
 for(const c of [...candidates].sort((a,b)=>a.station-b.station||a.side-b.side)){
   const spec=Object.hasOwn(sites,c.kind)&&sites[c.kind];
   if(!spec||!spec.places.includes(c.place)||![1,-1].includes(c.side)||
      ![c.station,c.width,c.depth,c.height,c.relief].every(Number.isFinite)||c.station<0||
      c.width<spec.width||c.depth<spec.depth||c.height<spec.height||c.relief<0||c.relief>.04||
      c.clear!==true||c.grounded!==true||c.visible!==true||
      (c.kind==='shade'&&c.table!==true))continue;
   const prev=last.get(c.kind),recent=out.at(-1);
   if(recent&&c.station-recent.station<3)continue;
   if(prev&&c.station-prev.station<prev.spacing)continue;
   const random=rng([route,c.kind,c.station,c.side].join('/'));
   const variant=prev?(prev.variant+1+Math.floor(random()*3))%4:Math.floor(random()*4);
   const item={...c,variant,spacing:spec.gap*(1+random()*.65)};
   last.set(c.kind,item);out.push(item);
 }
 return out;
}

export function createVillageKit(T){
 const cache=new Map(),paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,side:T.DoubleSide});
 const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,10),bud=new T.OctahedronGeometry(1,0);
 // Mottled limestone mapped on the dominant face, shared between fountains.
 const limestone=paint.clone();
 const noise=rng('limestone'),data=new Uint8Array(256*256*4);
 for(let j=0;j<data.length;j+=4){
   const value=183+noise()*72;
   data.set([value,value,value*.98,255],j);
 }
 const grain=new T.DataTexture(data,256,256);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipMapLinearFilter;
 grain.generateMipmaps=true;grain.needsUpdate=true;
 limestone.map=limestone.bumpMap=grain;limestone.bumpScale=.008;
 const ripple=new T.TorusGeometry(1,.018,4,28);
 const water=new T.MeshStandardMaterial({color:0xc2eced,roughness:.22});
 const V=(...a)=>new T.Vector3(...a),up=V(0,1,0);
 function sculpt(kind,i){
   const rnd=rng(kind+i),pos=[],rgb=[],norm=[];
   const wood=[0x9b5736,0x346655,0x9a422b,0xb07343][i],iron=0x293736;
   const stone=[0xbbaf96,0x9f9e96,0xc0ad94,0x96948b][i];
   const accent=[0xb72734,0x206956,0xe29b26,0x26598b][i];
   function add(g,color,xyz,scale,q=new T.Quaternion()){
     const matrix=new T.Matrix4().compose(V(...xyz),q,V(...scale));
     const n=new T.Matrix3().getNormalMatrix(matrix),v=V(),c=new T.Color(color);
     for(let k=0;k<(g.index?.count??g.attributes.position.count);k++){
       const j=g.index?g.index.getX(k):k;
       pos.push(...v.fromBufferAttribute(g.attributes.position,j).applyMatrix4(matrix).toArray());
       norm.push(...v.fromBufferAttribute(g.attributes.normal,j).applyNormalMatrix(n).toArray());
       rgb.push(c.r,c.g,c.b);
     }
   }
   const box=(c,x,y,z,w,h,d,angle=0)=>add(cube,c,[x,y,z],[w,h,d],new T.Quaternion().setFromAxisAngle(V(1,0,0),angle));
   function rod(c,a,b,r){
     const u=V(...a),d=V(...b).sub(u),h=d.length();
     add(tube,c,u.addScaledVector(d,.5).toArray(),[r,h,r],new T.Quaternion().setFromUnitVectors(up,d.normalize()));
   }
   const tint=(c,s)=>new T.Color(c).multiplyScalar(s);
   if(kind==='bench'){
     for(const x of [-.68,.68]){
       for(const z of [-.19,.19]){
         box(iron,x,.023,z,.14,.046,.15);
         rod(iron,[x,.04,z],[x,.44,z*.84],.033);
       }
       box(iron,x,.428,0,.074,.055,.54);
       rod(iron,[x,.4,-.17],[x,.95,-.31],.032);
       rod(iron,[x,.45,.187],[x,.682,.187],.023);
       rod(iron,[x,.68,.19],[x,.68,-.25],.023);
       box(wood,x,.704,0,.078,.028,.44);
     }
     for(let j=0;j<5;j++)box(tint(wood,.82+rnd()*.3),0,.473,.204-j*.102,1.88,.04,.092);
     for(let j=0;j<3;j++){
       const y=.59+j*.143,z=-.17-j*.036;
       box(tint(wood,.84+rnd()*.25),0,y,z,1.88,.116,.044,-.25);
       for(const x of [-.68,.68])rod(0x9b9686,[x,y,z+.018],[x,y,z+.029],.012);
     }
   }else if(kind==='flowers'){
     for(const x of [-.49,.49])box(iron,x,.049,0,.14,.098,.5);
     box(0x403229,0,.279,0,1.32,.37,.45);
     for(const side of [-1,1]){
       for(let j=0;j<4;j++)box(tint(wood,.84+rnd()*.25),0,.146+j*.1,side*.245,1.38,.093,.042);
       for(const x of [-.58,.58])box(iron,x,.298,side*.27,.043,.4,.014);
       box(wood,side*.686,.298,0,.055,.403,.53);
     }
     for(let j=0;j<48;j++){
       const x=(rnd()-.5)*1.25,z=(rnd()-.5)*.43,y=.63+.19*rnd();
       for(let l=0;l<5;l++){
         const a=l*1.257+j,tilt=rnd()*1.7-.85;
         const q=new T.Quaternion().setFromEuler(new T.Euler(0,a,tilt,'YXZ'));
         add(bud,tint(0x387225,.44+rnd()),[x+.073*Math.cos(a),.48+rnd()*(y-.52),z-.073*Math.sin(a)],[.108,.019,.052],q);
       }
       rod(0x496d2a,[x,.46,z],[x,y,z],.005);
       const color=rnd()<.22?0xfff2d2:[0xff143c,0xa569fa,0xffb028,0xef559c][i];
       for(let k=0;k<4;k++)add(bud,color,[x+.037*Math.sin(k*1.57),y+.025,z+.037*Math.cos(k*1.57)],[.034,.029,.035]);
       add(bud,0xffda49,[x,y+.05,z],[.017,.02,.017]);
     }
   }else if(kind==='shade'){
     // Through the centre of a café table. Alternating stitched panels and scalloped hem.
     rod(iron,[0,0,0],[0,2.84,0],.024);
     add(bud,iron,[0,2.86,0],[.048,.065,.048]);
     const at=(a,r,h)=>[Math.cos(a)*r,h,Math.sin(a)*r];
     for(let j=0;j<12;j++){
       const a=j*Math.PI/6,b=a+Math.PI/6,c=(j%2&&i!==1)?0xffefd0:accent;
       const A=at(a,1.28,2.32),B=at(b,1.28,2.32),mid=at((a+b)/2,1.22,2.11);
       rod(0xe4d5ba,[0,2.78,0],at(a,1.26,2.293),.012);
       rod(iron,[0,2.16,0],at(a,.73,2.53),.011);
       const g=new T.BufferGeometry();
       g.setAttribute('position',new T.Float32BufferAttribute([0,2.81,0,...A,...B,...A,...mid,...B,
         ...A,...at(a,1.28,2.18),...mid,...mid,...at(b,1.28,2.18),...B],3));
       g.computeVertexNormals();add(g,c,[0,0,0],[1,1,1]);g.dispose();
     }
   }else{
     box(stone,0,.08,0,1.9,.16,1.08);
     for(const side of [-1,1]){
       box(stone,side*.84,.338,0,.14,.36,1);
       box(stone,0,.338,side*.428,1.55,.36,.14);
       box(tint(stone,1.13),0,.549,side*.43,1.88,.065,.175);
       box(tint(stone,1.13),side*.85,.549,0,.17,.065,.688);
     }
     box(0x438f91,0,.44,0,1.55,.024,.72);
     for(let j=0;j<5;j++)box(tint(stone,.85+rnd()*.23),0,.677+j*.18,-.399,.52,.176,.25);
     box(stone,0,1.54,-.399,.62,.109,.33);
     rod(0x765627,[0,1.24,-.29],[0,1.24,.083],.041);
     rod(0xa4864c,[0,1.24,-.26],[0,1.24,-.21],.101);
     rod(0x74512e,[0,1.26,.066],[0,1.15,.066],.038);
     rod(0xa6e5ec,[0,1.15,.066],[0,.453,.066],.014);
     for(const r of [.06,.12,.19]){
       const ring=new T.TorusGeometry(r,.004,4,22);
       add(ring,0x9bd5d3,[0,.454,.066],[1,1,1],new T.Quaternion().setFromAxisAngle(V(1,0,0),1.571));ring.dispose();
     }
   }
   const g=new T.BufferGeometry();
   for(const [name,data] of [['position',pos],['normal',norm],['color',rgb]])g.setAttribute(name,new T.Float32BufferAttribute(data,3));
   if(kind==='fountain'){
     const uv=[];
     for(let j=0;j<pos.length;j+=3){
       const [x,y,z]=pos.slice(j,j+3);
       uv.push(...(Math.abs(norm[j])>.65?[z,y]:Math.abs(norm[j+1])>.65?[x,z]:[x,y]));
     }
     g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   }
   return g;
 }
 function make(kind,variant=0){
   if(!Object.hasOwn(sites,kind)||!Number.isInteger(variant)||variant<0||variant>3)throw RangeError('Unknown village design');
   const key=kind+variant;
   if(!cache.has(key))cache.set(key,sculpt(kind,variant));
   const obj=new T.Mesh(cache.get(key),kind==='fountain'?limestone:paint);
   if(kind==='fountain'){
     for(let j=0;j<3;j++){
       const wave=new T.Mesh(ripple,water);
       wave.rotation.x=Math.PI/2;wave.position.set(0,.454,.066);
       wave.userData.sharedGeometry=true;obj.add(wave);
     }
     obj.userData.update=seconds=>obj.children.slice(0,3).forEach((wave,j)=>{
       const phase=(seconds*.76+j/3)%1;
       wave.scale.setScalar(.016+.234*phase);
       wave.position.y=.454-.008*Math.pow(phase,6);
     });
     obj.userData.update(0);
   }
   obj.name=key;obj.userData.sharedGeometry=true;obj.castShadow=obj.receiveShadow=true;
   return obj;
 }
 return {make,dispose(){for(const g of [...cache.values(),cube,tube,bud])g.dispose();cache.clear();paint.dispose();grain.dispose();limestone.dispose();ripple.dispose();water.dispose();}};
}
