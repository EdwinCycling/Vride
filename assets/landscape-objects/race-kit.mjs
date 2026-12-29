// Metres, Y up. Rider approaches from +Z. Position each group on the local road tangent.
import {loadSpectators,makeSpectator} from '../spectator-studio.mjs';

export const raceBrands=[
  {text:'CANYON',color:'#15181d',ink:'#ffffff'},
  {text:'TREK',color:'#c81827',ink:'#ffffff'},
  {text:'BIANCHI',color:'#72ddd3',ink:'#102027'},
  {text:'SPECIALIZED',color:'#fafafa',ink:'#d51226'}
];

export function createRaceKit(T){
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
  function print({text,color,ink},style,ratio){
    const key=JSON.stringify([text,color,ink,style,ratio]);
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
    c.font='italic 1000 '+Math.round(h*(style==='gate'?.94:.72))+'px Arial, sans-serif';
    c.fillText(text,w/2,h*.54,w*(style==='gate'?.57:.87));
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
    if(!Number.isFinite(width)||width<2||width>24)throw RangeError('Road width 2–24 m');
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
    if(!Number.isInteger(count)||count<1||count>100)throw RangeError('1–100 sections');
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
    if(!Number.isInteger(count)||count<1||count>100)throw RangeError('1–100 spectators');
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
  return {arch,row,crowd,dispose};
}

