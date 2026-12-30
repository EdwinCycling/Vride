// Y up, metres, front towards +Z. One shared mesh per rigid assembly.
export const lifeSites={
 briefing:['cross',3.3,2.4,1.65,50000],
 bikes:['cafe',2.4,1.8,1.35,250],
 stall:['square',3.4,2.5,2.85,650],
 hay:['field',4,2.2,1.8,360],
 pasture:['meadow',6.5,1,1.4,170],
 cairn:['trail',2.3,1.3,2.65,420],
 camper:['parking',5.9,2.7,3.35,900],
 stump:['forest',2.1,1.9,1.45,70],
 footbridge:['stream',4.7,1.9,1.6,650],
 windsock:['pass',4.6,4.6,4.3,1600],
 photographer:['event',1.8,1.8,2.1,310]
};
export function planLife(segment,points){
 if(!segment)throw Error('Missing segment');
 const selected=[],history=new Map();
 for(const p of [...points].sort((a,b)=>a.station-b.station||a.side-b.side||String(a.kind).localeCompare(String(b.kind)))){
   if(!Object.hasOwn(lifeSites,p.kind))continue;
   const [place,w,d,h,gap]=lifeSites[p.kind],last=history.get(p.kind);
   if(p.place!==place||![1,-1].includes(p.side)||p.clear!==true||p.grounded!==true||p.visible!==true||
     ![p.x,p.z,p.station,p.width,p.depth,p.height,p.relief].every(Number.isFinite)||
     p.station<0||p.width<w||p.depth<d||p.height<h||p.relief<0||p.relief>.05||
     (p.kind==='briefing'&&(last||p.fenced!==true||p.special!==true))||
     (p.kind==='footbridge'&&p.banks!==true)||(p.kind==='photographer'&&p.fenced!==true)||
     (last&&p.station-last.station<last.spacing))continue;
   const radius=Math.hypot(w,d)/2;
   if(selected.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<radius+q.radius+.35))continue;
   let seed=2166136261;
   for(const c of [segment,p.kind,p.station,p.side].join('/'))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
   const variant=last?(last.variant+1+seed%3)%4:seed%4;
   const item={...p,variant,radius,spacing:gap*(1+seed/4294967296*.8)};
   history.set(p.kind,item);selected.push(item);
 }
 return selected;
}

