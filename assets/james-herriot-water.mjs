import {shapeHerriotPadHeight,herriotPadRegions,herriotPavingInfluence} from './james-herriot-pads.mjs';
// Authored beck crossings. The road remains the shared, rideable graph edge.
// The channel, water and masonry all use the same physical frame in world metres.
export const HERRIOT_CROSSINGS=Object.freeze([
  {id:'swaledale-beck',segmentId:'herriot-swaledale',station:670,gradient:.038},
  {id:'wensley-beck',segmentId:'herriot-wensleydale',station:420,gradient:.024}
]);
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};

export function herriotCrossingFrames(samples){
  return HERRIOT_CROSSINGS.map(spec=>{
    const points=samples.filter(p=>p.segmentId===spec.segmentId);
    if(points.length<3)return null;
    const station=spec.station;
    let i=1;while(i<points.length-1&&points[i].segmentProgressMeters<station)i++;
    const a=points[i-1],b=points[i],t=clamp((station-a.segmentProgressMeters)/(b.segmentProgressMeters-a.segmentProgressMeters||1));
    const tx=mix(a.tx,b.tx,t),tz=mix(a.tz,b.tz,t),n=Math.hypot(tx,tz)||1;
    const roadWidth=points[0].roadWidthMeters??7,deckLengthMeters=roadWidth<=2.841?5.14:20.82;
    const heightAt=s=>{
      let j=1;while(j<points.length-1&&points[j].segmentProgressMeters<s)j++;
      const p=points[j-1],q=points[j],u=clamp((s-p.segmentProgressMeters)/(q.segmentProgressMeters-p.segmentProgressMeters||1));
      return mix(p.y,q.y,u);
    };
    const grade=(heightAt(station+deckLengthMeters/2)-heightAt(station-deckLengthMeters/2))/deckLengthMeters;
    return {...spec,x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),y:mix(a.y,b.y,t),tx:tx/n,tz:tz/n,
      nx:-tz/n,nz:tx/n,roadWidth,grade:clamp(grade,-.18,.18),station,deckLengthMeters};
  }).filter(Boolean);
}
export function crossingLocal(frame,x,z){
  const dx=x-frame.x,dz=z-frame.z;
  return {u:dx*frame.tx+dz*frame.tz,v:dx*frame.nx+dz*frame.nz};
}
export function beckSection(frame,v){
  const bend=(1.3*Math.sin(v*.093)+.5*Math.sin(v*.18))*smooth(6,20,Math.abs(v));
  const width=1.65+.19*Math.sin(v*.21)+.12*Math.sin(v*.43);
  return {bend,width,waterY:frame.y-2.8+v*frame.gradient};
}
export function shapeBeckHeight(frame,x,z,ground){
  const {u,v}=crossingLocal(frame,x,z);
  if(Math.abs(u)>16||Math.abs(v)>86)return ground;
  const {bend,width,waterY}=beckSection(frame,v),q=Math.abs(u-bend)/width;
  const approach=1-(1-smooth(4.5,10,Math.abs(v)))*smooth(5.5,7.3,Math.abs(u));
  const weight=(1-smooth(1.35,6,q))*(1-smooth(48,86,Math.abs(v)))*approach;
  const bed=waterY+.75*(Math.min(q,1.55)**2-1);
  const channel=mix(ground,bed,weight);
  const deck=smooth(frame.deckLengthMeters/2-.5,frame.deckLengthMeters/2-.1,Math.abs(u))
    *(1-smooth(frame.roadWidth/2+.6,frame.roadWidth/2+3,Math.abs(v)))
    *(1-smooth(frame.deckLengthMeters/2+.3,frame.deckLengthMeters/2+4,Math.abs(u)));
  return mix(channel,frame.y+frame.grade*u-.08,deck);
}
export function herriotWaterProtection(frames,x,z,margin=0){
  let weight=0;
  for(const f of frames){
    const {u,v}=crossingLocal(f,x,z);
    if(Math.abs(u)>16+margin||Math.abs(v)>86+margin)continue;
    const {bend,width}=beckSection(f,v);
    const channel=(1-smooth(width*1.35+margin,width*2.7+margin,Math.abs(u-bend)))*(1-smooth(66+margin,86+margin,Math.abs(v)));
    const bridge=(1-smooth(f.deckLengthMeters/2+margin,f.deckLengthMeters/2+margin+2,Math.abs(u)))
      *(1-smooth(f.roadWidth/2+margin+.5,f.roadWidth/2+margin+2.5,Math.abs(v)));
    weight=Math.max(weight,channel,bridge);
  }
  return weight;
}

