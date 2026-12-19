// Use the wall's surface axes instead of stretching top-down textures.
export function addSteepRockProjection(material,{alpineOnly=false}={}){
 const base=material.onBeforeCompile;
 material.onBeforeCompile=function(s,renderer){
  base.call(this,s,renderer);
  s.vertexShader='varying vec3 vRockWallNormal;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vRockWallNormal=normalize(mat3(modelMatrix)*normal);');
  s.fragmentShader='varying vec3 vRockWallNormal;\n'+s.fragmentShader.replace(/(vec3 r1\s*=.*?;[^\n]*\n)/, `$1
   vec3 rockN=abs(normalize(vRockWallNormal));
   float cliffBlend=1.-smoothstep(.42,.82,rockN.y);
   cliffBlend *= ${alpineOnly?'smoothstep(720.,900.,vTerrainWorld.y)':'1.'};
   vec3 blendAxes=rockN*rockN*rockN;
   blendAxes /= max(.0001,dot(blendAxes,vec3(1.)));
   vec3 ridgeRead=texture2D(uRock,vTerrainWorld.zy*.45).rgb*blendAxes.x
                 +texture2D(uRock,vTerrainWorld.xz*.45).rgb*blendAxes.y
                 +texture2D(uRock,vTerrainWorld.xy*.45).rgb*blendAxes.z;
   float crosscut=dot(vTerrainWorld.xz,vec2(.047,-.021));
   float ridgeStrata=sin(vTerrainWorld.y*.80+crosscut+.43*sin(crosscut*2.7));
   float scree=dot(ridgeRead,vec3(.21,.72,.07));
   vec3 granite=mix(ridgeRead,vec3(scree)*vec3(.91,.97,1.04),.68);
   granite*=.94+.14*ridgeStrata;
   r1=mix(r1,granite,cliffBlend);
   float alpineRock=smoothstep(830.,1030.,vTerrainWorld.y);
   float stratum=.5+.5*sin(vTerrainWorld.y*.29+crosscut*1.6+.35*sin(crosscut*2.7));
   float cracks=smoothstep(.22,.60,scree*.72+stratum*.28);
  `).replace('float snowAmt = smoothstep(0.35, 0.65, vMix.y + (l3 - 0.3) * 0.8);', `
    float snowAmt = smoothstep(0.35, 0.65, vMix.y + (l3 - 0.3) * 0.8);
    float screeBands=smoothstep(.39,.73,stratum*.60+scree*.40);
    // Geometry slope, not smoothed vertex normals, identifies actual steep faces.
    vec3 surfaceN=normalize(cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld)));
    float rockSlope=1.-smoothstep(.40,.86,abs(surfaceN.y));
    float chute=.5+.5*sin(dot(vTerrainWorld.xz,vec2(.108,-.052))+sin(dot(vTerrainWorld.xz,vec2(.051,.031)))*1.1);
    float bands=smoothstep(.37,.68,stratum*.49+chute*.31+scree*.20);
    float exposed=alpineRock*max(.91*rockSlope*(.64+.36*bands), .73*screeBands*.55);
    exposed=max(exposed, alpineRock*max(cliffBlend,.74*smoothstep(.06,.64,vMix.x))*(.50+.32*cracks));
    snowAmt *= 1.-exposed*.96;
    rockAmt = max(rockAmt,exposed*.87);
    rc *= mix(vec3(1.),vec3(.76,.80,.85)*(.80+.41*stratum),exposed);
  `).replace('diffuseColor.rgb = mix(diffuseColor.rgb, uHazeCol', `
    diffuseColor.rgb *= mix(vec3(1.),vec3(.86,.92,1.)*(.84+.16*stratum),alpineRock*snowAmt*(.34+.48*screeBands));
    diffuseColor.rgb = mix(diffuseColor.rgb, uHazeCol`);
 };
 material.customProgramCacheKey=()=> alpineOnly?'ride-alpine-terrain-rock-v4':'ride-steep-triplanar-v4';
}
