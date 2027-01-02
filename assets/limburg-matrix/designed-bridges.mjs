// Designed crossings around water-mask hits in the compact matrix.
// Stations are derived from tools/limburg-matrix/source-contact-audit.json.
export const bridgeSpans=Object.freeze([
  [2787,2813],[2837,2853],[2982,2998],[5287,5308],[24937,24953],
  [38207,38253],[54722,54743],[55652,55673],[59207,59233],
  [61977,62003],[62012,62033],[62052,62068],[65402,65418],
  [65617,65638],[95762,95783],[108662,108678],[109832,109848],
  [110032,110048],[110082,110113],[110147,110163],[119637,119658]
]);

export function mountDesignedBridges(T,scene,model,deckMaterial,railMaterial){
  const deck=[],rail=[],up=new T.Vector3(0,0,1);
  const point=(s,side,y)=>{const f=model.frameAt(s);return new T.Vector3(f.x+f.tz*side,f.y+y,f.z-f.tx*side);};
  function beam(list,a,b,width,height){
    const d=b.clone().sub(a),length=d.length();
    if(length<.001)return;
    const q=new T.Quaternion().setFromUnitVectors(up,d.normalize());
    list.push(new T.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),q,new T.Vector3(width,height,length+.08)));
  }
  for(const [start,end] of bridgeSpans){
    for(let s=start;s<end;s+=2){
      const b=Math.min(end,s+2);
      beam(deck,point(s,0,-.38),point(b,0,-.38),6.15,.48);
      for(const side of [-3.02,3.02]){
        beam(rail,point(s,side,.88),point(b,side,.88),.075,.075);
        beam(rail,point(s,side,.42),point(b,side,.42),.055,.055);
      }
    }
    for(let s=start;;s=Math.min(end,s+2.5)){
      for(const side of [-3.02,3.02])beam(rail,point(s,side,-.16),point(s,side,.92),.09,.09);
      if(s===end)break;
    }
  }
  const box=new T.BoxGeometry(1,1,1);
  for(const [matrices,material] of [[deck,deckMaterial],[rail,railMaterial]]){
    const mesh=new T.InstancedMesh(box,material,matrices.length);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
  }
}

// Grass banks support the locally raised designed profile near km 7.1.
export function mountDesignedBanks(T,scene,model,terrain,material){
  const positions=[],colors=[],uv=[],indices=[];
  const smooth=t=>t*t*(3-2*t);
  const palette=[0x71834d,0x435d31,0x97874e,0x718d48,0x758647,0x527f89,0x587039].map(c=>new T.Color(c));
  for(const side of [-1,1]){
    let previous=-1;
    for(let s=7005;s<=7185;s+=1){
      const f=model.frameAt(s),row=positions.length/3,fade=smooth(Math.min(1,Math.min(s-7005,7185-s)/15));
      for(let j=0;j<=4;j++){
        const t=j/4,offset=side*(2.76+8.5*t),x=f.x+f.tz*offset,z=f.z-f.tx*offset;
        const sample=terrain.sample(x,z),ground=sample?.height;
        if(!Number.isFinite(ground))throw Error('Ontbrekend terrein bij Limburgse berm');
        const edge=f.y-.07,raised=edge+(ground+.03-edge)*smooth(t);
        const y=ground+.03+Math.max(0,raised-ground-.03)*fade;
        const c=palette[sample.cover]??palette[0];
        positions.push(x,y,z);colors.push(c.r,c.g,c.b);uv.push(x/12,z/12);
      }
      if(previous>=0)for(let j=0;j<4;j++)indices.push(previous+j,previous+j+1,row+j,previous+j+1,row+j+1,row+j);
      previous=row;
    }
  }
  const g=new T.BufferGeometry();g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;scene.add(mesh);
}