// Snap to coarse cells and merge overlaps so a nearby bank never suppresses a lot.
export function herriotTerrainRegions(frames,pads,{x0,z0,step,nx,nz},sourceRegions=[]){
  const raw=[...frames.map(frame=>{
    const ex=Math.abs(frame.tx)*16+Math.abs(frame.nx)*86,ez=Math.abs(frame.tz)*16+Math.abs(frame.nz)*86;
    return {x0:frame.x-ex,x1:frame.x+ex,z0:frame.z-ez,z1:frame.z+ez,frames:[frame],pads:[]};
  }),...herriotPadRegions(pads).map(r=>({...r,frames:[]})),...sourceRegions.map(r=>({...r,frames:[],pads:[],sources:[r]}))];
  const merged=[];
  for(const r of raw){
    const p={i0:Math.max(0,Math.floor((r.x0-x0)/step)-1),i1:Math.min(nx,Math.ceil((r.x1-x0)/step)+1),
      j0:Math.max(0,Math.floor((r.z0-z0)/step)-1),j1:Math.min(nz,Math.ceil((r.z1-z0)/step)+1),frames:[...r.frames],pads:[...r.pads],...(r.sources?{sources:[...r.sources]}:{})};
    if(p.i1<=p.i0||p.j1<=p.j0)continue;
    for(let i=0;i<merged.length;){
      const q=merged[i];
      if(p.i0<q.i1&&p.i1>q.i0&&p.j0<q.j1&&p.j1>q.j0){
        p.i0=Math.min(p.i0,q.i0);p.i1=Math.max(p.i1,q.i1);p.j0=Math.min(p.j0,q.j0);p.j1=Math.max(p.j1,q.j1);
        p.frames.push(...q.frames);p.pads.push(...q.pads);if(q.sources)p.sources=[...(p.sources??[]),...q.sources];merged.splice(i,1);i=0;
      }else i++;
    }
    merged.push(p);
  }
  return merged;
}

