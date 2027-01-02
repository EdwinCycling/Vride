// A direction-based sky keeps the horizon and clouds stable while riding.
export function createPreviewSky(T,scene){
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{
      horizon:{value:new T.Color(0xd0e3e5)},zenith:{value:new T.Color(0x5295c5)},
      sunDir:{value:new T.Vector3(.55,.65,-.52).normalize()}
    },
    vertexShader:'varying vec3 vDir; void main(){vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:[
      'uniform vec3 horizon; uniform vec3 zenith; uniform vec3 sunDir; varying vec3 vDir;',
      'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
      'float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);',
      'return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}',
      'float clouds(vec2 p){return .54*noise(p)+.27*noise(p*2.03)+.13*noise(p*4.11)+.06*noise(p*8.13);}',
      'void main(){vec3 d=normalize(vDir);float y=max(d.y,0.0);',
      'vec3 col=mix(horizon,zenith,pow(smoothstep(0.0,.83,y),.65));',
      'float s=max(dot(d,sunDir),0.0);col+=vec3(1.0,.78,.49)*pow(s,28.0)*.20;',
      'col+=vec3(1.0,.90,.70)*smoothstep(.9991,.9998,s)*.8;',
      'vec2 q=d.xz/max(y,.07)*1.6;float c=clouds(q+vec2(11.0,4.0));',
      'float veil=smoothstep(.55,.77,c)*smoothstep(.055,.23,y)*.62;',
      'col=mix(col,vec3(.94,.95,.93),veil);gl_FragColor=vec4(col,1.0);',
      '#include <tonemapping_fragment>',
      '#include <colorspace_fragment>',
      '}'
    ].join('\n')
  });
  const sky=new T.Mesh(new T.SphereGeometry(2100,40,24),material);
  sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);
  return sky;
}

// Mid-distance foliage uses the same leaf spray as the close tree model.
// The tilted sprays keep the silhouette open around the crown.
export function createPreviewCanopySprays(T){
  const pos=[],uv=[],col=[],ix=[];
  const sprays=[
    [0,.28,0,0,.78,.70],[-.48,.02,.08,.5,.75,.70],[.48,.02,-.1,2.4,.74,.72],
    [0,-.12,.48,1.3,.75,.68],[.06,-.12,-.47,2.8,.75,.70],
    [-.40,.28,-.35,1.8,.72,.68],[.35,.27,.39,.2,.72,.68],
    [0,.12,0,1.6,.9,.82],[0,.32,0,2.6,.83,.76],
    [-.26,-.27,.1,2.1,.72,.64],[.25,-.28,-.1,.9,.70,.64]
  ];
  for(let n=0;n<sprays.length;n++){
    const [cx,cy,cz,angle,w,h]=sprays[n],c=Math.cos(angle),s=Math.sin(angle),base=pos.length/3;
    for(let j=0;j<=2;j++)for(let i=0;i<=2;i++){
      const u=i/2,v=j/2,a=(u-.5)*2*w,b=(v-.5)*2*h,fold=.16*Math.sin(u*Math.PI)*Math.sin(v*Math.PI);
      pos.push(cx+c*a+s*fold,cy+b,cz-s*a+c*fold);uv.push(u,v);
      const tone=.78+.15*v+.025*(n%3);col.push(tone,tone,tone);
      if(i<2&&j<2){const k=base+j*3+i;ix.push(k,k+1,k+3,k+1,k+4,k+3);}
    }
  }
  const g=new T.BufferGeometry();g.setIndex(ix);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals();return g;
}
