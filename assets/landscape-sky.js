// Shared clear-sky radiance, also used for distant atmospheric in-scatter.
// Keep the actual sky palette, sun and directional elevation identical.
export const OPEN_SKY_SCATTERING_GLSL=`
vec3 vrideOpenSkyBase(vec3 d, vec3 sunDirection, out vec3 horizon){
 float e=max(0.,d.y), az=clamp(dot(normalize(d.xz+.0001),normalize(sunDirection.xz))*.5+.5,0.,1.);
 float sun=max(0.,dot(sunDirection,d));float sy=pow(e,.48);
 horizon=mix(vec3(1.37,1.55,1.68),vec3(2.12,1.66,1.24),pow(az,4.));
 vec3 sky=mix(horizon,vec3(.14,.55,1.30),smoothstep(.02,.85,sy));
 sky+=vec3(2.8,1.75,.71)*pow(sun,60.)*.32+vec3(7.5,5.6,3.8)*smoothstep(.99971,.99998,sun);
 return sky;
}
vec3 vrideOpenSkyNearGround(vec3 d, vec3 sky, vec3 linearFog){
 return mix(max(.04,linearFog.r)*vec3(1.05,1.13,1.08),sky,smoothstep(-.075,.008,d.y));
}
`;
/** Sky colour and horizon. Cloud layers are rendered separately in world space. */
export function openSkyStrength(wx,night=0){
 const sunlit=Math.max(0,Math.min(1,1-(wx.skyDome??wx.dome)*1.22))*Math.max(0,1-wx.paint);
 return sunlit*(1-Math.max(0,Math.min(1,Number(night)||0)));
}
export async function makeOpenSky(THREE,scene,sunDir){
 const u={uSun:{value:sunDir},uClock:{value:0},uStrength:{value:1},uFarm:{value:0},uFog:{value:scene.fog.color}};
 const layer=new THREE.Mesh(new THREE.SphereGeometry(1,28,12),new THREE.ShaderMaterial({
  uniforms:u, side:THREE.BackSide,transparent:true,depthWrite:false,depthTest:true,extensions:{derivatives:true,shaderTextureLOD:true},
  vertexShader:`varying vec3 vS; void main(){vS=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
  fragmentShader:`varying vec3 vS;uniform vec3 uSun,uFog;uniform float uClock,uStrength,uFarm;
  ${OPEN_SKY_SCATTERING_GLSL}
  void main(){
   vec3 d=normalize(vS);float a=atan(d.z,d.x);vec3 horizon;
   vec3 sky=vrideOpenSkyBase(d,uSun,horizon);
   float back=.024+.011*sin(3.*a+.9)+.009*sin(7.*a)+.004*sin(13.*a+1.6);
   float crest=.010+.010*sin(4.*a+1.1)+.005*sin(11.*a)+.0016*sin(a*79.)+.00064*sin(a*147.);
   float aa=max(.0014,fwidth(d.y)*1.1);
   sky=mix(sky,mix(horizon,vec3(.74,1.00,1.01),.81),uFarm*(1.-smoothstep(back-aa,back+aa,d.y))*.74);
   sky=mix(sky,vec3(.39,.60,.52),uFarm*(1.-smoothstep(crest-aa,crest+aa,d.y))*.68);
   sky=vrideOpenSkyNearGround(d,sky,uFog);
   gl_FragColor=vec4(sky,uStrength);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 }));
 layer.frustumCulled=false;layer.renderOrder=1;layer.name='Weather-lit horizon and cloudbanks';scene.add(layer);
 let lastWx={dome:0,paint:0},night=0;
 function applyStrength(){u.uStrength.value=openSkyStrength(lastWx,night);layer.visible=u.uStrength.value>.015;return u.uStrength.value;}
 return{layer,update(farm,wx,time){lastWx=wx;u.uClock.value=time;u.uFarm.value=farm;return applyStrength();},setNight(value){night=value;return applyStrength();}};
}
