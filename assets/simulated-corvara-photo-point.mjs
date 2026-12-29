import {sellaWoodlandOutsideCut} from './simulated-sella-woodland.mjs';
// Official Alta Badia tourism POI: rounded map location, NOT a surveyed sign footprint.
// Original timber geometry and illustrative bench inspired by source reference; no photo texture. Authored rear fascia is not a surveyed second face.
export const CORVARA_PHOTO_POINT={source:'https://www.altabadia.org/en/poi/what-to-do-in-alta-badia/detail/poi/corvara-photo-point',locationWGS84:[11.8765,46.5448],locationEPSG25832:[720533.0335852596,5158601.609981496],approximate:true,visualOnly:true};
const originExpected=[716527.4756763623,5155429.7860590685],halfW=4.05,halfD=1.35;
export function planCorvaraPhotoPoint({id,origin,nearest,ground,clearance,grid,cut,excluded=()=>false}){
 if(!['sim-sellaronda-forward','sim-sellaronda-reverse'].includes(id)||!grid||!cut?.cells||typeof nearest!=='function'||typeof ground!=='function'||typeof clearance!=='function'||!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||Math.hypot(origin[0]-originExpected[0],origin[1]-originExpected[1])>.02)return null;
 const [e,n]=CORVARA_PHOTO_POINT.locationEPSG25832,sourceX=e-origin[0],sourceZ=origin[1]-n;
 // Rounded to 4 decimal degrees; a <=6m representative adjustment is allowed
 // only to fit the existing rendered terrain and actual virtual road cut.
 const offsets=[[0,0]];for(const r of [2,4,6])for(let i=0;i<16;i++){const a=i*Math.PI/8;offsets.push([r*Math.cos(a),r*Math.sin(a)]);}
 for(const [dx,dz] of offsets){const x=sourceX+dx,z=sourceZ+dz,q=nearest(x,z,45);if(!q||q.d<10||q.d>35||!Number.isFinite(q.segmentProgressMeters))continue;
  // Photo reference shows the readable letters with Sassongher behind them
  // (NNW of Corvara): infer the public-facing side toward SSE, not a
  // surveyed bearing and not a fabricated second face.
  if(!sellaWoodlandOutsideCut(x,z,Math.hypot(halfW,halfD)+1.1,grid,cut))continue;
  const station=q.segmentProgressMeters,roadY=q.y,yaw=Math.PI-2.69,cx=Math.cos(yaw),sx=Math.sin(yaw),world=(u,v)=>[x+cx*u+sx*v,z-sx*u+cx*v];
  const samples=[];let minRoad=Infinity,blocked=false;
  for(let i=0;i<=8;i++)for(let j=0;j<=4;j++){const u=-halfW+2*halfW*i/8,v=-halfD+2*halfD*j/4,[a,b]=world(u,v),h=ground(a,b),d=nearest(a,b,45)?.d??Infinity;if(!Number.isFinite(h)||d<19.2||!clearance(a,b,1.1)||excluded(a,b,2)){blocked=true;break;}minRoad=Math.min(minRoad,d);samples.push({u,v,x:a,z:b,y:h});}
  if(blocked||samples.length!==45)continue;
  // The pad follows existing terrain, including triangle interior samples.
  // No mesh displacement: reject a cut/seam that would float or occlude it.
  for(let i=0;i<8;i++)for(let j=0;j<4;j++){const a=i*5+j,b=a+5;for(const ids of [[a,a+1,b],[b,a+1,b+1]]){const p=ids.map(k=>samples[k]),x0=p.reduce((n,q)=>n+q.x,0)/3,z0=p.reduce((n,q)=>n+q.z,0)/3,y0=p.reduce((n,q)=>n+q.y,0)/3;if(Math.abs(ground(x0,z0)-y0)>.035)blocked=true;}}if(blocked)continue;
  const heights=samples.map(p=>p.y),minY=Math.min(...heights),maxY=Math.max(...heights);if(maxY-minY>1.3||Math.abs(ground(x,z)-roadY)>3.5)continue;
  const foundation=[];for(let i=0;i<=8;i++){const u=-3.72+i*.93,[a,b]=world(u,-.50),h=ground(a,b);if(!Number.isFinite(h)){blocked=true;break;}foundation.push({u,y:h});}if(blocked)continue;
  const baseY=Math.max(...foundation.map(p=>p.y))+.16;if(baseY-Math.min(...foundation.map(p=>p.y))>.9)continue;
  return {x,z,yaw,station,sourceX,sourceZ,adjustM:Math.hypot(dx,dz),minRoad,samples,foundation,baseY,groundRangeM:maxY-minY,source:CORVARA_PHOTO_POINT,representativeRearFascia:true,physicalDimensionsAsserted:false,excludes:(a,b,pad=3.5)=>Math.hypot(a-x,b-z)<Math.hypot(halfW,halfD)+pad,visualOnly:true};
 }return null;
}
const poly=(T,points)=>{const s=new T.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s;};
const hole=(T,shape,points)=>{const h=new T.Path();points.slice().reverse().forEach(([x,y],i)=>i?h.lineTo(x,y):h.moveTo(x,y));h.closePath();shape.holes.push(h);};
const OUTER_O=[[.18,0],[.82,0],[1,.18],[1,.82],[.82,1],[.18,1],[0,.82],[0,.18]],INNER_O=[[.29,.22],[.71,.22],[.77,.28],[.77,.72],[.71,.78],[.29,.78],[.23,.72],[.23,.28]];
function letter(T,c){
 if(c==='O'){const s=poly(T,OUTER_O);hole(T,s,INNER_O);return s;}
 if(c==='C')return poly(T,[[.20,0],[.85,0],[1,.12],[1,.28],[.73,.28],[.73,.22],[.30,.22],[.22,.30],[.22,.70],[.30,.78],[.73,.78],[.73,.72],[1,.72],[1,.88],[.85,1],[.20,1],[0,.80],[0,.20]]);
 if(c==='V')return poly(T,[[0,1],[.28,1],[.50,.22],[.72,1],[1,1],[.64,0],[.36,0]]);
 if(c==='A'){const s=poly(T,[[0,0],[.31,1],[.69,1],[1,0],[.73,0],[.66,.25],[.34,.25],[.27,0]]);hole(T,s,[[.40,.46],[.60,.46],[.50,.82]]);return s;}
 const s=poly(T,[[0,0],[.26,0],[.26,.39],[.45,.39],[.73,0],[1,0],[.69,.45],[.93,.55],[1,.74],[.91,.91],[.76,1],[0,1]]);hole(T,s,[[.26,.60],[.65,.60],[.74,.65],[.74,.77],[.65,.79],[.26,.79]]);return s;
}
function timberTexture(T,doc){if(!doc)return null;const c=doc.createElement('canvas');c.width=512;c.height=512;const ctx=c.getContext('2d');let seed=78231;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);const palettes=['#766c5c','#847767','#6a6051','#8c806f','#72695d'];for(let y=0;y<512;y+=64){ctx.fillStyle=palettes[(y/64)%5];ctx.fillRect(0,y,512,64);ctx.fillStyle='rgba(20,15,12,.42)';ctx.fillRect(0,y+61,512,2);ctx.fillStyle='rgba(230,220,201,.24)';ctx.fillRect(0,y+3,512,2);for(let i=0;i<70;i++){const x=rnd()*512,yy=y+rnd()*56+4,l=40+rnd()*220;ctx.strokeStyle=rnd()>.5?'rgba(26,21,17,.15)':'rgba(228,215,193,.13)';ctx.beginPath();ctx.moveTo(x,yy);ctx.bezierCurveTo(x+l*.33,yy-2+rnd()*4,x+l*.67,yy-2+rnd()*4,x+l,yy);ctx.stroke();}for(let i=0;i<2;i++){const x=rnd()*512,yy=y+13+rnd()*36;ctx.strokeStyle='rgba(41,32,24,.24)';ctx.beginPath();ctx.ellipse(x,yy,7+rnd()*12,2+rnd()*3,0,0,Math.PI*2);ctx.stroke();}}const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;}
export function mountCorvaraPhotoPoint(T,parent,plan,{document=null}={}){
 if(!plan)return null;const group=new T.Group();group.name='Corvara photo point - representative timber letters';group.position.set(plan.x,0,plan.z);group.rotation.y=plan.yaw;parent.add(group);const geos=[],mats=[],texs=[],geo=g=>(geos.push(g),g),mat=m=>(mats.push(m),m);const woodTex=timberTexture(T,document);if(woodTex)texs.push(woodTex);const wood=mat(new T.MeshStandardMaterial({color:woodTex?0xffffff:0x827465,map:woodTex,roughness:.97})),concrete=mat(new T.MeshStandardMaterial({color:0x8b857a,roughness:.99})),gravel=mat(new T.MeshStandardMaterial({color:0xb0a897,roughness:1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 function box(w,h,d,x,y,z,m){const o=new T.Mesh(geo(new T.BoxGeometry(w,h,d)),m);o.position.set(x,y,z);o.castShadow=m!==gravel;o.receiveShadow=true;group.add(o);return o;}
 const pos=[],idx=[];for(const q of plan.samples)pos.push(q.u,q.y+.018,q.v);for(let i=0;i<8;i++)for(let j=0;j<4;j++){const a=i*5+j,b=a+5;idx.push(a,a+1,b,b,a+1,b+1);}const ground=geo(new T.BufferGeometry());ground.setAttribute('position',new T.Float32BufferAttribute(pos,3));ground.setIndex(idx);ground.computeVertexNormals();const pad=new T.Mesh(ground,gravel);pad.receiveShadow=true;pad.name='Representative photo point gravel pad';group.add(pad);
 // Individual grounded plinth legs under bench, not a floating whole platform.
 for(let i=0;i<plan.foundation.length;i++){const q=plan.foundation[i],h=plan.baseY-q.y+.05;box(.38,h,.45,q.u,(q.y+plan.baseY)/2-.025,-.50,concrete);}
 box(7.7,.18,.65,0,plan.baseY+.09,-.50,concrete);for(let i=0;i<3;i++)box(7.65,.11,.14,0,plan.baseY+.23+i*.11,-.26,wood);
 // Full extruded plank-covered freestanding glyphs; closed geometry and holes.
 const letters='CORVARA',w=.91,h=1.33,step=1.06;
 for(let i=0;i<letters.length;i++){const g=geo(new T.ExtrudeGeometry(letter(T,letters[i]),{depth:.18,bevelEnabled:true,bevelSize:.014,bevelThickness:.014,bevelSegments:1,steps:1}));g.scale(w,h,1);const o=new T.Mesh(g,wood);o.position.set(-3.64+i*step,plan.baseY+.56,-.52);o.name='Corvara timber '+letters[i]+' '+i;o.castShadow=true;o.receiveShadow=true;group.add(o);}
 // The source establishes only the mountain-facing lettering. A modest
 // original timber backing masks backwards silhouettes on the roadside rear;
 // it is a representative support, not a second sign or surveyed design.
 const backing=mat(new T.MeshStandardMaterial({color:woodTex?0x918675:0x54483a,map:woodTex,roughness:.98}));box(7.7,1.45,.14,0,plan.baseY+1.215,-.64,backing).name='Authored plain reverse timber backing';
 for(const x of [-3.35,0,3.35])box(.13,.4,.14,x,plan.baseY+.36,-.64,backing).name='Grounded backing brace';
 let enabled=true;return {group,update(x,z){group.visible=enabled&&Math.hypot(x-plan.x,z-plan.z)<650;},setEnabled(value){enabled=!!value;group.visible=enabled;},stats:{letters:letters.length,representativeRearFascia:true,meshCount:group.children.length,approximate:true,source:plan.source.source,adjustM:plan.adjustM,minRoad:plan.minRoad,groundRangeM:plan.groundRangeM,station:plan.station},dispose(){parent.remove(group);for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of texs)t.dispose();}};
}
