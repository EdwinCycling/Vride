// Independent scenery-only scene module. All authored meshes procedural; no third-party art.
// Building details are representative Alpine styling attached to the real OSM footprint.
export function colfoscoFacadeDetailSeed(osmId, wallIndex, floor, bay){
  return ((Math.imul(osmId|0,31)+wallIndex*17+floor*7+bay*13)>>>0)%12;
}
export function colfoscoHasShutters(osmId,wallIndex,floor,bay){
  return colfoscoFacadeDetailSeed(osmId,wallIndex,floor,bay)%4!==0;
}
export function colfoscoHasFlowerBox(osmId,wallIndex,floor,bay){
  return floor===0&&colfoscoFacadeDetailSeed(osmId,wallIndex,floor,bay)%3===0;
}

function* buildColfoscoScenery({THREE,scene,meshH,data,extraFacadeDetail=false,terrainGroundedFoundation=false}){
 if(!THREE||!scene||typeof meshH!=='function'||data?.kind!=='colfosco-osm-qa-scenery-v1')throw Error('Missing local Colfosco scenery inputs');
 const group=new THREE.Group();group.name='colfosco-osm-qa-scenery-v1';scene.add(group);
 const col=v=>new THREE.Color(v),shade=(v,k)=>col(v).multiplyScalar(k),vec=(p,y)=>[p[0],y,p[1]];
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,side:THREE.DoubleSide});
 const facadeMaterial=extraFacadeDetail?material.clone():null;
 if(facadeMaterial){
  facadeMaterial.roughness=.94;
  facadeMaterial.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 vColfoscoFacadePos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvColfoscoFacadePos=position;');
   shader.fragmentShader='varying vec3 vColfoscoFacadePos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec3 fp=vColfoscoFacadePos;
    float grain=fract(sin(dot(floor(fp*vec3(19.,31.,23.)),vec3(12.9898,78.233,37.719)))*43758.5453);
    float fine=fract(sin(dot(floor(fp*vec3(71.,83.,67.)),vec3(39.346,11.135,83.155)))*24634.6345);
    float broad=fract(sin(dot(floor(fp.xz*4.0),vec2(17.17,91.7)))*1731.53);
    float mottling=(grain-.5)*.045+(fine-.5)*.017+(broad-.5)*.05;
    diffuseColor.rgb*=1.0+mottling;
    float chalkWear=smoothstep(.72,.98,grain)*.035;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.66,.59),chalkWear);`);
  };
  facadeMaterial.customProgramCacheKey=()=> 'colfosco-optin-facade-microtexture-v1';
 }
 let finished=false;
 const release=()=>{group.traverse(o=>o.geometry?.dispose());material.dispose();facadeMaterial?.dispose();group.removeFromParent();};
 try {
 let liveDetail=0; const stat={source:data.stats,drawBatches:0,trianglesBase:0,trianglesHighOnly:0,collectiveMeshMaxExpansionM:.25,terrainVoids:[],maxFoundationsM:0,foundationSamples:0,foundationVoidRejected:0,foundationReliefRejected:0,foundationMaxGroundGapM:0,foundationMaxBurialM:0,foundationAudit:[],buildingRoofTops:{},representativeChurches:[]};
 const factory=()=>({xyz:[],rgb:[]});
 const add=(g,q,c)=>{g.xyz.push(...q);g.rgb.push(c.r,c.g,c.b);};
 function tri(g,a,b,c,k){add(g,a,k);add(g,b,k);add(g,c,k);}
 function quad(g,a,b,c,d,k){tri(g,a,b,c,k);tri(g,a,c,d,k);}
 function roofTri(g,points,findY,c){
  const pp=points.map(v=>new THREE.Vector2(...v));
  for(const [a,b,e] of THREE.ShapeUtils.triangulateShape(pp,[]))tri(g,vec(points[a],findY(points[a])),vec(points[b],findY(points[b])),vec(points[e],findY(points[e])),c);
 }
 function solid(g,min,max,c){
  const [a,b,d]=min,[e,f,h]=max;
  const A=[a,b,d],B=[e,b,d],C=[e,f,d],D=[a,f,d],E=[a,b,h],F=[e,b,h],G=[e,f,h],H=[a,f,h];
  quad(g,A,B,C,D,c);quad(g,E,H,G,F,c);quad(g,A,D,H,E,c);quad(g,B,F,G,C,c);quad(g,D,C,G,H,c);quad(g,A,E,F,B,c);
 }
 const chunks=new Map(), types=new Set();
 const height=(x,z)=>{const a=meshH(x,z);return Number.isFinite(a)?a:null;};
 for(const item of data.buildings){
  yield;
  const p=item.footprint,cc=item.center,u=item.U,v=[-u[1],u[0]],cross=(q)=>[(q[0]-cc[0])*u[0]+(q[1]-cc[1])*u[1],(q[0]-cc[0])*v[0]+(q[1]-cc[1])*v[1]];
  const zs=p.map(q=>height(...q)); if(zs.some(z=>z===null)){stat.terrainVoids.push(item.osmId);if(terrainGroundedFoundation)stat.foundationVoidRejected++;continue}
  // Sample the mapped perimeter on the same rendered terrain triangles. The denser
  // samples are for the foundation skirt only: they never move the mapped footprint,
  // floor, eaves, ridge, or roof. Reject the whole footprint if any boundary point
  // crosses a terrain void instead of bridging a hole with invented fill.
  const edgeGround=[]; let boundaryReliefMin=Infinity,boundaryReliefMax=-Infinity,boundaryVoid=false;
  for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const steps=terrainGroundedFoundation?Math.max(1,Math.ceil(len/1.0)):1,edge=[];
    for(let k=0;k<=steps;k++){
      const t=k/steps,q=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],y=height(...q);
      if(y===null){boundaryVoid=true;break;}
      edge.push({q,y});boundaryReliefMin=Math.min(boundaryReliefMin,y);boundaryReliefMax=Math.max(boundaryReliefMax,y);
    }
    if(boundaryVoid)break;
    edgeGround.push(edge);
  }
  if(boundaryVoid){stat.terrainVoids.push(item.osmId);if(terrainGroundedFoundation)stat.foundationVoidRejected++;continue;}
  if(terrainGroundedFoundation&&boundaryReliefMax-boundaryReliefMin>3){stat.terrainVoids.push(item.osmId);stat.foundationReliefRejected++;continue;}
  const med=[...zs].sort((a,b)=>a-b)[Math.floor(zs.length/2)],topFloor=Math.max(...zs),base=Math.min(topFloor,med+.85),eave=base+item.eaveM;
  stat.maxFoundationsM=Math.max(stat.maxFoundationsM,base-Math.min(...zs));
  const dist=p.map(cross),width=Math.max(1,...dist.map(a=>Math.abs(a[1]))),length=Math.max(1,...dist.map(a=>Math.abs(a[0])));
  const roofY=q=>{const [a,b]=cross(q);let h=1-Math.abs(b)/width;
    if(item.roof==='hip')h=Math.min(h,(1-Math.abs(a)/length)*1.6);
    if(item.roof==='shed')h=.5-b/(2*width);
    if(item.roof==='cross-gable')h=Math.max(h,Math.min(.83,(1-Math.abs(a)/length)*(1.12-.45*Math.abs(b)/width)));
    if(item.roof==='long-gable')h=Math.pow(Math.max(0,h),.83);
    return eave+Math.max(0,h)*item.roofM;
  };
  const roofTop=Math.max(...p.map(roofY),...item.facets.flat().map(roofY));
  stat.buildingRoofTops[item.osmId]=roofTop;
  if(terrainGroundedFoundation)stat.foundationAudit.push({osmId:item.osmId,samples:edgeGround.reduce((n,e)=>n+e.length,0),reliefM:boundaryReliefMax-boundaryReliefMin,groundContactErrorM:.10,maxPerimeterDeviationM:0,roofTopM:roofTop});
  const id=Math.floor(item.st/125);
  if(!chunks.has(id))chunks.set(id,{b:factory(),h:factory(),cx:0,cz:0,n:0});
  const ch=chunks.get(id),G=ch.b,H=ch.h;ch.cx+=cc[0];ch.cz+=cc[1];ch.n++;types.add(item.kind);
  const wood=col(item.timber), plaster=col(item.wall),stone=col(item.vernacularMasonry?item.wall:item.kind==='render-stone'?'#9b8e7c':'#756f66'),glass=col('#253744'),sill=col('#cec0a2'),red=col('#a34f42');
  const bounded=THREE.ShapeUtils.isClockWise(p.map(q=>new THREE.Vector2(...q)));
  for(let i=0;i<p.length;i++){
    const j=(i+1)%p.length,a=p[i],b=p[j],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.2)continue;
    const sign=bounded?1:-1,n=[-dz/len*sign,dx/len*sign],wall=(s,y,o=0)=>[a[0]+dx*s+n[0]*o,y,a[1]+dz*s+n[1]*o];
    const pad=(s0,s1,y0,y1,o,c,g=H)=>quad(g,wall(s0,y0,o),wall(s1,y0,o),wall(s1,y1,o),wall(s0,y1,o),c);
    if(terrainGroundedFoundation){
      const samples=edgeGround[i];
      for(let k=1;k<samples.length;k++){
        const s0=samples[k-1],s1=samples[k],g0=s0.y-.10,g1=s1.y-.10,top=base+.30;
        // A narrow wall-following plinth strip grounded at every sample of the actual
        // terrain mesh. Any below-grade portion is hidden in terrain; no false terrace
        // or terrain fill is created. Roof and facade tops remain at original heights.
        quad(G,vec(s0.q,g0),vec(s1.q,g1),vec(s1.q,top),vec(s0.q,top),stone);
        stat.foundationSamples+=1;
        stat.foundationMaxGroundGapM=Math.max(stat.foundationMaxGroundGapM,.10);
        stat.foundationMaxBurialM=Math.max(stat.foundationMaxBurialM,Math.max(0,Math.max(s0.y,s1.y)-top));
      }
    }else{
      const gapA=zs[i]-.35,gapB=zs[j]-.35;
      quad(G,vec(a,gapA),vec(b,gapB),vec(b,base+.30),vec(a,base+.30),stone);
    }
    const band=item.kind==='timber'||item.kind==='balcony'||item.kind==='chalet'?base+item.eaveM*.58:eave;
    pad(0,1,base+.30,band,0,plaster,G);
    if(band<eave)pad(0,1,band,eave,.012,wood,G);
    // Share roof outline knots: the gable facade must meet every ridge junction, not just edge endpoints.
    const knots=[0,1];
    for(const c of item.facets.flat()){
      const t=((c[0]-a[0])*dx+(c[1]-a[1])*dz)/(len*len);
      if(t>0.0001&&t<.9999&&Math.hypot(c[0]-a[0]-t*dx,c[1]-a[1]-t*dz)<.002)knots.push(t);
    }
    const cut=[...new Set(knots)].sort((a,b)=>a-b);
    for(let d=1;d<cut.length;d++){
      const s0=cut[d-1],s1=cut[d],j0=[a[0]+s0*dx,a[1]+s0*dz],j1=[a[0]+s1*dx,a[1]+s1*dz];
      quad(G,vec(j0,eave),vec(j1,eave),vec(j1,roofY(j1)),vec(j0,roofY(j0)),item.vernacularMasonry||item.kind==='hotel'||item.kind==='church'?plaster:wood);
    }
    pad(0,1,eave-.15,eave+.045,.10,wood,G);
    if(len<2.1)continue;
    if(item.kind==='church'){
      // Restrained tall arched window panels on vertical wall planes, no residential balconies/shutters.
      const count=Math.max(1,Math.min(3,Math.floor(len/3.5)));
      for(let j=0;j<count;j++){const c=(j+1)/(count+1),hw=Math.min(.46/len,.10),lo=base+(item.chapelDetail?1.2:1.7),hi=eave-(item.chapelDetail?.85:1.6);
       pad(c-hw-.09/len,c+hw+.09/len,lo-.08,hi,.045,sill,G);pad(c-hw,c+hw,lo,hi,.07,glass,G);
       for(let a=0;a<8;a++){const f=a*Math.PI/8,t=(a+1)*Math.PI/8;tri(G,wall(c,hi,.071),wall(c+hw*Math.cos(f),hi+.46*Math.sin(f),.071),wall(c+hw*Math.cos(t),hi+.46*Math.sin(t),.071),glass);}
      }
      if(i===0&&len>3)pad(.42,.58,base+.30,base+2.35,.075,wood,G);
      continue;
    }
    const bays=Math.max(1,Math.min(11,Math.floor(len/(item.kind==='hotel'?2.4:2.9))));
    const baysH=item.kind==='shed'?1:item.floors;
    if(extraFacadeDetail&&i===0&&len>5&&item.kind!=='shed'){
      // A restrained ground-level timber entrance; attached to the actual mapped wall only.
      const s=.14,half=Math.min(.48/len,.055),doorBottom=base+.27,doorTop=Math.min(base+2.22,eave-.18);
      if(doorTop-doorBottom>1.65){
        pad(s-half-.055/len,s+half+.055/len,doorBottom-.045,doorTop+.055,.105,stone,H);
        pad(s-half,s+half,doorBottom,doorTop,.142,shade(item.timber,.63),H);
        pad(s-half+.045/len,s+half-.045/len,doorBottom+.06,doorTop-.08,.158,wood,H);
        pad(s-half+.07/len,s+half-.07/len,doorBottom+.13,doorTop-.15,.171,shade(item.timber,.78),H);
        pad(s-half+.09/len,s+half-.09/len,doorBottom+.77,doorBottom+.82,.178,shade(item.timber,1.14),H);
        pad(s+half-.10/len,s+half-.065/len,doorBottom+.92,doorBottom+1.00,.185,sill,H);
      }
    }
    // Ground-contact plinth course follows the real mapped wall and eases the building into the relief.
    if(extraFacadeDetail&&item.kind!=='shed'){
      const blocks=Math.max(2,Math.min(14,Math.floor(len/1.1)));
      for(let k=0;k<blocks;k++){
        const s0=k/blocks,s1=(k+1)/blocks-.009/len;
        const tone=(item.osmId+k+i)%3===0?shade(stone,1.12):shade(stone,.91);
        pad(s0,s1,base+.30,base+.53,.048,tone,H);
        pad(s0,s1,base+.52,base+.565,.052,shade(stone,.72),H);
      }
    }
    for(let fl=0;fl<baysH;fl++){
      const W=(item.kind==='hotel'?1.1:.88)/len,y=base+.92+fl*(item.eaveM-.5)/baysH;
      if(y+1.23>eave-.12)continue;
      for(let ww=0;ww<bays;ww++){
        const s=(ww+1)/(bays+1),f0=s-W/2,f1=s+W/2;
        if(fl===0&&ww===0&&i%3===0&&len>3.5&&item.kind!=='shed'){
          pad(f0,f1,base+.25,y+1.10,.038,wood);
          pad(f0+.006,f1-.006,base+.30,y+1.065,.044,shade(item.timber,1.18));continue;
        }
        pad(f0-.12/len,f1+.12/len,y-.10,y+1.24,.037,(fl>0&&band<eave)?wood:sill);
        pad(f0,f1,y,y+1.13,.061,glass);
        pad(s-.025/len,s+.025/len,y,y+1.13,.079,sill);
        pad(f0,f1,y+.52,y+.56,.082,sill);
        if(item.kind==='chalet'||item.kind==='render-stone'||item.kind==='plaster'){
          const sh=item.osmId%4===0?red:wood;
          // Keep the original baseline shutters byte-for-byte in the normal scene.
          pad(f0-.24/len,f0-.035/len,y,y+1.12,.069,sh);
          pad(f1+.035/len,f1+.24/len,y,y+1.12,.069,sh);
          // Narrow Alpine shutters, varied deterministically by the mapped footprint/window.
          // Shutters are illustrative details; only their anchor footprint is source-derived.
          if(extraFacadeDetail&&colfoscoHasShutters(item.osmId,i,fl,ww)){
            if((item.osmId+ww+i)%3===0){
              pad(f0-.23/len,f0-.05/len,y+.56,y+.585,.074,shade(item.timber,1.22),H);
              pad(f1+.05/len,f1+.23/len,y+.56,y+.585,.074,shade(item.timber,1.22),H);
            }
          }
          // Select a small subset of ground-floor windows for flower boxes so the mapped
          // village reads as lived-in without decorating every facade identically.
          if(extraFacadeDetail&&colfoscoHasFlowerBox(item.osmId,i,fl,ww)){
            const boxLo=y-.27,boxHi=y-.08,front=.17;
            pad(f0-.05/len,f1+.05/len,boxLo,boxHi,front,wood,H);
            // Top rim and underside give the planter a shallow, tangible wooden profile.
            quad(H,wall(f0-.05/len,boxHi,front),wall(f1+.05/len,boxHi,front),wall(f1+.05/len,boxHi,.085),wall(f0-.05/len,boxHi,.085),shade(item.timber,1.12));
            quad(H,wall(f0-.05/len,boxLo,front),wall(f1+.05/len,boxLo,front),wall(f1+.05/len,boxLo,.085),wall(f0-.05/len,boxLo,.085),shade(item.timber,.72));
            const count=Math.max(3,Math.min(7,Math.floor(len/2.0)));
            for(let plant=0;plant<count;plant++){
              const s=f0+(f1-f0)*(plant+.5)/count;
              const flower=(plant+item.osmId)%4===0?red:col((plant+i)%2?'#b66c73':'#d3a75c');
              const stem=col('#587246');
              tri(H,wall(s-.035/len,boxHi,.195),wall(s,boxHi+.13,.19),wall(s+.035/len,boxHi,.195),stem);
              tri(H,wall(s-.045/len,boxHi+.04,.198),wall(s-.02/len,boxHi+.12,.20),wall(s,boxHi+.04,.198),flower);
              tri(H,wall(s,boxHi+.04,.198),wall(s+.02/len,boxHi+.12,.20),wall(s+.045/len,boxHi+.04,.198),flower);
            }
          }
        }
        // Timber façades did not have legacy shutters; add these only in the explicit QA style.
        if(extraFacadeDetail&&item.kind==='timber'&&colfoscoHasShutters(item.osmId,i,fl,ww)){
          const sh=item.osmId%4===0?red:wood;
          pad(f0-.255/len,f0-.045/len,y,y+1.12,.071,sh,H);
          pad(f1+.045/len,f1+.255/len,y,y+1.12,.071,sh,H);
        }
      }
      if(fl>0&&((item.kind==='balcony'&&i%2===0)||((item.kind==='hotel'||item.kind==='chalet')&&i===0))&&len>4){
        const s0=.11,s1=.89,yy=y-.28,o=.24;
        quad(H,wall(s0,yy,.015),wall(s1,yy,.015),wall(s1,yy,o),wall(s0,yy,o),wood);
        pad(s0,s1,yy,yy+.14,o,wood);pad(s0,s1,yy+.7,yy+.78,o,wood);
        for(let l=s0;l<s1;l+=.37/len)pad(l,l+.10/len,yy+.12,yy+.72,o,shade(item.timber,1.18));
      }
    }
    if(band<eave){
      for(let y=band+.34;y<eave-.05;y+=.42)pad(.01,.99,y,y+.026,.025,shade(item.timber,.71));
    }else if(item.kind==='render-stone'){
      const top=item.vernacularMasonry?Math.min(eave-.2,base+3.1):base+1.75;
      for(let y=base+.5;y<top;y+=.36)pad(.01,.99,y,y+.024,.022,shade(item.wall,item.vernacularMasonry?.88:.71));
    }
  }
  for(const facet of item.facets){
    const c=facet.reduce((s,p)=>s+cross(p)[1],0)/facet.length;
    roofTri(G,facet,roofY,shade(item.roofColor,c>0?.83:1.04));
  }
  if(item.kind==='church'&&!item.bellTower)stat.representativeChurches.push({osmId:item.osmId,physicalTowerAsserted:false,visualOnly:true,placement:'representative masonry and gable over mapped footprint; no tower asserted'});
  if(item.kind==='church'&&item.bellTower?.spireStyle==='steep-gabled-chapel'){
    const t=item.bellTower,h=t.half,b0=eave-1.6,b1=eave+t.shaftHeightAboveEaveM,top=b1+t.spireHeightM;
    const pt=(a,b,y)=>[t.center[0]+a*t.u[0]+b*t.v[0],y,t.center[1]+a*t.u[1]+b*t.v[1]],corners=[[-h,-h],[h,-h],[h,h],[-h,h]],trim=col('#eceae0'),dark=col('#514d44');
    for(let i=0;i<4;i++){const a=corners[i],b=corners[(i+1)%4],dx=b[0]-a[0],dz=b[1]-a[1],nn=[dz/(2*h),-dx/(2*h)],face=(f,y,o=.035)=>pt(a[0]+f*dx+nn[0]*o,a[1]+f*dz+nn[1]*o,y),panel=(f0,f1,y0,y1,c,o=.035)=>quad(G,face(f0,y0,o),face(f1,y0,o),face(f1,y1,o),face(f0,y1,o),c);
      quad(G,pt(...a,b0),pt(...b,b0),pt(...b,b1),pt(...a,b1),plaster);
      panel(.28,.72,b1-1.55,b1-.68,trim);panel(.34,.66,b1-1.43,b1-.68,dark,.055);
      for(let j=0;j<12;j++){const v=j*Math.PI/12,w=(j+1)*Math.PI/12;tri(G,face(.5,b1-.68,.035),face(.5+.22*Math.cos(v),b1-.68+.41*Math.sin(v),.035),face(.5+.22*Math.cos(w),b1-.68+.41*Math.sin(w),.035),trim);tri(G,face(.5,b1-.68,.055),face(.5+.16*Math.cos(v),b1-.68+.29*Math.sin(v),.055),face(.5+.16*Math.cos(w),b1-.68+.29*Math.sin(w),.055),dark);}
    }
    const roofCol=col(item.roofColor);tri(G,pt(-h,-h,b1),pt(h,-h,b1),pt(0,-h,top),plaster);tri(G,pt(-h,h,b1),pt(0,h,top),pt(h,h,b1),plaster);quad(G,pt(-h,-h,b1),pt(0,-h,top),pt(0,h,top),pt(-h,h,b1),roofCol);quad(G,pt(h,-h,b1),pt(h,h,b1),pt(0,h,top),pt(0,-h,top),shade(item.roofColor,.83));
    stat.representativeChurches.push({osmId:item.osmId,physicalTowerAsserted:false,visualOnly:true,placement:t.placement,towerTopM:top,spireStyle:t.spireStyle,architecturalSource:t.architecturalSource,photoReference:t.photoReference});
  }
  else if(item.kind==='church'&&item.bellTower?.spireStyle==='bulbous'){
    const t=item.bellTower,h=t.half,b0=eave-1.6,b1=eave+t.shaftHeightAboveEaveM,top=b1+4;
    const pt=(a,b,y)=>[t.center[0]+a*t.u[0]+b*t.v[0],y,t.center[1]+a*t.u[1]+b*t.v[1]],corners=[[-h,-h],[h,-h],[h,h],[-h,h]],trim=col('#aaa89d'),band=col('#bcb7aa'),dark=col('#353b3a');
    for(let i=0;i<4;i++){const a=corners[i],b=corners[(i+1)%4],dx=b[0]-a[0],dz=b[1]-a[1],nn=[dz/(2*h),-dx/(2*h)],face=(f,y,o=.035)=>pt(a[0]+f*dx+nn[0]*o,a[1]+f*dz+nn[1]*o,y),panel=(f0,f1,y0,y1,c,o=.035)=>quad(G,face(f0,y0,o),face(f1,y0,o),face(f1,y1,o),face(f0,y1,o),c);
      quad(G,pt(...a,b0),pt(...b,b0),pt(...b,b1),pt(...a,b1),plaster);
      for(let y=b0+.1,k=0;y<b1-.5;y+=.84,k++){const w=k%2?.13:.20;panel(0,w,y,Math.min(y+.72,b1),trim);panel(1-w,1,y,Math.min(y+.72,b1),trim);}
      for(const y of [b1-10.1,b1-5.8,b1-.35])panel(0,1,y,y+.2,band,.055);
      for(const y of [b1-8.0,b1-3.1]){panel(.31,.69,y-.88,y+.48,trim,.045);tri(G,face(.31,y+.48,.045),face(.69,y+.48,.045),face(.5,y+1.12,.045),trim);panel(.37,.63,y-.75,y+.43,dark,.061);tri(G,face(.37,y+.43,.061),face(.63,y+.43,.061),face(.5,y+.93,.061),dark);}
      panel(.41,.59,b1-11.95,b1-10.85,dark,.05);
    }
    const ring=(r,y,j)=>pt(r*Math.cos(j*Math.PI/12),r*Math.sin(j*Math.PI/12),b1+y);
    for(let k=1;k<t.spireRings.length;k++){const [ya,ra]=t.spireRings[k-1],[yb,rb]=t.spireRings[k];for(let j=0;j<24;j++){const c=shade(item.roofColor,j%3===0?.73:.88);if(rb===0)tri(G,ring(ra,ya,j),ring(0,yb,j),ring(ra,ya,j+1),c);else quad(G,ring(ra,ya,j),ring(rb,yb,j),ring(rb,yb,j+1),ring(ra,ya,j+1),c);}}
    stat.representativeChurches.push({osmId:item.osmId,physicalTowerAsserted:false,visualOnly:true,placement:t.placement,towerTopM:top,spireStyle:t.spireStyle,architecturalSource:t.architecturalSource});
  }
  else if(item.kind==='church'&&item.bellTower){
    const t=item.bellTower,h=t.half,b0=eave-1.5,b1=eave+4.9,top=eave+8.8;
    const pt=(a,b,y)=>[t.center[0]+a*t.u[0]+b*t.v[0],y,t.center[1]+a*t.u[1]+b*t.v[1]];
    const corners=[[-h,-h],[h,-h],[h,h],[-h,h]];
    for(let i=0;i<4;i++){const a=corners[i],b=corners[(i+1)%4];quad(G,pt(...a,b0),pt(...b,b0),pt(...b,b1),pt(...a,b1),plaster);tri(G,pt(...a,b1),pt(...b,b1),pt(0,0,top),col(item.roofColor));
      const dx=b[0]-a[0],dz=b[1]-a[1],nn=[dz/(2*h),-dx/(2*h)],face=(f,y)=>pt(a[0]+f*dx+nn[0]*.02,a[1]+f*dz+nn[1]*.02,y),mid=b1-1.12;
      quad(G,face(.30,mid-.9),face(.70,mid-.9),face(.70,mid),face(.30,mid),glass);
      for(let k=0;k<8;k++){const a0=k*Math.PI/8,a1=(k+1)*Math.PI/8;tri(G,face(.5,mid),face(.5+.2*Math.cos(a0),mid+.5*Math.sin(a0)),face(.5+.2*Math.cos(a1),mid+.5*Math.sin(a1)),glass);}
    }
    stat.representativeChurches.push({osmId:item.osmId,physicalTowerAsserted:false,visualOnly:true,placement:t.placement,towerTopM:top});
  }
  if(item.kind!=='church'&&item.kind!=='shed'&&item.osmId%3!==0){
    // Put the chimney on the polygon, never the MBR centre unless contained.
    const inset=pp=>{let inside=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>pp[1])!==(b[1]>pp[1])&&pp[0]<(b[0]-a[0])*(pp[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;};
    const q=[cc[0]+u[0]*length*.12,cc[1]+u[1]*length*.12];
    if([-0.40,0.40].every(dx=>[-0.40,0.40].every(dz=>inset([q[0]+dx,q[1]+dz])))){
      const hi=roofY(q);solid(H,[q[0]-.24,hi-.22,q[1]-.23],[q[0]+.24,hi+.87,q[1]+.23],stone);
      solid(H,[q[0]-.30,hi+.84,q[1]-.29],[q[0]+.30,hi+.96,q[1]+.29],wood);
    }
  }
 }
 const lod=[];
 function emit(g,parent,key){if(!g.xyz.length)return;const m=new THREE.BufferGeometry();m.setAttribute('position',new THREE.Float32BufferAttribute(g.xyz,3));m.setAttribute('color',new THREE.Float32BufferAttribute(g.rgb,3));m.computeVertexNormals();m.computeBoundingSphere();const b=new THREE.Mesh(m,facadeMaterial??material);b.userData.colfoscoChunkKey=key;parent.add(b);stat.drawBatches++;return b;}
 for(const [chunkId,q] of chunks){
  yield;
  emit(q.b,group,`${chunkId}:base`);stat.trianglesBase+=q.b.xyz.length/9;
  const hd=emit(q.h,group,`${chunkId}:detail`);stat.trianglesHighOnly+=q.h.xyz.length/9;
  if(hd){hd.visible=false;lod.push({mesh:hd,x:q.cx/q.n,z:q.cz/q.n});}
 }
 function updateLOD(x,z){liveDetail=0;for(const c of lod){c.mesh.visible=Math.hypot(c.x-x,c.z-z)<235;if(c.mesh.visible)liveDetail++;}}
 finished=true;return {group,stats:stat,styleNames:[...types],updateLOD,viewStats:()=>({detailBatches:liveDetail,baseBatches:chunks.size,totalBatches:stat.drawBatches}),dispose:release};
 }finally{if(!finished)release();}
}
export function mountColfoscoScenery(options){const builder=buildColfoscoScenery(options);let step;do{step=builder.next();}while(!step.done);return step.value;}
const defaultSchedule=()=>new Promise(resolve=>{if(typeof requestIdleCallback==='function')requestIdleCallback(()=>resolve(),{timeout:32});else setTimeout(resolve,0);});
/** Same geometry and draw batches, but keep the incomplete scene detached and
 * bound work between idle callbacks. A stale terrain generation is disposable. */
export async function mountColfoscoSceneryIncremental(options,{maxStepsPerSlice=5,budgetMs=4,schedule=defaultSchedule,now=()=>performance.now(),isCancelled=()=>false}={}){
 if(!Number.isInteger(maxStepsPerSlice)||maxStepsPerSlice<1||!(budgetMs>0))throw Error('Invalid scenery work budget');
 const staged=new options.THREE.Group(),builder=buildColfoscoScenery({...options,scene:staged});
 try{while(!isCancelled()){await schedule();if(isCancelled())break;const start=now();for(let i=0;i<maxStepsPerSlice;i++){const step=builder.next();if(step.done){if(isCancelled()){step.value.dispose();return null;}options.scene.add(step.value.group);return step.value;}if(now()-start>=budgetMs)break;}}return null;}
 finally{builder.return();}
}

/** Transfer only exact matching immutable geometry GPU buffers across a scene
 * refresh. Changed measured foundation or any attribute is never reused. Each
 * successful transfer detaches the old mesh geometry before old layer disposal. */
export function reuseColfoscoGeometry(previous,next){
 if(!previous?.group||!next?.group)return {reused:0,vertices:0};
 const prior=new Map();previous.group.traverse(o=>{if(o.geometry&&o.userData.colfoscoChunkKey!=null)prior.set(o.userData.colfoscoChunkKey,o);});
 let reused=0,vertices=0;
 function identical(a,b){if(!a||!b||a.index||b.index)return false;const keys=Object.keys(a.attributes);if(keys.length!==Object.keys(b.attributes).length)return false;for(const k of keys){const x=a.attributes[k],y=b.attributes[k];if(!y||x.itemSize!==y.itemSize||x.normalized!==y.normalized||x.array.length!==y.array.length||x.array.constructor!==y.array.constructor)return false;for(let i=0;i<x.array.length;i++)if(x.array[i]!==y.array[i])return false;}return true;}
 next.group.traverse(o=>{const old=prior.get(o.userData.colfoscoChunkKey);if(!old||!identical(old.geometry,o.geometry))return;const duplicate=o.geometry;o.geometry=old.geometry;old.geometry=null;duplicate.dispose();reused++;vertices+=o.geometry.attributes.position.count;prior.delete(o.userData.colfoscoChunkKey);});return {reused,vertices};
}
