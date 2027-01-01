// Reusable water surfaces for mapped lakes and streams.
export function createWaterSurfaces(T,scene,water,streams){
  const group=new T.Group();scene.add(group);
  const lake=new T.MeshPhysicalMaterial({color:0x43878a,roughness:.27,metalness:.18,
    clearcoat:.55,clearcoatRoughness:.22,side:T.DoubleSide});
  const river=new T.MeshStandardMaterial({color:0x568b8b,roughness:.32,metalness:.14,side:T.DoubleSide});
  const clock={value:0};
  // Wind-driven ripples use world coordinates so neighbouring water bodies
  // remain stable as the camera moves. Fade fine waves before they alias.
  for(const material of [lake,river]){
    material.onBeforeCompile=shader=>{
      shader.uniforms.uWaterTime=clock;
      shader.vertexShader='varying vec3 vWaterWorld;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vWaterWorld=(modelMatrix*vec4(position,1.0)).xyz;');
      shader.fragmentShader='uniform float uWaterTime; varying vec3 vWaterWorld;\n'+shader.fragmentShader
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          vec2 w=vWaterWorld.xz;
          float d=length(cameraPosition-vWaterWorld);
          float detail=1.-smoothstep(70.,220.,d);
          float a=dot(w,vec2(.72,.39))*2.2+uWaterTime*.95;
          float b=dot(w,vec2(-.28,.92))*3.8-uWaterTime*1.35;
          float c=dot(w,vec2(.38,.87))*.53+uWaterTime*.48;
          vec2 ripple=vec2(.72,.39)*cos(a)*.045*detail+
            vec2(-.28,.92)*cos(b)*.032*detail+vec2(.38,.87)*cos(c)*.023;
          normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y));`)
        .replace('#include <opaque_fragment>',`
          float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          float fresnel=pow(1.-facing,4.)*.52;
          outgoingLight=mix(outgoingLight,vec3(.39,.55,.63),fresnel);
          #include <opaque_fragment>`);
    };
    material.customProgramCacheKey=()=> 'landscape-water-v1';
  }
  function path(ring,Class){
    const p=new Class();ring.forEach(([x,z],i)=>i?p.lineTo(x,-z):p.moveTo(x,-z));p.closePath();return p;
  }
  for(const body of water){
    const s=path(body.ring,T.Shape);
    for(const hole of body.holes)s.holes.push(path(hole,T.Path));
    const g=new T.ShapeGeometry(s);g.rotateX(-Math.PI/2);g.translate(0,body.surfaceHeight+.06,0);
    const mesh=new T.Mesh(g,lake);mesh.receiveShadow=true;group.add(mesh);
  }
  for(const stream of streams){
    const p=stream.points;if(p.length<2)continue;
    const pos=[],ix=[],width=Math.min(18,Math.max(1,stream.width))/2;
    for(let i=0;i<p.length;i++){
      const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],v=p[i],
        dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
      for(const side of [-1,1])pos.push(v[0]-dz/l*width*side,v[2]+.08,v[1]+dx/l*width*side);
      if(i){const k=i*2;ix.push(k-2,k-1,k,k-1,k+1,k);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setIndex(ix);g.computeVertexNormals();group.add(new T.Mesh(g,river));
  }
  return {group,update(t){clock.value=t*.001;}};
}

