// Procedural spring snow on Stelvio only. Uses virtual elevation and existing road geometry.
const EDGE_IDS=new Set(['stelvio-ai-climb','stelvio-ridge-continuation']);
function smooth(a,b,n){const q=Math.min(1,Math.max(0,(n-a)/(b-a)));return q*q*(3-2*q);}
export function snowFactor(id,y){return EDGE_IDS.has(id)&&Number.isFinite(y)?smooth(790,1290,y):0;}
export function roadSnowCoverage(u,a,b,junction=false){
 const x=Math.abs(u-.5)*2;
 return !junction&&x>.74 ? smooth(.74,.97,x)*smooth(.21,.90,a)*smooth(.34,.66,b):0;
}
const glsl=`
varying vec2 vStelvioSnow;
varying vec2 vStelvioPoint;
float snowHash(vec2 p){return fract(sin(dot(mod(p,vec2(1021.,1031.)),vec2(127.1,311.7)))*43758.5453);}
float snowNoise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(snowHash(i),snowHash(i+vec2(1.,0.)),f.x),mix(snowHash(i+vec2(0.,1.)),snowHash(i+vec2(1.)),f.x),f.y);
}
`;
export function installStelvioSnow(material,{verge=false}={}){
 const previous=material.onBeforeCompile;
 material.onBeforeCompile=function(shader,renderer){
  previous?.call(this,shader,renderer);
  shader.vertexShader='attribute vec2 aStelvioSnow;\nvarying vec2 vStelvioSnow;\nvarying vec2 vStelvioPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vStelvioSnow=aStelvioSnow; vStelvioPoint=(modelMatrix*vec4(position,1.)).xz;');
  shader.fragmentShader=glsl+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float stelvioAmount=0.; float stelvioFilm=0.;
   if(vStelvioSnow.x>.002){
    float snowPatch=.53*snowNoise(vStelvioPoint*.13)+.29*snowNoise(vStelvioPoint*.45)+.18*snowNoise(vStelvioPoint*1.65);
    float breakup=snowNoise(vStelvioPoint*7.5);
    float field=snowPatch+.085*(breakup-.5);
    float ragged=smoothstep(.57-.35*vStelvioSnow.x,.65-.35*vStelvioSnow.x,field);
    float edgeFactor=${verge?'(.72+.28*smoothstep(.15,.80,vStelvioSnow.y))':'smoothstep(.74,.97,abs(vStelvioSnow.y-.5)*2.)'};
    float altitude=${verge?'smoothstep(.01,.52,vStelvioSnow.x)':'smoothstep(.21,.90,vStelvioSnow.x)'};
    stelvioAmount=ragged*edgeFactor*altitude;
    stelvioFilm=altitude*edgeFactor*smoothstep(.21,.56,snowPatch)*(1.-stelvioAmount);
    float grain=.80+.23*breakup+.06*snowNoise(vStelvioPoint*31.);
    vec3 snowColor=mix(vec3(.39,.41,.42),vec3(.86,.90,.94),smoothstep(.13,.84,stelvioAmount))*grain;
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.25*stelvioFilm),snowColor,stelvioAmount*.94);
   }`).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor = mix(roughnessFactor, .31, stelvioFilm*.65);
   roughnessFactor = mix(roughnessFactor, .80, stelvioAmount);
   `);
 };
 material.customProgramCacheKey=()=>verge?'stelvio-snow-verge-v1':'stelvio-snow-pavement-v1';
}
// Fill the attribute on ALL batched-geometry inputs so merges and other road materials stay compatible.
export function snowVertexAttribute(id,positions,uvs,exclude=false){
 const out=new Float32Array(2*(positions.length/3));
 if(exclude||!EDGE_IDS.has(id))return out;
 for(let i=0;i<positions.length/3;i++){out[i*2]=snowFactor(id,positions[i*3+1]);out[i*2+1]=uvs[i*2];}
 return out;
}

export function alpineVergeWidth(id,y,nearGround,requested){
 if(!EDGE_IDS.has(id)||y<790)return requested;
 const gap=y-nearGround;
 if(!Number.isFinite(gap)||gap>1.10||gap<-.46)return 0;
 return Math.min(requested,3.2);
}