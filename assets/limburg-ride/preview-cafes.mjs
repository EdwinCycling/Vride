import {localPoint,placeMeasured,overlaps} from '../../assets/landscape-objects/placement-engine.mjs';
import {cafeSites,insidePolygon} from './monument-placements.mjs';
import {ringWinding,edgeNormal} from './preview-geometry.mjs';

// Choose an outward-facing wall of the mapped building. The road provides a
// viewing direction, while the actual entrance remains a separate review.
export function mappedCafeFronts(site,buildings,ground,model){
  const b=buildings.find(b=>b.id===site.buildingId);
  if(!b)return [];
  const ring=b.ring.slice(0,-1).map(([x,n])=>[x,-n]);
  const winding=ringWinding(ring);
  const fronts=[];
  for(let i=0;i<ring.length;i++){
    const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
    if(len<4.8)continue;
    const [nx,nz]=edgeNormal([ax,az],[bx,bz],winding);
    const x=(ax+bx)/2,z=(az+bz)/2;
    const near=model.nearest(x,z,100),road=near&&model.position(near.station),y=ground(x,z);
    if(!road||!Number.isFinite(y))continue;
    const facing=nx*(road.x-x)+nz*(road.z-z);
    if(facing<=0)continue;
    fronts.push({x:x+nx*.16,z:z+nz*.16,y,yaw:Math.atan2(nx,nz),width:Math.min(5.2,len*.8),
      name:site.name,buildingId:b.id,edgeLength:len,score:near.distance+len*.015});
  }
  return fronts.sort((a,b)=>a.score-b.score);
}

