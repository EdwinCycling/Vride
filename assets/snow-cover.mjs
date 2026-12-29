// Visual cover only. Never changes the road mesh, grip, grade or trainer load.
export function stepSnowCover(depth,seconds,snow,rain=0){
  const intensity=Math.max(0,Math.min(1,snow||0));
  const ceiling=Math.min(1,intensity*1.04+.04);
  const dt=Math.max(0,seconds);
  if(intensity>.03){
    // Lighter snowfall does not remove a deeper layer already on the ground.
    return Math.max(depth,Math.min(ceiling,depth+dt*intensity/120));
  }
  return Math.max(0,depth-dt*(1+3*Math.max(0,rain||0))/240);
}

const field=`
uniform float uWinterDepth;
varying vec4 vWinter;
float frostHash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float frostNoise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(frostHash(i),frostHash(i+vec2(1,0)),f.x),
             mix(frostHash(i+vec2(0,1)),frostHash(i+vec2(1,1)),f.x),f.y);
}
`;

// World coordinates anchor drifts, raw transverse road UVs follow bends independently
// of the painted asphalt atlas. All materials share one scalar through weather changes.
export function installSnowCover(material,depth,kind='road',{alpineRockRetention=null}={}){
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
  const tracks=kind==='road'||kind==='survey'||kind==='atlas'||kind==='trail';
  const ground=kind==='ground'||kind==='verge';
  const lane=kind==='atlas'?'uv1.x':tracks?'uv.x':'0.5';
  const alpine=kind==='ground'&&alpineRockRetention;
  material.customProgramCacheKey=()=>key+'|winter-1-'+kind+(alpine?'|alpine-rock-retention-v2':'');
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    // Forwarded terrain/cut hooks may already have the shared cover. Do not duplicate GLSL declarations.
    if(shader.fragmentShader.includes('uniform float uWinterDepth;'))return;
    shader.uniforms.uWinterDepth=depth;
    // Only the existing natural terrain shader supplies verified rockAmt/world slope.
    const alpineNatural=alpine&&this===material&&shader.fragmentShader.includes('float rockAmt')&&shader.fragmentShader.includes('varying vec3 vTerrainWorld')&&shader.fragmentShader.includes('vTerrainDist');
    if(alpineNatural)shader.uniforms.uAlpineRockSnowRetention=alpineRockRetention;
    // Reuse already sampled, licensed source mask/albedo variables if present.
    const hasSella=alpineNatural&&shader.fragmentShader.includes('float sellaCoverWeight=')&&shader.fragmentShader.includes('vec3 sellaClass=');
    const hasFrance=alpineNatural&&shader.fragmentShader.includes('float frSum=')&&shader.fragmentShader.includes('vec4 frClass=');
    const hasOrtho=hasSella&&shader.fragmentShader.includes('float orthoMask=')&&shader.fragmentShader.includes('vec4 ortho=');
    const hasSlope=alpineNatural&&shader.fragmentShader.includes('varying vec2 vMix');
    shader.vertexShader=(kind==='survey'?'attribute float aOpenSky;\n':'')+'varying vec4 vWinter;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vWinter=vec4((modelMatrix*vec4(transformed,1.)).xz,${lane},${kind==='survey'?'aOpenSky':'1.'});`);
    shader.fragmentShader=(alpineNatural?'uniform float uAlpineRockSnowRetention;\n':'')+field+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      float powder=0.;
      if(uWinterDepth>.001){
        vec2 p=vWinter.xy;
        float closeGrain=1.-smoothstep(8.,40.,length(vViewPosition));
        float drift=frostNoise(p*.24);
        float lumps=frostNoise(p*1.73);
        float grit=(frostNoise(p*10.4)-.5)*closeGrain;
        float grain=(frostNoise(p*64.)-.5)*closeGrain;
        float alpineCoherence=0.,alpineLoad=0.;
        ${alpineNatural?`
          if(uAlpineRockSnowRetention>.001){
            // Fixed world-scale snow fields; do not shift noise frequency with the camera.
            float farGround=smoothstep(80.,160.,vTerrainDist);
            float footprint=length(dFdx(p))+length(dFdy(p));
            float coherence=clamp(uAlpineRockSnowRetention,0.,1.)*farGround*max(smoothstep(240.,750.,vTerrainDist),smoothstep(.5,2.,footprint));
            // At distance use the existing smooth terrain slope and already decoded
            // official rock/scree cover, rather than sub-pixel grain in rockAmt.
            float broadRock=${hasSlope?'clamp(vMix.x,0.,1.)':'rockAmt'};
            ${hasSella?'broadRock=mix(broadRock,.97*sellaClass.r+.76*sellaClass.g+.10*sellaClass.b,clamp(sellaCoverWeight,0.,1.));':''}
            ${hasFrance?'float frSnowConfidence=clamp(frSum,0.,1.)*uFranceSourceCoverEnabled*step(0.,min(frCovUV.x,frCovUV.y))*step(max(frCovUV.x,frCovUV.y),1.); broadRock=mix(broadRock,.94*frClass.r+.12*frClass.g+.15*frClass.b+.47*frClass.a,frSnowConfidence);':''}
            float exposedRock=smoothstep(.48,.92,mix(rockAmt,broadRock,coherence));
            vec3 slopeAxis=cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld));
            float normalY=abs(slopeAxis.y)/max(length(slopeAxis),.000001);
            #ifndef FLAT_SHADED
              // Existing smoothly interpolated vertex normal, converted to world up.
              normalY=mix(normalY,abs(dot(normalize(vNormal),normalize(viewMatrix[1].xyz))),coherence);
            #endif
            float rockSlope=smoothstep(.04,.40,1.-normalY);
            alpineLoad=clamp(uAlpineRockSnowRetention,0.,1.)*farGround*exposedRock*(.36+.22*rockSlope);
            alpineCoherence=coherence*smoothstep(.04,.32,exposedRock);
            if(alpineCoherence>.001){
              // One extra broad 40m drift sample, replacing high frequency dots.
              drift=mix(drift,mix(.5,frostNoise(p*.025),.64),alpineCoherence);
              lumps=mix(lumps,.5,alpineCoherence);
            }
            ${hasOrtho?`// Keep measured masked ground colour beneath exposed snow; no guessed geology.
              float orthoSnowWeight=alpineCoherence*exposedRock*uSellaOrthoEnabled*orthoMask*.72;
              vec3 alpineSource=ortho.rgb*mix(1.,vShade,uSunAmt);
              alpineSource=mix(alpineSource,uHazeCol*.86,.10*smoothstep(380.,2400.,vTerrainDist));
              diffuseColor.rgb=mix(diffuseColor.rgb,alpineSource,orthoSnowWeight);`:''}
          }
        `:''}
        float noiseField=(drift-.5)*.32+(lumps-.5)*.19+grit*.13+grain*.052;
        float rim=0.,rut=0.,ridge=0.;
        ${tracks?`
          float across=abs(vWinter.z-.5+(frostNoise(p*.082)-.5)*.038+(lumps-.5)*.009);
          float delta=abs(across-${kind==='trail'?'.235':'.136'});
          rim=smoothstep(.18,.49,across+noiseField*.15);
          rut=1.-smoothstep(.021,.085,delta+grit*.018);
          ridge=(1.-smoothstep(.002,.021,abs(delta-.068)+.008*grit))*closeGrain;
        `:''}
        float level=uWinterDepth+noiseField;
        float loadAt=${ground?'.155':'.486-.36*rim+.255*rut-.051*ridge'};
        ${alpineNatural?'loadAt+=alpineLoad;':''}
        float powderWidth=.105${alpineNatural?'+.045*alpineCoherence':''};
        float exposed=smoothstep(.001,.12,uWinterDepth)*vWinter.w;
        powder=smoothstep(loadAt-powderWidth,loadAt+powderWidth,level)*exposed;
        float slush=smoothstep(loadAt-.21,loadAt,level)*(1.-powder)*exposed;
        float compressedTrack=rut*(1.-.69*smoothstep(.75,1.,uWinterDepth));
        float oldSnow=smoothstep(.45,.77,uWinterDepth)*rut*exposed;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.37,.45),.57*oldSnow);
        vec3 ice=mix(vec3(.30,.37,.46),vec3(.66,.75,.86),uWinterDepth);
        vec3 fresh=vec3(.84,.9,.98)*(.94+.115*drift+.04*lumps+.075*grit+.08*grain);
        vec3 crust=mix(fresh,vec3(.35,.44,.57),compressedTrack)+.052*ridge;
        diffuseColor.rgb=mix(diffuseColor.rgb,ice,slush*.54);
        diffuseColor.rgb=mix(diffuseColor.rgb,crust,powder);
        roughnessFactor=mix(roughnessFactor,.32,slush);
        roughnessFactor=mix(roughnessFactor,.88-.31*compressedTrack,powder);
      }`).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      vec3 winterBaseNormal=normal;`).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(powder>0.)normal=normalize(mix(normal,winterBaseNormal,.83*powder));`);
  };
}
