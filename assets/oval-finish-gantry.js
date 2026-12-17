/** Stationary race canopy for the 1 km oval. A course prop, never a timing trigger. */
const EAVE_Y = 4.65;
const DEPTH = 1.53;
const MAT = {
  steel: '#91a5a9', dark: '#173337', base: '#758181', trim: '#ff7752',
  ivory: '#eee8d7', pad: '#233e42', band: '#fac365', carbon: '#243132'
};

// The outside stadium rail is 2.5 m from the track edge. Keeping both pylon
// bases beyond that line leaves all seven lanes and the existing run-off free.
export function ovalFinishLayout(surfaceWidthMeters) {
  if (!Number.isFinite(surfaceWidthMeters) || surfaceWidthMeters <= 0) throw new RangeError('Track width must be positive');
  const half = surfaceWidthMeters/2;
  return { stationMeters: 0, trackHalfWidth: half, postOffset: half + 3.75,
    halfSpan: half + 4.18, baseHalfWidth: .53, eaveHeight: EAVE_Y, depth: DEPTH*2 };
}

// Original race livery: broad typography for the riding camera, not an image
// request or an HTML overlay. Front and back use the same unmapped artwork.
function finishArtwork(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width=2048; canvas.height=256;
  const c=canvas.getContext('2d');
  const bg=c.createLinearGradient(0,0,2048,236);
  bg.addColorStop(0,'#1f5356'); bg.addColorStop(.38,'#102b31'); bg.addColorStop(.66,'#10282d'); bg.addColorStop(1,'#284448');
  c.fillStyle=bg; c.fillRect(0,0,2048,256);
  function polygon(fill, points) {c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();}
  for(const anchor of [0,1594]) for(let i=0;i<5;i++) {
    const x=anchor-154+i*85; polygon('rgba(192,225,215,.048)',[[x,0],[x+40,0],[x+166,256],[x+126,256]]);
  }
  c.fillStyle='#ff805c'; c.fillRect(0,0,2048,12); c.fillStyle='#94bcb4';c.fillRect(0,248,2048,5);
  // Deliberately use canvas-transform-independent checker tiles, so the race
  // signal still reads at low graphics settings at several dozen metres.
  for(const start of [36,1840]) for(let y=0;y<3;y++) for(let x=0;x<5;x++) if((x+y)%2===0) {
    c.fillStyle=(x===2&&y===0)?'#ff9868':'#e3e7d9'; c.fillRect(start+x*33,81+y*33,33,33);
  }
  c.textBaseline='middle'; c.textAlign='center';
  function label(txt,x,y,font,color,stretch) {
    c.save(); c.fillStyle=color;c.font=font;c.translate(x,y);c.scale(stretch,1);c.fillText(txt,0,0);c.restore();
  }
  // Canvas 2048 × 256 is stretched to ~18 × 1.14 m. Narrow the painted
  // letters so the final physical type has normal proportions on the banner.
  label('vRIDE',422,120,'italic 900 79px Arial, sans-serif','#fff0d6',.72);
  label('OVAL SERIES',422,173,'bold 29px Arial, sans-serif','#b3d2c8',.88);
  label('FINISH',1024,133,'italic 900 205px Arial, sans-serif','#fff5dc',.77);
  label('1 000 m',1620,120,'bold 74px Arial, sans-serif','#fff1d9',.73);
  label('CIRCUIT',1620,173,'bold 29px Arial, sans-serif','#b3d2c8',.88);
  for(const x of [690,1329]) polygon('#ee8c66',[[x,60],[x+5,60],[x+29,196],[x+24,196]]);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
}