export function createRouteLife(T){
 const cache=new Map(),paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.72});
 // Surface codes travel with each vertex, keeping the existing single draw per assembly.
 paint.customProgramCacheKey=()=> 'route-life-finish-v1';
 paint.onBeforeCompile=shader=>{
   const channel='varying vec3 localPoint; varying float surfaceCode;\n';
   shader.vertexShader=channel+'attribute float finishId;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nlocalPoint=position; surfaceCode=finishId;');
   shader.fragmentShader=channel+shader.fragmentShader
     .replace('#include <color_fragment>',`
       #include <color_fragment>
       vec3 q=localPoint;
       float code=floor(surfaceCode+.5);
       float distFade=1.-smoothstep(.002,.012,length(fwidth(q)));
       if(code==1. || code==2.){
         float u=code==1.?q.x:q.y;
         float v=(code==1.?q.y+q.z:q.x+q.z);
         float grain=sin(233.*v+3.*sin(4.5*u+24.*v)+1.8*sin(9.*u+v*40.));
         diffuseColor.rgb*=.87+.09*sin(v*64.+sin(u*6.))+distFade*(.115*grain+.032*sin(679.*v+grain*5.));
       }else if(code==3.){
         float band=smoothstep(.04,.12,abs(fract(.76*q.x-.48*q.y)-.45));
         diffuseColor.rgb=mix(vec3(.021,.044,.058),vec3(.18,.31,.405),smoothstep(1.59,2.24,q.y));
         diffuseColor.rgb+=.064*(1.-band);
       }else if(code==4.){
         diffuseColor.rgb*=.94+distFade*(.075*sin(788.*q.y)*cos(655.*(q.x+q.z)));
       }else if(code==5.){
         float hair=sin(952.*(q.x+.32*q.z)+2.*sin(30.*q.y+q.x*70.));
         diffuseColor.rgb*=.94+distFade*.17*hair;
       }
     `)
     .replace('#include <roughnessmap_fragment>',`
       #include <roughnessmap_fragment>
       if(code==3.)roughnessFactor=.16;
       if(code==5.)roughnessFactor=.54;
       if(code==6.)roughnessFactor=.31;
       if(code==4.)roughnessFactor=.91;
     `)
     .replace('#include <metalnessmap_fragment>',`
       #include <metalnessmap_fragment>
       if(code==6.)metalnessFactor=.48;
     `);
 };
 const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,14,10),stone=new T.DodecahedronGeometry(1),
 cylinder=new T.CylinderGeometry(1,1,1,12),ring=new T.TorusGeometry(1,.045,6,40);
 const V=(...a)=>new T.Vector3(...a),up=V(0,1,0);
 const steel=0x9ca6a6,dark=0x20232b,cream=0xffeed1,oak=0xab6d3c,gold=0xfeb72b,navy=0x172b43;
 function make(kind,i=0){
   if(!Object.hasOwn(lifeSites,kind)||!Number.isInteger(i)||i<0||i>3)throw RangeError('Design');
   const root=new T.Group(),moves=[],accent=[0xc23728,0x296953,0x2479ac,0xe29b2d][i];
   root.name=kind;
   function batch(name,build,x=0,y=0,z=0){
     const key=kind+i+name;
     if(!cache.has(key)){
       const pos=[],rgb=[],normal=[],finishes=[],v=V();
       function add(g,c,p,s,q){
         const timber=kind==='footbridge'||kind==='pasture'||c===oak||c===0xb87a40||c===0xca874d||c===0x865132;
         const fur=kind==='briefing'&&name.startsWith('head')&&s[0]>.026&&c!==0x181519&&c!==0x482918;
         const cloth=kind==='photographer'&&(c===accent||c===navy||c===0x33404d)||kind==='windsock'&&name==='cloth'||kind==='stall'&&(c===accent||c===cream)||name.startsWith('jacket')&&c===navy;
         const finish=c===steel?6:c===0x405969?3:timber?(s[1]>s[0]?2:1):cloth?4:fur?5:0;
         const m=new T.Matrix4().compose(V(...p),q||new T.Quaternion(),V(...s)),n=new T.Matrix3().getNormalMatrix(m),a=g.attributes,col=new T.Color(c);
         for(let j=0;j<(g.index?.count??a.position.count);j++){
           const k=g.index?g.index.getX(j):j;
           v.fromBufferAttribute(a.position,k).applyMatrix4(m).toArray(pos,pos.length);
           v.fromBufferAttribute(a.normal,k).applyNormalMatrix(n).toArray(normal,normal.length);
           col.toArray(rgb,rgb.length);finishes.push(finish);
         }
       }
       const rot=(a,b,c)=>new T.Quaternion().setFromEuler(new T.Euler(a,b,c));
       const box=(c,x,y,z,w,h,d,a=0,b=0,r=0)=>add(cube,c,[x,y,z],[w,h,d],rot(a,b,r));
       const ball=(c,x,y,z,w,h=w,d=w,r=0,a=0)=>add(sphere,c,[x,y,z],[w,h,d],rot(a,0,r));
       function rod(c,a,b,r){
         const p=V(...a),u=V(...b).sub(p),l=u.length();
         add(cylinder,c,p.addScaledVector(u,.5).toArray(),[r,l,r],new T.Quaternion().setFromUnitVectors(up,u.normalize()));
       }
       build({box,ball,rod,add,rot});
       const g=new T.BufferGeometry();
       for(const [k,a] of [['position',pos],['normal',normal],['color',rgb]])g.setAttribute(k,new T.Float32BufferAttribute(a,3));
       g.setAttribute('finishId',new T.Float32BufferAttribute(finishes,1));
       cache.set(key,g);
     }
     const part=new T.Mesh(cache.get(key),paint);
     part.castShadow=part.receiveShadow=true;part.position.set(x,y,z);part.name=name;
     part.userData.sharedGeometry=true;root.add(part);return part;
   }
   const sides=[-1,1];
   if(kind==='briefing'){
     batch('table',({box,rod,ball})=>{
       for(const side of sides){
         for(const z of [.22,.74])rod(0x324935,[side*.87,.014,z],[side*.82,.66,.48],.035);

         for(let k=0;k<4;k++)box(oak,side*.89,.05+k*.096,.102,.55,.08,.028);
       }
       for(let j=0;j<5;j++)box(j%2?0xb87a40:0xca874d,0,.68,.19+j*.145,2.28,.062,.141);
       box(navy,0,.53,.842,1.76,.285,.025);
       ball(0xc87e32,.56,.77,.52,.345,.062,.071,-.035);
       for(let j=0;j<5;j++)ball(0xffcd75,.34+j*.1,.828-j*.004,.531,.017,.007,.054,0,.28);
       box(0x704627,0,.955,.23,.49,.375,.026,-.32);
       box(cream,0,.96,.248,.433,.32,.009,-.32);
       box(steel,0,1.116,.201,.135,.049,.028,-.32);
       for(let j=0;j<5;j++)box(navy,-.02,.87+j*.04,.284-j*.013,.31-j*.026,.005,.006);
       ball(steel,-.34,.807,.61,.094,.094,.03);
       ball(cream,-.34,.807,.633,.08,.08,.01);
       rod(dark,[-.34,.807,.645],[-.34,.864,.645],.004);
       rod(dark,[-.34,.807,.645],[-.302,.788,.645],.004);
       box(steel,-.34,.904,.61,.034,.02,.025);
     });
     for(const [j,x] of [-.89,0,.89].entries()){
       const fur=[0x4c3021,0x16171a,0x9d4c21][j],tan=[0x976548,0xb66b35,0xc5783f][j],y=j===1?1.34:1.075;
       batch('jacket'+j,({ball,box,rod})=>{
         const floor=j===1?0:.38;
         if(j===1)box(0x67452b,x,.19,-.18,.51,.38,.49);
         else box(0x67452b,x,.19,-.18,.53,.38,.55);
         ball(fur,x,.57,-.18,.21,.19,.24);
         ball(navy,x,(y+.43)/2,-.146,.223,(y-.32)/2,.208);
         for(const s of sides){
           ball(fur,x+s*.134,Math.max(floor,.38)+.042,-.015,.071,.042,.101);
           rod(0x203951,[x+s*.161,y-.243,-.107],[x+s*.175,y-.352,.103],.074);
           ball(tan,x+s*.175,y-.35,.147,.061,.052,.082);
         }
         ball(0x314963,x,y-.158,-.14,.238,.084,.219);
         for(let k=0;k<3;k++)ball(steel,x,y-.205-k*.067,.056,.013);
       });
       const head=batch('head'+j,({ball})=>{
         ball(fur,0,.037,0,.184,.174,.198);
         ball(tan,0,-.04,.168,.104,.082,.182);
         ball(fur,0,.003,.151,.093,.074,.148);
         ball(0x181519,0,-.018,.344,.068,.046,.039);
         for(const side of sides){
           ball(0x39211a,side*.123,-.079,.242,.005);
           ball(0x39211a,side*.12,-.067,.262,.004);
           ball(0x39211a,side*.115,-.082,.27,.005);
         }
         ball(0x211c1a,0,-.092,.271,.075,.009,.063);
         for(const s of sides){
           ball(fur,s*.188,-.073,-.018,.086,.238,.115,s*.18);
           ball(0x141519,s*.032,-.019,.375,.013,.008,.009);
           ball(tan,s*.086,.109,.149,.036,.018,.016,-s*.2);
           ball(0x482918,s*.088,.048,.173,.038,.036,.025);
           ball(0x100f10,s*.088,.05,.193,.026,.027,.014);
           ball(0xffffff,s*.088-.008,.061,.206,.007);
           ball(tan,s*.062,-.052,.262,.064,.045,.072);
         }
       },x,y,-.089);
       moves.push(t=>{head.rotation.y=-x*.32+Math.sin(t*1.25+j*2)*.24;head.rotation.z=.12*Math.sin(t*.8+j);head.rotation.x=.07+Math.sin(t*1.13+j)*.10});
     }
     if(typeof document!=='undefined'){
       const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160;
       const c=canvas.getContext('2d');c.fillStyle='#102839';c.fillRect(0,0,1024,160);
       c.fillStyle='#ffc439';c.fillRect(0,143,1024,17);c.fillStyle='#faf9ed';c.font='italic 900 101px Arial';c.textAlign='center';c.fillText('IS HET AL KOERS?',512,108,960);
       const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
       const sign=new T.Mesh(new T.PlaneGeometry(1.75,.28),new T.MeshStandardMaterial({map}));
       sign.position.set(0,.53,.857);root.add(sign);
       root.userData.release=()=>{sign.geometry.dispose();map.dispose();sign.material.dispose()};
     }
   }else if(kind==='windsock'){
     batch('mast',({rod,box})=>{box(steel,0,.05,0,.34,.1,.34);rod(steel,[0,0,0],[0,3.65,0],.042)});
     const sock=batch('cloth',({rod})=>{
       for(let k=0;k<7;k++)rod(k%2?cream:0xf5551e,[.06+k*.25,0,0],[.31+k*.25,0,0],.236-.021*k);
     },0,3.57,0);
     moves.push((t,wind,bearing)=>{sock.rotation.order='YXZ';sock.rotation.y=bearing+.12*Math.sin(t*1.6)*wind;sock.rotation.z=-1.24+wind*(1.07+.08*Math.sin(t*3))});
   }else batch('main',({box,ball,rod,add,rot})=>{
     if(kind==='bikes'){
       for(const z of [-.42,.42]){
         for(const x of [-.48,.48])rod(steel,[x,0,z],[x,.79,z],.028);
         rod(steel,[-.48,.79,z],[.48,.79,z],.028);
         const c=z>0?accent:dark,b=z+.059;
         for(const x of [-.512,.512]){
           add(ring,0x151719,[x,.345,b],[.33,.33,.33]);
           add(ring,0x34363c,[x,.345,b],[.303,.303,.38]);
           for(let k=0;k<16;k++)rod(steel,[x,.345,b],[x+.30*Math.sin(k*.393),.345+.30*Math.cos(k*.393),b],.002);
           ball(steel,x,.345,b,.028);
         }
         const links=[[-.512,.345],[-.196,.805],[-.085,.27],[.353,.76],[.385,.645],[.512,.345]];
         for(const [a,d] of [[0,1],[0,2],[1,2],[1,3],[2,4],[3,4],[4,5]])rod(c,[...links[a],b],[...links[d],b],a===0?.013:.023);
         rod(dark,[-.195,.80,b],[-.229,.96,b],.016);
         ball(dark,-.215,.962,b,.122,.025,.062);
         rod(dark,[.35,.76,b],[.435,.862,b],.018);
         rod(dark,[.435,.862,b-.195],[.435,.862,b+.195],.014);
         for(const s of sides){
           const u=b+.19*s;
           rod(dark,[.43,.862,u],[.525,.81,u],.017);
           rod(dark,[.525,.81,u],[.505,.728,u],.017);
           rod(dark,[.505,.728,u],[.413,.711,u],.017);
         }
         add(ring,steel,[-.085,.27,b+.033],[.09,.09,.16]);
         for(const a of sides){
           rod(dark,[-.085,.27,b+a*.048],[-.045,.27+a*.153,b+a*.048],.013);
           box(dark,-.045,.27+a*.153,b+a*.08,.077,.022,.092);
         }
         rod(cream,[.016,.45,b],[.126,.579,b],.036);
         rod(dark,[.124,.577,b],[.14,.596,b],.025);
         for(const a of [-1,1])rod(steel,[-.512,.345,b+.033],[-.085,.27+a*.09,b+.033],.004);
       }
     }else if(kind==='stall'){
       for(const x of sides)for(const z of sides)rod(steel,[x*1.35,0,z*.8],[x*1.35,2.25,z*.8],.032);
       for(let j=0;j<12;j++){
         const x=-1.375+j*.25,c=j%2?cream:accent;
         for(const s of sides)box(c,x,2.43,s*.51,.25,.043,1.12,s*.401);
         box(c,x,2.11,1.02,.25,.24,.028);
       }
       box(oak,0,.47,.42,2.61,.94,.85);
       for(let j=0;j<9;j++)box(j%2?cream:accent,(j-4)*.29,.49,.856,.29,.88,.015);
       for(let j=0;j<4;j++){
         const x=(j-1.5)*.62;
         box(0x865132,x,.996,.42,.59,.13,.69);
         for(let k=0;k<20;k++)ball([0xd6371b,0x79a231,0xf9851a,0x872b45][j],x+(k%4-1.5)*.134,1.09+.013*Math.sin(k),.15+.13*Math.floor(k/4),.069);
       }
     }else if(kind==='hay'){
       for(const x of [-.96,.96]){
         const r=.68+(x>0?i*.035:0);
         rod(0xcb9b49,[x,r,-.66],[x,r,.66],r);
         for(const z of [-.41,.41])rod(0x937233,[x,r,z],[x,r,z+.025],r+.0001);
         for(let j=1;j<=9;j++)add(ring,j%2?0xb78135:0xe6bc69,[x,r,.661],[r*j*.1,r*j*.1,.18]);
       }
     }else if(kind==='pasture'){
       for(let k=-2;k<=2;k++)box([oak,0x906e51,0x826149,0x9b7856][i],k*1.5,.62,0,.127,1.24,.13);
       for(const h of [.46,.94])box(0x926041,0,h,.08,6.14,.135,.06);
     }else if(kind==='cairn'||kind==='stump'){
       if(kind==='cairn'){
         rod(oak,[.35,0,0],[.35,2.52,0],.061);
         for(const s of sides){
           const y=2+s*.19;
           box(gold,.35+s*.145,y,.085,.93,.204,.044);
           box(gold,.35+s*.61,y,.085,.144,.144,.044,0,0,.785);
           ball(steel,.35,y,.114,.021);
           for(let j=-1;j<2;j++)box(dark,.35+s*(.49+j*.017),y+j*.03,.111,.04,.025,.01);
         }
         for(let j=0;j<6;j++)add(stone,[0x777166,0x938973,0xb7ae9c][j%3],[-.52+.044*Math.sin(i+j),.116+j*.158-.008*j*j,0],[.43-.055*j,.123-.01*j,.36-.04*j],rot(0,j,0));
       }else{
         rod(0x5b412f,[0,0,0],[0,.58,0],.325);rod(0xc39664,[0,.58,0],[0,.59,0],.292);
         for(let j=0;j<13;j++){
           const a=j*2.4+i,x=Math.sin(a),z=Math.cos(a);
           rod(0x59402a,[x*.28,.32,z*.28],[x*.62,.053,z*.62],.062);
           for(let k=0;k<6;k++)add(stone,k%2?0x688937:0x416838,[x*.655+.08*Math.sin(k),.235+.055*k,z*.65+.08*Math.cos(k)],[.065,.24,.035],rot(.34,a+k,.52));
           ball(j%2?cream:gold,x*.65,.56,z*.65,.034);
         }
       }
     }else if(kind==='camper'){
       for(const s of sides){
         box(dark,0,.495,s*1.107,5.23,.155,.05);
         box(steel,-.38,2.526,s*1.125,4.37,.122,.123);
         for(const x of [-1.57,-.25])box(cream,x,2.201,s*1.155,.995,.075,.025);
         rod(dark,[2.32,1.68,s*1.09],[2.43,1.71,s*1.244],.026);
         box(dark,2.43,1.77,s*1.247,.15,.23,.076);
       }
       box(cream,0,1.48,0,5.25,2.03,2.19);
       box(cream,-.55,2.63,0,4.14,.31,2.18);
       box(steel,-.64,2.846,0,1.14,.16,1.13);
       box(0x405969,2.63,1.907,0,.044,.82,2.04);
       for(const s of sides){
         const z=s*1.112;
         box(accent,0,1.05,z,5.24,.142,.037);
         for(const x of [-1.57,-.25,1.938]){
           box(dark,x,1.917,z,1.084,.78,.062);
           box(0x405969,x,1.92,z+s*.033,.98,.675,.02);
           box(dark,x,1.92,z+s*.05,.039,.692,.013);
         }
         box(steel,.819,1.43,z,.813,1.84,.086);box(cream,.819,1.43,z+s*.05,.74,1.77,.028);
         box(dark,.82,1.987,z+s*.07,.45,.52,.025);
         box(dark,.585,1.35,z+s*.072,.14,.052,.044);
         for(const x of [-1.66,1.74]){
           rod(dark,[x,.418,s*.92],[x,.418,s*1.18],.418);
           for(let j=0;j<8;j++){
             const a=j*Math.PI/4;
             rod(dark,[x+.182*Math.sin(a),.418+.182*Math.cos(a),s*1.201],[x+.182*Math.sin(a),.418+.182*Math.cos(a),s*1.206],.039);
           }
           rod(steel,[x,.418,s*1.17],[x,.418,s*1.20],.245);
           rod(dark,[x,.418,s*1.19],[x,.418,s*1.21],.118);
         }
         box(0xc5251a,-2.576,.799,z+s*.03,.093,.405,.051);
         box(cream,2.65,.91,s*.77,.09,.176,.397);
       }
       box(dark,2.64,.638,0,.15,.22,2.18);
     }else if(kind==='footbridge'){
       for(const side of sides){
         box([oak,0x966145,0xa08465,0x89503c][i],0,.096,side*.64,4.42,.192,.145);
         for(let k=-2;k<=2;k++)box(oak,k*1.06,.806,side*.64,.098,1.218,.098);
         box(0x815439,0,1.387,side*.64,4.41,.097,.123);
         box(oak,0,.847,side*.64,4.39,.068,.07);
       }
       for(let j=-10;j<=10;j++)box(j%2?0xaf794a:[0xbf8f60,0xb38057,0xbf9779,0x995b3d][i],j*.21,.227,0,.202,.07,1.54);
     }else if(kind==='photographer'){
       for(const s of sides){
         ball(dark,s*.19,.067,.06,.082,.067,.163);
         const knee=[s*.147,.471,.074+s*.038];
         rod(0x33404d,[s*.19,.104,0],knee,.078);
         ball(0x33404d,...knee,.083);
         rod(0x33404d,knee,[s*.105,.862,0],.094);
         box(dark,s*.19,.025,.063,.151,.044,.278);
         box(0x414d56,s*.187,.659,.012,.079,.13,.12);
         rod(accent,[s*.193,1.338,0],[s*.30,1.10,.228],.087);
         rod(accent,[s*.30,1.10,.228],[s*.103,1.513,.287],.073);
         ball(0xc48560,s*.103,1.513,.281,.066);
         for(let j=0;j<4;j++)ball(0xce956b,s*.104,1.49+.021*j,.333,.04,.011,.014);
         ball(accent,s*.30,1.10,.228,.088);
         rod(0x1d2634,[s*.15,1.427,.167],[s*.114,1.49,.22],.017);
       }
       ball(accent,0,1.108,0,.224,.348,.156);
       ball(accent,0,1.344,0,.266,.14,.156);
       ball(0x33404d,0,.836,0,.195,.127,.144);
       box(navy,0,.884,.008,.38,.04,.274);
       for(const s of sides){
         rod(navy,[s*.14,1.387,.098],[s*.13,.92,.116],.019);
         box(navy,s*.116,1.008,.145,.116,.111,.038);
         box(cream,s*.116,1.047,.168,.115,.016,.009);
       }
       box(dark,0,1.13,.164,.012,.49,.012);
       box(cream,0,1.217,.174,.132,.093,.014);
       ball(0xc48560,0,1.587,0,.144,.19,.153);
       ball(navy,0,1.712,.016,.16,.098,.17);box(navy,0,1.692,.142,.267,.021,.237);
       box(dark,0,1.581,.219,.264,.17,.138);
       for(const s of sides)ball(0xc48560,s*.145,1.591,0,.023,.045,.032);
       rod(cream,[0,1.575,.264],[0,1.575,.63],.076);
       for(const z of [.32,.43,.48])rod(dark,[0,1.575,z],[0,1.575,z+.02],.079);
       rod(dark,[0,1.575,.589],[0,1.575,.68],.09);
       rod(0x213a50,[0,1.575,.68],[0,1.575,.685],.071);
     }
   });
   root.userData.update=(seconds,wind=.55,bearing=0)=>moves.forEach(fn=>fn(seconds,Math.min(1,Math.max(0,wind)),bearing));
   root.userData.update(0);return root;
 }
 return {make,dispose(){for(const g of [...cache.values(),cube,sphere,stone,cylinder,ring])g.dispose();cache.clear();paint.dispose()}};
}

