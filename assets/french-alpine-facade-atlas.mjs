// Shared representative French source-aware façade atlas. Original art only.
// IGN BD TOPO materials are wall construction, not a survey of exposed finish.
// CEREMA DMATGM: 1 stone, 2 millstone, 3 concrete, 4 brick, 5 block, 6 timber.
export const FRENCH_FACADE_TILE=256,FRENCH_FACADE_COLS=8,FRENCH_FACADE_ROWS=4,FRENCH_FACADE_PAD=12;
export const FRENCH_FACADE_FAMILIES=Object.freeze(['stone-lime','mineral-render','brick-render','timber']);
const GROUP=Object.freeze({'1':0,'2':0,'3':1,'5':1,'4':2,'6':3});
export function documentedFrenchWallFamily(code){if(typeof code!=='string'||!/^[0-6]{2}$/.test(code))return null;const a=[...code].filter(x=>x!=='0').map(x=>GROUP[x]);return a.length&&a.every(x=>x===a[0])?a[0]:null;}
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;};
// One representative ground-story entrance on longest road-facing exterior wall,
// never a source-measured door, collision object or navigable path.
export function planFrenchSourceFacade(building,source,nearest){
 const family=documentedFrenchWallFamily(source?.wallMaterialCode),floors=source?.floors;
 if(family===null||source.usage!=='Résidentiel'||!Number.isInteger(floors)||floors<1||floors>4||!building.walls?.length||building.walls.length%18||building.wallUV.length!==building.walls.length/3*2)return null;
 const walls=building.walls,uv=building.wallUV,faces=[];let best=null;
 for(let k=0;k<walls.length;k+=18){const [ax,ay,az,bx,by,bz,,hy]=walls.slice(k,k+8),len=Math.hypot(bx-ax,bz-az),story=(hy-ay)/floors;if(!(len>.01&&story>=1.8&&story<=4.2))return null;
  const mx=(ax+bx)/2,mz=(az+bz)/2,hit=nearest?.(mx,mz,200),outward=hit&&Number.isFinite(hit.x)&&Number.isFinite(hit.z)&&(mx-building.center[0])*(hit.x-mx)+(mz-building.center[1])*(hit.z-mz)>0;
  const bays=Math.max(1,Math.round(len/3.2));faces.push({k,len,bays,story,oldFloors:Math.max(...uv.slice(k/3*2,k/3*2+12).filter((_,i)=>i%2===1))});
  if(outward&&len>=3.0){const score=hit.d-0.18*Math.min(18,len);if(!best||score<best.score)best={k,score};}
 }
 const resultUV=[],meta=[],seed=hash(source.id)%997;
 for(let i=0;i<faces.length;i++){const f=faces[i],door=best?.k===f.k?((seed+i*17)%f.bays):-1;for(let j=0;j<6;j++){const k=f.k/3*2+j*2,u=uv[k],v=uv[k+1];resultUV.push(u,v/f.oldFloors*floors);meta.push(family,(seed+i*13)%997+f.story/10,door,f.bays);}}
 return {id:source.id,family,wallMaterialCode:source.wallMaterialCode,sourceFloors:floors,uv:resultUV,meta,doorFaces:best?1:0,representativeOpenings:true};
}
const clamp=v=>Math.max(0,Math.min(255,Math.round(v)));
// Pure deterministic RGBA artwork so CPU previews and actual uploaded texture
// are byte-for-byte identical; no runtime canvas dependencies or extra mesh.
export function createFrenchAlpineFacadePixels(){
 const T=FRENCH_FACADE_TILE,C=FRENCH_FACADE_COLS,R=FRENCH_FACADE_ROWS,P=FRENCH_FACADE_PAD,W=T*C,H=T*R,N=T-2*P,out=new Uint8Array(W*H*4),base=[[172,158,138],[204,193,172],[166,116,91],[126,94,65]];
 for(let row=0;row<R;row++)for(let col=0;col<C;col++){
  const raw=new Uint8Array(N*N*3),rgb=base[row],seed=(row+1)*811;let state=seed;const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)|0)>>>0)/4294967296;
  const pixel=(x,y,c,a=1)=>{if(x<0||x>=N||y<0||y>=N)return;const i=(y*N+x)*3;for(let k=0;k<3;k++)raw[i+k]=clamp(raw[i+k]*(1-a)+c[k]*a);};
  const rect=(x,y,w,h,c,a=1)=>{x=Math.max(0,Math.floor(x));y=Math.max(0,Math.floor(y));for(let j=y;j<Math.min(N,y+h);j++)for(let i=x;i<Math.min(N,x+w);i++)pixel(i,j,c,a);};
  const shade=(c,k)=>c.map(x=>clamp(x+k));
  const lattice=(x,y,n)=>{const a=Math.floor(x/n),b=Math.floor(y/n),u=x/n-a,v=y/n-b,sm=t=>t*t*(3-2*t),h=(i,j)=>{let z=Math.imul(i+row*41+73,374761393)+Math.imul(j+39,668265263);z=Math.imul(z^(z>>>13),1274126177);return((z^(z>>>16))>>>0)/4294967296;};return h(a,b)*(1-sm(u))*(1-sm(v))+h(a+1,b)*sm(u)*(1-sm(v))+h(a,b+1)*(1-sm(u))*sm(v)+h(a+1,b+1)*sm(u)*sm(v);};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const f=(rnd()-.5)*12+(lattice(x,y,37)-.5)*15+(lattice(x,y,9)-.5)*8;pixel(x,y,shade(rgb,f));}
  if(row===0||row===2){const h=row===0?17:11;for(let y=-7;y<N;y+=h){let x=-Math.floor(rnd()*30);while(x<N){const w=row===0?24+Math.floor(rnd()*26):32;const c=shade(rgb,(rnd()-.5)*(row===0?34:22));rect(x+1,y+1,w-2,h-2,c,.42);rect(x,y+h-1,w,1,[91,83,74],.37);rect(x,y+1,w,1,[220,211,194],.34);rect(x,y+1,1,h-2,[83,77,69],.31);rect(x+1,y+2,1,h-4,[213,203,188],.26);for(let n=0;n<5;n++)rect(x+2+rnd()*Math.max(1,w-5),y+3+rnd()*Math.max(1,h-6),1+rnd()*2,1,[91,84,73],.18);x+=w;}}}
  if(row===3){for(let x=0;x<N;x+=12){rect(x,0,1,N,[65,45,34],.38);rect(x+1,0,1,N,[190,148,104],.45);}for(let n=0;n<240;n++)rect(rnd()*N,rnd()*N,1,7+rnd()*18,[67,43,30],.18);}
  // Subtle ground plinth and floor belt, not a geometry extrusion.
  const ground=col>=4&&col<=6;if(ground){rect(0,N-24,N,24,[100,91,78],.25);rect(0,N-25,N,2,[119,109,91],.32);}
  if(col!==3&&col!==6){const door=col===5,balcony=col===7&&row===3,closed=col===1,w=door?58:col===2?72:balcony?86:64,hh=door?168:balcony?145:ground?85:106,x=Math.round((N-w)/2),y=door?N-hh:ground?68:col===2?45:50;
   // Deep inset + chamfered stone/render reveal, thin shadow not black checker.
   rect(x-5,y-5,w+10,hh+10,[92,82,69],.67);rect(x-3,y-3,w+6,hh+5,row===3?[92,68,48]:[205,195,173],.82);rect(x+1,y+1,w-2,hh-2,[47,48,42]);
   if(door){rect(x+4,y+4,w-8,hh-5,[104,75,49]);for(let k=x+8;k<x+w-7;k+=9){rect(k,y+7,1,hh-12,[56,41,31],.55);rect(k+1,y+7,1,hh-12,[164,125,82],.38);}rect(x+7,y+11,w-14,4,[80,55,36]);rect(x+7,y+hh-28,w-14,4,[80,55,36]);rect(x+w-12,y+hh*.58,4,3,[184,162,94]);rect(x-4,N-5,w+8,5,[110,99,81]);}
   else{const frame=row===3?[174,142,101]:[211,203,183];rect(x+4,y+4,w-8,hh-8,frame);for(let j=y+8;j<y+hh-8;j++){const f=(j-y)/hh;const glaze=[Math.round(146-89*f),Math.round(165-97*f),Math.round(169-88*f)];rect(x+8,j,w-16,1,glaze);}rect(x+w/2-2,y+7,4,hh-14,frame);rect(x+7,y+hh*.46,w-14,4,frame);for(let i=0;i<22;i++)rect(x+8+i,y+8+i,1,Math.max(2,22-i),[224,230,222],.16);
    if(col===0||closed){const sc=row===0?[97,111,85]:row===3?[86,58,40]:[105,98,79];const panel=closed?Math.floor(w/2):18;for(const sx of closed?[x,x+w-panel]:[x-20,x+w+2]){rect(sx,y+1,panel,hh-2,sc);rect(sx+1,y+2,1,hh-4,[164,154,120],.55);for(let q=y+5;q<y+hh-5;q+=5)rect(sx+2,q,panel-4,1,[48,50,42],.42);}}
    rect(x-8,y+hh+2,w+16,4,[182,172,151]);rect(x-6,y+hh+6,w+12,2,[91,83,70],.75);
    if(balcony){rect(17,y+hh-5,N-34,12,[86,59,39]);rect(17,y+hh-52,N-34,5,[104,74,50]);for(let x=20;x<N-20;x+=17)rect(x,y+hh-47,5,45,[102,73,49]);}
   }
  }
  // Pad by clamping interior edge pixels for atlas mip filtering. Atlas y=0
  // is texture bottom in DataTexture; artwork coordinates above are top-down.
  for(let dy=0;dy<T;dy++)for(let dx=0;dx<T;dx++){const x=Math.max(0,Math.min(N-1,dx-P)),y=Math.max(0,Math.min(N-1,dy-P)),i=(y*N+x)*3,k=((row*T+(T-1-dy))*W+col*T+dx)*4;out[k]=raw[i];out[k+1]=raw[i+1];out[k+2]=raw[i+2];out[k+3]=255;}
 }
 return {data:out,width:W,height:H};
}
export function createFrenchAlpineFacadeTexture(THREE){const a=createFrenchAlpineFacadePixels(),t=new THREE.DataTexture(a.data,a.width,a.height,THREE.RGBAFormat,THREE.UnsignedByteType);t.colorSpace=THREE.SRGBColorSpace;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;}
export function patchFrenchAlpineFacadeShader(shader){
 const token='#include <map_fragment>',vertex='#include <begin_vertex>';if(!shader.vertexShader.includes(vertex)||!shader.fragmentShader.includes(token))throw Error('French source facade shader hook missing');
 shader.vertexShader='attribute vec4 aFrenchFacade; varying vec4 vFrenchFacade;\n'+shader.vertexShader.replace(vertex,vertex+'\n vFrenchFacade=aFrenchFacade;');
 shader.fragmentShader='varying vec4 vFrenchFacade;\n'+shader.fragmentShader.replace(token,`#ifdef USE_MAP
  float bay=clamp(floor(vMapUv.x+.00001),0.,vFrenchFacade.w-1.);
  float floorId=max(0.,floor(vMapUv.y-.00001));
  vec2 local=vec2(clamp(vMapUv.x-bay,.0001,.9999),clamp(vMapUv.y-floorId,.0001,.9999));
  float variant=mod(floor(vFrenchFacade.y)+bay*17.+floorId*11.,11.);
  float col=variant<4.?0.:variant<6.?1.:variant<10.?2.:3.;
  if(floorId<.5){col=abs(bay-vFrenchFacade.z)<.25?5.:(variant<8.||vFrenchFacade.w<=2.?4.:6.);if(col>4.5&&col<5.5){float story=max(1.8,fract(vFrenchFacade.y)*10.);float doorTop=min(.92,2.10/story),artTop=168./232.;local.y=local.y<doorTop?local.y*artTop/doorTop:artTop+(local.y-doorTop)*(1.-artTop)/(1.-doorTop);}}
  else if(vFrenchFacade.x>2.5&&variant>8.)col=7.;
  vec2 tileScale=vec2(1./8.,1./4.),interior=vec2(${FRENCH_FACADE_PAD/FRENCH_FACADE_TILE},${FRENCH_FACADE_PAD/FRENCH_FACADE_TILE})+local*${(FRENCH_FACADE_TILE-2*FRENCH_FACADE_PAD)/FRENCH_FACADE_TILE};
  vec2 atlasUV=(vec2(col,vFrenchFacade.x)+interior)*tileScale;
  #if __VERSION__ >= 300
   vec4 sampledDiffuseColor=textureGrad(map,atlasUV,dFdx(vMapUv)*tileScale*${(FRENCH_FACADE_TILE-2*FRENCH_FACADE_PAD)/FRENCH_FACADE_TILE},dFdy(vMapUv)*tileScale*${(FRENCH_FACADE_TILE-2*FRENCH_FACADE_PAD)/FRENCH_FACADE_TILE});
  #else
   vec4 sampledDiffuseColor=texture2D(map,atlasUV);
  #endif
  diffuseColor *= sampledDiffuseColor;
 #endif`);
}
