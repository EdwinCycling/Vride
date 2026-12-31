// Authored Alpine Valley native region, not a measured botanical inventory.
// Aspect ratios from the .05 Blender pack as shipped (width/height bounding box).
const SPECIES=Object.freeze({spruce:{family:'pine',aspect:.544,max:22},pine:{family:'pine',aspect:.723,max:19},larch:{family:'pine',aspect:.529,max:22},fir:{family:'pine',aspect:.575,max:22},birch:{family:'broadleaf',aspect:.614,max:17},beech:{family:'broadleaf',aspect:1.055,max:20},maple:{family:'broadleaf',aspect:1.033,max:18},alder:{family:'broadleaf',aspect:.872,max:15}});
export const ALPINE_TREE_LINE_M=240;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function random(x,z,salt=0){let a=Math.imul(Math.round(x*13),0x9e3779b1)^Math.imul(Math.round(z*17),0x85ebca77)^Math.imul(salt,0xc2b2ae3d);a=Math.imul(a^(a>>>16),0x21f0aaad);a=Math.imul(a^(a>>>15),0x735a2d97);return ((a^(a>>>15))>>>0)/4294967296;}
export function alpineTreeSpec({x,y,z,roadDistance=Infinity,roadHalfWidth=3.5}){
 if(!Number.isFinite(x+y+z)||y<2||y>ALPINE_TREE_LINE_M)return null;
 const r=(salt)=>random(x,z,salt),cold=clamp((y-45)/195,0,1),broadChance=.33*(1-cold)**1.5;
 const species=r(101)<broadChance?(y<42&&r(102)<.23?'alder':['birch','beech','maple'][Math.floor(r(103)*3)]):cold>.60?['spruce','larch','fir'][Math.floor(r(104)*3)]:['spruce','pine','larch','fir'][Math.floor(r(104)*4)];
 const info=SPECIES[species],ageP=r(111),age=ageP<.23?'young':ageP<.70?'medium':'mature',range=age==='young'?[3,6]:age==='medium'?[7,12]:[13,info.max];
 // The local authored tree line is intentionally lower than world Alpine routes.
 const height=Math.min(info.max,Math.max(3,(range[0]+r(112)*(range[1]-range[0]))*(1-.37*cold**2)));
 // Width is bounded conservatively against visible road edges. Same physical
 // width is stored for both distant fallback and close-up .05 Blender tree.
 const width=Math.min(height*info.aspect*(.91+.08*r(113)),Number.isFinite(roadDistance)?Math.max(.4,2*(roadDistance-roadHalfWidth-.6)):Infinity);
 if(width<height*.20)return null;
 return Object.freeze({x,y,z,species,family:info.family,age,height,width,yaw:r(114)*Math.PI*2,rootY:y-.22,radius:width/2});
}
export function planNativeAlpineTrees(spots,{contains,nearest,protectedLand=()=>false,occupied=[]}){
 const accepted=new Map(),cells=new Map(),cell=5,key=(i,j)=>`${i}:${j}`,rows=[],stats={input:0,retained:0,duplicate:0,protected:0,aboveTreeLine:0,invalid:0,bySpecies:{},byAge:{}};
 const add=(x,z)=>{const k=key(Math.floor(x/cell),Math.floor(z/cell));if(!cells.has(k))cells.set(k,[]);cells.get(k).push([x,z]);};
 const duplicate=(x,z)=>{const i=Math.floor(x/cell),j=Math.floor(z/cell);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const p of cells.get(key(i+a,j+b))??[])if(Math.hypot(p[0]-x,p[1]-z)<2.5)return true;return false;};
 const fixed=occupied.filter(o=>Number.isFinite(o.x+o.z));
 for(const row of spots){const [x,y,z]=row;if(!contains(x,z))continue;stats.input++;
  if(y>ALPINE_TREE_LINE_M){stats.aboveTreeLine++;continue;}const r=nearest(x,z,48),spec=alpineTreeSpec({x,y,z,roadDistance:r?.d??Infinity,roadHalfWidth:r?.kind==='trail'?1.15:r?.kind==='track'?4.5:3.5});
  if(!spec){stats.invalid++;continue;}
  if(protectedLand(x,z)||fixed.some(o=>Math.hypot(o.x-x,o.z-z)<(o.radius??(Number.isFinite(o.width)?o.width/2:3))+spec.radius+.8)){stats.protected++;continue;}
  if(duplicate(x,z)){stats.duplicate++;continue;}add(x,z);accepted.set(row,spec);rows.push(spec);stats.retained++;stats.bySpecies[spec.species]=(stats.bySpecies[spec.species]??0)+1;stats.byAge[spec.age]=(stats.byAge[spec.age]??0)+1;
 }
 return {accepted,rows,stats};
}
// Occupation uses actual acceptance from settlement kit, not square bounds.
// Rooted native verge blades need the same clearance as travelling meadow blades.
export function nativeYardBlocks(site,x,z,margin=.42){
 if(site?.style!=='alpine'||Math.hypot(site.x-x,site.z-z)>65)return false;
 for(const o of site.objects){const c=Math.cos(o.yaw),s=Math.sin(o.yaw),dx=x-o.x,dz=z-o.z;if(Math.abs(c*dx-s*dz)<=o.w/2+margin&&Math.abs(s*dx+c*dz)<=o.d/2+margin)return true;}
 for(const path of site.yard?.paths??[])for(let i=1;i<path.sections.length;i++){
  const a=path.sections[i-1][1],b=path.sections[i][1],dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz,t=l>1e-8?clamp(((x-a.x)*dx+(z-a.z)*dz)/l,0,1):0;if(Math.hypot(x-a.x-t*dx,z-a.z-t*dz)<=path.width/2+margin)return true;
 }
 return false;
}
// Readable rounded crown at cheaper graphics settings. Same root, measured
// dimensions and rotation as near Blender entry; no extra vegetation owner.
export function nativeAlpineBroadleafFallback(T,canvas2d){
 const [canvas,ctx]=canvas2d(256,256);let seed=616743;const r=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 for(let i=0;i<1300;i++){const a=r()*Math.PI*2,d=Math.sqrt(r())*(112+7*Math.sin(a*5)),tone=24+r()*54|0,h=i%6===0?10:0;ctx.fillStyle=`rgb(${tone*.76+h*.6|0},${tone+31+h},${tone*.46|0})`;ctx.beginPath();ctx.ellipse(128+Math.cos(a)*d,128+Math.sin(a)*d*.89,3.8+r()*5.8,2.4+r()*4.1,r()*Math.PI,0,Math.PI*2);ctx.fill();}
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const positions=[],uv=[],norm=[],ix=[];function quad(corners){const start=positions.length/3;corners.forEach(([x,y,z],i)=>{positions.push(x,y,z);uv.push(i===0||i===3?0:1,i>=2?1:0);const n=new T.Vector3(x,y-.58,z).normalize();norm.push(n.x,n.y,n.z);});ix.push(start,start+1,start+2,start,start+2,start+3);}
 for(let i=0;i<4;i++){const a=i*Math.PI/4,x=Math.cos(a)*.5,z=Math.sin(a)*.5;quad([[-x,.28,-z],[x,.28,z],[x,1,z],[-x,1,-z]]);}for(const y of [.53,.78])quad([[-.35,y,-.35],[.35,y,-.35],[.35,y,.35],[-.35,y,.35]]);
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));geo.setIndex(ix);geo.computeBoundingSphere();
 const trunk=new T.CylinderGeometry(.010,.022,.52,6).translate(0,.26,0),material=new T.MeshStandardMaterial({map,alphaTest:.40,side:T.DoubleSide,roughness:.92});
 return {geo,trunk,material};
}
// Exact bounded paths/lot mask for the travelling meadow layer. Rooted tufts
// use nativeYardBlocks directly, preventing a second unmasked owner.
export function nativeAlpineYardMask(site){
 if(site?.style!=='alpine'||!site.objects?.length)return null;
 const size=256,step=.36,span=size*step,origin=[site.x-span/2,site.z-span/2],data=new Uint8Array(size*size);
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){const x=origin[0]+(i+.5)*step,z=origin[1]+(j+.5)*step;if(nativeYardBlocks(site,x,z,.23))data[j*size+i]=255;}
 return {data,size,step,span,origin};
}

// Pack up to four authored native scenery lots in one R8 texture. Each strip
// occupies an independent physical world origin, so grass between stays intact.
export function nativeAlpineYardAtlas(sites){
 const eligible=(sites??[]).filter(s=>s?.style==='alpine'&&s.objects?.length),masks=eligible.slice(0,4).map(nativeAlpineYardMask);if(!masks.length)return null;
 const {size,span}=masks[0],width=size*masks.length,data=new Uint8Array(width*size);
 for(let j=0;j<size;j++)for(let i=0;i<masks.length;i++)data.set(masks[i].data.subarray(j*size,(j+1)*size),j*width+i*size);
 return {data,size,width,span,origins:masks.map(m=>m.origin),count:masks.length,overflow:eligible.length-masks.length};
}
