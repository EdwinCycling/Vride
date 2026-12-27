import { BICYCLE_REAR_AXLE_Z as rearZ, BICYCLE_FRONT_AXLE_Z as frontZ, BICYCLE_TIRE_RADIUS as tyreRadius } from './bicycle-dimensions.js?v=1';
import { resolveRideBike } from './ride-bike-catalog.js?v=1';
// Original vRide sculpt. All dimensions in metres: x across, y up, z forward.
// A single indexed skin combines bike, clothing and rider. No downloaded meshes, photos or logos.
const TAU=Math.PI*2, clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)), mix=(a,b,t)=>a+(b-a)*t;
export const RIDER_BOTTLE={center:[0,.62,-.055],tilt:Math.atan2(-.205+.045,.845-.43)};
export const ONLINE_RIDER_LIMIT=64;
export function pruneRiderCache(models,visible,now,release){
  for(const [id,m] of models){if(visible.has(id))continue;m.root.visible=false;
    if(now-(m.lastSeen??now)>45000){models.delete(id);release(m);}}
  if(models.size>ONLINE_RIDER_LIMIT){const idle=[...models].filter(([id])=>!visible.has(id)).sort((a,b)=>a[1].lastSeen-b[1].lastSeen);
    for(const [id,m] of idle){if(models.size<=ONLINE_RIDER_LIMIT)break;models.delete(id);release(m);}}
}
export function selectRiderDetail(detail,distanceSq){return detail>=75&&distanceSq<18*18?2:detail>=35&&distanceSq<(detail>=75?65:32)**2?1:0;}
const paint={kit:0,ink:1,bib:2,skin:3,skinDark:4,hair:5,helmet:6,visor:7,frame:8,carbon:9,rubber:10,metal:11,shoe:12,sock:13,soft:14,reflect:15,frameAccent:16};
const B={frame:0,body:1,steer:2,crank:3,rear:4,front:5,leg:[{thigh:6,shin:7,shoe:8},{thigh:9,shin:10,shoe:11}],arm:[{upper:12,lower:13,glove:14},{upper:15,lower:16,glove:17}]};
// Hand-cut print: collar facing, climbing sash, woven shadows, lower back pocket seams, front zipper.
// R/G/B encode ink / ambient cloth shading / reflective piping, not preset team logos.
// An original woven club wordmark, drawn on the plate and legible only near the rider.
const glyph={V:['10001','10001','10001','10001','01010','01010','00100'],R:['11110','10001','10001','11110','10100','10010','10001'],I:['111','010','010','010','010','010','111'],D:['11110','10001','10001','10001','10001','10001','11110'],E:['11111','10000','10000','11110','10000','10000','11111'],C:['01111','10000','10000','10000','10000','10000','01111'],L:['10000','10000','10000','10000','10000','10000','11111'],U:['10001','10001','10001','10001','10001','10001','01110'],B:['11110','10001','10001','11110','10001','10001','11110']};
function kitMark(text,u,v,width,height){if(Math.abs(u)>width*.52||Math.abs(v)>height*.51)return 0;let x=(u/width+.5)*Array.from(text).reduce((s,c)=>s+glyph[c][0].length+1,0)-.5-(v/height)*1.3;const row=Math.floor((.5-v/height)*7);for(const char of text){const g=glyph[char];if(x<g[0].length)return row>=0&&row<7&&x>=0&&g[row][Math.floor(x)]==='1'?1:0;x-=g[0].length+1;}return 0;}
function printingPlate(T,full){
  const w=full?768:384,h=full?512:256,p=new Uint8Array(w*h*4),edge=(x,r,feather)=>clamp((r+feather-Math.abs(x))/(2*feather));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=(x+.5)/w,v=(y+.5)/h,a=Math.abs(u-.5),front=.5-a;
    // Lower the diagonal panel across the back to leave a clear team print.
    const rear=clamp((.205-a)/.085);
    const sash=mix(.38+.25*Math.sin((u-.09)*TAU)+.065*Math.sin(u*2*TAU),.397+.41*(u-.5),rear),s=v-sash,side=Math.abs(a-.235);
    let ink=.78*edge(s,.098,.003)+.48*edge(s+.134,.011,.002)+.31*edge(s+.166,.004,.001);
    ink=Math.max(ink,.55*(1-clamp((side-.025-(1-v)*.05)/.012))*(.8+v*.2));
    const pocket=clamp((.36-v)*75,0,1)*clamp((.173-a)*95,0,1);
    const pY=.314+.032*Math.cos((u-.5)*Math.PI*5)+.013*Math.cos((u-.5)*Math.PI*18);
    const seams=pocket*Math.max(edge(v-pY,.004,.002),Math.max(edge(a-.054,.002,.001),edge(a-.162,.002,.001)));
    const fold=pocket*(.055*Math.cos((u-.5)*6*Math.PI/.36)+.025*Math.cos(v*48));
    const zipper=edge(front,.006,.003),collar=edge(1-v,.045,.009),hem=edge(v,.036,.006);
    ink=clamp(Math.max(ink,.36*pocket,.63*collar,.52*hem,zipper*.75,seams*.74));
    const weave=.022*Math.sin(x*2.7+y*.8)+.019*Math.sin(y*2.1-x*.7);
    const tailoring=rear*(.12*edge(a-.135,.013,.012)+.13*edge(v-pY+.012,.013,.012)*pocket
      +.16*Math.cos(102*v+35*a)*edge(v-.16,.11,.08)*clamp(a*9));
    const shade=clamp(.94-tailoring+fold+weave-.075*side-.12*seams-.035*Math.cos(9*u*TAU)*pocket);
    const piping=Math.max(.56*edge(s-.11,.004,.0015),.31*edge(v-.053,.003,.0015),.55*edge(front-.009,.0018,.001),.86*edge(v-.90,.022,.003)*edge(front,.012,.002));
    const i=(y*w+x)*4;p[i]=255*ink;p[i+1]=255*shade;p[i+2]=255*piping;const frontU=u<.5?u:u-1;const lettering=Math.max(kitMark('VRIDE',u-.5,v-.666,.205,.117),.83*kitMark('CLUB',u-.5,v-.566,.103,.048),kitMark('VRIDE',frontU-.105,v-.703,.087,.052));p[i+3]=Math.round(255*lettering);
  }
  const tex=new T.DataTexture(p,w,h);tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.wrapS=T.RepeatWrapping;tex.needsUpdate=true;return tex;
}
const complexion=['#be8e73','#a47860','#d7a58b','#956e59','#c5967d','#8b6653','#dcb39d','#b2856d'];
const hair=['#45382e','#302924','#75604b','#312721','#514035','#29231f','#745a42','#3e352c'];
function identity(id){let n=2166136261;for(const c of String(id))n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return {key:n%24,tone:n%8,gear:Math.floor(n/8)%3,shoulder:.955+((n>>>11)%13)*.007};}
function makeMaterial(T,kit,person,plate,bike){
  const shade=(s,k)=>new T.Color(s).multiplyScalar(k),tone=complexion[person.tone],caps=[0xe8e8da,0x353c40,kit.base];
  const p=[new T.Color(kit.base),new T.Color(kit.accent),new T.Color(kit.shorts),new T.Color(tone),shade(tone,.54),new T.Color(hair[person.tone]),new T.Color(caps[person.gear]),new T.Color(['#44989d','#ad7850','#617f9d'][person.gear]),new T.Color(bike.hex),new T.Color('#283137'),new T.Color('#231f1e'),new T.Color('#9cabb2'),new T.Color('#eae9d9'),new T.Color('#e2e4de'),new T.Color('#34414b'),new T.Color('#ecebdc'),new T.Color(bike.accent)];
  const m=new T.MeshStandardMaterial({roughness:.65,metalness:.035,vertexColors:true});
  m.name='vRide · textile/carbon skin';m.userData.bikePaint=bike.paintId;m.customProgramCacheKey=()=> 'vride-skin-sculpt-2-'+plate.image.width;
  m.onBeforeCompile=s=>{
    s.uniforms.riderPalette={value:p};s.uniforms.printPlate={value:plate};s.uniforms.printInk={value:p[1]};s.uniforms.raceLetter={value:(.2126*p[0].r+.7152*p[0].g+.0722*p[0].b)>.25?new T.Color('#172630'):new T.Color('#f6f7ed')};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float paintRole; attribute float finish; attribute float textile; uniform vec3 riderPalette[17]; varying vec2 kitUV; varying float isFabric; varying float surfaceFinish;').replace('#include <color_vertex>','#include <color_vertex>\n vColor.xyz*=riderPalette[int(paintRole+.5)];kitUV=uv;isFabric=textile;surfaceFinish=finish;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D printPlate; uniform vec3 printInk; uniform vec3 raceLetter; varying vec2 kitUV; varying float isFabric; varying float surfaceFinish;').replace('#include <color_fragment>','#include <color_fragment>\n if(isFabric>.5){vec4 pat=texture2D(printPlate,kitUV);diffuseColor.rgb=mix(mix(mix(diffuseColor.rgb,printInk,pat.r),vec3(.76),pat.b),raceLetter,pat.a*.97)*pat.g;}').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=surfaceFinish;');
    if(plate.image.width>384){
      // Soft grazing light on stretched fabric and warm light at skin edges.
      s.vertexShader='varying float riderRole;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n riderRole=paintRole;');
      s.fragmentShader='varying float riderRole;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        float rim = pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.0);
        if(riderRole<2.5) outgoingLight += (.018+.08*diffuseColor.rgb)*rim;
        else if(riderRole<3.5) outgoingLight += vec3(.08,.034,.018)*rim;
        #include <opaque_fragment>`);
    }
  };return m;
}
function makeGeometry(T,lod,bikeModel){
  const madone=bikeModel==='madone';
  const hi=lod===2,mid=lod>=1,rad=[6,11,20][lod],skinRad=[6,12,20][lod],rings=[18,32,56][lod];
  const pos=[],col=[],uv=[],pa=[],fin=[],cloth=[],bi=[],bw=[],ix=[],seams=[];let bone=B.frame;
  const rough=[.64,.56,.58,.61,.73,.81,.31,.16,.29,.4,.86,.27,.39,.82,.62,.44,.32];
  const vec=a=>new T.Vector3(...a),triple=(p)=>[p.x,p.y,p.z];
  function surface(nr,nc,fn,role,options={}){
    const {fabric=false,flip=false,closed=true}=options,first=pos.length/3;
    for(let i=0;i<=nr;i++){
      for(let j=0;j<=nc;j++){const v=fn(i/nr,j/nc,i,j),p=v.p??v,r=v.role??role,s=v.sh??1;pos.push(...p);col.push(s*(v.red??1),s*(v.green??1),s*(v.blue??1));uv.push(j/nc,i/nr);pa.push(r);fin.push(rough[r]);cloth.push(fabric?1:0);bi.push(bone,0,0,0);bw.push(1,0,0,0);}
      if(closed)seams.push([first+i*(nc+1),first+i*(nc+1)+nc]);
    }
    for(let i=0;i<nr;i++)for(let j=0;j<nc;j++){const a=first+i*(nc+1)+j,b=a+1,c=a+nc+1,d=c+1;flip?ix.push(a,c,b,b,c,d):ix.push(a,b,c,b,d,c);}
  }
  function egg(c,s,r=paint.skin,n=skinRad,rows=Math.max(4,Math.round(n/2)),opts={}){
    surface(rows,n,(t,u)=>{const a=(t-.5)*Math.PI,b=u*TAU,ca=Math.cos(a);return {p:[c[0]+s[0]*ca*Math.sin(b),c[1]+s[1]*Math.sin(a),c[2]+s[2]*ca*Math.cos(b)],sh:opts.sh??1};},r);
  }
  // Round the seat and shoulders while keeping every original tailoring station.
  function tailored(rows){
    if(!hi)return rows;
    const out=[];
    for(let i=0;i<rows.length-1;i++){
      const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(rows.length-1,i+2)];
      out.push(b);
      for(const t of [1/3,2/3])out.push(b.map((v,k)=>
        v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k])))));
    }
    out.push(rows.at(-1));
    return out;
  }
  function ribbon(rows,n,role,options={}){ // [x,y,z, half-width, dorsal depth, anterior depth?]
    const dirs=rows.map((p,i)=>{const a=rows[Math.max(0,i-1)],b=rows[Math.min(rows.length-1,i+1)],dy=b[1]-a[1],dz=b[2]-a[2],d=Math.hypot(dy,dz)||1;return [dy/d,dz/d]});
    surface(rows.length-1,n,(t,u,i)=>{
      const p=rows[i],a=u*TAU,s=Math.sin(a),c=Math.cos(a),[dy,dz]=dirs[i];
      let z=c*(c>0?(p[5]??p[4]):p[4]),shade=options.sideShade?1-.13*Math.abs(s)**5:1;
      if(hi&&options.fabric&&c<0){
        const x=Math.abs(u-.5),back=clamp((.21-x)*28);
        // Three filled pockets with a rolled upper lip and tension at the waist.
        const lip=.314+.032*Math.cos(x*Math.PI*5)+.013*Math.cos(x*Math.PI*18);
        const pocket=back*clamp((lip-t)*72)*clamp(t*22);
        const fold=Math.sin(81*t+34*x)*Math.exp(-((t-.18)**2)/.022)*clamp(x*12);
        const shoulder=Math.exp(-((t-.68)**2)/.022)*clamp((x-.068)*13);
        const tension=shoulder*Math.sin(91*t-55*x+4*Math.sin(8*t));
        z-=.0038*tension;
        shade+=.12*tension;
        // Keep the central race-number mounting area flush.
        const exposed=clamp((Math.abs(s)*p[3]-.084)*40);
        z-=exposed*(pocket*(.010+.005*Math.cos(x*TAU/.11))+.0035*fold*back);
        shade*=1-.15*pocket+.075*fold*back-.13*back*Math.exp(-((t-lip)**2)*2400);
      }
      if(hi&&role===paint.bib&&c<0){
        const seat=Math.sin(Math.PI*t);
        z-=seat*(.014-.023*Math.exp(-s*s*22));
        shade*=.73+.26*t+.1*Math.abs(s)-.15*Math.exp(-s*s*40)*seat;
      }
      return {p:[p[0]+s*p[3],p[1]-dz*z,p[2]+dy*z],sh:(p[6]??1)*shade};
    },role,options);
  }
  function rowY(rows,n,role,shadeFn,opts={}){
    surface(rows.length-1,n,(t,u,i)=>{const p=rows[i],a=u*TAU,c=Math.cos(a),s=Math.sin(a);return {p:[(p[5]??0)+s*p[2],p[0],p[1]+c*(c<0?(p[4]??p[3]):p[3])],sh:shadeFn?shadeFn(t,u,c,s):1};},role,opts);
  }
  function pipe(path,radii,role,n=mid?8:5,ellipse=[1,1],intensity=1,paintAt){
    const v=path.map(vec),basis=v.map((p,i)=>{const d=v[Math.min(v.length-1,i+1)].clone().sub(v[Math.max(0,i-1)]).normalize(),r=Math.abs(d.x)<.85?new T.Vector3(1,0,0):new T.Vector3(0,0,1);r.addScaledVector(d,-r.dot(d)).normalize();return [r,r.clone().cross(d).normalize()]});
    surface(v.length-1,n,(t,u,i)=>{const [r,f]=basis[i],a=u*TAU,vv=v[i].clone(),rr=typeof radii==='number'?radii:radii[i];return {p:triple(vv.addScaledVector(r,Math.sin(a)*rr*ellipse[0]).addScaledVector(f,Math.cos(a)*rr*ellipse[1])),sh:intensity,role:paintAt?.(i)};},role);
  }
  function torusX(radius,ax,depth,role,res=rings,n=mid?7:4,x=0,tone=1){
    surface(res,n,(a0,b0)=>{const a=a0*TAU,b=b0*TAU,R=radius+depth*Math.cos(b);return {p:[x+ax*Math.sin(b),Math.sin(a)*R,Math.cos(a)*R],sh:tone};},role);
  }
  const box=(c,s,r)=>{const [x,y,z]=c,[w,h,d]=s;const v=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(([a,b,k])=>[x+a*w,y+b*h,z+k*d]);for(const f of [[4,5,7,6],[1,0,2,3],[5,1,6,2],[0,4,3,7],[7,6,3,2],[0,1,4,5]])surface(1,1,(_t,_u,i,j)=>v[f[i*2+j]],r,{closed:false});};
  // Wheels: tyre and distinct hollow carbon rim; light crosses the rotor and the two-cross spokes.
  for(const w of [B.rear,B.front]){bone=w;torusX(.338,.0145,.017,paint.rubber);torusX(.3035,.013,.0275,paint.carbon,rings,mid?6:4,0,.70);
    if(mid){torusX(.328,.014,.0021,paint.soft,rings,4);torusX(.306,.006,.0016,paint.soft,rings,4,.013,.50);}
    pipe([[-.055,0,0],[-.039,0,0],[.039,0,0],[.055,0,0]],[.018,.027,.027,.018],paint.metal,[5,8,12][lod]);
    const spokes=[9,16,24][lod];for(let j=0;j<spokes;j++){const a=j/spokes*TAU,s=j%2?1:-1;pipe([[s*.042,.02*Math.sin(a+s*.7),.02*Math.cos(a+s*.7)],[0,.278*Math.sin(a),.278*Math.cos(a)]],mid?.00145:.0018,hi?paint.metal:paint.soft,3,[1,.72],hi?.55:.67);}
    torusX(.078,.0028,.006,paint.metal,[14,24,36][lod],4,-.052,.77);for(let i=0;i<(mid?6:4);i++){const a=i/(mid?6:4)*TAU;pipe([[-.052,.019*Math.sin(a),.019*Math.cos(a)],[-.052,.055*Math.sin(a+.3),.055*Math.cos(a+.3)],[-.052,.074*Math.sin(a+.25),.074*Math.cos(a+.25)]],.0042,paint.metal,4);}
    if(hi){for(let j=0;j<2;j++){const a=.62+j*Math.PI;for(let i=0;i<3;i++){const c=a+i*.024;pipe([[.014,.305*Math.sin(c),.305*Math.cos(c)],[.014,.32*Math.sin(c+.022),.32*Math.cos(c+.022)]],.0018,paint.reflect,3,[1,.8],.70);}}}
  }
  bone=B.frame;const r=paint.frame,c=paint.carbon,metal=paint.metal,ac=paint.frameAccent;
  // Frame proportions are sculpted around the shared contact rig, not catalogue geometry.
  // Madone-style: open seat cluster, rear wheel-hugging seat tube and a rounder upper silhouette.
  // Aeroad-style: closed seat cluster, deeper angular head and lower dropped stays.
  if(madone){
    ribbon([[0,.825,-.220,.024,.020],[0,.832,-.15,.027,.019],[0,.843,.10,.024,.016],[0,.854,.35,.024,.018],[0,.853,.415,.029,.023]],rad,r);
    ribbon([[0,.430,-.045,.033,.036],[0,.469,.003,.035,.043],[0,.63,.202,.028,.043],[0,.795,.392,.028,.039],[0,.820,.417,.027,.028]],rad,r);
  } else {
    ribbon([[0,.815,-.203,.022,.023],[0,.816,-.12,.025,.022],[0,.837,.24,.026,.021],[0,.855,.352,.031,.026],[0,.861,.420,.033,.026]],rad,r);
    ribbon([[0,.43,-.045,.031,.039],[0,.474,.006,.034,.052],[0,.632,.204,.031,.048],[0,.775,.366,.031,.050],[0,.821,.417,.032,.039]],rad,r);
  }
  const seatTubeStart=pos.length/3,chainstayDropouts=[];
  if(madone)ribbon([[0,.430,-.045,.029,.032],[0,.482,-.068,.026,.035],[0,.541,-.103,.026,.032],[0,.606,-.145,.025,.029],[0,.665,-.184,.026,.025],[0,.720,-.204,.026,.021],[0,.824,-.204,.026,.024]],rad,r);
  else ribbon([[0,.429,-.045,.033,.035],[0,.521,-.077,.027,.036],[0,.643,-.123,.023,.032],[0,.808,-.193,.024,.030],[0,.864,-.220,.025,.024]],rad,c);
  const seatTubeEnd=pos.length/3;
  if(madone){
    ribbon([[0,.747,-.252,.018,.018],[0,.828,-.237,.020,.023],[0,.877,-.229,.018,.024],[0,.947,-.253,.017,.021],[0,.969,-.266,.016,.018]],rad,c);
    pipe([[0,.727,-.196],[0,.74,-.223],[0,.75,-.250]],[.018,.016,.014],c,rad,[1.08,.76]);
  } else {
    pipe([[0,.842,-.209],[0,.908,-.230],[0,.947,-.253],[0,.969,-.266]],[.024,.023,.022,.019],c,rad,[.62,1.05]);
  }
  pipe(madone?[[0,.784,.433],[0,.835,.419],[0,.890,.400]]:[[0,.758,.440],[0,.796,.429],[0,.866,.410],[0,.902,.394]],madone?[.034,.036,.029]:[.033,.043,.039,.030],r,rad,madone?[.90,1]:[.78,1.13],1,i=>i===(madone?2:3)?ac:r);
  for(const s of [-1,1]){
    pipe(madone?[[s*.061,.358,rearZ+.002],[s*.060,.449,rearZ+.060],[s*.042,.595,-.327],[s*.021,.723,-.263],[s*.012,.775,-.244]]:[[s*.061,.358,rearZ+.002],[s*.058,.422,rearZ+.064],[s*.043,.523,-.306],[s*.023,.650,-.127]],madone?[.010,.012,.014,.017,.018]:[.011,.013,.014,.015],c,mid?7:4,[.70,1.10]);
    chainstayDropouts.push({first:pos.length/3,sides:mid?7:4});
    pipe([[s*.061,tyreRadius,rearZ],[s*.062,.360,rearZ+.115],[s*.059,.382,mix(rearZ,-.045,.64)],[s*.026,.43,-.045]],[.012,.013,.016,.027],r,mid?7:4,[.70,1.12]);
    pipe(madone?[[s*.024,.797,.429],[s*.036,.749,.454],[s*.048,.532,.549],[s*.050,.366,.632],[s*.050,.349,.639]]:[[s*.025,.779,.437],[s*.037,.732,.456],[s*.053,.545,.546],[s*.050,.366,.632],[s*.050,.349,.639]],madone?[.025,.030,.023,.014,.010]:[.027,.034,.025,.014,.010],r,rad,[.55,1.18],1,i=>i>=(madone?3:2)?ac:r);
    if(mid)pipe([[s*.051,.385,.627],[s*.052,.479,.577]],[.009,.013],c,6,[.74,1.10]);
  }
  // Short, broad saddle sits underneath the ischial area; tail and nose have distinct widths.
  ribbon([[0,.965,-.399,.015,.006],[0,.969,-.385,.066,.013],[0,.971,-.345,.079,.014],[0,.973,-.296,.068,.013],[0,.966,-.239,.037,.012],[0,.954,-.184,.024,.010],[0,.955,-.159,.011,.006]],rad,paint.rubber);
  if(mid)for(const s of [-1,1])pipe([[s*.054,.960,-.359],[s*.031,.937,-.317],[s*.023,.936,-.247],[s*.017,.951,-.202]],.0033,metal,5);
  const [bx,by,bz]=RIDER_BOTTLE.center,bt=RIDER_BOTTLE.tilt;
  const btpos=(y)=>[bx,by+y*Math.cos(bt),bz+y*Math.sin(bt)];
  const bottleStart=pos.length/3;
  pipe([-.098,-.091,-.071,.031,.047,.082,.088].map(btpos),[.023,.036,.040,.041,.035,.038,.025],paint.shoe,rad);
  const bottleEnd=pos.length/3;
  pipe([.085,.095,.105,.112].map(btpos),[.027,.031,.022,.010],paint.soft,rad);
  if(mid){pipe([-.031,-.018].map(btpos),.0413,paint.kit,rad);for(const s of [-1,1])pipe([[s*.026,.537,-.067],[s*.041,.563,-.043],[s*.040,.640,-.054],[s*.024,.675,-.071]],.004,paint.carbon,5);}
  // Original asymmetric chain side and hanger. Chain remains visually continuous when backpedalling.
  pipe([[.062,.528,-.046],[.062,.410,rearZ+.001]],.0032,metal,4);pipe([[.062,.332,-.044],[.062,.287,rearZ+.102],[.062,.267,rearZ+.030],[.062,.313,rearZ-.015]],.0031,metal,4);
  pipe([[.059,.341,rearZ+.006],[.064,.310,rearZ-.013],[.065,.258,rearZ+.032]],.0125,paint.soft,6,[.60,1]);
  bone=B.rear;torusX(.048,.011,.011,metal,[13,20,28][lod],5,.060);if(mid)torusX(.037,.008,.006,metal,18,4,.069);
  bone=B.crank;torusX(.095,.003,.0085,metal,[16,28,40][lod],5,.061,.74);
  for(let i=0;i<4;i++){const a=i*TAU/4+.35;pipe([[.061,.012*Math.cos(a),.012*Math.sin(a)],[.061,.09*Math.cos(a+.2),.09*Math.sin(a+.2)]],[.014,.006],paint.carbon,5);}
  for(const s of [-1,1]){pipe([[s*.055,0,0],[s*.074,s*.030,-s*.005],[s*.084,s*.135,-s*.008],[s*.085,s*.165,0]],[.018,.017,.012,.013],c,mid?9:5,[.62,1]);pipe([[s*.083,s*.165,0],[s*.123,s*.165,0]],.008,metal,6);}
  // Curved compact drops, brake levers and separate hoods (coordinates relative to steering bone).
  bone=B.steer;pipe([[0,-.045,-.076],[0,-.018,-.064],[0,0,.006]],[.021,.020,.019],c,rad,[.85,1]);
  for(const s of [-1,1]){pipe([[0,.003,0],[s*.064,.004,-.003],[s*.156,.004,-.002],[s*.200,.002,.010],[s*.216,-.008,.044],[s*.224,-.025,.078],[s*.227,-.055,.084],[s*.231,-.083,.073],[s*.234,-.107,.046],[s*.233,-.115,.005],[s*.232,-.114,-.042]],[.016,.016,.016,.016,.016,.017,.018,.018,.018,.018,.019],paint.rubber,mid?8:5);
    pipe([[s*.217,.0,.046],[s*.218,.017,.063],[s*.220,.036,.078],[s*.220,.052,.082]],[.019,.025,.022,.015],paint.soft,mid?10:6,[.8,1]);
    pipe([[s*.222,.024,.093],[s*.227,-.010,.111],[s*.229,-.049,.110],[s*.230,-.068,.100]],[.009,.007,.0065,.004],metal,mid?7:4,[.6,1]);
  }
  bone=B.body;
  // Connected athletic silhouette, not intersecting capsules. A tailored curved back flows from
  // sacrum over ribs to a forward neckline. The glutes sit on the saddle, not behind the frame.
  ribbon(tailored([[0,.969,-.271,.073,.048,.048],[0,.992,-.266,.126,.092,.069],[0,1.035,-.265,.158,.126,.095],[0,1.082,-.241,.143,.112,.088],[0,1.124,-.200,.125,.095,.086],[0,1.155,-.170,.108,.073,.079]]),hi?36:rad,paint.bib,{sideShade:true});
  const jerseyRows=[[0,1.072,-.231,.151,.144,.096],[0,1.080,-.226,.155,.145,.096],[0,1.098,-.214,.154,.146,.097],[0,1.133,-.191,.148,.136,.105],[0,1.171,-.161,.150,.135,.112],[0,1.205,-.128,.158,.133,.122],[0,1.237,-.089,.172,.133,.130],[0,1.264,-.043,.184,.128,.139],[0,1.289,.008,.193,.123,.142],[0,1.308,.061,.192,.117,.134],[0,1.323,.111,.193,.110,.122],[0,1.337,.151,.185,.092,.095],[0,1.351,.184,.162,.078,.073],[0,1.367,.210,.118,.069,.061],[0,1.379,.232,.078,.062,.060],[0,1.388,.248,.067,.060,.055]];
  ribbon(tailored(jerseyRows),[12,24,48][lod],paint.kit,{fabric:true,sideShade:true});
  ribbon([[0,1.370,.231,.067,.061,.058],[0,1.382,.248,.068,.064,.059],[0,1.392,.256,.066,.059,.055]],rad,paint.ink);
  ribbon([[0,1.373,.238,.060,.055,.048],[0,1.402,.265,.056,.054,.053],[0,1.426,.301,.051,.056,.049],[0,1.460,.321,.060,.052,.054]],skinRad,paint.skin);
  // Skull profile: narrower chin, cheek arches, temples, occiput and natural forward gaze.
  rowY([[1.393,.383,.016,.018,.019],[1.398,.374,.031,.040,.036],[1.408,.361,.046,.059,.054],[1.422,.354,.058,.064,.064],[1.440,.347,.065,.076,.065],[1.454,.343,.073,.080,.070],[1.466,.340,.081,.078,.080],[1.484,.338,.087,.081,.089],[1.502,.334,.088,.083,.093],[1.524,.330,.088,.084,.093],[1.546,.327,.082,.080,.088],[1.570,.324,.064,.061,.072],[1.583,.321,.030,.032,.039]],skinRad,paint.skin,(t,u,c,s)=>.95+.045*Math.cos(s*5)*Math.max(0,c)-.12*clamp((.36-t)*4)*clamp(-c)-.18*clamp((t-.31)*7)*clamp((.63-t)*8)-.13*clamp((.28-t)*8)*clamp(c));
  // Nose bridge with alar wings, lips, mouth line and half-covered ears are useful at arm's length.
  rowY([[1.452,.418,.009,.008,.012],[1.458,.423,.014,.013,.012],[1.464,.424,.012,.016,.013],[1.474,.416,.010,.017,.015],[1.488,.411,.009,.012,.014]],mid?12:7,paint.skin,(_t,_u,c)=>.94+.08*c);
  for(const s of [-1,1]){
    egg([s*.084,1.472,.319],[.012,.025,.016],paint.skin,mid?10:6,mid?7:4);
    if(mid){egg([s*.094,1.471,.321],[.003,.014,.008],paint.skinDark,9,5);pipe([[s*.094,1.457,.319],[s*.097,1.467,.311],[s*.095,1.481,.315],[s*.092,1.488,.323]],.0033,paint.skin,5);}
    if(hi){egg([s*.008,1.458,.432],[.005,.002,.005],paint.skinDark,7,4);}
  }
  if(mid){pipe([[-.022,1.433,.416],[-.010,1.434,.422],[0,1.433,.424],[.010,1.434,.422],[.022,1.433,.416]],[.0014,.002,.0017,.002,.0012],paint.skinDark,5);}
  if(hi){
    egg([0,1.430,.420],[.017,.002,.003],paint.skin,12,5,{sh:.86});
    egg([0,1.437,.421],[.019,.0025,.003],paint.skin,12,5,{sh:.68});
  }
  // Open helmet shell: dark inner foam and individual bridged longitudinal shell ribs. True
  // depth/gaps instead of a plain sphere with black boxes stuck above it.
  // The channels and the foam follow the same crown. Raise the brow over
  // the lens and taper down behind the ear, leaving the jaw strap visible.
  const hw=.101,hh=.089,hl=.127;
  const shellLane=(x,t,offset=0)=>{
    const a=mix(-1.68,1.63,t),k=Math.sqrt(Math.max(0,1-x*x));
    return [x*(hw+offset),1.522+(hh+offset)*Math.cos(a)*k+.019*Math.sin(a)*k,
      .326+(hl+offset)*Math.sin(a)*k];
  };
  surface(mid?12:5,mid?20:14,(t,u)=>shellLane(Math.sin(Math.PI*(u-.5)),t),
    paint.rubber,{closed:false,flip:true});
  if(hi){
    // Rim folds into the liner along the temple and under the rear retention cradle.
    surface(3,44,(t,u)=>{
      const x=Math.sin(u*TAU),z=Math.cos(u*TAU);
      return [x*(hw-.007*t),1.523+.019*z-(z<0?.009:.004)*Math.abs(z)-.012*t,
        .326+z*(hl-.010*t)];
    },paint.carbon,{flip:true});
    rowY([[1.454,.292,.040,.035,.038],[1.468,.304,.063,.050,.064],
      [1.487,.313,.083,.061,.079],[1.513,.323,.091,.069,.094]],24,paint.hair);
  }
  for(const [a,b] of [[-.99,-.78],[-.72,-.49],[-.40,-.18],[-.12,.12],[.18,.40],[.49,.72],[.78,.99]]){
    surface([6,11,16][lod],mid?4:2,(t,u)=>{const f=.50+.5*Math.sin(Math.PI*t)**.52, x=(a+b)/2+(u-.5)*(b-a)*f,over=.0008+.006*Math.sin(Math.PI*u)**.45*Math.sin(Math.PI*t)**.4;return {p:shellLane(x,t,over),sh:.81+.19*Math.sin(Math.PI*u)};},paint.helmet,{closed:false,flip:true});
  }
  // Crossbars at the brow and occiput connect the ribs into a single helmet shell.
  for(const a of [-1.12,-.60,.79,1.23]){const path=[];for(let i=0;i<=(mid?12:6);i++){const x=mix(-.912,.912,i/(mid?12:6));path.push(shellLane(x,(a+1.68)/3.31,.001));}pipe(path,a>0?.0044:.0038,paint.helmet,5,[1,.7]);}
  for(const s of [-1,1]){
    pipe([[s*.093,1.510,.373],[s*.088,1.475,.358],[s*.079,1.445,.332],[s*.053,1.414,.338],[s*.026,1.399,.355],[0,1.395,.356]],[.0039,.0038,.0034,.0033,.003,.003],paint.rubber,mid?6:4,[.70,1.12]);
    pipe([[s*.090,1.502,.260],[s*.091,1.479,.285],[s*.079,1.445,.332]],[.0042,.0038,.0032],paint.rubber,5,[.72,1.05]);
    if(mid)pipe([[s*.081,1.484,.298],[s*.084,1.496,.283],[s*.083,1.506,.277]],[.009,.013,.008],paint.hair,7);
  }
  // One-piece wraparound sports lens, bronzed/blue optical coating, top rim and slim temples.
  const lens=(t,u)=>{const a=mix(-1.32,1.32,u),edge=Math.abs(a)/1.32,bot=1.466+.018*edge+.007*Math.exp(-a*a*65),top=1.504+.005*(1-edge);return [Math.sin(a)*(.098+t*.0015),mix(bot,top,t),.342+Math.cos(a)*(.090+t*.005)];};
  surface(mid?5:3,[10,20,30][lod],(t,u)=>({p:lens(t,u),sh:.30+1.08*t+.83*Math.exp(-((t-.63)**2)*130)+.38*Math.sin(u*Math.PI)**6,red:.76+.25*(1-u),green:.95+.11*t,blue:1.04}),paint.visor,{closed:false});
  {let a=[];for(let i=0;i<=12;i++)a.push(lens(1,i/12));pipe(a,.0041,paint.carbon,5);}
  for(const s of [-1,1])pipe([[s*.093,1.491,.370],[s*.092,1.488,.348],[s*.088,1.488,.307],[s*.085,1.480,.297]],[.0047,.0048,.0036,.003],paint.soft,5);
  // Limb profiles are authored in the moving bone frame: local y=0 proximal and -1 distal.
  // A patellar bulge, gastrocnemius, tapered Achilles, sleeve cuffs and sock ribs retain their
  // character through flexion; cut lines are sewn edges rather than adjoining pill shapes.
  function segment(rows,role,n=skinRad,shadeFn=null){
    const skin=hi&&role===paint.skin;
    const profile=skin?tailored(rows.map(([t,w,f,b,z=0])=>[t,w,f,b,z])):rows;
    const side=bone===B.leg[0].shin||bone===B.arm[0].lower?-1:1;
    const calf=bone===B.leg[0].shin||bone===B.leg[1].shin;
    surface(profile.length-1,n,(v,u,i)=>{
      const [t,w,f,b,z=0]=profile[i],x=Math.sin(u*TAU),c=Math.cos(u*TAU);
      let sh=shadeFn?shadeFn(v,u,c,x):1,relief=0;
      if(skin){
        // Paired calf heads taper toward the Achilles. The inner head sits lower.
        const belly=Math.exp(-((t-.29+.053*x*side)**2)/.027);
        if(calf)relief=belly*(.009*Math.abs(x)-.003*Math.exp(-x*x*15))*Math.max(0,-c);
        sh*=.93+.09*c-.11*Math.cos(2*Math.PI*v)+relief*16;
      }
      if(hi&&role===paint.bib){
        const quad=Math.exp(-((t-.42)**2)*21);
        relief+=.005*quad*Math.max(0,c)*Math.abs(x);
        sh+=.10*quad*Math.abs(x)-.11*Math.exp(-((t-.65)**2)*750);
      }
      if(hi&&role===paint.kit){
        const crease=Math.exp(-((t-.23)**2)*22)*Math.sin(39*t+4*x+2*c);
        relief+=.0018*crease;
        sh+=.11*crease-.13*v**4;
      }
      return {p:[x*(w+relief),-t,z+c*((c<0?b:f)+relief)],sh};
    },role,{flip:true});
  }
  for(const [i,s] of [[0,-1],[1,1]]){
    const arm=B.arm[i],leg=B.leg[i];bone=arm.upper;
    segment([[-.21,0,0,0],[-.154,.035,.038,.041],[-.09,.053,.054,.058],[-.02,.063,.065,.067],[.055,.066,.066,.070],[.145,.065,.064,.069],[.24,.063,.062,.067],[.33,.059,.059,.063],[.43,.055,.056,.058],[.49,.053,.054,.056],[.54,.051,.052,.054]],paint.kit);
    segment([[.507,.0524,.0540,.0555],[.533,.0518,.0530,.0544],[.543,.0510,.0521,.0538],[.547,.0502,.0517,.0530]],paint.ink);
    segment([[.53,.048,.050,.050],[.62,.048,.050,.051],[.76,.045,.045,.047],[.89,.038,.038,.040],[.99,.031,.034,.038],[1.045,.019,.022,.023]],paint.skin);
    bone=arm.lower;segment([[-.070,.016,.018,.021],[-.024,.029,.031,.036],[.04,.031,.035,.038],[.19,.041,.045,.041],[.34,.039,.043,.039],[.54,.032,.035,.034],[.76,.025,.027,.026],[.98,.022,.023,.022],[1.04,.015,.017,.017]],paint.skin);
    bone=arm.glove;
    // Hand curled over a brake hood; bare finger tips and the thumb wrap the lever.
    egg([0,.000,-.010],[.031,.020,.039],paint.soft,mid?12:7,mid?7:4);
    for(let j=0;j<(mid?3:2);j++){const z=.007+j*.010;pipe([[s*.019,.004,z],[s*.025,-.004,z+.008],[s*.022,-.018,z+.009]],[.0064,.006,.0044],paint.skin,5);}
    pipe([[-s*.016,.007,-.001],[-s*.026,-.002,.007],[-s*.018,-.015,.014]],[.009,.008,.0055],paint.skin,6);
    bone=leg.thigh;
    segment([[-.15,.016,.018,.024],[-.10,.043,.049,.056],[-.04,.066,.073,.082],[.07,.081,.090,.096],[.25,.086,.100,.088],[.44,.086,.099,.085],[.60,.074,.087,.073],[.69,.067,.077,.066],[.71,.065,.075,.065]],paint.bib,skinRad,(t,u,c,x)=>{
      const side=s*x;
      return .84+.13*c+.16*side+.13*Math.sin(t*Math.PI)-.18*Math.exp(-((side-.66)**2)*200);
    });
    segment([[.655,.070,.080,.069],[.685,.068,.078,.068],[.704,.066,.076,.066]],paint.soft);
    segment([[.695,.064,.073,.064],[.76,.063,.072,.062],[.85,.055,.062,.055],[.92,.049,.054,.046],[.966,.044,.051,.041],[1.010,.041,.050,.041],[1.048,.033,.038,.030],[1.069,.016,.018,.014]],paint.skin);
    bone=leg.shin;segment([[-.060,.019,.015,.018],[-.005,.040,.044,.039],[.07,.046,.042,.044],[.18,.052,.040,.059,-.003],[.32,.052,.036,.064,-.006],[.47,.044,.030,.054,-.005],[.59,.034,.024,.044,-.003],[.66,.030,.023,.039]],paint.skin);
    segment([[.53,.041,.031,.051,-.004],[.55,.042,.031,.051,-.004],[.63,.036,.027,.042,-.004],[.76,.028,.022,.034],[.90,.024,.023,.026],[1.00,.025,.025,.024],[1.03,.024,.024,.023]],paint.sock);
    if(mid)segment([[.557,.041,.030,.050,-.004],[.569,.041,.030,.050,-.004]],paint.ink);
    if(hi){
      segment([[.57,.041,.030,.050,-.004],[.61,.038,.029,.046,-.004]],paint.kit);
      segment([[.628,.0365,.028,.043,-.004],[.64,.036,.027,.042,-.004]],paint.ink);
    }
    bone=leg.shoe;
    const last=(rows,role)=>ribbon(rows.map(([z,y,w,up,dn])=>[0,y,z,w,up,dn]),mid?15:8,role);
    last([[-.165,.019,.012,.010,.009],[-.153,.019,.032,.011,.010],[-.123,.013,.042,.009,.010],[-.077,.009,.038,.009,.008],[-.022,.008,.046,.009,.008],[.032,.008,.049,.009,.008],[.072,.013,.042,.010,.008],[.089,.018,.019,.008,.007],[.093,.018,.004,.004,.004]],paint.carbon);
    last([[-.164,.036,.009,.013,.011],[-.152,.046,.029,.037,.023],[-.127,.050,.038,.043,.027],[-.100,.044,.041,.038,.026],[-.070,.038,.037,.047,.021],[-.040,.033,.041,.043,.020],[-.005,.030,.046,.029,.017],[.038,.029,.047,.021,.016],[.071,.029,.040,.015,.011],[.090,.028,.012,.006,.006]],paint.shoe);
    if(mid){for(const z of [-.067,-.032]){pipe([[s*.041,.052,z],[s*.023,.068,z-.005],[s*.001,.070,z+.003],[-s*.023,.059,z+.010]],.0026,paint.soft,4);egg([s*.029,.065,z],[.008,.005,.008],paint.soft,hi?9:6,4);}
      if(hi)for(let k=0;k<4;k++)for(let j=0;j<2;j++)egg([s*(.014+j*.009),.048-j*.002-k*.001,.013+k*.010],[.0014,.001,.0024],paint.soft,5,3);}
    box([0,.002,0],[.016,.005,.018],paint.rubber);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('paintRole',new T.Float32BufferAttribute(pa,1));g.setAttribute('textile',new T.Float32BufferAttribute(cloth,1));g.setAttribute('finish',new T.Float32BufferAttribute(fin,1));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(bi,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(bw,4));g.setIndex(ix);g.computeVertexNormals();
  const normal=g.attributes.normal,v0=new T.Vector3(),v1=new T.Vector3();for(const [a,b] of seams){v0.fromBufferAttribute(normal,a).add(v1.fromBufferAttribute(normal,b)).normalize();normal.setXYZ(a,v0.x,v0.y,v0.z);normal.setXYZ(b,v0.x,v0.y,v0.z);}
  g.userData.bikeModel=bikeModel;
  g.userData.chainstayDropouts=chainstayDropouts;g.userData.seatTube={start:seatTubeStart,count:seatTubeEnd-seatTubeStart,ringSize:rad+1};
  g.userData.bottle={start:bottleStart,end:bottleEnd,ringSize:rad+1};
  return g;
}
export function createRiderStudio(T){
  const geo=new Map(),materials=new Map(),plates=[],v=new T.Vector3(),axis=new T.Vector3(),right=new T.Vector3(),forward=new T.Vector3(),matrix=new T.Matrix4(),ikDir=new T.Vector3(),ikBend=new T.Vector3();
  const geom=(modelId,lod)=>{const k=modelId+':'+lod;let g=geo.get(k);if(!g){g=makeGeometry(T,lod,modelId);geo.set(k,g);}return g;};
  function setKit(model,kit){
    const bike=model.bikeChoice, full=model.lod>0,k=[full,kit.base,kit.accent,kit.shorts,model.identity.key,bike.modelId,bike.paintId].join('/');
    let m=materials.get(k);if(!m){m=makeMaterial(T,kit,model.identity,plates[+full]??=printingPlate(T,full),bike);materials.set(k,m);}
    model.mesh.material=m;model.kitId=kit.id;model.kitSpec=kit;
  }
  function setBike(model,choice){
    const b=resolveRideBike(choice?.modelId,choice?.paintId), previous=model.bikeChoice;
    if(previous.modelId===b.modelId&&previous.paintId===b.paintId)return;
    model.bikeChoice=b;if(previous.modelId!==b.modelId)model.mesh.geometry=geom(b.modelId,model.lod);setKit(model,model.kitSpec);
  }
  function setDetail(model,detail,dSq){const l=selectRiderDetail(detail,dSq);if(l!==model.lod){model.mesh.geometry=geom(model.bikeChoice.modelId,l);model.lod=l;setKit(model,model.kitSpec);}model.mesh.castShadow=detail>=60&&dSq<16*16;}
  function fit(b,a,z){const length=axis.subVectors(a,z).length();axis.multiplyScalar(1/Math.max(.0001,length));right.set(1,0,0).addScaledVector(axis,-axis.x).normalize();forward.crossVectors(right,axis);matrix.makeBasis(right,axis,forward);b.position.copy(a);b.quaternion.setFromRotationMatrix(matrix);b.scale.set(1,length,1);}
  // Rotate around the saddle instead of translating the pelvis from road level.
  function poseTorso(model,phase,effort=.5){
    const body=model.riderBody,load=clamp(effort),osc=Math.sin(phase-.22)*load;
    body.rotation.set(.008*load*Math.cos(2*phase),.021*osc,.035*osc);
    body.position.set(0,.98,-.27).applyQuaternion(body.quaternion).multiplyScalar(-1);
    body.position.y+=.98+.003*load*Math.cos(2*phase);
    body.position.z-=.27;
  }
  function poseLegs(model,phase){
    const upper=.392,lower=.379;
    for(const l of model.legs){const a=phase+(l.side<0?Math.PI:0),c=Math.cos(a),s=Math.sin(a);
      l.shoe.position.set(l.side*.104,.43+c*.165,-.045+s*.165);l.shoe.rotation.x=.075+.115*Math.sin(a-.55);
      l.ankle.set(0,.067,-.107).applyQuaternion(l.shoe.quaternion).add(l.shoe.position);
      // Small pelvic rock comes from the same bone as the torso, not vertical drift at the cleat.
      l.hip.set(l.side*.096,1.043,-.257).applyQuaternion(model.riderBody.quaternion).add(model.riderBody.position);
      const d=ikDir.subVectors(l.ankle,l.hip).length();ikDir.multiplyScalar(1/Math.max(.001,d));ikBend.set(l.side*.07,.04,1).addScaledVector(ikDir,-(l.side*.07*ikDir.x+.04*ikDir.y+ikDir.z)).normalize();
      const along=clamp((upper*upper-lower*lower+d*d)/(2*Math.max(.001,d)),0,upper),bend=Math.sqrt(Math.max(0,upper*upper-along*along));
      l.kneeTarget.copy(l.hip).addScaledVector(ikDir,along).addScaledVector(ikBend,bend);fit(l.thigh,l.hip,l.kneeTarget);fit(l.shin,l.kneeTarget,l.ankle);
    }
  }
  function poseArms(model){for(const a of model.arms){a.shoulder.set(a.side*.176*model.identity.shoulder,1.338,.132).applyQuaternion(model.riderBody.quaternion).add(model.riderBody.position);
    a.hood.set(a.side*.22,.035,.075).applyQuaternion(model.steering.quaternion).add(model.steering.position);
    // Relaxed, flexed elbow. The wrist follows the bar; the elbow follows the shoulder.
    a.elbow.set(a.side*.206*model.identity.shoulder,1.118,.225).applyQuaternion(model.riderBody.quaternion).add(model.riderBody.position);a.elbow.x+=(a.hood.x-a.side*.22)*.35;
    fit(a.upper,a.shoulder,a.elbow);fit(a.lower,a.elbow,a.hood);a.glove.position.copy(a.hood);a.glove.quaternion.copy(model.steering.quaternion);
  }}
  function create(id,kit,choice){
    const bikeChoice=resolveRideBike(choice?.modelId,choice?.paintId);
    const root=new T.Group(),bones=Array.from({length:18},()=>new T.Bone()),mesh=new T.SkinnedMesh(geom(bikeChoice.modelId,0));root.add(mesh);for(const b of bones)mesh.add(b);mesh.updateMatrixWorld(true);
    mesh.bind(new T.Skeleton(bones));mesh.name='Original vRide road cyclist';mesh.receiveShadow=true;
    // Skin vertices are authored in moving-bone coordinates, so the bind-pose bounds are wrong.
    // Fixed model-local bounds include spinning wheels, body sway and steering at every pose.
    mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.83,0),1.32);mesh.boundingBox=new T.Box3(new T.Vector3(-.40,-.01,rearZ-tyreRadius-.01),new T.Vector3(.40,1.66,frontZ+tyreRadius+.01));
    const model={root,mesh,lod:0,bikeChoice,bike:bones[B.frame],riderBody:bones[B.body],steering:bones[B.steer],crankArm:bones[B.crank],wheels:[bones[B.rear],bones[B.front]],legs:[],arms:[],identity:identity(id)};
    model.wheels[0].position.set(0,tyreRadius,rearZ);model.wheels[1].position.set(0,tyreRadius,frontZ);model.crankArm.position.set(0,.43,-.045);model.steering.position.set(0,.91,.47);
    for(const [i,s] of [[0,-1],[1,1]]){const l=B.leg[i],a=B.arm[i];model.legs.push({side:s,hip:v.clone(),ankle:v.clone(),kneeTarget:v.clone(),thigh:bones[l.thigh],shin:bones[l.shin],shoe:bones[l.shoe]});model.arms.push({side:s,shoulder:v.clone(),elbow:v.clone(),hood:v.clone(),upper:bones[a.upper],lower:bones[a.lower],glove:bones[a.glove]});}
    setKit(model,kit);poseLegs(model,0);poseArms(model);return model;
  }
  return {create,setKit,setBike,setDetail,poseTorso,poseLegs,poseArms};
}
