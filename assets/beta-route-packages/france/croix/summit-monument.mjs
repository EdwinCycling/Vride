// Independent vRide model of the Savoie summit cross. Feature anchor: OSM 2321104224,
// source reference PA73000006, historic shape checked against Florian Pépellin's
// "Croix et socle du col de la Croix de Fer.JPG", CC BY-SA 3.0. No bitmap is shipped.
// Form is illustrative, placed at the mapped point; original dimensions/orientation
// are not a survey. This scenery has no collision or influence on a route.
export const CROIX_MONUMENT_XZ=Object.freeze([2024.7339410533896,1146.7353904070333]);
export const CROIX_MONUMENT_ORIGINAL='https://commons.wikimedia.org/wiki/File:Croix_et_socle_du_col_de_la_Croix_de_Fer.JPG';
export const CROIX_MONUMENT_LICENSE='https://creativecommons.org/licenses/by-sa/3.0/';

export function makeCroixMonument(T,{ground,makeStoneTexture}={}){
 const [x,z]=CROIX_MONUMENT_XZ,y=ground?.(x,z);
 if(!Number.isFinite(y))throw new Error('Unmeasured monument footing');
 const group=new T.Group();
 group.name='Croix du col de la Croix de Fer';
 group.position.set(x,y+.018,z); group.rotation.y=-.43;
 group.userData={visualOnly:true,collision:false,modelLicence:CROIX_MONUMENT_LICENSE,source:'OpenStreetMap 2321104224 / POP PA73000006'};
 const darkStone=new T.MeshStandardMaterial({color:0x797970,map:makeStoneTexture?.('dark'),roughness:.96});
 const plinthStone=new T.MeshStandardMaterial({color:0x969088,map:makeStoneTexture?.('warm'),roughness:1});
 const iron=new T.MeshStandardMaterial({color:0x272531,metalness:.65,roughness:.55});
 function profile(coords,m,segments=12){const g=new T.LatheGeometry(coords.map(p=>new T.Vector2(...p)),segments);return mesh(g,m);}
 function mesh(g,m){
  const o=new T.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;group.add(o);return o;
 }
 profile([[0,0],[.95,0],[.98,.11],[.84,.22],[.72,.24],[.69,.34],[.53,.39],[.5,.44],[0,.44]],darkStone,12);
 const column=mesh(new T.CylinderGeometry(.197,.242,1.58,4,1),darkStone);column.position.y=1.22;column.rotation.y=Math.PI/4;
 profile([[0,1.97],[.25,1.97],[.24,2.1],[.202,2.45],[.18,2.48],[.18,2.54],[.13,2.59],[.115,2.69],[.14,2.72],[.155,2.79],[.14,2.86],[0,2.9]],plinthStone,11);
 // The crest has hollow fleur-like tips and an open outline rather than a solid flat cross.
 const path=new T.CurvePath();
 const v=(x,y)=>new T.Vector3(x,2.91+y,0);
 let px=0,py=0;
 const line=(x,y)=>{path.add(new T.LineCurve3(v(px,py),v(x,y)));px=x;py=y;};
 const q=(cx,cy,x,y)=>{path.add(new T.QuadraticBezierCurve3(v(px,py),v(cx,cy),v(x,y)));px=x;py=y;};
 line(0,.098);q(.115,.12,.08,.185);q(.039,.20,.045,.24);line(.045,.382);q(.06,.408,.095,.408);
 line(.27,.408);q(.30,.408,.31,.378);q(.405,.325,.425,.43);q(.415,.51,.345,.48);
 q(.31,.459,.29,.458);line(.085,.458);q(.05,.458,.045,.486);line(.045,.69);
 q(.11,.715,.07,.758);q(.049,.774,.025,.767);q(.075,.802,.042,.822);q(0,.861,-.033,.82);q(-.064,.799,-.025,.766);
 q(-.103,.784,-.093,.723);line(-.055,.694);line(-.055,.484);q(-.06,.457,-.093,.454);line(-.26,.454);
 q(-.30,.452,-.32,.481);q(-.398,.515,-.413,.444);q(-.414,.36,-.345,.372);q(-.31,.377,-.292,.404);
 line(-.091,.405);q(-.06,.408,-.058,.379);line(-.06,.244);q(-.059,.208,-.087,.195);q(-.122,.132,-.029,.106);line(-.029,.006);
 mesh(new T.TubeGeometry(path,140,.012,6,false),iron);
 for(const side of [-1,1]){
  const ring=mesh(new T.TorusGeometry(.030,.010,6,16),iron);ring.position.set(side*.435,3.346,0);
 }
 const brace=mesh(new T.CylinderGeometry(.012,.012,.28,7),iron);brace.position.set(-.04,.59,-.19);brace.rotation.z=-.42;
 return group;
}

export function monumentStoneTexture(THREE,kind,document){
 const a=document.createElement('canvas');a.width=a.height=256;
 const c=a.getContext('2d');const dark=kind==='dark';
 let state=172463;
 const rand=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296;};
 c.fillStyle=dark?'#a1a39a':'#bfb1a5';c.fillRect(0,0,256,256);
 for(let i=0;i<10500;i++){
  const g=Math.floor(95+rand()*120),alpha=.12+rand()*.28;
  c.fillStyle='rgba('+g+','+(g-3)+','+(g-8)+','+alpha+')';
  c.fillRect(rand()*256,rand()*256,.5+rand()*3,.5+rand()*2);
 }
 if(dark)for(let i=0;i<155;i++){
  const x=rand()*256,y=rand()*256;
  if(Math.sin(x*.027)+Math.cos(y*.051)<.45)continue;
  c.fillStyle=i%2?'rgba(147,93,43,0.44)':'rgba(183,125,56,0.36)';
  c.beginPath();c.ellipse(x,y,1+rand()*4,.8+rand()*2,rand()*3,0,Math.PI*2);c.fill();
 }
 const t=new THREE.CanvasTexture(a);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