function roofGeometry(T, half) {
  // Gently crowned, tensioned membrane: the centre stays lower between the
  // edge towers; an actual pitched crown carries the cover front to back.
  const nx=16, nz=6, p=[], idx=[];
  for(let iz=0;iz<=nz;iz++) for(let ix=0;ix<=nx;ix++) {
    const u=ix/nx*2-1,v=iz/nz*2-1;
    p.push(u*half,5.82+.14*u*u+.48*(1-Math.abs(v))+.03*Math.abs(u*v),v*DEPTH);
  }
  for(let iz=0;iz<nz;iz++) for(let ix=0;ix<nx;ix++) {const a=iz*(nx+1)+ix,b=a+1,c0=a+nx+1;idx.push(a,c0,b,b,c0,c0+1);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();return g;
}

/**
 * The local x-axis spans lanes, +z looks back at the approaching rider. The
 * linear algebra below also works if a future track moves or changes heading.
 * `makeArtwork` is injectable for headless geometry verification.
 */
export function createOvalFinishGantry(T,curve,{surfaceWidthMeters,makeArtwork=finishArtwork}={}) {
  const dims=ovalFinishLayout(surfaceWidthMeters), group=new T.Group();
  group.name='Oval finish canopy';group.userData.kind='oval-finish-gantry';
  group.userData.layout=dims;group.position.copy(curve.getPointAt(0));
  const tangent=curve.getTangentAt(0), toward=new T.Vector3(-tangent.x,0,-tangent.z).normalize();
  const side=new T.Vector3(toward.z,0,-toward.x);
  group.setRotationFromMatrix(new T.Matrix4().makeBasis(side,new T.Vector3(0,1,0),toward));
  const {postOffset,halfSpan:H}=dims, pz=1.04;
  const detailGroups=[new T.Group(),new T.Group(),new T.Group()];
  ['Structure','Truss and lights','Hardware'].forEach((name,i)=>{detailGroups[i].name=name;group.add(detailGroups[i]);});
  const coat=new T.MeshStandardMaterial({color:0xffffff,roughness:.65,metalness:.18});
  const metal=new T.MeshStandardMaterial({color:0xffffff,roughness:.42,metalness:.56});
  const boxes=new T.BoxGeometry(1,1,1), pipes=new T.CylinderGeometry(1,1,1,8,1,false);
  const up=new T.Vector3(0,1,0), V=(x,y,z)=>new T.Vector3(x,y,z), I=new T.Quaternion(), colors=new T.Color(), batches=new Map();
  function item(tier,shape,finish,p,q,s,color) {
    const key=[tier,shape,finish].join(':');
    if(!batches.has(key))batches.set(key,{tier,shape,finish,parts:[]});
    batches.get(key).parts.push([new T.Matrix4().compose(p,q,s),color]);
  }
  function box(t,x,y,z,w,h,d,color,finish='coat'){item(t,'box',finish,V(x,y,z),I,V(w,h,d),color);}
  function rod(t,a,b,r,color=MAT.steel,finish='metal'){
    const dir=V(...b).sub(V(...a)),l=dir.length(),p=V(...a).addScaledVector(dir,.5);
    item(t,'tube',finish,p,new T.Quaternion().setFromUnitVectors(up,dir.divideScalar(l)),V(r,l,r),color);
  }
  for(const s of [-1,1]){
    const x=s*postOffset;
    // Plinth and ballast intersect the stadium ground at y=-.25, not the
    // nominal track centreline at y=0. Hardware stays outside the run-off.
    box(0,x,-.20,0,dims.baseHalfWidth*2,.24,2.95,MAT.base);
    box(0,x,-.04,0,.92,.17,2.76,MAT.dark);
    for(const z of [-pz,pz]) {
      box(0,x,.08,z,.74,.15,.70,MAT.steel,'metal');
      for(const dx of [-.25,.25])rod(0,[x+dx,.08,z],[x+dx,5.88,z],.081);
      box(0,x,.92,z,.62,1.56,.40,MAT.pad);
      box(0,x,1.40,z,.632,.11,.411,MAT.trim);
      box(0,x,1.54,z,.632,.033,.411,MAT.ivory);
      box(0,x,4.0,z,.57,.11,.20,MAT.steel,'metal');
      box(0,x,5.70,z,.72,.24,.31,MAT.dark);
      // Chevron webs are stable at medium range; base structure survives low detail.
      for(let j=0;j<5;j++)rod(1,[x-.25,1.70+j*.78,z],[x+.25,2.47+j*.78,z],.027);
      for(let j=0;j<5;j++)rod(2,[x+.25,1.70+j*.78,z],[x-.25,2.47+j*.78,z],.021);
      for(const dx of [-.28,.28])for(const dz of [-.22,.22])box(2,x+dx,.18,z+dz,.072,.045,.072,MAT.carbon,'metal');
      // Knee braces connect to the span above the lanes, never below 3.8 m or near its edge.
      rod(0,[x,3.83,z],[x-s*1.17,4.86,z],.072,MAT.dark,'coat');
    }
    for(const dx of [-.25,.25]){
      for(const h of [1.71,3.60,5.55])rod(0,[x+dx,h,-pz],[x+dx,h,pz],.052);
      for(const [a,b] of [[1.71,3.60],[3.60,5.55]]){
        rod(1,[x+dx,a,-pz],[x+dx,b,pz],.044);
        rod(1,[x+dx,b,-pz],[x+dx,a,pz],.044);
      }
    }
  }
  // Beyond its floor plates, all items crossing the lane envelope are high.
  for(const z of [-pz,pz]) {
    rod(0,[-H,4.78,z],[H,4.78,z],.080);
    rod(0,[-H,5.63,z],[H,5.63,z],.060);
    const n=20;
    for(let i=0;i<n;i++){
      const x=-H+2*H*i/n,next=-H+2*H*(i+1)/n;
      rod(1,[x,i%2?5.62:4.79,z],[next,i%2?4.79:5.62,z],.038);
    }
  }
  for(let k=0;k<=8;k++) {
    const x=-H+2*H*k/8;rod(1,[x,4.78,-pz],[x,4.78,pz],.052);
    if(k>0&&k<8){
      box(2,x,4.79,0,.43,.15,.25,MAT.dark);
      box(2,x,4.70,0,.37,.025,.18,MAT.ivory);
    }
  }
  const membrane=new T.Mesh(roofGeometry(T,H+.04),new T.MeshStandardMaterial({color:'#dce4d9',roughness:.77,metalness:.05,side:T.DoubleSide}));
  membrane.name='Tensioned roof';membrane.castShadow=true;membrane.receiveShadow=true;detailGroups[0].add(membrane);
  const map=makeArtwork(T), fasciaMat=new T.MeshBasicMaterial({map,toneMapped:false}), bannerHeight=1.14;
  const faceGeom=new T.PlaneGeometry(2*H,bannerHeight);
  for(const s of [-1,1]) {
    const face=new T.Mesh(faceGeom,fasciaMat);face.name=s===1?'Finish approach face':'Finish reverse face';
    face.position.set(0,EAVE_Y+bannerHeight/2,s*DEPTH);if(s<0)face.rotation.y=Math.PI;
    detailGroups[0].add(face);
    // Solid-backed valance reads correctly underneath and in profile. The
    // independent exterior faces above always read left-to-right.
    box(0,0,EAVE_Y+bannerHeight/2,s*(DEPTH-.037),2*H,bannerHeight,.065,MAT.dark);
    box(0,0,EAVE_Y-.015,s*(DEPTH-.02),2*H,.065,.09,MAT.steel,'metal');
    for(let i=0;i<8;i++){const xa=-H+H*i/4,xb=xa+H/4,edgeX=x=>5.85+.14*(x/H)**2+.03*Math.abs(x/H);rod(1,[xa,edgeX(xa),s*DEPTH],[xb,edgeX(xb),s*DEPTH],.055,MAT.trim,'coat');}
    for(const x of [-H,H]) box(0,x,5.24,s*(DEPTH-.032),.11,1.23,.12,MAT.trim);
  }
  for(const s of [-1,1]) {box(0,s*H,5.25,0,.095,1.15,DEPTH*2,MAT.dark);box(0,s*H,5.82,0,.12,.075,DEPTH*2,MAT.trim);}
  for(const {tier,shape,finish,parts} of batches.values()) {
    const mesh=new T.InstancedMesh(shape==='box'?boxes:pipes,finish==='metal'?metal:coat,parts.length);
    mesh.name=`${detailGroups[tier].name}: ${shape} ${finish}`;
    for(let i=0;i<parts.length;i++) {mesh.setMatrixAt(i,parts[i][0]);mesh.setColorAt(i,colors.set(parts[i][1]));}
    mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=tier===0;mesh.receiveShadow=true;detailGroups[tier].add(mesh);
  }
  const setDetail=(detail)=>{detailGroups[1].visible=Number(detail)>=40;detailGroups[2].visible=Number(detail)>=75;};
  setDetail(50);
  return {group,setDetail};
}