// Replace only whole coarse cells. The fine grid divides each coarse cell
// exactly, so the boundary agrees with the original terrain triangles.
export function buildHerriotWaterTerrain({THREE,frames,pads=[],coarseGrid,coarseHeightAt,coarseGeometry,roadHeightAt=(x,z,h)=>h,localRefinements=[],sourceRegions=[]}){
  const {x0,z0,step,nx,nz}=coarseGrid,patches=[];
  function coarseAttr(name,x,z,component){
    const attr=coarseGeometry.getAttribute(name),fx=clamp((x-x0)/step,0,nx),fz=clamp((z-z0)/step,0,nz);
    const i=Math.min(nx-1,Math.floor(fx)),j=Math.min(nz-1,Math.floor(fz)),u=fx-i,v=fz-j,w=nx+1,k=j*w+i;
    const a=attr.array[k*attr.itemSize+component],b=attr.array[(k+w)*attr.itemSize+component],
      c=attr.array[(k+w+1)*attr.itemSize+component],d=attr.array[(k+1)*attr.itemSize+component];
    return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
  }
  for(const region of herriotTerrainRegions(frames,pads,coarseGrid,sourceRegions)){
    const {i0,i1,j0,j1}=region;
    // Dense Darrowby lots require a metre-scale physical foundation even at
    // low graphics detail. Preserve exact coarse-cell boundaries and never
    // change the original main road grid/grade or other regional patches.
    const urban=region.pads.some(p=>['darrowby','askrigg','reeth','buttertubs-community'].includes(p.group)&&p.role),farm=region.pads.some(p=>['wensley-farm','upper-manor','market-farmyard'].includes(p.group)&&p.role==='building'),sub=urban||region.sources?.length?Math.max(32,Math.ceil(step/1.35)):farm?Math.max(32,Math.ceil(step/2)):32,delta=step/sub;
    const cols=(i1-i0)*sub,rows=(j1-j0)*sub,w=cols+1,count=w*(rows+1);
    // Existing bridge bank shelves can be narrower than the fine terrain grid.
    // At coarse detail, interpolation can sink abutments into the water
    // channel. Refine only a bounded, cell-aligned patch around each bridge; not
    // the whole regional farm/river patch (which would inflate GPU memory).
    const originX=x0+i0*step,originZ=z0+j0*step,refined=[];
    for(const frame of region.frames){
      const short=frame.deckLengthMeters<=8,spacing=short?.5:.35,radius=short?12:19;
      if(delta<=spacing)continue;
      const area={spacing,i0:Math.max(0,Math.floor((frame.x-originX-radius)/delta)),i1:Math.min(cols,Math.ceil((frame.x-originX+radius)/delta)),
        j0:Math.max(0,Math.floor((frame.z-originZ-radius)/delta)),j1:Math.min(rows,Math.ceil((frame.z-originZ+radius)/delta))};
      if(area.i1<=area.i0||area.j1<=area.j0)continue;
      for(let n=0;n<refined.length;){const q=refined[n];if(area.i0<q.i1&&area.i1>q.i0&&area.j0<q.j1&&area.j1>q.j0){area.i0=Math.min(area.i0,q.i0);area.i1=Math.max(area.i1,q.i1);area.j0=Math.min(area.j0,q.j0);area.j1=Math.max(area.j1,q.j1);area.spacing=Math.min(area.spacing,q.spacing);refined.splice(n,1);n=0;}else n++;}
      refined.push(area);
    }
    // Optional cell-aligned property mouth. It starts from the original parent
    // triangle and is excluded if it would alter an existing bridge refinement.
    for(const entry of localRefinements){
      if(!region.pads.some(p=>p.anchor===entry.ownerAnchor)||![entry.x,entry.z,entry.radius,entry.spacing].every(Number.isFinite)||entry.radius>16||entry.spacing<.25||typeof entry.shape!=='function')continue;
      const area={spacing:entry.spacing,i0:Math.max(0,Math.floor((entry.x-originX-entry.radius-3)/delta)),i1:Math.min(cols,Math.ceil((entry.x-originX+entry.radius+3)/delta)),j0:Math.max(0,Math.floor((entry.z-originZ-entry.radius-3)/delta)),j1:Math.min(rows,Math.ceil((entry.z-originZ+entry.radius+3)/delta)),localShape:entry.shape};
      if(area.i1<=area.i0||area.j1<=area.j0||refined.some(q=>area.i0<q.i1&&area.i1>q.i0&&area.j0<q.j1&&area.j1>q.j0))continue;
      refined.push(area);
    }
    let indexCount=0;
    const pos=new Float32Array(count*3),uv=new Float32Array(count*2),color=new Float32Array(count*3),
      mixAttr=new Float32Array(count*2),shade=new Float32Array(count),indices=new Uint32Array(cols*rows*6),heights=new Float32Array(count);
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const k=j*w+i,x=x0+i0*step+i*delta,z=z0+j0*step+j*delta,base=coarseHeightAt(x,z);
      let h=shapeHerriotPadHeight(x,z,base,region.pads),bank=0;
      for(const frame of region.frames){
        h=shapeBeckHeight(frame,x,z,h);
        const local=crossingLocal(frame,x,z),section=beckSection(frame,local.v);
        bank=Math.max(bank,(1-smooth(1.05,2.4,Math.abs(local.u-section.bend)/section.width))*(1-smooth(48,86,Math.abs(local.v))));
      }
      const cut=roadHeightAt(x,z,h),edge=Math.min(i,j,cols-i,rows-j)*delta;
      h=mix(h,cut,smooth(0,8,edge));
      for(const src of region.sources??[])h=mix(h,src.shape(x,z,h),smooth(0,8,edge));
      heights[k]=h;pos.set([x,h,z],3*k);uv.set([x/4,z/4],2*k);
      const paving=herriotPavingInfluence(x,z,region.pads)*smooth(0,4,edge);
      for(let c=0;c<3;c++)color[3*k+c]=coarseAttr('color',x,z,c)*mix(1,[.83,.77,.64][c],bank*.7)*mix(1,[.88,.84,.77][c],paving);
      mixAttr[2*k]=Math.max(mix(coarseAttr('aMix',x,z,0),.7,bank*.65),paving*.73);
      mixAttr[2*k+1]=coarseAttr('aMix',x,z,1)*(1-bank);
      shade[k]=coarseAttr('aShade',x,z,0);
      if(i<cols&&j<rows&&!refined.some(a=>i>=a.i0&&i<a.i1&&j>=a.j0&&j<a.j1)){indices.set([k,k+w,k+1,k+w,k+w+1,k+1],indexCount);indexCount+=6;}
    }
    const geo=new THREE.BufferGeometry();
    for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',color,3],['aMix',mixAttr,2],['aShade',shade,1]])
      geo.setAttribute(name,new THREE.BufferAttribute(data,size));
    geo.setIndex(new THREE.BufferAttribute(indexCount===indices.length?indices:indices.slice(0,indexCount),1));geo.computeVertexNormals();geo.computeBoundingSphere();
    const baseHeightAt=(x,z)=>{
      const fx=(x-x0-i0*step)/delta,fz=(z-z0-j0*step)/delta;
      if(fx<0||fz<0||fx>cols||fz>rows)return null;
      const i=Math.min(cols-1,Math.floor(fx)),j=Math.min(rows-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*w+i;
      const a=heights[k],b=heights[k+w],c=heights[k+w+1],d=heights[k+1];
      return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
    };
    // Exact parent triangle interpolation for the micro-patch perimeter. The
    // shared edge is collinear at every additional vertex, so no terrain crack
    // or height seam is introduced at the transition in either direction.
    const parentValue=(data,size,x,z,ch)=>{
      const fx=clamp((x-originX)/delta,0,cols),fz=clamp((z-originZ)/delta,0,rows),i=Math.min(cols-1,Math.floor(fx)),j=Math.min(rows-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*w+i;
      const a=data[k*size+ch],b=data[(k+w)*size+ch],c=data[(k+w+1)*size+ch],d=data[(k+1)*size+ch];
      return u+v<=1?a+(d-a)*u+(b-a)*v:c+(b-c)*(1-u)+(d-c)*(1-v);
    };
    const micro=refined.map(a=>{
      const factor=Math.ceil(delta/a.spacing),d=delta/factor,mx=originX+a.i0*delta,mz=originZ+a.j0*delta,
        cw=(a.i1-a.i0)*factor,ch=(a.j1-a.j0)*factor,mw=cw+1,n=mw*(ch+1);
      const mp=new Float32Array(n*3),mu=new Float32Array(n*2),mc=new Float32Array(n*3),mm=new Float32Array(n*2),ms=new Float32Array(n),mh=new Float32Array(n),mi=new Uint32Array(cw*ch*6);
      for(let j=0;j<=ch;j++)for(let i=0;i<=cw;i++){
        const k=j*mw+i,x=mx+i*d,z=mz+j*d,base=coarseHeightAt(x,z),edge=Math.min(i,j,cw-i,ch-j)*d,blend=smooth(0,3,edge);
        let h=shapeHerriotPadHeight(x,z,base,region.pads),bank=0;
        for(const frame of region.frames){h=shapeBeckHeight(frame,x,z,h);const local=crossingLocal(frame,x,z),section=beckSection(frame,local.v);bank=Math.max(bank,(1-smooth(1.05,2.4,Math.abs(local.u-section.bend)/section.width))*(1-smooth(48,86,Math.abs(local.v))));}
        const cut=roadHeightAt(x,z,h),regionalEdge=Math.min(x-originX,z-originZ,originX+cols*delta-x,originZ+rows*delta-z);
        h=mix(h,cut,smooth(0,8,regionalEdge));for(const src of region.sources??[])h=mix(h,src.shape(x,z,h),smooth(0,8,regionalEdge));h=mix(parentValue(heights,1,x,z,0),h,blend);
        if(a.localShape){const parent=parentValue(heights,1,x,z,0);h=mix(parent,a.localShape(x,z,parent),blend);}
        mh[k]=h;mp.set([x,h,z],3*k);mu.set([x/4,z/4],2*k);
        const paving=herriotPavingInfluence(x,z,region.pads)*smooth(0,4,regionalEdge);
        for(let c=0;c<3;c++){const value=coarseAttr('color',x,z,c)*mix(1,[.83,.77,.64][c],bank*.7)*mix(1,[.88,.84,.77][c],paving*.73);mc[3*k+c]=mix(parentValue(color,3,x,z,c),value,blend);}
        mm[2*k]=mix(parentValue(mixAttr,2,x,z,0),Math.max(mix(coarseAttr('aMix',x,z,0),.7,bank*.65),paving*.73),blend);
        mm[2*k+1]=mix(parentValue(mixAttr,2,x,z,1),coarseAttr('aMix',x,z,1)*(1-bank),blend);
        ms[k]=mix(parentValue(shade,1,x,z,0),coarseAttr('aShade',x,z,0),blend);
        if(a.localShape){for(let c=0;c<3;c++)mc[3*k+c]=parentValue(color,3,x,z,c);mm[2*k]=parentValue(mixAttr,2,x,z,0);mm[2*k+1]=parentValue(mixAttr,2,x,z,1);ms[k]=parentValue(shade,1,x,z,0);}
        if(i<cw&&j<ch){const q=(j*cw+i)*6;mi.set([k,k+mw,k+1,k+mw,k+mw+1,k+1],q);}
      }
      const geo=new THREE.BufferGeometry();for(const [name,data,size] of [['position',mp,3],['uv',mu,2],['color',mc,3],['aMix',mm,2],['aShade',ms,1]])geo.setAttribute(name,new THREE.BufferAttribute(data,size));
      geo.setIndex(new THREE.BufferAttribute(mi,1));geo.computeVertexNormals();geo.computeBoundingSphere();
      const heightAt=(x,z)=>{const fx=(x-mx)/d,fz=(z-mz)/d;if(fx<0||fz<0||fx>cw||fz>ch)return null;const i=Math.min(cw-1,Math.floor(fx)),j=Math.min(ch-1,Math.floor(fz)),u=fx-i,v=fz-j,k=j*mw+i,a=mh[k],b=mh[k+mw],c=mh[k+mw+1],e=mh[k+1];return u+v<=1?a+(e-a)*u+(b-a)*v:c+(b-c)*(1-u)+(e-c)*(1-v);};
      return {geo,heightAt,local:!!a.localShape};
    });
    const heightAt=(x,z)=>{for(const p of micro){const h=p.heightAt(x,z);if(h!==null)return h;}return baseHeightAt(x,z);};
    patches.push({i0,i1,j0,j1,geo,heightAt,micro,source:!!region.sources?.length});
  }
  return {sourceOverlapsDetail:(x,z,cfg)=>{const r=cfg.halfSize+cfg.snap/2+cfg.updateDistance;return patches.some(p=>p.source&&x+r>=x0+p.i0*step&&x-r<=x0+p.i1*step&&z+r>=z0+p.j0*step&&z-r<=z0+p.j1*step);},hole:{contains:(x,z)=>patches.some(p=>x>=p.i0&&x<p.i1&&z>=p.j0&&z<p.j1)},
    heightAt:(x,z)=>{for(const p of patches){const h=p.heightAt(x,z);if(h!==null)return h;}return null;},
    mount(scene,material){for(const p of patches)for(const g of [p.geo,...p.micro.map(m=>m.geo)]){const mesh=new THREE.Mesh(g,material);mesh.name='Herriot terrain';mesh.userData.placementGround=true;mesh.receiveShadow=true;scene.add(mesh);}},
    audit:{crossings:frames.length,pads:pads.length,patches:patches.length,...(sourceRegions.length?{sourceRegions:sourceRegions.map(r=>r.id),sourceRegionVertices:patches.filter(p=>p.source).reduce((n,p)=>n+p.geo.attributes.position.count,0)}:{}),vertices:patches.reduce((n,p)=>n+p.geo.attributes.position.count+p.micro.reduce((s,m)=>s+m.geo.attributes.position.count,0),0),bankRefinements:patches.reduce((n,p)=>n+p.micro.filter(m=>!m.local).length,0),...(localRefinements.length?{localRefinements:patches.reduce((n,p)=>n+p.micro.filter(m=>m.local).length,0),localRefinementVertices:patches.reduce((n,p)=>n+p.micro.filter(m=>m.local).reduce((s,m)=>s+m.geo.attributes.position.count,0),0)}:{}),bankRefinementVertices:patches.reduce((n,p)=>n+p.micro.filter(m=>!m.local).reduce((s,m)=>s+m.geo.attributes.position.count,0),0)}};
}

function toWorld(f,u,y,v){return [f.x+f.tx*u+f.nx*v,f.y+y,f.z+f.tz*u+f.nz*v];}

export function mountHerriotCrossings(THREE,scene,frames){
  const group=new THREE.Group();group.name='Herriot stone bridges and becks';
  group.userData.placementGround=true;
  // A small periodic normal field gives the moving water a broken reflection.
  const size=64,pixels=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const a=2*Math.PI*i/size,b=2*Math.PI*j/size,k=(j*size+i)*4;
    const dx=.10*Math.cos(3*a+5*b)+.045*Math.cos(9*a-2*b),dz=.11*Math.cos(3*a+5*b)+.055*Math.cos(4*a+11*b);
    pixels.set([Math.round(127.5+127.5*dx),Math.round(127.5+127.5*dz),250,255],k);
  }
  const normal=new THREE.DataTexture(pixels,size,size,THREE.RGBAFormat);
  normal.wrapS=normal.wrapT=THREE.RepeatWrapping;normal.magFilter=THREE.LinearFilter;normal.minFilter=THREE.LinearMipMapLinearFilter;normal.generateMipmaps=true;normal.needsUpdate=true;
  const water=new THREE.MeshPhysicalMaterial({color:0x596f65,roughness:.27,metalness:.04,clearcoat:.6,
    normalMap:normal,normalScale:new THREE.Vector2(.65,.65),side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
  for(const f of frames){
    const wp=[],wu=[],wi=[];
    for(let i=0;i<=160;i++){
      const v=-76+i*.95,{bend,width,waterY}=beckSection(f,v),end=smooth(62,76,Math.abs(v)),w=width*1.28*(1-end*.98);
      for(const s of [-1,1]){wp.push(...toWorld(f,bend+s*w,waterY-f.y-end*1.6,v));wu.push((bend+s*w)/2,v/2);}
      if(i){const k=i*2;wi.push(k-2,k-1,k,k-1,k+1,k);}
    }
    const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));
    wg.setAttribute('uv',new THREE.Float32BufferAttribute(wu,2));wg.setIndex(wi);wg.computeVertexNormals();
    const stream=new THREE.Mesh(wg,water);stream.name=f.id+' water';stream.receiveShadow=true;
    stream.onBeforeRender=()=>{normal.offset.set((performance.now()*.000018)%1,(performance.now()*.000011)%1);};group.add(stream);
  }
  scene.add(group);return group;
}
