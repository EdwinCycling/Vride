// Representative Ladin/South Tyrolean facades for the bounded source-model
// Colfosco pilot only. Coordinates, heights, roof facets and foundations remain
// the existing BZ CC0 source; these are original archetypal details, not a
// surveyed reconstruction. No external texture, fake access road or collision.
const STYLES={
 'bz-c7d2054eff9f':{type:'timber',wall:'#e5d8c0',wood:'#554638',trim:'#bfab8c'},
 'bz-7b4e7661684c':{type:'stone',wall:'#d9cbb2',wood:'#71543d',trim:'#c6bda8'},
 'bz-d9b6fba45a9f':{type:'barn',wall:'#80684b',wood:'#553c27',trim:'#b59a72'},
 'bz-937469ecc52d':{type:'balcony',wall:'#e6d9c4',wood:'#704f37',trim:'#c2af8d'},
 'bz-8841f99225ba':{type:'stone',wall:'#d3c9b7',wood:'#6e4b38',trim:'#c1b6a2'},
 'bz-82af0fa19d89':{type:'balcony',wall:'#ddd9cb',wood:'#6a4930',trim:'#c8b99a'},
 'bz-eb9df23db162':{type:'hotel',wall:'#ead9bd',wood:'#57372a',trim:'#b9aa89'},
 'bz-ee42e9c6c7ef':{type:'chalet',wall:'#e5d3b6',wood:'#765440',trim:'#c5ae89'},
 'bz-90197dfebf91':{type:'cottage',wall:'#c7b694',wood:'#66452d',trim:'#b6a489'},
 'bz-26f67f8cc389':{type:'chalet',wall:'#e0d4bd',wood:'#6f5038',trim:'#c4b498'},
};
export const colfoscoStyle=b=>b?.zone==='Colfosco'?STYLES[b.id]??null:null;
// Extend the proven source-wall-supported kit to other mapped residential
// Ladin buildings. Colours / architectural archetypes are illustrative, not
// surveyed facades, and are stable by source ID and actual wall dimensions.
// A commerce, industry or farm source never acquires an invented dwelling.
const VILLAGE_STYLES={
 Gardena:[{type:'stone',wall:'#c8c0ab',wood:'#635044',trim:'#bcb4a0'},{type:'chalet',wall:'#d9cdb5',wood:'#584537',trim:'#bfa98b'},{type:'timber',wall:'#ddd1b9',wood:'#624b38',trim:'#c6b59b'},{type:'cottage',wall:'#c9b9a2',wood:'#72523d',trim:'#cabda8'}],
 Corvara:[{type:'balcony',wall:'#e5d7bf',wood:'#6b4d38',trim:'#cdbb9e'},{type:'chalet',wall:'#ddcfb3',wood:'#73513c',trim:'#c6b096'},{type:'stone',wall:'#d8cfbf',wood:'#6b5043',trim:'#c6bea8'},{type:'timber',wall:'#e3d8c3',wood:'#564638',trim:'#c7b598'}]
};
export function sellaLadinStyle(b){const old=colfoscoStyle(b);if(old)return old;const pool=VILLAGE_STYLES[b?.zone];if(!pool||b.use!=='residential')return null;const hash=parseInt(b.id.slice(3,10),16),style=pool[hash%pool.length];return {...style,representative:true};}
const mix=(a,b,t)=>a+(b-a)*t;
// Derive approximately planar facade groups from the actual source triangles.
// Local coordinates avoid cancellation at kilometre scale. A group never moves
// or repairs the source: the new decorative rectangles must be contained in the
// union of its triangles, sampling corners and interior before each placement.
export function colfoscoWallPlanes(b){
 const g=[],[cx,cz]=b.center,wall=b.wall;let base=Infinity;
 for(let i=1;i<wall.length;i+=3)base=Math.min(base,wall[i]);
 for(let i=0;i<wall.length;i+=9){const pts=[0,3,6].map(k=>[wall[i+k]-cx,wall[i+k+1]-base,wall[i+k+2]-cz]);const [a,c,d]=pts,u=c.map((v,j)=>v-a[j]),v=d.map((v,j)=>v-a[j]);let nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0],h=Math.hypot(nx,nz);
  if(h<1e-6||Math.abs(ny)/h>.10)continue; nx/=h;nz/=h;let plane=nx*a[0]+nz*a[2];if(plane<0){nx=-nx;nz=-nz;plane=-plane;}
  if(plane<.3)continue;
  let q=g.find(r=>r.nx*nx+r.nz*nz>.9997&&Math.abs(r.plane-plane)<.09);if(!q){q={nx,nz,plane,tx:-nz,tz:nx,triangles:[],sourceIndices:[],t0:Infinity,t1:-Infinity,y0:Infinity,y1:-Infinity};g.push(q);}
  const projected=pts.map(([x,y,z])=>[x*q.tx+z*q.tz,y]);if(pts.some(([x,,z])=>Math.abs(x*q.nx+z*q.nz-q.plane)>.12))continue;
  q.triangles.push(projected);q.sourceIndices.push(i/3);for(const [t,y] of projected){q.t0=Math.min(q.t0,t);q.t1=Math.max(q.t1,t);q.y0=Math.min(q.y0,y);q.y1=Math.max(q.y1,y);}
 }
 return g.filter(q=>q.triangles.length&&q.t1-q.t0>=2.6&&q.y1-q.y0>=3).map(q=>({...q,cx,cz,base})).sort((a,b)=>(b.t1-b.t0)-(a.t1-a.t0));
}
function insideTriangle(x,y,[a,b,c]){const det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);if(Math.abs(det)<1e-7)return false;const u=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/det,v=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/det;return u>=-.001&&v>=-.001&&u+v<=1.001;}
function supported(q,t0,t1,y0,y1){for(const i of [0,.25,.5,.75,1])for(const j of [0,.5,1])if(!q.triangles.some(t=>insideTriangle(mix(t0,t1,i),mix(y0,y1,j),t)))return false;return true;}
export function makeColfoscoFacadeDetails(THREE,b,detail=75,style=colfoscoStyle(b)){if(!style)return null;
 const positions=[],colors=[],stats={windows:0,balconies:0,longBalconies:0,balconyDoors:0,balconySupports:0,balconyPlanters:0,entrances:0,entryPads:0,timberPanels:0,fasciaEdges:0,deepEaves:0,eaveRafters:0,facades:0};
 const wood=new THREE.Color(style.wood),darkWood=wood.clone().multiplyScalar(.69),lightWood=wood.clone().multiplyScalar(1.23),leaf=new THREE.Color("#627846"),bloom=new THREE.Color("#9f6156");
 const color=(x,s=1)=>x.clone().multiplyScalar(s);
 function tri(a,b,c,k){positions.push(...a,...b,...c);for(let i=0;i<3;i++)colors.push(k.r,k.g,k.b);}
 function quad(a,b,c,d,k){tri(a,b,c,k);tri(a,c,d,k);}
 function box(q,t0,t1,y0,y1,o0,o1,k){const v=(t,y,o)=>[q.cx+t*q.tx+(q.plane+o)*q.nx,q.base+y,q.cz+t*q.tz+(q.plane+o)*q.nz],a=v(t0,y0,o0),b=v(t1,y0,o0),c=v(t1,y1,o0),d=v(t0,y1,o0),e=v(t0,y0,o1),f=v(t1,y0,o1),g=v(t1,y1,o1),h=v(t0,y1,o1);quad(e,f,g,h,k);quad(a,e,h,d,color(k,.75));quad(f,b,c,g,color(k,.78));quad(d,h,g,c,color(k,1.10));quad(a,b,f,e,color(k,.72));}
 function railSlab(q,t0,t1,y0,y1,o0,o1,k){box(q,t0,t1,y0,y1,o0,o1,k);}
 const plans=colfoscoWallPlanes(b),claddingBase=plans.length?Math.max(2.7,Math.floor((plans[0].y1-1.6)/2.7)*2.7+.05):Infinity;
 for(let fi=0;fi<plans.length;fi++){
  const q=plans[fi],len=q.t1-q.t0,seed=(parseInt(b.id.slice(3,10),16)^fi*193)>>>0;
  const timber=style.type==='timber'||style.type==='chalet'||style.type==='barn',balconyType=['timber','chalet','balcony','hotel'].includes(style.type);
  q.windows=[];let used=false;const addWindow=(t,y,w,h,balcony=false)=>{const a=t-w/2,c=t+w/2;if(!supported(q,a-.18,c+.18,y-.16,y+h+.12))return false;
   // Windows are authored into the source wall's own texture atlas. The
   // projection support test still rejects a missing wall, but no second
   // window surface can fight for depth with the wall at cycling distances.
   const row={t,y,w,h,balcony:false,shutters:(seed+Math.round(t*10))%4!==0,flower:detail>=55&&((fi+Math.round(t*3))%5===0)};q.windows.push(row);
   stats.windows++;used=true;return row;
  };
  // Timber upper floor panel is attached to verified source wall. Preserve roof
  // geometry; use non-tiling cladding and timber beams instead of hotel-grid UVs.
  // The actual wall material paints the upper story: never lay another
  // coplanar surface over its triangles (that caused distance-dependent z-fight).
  if(timber&&q.y1>claddingBase+.15)stats.timberPanels++;
  const bays=Math.max(1,Math.min(8,Math.floor(len/2.5))),spacing=len/bays;
  // Inferred floor rhythm coherent across the building, not a surveyed floor plan.
  for(let floor=0;floor<4;floor++){
   const y=.82+floor*2.7,w=style.type==='hotel'?1.10:style.type==='barn'?.70:1.04,h=style.type==='barn'?1.0:1.23;
   if(y+h>q.y1-.18)break;
   const balcony=balconyType&&floor===1&&fi<2&&len>=6.8;
   const aligned=[];
   for(let bay=0;bay<bays;bay++){const t=q.t0+spacing*(bay+.5);
    // No source-mapped access or supported threshold: omit doors/driveways.
    const row=addWindow(t,y,w,h,balcony);if(row)aligned.push(row);
   }
   // Divide the formerly continuous rail into individual two-bay or single
   // balcony units, with structural depth rather than iron-looking flat lines.
   if(balcony&&aligned.length){let i=0;
    while(i<aligned.length){const one=aligned[i],two=aligned[i+1];let rows=two&&two.t-one.t<=spacing*1.1&&two.t-one.t+1.50<=5.2?[one,two]:[one];i+=rows.length;
     const left=Math.max(q.t0+.20,rows[0].t-.76),right=Math.min(q.t1-.20,rows.at(-1).t+.76),lower=y-.68,width=right-left,dep=style.type==='hotel'?1.04:.96;
     if(width<1.38||!supported(q,left,right,lower-.10,lower+.86))continue;
     // Painted generic balcony-level glazed door is allowed only on a real
     // supported balcony. Do not invent a surveyed entrance or ground access.
     let door=null;for(const row of rows){const a=row.t-.57,c=row.t+.57,lo=lower+.04,hi=y+h+.02;if(supported(q,a,c,lo,hi)){door=row;row.door={y:lo,top:hi,w:1.04};row.shutters=false;row.flower=false;stats.balconyDoors++;break;}}
     if(!door)continue;
     for(const row of rows){row.balcony=true;row.flower=false;}
     railSlab(q,left,right,lower-.17,lower,.04,dep,wood);
     railSlab(q,left,right,lower+.80,lower+.94,dep-.15,dep+.01,darkWood);
     railSlab(q,left,right,lower+.10,lower+.24,dep-.14,dep,wood);
     for(const x of [left+.08,right-.08]){
      box(q,x-.07,x+.07,lower+.01,lower+.99,dep-.15,dep+.015,darkWood);
      box(q,x-.065,x+.065,lower+.79,lower+.89,.08,dep-.11,darkWood);
      // Side handrail joins source wall directly; no redundant hidden rear post.
     }
     if(detail>=55){
      const count=Math.max(2,Math.floor(width/.31)-1);
      for(let j=1;j<=count;j++){const t=left+width*j/(count+1);box(q,t-.103,t+.103,lower+.23,lower+.82,dep-.125,dep-.015,j%3===0?lightWood:wood);}
      // Sturdy visible side returns rather than a floating rail at the ends.
      for(const x of [left+.06,right-.06])for(let o=.34;o<dep-.15;o+=.30)box(q,x-.04,x+.04,lower+.25,lower+.79,o-.06,o+.06,wood);
     }else railSlab(q,left,right,lower+.20,lower+.81,dep-.10,dep-.018,wood);
     for(const x of (detail>=55?(width>3.5?[left+.24,(left+right)*.5,right-.24]:[left+.24,right-.24]):[(left+right)*.5]))if(supported(q,x-.12,x+.12,lower-.37,lower-.13)){
      box(q,x-.115,x+.115,lower-.32,lower-.14,.03,dep-.09,darkWood);stats.balconySupports++;
     }
     // Sparse representative wooden flower boxes, attached to the rail rather
     // than free-floating facade decoration. High detail only.
     if(detail>=55&&(seed+i)%6===0&&width>2.2){const x=(left+right)*.5;box(q,x-.37,x+.37,lower+.86,lower+1.035,dep-.16,dep+.025,darkWood);box(q,x-.32,x+.32,lower+1.035,lower+1.11,dep-.13,dep+.005,leaf);for(const off of [-.14,.14])box(q,x+off-.065,x+off+.065,lower+1.09,lower+1.16,dep-.095,dep+.003,bloom);stats.balconyPlanters++;}
     stats.balconies++;if(width>5.5)stats.longBalconies++;
    }
   }
  }
  if(used)stats.facades++;
 }
 // Extend a bounded original timber eave from each actual source boundary
 // edge. It follows the adjacent roof plane (no invented ridge or roof height).
 const roofEdges=new Map(),key=p=>p.map(x=>Math.round(x*100)).join(',');
 const corners=new Map(),roofKey=parseInt(b.id.slice(3,10),16);const roofColor=new THREE.Color(['#665d53','#53585a','#72594a'][(roofKey>>>3)%3]);
 for(let i=0;i<b.roof.length;i+=9)for(let k=0;k<3;k++){
  const a=b.roof.slice(i+3*k,i+3*k+3),j=((k+1)%3)*3,c=b.roof.slice(i+j,i+j+3),o=((k+2)%3)*3,d=b.roof.slice(i+o,i+o+3),id=[key(a),key(c)].sort().join('|');
  if(roofEdges.has(id))roofEdges.get(id).n++;else roofEdges.set(id,{a,c,d,n:1});
 }
 const ext=[];for(const {a,c,d,n} of roofEdges.values()){
  if(n!==1)continue;const dx=c[0]-a[0],dz=c[2]-a[2],len=Math.hypot(dx,dz);if(len<.32)continue;
  let nx=-dz/len,nz=dx/len;const inward=[d[0]-(a[0]+c[0])/2,d[2]-(a[2]+c[2])/2];if(inward[0]*nx+inward[1]*nz>0){nx=-nx;nz=-nz;}
  const u=c.map((x,j)=>x-a[j]),v=d.map((x,j)=>x-a[j]),rx=u[1]*v[2]-u[2]*v[1],ry=u[2]*v[0]-u[0]*v[2],rz=u[0]*v[1]-u[1]*v[0],horizontal=Math.abs(c[1]-a[1])/len<.22;
  const depth=horizontal?(style.type==='barn'?.43:['timber','chalet'].includes(style.type)?.65:.52):.41,dy=Math.abs(ry)>1e-6?Math.max(-.36,Math.min(.08,-(rx*nx+rz*nz)/ry*depth)):-.04,offset=[nx*depth,dy,nz*depth];
  ext.push({a,c,nx,nz,len,depth,dy,horizontal,offset});for(const p of [a,c]){const k=key(p);if(!corners.has(k))corners.set(k,[]);corners.get(k).push(offset);}
 }
 const outer=(p)=>{const a=corners.get(key(p)),o=[0,1,2].map(k=>a.reduce((n,v)=>n+v[k],0)/a.length);return p.map((v,k)=>v+o[k]);};
 for(const {a,c,nx,nz,len,horizontal,offset} of ext){
  const aa=outer(a),cc=outer(c),lo=p=>[p[0],p[1]-.14,p[2]],al=lo(a),cl=lo(c),aal=lo(aa),ccl=lo(cc);
  quad(a,c,cc,aa,roofColor);quad(al,aal,ccl,cl,wood);quad(aa,cc,ccl,aal,darkWood);stats.fasciaEdges++;stats.deepEaves++;
  // Roof underside rafters. They are integrated with the bounded overhang and
  // never extend into the roof mesh or down across a road/terrain clearance.
  if(detail>=55&&horizontal&&len>=1.8){const num=Math.max(1,Math.floor(len/1.25));for(let j=0;j<num;j++){
   const t=(j+.5)/num,half=.058/len,left=Math.max(0,t-half),right=Math.min(1,t+half),p0=a.map((x,k)=>mix(x,c[k],left)),p1=a.map((x,k)=>mix(x,c[k],right)),o0=aa.map((x,k)=>mix(x,cc[k],left)),o1=aa.map((x,k)=>mix(x,cc[k],right)),up=p=>[p[0],p[1]-.12,p[2]],down=p=>[p[0],p[1]-.28,p[2]];
   quad(up(p0),up(o0),down(o0),down(p0),wood);quad(up(p1),down(p1),down(o1),up(o1),wood);quad(down(p0),down(o0),down(o1),down(p1),darkWood);quad(up(o0),up(o1),down(o1),down(o0),lightWood);stats.eaveRafters++;
  }}
 }
 if(!positions.length)return null;
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();geometry.computeBoundingSphere();return {geometry,stats:{...stats,triangles:positions.length/9},style,plans,claddingBase,timber:stats.timberPanels>0};
}

