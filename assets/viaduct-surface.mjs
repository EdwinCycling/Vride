// Procedural finish for the existing certified virtual viaduct solids.
// This module assigns UVs and surface materials only; no road or structure
// vertices, normals, clearance, colliders or terrain are changed.
const FINISH={
 deck:{palette:[138,140,135],width:4,height:3,bump:.018},
 piers:{palette:[151,149,141],width:4.8,height:4.8,bump:.022},
 parapets:{palette:[159,160,154],width:3.2,height:.93,bump:.014}
};
const SIZE=256;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const wrap=(x,n)=>((x%n)+n)%n;
function hash(x,y,seed){let n=Math.imul(x+101,374761393)^Math.imul(y+719,668265263)^Math.imul(seed+31,1274126177);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295;}
function noise(u,v,nx,ny,seed){const x=u*nx,y=v*ny,i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j),at=(k,l)=>hash(wrap(k,nx),wrap(l,ny),seed);return mix(mix(at(i,j),at(i+1,j),a),mix(at(i,j+1),at(i+1,j+1),a),b);}
const line=(x,center,width)=>1-smooth(Math.abs(x-center)/width);
const periodicLine=(x,frequency,width)=>{const a=wrap(x*frequency,1);return 1-smooth(Math.min(a,1-a)/width);};
const pixel=x=>Math.round(Math.max(0,Math.min(255,x)));
export function buildViaductSurfaceTexture(part){
 const config=FINISH[part];if(!config)throw new RangeError(`Unknown viaduct finish ${part}`);
 const data=new Uint8Array(SIZE*SIZE*4),seed=part==='piers'?1:part==='deck'?2:3;
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const u=(x+.5)/SIZE,v=(y+.5)/SIZE;
  const broad=(noise(u,v,5,4,seed)-.5)*15,aggregate=(noise(u,v,80,80,seed+7)-.5)*13+(hash(x,y,seed+9)-.5)*7;
  // Long subtle runoff streaks are tied to the vertical world-space UV.
  const runoff=(noise(u,v,26,3,seed+19)-.5)*13+(noise(u,v,10,2,seed+20)-.5)*8;
  let shade=broad+aggregate+runoff,joint=0;
  if(part==='parapets'){
   const cap=line(v,.84,.025),jointAcross=periodicLine(u,1,.022),baseDamp=(1-smooth(v/.18));
   shade+=v>.865?-12:0;shade-=baseDamp*10;
   joint=Math.max(jointAcross*.91,cap*.95); // sealed panel edges and narrow coping groove
  }else{
   const courses=part==='piers'?2:1,columns=part==='piers'?2:1;
   const panelRow=Math.floor(v*courses),panelCol=Math.floor(u*columns);
   shade+=(hash(panelCol,panelRow,seed+40)-.5)*10;
   joint=Math.max(periodicLine(u,columns,.045)*.95,periodicLine(v,courses,.016)*.82);
   // Recessed form-tie sockets, with minor discoloration below the ties.
   const du=Math.abs(wrap(u*columns,1)-.5),dv=wrap(v*courses,1)-.70,hole=1-smooth(Math.hypot(du,dv)/.021);
   shade-=hole*30+Math.exp(-((du*42)**2))*smooth((-dv)/.06)*(1-smooth((-dv)/.27))*7;
  }
  shade-=joint*70;
  const idx=(y*SIZE+x)*4;
  for(let k=0;k<3;k++)data[idx+k]=pixel(config.palette[k]+shade);
  data[idx+3]=255;
 }
 return {data,size:SIZE};
}
export function createViaductMaterials(THREE){
 return Object.fromEntries(Object.entries(FINISH).map(([part,config])=>{
  const {data,size}=buildViaductSurfaceTexture(part),map=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  map.name=`Procedural viaduct ${part} concrete`;map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=THREE.RepeatWrapping;map.wrapT=part==='parapets'?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  return [part,new THREE.MeshStandardMaterial({map,bumpMap:map,bumpScale:config.bump,color:0xffffff,roughness:.89,metalness:0,vertexColors:true,side:THREE.DoubleSide})];
 }));
}
export function decorateViaductGeometry(THREE,geometry,part){
 const config=FINISH[part],position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal');
 if(!config||!position||!normal||position.count%6!==0)throw new TypeError('Expected existing non-indexed viaduct quads with normals');
 const uv=new Float32Array(position.count*2),colors=new Float32Array(position.count*3);
 for(let i=0;i<position.count;i+=6){
  // The certified builder emits four-corner faces as two adjacent triangles.
  // Each facade uses meter-scale projection. Relative parapet height follows
  // the existing bottom/top endpoints, so the coping does not stair-step uphill.
  const coords=Array.from({length:6},(_,j)=>[position.getX(i+j),position.getY(i+j),position.getZ(i+j)]);
  const ny=normal.getY(i),vertical=Math.abs(ny)<.5;
  const xSpan=Math.max(...coords.map(p=>p[0]))-Math.min(...coords.map(p=>p[0])),zSpan=Math.max(...coords.map(p=>p[2]))-Math.min(...coords.map(p=>p[2]));
  const uAxis=vertical?(Math.abs(normal.getX(i))>Math.abs(normal.getZ(i))?2:0):(xSpan>=zSpan?0:2),vAxis=uAxis===0?2:0;
  const transverseMin=Math.min(...coords.map(p=>p[vAxis])),transverseMax=Math.max(...coords.map(p=>p[vAxis]));
  for(let j=0;j<6;j++){
   const p=coords[j],offset=i+j;let v=vertical?p[1]/config.height:p[vAxis]/config.height;
   if(part==='parapets'){
    if(vertical){const same=coords.filter(q=>q[0]===p[0]&&q[2]===p[2]).map(q=>q[1]),lo=Math.min(...same),hi=Math.max(...same);v=mix(.025,.975,hi-lo>.001?clamp((p[1]-lo)/(hi-lo)):.5);}
    else{const across=clamp((p[vAxis]-transverseMin)/(transverseMax-transverseMin||1));v=ny>0?mix(.90,.98,across):mix(.03,.10,across);}
   }
   uv[offset*2]=p[uAxis]/config.width;uv[offset*2+1]=v;
   const value=vertical?1:ny>0?.94:.87;
   colors.set([value,value,value],offset*3);
  }
 }
 geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
 return geometry;
}