// Propose a small terrace beside mapped hospitality locations where the
// measured ground and road clearance allow it. The terrace itself is designed.
export function planCafeTerraces(cafes,{model,terrain,obstacles,roadDistance,buildings=[]}){
  const ground=(x,z)=>terrain.ground(x,z);
  const env={index:obstacles,ground,water:(x,z)=>terrain.water(x,z),roadDistance,walkMargin:1.5,
    obstacleAt:(x,z)=>!!obstacles.conflict({x,z,width:.08,depth:.08,yaw:0},.05)};
  const terraces=[];
  for(const cafe of [...cafes].sort((a,b)=>Number(b.outdoorSeating)-Number(a.outdoorSeating)||a.id-b.id)){
    if(cafe.type!=='cafe'&&!cafe.outdoorSeating)continue;
    const x=cafe.x,z=-cafe.north,nearest=model.nearest(x,z,65);
    if(!nearest)continue;
    const binding=cafeSites.find(s=>s.id===cafe.id&&s.name===cafe.name);
    if(binding){
      const sight=[-15,15].map(d=>{const p=model.position(nearest.station+d);return {x:p.x,y:p.y+1.6,z:p.z};});
      findTerrace: for(const front of mappedCafeFronts(binding,buildings,ground,model)){
        for(const offset of [2.4,3.2,4,5,6])for(const side of [0,-2,2,-4,4]){
          const q=localPoint(front,side,offset);
          // A terrace must be reachable from its own facade without crossing a road.
          let access=true;
          for(let k=1;k<=8;k++){
            const p=localPoint(front,side*k/8,offset*k/8);
            if(roadDistance(p.x,p.z)<.2){access=false;break;}
          }
          if(!access)continue;
          const r=placeMeasured('cafeTerrace',{...q,yaw:front.yaw},{width:5.8,depth:3.1,height:2.95},env,
            {relief:.02,sight,meta:{name:cafe.name,sourceId:cafe.id,sourceX:x,sourceZ:z,station:nearest.station,facade:front}});
          if(r.ok){terraces.push(r.item);break findTerrace;}
        }
      }
      // Narrow street fronts can support a single table. Fit a small paved
      // area to the measured grade, with a clear path to its own façade.
      if(!terraces.some(t=>t.sourceId===cafe.id)){
        const building=buildings.find(b=>b.id===binding.buildingId);
        const ring=building?.ring.slice(0,-1).map(([xx,n])=>[xx,-n]);
        if(ring)smallTerrace: for(const front of mappedCafeFronts(binding,buildings,ground,model)){
          for(const [width,depth] of [[3.2,1.6],[2.8,1.6]])for(const offset of [1.4,1.8,2.2,2.6,3.2,4])
            for(const side of [0,-1,1,-2,2,-3,3]){
              if(Math.abs(side)+width/2+.2>front.edgeLength/2)continue;
              const start=localPoint(front,side,0),q={...localPoint(front,side,offset),yaw:front.yaw};
              let clear=true;
              for(let k=1;k<=8;k++){
                const p=localPoint({...start,yaw:front.yaw},0,offset*k/8);
                const probe={...p,width:.1,depth:.1,yaw:front.yaw};
                if(roadDistance(p.x,p.z)<.2||insidePolygon(p.x,p.z,ring)||
                  obstacles.query(probe,.05).some(o=>!(o.kind==='building'&&o.buildingId===binding.buildingId)&&overlaps(o,probe,.05))){
                  clear=false;break;
                }
              }
              if(!clear)continue;
              const facade={...front,...start,y:ground(start.x,start.z)};
              const r=placeMeasured('cafeTerrace',q,{width,depth,height:2.95},env,{align:true,relief:.12,sight,
                meta:{name:cafe.name,sourceId:cafe.id,sourceX:x,sourceZ:z,station:nearest.station,facade,designed:true}});
              if(r.ok){terraces.push(r.item);break smallTerrace;}
            }
        }
      }
      continue;
    }
    const road=model.frameAt(nearest.station),dx=road.x-x,dz=road.z-z,len=Math.hypot(dx,dz)||1;
    const yaw=road.yaw+Math.PI/2,ux=dx/len,uz=dz/len;
    let placed=false;
    for(const offset of [0,4,8,12,16,20]){
      for(const side of [0,-5,5,-10,10]){
        const q=localPoint({x:x+ux*offset,z:z+uz*offset,yaw},side,0);
        const r=placeMeasured('cafeTerrace',{...q,yaw},{width:5.8,depth:3.1,height:2.95},env,
          {relief:.32,meta:{name:cafe.name,sourceId:cafe.id,sourceX:x,sourceZ:z,station:nearest.station,designed:true}});
        if(r.ok){terraces.push(r.item);placed=true;break;}
      }
      if(placed)break;
    }
  }
  return terraces;
}

export function terraceFurniture(terraces,ground,x,z,radius=650){
  const tables=[],shades=[];
  for(const p of terraces){
    if(Math.hypot(p.x-x,p.z-z)>radius)continue;
    for(const side of (p.width<4?[0]:[-1,1])){
      const q=localPoint(p,side*1.4,0),y=ground(q.x,q.z)+.085;
      tables.push([q.x,y,q.z,p.yaw]);
      if(side===-1)shades.push({x:q.x,y,z:q.z,yaw:p.yaw,variant:Math.abs(p.sourceId)%4});
    }
  }
  return {tables,shades};
}

function inside(x,z,ring){
  let yes=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)yes=!yes;
  }
  return yes;
}