// One bounded original atlas per building, placed directly on source triangles.
// A separate material and UV set isolates the pilot from all other villages.
export function colfoscoFacadeAtlas(THREE,b,pilot,detail=75,doc=null){
 const {plans,style,claddingBase,timber}=pilot,tile=detail>=55?256:128,pad=8,cols=Math.min(4,plans.length+1),rows=Math.ceil((plans.length+1)/cols),width=cols*tile,height=rows*tile,uv=new Float32Array(b.wall.length/3*2);
 const slot=i=>[(i%cols)*tile,Math.floor(i/cols)*tile],uvFor=(i,x,y)=>{const [a,c]=slot(i);return [(a+pad+x*(tile-2*pad))/width,1-(c+pad+(1-y)*(tile-2*pad))/height];};
 for(let i=0;i<uv.length;i+=2){const [u,v]=uvFor(0,.5,.5);uv[i]=u;uv[i+1]=v;}
 for(let i=0;i<plans.length;i++){const q=plans[i];for(let j=0;j<q.triangles.length;j++){const row=q.sourceIndices[j],t=q.triangles[j];for(let k=0;k<3;k++){const [u,v]=uvFor(i+1,(t[k][0]-q.t0)/(q.t1-q.t0),(t[k][1]-q.y0)/(q.y1-q.y0));uv[(row+k)*2]=u;uv[(row+k)*2+1]=v;}}}
 if(!doc)return {uv,texture:null,pixels:width*height};const canvas=doc.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d');
 const col=x=>new THREE.Color(x),dark=x=>'#'+col(x).multiplyScalar(.68).getHexString(),woodDark=dark(style.wood),shutterColor=style.type==='stone'?'#805649':style.type==='chalet'?'#59604c':style.type==='hotel'?'#5e5146':style.wood,shutterDark=dark(shutterColor);
 ctx.fillStyle=style.wall;ctx.fillRect(0,0,width,height);
 for(let i=0;i<plans.length;i++){
  const q=plans[i],[sx,sy]=slot(i+1),len=q.t1-q.t0,ht=q.y1-q.y0,X=t=>sx+pad+(t-q.t0)/len*(tile-2*pad),Y=y=>sy+pad+(1-(y-q.y0)/ht)*(tile-2*pad);
  const rect=(t0,t1,y0,y1,c)=>{ctx.fillStyle=c;ctx.fillRect(X(t0),Y(y1),X(t1)-X(t0),Y(y0)-Y(y1));};
  ctx.save();ctx.beginPath();ctx.rect(sx,sy,tile,tile);ctx.clip();const plaster=ctx.createLinearGradient(0,sy,0,sy+tile);plaster.addColorStop(0,style.wall);plaster.addColorStop(.8,style.wall);plaster.addColorStop(1,dark(style.wall));ctx.fillStyle=plaster;ctx.fillRect(sx,sy,tile,tile);
  if(timber&&claddingBase<q.y1){const edge=Math.max(sy,Math.min(sy+tile,Y(claddingBase)));ctx.fillStyle=woodDark;ctx.fillRect(sx,sy,tile,edge-sy);if(detail>=55){for(let t=q.t0;t<=q.t1;t+=.35){const px=X(t);ctx.fillStyle='rgba(20,12,8,.14)';ctx.fillRect(px,sy,1,edge-sy);ctx.fillStyle='rgba(234,216,185,.07)';ctx.fillRect(px+1,sy,1,edge-sy);}}}
  for(const w of q.windows){const opening=w.door??{y:w.y,top:w.y+w.h,w:w.w},a=w.t-opening.w/2,c=w.t+opening.w/2,y=opening.y,h=opening.top-y;const frame=detail>=55?style.trim:"#927d66";rect(a-.10,c+.10,y-.10,y+h+.10,'#6a5140');rect(a-.055,c+.055,y-.035,y+h+.04,frame);
   // One coherent shadow/reveal and glass painted on the same wall surface.
   rect(a+.07,c-.07,y+.075,y+h-.075,'#30434b');
   if(w.door){rect(a+.07,c-.07,y+.075,y+.45,style.wood);rect(w.t-.035,w.t+.035,y+.07,y+h-.065,frame);}if(detail>=55){rect(a+.09,c-.09,y+h-.30,y+h-.13,'#607575');rect(w.t-.025,w.t+.025,y+.06,y+h-.06,'#c7bdab');rect(a+.065,c-.065,y+h*.54-.023,y+h*.54+.023,'#c7bdab');if(!w.door)rect(a-.11,c+.11,y-.135,y-.08,'#8e8170');}
   if(w.shutters){const sh=Math.min(.34,w.w*.36);rect(a-sh-.02,a-.015,y,y+h,shutterColor);rect(c+.015,c+sh+.02,y,y+h,shutterColor);if(detail>=55)for(let o=.1;o<h;o+=.15){rect(a-sh,a-.04,y+o,y+o+.012,shutterDark);rect(c+.04,c+sh,y+o,y+o+.012,shutterDark);}}
   if(w.flower){rect(a+.025,c-.025,y-.18,y-.09,style.wood);rect(a+.08,c-.08,y-.09,y+.01,'#637442');for(const j of [.22,.5,.78]){const f=mix(a,c,j);rect(f-.045,f+.045,y,y+.07,'#af655a');}}
  }
  ctx.restore();
 }
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;return {uv,texture,pixels:width*height};
}
