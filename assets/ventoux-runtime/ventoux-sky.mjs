/** Directional daylight and two moving cloud layers for the Provence scene. */
export function createVentouxSky(T,scene){
  const size=256,pixels=new Uint8Array(size*size*4),wrap=(n,k)=>(n%k+k)%k;
  const hash=(x,y,k)=>{
    let n=Math.imul(x+17,0x632be5ab)^Math.imul(y+71,0x85157af5)^Math.imul(k,0x2c1b3c6d);
    n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  };
  function noise(x,y,n,k){
    const i=Math.floor(x*n),j=Math.floor(y*n),a=x*n-i,b=y*n-j;
    const u=a*a*(3-2*a),v=b*b*(3-2*b),h=(p,q)=>hash(wrap(p,n),wrap(q,n),k);
    return (h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,i=(y*size+x)*4;
    pixels[i]=255*(.47*noise(u,v,4,1)+.26*noise(u,v,9,2)+.16*noise(u,v,19,3)+.08*noise(u,v,41,4)+.03*noise(u,v,83,5));
    pixels[i+1]=255*(.55*noise(u,v,7,6)+.28*noise(u,v,17,7)+.17*noise(u,v,37,8));
    pixels[i+2]=0;pixels[i+3]=255;
  }
  const texture=new T.DataTexture(pixels,size,size,T.RGBAFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipMapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  const uniforms={uCloud:{value:texture},uSun:{value:new T.Vector3(-.5,.8,.4).normalize()},
    uTime:{value:0},uWind:{value:new T.Vector2()},uCloudiness:{value:1},uNight:{value:0},uHaze:{value:new T.Color(.49,.67,.82)}};
  const material=new T.ShaderMaterial({uniforms,side:T.BackSide,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec3 vDir;
      void main(){vDir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
    fragmentShader:`uniform sampler2D uCloud; uniform vec3 uSun,uHaze; uniform vec2 uWind;
      uniform float uTime,uCloudiness,uNight; varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        float e=max(d.y,0.0),sun=max(dot(d,uSun),0.0);
        vec3 horizon=mix(vec3(.49,.67,.82),uHaze,.35),zenith=vec3(.045,.19,.49);
        vec3 sky=mix(horizon,zenith,pow(clamp(e,0.,1.),.55));
        sky+=(vec3(.24,.17,.08)*pow(sun,18.)+vec3(.30,.22,.11)*pow(sun,150.))*(1.-uNight);
        sky=mix(sky,vec3(1.,.94,.76),smoothstep(.99965,.99987,sun)*(1.-uNight));
        sky=mix(sky,mix(vec3(.023,.039,.079),vec3(.004,.009,.025),pow(e,.5)),uNight);
        if(d.y>0.){
          vec2 plane=d.xz/(d.y+.09);
          vec2 uv=plane*.115+uWind*uTime*.000025+vec2(.21,.57);
          float a=texture2D(uCloud,uv).r;
          float b=texture2D(uCloud,mat2(.8,-.6,.6,.8)*uv*2.9+vec2(.37,.13)).g;
          float den=a*.78+b*.22;
          float alpha=clamp(smoothstep(.52,.67,den)*smoothstep(.015,.16,d.y)*uCloudiness,0.,1.);
          vec3 cloud=mix(vec3(.48,.57,.67),vec3(.98,.96,.90),smoothstep(.54,.75,den)+.10*pow(sun,8.));
          cloud=mix(cloud,vec3(.035,.05,.085),uNight*.96);
          sky=mix(sky,cloud,alpha*.82);
          float veil=texture2D(uCloud,plane*vec2(.045,.19)+vec2(.73,.38)+uWind*uTime*.000014).g;
          sky=mix(sky,vec3(.83,.88,.92),smoothstep(.59,.78,veil)*smoothstep(.08,.38,e)*.18*uCloudiness);
        }
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(new T.SphereGeometry(1,32,16),material);
  mesh.frustumCulled=false;mesh.renderOrder=-1000;scene.add(mesh);
  return {
    setVisible(value){mesh.visible=!!value;},
    update(time,sun,wind,cloudiness=1,night=0,haze=null){
      uniforms.uTime.value=time;uniforms.uCloudiness.value=cloudiness;uniforms.uNight.value=night;
      if(haze)uniforms.uHaze.value.copy(haze);
      if(sun)uniforms.uSun.value.copy(sun).normalize();
      if(wind)uniforms.uWind.value.copy(wind);
    }
  };
}
