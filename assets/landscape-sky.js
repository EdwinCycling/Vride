/** A single periodic directional atlas in place of expensive stacked noise in fair skies.
 * Baked depth (R), sun-facing relief (G), wisps (B); no fixed sun or photographic ground. */
export function openSkyStrength(wx,night=0){
 const sunlit=Math.max(0,Math.min(1,1-wx.dome*1.22))*Math.max(0,1-wx.paint);
 return sunlit*(1-Math.max(0,Math.min(1,Number(night)||0)));
}
export async function makeOpenSky(THREE,scene,sunDir){
 let texture;
 try{texture=await new THREE.TextureLoader().loadAsync(new URL('./vride-cloudbanks.webp?v=1',import.meta.url).href);}
 catch{return null;}
 texture.wrapS=THREE.RepeatWrapping;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
 const u={uCloudBank:{value:texture},uSun:{value:sunDir},uClock:{value:0},uStrength:{value:1},uFarm:{value:0},uFog:{value:scene.fog.color}};
 const layer=new THREE.Mesh(new THREE.SphereGeometry(1,28,12),new THREE.ShaderMaterial({
  uniforms:u, side:THREE.BackSide,transparent:true,depthWrite:false,depthTest:true,extensions:{derivatives:true,shaderTextureLOD:true},
  vertexShader:`varying vec3 vS; void main(){vS=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
  fragmentShader:`varying vec3 vS;uniform sampler2D uCloudBank;uniform vec3 uSun,uFog;uniform float uClock,uStrength,uFarm;
  void main(){
   vec3 d=normalize(vS); float a=atan(d.z,d.x),e=max(0.,d.y), az=clamp(dot(normalize(d.xz+.0001),normalize(uSun.xz))*.5+.5,0.,1.);
   float sun=max(0.,dot(uSun,d));float sy=pow(e,.55);
   vec3 horizon=mix(vec3(1.37,1.55,1.68),vec3(2.12,1.66,1.24),pow(az,4.));
   vec3 sky=mix(horizon,vec3(.26,.65,1.19),smoothstep(.0,.93,sy));
   vec2 uv=vec2(fract(a/6.2831853+.5+uClock*.000035),clamp(asin(e)/1.5708,.004,.994));
   // Angular longitude wraps once per full turn. A plain implicit texture
   // derivative sees ~1.0 at the wrap and samples the coarsest mip, making a
   // vertical stripe. Preserve the shortest periodic longitude derivative.
   #if defined(GL_EXT_shader_texture_lod) || __VERSION__ >= 300
   vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
   vec3 cloud=texture2DGradEXT(uCloudBank,uv,dx,dy).rgb;
   #else
   vec3 cloud=texture2D(uCloudBank,uv).rgb;
   #endif
   float mass=smoothstep(.03,.81,cloud.r)*smoothstep(.012,.13,e)*(1.-smoothstep(.85,1.,e)*.88);
   vec3 lit=mix(vec3(.94,1.07,1.19),vec3(2.82,2.52,2.13),smoothstep(.28,.78,cloud.g)+.12*az);
   sky=mix(sky,lit,mass*.87);
   sky+=vec3(.27,.29,.30)*cloud.b*smoothstep(.035,.46,e)*(1.-mass)*.45;
   sky+=vec3(2.8,1.75,.71)*pow(sun,60.)*.32+vec3(7.5,5.6,3.8)*smoothstep(.99971,.99998,sun);
   float back=.024+.011*sin(3.*a+.9)+.009*sin(7.*a)+.004*sin(13.*a+1.6);
   float crest=.010+.010*sin(4.*a+1.1)+.005*sin(11.*a)+.0016*sin(a*79.)+.00064*sin(a*147.);
   float aa=max(.0014,fwidth(d.y)*1.1);
   sky=mix(sky,mix(horizon,vec3(.74,1.00,1.01),.81),uFarm*(1.-smoothstep(back-aa,back+aa,d.y))*.74);
   sky=mix(sky,vec3(.39,.60,.52),uFarm*(1.-smoothstep(crest-aa,crest+aa,d.y))*.68);
   sky=mix(max(.04,uFog.r)*vec3(1.05,1.13,1.08),sky,smoothstep(-.075,.008,d.y));
   gl_FragColor=vec4(sky,uStrength);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 }));
 layer.frustumCulled=false;layer.renderOrder=1;layer.name='Weather-lit horizon and cloudbanks';scene.add(layer);
 let lastWx={dome:0,paint:0},night=0;
 function applyStrength(){u.uStrength.value=openSkyStrength(lastWx,night);layer.visible=u.uStrength.value>.015;return u.uStrength.value;}
 return{update(farm,wx,time){lastWx=wx;u.uClock.value=time;u.uFarm.value=farm;return applyStrength();},setNight(value){night=value;return applyStrength();}};
}
