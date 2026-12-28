// World-space detail stays fixed to the landscape as the rider moves.
const textures=new WeakMap();
function soilTexture(T){
 let t=textures.get(T);
 if(!t){
  t=new T.TextureLoader().load(new URL('./gravel_ground_01_diff_1k.jpg',import.meta.url).href);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
  textures.set(T,t);
 }
 return t;
}
function rockTexture(T){
 let t=textures.get(rockTexture);
 if(!t){
  t=new T.TextureLoader().load(new URL('./rock_face_03_diff_1k.jpg',import.meta.url).href);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;textures.set(rockTexture,t);
 }
 return t;
}
const field=`
varying vec3 vExpWorld;
uniform sampler2D uExpSoil;
uniform sampler2D uExpRock;
float expHash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float expNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(expHash(i),expHash(i+vec2(1,0)),f.x),
            mix(expHash(i+vec2(0,1)),expHash(i+vec2(1)),f.x),f.y);
}
`;
export function installExpeditionSurface(T,material,id,kind){
 const before=material.onBeforeCompile,key=material.customProgramCacheKey();
 const jungle=id==='emerald-canopy',snow=id==='fjord-frost';
 const soil=jungle&&kind!=='water';
 material.customProgramCacheKey=()=>key+'|exp-surface-1-'+id+'-'+kind;
 material.onBeforeCompile=function(shader,renderer){
  before.call(this,shader,renderer);
  if(soil)shader.uniforms.uExpSoil={value:soilTexture(T)};
  if(snow&&kind==='cliff')shader.uniforms.uExpRock={value:rockTexture(T)};
  shader.vertexShader='varying vec3 vExpWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vExpWorld=(modelMatrix*vec4(transformed,1.)).xyz;
  `);
  shader.fragmentShader=field+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 ep=vExpWorld.xz;
   float nearExp=1.-smoothstep(16.,65.,length(vViewPosition));
    ${jungle ? `
    // The projected canopy opens in broad gaps, with smaller leaf shadows inside.
    float canopy=expNoise(ep*.105)+.42*expNoise(ep*.39+vec2(19.,7.));
    float lightGap=smoothstep(.57,.84,canopy);
    float dapples=mix(.75,1.08,lightGap);
    dapples*=1.-nearExp*.14*(1.-smoothstep(.31,.52,expNoise(ep*1.65)));
    diffuseColor.rgb*=dapples*vec3(1.015,1.,.96);
    float mineral=expNoise(ep*.32+vec2(4.,8.));
    vec3 grain=texture2D(uExpSoil,ep*.43).rgb;
    vec3 grain2=texture2D(uExpSoil,mat2(.8,-.6,.6,.8)*ep*.173+vec2(.31,.67)).rgb;
    vec3 soil=mix(grain,grain2,.32);
    diffuseColor.rgb*=mix(vec3(1.),clamp(soil*2.7+vec3(.31),vec3(.54),vec3(1.65)),nearExp*.86);
    diffuseColor.rgb*=mix(vec3(.88,.96,.78),vec3(1.13,.97,.86),mineral);
   ` : snow ? `
    float drift=expNoise(ep*.21)+.36*expNoise(ep*.73);
    diffuseColor.rgb*=mix(vec3(.89,.94,1.),vec3(1.04,1.02,1.),smoothstep(.22,1.05,drift));
    ${kind==='cliff' ? `
     vec3 face=normalize(cross(dFdx(vExpWorld),dFdy(vExpWorld)));
     float exposed=(1.-smoothstep(.32,.68,abs(face.y)))*nearExp;
     vec3 granite=texture2D(uExpRock,vec2(vExpWorld.x+vExpWorld.z*.41,vExpWorld.y)*.18).rgb;
     diffuseColor.rgb=mix(diffuseColor.rgb,granite*1.65,exposed*.58);
    ` : ''}
   ` : ''}
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
    ${soil ? `
    vec2 gp=vExpWorld.xz*.43;
    float gx=dot(texture2D(uExpSoil,gp+vec2(.003,0.)).rgb-texture2D(uExpSoil,gp-vec2(.003,0.)).rgb,vec3(.333));
    float gz=dot(texture2D(uExpSoil,gp+vec2(0.,.003)).rgb-texture2D(uExpSoil,gp-vec2(0.,.003)).rgb,vec3(.333));
    normal=normalize(normal+mat3(viewMatrix)*vec3(gx,0.,gz)*1.8*nearExp);
   ` : snow ? `
    vec2 gp=vExpWorld.xz*1.7;
    float gx=expNoise(gp+vec2(.13,0.))-expNoise(gp-vec2(.13,0.));
    float gz=expNoise(gp+vec2(0.,.13))-expNoise(gp-vec2(0.,.13));
    normal=normalize(normal+mat3(viewMatrix)*vec3(gx,0.,gz)*.48*nearExp);
   ` : ''}
  `);
 };
 return material;
}
// A short blend around the two portals keeps outdoor weather and underwater lighting continuous.
export function reefExposure(s){
 if(!Number.isFinite(s))return 0;
 const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 return smooth(720,1020,s)*(1-smooth(8890,9230,s));
}
export function expeditionLightWeather(wx,id,amount=1){
 const a=Math.max(0,Math.min(1,amount));
 if(!id||!a)return wx;
 const target=id==='emerald-canopy'?[1.0,.95,.83]:id==='fjord-frost'?[.86,.93,1.0]:null;
 if(!target||!wx.sunCol)return wx;
 return {...wx,sunCol:wx.sunCol.map((v,i)=>v+(target[i]-v)*a*.6)};
}

// Apply the same broad canopy light to both the Blender meshes and their distant cards.
export function installCanopyLight(material){
 const before=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>key+'|canopy-light-1';
 material.onBeforeCompile=function(shader,renderer){
  before.call(this,shader,renderer);
  shader.vertexShader='varying vec3 vExpWorld;'+String.fromCharCode(10)+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec4 ep4=vec4(transformed,1.);
   #ifdef USE_INSTANCING
    ep4=instanceMatrix*ep4;
   #endif
   vExpWorld=(modelMatrix*ep4).xyz;
  `);
  shader.fragmentShader=field+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float canopy=expNoise(vExpWorld.xz*.105)+.42*expNoise(vExpWorld.xz*.39+vec2(19.,7.));
   diffuseColor.rgb*=mix(.82,1.08,smoothstep(.57,.84,canopy));
  `);
 };
 return material;
}
