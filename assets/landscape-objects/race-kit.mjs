// Metres, Y up. Rider approaches from +Z. Position each group on the local road tangent.
import {loadSpectators,makeSpectator,spectatorIndex,spectatorProfile} from '../spectator-studio.mjs?v=2';

import {raceBrands} from './race-sponsors.mjs';
export {raceBrands};
const neutralBrands=[{text:'vRide',color:'#245c78',ink:'#ffffff'},
  {text:'COURSE',color:'#a54132',ink:'#ffffff'},{text:'vRide',color:'#397359',ink:'#ffffff'}];

export function createRaceKit(T,atlas=null){
  const box=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,12);
  const plane=new T.PlaneGeometry(),up=new T.Vector3(0,1,0);
  const shapes=new Set([box,tube,plane]),materials=new Map(),parts=new Set();
  const steel='#a6adb0',black='#171b22',yellow='#ffda26';
  function finish(color){
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({
      color,metalness:color===steel?.68:.04,roughness:color===steel?.34:.69
    }));
    return materials.get(color);
  }
  function print({text,color,ink,id,sub,accent},style,ratio){
    const key=JSON.stringify([text,color,ink,id,sub,accent,style,ratio]);
    if(materials.has(key))return materials.get(key);
    const canvas=document.createElement('canvas');
    const w=canvas.width=style==='gate'?2048:1024,h=canvas.height=Math.round(w/ratio);
    const c=canvas.getContext('2d');
    c.fillStyle=color;c.fillRect(0,0,w,h);
    const shade=c.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#ffffff22');shade.addColorStop(.24,'#ffffff00');
    shade.addColorStop(1,'#00000026');c.fillStyle=shade;c.fillRect(0,0,w,h);
    if(style==='gate'){
      for(const side of [-1,1]){
        c.save();c.translate(side===1?0:w,0);c.scale(side,1);
        for(let i=0;i<3;i++){
          const x=w*(.022+i*.047);
          c.fillStyle=i===2?yellow:ink;
          c.beginPath();
          for(const [u,v] of [[0,.17],[.024,.17],[.062,.5],[.024,.83],[0,.83],[.038,.5]])
            c.lineTo(x+u*w,v*h);
          c.closePath();c.fill();
        }
        c.restore();
      }
    }
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
    c.font='italic 1000 '+Math.round(h*(style==='gate'?.94:style==='distance'?.49:.72))+'px Arial, sans-serif';
    if(accent){
      const logo=atlas&&Number.isInteger(id)&&id>=0&&id<33;
      const size=h*.84, start=logo?size+.065*w:.03*w;
      c.fillStyle=accent;c.fillRect(0,.935*h,w,.065*h);
      if(logo)c.drawImage(atlas,id%6*180,Math.floor(id/6)*180,180,180,.03*w,.045*h,size,size);
      c.fillStyle=ink;
      const center=(start+w*.96)/2, space=w*.96-start;
      c.font='italic 900 '+Math.round(h*(sub?.39:.54))+'px Arial';
      c.fillText(text,center,h*(sub?.36:.51),space);
      if(sub){
        c.font='bold '+Math.round(h*.235)+'px Arial';
        c.fillText(sub.toUpperCase(),center,h*.72,space);
      }
    }else c.fillText(text,w/2,h*.54,w*(style==='gate'?.57:.87));
    if(style==='board'){
      for(const x of [18,w-18])for(const y of [16,h-16]){
        c.fillStyle='#b9baba';c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.fill();
        c.fillStyle='#32353a';c.fillRect(x-4,y-1,8,2);
      }
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const m=new T.MeshStandardMaterial({map,roughness:.71});
    materials.set(key,m);return m;
  }
  // Batch repeated rails, feet and fasteners within a movable section.
  function build(name,draw){
    const group=new T.Group(),bins=new Map();
    group.name=name;parts.add(group);
    function put(shape,mat,p,s,rotation){
      const m=typeof mat==='string'?finish(mat):mat;
      const key=shape.uuid+m.uuid;
      if(!bins.has(key))bins.set(key,{shape,m,matrices:[]});
      const q=rotation?.isQuaternion?rotation:new T.Quaternion().setFromEuler(new T.Euler(...(rotation||[])));
      bins.get(key).matrices.push(new T.Matrix4().compose(new T.Vector3(...p),q,new T.Vector3(...s)));
    }
    function rod(a,b,r,mat=steel){
      const from=new T.Vector3(...a),d=new T.Vector3(...b).sub(from);
      put(tube,mat,from.addScaledVector(d,.5).toArray(),[r,d.length(),r],
        new T.Quaternion().setFromUnitVectors(up,d.normalize()));
    }
    draw((...args)=>put(box,...args),rod,put);
    for(const {shape,m,matrices} of bins.values()){
      const mesh=new T.InstancedMesh(shape,m,matrices.length);
      matrices.forEach((v,i)=>mesh.setMatrixAt(i,v));
      mesh.castShadow=shape!==plane;mesh.receiveShadow=true;
      group.add(mesh);
    }
    return group;
  }

  function arch({width=7,text='1 KM',color='#d91824',ink='#ffffff',brand='vRide',pennant=true}={}){
    if(!Number.isFinite(width)||width<2||width>24)throw RangeError('Road width 2-24 m');
    const x=width/2+1.12,span=2*x+1;
    return build('Race canopy', (block,rod,put)=>{
      // Four-chord aluminium truss with a tensioned soffit and fascia.
      for(const z of [-.68,.68]){
        for(const y of [4.71,5.92])rod([-x,y,z],[x,y,z],.05);
        const n=Math.ceil(2*x/.85);
        for(let i=0;i<n;i++)rod([-x+2*x*i/n,i%2?5.92:4.71,z],
          [-x+2*x*(i+1)/n,i%2?4.71:5.92,z],.029);
      }
      block(black,[0,5.97,0],[span,.09,1.66]);
      for(let i=-Math.floor(x);i<=x;i++)rod([i,4.71,-.69],[i,4.71,.69],.033);
      for(const side of [-1,1]){
        const a=side*x;
        block(black,[a,.13,0],[1.33,.26,1.81]);
        block(color,[a,1.98,0],[1,3.54,1.52]);
        for(const y of [.34,3.66])block(black,[a,y,0],[1.028,.13,1.55]);
        for(const dx of [-.39,.39])for(const z of [-.63,.63]){
          rod([a+dx,3.71,z],[a+dx,5.94,z],.055);
          rod([a+dx,3.77,z],[a-dx,4.67,z],.028);
          rod([a+dx,3.77,z],[a+dx,4.67,-z],.028);
        }
        for(const z of [-.63,.63])rod([a,3.81,z],[a-side*.95,4.71,z],.053);
        for(const face of [-1,1]){
          put(plane,print({text:brand,color,ink},'pillar',3.3),[a,2,face*.765],
            [3.05,.92,1],[0,face<0?Math.PI:0,Math.PI/2]);
          block(yellow,[a,.53,face*.768],[1,.09,.014]);
        }
        block(color,[0,5.34,side*.77],[span,1.24,.09]);
        put(plane,print({text,color,ink},'gate',span/1.23),[0,5.34,side*.82],
          [span,1.23,1],[0,side<0?Math.PI:0,0]);
        block(yellow,[0,4.735,side*.83],[span,.054,.032]);
        block(color,[side*(x+.48),5.34,0],[.04,1.24,1.55]);
      }
      if(pennant){
        const flag=new T.Shape();
        flag.moveTo(-.39,0);flag.lineTo(0,-.66);flag.lineTo(.39,0);flag.closePath();
        const cloth=new T.ExtrudeGeometry(flag,{depth:.025,bevelEnabled:false});
        shapes.add(cloth);put(cloth,color,[0,4.65,0],[1,1,1]);
        rod([-.44,4.66,0],[.44,4.66,0],.035);
      }
    });
  }
  // Local +X points away from the road for the right-hand row. Rotate the left row by pi.
  function row({count=1,fences=true,brands=[],offset=0}={}){
    if(!Number.isInteger(count)||count<1||count>100)throw RangeError('1-100 sections');
    return build('Race barriers and boards',(block,rod,put)=>{
      for(let i=0;i<count;i++){
        const z=(i-(count-1)/2)*2.5;
        if(fences){
          for(const y of [.22,1.12])rod([0,y,z-1.21],[0,y,z+1.21],.023);
          for(let k=-8;k<=8;k++)rod([0,.22,z+k*.135],[0,1.12,z+k*.135],.009);
          for(const d of [-1,1]){
            const end=z+d*1.21;
            rod([0,.03,end],[0,1.12,end],.024);
            for(const h of [.37,.94])rod([0,h,end],[0,h,end+d*.044],.016);
            rod([0,.42,end],[.43,.04,end],.019);
            block(black,[.17,.029,end],[.64,.058,.095]);
            block(yellow,[0,1.12,end-d*.17],[.053,.052,.17]);
          }
        }
        const ad=brands.length&&brands[(i+offset)%brands.length];
        if(!ad)continue;
        if(!fences)for(const d of [-.97,.97]){
          rod([0,.05,z+d],[0,.91,z+d],.029);
          rod([0,.83,z+d],[.51,.045,z+d],.023);
          block(black,[.22,.04,z+d],[.7,.08,.105]);
        }
        block(steel,[-.06,.573,z],[.064,.89,2.46]);
        for(const face of [-1,1])put(plane,print(ad,'board',2.8),[-.06+face*.034,.573,z],
          [2.435,.862,1],[0,face*Math.PI/2,0]);
      }
    });
  }

  async function crowd({count=5,seed='race',dutch=false}={}){
    if(!Number.isInteger(count)||count<1||count>100)throw RangeError('1-100 spectators');
    if(!await loadSpectators())throw Error('Spectator assets unavailable');
    if(closed)throw Error('Race kit disposed');
    const group=new T.Group(),actors=[];
    parts.add(group);group.name='Spectators behind rail';
    for(let i=0;i<count;i++){
      const actor=makeSpectator(T,seed+'-'+i,dutch);
      const body=actor.body;
      body.position.set(.84+.23*Math.sin(i*37)**2,0,(i-(count-1)/2)*1.02);
      body.rotation.y=-Math.PI/2+.24*Math.cos(i*13.4);
      group.add(body);actors.push(actor);
    }
    group.userData.update=seconds=>actors.forEach(a=>a.animate(seconds,1));
    return group;
  }
  const headShape=new T.SphereGeometry(1,8,6);shapes.add(headShape);
  function crowdLite({count=5,seed='race'}={}){
    const shirts=['#34637b','#a94c37','#d09b40','#516a51','#5a5181'];
    const group=build('Spectators low detail',(block,rod,put)=>{
      for(let i=0;i<count;i++){
        const n=spectatorIndex(seed+'-'+i),profile=spectatorProfile(n),z=(i-(count-1)/2)*1.02,x=.84+.23*Math.sin(i*37)**2;
        const h=profile.height,shirt=shirts[Math.floor(n/8)%shirts.length];
        put(headShape,'#c28b6c',[x-.03,h-.12,z],[.13,.16,.13]);
        block(shirt,[x,h-.43,z],[.28,.49,.42]);
        for(const d of [-1,1]){
          rod([x,.07,z+d*.11],[x,h-.68,z+d*.10],.071,'#364354');
          rod([x,h-.3,z+d*.23],[x-.16,h-.55,z+d*.30],.063,shirt);
        }
      }
    });
    group.userData.spectatorSpec={count,seed};return group;
  }
  // Parametric fabric panels. Reverse the UVs and winding together for the rear print.
  function skin(nx,ny,point,reverse=false){
    const g=new T.PlaneGeometry(1,1,nx,ny),{position,uv}=g.attributes;
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      position.setXYZ(i,...point(reverse?1-u:u,v));
    }
    g.computeVertexNormals();shapes.add(g);return g;
  }
  function inflatableCanopy({text='vRide',color='#245c78'}={}){
    const roof=new T.ConeGeometry(1,1,4,1,false);shapes.add(roof);
    return build('Inflatable shelter',(block,rod,put)=>{
      put(roof,color,[0,2.88,0],[3.02,.92,3.02],[0,Math.PI/4,0]);
      for(const x of [-1.92,1.92])for(const z of [-1.92,1.92]){
        block(black,[x,.055,z],[.46,.11,.46]);
        rod([x,.11,z],[x,2.49,z],.17,color);
      }
      for(const side of [-1,1]){
        rod([-1.92,2.43,side*1.92],[1.92,2.43,side*1.92],.14,color);
        rod([side*1.92,2.43,-1.92],[side*1.92,2.43,1.92],.14,color);
        put(plane,print({text,color,ink:'#ffffff'},'board',5),[0,2.43,side*2.08],[2.2,.39,1],[0,side<0?Math.PI:0,0]);
      }
    });
  }
  function inflatable({width=7,text='FINISH',brand='vRide',color='#123868',ink='#ffffff',accent=yellow}={}){
    if(!Number.isFinite(width)||width<2||width>24)throw RangeError('Road width 2–24 m');
    const x=width/2+1.23,r=.64,h=4.19,bend=1.13,half=x-bend,top=h+bend;
    const elbow=new T.TorusGeometry(bend,r,32,28,Math.PI/2);
    const barrel=new T.CylinderGeometry(r,r,1,48);
    shapes.add(elbow);shapes.add(barrel);
    return build('Inflatable arch',(block,rod,put)=>{
      put(barrel,color,[0,top,0],[1,2*half,1],[0,0,Math.PI/2]);
      for(const side of [-1,1]){
        const a=side*x;
        put(elbow,color,[side*half,h,0],[1,1,1],[0,0,side<0?Math.PI/2:0]);
        put(barrel,color,[a,h/2,0],[1,h,1]);
        block(black,[a,.09,0],[1.49,.18,1.58]);
        for(const y of [.23,.42,.62,3.98])put(barrel,y===.62?accent:black,[a,y,0],[1.017,y===.42?.32:.09,1.017]);
        for(const y of [.8,3.81])put(barrel,color,[a,y,0],[1.012,.025,1.012]);
        for(const face of [-1,1]){
          const anchor=[side*(x+1.18),.09,face*1.63];
          block(black,anchor,[.47,.18,.55]);
          rod([a+side*.48,3.76,face*.38],anchor,.017,'#dae1e2');
          const patch=skin(1,20,(u,v)=>[a-face*(r+.005)*Math.sin((v-.5)*1.62),.83+2.94*u,
            face*(r+.005)*Math.cos((v-.5)*1.62)],false);
          put(patch,print({text:brand,color,ink},'pillar',3),[0,0,0],[1,1,1]);
        }
        const panel=skin(1,24,(u,v)=>[(2*u-1)*half,top+(r+.005)*Math.sin((v-.5)*1.88),
          side*(r+.005)*Math.cos((v-.5)*1.88)],side<0);
        put(panel,print({text,color,ink},'gate',2*half/1.2),[0,0,0],[1,1,1]);
      }
    });
  }

  function feather({text='vRide',color='#e21d34',ink='#ffffff',phase=0,id,sub,accent}={}){
    const panels=[];
    const flag=build('Sponsor feather',(block,rod,put)=>{
      block(black,[0,.06,0],[.62,.12,.58]);
      rod([0,.1,0],[0,3.9,0],.028,black);
      rod([0,.12,0],[0,.54,0],.049,steel);
      const point=(u,v)=>[.018+v*(.79-.69*Math.pow(u,12)),.66+3.26*u+.22*v*(1-u),0];
      for(const side of [-1,1]){
        const g=skin(28,6,point,side>0);
        panels.push({g,side});
        put(g,print({text,color,ink,id,sub,accent},'pillar',4.2),[0,0,0],[1,1,1]);
      }
    });
    flag.userData.update=(seconds,wind=1)=>{
      for(const {g,side} of panels){
        const {position:p}=g.attributes;
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i);
          p.setZ(i,side*.002+Math.min(2,Math.max(0,wind))*x*(.135*Math.sin(y*3.4+phase-3*seconds+x*3)+.042*Math.sin(7*y-5*seconds)));
        }
        p.needsUpdate=true;g.computeVertexNormals();
      }
    };
    flag.userData.update(0);return flag;
  }

  function climbBoard({name,subtitle=''}){
    return build('Climb '+name,(block,rod,put)=>{
      for(const x of [-.51,.51]){
        block('#585b59',[x,.055,0],[.30,.11,.46]);
        rod([x,.11,0],[x,2.12,0],.035);
      }
      block('#243b33',[0,1.67,0],[1.48,1.00,.085]);
      for(const face of [-1,1]){
        const rot=[0,face<0?Math.PI:0,0];
        put(plane,print({text:name,sub:subtitle,color:'#f5e9c9',ink:'#19392e',accent:'#3d7855'},'board',1.50),
          [0,1.67,face*.046],[1.42,.94,1],rot);
      }
    });
  }
  function distanceBoard({meters=500,label=null,color='#ffda26',ink='#121927',brand='vRide'}={}){
    if(!Number.isSafeInteger(meters)||meters<1)throw RangeError('Positive whole metres required');
    const text=label|| (meters%1000===0?meters/1000+' KM':meters+' M');
    const group=build('Distance '+text,(block,rod,put)=>{
      block(black,[0,.07,0],[.78,.14,.67]);
      rod([0,.14,0],[0,2.1,0],.048);
      for(const h of [.3,.49,.68])rod([0,h,0],[0,h+.1,0],.05,black);
      block(black,[0,1.62,0],[1.05,1.15,.095]);
      for(const face of [-1,1]){
        const rot=[0,face<0?Math.PI:0,0];
        put(plane,print({text,color,ink},'distance',1.31),[0,1.785,face*.052],[1,.76,1],rot);
        put(plane,print({text:brand,color:black,ink:'#ffffff'},'pillar',3.3),[0,1.235,face*.052],[1,.305,1],rot);
      }
    });
    group.userData.meters=meters;return group;
  }

  // Standing terraces. Origin at the road-facing edge, spectators face -X.
  async function grandstand({brands=neutralBrands,text='vRide',color='#113963',ink='#ffffff',seed='finish',fans=true,detail=100}={}){
    const stand=build('Finish grandstand',(block,rod,put)=>{
      for(let i=0;i<4;i++){
        const x=i+.5,y=.52+i*.43;
        block(black,[x,y-.08,0],[1,.16,7.8]);
        block(yellow,[x-.49,y-.045,0],[.035,.053,7.8]);
        block(steel,[x-.47,y-.27,0],[.05,.38,7.8]);
        for(const z of [-3.8,0,3.8]){
          rod([x,0,z],[x,y,z],.05);
          block(black,[x,.04,z],[.34,.08,.32]);
        }
        for(const z of [-3.85,3.85]){
          rod([x,y,z],[x,y+1.09,z],.033);
          for(const d of [.59,1.08])rod([x-.5,y+d-.215,z],[x+.5,y+d+.215,z],.027);
        }
      }
      for(const z of [-3.86,3.86]){
        for(const x of [.1,3.94]){
          rod([x,0,z],[x,4.52-.12*x,z],.065);
          rod([x,3.42,z],[x<1?1:3,4.52-.12*(x<1?1:3),z],.041);
        }
        rod([0,4.52,z],[4,4.04,z],.059);
      }
      for(const x of [.08,3.96]){
        const y=x<1?.52:1.81;
        for(const z of [-3.8,-1.9,0,1.9,3.8])rod([x,y,z],[x,y+1.1,z],.029);
        for(const h of [.58,1.09])rod([x,y+h,-3.86],[x,y+h,3.86],.035);
      }
      block(color,[2,4.36,0],[4.72,.13,8.38],[0,0,-.1194]);
      for(const z of [-3,-1.5,0,1.5,3])rod([-.28,4.54,z],[4.28,3.99,z],.04);
      block(color,[-.32,4.3,0],[.1,.59,8.38]);
      for(const z of [-2.76,0,2.76])put(plane,print({text,color,ink},'pillar',5),
        [-.375,4.3,z],[2.65,.53,1],[0,-Math.PI/2,0]);
      block(color,[.03,.61,0],[.08,1.22,7.8]);
      for(let i=0;i<3;i++)put(plane,print(brands[i%brands.length]||neutralBrands[i],'board',2.8),[-.02,.66,(i-1)*2.57],[2.53,.91,1],[0,-Math.PI/2,0]);
    });
    const tiers=[];
    if(fans)for(let i=0;i<4;i++){
      const options={count:7,seed:seed+'-'+i};
      const people=detail>=55?await crowd(options).catch(()=>crowdLite(options)):crowdLite(options);
      people.position.set(i-.31,.52+i*.43,i%2?.13:-.13);
      stand.add(people);tiers.push(people);
    }
    stand.userData.update=t=>tiers.forEach(g=>g.userData.update?.(t));
    return stand;
  }
  // Cloth supporter banner on two stakes, parallel to the roadside.
  function supporterBanner({text='FORZA MATHIEU',color='#176b47',ink='#ffffff'}={}){
    const cloth=new T.PlaneGeometry(2.4,.84,16,5);shapes.add(cloth);
    const positions=cloth.attributes.position;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i);
      positions.setZ(i,.035*Math.sin((x+1.2)*Math.PI*2/1.2)*(1-(y/.42)**2));
    }
    positions.needsUpdate=true;cloth.computeVertexNormals();
    return build('Supporter banner '+text,(block,rod,put)=>{
      for(const z of [-1.25,1.25]){
        rod([0,0,z],[0,2.03,z],.035);block(black,[0,.04,z],[.28,.08,.28]);
        for(const y of [.91,1.75])rod([0,y,z],[0,y,z*.95],.015,black);
      }
      for(const face of [-1,1])put(cloth,print({text,color,ink},'board',2.4/.84),
        [face*.012,1.33,0],[1,1,1],[0,face*Math.PI/2,0]);
    });
  }
  // A small hanging supporter sign, separate from official distance markers.
  function supporterSign({text='VAN DER POEL',color='#176b47',ink='#ffffff'}={}){
    const wood='#765137';
    return build('Supporter sign '+text,(block,rod,put)=>{
      for(const z of [-1.25,1.25]){
        block(wood,[0,1.05,z],[.12,2.1,.12]);
        block(black,[0,.04,z],[.28,.08,.28]);
      }
      block(wood,[0,2.12,0],[.13,.14,2.7]);
      for(const z of [-.88,.88])rod([0,2.08,z],[0,1.82,z],.018,black);
      block(wood,[0,1.43,0],[.10,.88,2.18]);
      for(const face of [-1,1])put(plane,print({text,color,ink},'board',2.08/.76),
        [face*.058,1.43,0],[2.08,.76,1],[0,face*Math.PI/2,0]);
    });
  }
  let closed=false;
  function dispose(){
    closed=true;
    for(const obj of parts){
      obj.removeFromParent();
      for(const child of obj.children)if(child.isInstancedMesh)child.dispose();
    }
    for(const g of shapes)g.dispose();
    for(const m of materials.values()){m.map?.dispose();m.dispose();}
    parts.clear();materials.clear();shapes.clear();
  }
  function release(group){
    const unique=new Set();
    group.traverse(o=>{
      parts.delete(o);
      if(o.isInstancedMesh)o.dispose();
      if(shapes.has(o.geometry)&&![box,tube,plane,headShape].includes(o.geometry))unique.add(o.geometry);
    });
    for(const g of unique){g.dispose();shapes.delete(g);}
    group.removeFromParent();
  }
  return {arch,row,crowd,crowdLite,inflatableCanopy,inflatable,feather,distanceBoard,supporterBanner,supporterSign,climbBoard,grandstand,release,dispose};
}
