
import fs from 'node:fs';
import path from 'node:path';
import * as T from '../assets/vendor/three/0.160.0/build/three.module.js';
import {routeFixture} from './placement-route-fixtures.mjs';
import {worldPlacementEvents} from '../assets/landscape-objects/placement-runtime.mjs';
import {createPlacementPlan} from '../assets/landscape-objects/placement-coordinator.mjs';
import {createPlacementStream} from '../assets/landscape-objects/placement-stream.mjs';
import {localPoint,stableHash} from '../assets/landscape-objects/placement-engine.mjs';
import {spectatorIndex,spectatorProfile} from '../assets/spectator-studio.mjs';
import {createCafeFurnitureLibrary} from '../assets/landscape-cafe-furniture.mjs';

const output=process.argv[2];if(!output)throw Error('Pass an output directory');
fs.mkdirSync(output,{recursive:true});
globalThis.document={createElement(type){
  if(type!=='canvas')throw Error(type);
  const c={_texts:[],_background:null};
  const ctx={fillStyle:'#ffffff',fillRect(){if(!c._background&&typeof this.fillStyle==='string')c._background=this.fillStyle;},
    fillText(text){c._texts.push({text:String(text),color:this.fillStyle});},
    createLinearGradient(){return {addColorStop(){}};},save(){},restore(){},translate(){},scale(){},
    beginPath(){},closePath(){},lineTo(){},arc(){},fill(){},strokeRect(){},drawImage(){}};
  c.getContext=()=>ctx;return c;
}};
const cases=[
  {id:'tt-stelvio-pass',laps:1,title:'Stelvio - bergfinish',mountain:true},
  {id:'track-one',laps:2,title:'Vlakke ronde - tweede passage'},
  {id:'greenfell-alpine-valley',laps:2,title:'Greenfell - heen, tweede ronde',mountain:true},
  {id:'greenfell-alpine-valley-reverse',laps:2,title:'Greenfell - terug, tweede ronde',mountain:true},
  {id:'track-one',laps:2,title:'Dorp en terras - contextproef',village:true}
];
const reports=[];
const cv=(x,y,z,origin)=>[x-origin.x,-(z-origin.z),y-origin.y];
function addBox(scene,color,x,y,z,w,h,d,yaw=0){
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));
  o.position.set(x,y,z);o.rotation.y=yaw;scene.add(o);
}
function getSamples(f,id,start,end){
  const out=[];
  for(let s=start;s<=end;s+=4){const p=f.frameAt(s);if(p)out.push({...p,tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw),segmentId:id,segmentProgressMeters:s});}
  return out;
}
function makeLandscape(scene,f,focus,origin,mountain){
  const radius=225,step=3,N=2*radius/step+1,vertices=[],colors=[],indices=[];
  const low=new T.Color(mountain?0x918d6d:0x729355),high=new T.Color(mountain?0xb7b5a3:0x9ca66a);
  function height(x,z){
    const n=f.nearest(x,z,100),d=n?.d??100,base=n?.y??origin.y;
    const r=Math.max(0,d-19),wave=Math.sin((x-origin.x)*.033+1)*Math.cos((z-origin.z)*.027);
    return base+r*(mountain?(.47+.36*wave+.10*Math.sin(x*.063-z*.047)):(.055+.045*wave));
  }
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const x=origin.x-radius+i*step,z=origin.z-radius+j*step,y=height(x,z);
    vertices.push(x,y,z);
    const t=.5+.24*Math.sin(x*.071)*Math.cos(z*.051)+.12*Math.sin(x*.13+z*.10);
    const c=low.clone().lerp(high,Math.max(0,Math.min(1,t)));colors.push(c.r,c.g,c.b);
    if(i<N-1&&j<N-1){const a=j*N+i;indices.push(a,a+N,a+1,a+1,a+N,a+N+1);}
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
  const terrain=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide}));terrain.name='Preview terrain';scene.add(terrain);
  function ribbon(left,right,material,start,end,lift){
    const p=[],ix=[];
    for(let s=start;s<=end+.001;s+=2){
      const f0=f.frameAt(s);if(!f0)continue;
      for(const x of [left,right]){const q=localPoint(f0,x,0);p.push(q.x,f0.y+lift,q.z);}
      const k=p.length/3-2;if(k>=2)ix.push(k-2,k-1,k,k,k-1,k+1);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
    const strip=new T.Mesh(g,new T.MeshStandardMaterial({color:material,roughness:.93,side:T.DoubleSide}));strip.name=material===0x444b50?'Preview asphalt':'Preview paint';scene.add(strip);
  }
  const start=Math.max(0,focus-145),end=Math.min(f.length*f.laps,focus+130);
  ribbon(-3.5,3.5,0x444b50,start,end,.035);
  ribbon(-3.37,-3.25,0xe3e2d3,start,end,.055);ribbon(3.25,3.37,0xe3e2d3,start,end,.055);
  for(let s=start;s<end-3;s+=12)ribbon(-.055,.055,0xe8e5ce,s,s+3,.057);
  // Synthetic landscape context, outside all placement footprints.
  if(mountain){
    const rock=new T.DodecahedronGeometry(1,0),stone=new T.MeshStandardMaterial({color:0x88816e,roughness:1});
    for(let dx=-110;dx<=110;dx+=9)for(let dz=-110;dz<=110;dz+=9){
      const x=origin.x+dx,z=origin.z+dz,n=f.nearest(x,z,70),h=stableHash(Math.round(x)+':'+Math.round(z));
      if(!n||n.d<27||n.d>65||h%5>1)continue;
      const y=height(x,z),scale=.7+(h%37)/13,o=new T.Mesh(rock,stone);
      o.position.set(x,y+scale*.17,z);o.scale.set(scale*1.35,scale*.72,scale);o.rotation.y=h%628/100;scene.add(o);
    }
  }else{
    const trunk=new T.CylinderGeometry(.13,.21,1,7),crown=new T.ConeGeometry(1,1,9);
    const bark=new T.MeshStandardMaterial({color:0x684b32}),leaf=new T.MeshStandardMaterial({color:0x587442});
    for(let dx=-110;dx<=110;dx+=14)for(let dz=-110;dz<=110;dz+=14){
      const x=origin.x+dx,z=origin.z+dz,n=f.nearest(x,z,70),h=stableHash(Math.round(x)+':'+Math.round(z));
      if(!n||n.d<32||n.d>65||h%3===0)continue;
      const y=height(x,z),scale=.7+(h%50)/100;
      const t=new T.Mesh(trunk,bark);t.position.set(x,y+scale*1.1,z);t.scale.y=scale*2.2;scene.add(t);
      for(let k=0;k<4;k++){
        const c=new T.Mesh(crown,leaf),r=(2.25-k*.32)*scale;
        c.scale.set(r,(3.2-k*.22)*scale,r);c.rotation.y=(h%31+k*23)/10;
        c.position.set(x+Math.sin(k*4)*.13*scale,y+(3.0+k*1.12)*scale,z);scene.add(c);
      }
    }
  }
}
function exportScene(scene,origin,eye){
  scene.updateMatrixWorld(true);
  const batches=new Map(),texts=[],fans=[];
  const matrix=new T.Matrix4(),instance=new T.Matrix4(),v=new T.Vector3(),normal=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
  const color=new T.Color(),instColor=new T.Color(),pos=new T.Vector3();
  scene.traverse(o=>{
    if(o.userData.spectatorSpec){
      const {count,seed}=o.userData.spectatorSpec;
      for(let i=0;i<count;i++){
        const profile=spectatorProfile(spectatorIndex(seed+'-'+i));
        const scale=profile.height/[1.77,1.73,1.74,1.43,1.83,1.81,1.81,1.43][profile.variant];
        const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Math.PI/2+.24*Math.cos(i*13.4));
        const m=new T.Matrix4().compose(new T.Vector3(.84+.23*Math.sin(i*37)**2,0,(i-(count-1)/2)*1.02),q,
          new T.Vector3(scale*profile.build,scale,scale*profile.build)).premultiply(o.matrixWorld);
        const p=new T.Vector3().setFromMatrixPosition(m),e=m.elements;
        const cvd=(x,y,z)=>[x,-z,y];
        fans.push({variant:profile.variant,point:cv(p.x,p.y,p.z,origin),
          basis:[cvd(e[0],e[1],e[2]),cvd(-e[8],-e[9],-e[10]),cvd(e[4],e[5],e[6])]});
      }
    }
    if(!o.isMesh||!o.visible||o.parent?.name==='Spectators low detail'||Array.isArray(o.material))return;
    const g=o.geometry,mat=o.material,p=g.attributes.position;if(!p)return;
    const idx=g.index,cols=g.attributes.color,texture=mat.map?.image;
    const key=mat.uuid;
    if(!batches.has(key))batches.set(key,{kind:o.name==='Preview terrain'?'terrain':o.name==='Preview asphalt'?'asphalt':'surface',vertices:[],faces:[],colors:[]});
    const b=batches.get(key),count=o.isInstancedMesh?o.count:1;
    if(texture&&!g.boundingBox)g.computeBoundingBox();
    for(let n=0;n<count;n++){
      matrix.copy(o.matrixWorld);
      if(o.isInstancedMesh){o.getMatrixAt(n,instance);matrix.multiply(instance);}
      instColor.set(0xffffff);if(o.instanceColor)o.getColorAt(n,instColor);
      const base=b.vertices.length/3;
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(matrix);
        b.vertices.push(...cv(v.x,v.y,v.z,origin));
        color.copy(mat.color??new T.Color(0xffffff)).multiply(instColor);
        if(mat.vertexColors&&cols)color.multiply(new T.Color().fromBufferAttribute(cols,i));
        if(texture?._background)color.set(texture._background);
        b.colors.push(color.r,color.g,color.b,1);
      }
      const m=idx?idx.count:p.count;
      for(let i=0;i<m;i+=3)b.faces.push(base+(idx?idx.getX(i):i),base+(idx?idx.getX(i+1):i+1),base+(idx?idx.getX(i+2):i+2));
      if(texture?._texts?.length&&g.boundingBox){
        const uv=g.attributes.uv,triCount=idx?idx.count:p.count;
        if(!uv)continue;
        for(let k=0;k<triCount;k+=3){
          const a=idx?idx.getX(k):k,b=idx?idx.getX(k+1):k+1,c=idx?idx.getX(k+2):k+2;
          const u1=uv.getX(b)-uv.getX(a),v1=uv.getY(b)-uv.getY(a),u2=uv.getX(c)-uv.getX(a),v2=uv.getY(c)-uv.getY(a);
          const det=u1*v2-u2*v1;if(Math.abs(det)<1e-8)continue;
          const du=.5-uv.getX(a),dv=.5-uv.getY(a),wb=(du*v2-dv*u2)/det,wc=(u1*dv-v1*du)/det;
          if(wb<-.00001||wc<-.00001||wb+wc>1.00001)continue;
          const A=new T.Vector3().fromBufferAttribute(p,a).applyMatrix4(matrix);
          const B=new T.Vector3().fromBufferAttribute(p,b).applyMatrix4(matrix).sub(A);
          const C=new T.Vector3().fromBufferAttribute(p,c).applyMatrix4(matrix).sub(A);
          const center=A.clone().addScaledVector(B,wb).addScaledVector(C,wc);
          right.copy(B).multiplyScalar(v2/det).addScaledVector(C,-v1/det);
          up.copy(C).multiplyScalar(u1/det).addScaledVector(B,-u2/det);
          const width=right.length(),height=up.length();right.normalize();up.normalize();normal.crossVectors(right,up).normalize();
          if(normal.dot(pos.copy(eye).sub(center))<.1)break;
          const text=texture._texts[0],tc=new T.Color(text.color||'#ffffff');
          const point=center.addScaledVector(normal,.025),dir=a=>[a.x,-a.z,a.y];
          texts.push({point:cv(point.x,point.y,point.z,origin),right:dir(right),up:dir(up),normal:dir(normal),
            width,height,text:text.text,color:[tc.r,tc.g,tc.b,1]});
          break;
        }
      }
    }
  });
  return {meshes:[...batches.values()],texts,fans};
}
for(const spec of cases){
  const f=routeFixture(spec.id,spec.laps),events=worldPlacementEvents(f.route,f.graph.segments,spec.laps,
    (e,d)=>d==='forward'&&e.climb?[e.climb]:[]);
  let anchors=[],samples=[],focus=f.length*spec.laps;
  if(spec.village){
    focus=1550;samples=getSamples(f,spec.id,1200,1900);
    for(const [s,offset,place] of [[1510,16,'square'],[1550,13,'terrace']]){
      const p=f.frameAt(s),q=localPoint(p,offset,0);
      anchors.push({...q,yaw:p.yaw,segment:spec.id,station:s,place,width:place==='square'?8:2.65,
        depth:place==='square'?7:2.65,confirmed:true,table:place==='terrace',open:true,doorClear:true,walkClear:true});
    }
  }
  const plan=createPlacementPlan({routeId:spec.id,direction:spec.id.includes('reverse')?'reverse':'forward',
    variant:spec.id,frameAt:f.frameAt,ground:f.ground,roadDistance:f.roadDistance,events,anchors,samples,season:'summer'});
  const origin=f.frameAt(focus),cameraFrame=f.frameAt(Math.max(0,focus-44)),look=f.frameAt(Math.max(0,focus-4));
  const eye=new T.Vector3(cameraFrame.x,cameraFrame.y+1.65,cameraFrame.z);
  const scene=new T.Scene();makeLandscape(scene,f,focus,origin,spec.mountain);
  if(spec.village){
    const a=anchors[1],y=f.ground(a.x,a.z);
    const tables=createCafeFurnitureLibrary(T),group=new T.Group();
    tables.add(group,[[a.x,y+.025,a.z,a.yaw]]);scene.add(group);
    const p=localPoint(a,7,0),yaw=a.yaw;
    addBox(scene,0xb88d62,p.x,y+1.7,p.z,5.5,3.4,6,yaw);
    addBox(scene,0x684c41,p.x,y+3.46,p.z,6,.25,6.6,yaw);
    for(const z of [-1.6,1.6]){
      const q=localPoint({...p,yaw},-2.78,z);addBox(scene,0x355468,q.x,y+2,q.z,.07,1.25,1.5,yaw);
    }
  }
  const selected=plan.items.filter(p=>Math.abs(p.station-focus)<105&&Math.hypot(p.x-eye.x,p.z-eye.z)<105);
  const stream=createPlacementStream(T,scene,selected);
  for(let i=0;i<Math.ceil(selected.length/3)+5;i++){
    stream.update(eye,Math.max(0,focus-44),35,0,1,null);await new Promise(r=>setImmediate(r));
  }
  const data=exportScene(scene,origin,eye);
  data.camera={eye:cv(eye.x,eye.y,eye.z,origin),target:cv(look.x,look.y+1.25,look.z,origin)};
  data.title=spec.title;data.route=spec.id;data.laps=spec.laps;
  const name=spec.village?'village-terrace':spec.id;
  fs.writeFileSync(path.join(output,name+'.json'),JSON.stringify(data));
  reports.push({name,routeId:spec.id,direction:spec.id.includes('reverse')?'reverse':'forward',laps:spec.laps,
    context:spec.village?'synthetic village anchors':'route profile with projected test terrain',
    focusStation:focus,objects:selected.map(({kind,station,objectId,finishId,animationSeed,side,variant})=>
      ({kind,station,objectId,finishId,animationSeed,side,variant})),
    rejected:plan.decisions.filter(p=>!p.ok).reduce((a,p)=>(a[p.reason]=(a[p.reason]||0)+1,a),{})});
  stream.dispose();
  console.log(name,selected.length,'groups',data.meshes.length,'materials');
}
fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(reports,null,2));
