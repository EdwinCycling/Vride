// Authored low-cost sheep silhouettes for existing roadside wildlife placements.
// A single shared vertex-colour material and six meshes match the old draw count.
// No new models are fetched and no world position, collision or wildlife schedule changes.
const COATS=[{wool:0xe6ddc9,head:0x514b43,ear:0x65594e,leg:0x60594d},{wool:0xe8e5da,head:0xaaa18e,ear:0x927c70,leg:0x80796b},{wool:0xc9c4b5,head:0x433f37,ear:0x655a4e,leg:0x504b43}];
export function packed(T,parts){const ps=[],ns=[],cs=[],idx=[];for(const p of parts){
 const g=p.shape==='box'?new T.BoxGeometry(1,1,1):p.shape==='leg'?new T.CylinderGeometry(.80,1,1,8):new T.SphereGeometry(1,p.seg??12,p.rows??8),pos=g.attributes.position;
 if(p.wool){for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),n=1+.040*Math.sin(16*x+13*y)*Math.cos(15*z-9*y)+.027*Math.sin(27*z-22*x+17*y);pos.setXYZ(i,x*n,y*n,z*n);}pos.needsUpdate=true;g.computeVertexNormals();}
 g.scale(...p.scale);if(p.rx)g.rotateX(p.rx);if(p.rz)g.rotateZ(p.rz);if(p.ry)g.rotateY(p.ry);g.translate(...p.at);
 const a=g.attributes.position,n=g.attributes.normal,c=new T.Color(p.color),off=ps.length/3;
 for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),shade=p.wool ? .94+.07*Math.sin(x*46+z*34)*Math.cos(y*41)+.04*Math.sin(z*61+y*38):1;ps.push(x,y,z);ns.push(n.getX(i),n.getY(i),n.getZ(i));cs.push(Math.min(1,c.r*shade),Math.min(1,c.g*shade),Math.min(1,c.b*shade));}
 for(let i=0;i<g.index.count;i++)idx.push(g.index.getX(i)+off);g.dispose();}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setAttribute('normal',new T.Float32BufferAttribute(ns,3));g.setAttribute('color',new T.Float32BufferAttribute(cs,3));g.setIndex(idx);g.computeBoundingBox();g.computeBoundingSphere();return g;}
const sphere=(color,at,scale,extra={})=>({color,at,scale,...extra});
function makeCoat(T,c){
 const wool=(at,scale,extra={})=>sphere(c.wool,at,scale,{wool:true,...extra});
 const body=packed(T,[wool([0,.63,-.01],[.29,.264,.51],{seg:16,rows:10}),wool([0,.665,.235],[.255,.270,.26],{seg:11,rows:7}),wool([0,.61,-.32],[.225,.237,.235],{seg:11,rows:7}),wool([0,.565,-.54],[.075,.135,.10],{rx:-.32,seg:8,rows:5}),sphere(c.head,[0,.64,.36],[.14,.19,.16],{seg:8,rows:6})]);
 const head=packed(T,[sphere(c.head,[0,.015,.11],[.112,.14,.192],{seg:12,rows:8}),sphere(c.ear,[0,-.055,.255],[.089,.075,.105],{seg:8,rows:6}),wool([0,.112,.040],[.12,.10,.138],{seg:8,rows:6}),...[-1,1].flatMap(sign=>[sphere(c.ear,[sign*.146,.047,.032],[.122,.040,.048],{rz:-sign*.25,seg:8,rows:5}),sphere(c.head,[sign*.151,.034,.052],[.082,.022,.032],{rz:-sign*.25,seg:7,rows:4}),sphere(0x28251f,[sign*.102,.036,.152],[.021,.020,.023],{seg:6,rows:4}),sphere(0x292621,[sign*.043,-.063,.345],[.018,.012,.008],{seg:6,rows:3})])]);
 const leg=packed(T,[wool([0,-.052,0],[.073,.115,.074],{seg:7,rows:4}),{shape:'leg',color:c.leg,at:[0,-.22,.002],scale:[.043,.335,.045]},sphere(c.head,[0,-.343,.006],[.046,.072,.054],{seg:6,rows:4}),{shape:'box',color:0x37332d,at:[-.027,-.412,.013],scale:[.051,.077,.106]},{shape:'box',color:0x3e3931,at:[.027,-.412,.013],scale:[.051,.077,.106]}]);
 return {body,head,leg};
}
export function createSheepVisualKit(T){
 let coats=null,material=null;
 function prime(){if(coats)return;coats=COATS.map(c=>makeCoat(T,c));material=new T.MeshStandardMaterial({name:'Shared sheep fleece and hoof tones',vertexColors:true,roughness:.96,metalness:0});}
 return {mount(random=Math.random){prime();const size=.86+random()*.27,variant=Math.min(COATS.length-1,Math.floor(random()*COATS.length)),phase=random()*Math.PI*2,coat=coats[variant],root=new T.Group();root.name='vRide detailed procedural sheep';root.scale.setScalar(size);
   const fleece=new T.Mesh(coat.body,material);fleece.name='Sheep fleece and tail';root.add(fleece);
   const head=new T.Group();head.name='Sheep grazing head pivot';head.position.set(0,.70,.38);root.add(head);const face=new T.Mesh(coat.head,material);face.name='Sheep face ears muzzle eyes';head.add(face);
   const legs=[];for(const x of [-.14,.14])for(const z of [-.27,.26]){const joint=new T.Group();joint.position.set(x,.46,z);root.add(joint);const leg=new T.Mesh(coat.leg,material);leg.name='Sheep leg and cloven hoof';joint.add(leg);legs.push(joint);}
   return {body:root,animate(time){const graze=Math.max(0,Math.sin(time*.49+phase)),g=graze*graze;head.position.y=.70-.20*g;head.rotation.x=.07+.85*g;head.rotation.y=.07*Math.sin(time*.73+phase);for(let i=0;i<legs.length;i++)legs[i].rotation.x=Math.sin(time*1.6+i*Math.PI+phase)*.07;}};
  }};
}