// Local X spans the measured banks, +Z follows the current.
export function makeBrook(T,width,length){
 if(![width,length].every(x=>Number.isFinite(x)&&x>0))throw RangeError('Water extent');
 const flow=new T.PlaneGeometry(width,length,36,72);
 flow.rotateX(-Math.PI/2);
 const current=new T.Mesh(flow,new T.MeshStandardMaterial({color:0x55969a,roughness:.27,metalness:.18}));

 current.userData.update=t=>{
   const a=flow.attributes.position;
   for(let j=0;j<a.count;j++){
     const x=a.getX(j),z=a.getZ(j);
     a.setY(j,.007*Math.sin(x*9+z*13-t*5)+.006*Math.sin(x*21-z*17+t*7));
   }
   a.needsUpdate=true;flow.computeVertexNormals();
 };

 current.userData.release=()=>{flow.dispose();current.material.dispose()};
 return current;
}

// Shared surface treatment for an already-owned, bank-fitted brook mesh.
// This never creates, displaces or extends water geometry. No flow direction is inferred.
export function applyOwnedBrookRipples(T,material,{x,z,nearMeters=70,farMeters=85}={}){
 if(!material?.isMeshStandardMaterial||![x,z,nearMeters,farMeters].every(Number.isFinite)||nearMeters<=0||farMeters<=nearMeters)throw RangeError('Owned brook material or extent');
 const active={value:0},clock={value:0},origin={value:new T.Vector2(x,z)};
 const before=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>`${key}|owned-brook-ripple-v1`;
 material.onBeforeCompile=function(shader,renderer){
   before.call(this,shader,renderer);
   shader.uniforms.uOwnedBrookActive=active;shader.uniforms.uOwnedBrookTime=clock;shader.uniforms.uOwnedBrookOrigin=origin;
   shader.vertexShader=`uniform vec2 uOwnedBrookOrigin; varying vec2 vOwnedBrook;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>\n   vOwnedBrook=(modelMatrix*vec4(transformed,1.0)).xz-uOwnedBrookOrigin;`);
   shader.fragmentShader=`uniform float uOwnedBrookActive; uniform float uOwnedBrookTime; varying vec2 vOwnedBrook;\n${shader.fragmentShader}`.replace('#include <color_fragment>',`#include <color_fragment>\n   // Three standing waves, irregular intersecting crests. Fade before subpixel aliasing.
   vec2 wbGradient=vec2(0.0); if(uOwnedBrookActive>.5){ vec2 wb=vOwnedBrook; float wt=uOwnedBrookTime;
   vec2 k1=vec2(4.7,2.1),k2=vec2(-2.8,5.9),k3=vec2(10.2,-4.4);
   float p1=dot(wb,k1)+sin(wb.y*1.35)*.6,p2=dot(wb,k2)+cos(wb.x*.9)*.8,p3=dot(wb,k3);
   float a1=cos(wt*1.25),a2=cos(wt*.87+1.6),a3=cos(wt*1.71+.7);
   float fade=1.0-smoothstep(.35,2.25,max(length(dFdx(wb)),length(dFdy(wb)))*7.0);
   float strength=uOwnedBrookActive*fade;
   float ripple=(sin(p1)*a1+sin(p2)*a2*.65+sin(p3)*a3*.22)*.055;
   diffuseColor.rgb*=1.0+strength*ripple; wbGradient=(k1*cos(p1)*a1*.011+k2*cos(p2)*a2*.007+k3*cos(p3)*a3*.002)*strength; }
 `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>\n
   if(uOwnedBrookActive>.5)normal=normalize(normal-(viewMatrix*vec4(wbGradient.x,0.0,wbGradient.y,0.0)).xyz);
 `);
 };
 material.needsUpdate=true;
 return Object.freeze({update(cameraPosition,time,detail=100){
   const d2=(cameraPosition.x-x)**2+(cameraPosition.z-z)**2;
   const detailScale=detail<30?.55:1,near=nearMeters*detailScale,far=farMeters*detailScale;
   const wasActive=active.value>0;
   active.value=d2<=(wasActive?far*far:near*near)?1:0;
   if(active.value&&Number.isFinite(time))clock.value=time;
 },get active(){return active.value===1;},get time(){return clock.value;}});
}
