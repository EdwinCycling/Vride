// Independent scenery-only scene module. All authored meshes procedural; no third-party art.
export function mountColfoscoScenery({THREE,scene,meshH,data}){
 if(!THREE||!scene||typeof meshH!=='function'||data?.kind!=='colfosco-osm-qa-scenery-v1')throw Error('Missing local Colfosco scenery inputs');
 const group=new THREE.Group();group.name='colfosco-osm-qa-scenery-v1';scene.add(group);
 const col=v=>new THREE.Color(v),shade=(v,k)=>col(v).multiplyScalar(k),vec=(p,y)=>[p[0],y,p[1]];
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,side:THREE.DoubleSide});
 let liveDetail=0; const stat={source:data.stats,drawBatches:0,trianglesBase:0,trianglesHighOnly:0,collectiveMeshMaxExpansionM:.25,terrainVoids:[],maxFoundationsM:0};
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
  const p=item.footprint,cc=item.center,u=item.U,v=[-u[1],u[0]],cross=(q)=>[(q[0]-cc[0])*u[0]+(q[1]-cc[1])*u[1],(q[0]-cc[0])*v[0]+(q[1]-cc[1])*v[1]];
  const zs=p.map(q=>height(...q)); if(zs.some(z=>z===null)){stat.terrainVoids.push(item.osmId);continue}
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
  const id=Math.floor(item.st/125);
  if(!chunks.has(id))chunks.set(id,{b:factory(),h:factory(),cx:0,cz:0,n:0});
  const ch=chunks.get(id),G=ch.b,H=ch.h;ch.cx+=cc[0];ch.cz+=cc[1];ch.n++;types.add(item.kind);
  const wood=col(item.timber), plaster=col(item.wall),stone=col(item.kind==='render-stone'?'#9b8e7c':'#756f66'),glass=col('#253744'),sill=col('#cec0a2'),red=col('#a34f42');
  const bounded=THREE.ShapeUtils.isClockWise(p.map(q=>new THREE.Vector2(...q)));
  for(let i=0;i<p.length;i++){
    const j=(i+1)%p.length,a=p[i],b=p[j],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.2)continue;
    const sign=bounded?1:-1,n=[-dz/len*sign,dx/len*sign],wall=(s,y,o=0)=>[a[0]+dx*s+n[0]*o,y,a[1]+dz*s+n[1]*o];
    const pad=(s0,s1,y0,y1,o,c,g=H)=>quad(g,wall(s0,y0,o),wall(s1,y0,o),wall(s1,y1,o),wall(s0,y1,o),c);
    const gapA=zs[i]-.35,gapB=zs[j]-.35;
    quad(G,vec(a,gapA),vec(b,gapB),vec(b,base+.30),vec(a,base+.30),stone);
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
      quad(G,vec(j0,eave),vec(j1,eave),vec(j1,roofY(j1)),vec(j0,roofY(j0)),item.kind==='hotel'?plaster:wood);
    }
    pad(0,1,eave-.15,eave+.045,.10,wood,G);
    if(len<2.1)continue;
    const bays=Math.max(1,Math.min(11,Math.floor(len/(item.kind==='hotel'?2.4:2.9))));
    const baysH=item.kind==='shed'?1:item.floors;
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
          pad(f0-.24/len,f0-.035/len,y,y+1.12,.069,sh);pad(f1+.035/len,f1+.24/len,y,y+1.12,.069,sh);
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
      for(let y=base+.5;y<base+1.75;y+=.36)pad(.01,.99,y,y+.024,.022,shade(item.wall,.71));
    }
  }
  for(const facet of item.facets){
    const c=facet.reduce((s,p)=>s+cross(p)[1],0)/facet.length;
    roofTri(G,facet,roofY,shade(item.roofColor,c>0?.83:1.04));
  }
  if(item.kind!=='shed'&&item.osmId%3!==0){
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
 function emit(g,parent){if(!g.xyz.length)return;const m=new THREE.BufferGeometry();m.setAttribute('position',new THREE.Float32BufferAttribute(g.xyz,3));m.setAttribute('color',new THREE.Float32BufferAttribute(g.rgb,3));m.computeVertexNormals();m.computeBoundingSphere();const b=new THREE.Mesh(m,material);parent.add(b);stat.drawBatches++;return b;}
 for(const q of chunks.values()){
  emit(q.b,group);stat.trianglesBase+=q.b.xyz.length/9;
  const hd=emit(q.h,group);stat.trianglesHighOnly+=q.h.xyz.length/9;
  if(hd){hd.visible=false;lod.push({mesh:hd,x:q.cx/q.n,z:q.cz/q.n});}
 }
 function updateLOD(x,z){liveDetail=0;for(const c of lod){c.mesh.visible=Math.hypot(c.x-x,c.z-z)<235;if(c.mesh.visible)liveDetail++;}}
 return {group,stats:stat,styleNames:[...types],updateLOD,viewStats:()=>({detailBatches:liveDetail,baseBatches:chunks.size,totalBatches:stat.drawBatches}),dispose:()=>{group.traverse(o=>o.geometry?.dispose()); material.dispose();group.removeFromParent();}};
}
