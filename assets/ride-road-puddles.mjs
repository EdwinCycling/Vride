const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function stepRoadWetness(wetness,rain,dt){
 const t=clamp(Number(dt)||0,0,1),heavy=clamp(((Number(rain)||0)-.55)/.45,0,1);
 return clamp(wetness+t*(heavy/95-(heavy>0?0:1/480)),0,1);
}
function hash(n){let x=Math.imul(n^0x45d9f3b,0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967296;}
/** Small patches follow the sampled road surface and grow during sustained rain. */
export function createRoadPuddles(T,scene){
 const geometry=new T.CircleGeometry(1,24);
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  uniforms:{uTime:{value:0},uWet:{value:0}},
  vertexShader:'varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormal; void main(){vUv=uv;vec4 p=instanceMatrix*vec4(position,1.);vWorld=p.xyz;vNormal=normalize(mat3(instanceMatrix)*vec3(0.,0.,1.));gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader:'uniform float uTime,uWet;varying vec2 vUv;varying vec3 vWorld,vNormal;void main(){vec2 p=vUv*2.-1.;float edge=length(p)+.07*sin(p.x*13.+p.y*7.)+.035*sin(p.y*21.);float alpha=(1.-smoothstep(.78,1.,edge))*uWet;vec3 view=normalize(cameraPosition-vWorld);float fres=pow(1.-abs(dot(view,normalize(vNormal))),2.);float ripple=sin(length(p-vec2(.27*sin(uTime*1.3),.25*cos(uTime*1.7)))*42.-uTime*5.);float glint=pow(max(0.,sin(vWorld.x*12.+vWorld.z*7.+uTime*1.4)*.5+.5),24.)*(.45+.55*max(0.,ripple));vec3 col=mix(vec3(.10,.16,.19),vec3(.48,.61,.68),fres)+glint*.38*fres;gl_FragColor=vec4(col,alpha*(.22+.45*fres));}'
 });
 const mesh=new T.InstancedMesh(geometry,material,48);mesh.name='Rain puddles';mesh.frustumCulled=false;mesh.renderOrder=2;mesh.count=0;scene.add(mesh);
 const matrix=new T.Matrix4(),right=new T.Vector3(),forward=new T.Vector3(),normal=new T.Vector3(),pos=new T.Vector3(),scale=new T.Vector3();
 let wet=0,lastCell=Infinity,lastWet=-1,lastTime=0;
 function update(dt,time,rain,station,sample,options={}){
  wet=stepRoadWetness(wet,rain,dt);material.uniforms.uTime.value=time;material.uniforms.uWet.value=Math.min(1,wet*4);
  const cell=Math.floor(station/12);
  if(wet<.015||!Number.isFinite(cell)){mesh.count=0;lastCell=Infinity;return;}
  if(cell===lastCell&&Math.abs(wet-lastWet)<.012&&time-lastTime<2)return;
  lastCell=cell;lastWet=wet;lastTime=time;let count=0;
  for(let k=cell-1;k<=cell+8&&count<48;k++){
   let key=k;if(options.loopLength)key=((k%Math.ceil(options.loopLength/12))+Math.ceil(options.loopLength/12))%Math.ceil(options.loopLength/12);
   for(let j=0;j<3&&count<48;j++){
    const seed=key*31+j*101;if(hash(seed+7)<.30)continue;
    const s=k*12+2+hash(seed+17)*8,lane=(hash(seed+43)-.5)*4.4;
    if(options.length&&(s<0||s>options.length))continue;
    const p=sample(s,lane,{}),q=sample(s+1,lane,{});
    if(!p||!q||!Number.isFinite(p.x+p.y+p.z+q.x+q.y+q.z))continue;
    const room=Number.isFinite(p.laneAvailable)?p.laneAvailable:2;
    const width=Math.min(room*.8,(.25+hash(seed+23)*.55)*Math.sqrt(wet));
    if(width<.05)continue;
    forward.set(q.x-p.x,q.y-p.y,q.z-p.z).normalize();
    const h=Math.hypot(forward.x,forward.z)||1;right.set(-forward.z/h,0,forward.x/h);
    normal.crossVectors(right,forward).normalize();pos.set(p.x,p.y+.018,p.z);
    matrix.makeBasis(right,forward,normal);matrix.scale(scale.set(width,(.9+hash(seed+29)*2.5)*Math.sqrt(wet),1));matrix.setPosition(pos);mesh.setMatrixAt(count++,matrix);
   }
  }
  mesh.count=count;mesh.instanceMatrix.needsUpdate=true;
 }
 return {update,dispose(){scene.remove(mesh);geometry.dispose();material.dispose();}};
}