// Associate the mapped hospitality point with a nearby mapped building.
// The storefront is an interpretation and remains absent if no match fits.
export function cafeFacadeLayout(terraces,buildings,ground){
  const result=[];
  for(const terrace of terraces){
    if(terrace.facade){
      if(!result.some(p=>p.buildingId===terrace.facade.buildingId))result.push(terrace.facade);
      continue;
    }
    let best=null,score=Infinity;
    const binding=cafeSites.find(s=>s.id===terrace.sourceId&&s.name===terrace.name);
    for(const b of buildings){
      if(binding&&b.id!==binding.buildingId)continue;
      if(b.height<3.8)continue;
      const ring=b.ring.slice(0,-1).map(([x,n])=>[x,-n]);
      if(ring.length<3)continue;
      const cx=ring.reduce((s,p)=>s+p[0],0)/ring.length,cz=ring.reduce((s,p)=>s+p[1],0)/ring.length;
      if(Math.hypot(cx-terrace.sourceX,cz-terrace.sourceZ)>35)continue;
      let sourceDistance=inside(terrace.sourceX,terrace.sourceZ,ring)?0:Infinity;
      for(let i=0;i<ring.length;i++){
        const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
        if(len<.1)continue;
        const project=(x,z)=>Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(len*len)));
        const u=project(terrace.sourceX,terrace.sourceZ);
        sourceDistance=Math.min(sourceDistance,Math.hypot(terrace.sourceX-ax-u*dx,terrace.sourceZ-az-u*dz));
      }
      if(sourceDistance>7)continue;
      for(let i=0;i<ring.length;i++){
        const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
        if(len<4.8)continue;
        let nx=dz/len,nz=-dx/len;
        if(nx*((ax+bx)/2-cx)+nz*((az+bz)/2-cz)<0){nx=-nx;nz=-nz;}
        const u=Math.max(.24,Math.min(.76,((terrace.x-ax)*dx+(terrace.z-az)*dz)/(len*len)));
        const px=ax+dx*u,pz=az+dz*u,dist=Math.hypot(terrace.x-px,terrace.z-pz);
        if(dist>18||nx*(terrace.x-px)+nz*(terrace.z-pz)<1)continue;
        const s=sourceDistance*3+dist;
        if(s<score){
          const y=ground(px,pz);
          if(!Number.isFinite(y))continue;
          score=s;best={x:px+nx*.16,z:pz+nz*.16,y,yaw:Math.atan2(nx,nz),
            width:Math.min(5.2,len*.46),name:terrace.name,buildingId:b.id};
        }
      }
    }
    if(best&&!result.some(p=>p.buildingId===best.buildingId))result.push(best);
  }
  return result;
}

export function createCafeSigns(T){
  const cache=new Map(),plane=new T.PlaneGeometry(1,1);
  function material(name){
    if(cache.has(name))return cache.get(name);
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=128;
    const c=canvas.getContext('2d');c.fillStyle='#264b43';c.fillRect(0,0,768,128);
    c.strokeStyle='#c4ad78';c.lineWidth=4;c.strokeRect(10,10,748,108);
    c.fillStyle='#f0e2b9';c.textAlign='center';c.textBaseline='middle';
    c.font='600 64px Georgia, serif';
    const size=Math.min(64,690/Math.max(1,c.measureText(name).width)*64);
    c.font='600 '+size+'px Georgia, serif';c.fillText(name,384,66);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const m=new T.MeshStandardMaterial({map,roughness:.88});cache.set(name,m);return m;
  }
  return {add(group,p){
    const o=new T.Mesh(plane,material(p.name)),d=.16;
    o.position.set(p.x+Math.sin(p.yaw)*d,p.y+2.72,p.z+Math.cos(p.yaw)*d);
    o.rotation.y=p.yaw;o.scale.set(p.width,.52,1);group.add(o);
  }};
}

export function terracePaving(T,terraces,ground,x,z){
  const pos=[],uv=[],ix=[];
  for(const p of terraces){
    if(Math.hypot(p.x-x,p.z-z)>320)continue;
    const base=pos.length/3;
    for(let j=0;j<=4;j++)for(let i=0;i<=7;i++){
      const q=localPoint(p,(i/7-.5)*p.width,(j/4-.5)*p.depth),y=ground(q.x,q.z)+.065;
      pos.push(q.x,y,q.z);uv.push(q.x/2,q.z/2);
      if(i<7&&j<4){const a=base+j*8+i;ix.push(a,a+8,a+1,a+1,a+8,a+9);}
    }
  }
  if(!pos.length)return null;
  const g=new T.BufferGeometry();g.setIndex(ix);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
}
