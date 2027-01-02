import {mappedHospitalityFrontages,frontageFacesRoad,hospitalityFrontagePalette} from '../landscape-objects/hospitality-frontage.mjs';
import {nativeFallbackCellKey} from '../landscape-objects/native-fallback-culling.mjs';
import {createVentouxPlacements} from '../landscape-objects/ventoux-placement.mjs';
import {createRouteLife} from '../landscape-objects/route-life.mjs';
import {authoredBikeRack,pavedPlacementBlocked} from '../landscape-objects/placement-context.mjs';
import {tagPlacement} from '../landscape-objects/placement-engine.mjs';
import {createCafeFurnitureLibrary} from '../landscape-cafe-furniture.mjs';
import {createRideHeadlamp,syncRideHeadlamp} from '../ride-headlamp.mjs?v=1';
import {createSharedSceneSurfaceWeather} from '../shared-scene-surface-weather.mjs?v=1';
import * as THREE from '../vendor/three/0.160.0/build/three.module.js';
import {createTrainCab} from '../landscape-objects/train-cab.mjs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createNearTreeLayer} from '../near-tree-lod.mjs';
import {createDetailedRoadsideModels} from '../ride-roadside-models.js';
import {sampleRoute,profileHeight,pointAt} from './study-model.mjs';
import {createSurfaceMaps,surfaceUV} from './surface-materials.mjs';
import {landNoise,terrainAppearance,triangleHeight,roadCutWeight} from './terrain-style.mjs';
import {createRailEarthworks,createRailTerrainPatch} from '../albula-runtime/rail-earthworks.mjs';
import {retessellateAlbulaRoadSupport} from '../albula-runtime/road-support.mjs';
import {createTerrainContext} from './context-scene.mjs';
import {createNativeStartReadiness,nativePlacementTilesSettled} from './native-start-readiness.mjs';
import {contextWoodlandView} from '../landscape-objects/context-woodland-lod.mjs';
import {createStaticInstancedShadowCompactor} from '../landscape-objects/static-instanced-shadow-compaction.mjs';
import {makeTerrainTransition} from './terrain-transition.mjs';
import {retessellateNativeVerticalEdge} from './native-terrain-edge.mjs';
import {ALBULA_SUMMIT_EDGE,albulaSummitEdgeSide,verifyAlbulaSummitEdge,albulaSummitEdgeForTile} from '../albula-runtime/summit-edge.mjs';
import {createVentouxSky} from './ventoux-sky.mjs';
import {makeAlpineTreeAsset} from '../simulated-alpine-tree-assets.mjs';
import {makeAlpineSurfaceMaterial} from '../simulated-alpine-tree-surface.mjs';
import {makeProvenceTree} from './provence-trees.mjs';
import {createVentouxFlora,ventouxTreeSpecies,ventouxUnderstorySpecies,treeRowToPlantRow} from './ventoux-flora.mjs';
import {makePavementStrip} from './pavement-strip.mjs';
import {mappedJunctions,junctionCut,junctionSurface} from './junction-surface.mjs';
import {makeKarstPatches,karstReliefAt} from './karst-patches.mjs';
import {landmarkModels} from '../landmark-models.mjs';
import {installStoneDetailFade} from './stone-detail-fade.mjs';
import {createFrenchArchitecture,addParkedRoadBikes,addParkedCars,VENTOUX_LANDMARKS} from './french-architecture.mjs';
import {createVentouxRoadCurve} from './road-curve.mjs';
import {locateVentouxMarkers,createVentouxMarker,locateTomSimpsonMemorial,
  locateCalculatedClimbStones,locateVentouxSummitSign} from './road-markers.mjs';
import {createTomSimpsonMemorial,createVentouxSummitSign,createClimbKilometreStone} from '../landscape-road-landmarks.mjs';
import {decodeCanopyTile,stampCanopyShade} from './canopy-data.mjs';
import {provenceGroundcover,wildlifeFlight,harePose} from './provence-ecology.mjs';
import {makeProvenceGroundcover} from './provence-groundcover.mjs';
import {bindNativeStandaloneGrassPhotoAlbedo} from '../native-grass-atlas-albedo.mjs?v=1';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hash=(x,z)=>{const a=Math.sin(x*127.1+z*311.7)*43758.5453;return a-Math.floor(a);};
function inside(x,z,ring){
  let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }return hit;
}
function inFeature(x,z,f){return inside(x,z,f.ring)&&!(f.holes||[]).some(h=>inside(x,z,h));}
function bounds(ring){return [Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),
  Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))];}
function mergeGeometries(geos){
  const count=geos.reduce((sum,g)=>sum+g.attributes.position.count,0);
  const positions=new Float32Array(count*3),normals=new Float32Array(count*3),uv=new Float32Array(count*2);let cursor=0;
  for(const g of geos){
    positions.set(g.attributes.position.array,cursor);normals.set(g.attributes.normal.array,cursor);
    if(g.attributes.uv)uv.set(g.attributes.uv.array,cursor/3*2);
    cursor+=g.attributes.position.array.length;
  }
  const out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.BufferAttribute(positions,3));
  out.setAttribute('normal',new THREE.BufferAttribute(normals,3));out.setAttribute('uv',new THREE.BufferAttribute(uv,2));return out;
}
function heightOf(tags,ign){
  if(Number.isFinite(ign?.eaveHeight)&&ign.eaveHeight>1&&ign.eaveHeight<100)return ign.eaveHeight;
  const h=parseFloat(tags.height),levels=parseFloat(tags['building:levels']);
  return Number.isFinite(h)&&h>1&&h<100?h:Number.isFinite(levels)&&levels>0&&levels<25?levels*3.1:
    tags.building==='house'?6.2:8;
}
/** Local study viewer. All heights come from imported IGN tiles. */
export function createRideScene(canvas,data,terrainBase,base,{renderer:sharedRenderer,region="ventoux",contextBase=base,tileProvider=null,canopyProvider=null,makeEnvironment=null,graphics={}}={}){
  if(region==='albula')for(const edge of data.edges)edge.stations=edge.elevationProfile.map(p=>p[0]);
  const renderer=sharedRenderer??new THREE.WebGLRenderer({canvas,antialias:graphics.antialias??true});
  if(!sharedRenderer){
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,graphics.pixelRatioCap??1.5));
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.33;
    renderer.shadowMap.enabled=graphics.shadows??true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  }
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(67,1,.25,140000);
  const facadeShadowCompactor=createStaticInstancedShadowCompactor(THREE);
  const cafeFurniture=createCafeFurnitureLibrary(THREE);
  const environment=makeEnvironment?.(THREE,scene);
  let needsRender=true,lastDraw=0,treeLayoutChanged=true;
  const flora=createVentouxFlora(THREE,base);
  const nearTrees=createNearTreeLayer(THREE,scene,{detail:region==="albula"?90:85,canvas2d:(w,h)=>{
    const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];
  }});
  // Use Vride's volumetric tree assets beyond the close-range species layer.
  // Both layers share the same surveyed placement and envelope.
  const treeForms={},detailedTreeForms={};
  for(const kind of ['broad','pine']){
    const surface=makeAlpineSurfaceMaterial(THREE,kind);
    const leafCut=surface.material.clone();leafCut.alphaTest=.32;leafCut.alphaToCoverage=true;leafCut.side=THREE.DoubleSide;
    leafCut.customProgramCacheKey=()=>`ventoux-leaf-cut-${kind}`;
    leafCut.onBeforeCompile=shader=>{
      surface.material.onBeforeCompile(shader);shader.uniforms.uLeafCut={value:surfaces.leaves};
      shader.fragmentShader='uniform sampler2D uLeafCut;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`
        vec3 w=pow(abs(normalize(vAlpineSurfaceN)),vec3(4.));w/=max(.0001,w.x+w.y+w.z);
        vec3 q=vAlpineSurfaceP*.70;
        float leaves=texture2D(uLeafCut,q.zy).a*w.x+texture2D(uLeafCut,q.xz).a*w.y+texture2D(uLeafCut,q.xy).a*w.z;
        float nearby=1.-smoothstep(20.,65.,length(vViewPosition));
        diffuseColor.a*=mix(1.,leaves,nearby*vAlpineFoliage);
        #include <alphatest_fragment>`);
    };
    function forms(high){return [0,1,2].map(variant=>{
      const species=kind==='pine'?['','cedar','aleppo'][variant]:['','oak','beech'][variant];
      const geometry=kind==='pine'?makeProvenceTree(THREE,variant?species:'fir',high):variant?makeProvenceTree(THREE,species,high):makeAlpineTreeAsset(THREE,{kind,high,variant});
      geometry.computeBoundingBox();const b=geometry.boundingBox,size=b.getSize(new THREE.Vector3());
      return {geometry,material:kind==='pine'||variant?leafCut:surface.material,width:Math.max(size.x,size.z),height:size.y,minY:b.min.y};
    });}
    treeForms[kind]=forms(false);detailedTreeForms[kind]=forms(true);
  }
  const litTreeMaterials=new WeakSet();
  function balanceNearTrees(){
    nearTrees.group.traverse(o=>{
      const m=o.material;
      if(!m?.isMeshStandardMaterial||litTreeMaterials.has(m))return;
      litTreeMaterials.add(m);
      if(/volumetric crown/.test(o.name)){
        m.emissive.setHex(0x263519);m.emissiveIntensity=.85;
      }
    });
  }
  const roadsideModels=createDetailedRoadsideModels(THREE);
  const roadMarkers=region==='ventoux'?[
    ...locateVentouxMarkers(data.edges).map(m=>({...m,model:createVentouxMarker(THREE,m)})),
    ...locateCalculatedClimbStones(data).map(m=>({...m,model:createClimbKilometreStone(THREE,m)}))
  ]:[];
  const simpsonSite=region==='ventoux'?locateTomSimpsonMemorial(data.origin,data.edges):null;
  const simpsonAxes=simpsonSite&&[Math.sin(simpsonSite.angle),Math.cos(simpsonSite.angle)];
  let simpsonModel=null;
  const summitSign=region==='ventoux'?locateVentouxSummitSign(data):null;
  const summitSignModel=region==='ventoux'?createVentouxSummitSign(THREE):null;
  const towerPromise=region!=='ventoux'?Promise.resolve(null):new GLTFLoader().loadAsync(landmarkModels.ventouxTdfTower.url)
    .then(g=>g.scene).catch(error=>{console.warn('Ventoux tower:',error);return null;});
  scene.background=new THREE.Color(0xb7d4e4);scene.fog=new THREE.FogExp2(0xb7d4e4,.000015);
  const sky=createVentouxSky(THREE,scene);
  const skyWind=new THREE.Vector2();
  let externalNight=0,externalCloudiness=1,externalHaze=null;
  const hemi=new THREE.HemisphereLight(0xe4edfa,0x858b81,2.2);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xfff0d7,10);sun.position.set(-500,800,400);scene.add(sun,sun.target);
  const sharedHeadlamp=sharedRenderer?createRideHeadlamp(THREE,scene):null;
  const sunVector=new THREE.Vector3(-500,800,400);
  const daylightWhite=new THREE.Color(0xffffff),daylightGround=new THREE.Color(0x9a9a91);
  if(sharedRenderer||region==='albula')scene.add(camera);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-110,right:110,top:110,bottom:-110,near:1,far:1800});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.10;sun.shadow.bias=-.0002;
  const surfaces=createSurfaceMaps(THREE);
  const imageLoader=new THREE.TextureLoader();
  function materialImage(name,color=false,repeat=1){
    const t=imageLoader.load(new URL('textures/'+name+'.jpg',base).href);
    if(color)t.colorSpace=THREE.SRGBColorSpace;
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);t.anisotropy=4;return t;
  }
  const photos={rock:materialImage('stadium_limestone_gravel_floor-diffuse',true),
    forest:materialImage('forrest_ground_01-diffuse',true),
    road:materialImage('asphalt_02-diffuse',true,3),roadNormal:materialImage('asphalt_02-normal',false,3),
    wall:materialImage('old_stone_wall_03-diffuse',true),wallNormal:materialImage('old_stone_wall_03-normal'),
    rockNormal:materialImage('stadium_limestone_gravel_floor-normal'),forestNormal:materialImage('forrest_ground_01-normal')};
  const roadMaterial=new THREE.MeshStandardMaterial({color:0xffffff,map:photos.road,normalMap:photos.roadNormal,
    normalScale:new THREE.Vector2(.24,.24),roughness:.93,side:THREE.DoubleSide});
  roadMaterial.onBeforeCompile=shader=>{
    shader.uniforms.uWear={value:surfaces.roadWear};
    shader.vertexShader='varying vec3 vRoadWorld; varying vec2 vRoadUv;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vRoadWorld=position;vRoadUv=uv;');
    shader.fragmentShader='uniform sampler2D uWear; varying vec3 vRoadWorld; varying vec2 vRoadUv;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 p=vRoadWorld.xz;
        float repair=texture2D(uWear,p/42.).r;
        float roadVariation=texture2D(uWear,mat2(.8,-.6,.6,.8)*p/9.+vec2(.17,.43)).r;
        float fissure=texture2D(uWear,p/8.).g;
        float edge=smoothstep(.31,.50,abs(vRoadUv.x-.51));
        float cracks=fissure*smoothstep(.53,.71,repair)*(.35+.65*edge);
        diffuseColor.rgb=mix(vec3(.22,.215,.205),diffuseColor.rgb,.64);
        diffuseColor.rgb*=mix(.88,1.12,repair)*mix(.94,1.06,roadVariation)*(1.-.20*cracks);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.19,1.12,.98),edge*.24);
      `);
  };
  const shoulderMaterial=new THREE.MeshStandardMaterial({color:0x9a8b6a,map:surfaces.terrain,roughness:1,side:THREE.DoubleSide});
  const pavingMaterial=new THREE.MeshStandardMaterial({color:0xb6a994,map:surfaces.paving,
    bumpMap:surfaces.paving,bumpScale:.035,roughness:1,side:THREE.DoubleSide});
  const terraceWood=new THREE.MeshStandardMaterial({color:0x72583d,roughness:1});
  const paintMaterial=new THREE.MeshStandardMaterial({color:0xd9d4bd,roughness:.95,side:THREE.DoubleSide});
  // Shared CC0 Vride ground cover. Keep the aerial image and the terrain
  // elevation intact while adding grass microrelief near the rider.
  const grassLoader=new THREE.TextureLoader();
  const bedrockPhoto=grassLoader.load(new URL('../rock_face_03_diff_1k.jpg',base).href);
  bedrockPhoto.colorSpace=THREE.SRGBColorSpace;bedrockPhoto.wrapS=bedrockPhoto.wrapT=THREE.RepeatWrapping;bedrockPhoto.anisotropy=4;
  const grassPhoto=grassLoader.load(new URL('../leafy_grass_diff_2k.jpg',base).href);
  const grassNormal=grassLoader.load(new URL('../leafy_grass_nor_gl_1k.jpg',base).href);
  grassPhoto.colorSpace=THREE.SRGBColorSpace;
  for(const t of [grassPhoto,grassNormal]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;}
  const terrainMaterial=new THREE.MeshStandardMaterial({vertexColors:true,map:surfaces.terrain,bumpMap:surfaces.terrain,bumpScale:.18,roughness:1,side:THREE.DoubleSide});
  const surfaceWeather=sharedRenderer?createSharedSceneSurfaceWeather():null;
  if(surfaceWeather){surfaceWeather.register(roadMaterial,"pavement");surfaceWeather.register(pavingMaterial,"pavement");surfaceWeather.register(shoulderMaterial,"ground");surfaceWeather.register(terrainMaterial,"ground");}
  const registerGroundMaterial=material=>surfaceWeather?.register(material,"ground",{baseMaterial:terrainMaterial});
  terrainMaterial.onBeforeCompile=shader=>{
    shader.uniforms.uLandDetail={value:surfaces.landDetail};
    shader.uniforms.uBedrockPhoto={value:bedrockPhoto};shader.uniforms.uGrassPhoto={value:grassPhoto};shader.uniforms.uGrassNormal={value:grassNormal};
    shader.uniforms.uRockSurface={value:surfaces.rockSurface};
    shader.uniforms.uRockPhoto={value:photos.rock};shader.uniforms.uForestPhoto={value:photos.forest};
    shader.uniforms.uRockNormal={value:photos.rockNormal};shader.uniforms.uForestNormal={value:photos.forestNormal};
    shader.vertexShader='attribute float terrainRock; attribute float terrainGrass; varying float vGrass; varying float vRock; varying vec3 vLandWorld; varying vec3 vLandNormal;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvRock=terrainRock; vGrass=terrainGrass; vLandWorld=position; vLandNormal=normal;');
    shader.fragmentShader='uniform sampler2D uBedrockPhoto; uniform sampler2D uGrassPhoto; uniform sampler2D uGrassNormal; varying float vGrass; uniform sampler2D uLandDetail; uniform sampler2D uRockSurface; uniform sampler2D uRockPhoto; uniform sampler2D uForestPhoto; uniform sampler2D uRockNormal; uniform sampler2D uForestNormal; varying float vRock; varying vec3 vLandWorld; varying vec3 vLandNormal;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 weights=pow(abs(normalize(vLandNormal)),vec3(4.0));
      weights/=max(dot(weights,vec3(1.0)),0.0001);
      vec3 p=vLandWorld/18.0;
      vec3 detail=texture2D(uLandDetail,p.yz).rgb*weights.x
        +texture2D(uLandDetail,p.xz).rgb*weights.y+texture2D(uLandDetail,p.xy).rgb*weights.z;
      vec3 broad=texture2D(uLandDetail,mat2(.8,-.6,.6,.8)*vLandWorld.xz/93.0+vec2(.31,.17)).rgb;
      float stoneShade=mix(.57,1.30,clamp(detail.r*.72+broad.r*.28,0.0,1.0));
      float coverShade=mix(.65,1.29,clamp(detail.g*.67+broad.g*.33,0.0,1.0));
      diffuseColor.rgb*=mix(coverShade,stoneShade,clamp(vRock,0.0,1.0));
      vec2 screeUv=vLandWorld.xz;
      vec3 scree=texture2D(uRockSurface,screeUv/4.6).rgb;
      vec3 screeWide=texture2D(uRockSurface,mat2(.8,-.6,.6,.8)*screeUv/17.3).rgb;
      float screeNear=(1.-smoothstep(80.,300.,length(cameraPosition-vLandWorld)))*smoothstep(.48,.92,vRock);
      diffuseColor.rgb*=mix(1.,mix(.57,1.35,scree.g)*mix(.82,1.18,screeWide.g),screeNear);
      float screeHeight=(scree.r*.055+screeWide.r*.075)*screeNear;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 nWeights=pow(abs(normalize(vLandNormal)),vec3(4.0));nWeights/=max(dot(nWeights,vec3(1.)),.0001);
      vec3 rockP=vLandWorld/1.65;
      vec3 rockPhoto=texture2D(uRockPhoto,rockP.yz).rgb*nWeights.x+
        texture2D(uRockPhoto,rockP.xz).rgb*nWeights.y+texture2D(uRockPhoto,rockP.xy).rgb*nWeights.z;
      float rockLuma=dot(rockPhoto,vec3(.299,.587,.114));
      rockPhoto=mix(rockPhoto,rockLuma*vec3(1.055,1.045,1.01),.78)*1.12;
      vec3 forestPhoto=texture2D(uForestPhoto,vLandWorld.xz/2.0).rgb;
      float closePhoto=1.-smoothstep(24.,150.,length(cameraPosition-vLandWorld));
      float stoneAmount=smoothstep(.35,.91,vRock)*closePhoto;
      diffuseColor.rgb=mix(diffuseColor.rgb,rockPhoto*vec3(.92,.93,.91),stoneAmount*.24);
      diffuseColor.rgb=mix(diffuseColor.rgb,forestPhoto*vec3(.82,.93,.70),(1.-vRock)*closePhoto*.40);
      // Preserve the irregular scree at all visible scales after blending the
      // aerial colour. Otherwise the photograph blend erases the ground relief.
      vec2 sp=vLandWorld.xz;
      float screeA=texture2D(uRockSurface,mat2(.91,-.41,.41,.91)*sp/4.6).g;
      float screeB=texture2D(uRockSurface,mat2(.54,.84,-.84,.54)*sp/19.7).g;
      float exposed=smoothstep(.35,.91,vRock)*(1.-smoothstep(100.,520.,length(cameraPosition-vLandWorld)));
      float patches=texture2D(uLandDetail,mat2(.8,-.6,.6,.8)*sp/47.).r;
      vec2 warped=sp+vec2(broad.r-.5,broad.g-.5)*8.;
      float strata=texture2D(uLandDetail,mat2(.91,-.41,.41,.91)*warped/vec2(12.,38.)).r;
      float veins=texture2D(uLandDetail,mat2(.72,.69,-.69,.72)*warped/vec2(5.,17.)).g;
      float chips=texture2D(uRockSurface,mat2(.91,-.41,.41,.91)*sp/1.1).g;
      diffuseColor.rgb*=mix(1.,mix(.77,1.25,screeA)*mix(.72,1.25,screeB)*
        mix(.69,1.24,patches)*mix(.66,1.23,strata)*mix(.85,1.13,veins)*mix(.88,1.12,chips),exposed);
      // Pale scree, weathered seams and warmer exposed beds vary over metres
      // and tens of metres. World coordinates keep the pattern continuous.
      float basin=texture2D(uLandDetail,mat2(.84,-.54,.54,.84)*sp/173.).r;
      float beds=texture2D(uLandDetail,vec2(sp.x*.13+sp.y*.09,
        vLandWorld.y*.27+sp.x*.033)+vec2(basin*.22,basin*.10)).g;
      float seams=texture2D(uLandDetail,mat2(.72,.69,-.69,.72)*sp/13.7+
        vec2(basin*.10)).r;
      float fissure=smoothstep(.31,.53,beds)*smoothstep(.24,.57,seams);
      float bedding=texture2D(uLandDetail,vec2(sp.x*.026+sp.y*.016,
        vLandWorld.y*.048+sp.x*.008)+vec2(basin*.12,seams*.035)).r;
      float groove=(1.-smoothstep(.025,.105,abs(bedding-.48)))*smoothstep(.32,.65,seams);
      diffuseColor.rgb*=mix(1.,mix(.76,1.17,bedding)*mix(1.,.71,groove),exposed*.86);
      vec3 mineral=mix(vec3(.78,.76,.70),vec3(1.13,1.10,1.04),
        clamp(basin*.45+fissure*.55,0.,1.));
      diffuseColor.rgb*=mix(vec3(1.),mineral,exposed*.86);
      float karstRelief=(beds*.12+seams*.055+fissure*.04+bedding*.27-groove*.075)*exposed;
      vec2 litterP=mat2(.91,-.41,.41,.91)*vLandWorld.xz;
      float litterA=dot(texture2D(uForestPhoto,litterP/.83).rgb,vec3(.299,.587,.114));
      float litterB=dot(texture2D(uForestPhoto,litterP.yx/3.7).rgb,vec3(.299,.587,.114));
      diffuseColor.rgb*=mix(1.,clamp(.65+litterA*1.65,.70,1.42)*
        clamp(.77+litterB*1.20,.78,1.25),(1.-vRock)*closePhoto);
      // Fractured limestone on steep exposed faces. Triplanar sampling keeps
      // the rock grain at the same scale on vertical and horizontal surfaces.
      vec3 bedP=vLandWorld/vec3(7.5,5.,7.5);
      float bedAmount=smoothstep(.70,.96,vRock)*
        (.20+.80*smoothstep(.035,.25,1.-abs(normalize(vLandNormal).y)))*
        (1.-smoothstep(80.,350.,length(cameraPosition-vLandWorld)));
      float bedRelief=0.;
      if(bedAmount>.001){
        vec3 bedPhoto=texture2D(uBedrockPhoto,bedP.yz).rgb*nWeights.x+
          texture2D(uBedrockPhoto,bedP.xz).rgb*nWeights.y+
          texture2D(uBedrockPhoto,bedP.xy).rgb*nWeights.z;
        float bedLuma=dot(bedPhoto,vec3(.299,.587,.114));
        vec3 chalkBed=mix(bedPhoto,bedLuma*vec3(1.13,1.12,1.07),.90)*1.20;
        diffuseColor.rgb=mix(diffuseColor.rgb,chalkBed,bedAmount*.47);
        bedRelief=bedLuma*bedAmount*.12;
      }
      vec2 mosaicP=mat2(.91,-.41,.41,.91)*vLandWorld.xz;
      float moisture=texture2D(uLandDetail,mosaicP/23.).g*.53+
        texture2D(uLandDetail,mosaicP.yx/71.+vec2(.23,.61)).r*.47;
      float litter=texture2D(uLandDetail,mosaicP/2.1).b;
      vec3 soilTint=mix(vec3(.82,.77,.66),vec3(.86,1.04,.78),smoothstep(.34,.66,moisture));
      diffuseColor.rgb*=mix(vec3(1.),soilTint*mix(.89,1.13,litter),
        (1.-vRock)*closePhoto*.72);
      float grassAmount=clamp(vGrass,0.,1.)*(1.-vRock)*closePhoto;
      vec2 grassUv=mat2(.91,-.41,.41,.91)*vLandWorld.xz;
      vec3 grassA=texture2D(uGrassPhoto,grassUv/2.8).rgb;
      vec3 grassB=texture2D(uGrassPhoto,mat2(.54,.84,-.84,.54)*grassUv/8.1).rgb;
      vec3 grassSurface=mix(grassA,grassB,.24)*vec3(.90,.92,.79);
      diffuseColor.rgb=mix(diffuseColor.rgb,grassSurface,grassAmount*.60);
      float grassRelief=dot(grassA,vec3(.299,.587,.114))*grassAmount*.065+moisture*(1.-vRock)*closePhoto*.07;
      float photoRelief=bedRelief+grassRelief+karstRelief+dot(rockPhoto,vec3(.333))*.009*stoneAmount+
        (dot(forestPhoto,vec3(.333))*.05+litterA*.075)*(1.-vRock)*closePhoto+
        (screeA*.045+screeB*.09+strata*.12+veins*.045+chips*.016)*exposed;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(screeHeight+photoRelief),dFdy(screeHeight+photoRelief)),faceDirection);
      if(closePhoto>.001){
        vec3 rx=texture2D(uRockNormal,rockP.yz).xyz*2.-1.;
        vec3 ry=texture2D(uRockNormal,rockP.xz).xyz*2.-1.;
        vec3 rz=texture2D(uRockNormal,rockP.xy).xyz*2.-1.;
        vec3 fn=texture2D(uForestNormal,vLandWorld.xz/2.).xyz*2.-1.;
        vec3 gn=texture2D(uGrassNormal,grassUv/2.8).xyz*2.-1.;
        vec3 delta=(vec3(0.,rx.x,rx.y)*nWeights.x+vec3(ry.x,0.,ry.y)*nWeights.y+
          vec3(rz.x,rz.y,0.)*nWeights.z)*stoneAmount+vec3(fn.x,0.,fn.y)*(1.-vRock)*closePhoto*.45;
        delta+=vec3(gn.x,0.,gn.y)*grassAmount*.42;
        delta=mat3(viewMatrix)*delta*.65;
        normal=normalize(normal+delta-normal*dot(normal,delta));
      }`);
  };
  const wallMaterials=[0xd4b487,0xbd9e82,0xd3a787,0xe4cba7].map(color=>{
    const material=new THREE.MeshStandardMaterial({color,map:surfaces.plaster,bumpMap:surfaces.plaster,bumpScale:.025,roughness:1});
    material.onBeforeCompile=shader=>{
      shader.uniforms.uPatina={value:surfaces.landDetail};
      shader.vertexShader='varying vec3 vFacadeWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vFacadeWorld=position;');
      shader.fragmentShader='uniform sampler2D uPatina; varying vec3 vFacadeWorld;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`#include <color_fragment>
        vec2 p=vec2(vFacadeWorld.x+vFacadeWorld.z,vFacadeWorld.y);
        float lime=texture2D(uPatina,p/3.3).g;
        float patches=texture2D(uPatina,mat2(.8,-.6,.6,.8)*p/24.).r;
        float runoff=texture2D(uPatina,vec2(p.x/2.1,p.y/17.)).g;
        diffuseColor.rgb*=mix(.85,1.10,lime)*mix(.79,1.16,patches)*mix(.94,1.03,runoff);`);
    };
    return material;
  });
  const stoneWall=new THREE.MeshStandardMaterial({color:0xd9cbb4,map:photos.wall,normalMap:photos.wallNormal,
    normalScale:new THREE.Vector2(.5,.5),roughness:1});
  stoneWall.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.42,.31),.42);');};
  wallMaterials.push(stoneWall);
  wallMaterials.push(new THREE.MeshStandardMaterial({color:0xa6a29a,map:surfaces.plaster,
    bumpMap:surfaces.plaster,bumpScale:.035,roughness:1}));
  const chaletTexture=region==='ventoux'?new THREE.TextureLoader().load(new URL('textures/chalet-reynard-front.jpg',base).href):null;
  if(chaletTexture){chaletTexture.colorSpace=THREE.SRGBColorSpace;chaletTexture.anisotropy=4;}
  const frenchArchitecture=createFrenchArchitecture(THREE,{chaletTexture});
  const roofMaterials=[0xa96347,0xb57554,0x91634f].map(color=>new THREE.MeshStandardMaterial({color,map:surfaces.roof,bumpMap:surfaces.roof,bumpScale:.065,roughness:.95,side:THREE.DoubleSide}));
  roofMaterials.push(new THREE.MeshStandardMaterial({color:0x858780,map:surfaces.plaster,
    roughness:.92,side:THREE.DoubleSide}));
  const windTime={value:0},windVector={value:new THREE.Vector2(0,1)},windStrength={value:.02};
  const treeMaterials=[0x476640,0x607a42,0x526c42].map(color=>{
    const mat=new THREE.MeshStandardMaterial({color,roughness:1});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.uWindTime=windTime;shader.uniforms.uWindVector=windVector;shader.uniforms.uWindStrength=windStrength;
      shader.uniforms.uLeafDetail={value:surfaces.landDetail};
      shader.vertexShader='uniform float uWindTime; uniform vec2 uWindVector; uniform float uWindStrength; varying vec3 vLeafWorld;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat gust=sin(uWindTime*1.7+instanceMatrix[3].x*.027+instanceMatrix[3].z*.019); transformed.xz += uWindVector*gust*uWindStrength*max(0.,position.y+.5); vLeafWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvLeafWorld=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif');
      shader.fragmentShader='uniform sampler2D uLeafDetail; varying vec3 vLeafWorld;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float leafA=texture2D(uLeafDetail,(vLeafWorld.xz+vLeafWorld.y*vec2(.71,.39))/3.2).g;
        float leafB=texture2D(uLeafDetail,(vLeafWorld.xy+vLeafWorld.z*vec2(.43,.81))/12.0).g;
        diffuseColor.rgb*=mix(.72,1.22,leafA*.58+leafB*.42);
      `);
    };return mat;
  });
  const spraysByKind=['broadleaf','pine'].map(kind=>{
    const map=new THREE.TextureLoader().load(new URL('../near-tree-'+kind+'-spray.png',import.meta.url).href);
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;return map;
  });
  const foliageMaterials=treeMaterials.map((mat,index)=>{
    const leaf=mat.clone();leaf.color.setHex(0xffffff);leaf.map=spraysByKind[index===1?1:0];leaf.alphaTest=.28;
    leaf.alphaToCoverage=true;leaf.side=THREE.DoubleSide;leaf.emissive.setHex(0x18210f);
    leaf.emissiveIntensity=.35;leaf.onBeforeCompile=mat.onBeforeCompile;return leaf;
  });
  const treeGeo=new THREE.IcosahedronGeometry(1,1),farCrownGeo=new THREE.IcosahedronGeometry(1,0),boxGeo=new THREE.BoxGeometry(1,1,1),
    pineGeo=new THREE.ConeGeometry(1,1,7,1),rockGeo=new THREE.DodecahedronGeometry(1,0),
    trunkGeo=new THREE.CylinderGeometry(.65,1,1,5),signGeo=new THREE.PlaneGeometry(1,1);
  // Mid-distance crowns remain one instance per tree. Near the rider the
  // existing detailed Vride tree library replaces the complete crown.
  function broadCrown(){
    const parts=[],core=new THREE.IcosahedronGeometry(1,0);
    core.scale(.70,.77,.70);parts.push(core);
    for(let i=0;i<4;i++){
      const a=i*2.39996,r=.43+hash(i,8)*.16,lobe=new THREE.IcosahedronGeometry(1,0);
      lobe.scale(.37+hash(i,4)*.13,.37+hash(i,5)*.24,.40+hash(i,6)*.12);
      lobe.translate(Math.cos(a)*r,(hash(i,9)-.40)*.88,Math.sin(a)*r);parts.push(lobe);
    }
    const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());return g;
  }
  function pineCrown(distant=false){
    // Flattened, rising sprays break up the outline of each whorl. The far
    // version retains the same irregular silhouette with fewer triangles.
    const p=[],indices=[];
    function point(x,y,z){p.push(x,y,z);return p.length/3-1;}
    const whorls=distant?4:5;
    for(let level=0;level<whorls;level++){
      const t=level/(whorls-1),y=-.43+t*.71,r=(1-t*.80),count=distant?5:6;
      for(let j=0;j<count;j++){
        const a=j*Math.PI*2/count+level*2.39996,dx=Math.cos(a),dz=Math.sin(a),
          len=r*(.84+hash(level+3,j+11)*.19),lift=.10+hash(j+4,level+9)*.055;
        const tip=point(dx*len,y+lift*.3,dz*len);
        const root=point(dx*len*.08,y+lift*.24,dz*len*.08);
        const mid=len*.57,w=len*(distant?.35:.32),h=.085*(1-t*.4);
        const ring=[point(dx*mid-dz*w,y+lift*.1,dz*mid+dx*w),
          point(dx*mid,y+lift*.1+h,dz*mid),
          point(dx*mid+dz*w,y+lift*.1,dz*mid-dx*w),
          point(dx*mid,y+lift*.1-h*.55,dz*mid)];
        for(let k=0;k<4;k++){
          const v=ring[k],n=ring[(k+1)%4];indices.push(root,v,n,tip,n,v);
        }
      }
    }
    const apex=point(0,.52,0),ring=[];
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ring.push(point(Math.cos(a)*.22,.28,Math.sin(a)*.22));}
    for(let i=0;i<5;i++)indices.push(apex,ring[i],ring[(i+1)%5]);
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setIndex(indices);g.computeVertexNormals();return g;
  }
  function foliageCrown(pine=false,cedar=false){
    // Intersecting, angled sprays give a broken silhouette. The close-range
    // layer replaces these with the existing volumetric Vride tree models.
    const p=[],uv=[],indices=[];
    function card(c,right,up){
      const start=p.length/3;
      for(const [a,b,u,v] of [[-1,-1,0,0],[1,-1,1,0],[-1,1,0,1],[1,1,1,1]]){
        p.push(c[0]+a*right[0]+b*up[0],c[1]+a*right[1]+b*up[1],c[2]+a*right[2]+b*up[2]);uv.push(u,v);
      }
      indices.push(start,start+1,start+2,start+2,start+1,start+3);
    }
    if(cedar){
      for(let level=0;level<5;level++)for(let j=0;j<4;j++){
        const t=level/4,a=j*Math.PI/2+level*2.39996,dx=Math.cos(a),dz=Math.sin(a);
        const len=(.89-.44*t)*(.86+.14*hash(j,level+9)),y=-.36+t*.72;
        const c=[dx*len*.60,y,dz*len*.60];
        card(c,[dx*len*.53,.018,dz*len*.53],[-dz*len*.35,.055,dx*len*.35]);
        card(c,[dx*len*.51,.012,dz*len*.51],[0,.065,0]);
      }
    }else if(pine){
      for(let level=0;level<5;level++)for(let j=0;j<5;j++){
        const t=level/4,a=j*Math.PI*2/5+level*2.39996,dx=Math.cos(a),dz=Math.sin(a),
          len=(1-.79*t)*(.85+.17*hash(j,level+9)),y=-.39+t*.70;
        const c=[dx*len*.48,y+.03,dz*len*.48];
        card(c,[dx*len*.57,.035,dz*len*.57],[-dz*len*.31,.11*(1-.5*t),dx*len*.31]);
        card(c,[dx*len*.57,.035,dz*len*.57],[0,.12*(1-.5*t),0]);
      }
    }else{
      for(let i=0;i<7;i++){
        const a=i*2.39996,r=i===6?0:.46+hash(i,6)*.15,
          c=[Math.cos(a)*r,(hash(i,8)-.44)*.81,Math.sin(a)*r];
        for(let j=0;j<3;j++){
          const b=a+j*Math.PI/3,dx=Math.cos(b),dz=Math.sin(b);
          card(c,[dx*.52,0,dz*.52],[-dz*.10,.43+hash(i,j)*.10,dx*.10]);
        }
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
  }
  const broadCrownGeo=broadCrown(),pineCrownGeo=pineCrown(),farPineGeo=pineCrown(true),
    broadFoliageGeo=foliageCrown(),pineFoliageGeo=foliageCrown(true),cedarFoliageGeo=foliageCrown(true,true);
  const gravelGeo=(()=>{
    // Low-cost fragments fill the scale between the terrain texture and
    // larger fractured rocks. Darker bases give contact shading at a distance.
    const g=new THREE.IcosahedronGeometry(1,0),p=g.attributes.position,c=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const r=.78+.30*landNoise(x*7+y*3,z*7-y*2);
      p.setXYZ(i,x*r,y*r*.80,z*r);
      const shade=.68+.32*clamp(y+.5,0,1);c.push(shade,shade,shade);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.computeVertexNormals();return g;
  })();
  const gravelMaterial=new THREE.MeshStandardMaterial({color:0xb8b5a8,vertexColors:true,roughness:1});
  const limestoneGeo=new THREE.IcosahedronGeometry(1,2);
  const lp=limestoneGeo.attributes.position;
  const fracturePlanes=[[.83,.24,.50,.78],[-.65,.42,.64,.76],[.21,.93,-.33,.75],
    [-.28,-.35,-.90,.83],[.67,-.49,-.55,.82]];
  for(let i=0;i<lp.count;i++){
    const x=lp.getX(i),y=lp.getY(i),z=lp.getZ(i);
    let r=.86+.18*landNoise(x*3+y*2,z*3-y)+.07*landNoise(x*9-y*3,z*9+y*4);
    for(const [a,b,c,d] of fracturePlanes){const dot=x*a+y*b+z*c;if(dot>0)r=Math.min(r,d/dot);}
    lp.setXYZ(i,x*r,y*r*(.84+.16*landNoise(x*5-z,y*5)),z*r);
  }
  limestoneGeo.computeVertexNormals();
  // Blend face and shared normals to retain the fractured limestone planes.
  const ln=limestoneGeo.attributes.normal,faceNormals=ln.array.slice(),sharedNormals=new Map();
  for(let i=0;i<lp.count;i++){
    const k=[lp.getX(i),lp.getY(i),lp.getZ(i)].map(v=>Math.round(v*100000)).join(',');
    if(!sharedNormals.has(k))sharedNormals.set(k,new THREE.Vector3());
    sharedNormals.get(k).add(new THREE.Vector3(ln.getX(i),ln.getY(i),ln.getZ(i)));
  }
  for(let i=0;i<lp.count;i++){
    const k=[lp.getX(i),lp.getY(i),lp.getZ(i)].map(v=>Math.round(v*100000)).join(',');
    const n=sharedNormals.get(k).clone().normalize().multiplyScalar(.28)
      .add(new THREE.Vector3().fromArray(faceNormals,i*3).multiplyScalar(.72)).normalize();ln.setXYZ(i,n.x,n.y,n.z);
  }
  const bark=new THREE.MeshStandardMaterial({color:0x69543e,roughness:1});
  const stone=new THREE.MeshStandardMaterial({color:0xbdb7a5,roughness:1});
  const limestone=new THREE.MeshStandardMaterial({color:0xd9d6cb,map:surfaces.plaster,
    bumpMap:surfaces.plaster,bumpScale:.12,roughness:1});
  limestone.onBeforeCompile=shader=>{
    shader.uniforms.uRockDetail={value:surfaces.landDetail};
    shader.vertexShader='varying vec3 vRockPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      #ifdef USE_INSTANCING
        vRockPosition=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        vRockPosition=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif`);
    shader.fragmentShader='uniform sampler2D uRockDetail; varying vec3 vRockPosition;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float grain=texture2D(uRockDetail,(vRockPosition.xz+vRockPosition.y*vec2(.7,.4))/1.8).r;
      float layer=texture2D(uRockDetail,(vRockPosition.xy+vRockPosition.z*.63)/5.2).r;
      diffuseColor.rgb*=mix(.72,1.22,grain)*mix(.86,1.12,layer);`);
  };
  installStoneDetailFade(gravelMaterial,6,16,'ventoux-gravel-fade');
  installStoneDetailFade(limestone,24,60,'ventoux-limestone-fade');
  const wallBlockGeo=(()=>{
    // Chipped, softly bevelled limestone blocks. Shared corners deform together.
    const g=new THREE.BoxGeometry(1,1,1,3,3,3),p=g.attributes.position;
    const v=new THREE.Vector3(),c=new THREE.Vector3(),d=new THREE.Vector3();
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);c.set(clamp(v.x,-.42,.42),clamp(v.y,-.42,.42),clamp(v.z,-.42,.42));
      d.copy(v).sub(c).normalize().multiplyScalar(.08);
      const chip=.94+.09*landNoise(v.x*8+v.y*3,v.z*8-v.y*3);
      v.copy(c).add(d).multiplyScalar(chip);p.setXYZ(i,v.x,v.y,v.z);
    }
    g.computeVertexNormals();return g;
  })();
  const wallBlockMaterial=new THREE.MeshStandardMaterial({color:0xffffff,map:surfaces.plaster,
    bumpMap:surfaces.plaster,bumpScale:.025,roughness:1});
  wallBlockMaterial.onBeforeCompile=shader=>{
    shader.uniforms.uLimestone={value:photos.rock};
    shader.vertexShader='varying vec3 vBlockWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vBlockWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
        vBlockWorld=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif`);
    shader.fragmentShader='uniform sampler2D uLimestone; varying vec3 vBlockWorld;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 st=(vBlockWorld.xz+vBlockWorld.y*vec2(.71,.91));
        float grain=dot(texture2D(uLimestone,st/.81).rgb,vec3(.299,.587,.114));
        float vein=dot(texture2D(uLimestone,mat2(.8,-.6,.6,.8)*st/3.2).rgb,vec3(.333));
        diffuseColor.rgb*=clamp(.69+grain*.78,.72,1.34)*clamp(.76+vein*.72,.80,1.25);
        float blockRelief=grain*.018+vein*.023;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(blockRelief),dFdy(blockRelief)),faceDirection);`);
  };
  const vine=new THREE.MeshStandardMaterial({color:0x627d40,roughness:1});
  const shutterMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9});
  const shutterPalette=[0x69897d,0x829c99,0x898d6d,0x6a827e,0x8c9990];
  const shutterDetailMat=new THREE.MeshStandardMaterial({color:0x506969,roughness:1});
  const glassMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.28,metalness:.12});
  glassMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float horizon=.035+.035*sin(reflected.x*19.+reflected.z*13.);
      vec3 reflection=mix(vec3(.045,.065,.037),vec3(.30,.39,.46),
        smoothstep(horizon-.08,horizon+.14,reflected.y));
      float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
      outgoingLight+=reflection*(.10+.35*fresnel);
      #include <opaque_fragment>`);
  };
  const glassPalette=[0x30444a,0x405458,0x384b4d,0x273940];
  const trimMat=new THREE.MeshStandardMaterial({color:0xc2aa8c,roughness:1});
  const doorMat=new THREE.MeshStandardMaterial({color:0x604735,roughness:.88});
  const postMat=new THREE.MeshStandardMaterial({color:0xe4ddc4,roughness:.9});
  const reflectorMat=new THREE.MeshStandardMaterial({color:0x39464a,roughness:.55});
  const railMat=new THREE.MeshStandardMaterial({color:0x929996,roughness:.55,metalness:.36,side:THREE.DoubleSide});
  const wallStone=new THREE.MeshStandardMaterial({color:0xe1d6c1,map:photos.wall,normalMap:photos.wallNormal,
    normalScale:new THREE.Vector2(.65,.65),roughness:1,side:THREE.DoubleSide});
  wallStone.onBeforeCompile=stoneWall.onBeforeCompile;
  const railGeo=(()=>{
    // Galvanised W beam, 1 m long before instancing.
    const section=[[-.16,0],[-.12,.045],[-.06,.07],[0,.015],[.06,.07],[.12,.045],[.16,0]],p=[],ix=[];
    for(let i=0;i<section.length-1;i++){
      const [a,b]=section[i],[c,d]=section[i+1],n=p.length/3;
      p.push(-.5,a,b,.5,a,b,-.5,c,d,.5,c,d);ix.push(n,n+1,n+2,n+2,n+1,n+3);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setIndex(ix);g.computeVertexNormals();return g;
  })();
  const tuftGeo=new THREE.BufferGeometry(),tuftPos=[];
  for(let i=0;i<9;i++){
    const a=i*2.39996,x=Math.cos(a)*.12,z=Math.sin(a)*.12,h=.23+hash(i,8)*.26;
    tuftPos.push(x-.023,0,z,x+.023,0,z,x*2.2,h,z*2.2);
  }
  tuftGeo.setAttribute('position',new THREE.Float32BufferAttribute(tuftPos,3));tuftGeo.computeVertexNormals();
  const tuftMat=new THREE.MeshStandardMaterial({color:0x81904d,roughness:1,side:THREE.DoubleSide});
  const contactGeo=new THREE.PlaneGeometry(2,2);contactGeo.rotateX(-Math.PI/2);
  const contactPixels=new Uint8Array(64*64*4);
  for(let j=0;j<64;j++)for(let i=0;i<64;i++){
    const x=(i-31.5)/31.5,z=(j-31.5)/31.5,r=Math.hypot(x,z);
    const k=(j*64+i)*4,alpha=Math.max(0,1-r)**1.65*(.82+.18*landNoise(i/5,j/5));
    contactPixels.set([255,255,255,Math.round(alpha*255)],k);
  }
  const contactMap=new THREE.DataTexture(contactPixels,64,64,THREE.RGBAFormat);
  contactMap.magFilter=contactMap.minFilter=THREE.LinearFilter;contactMap.needsUpdate=true;
  const contactMat=new THREE.MeshBasicMaterial({map:contactMap,color:0x303426,transparent:true,
    opacity:.40,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  // Reuse the CC0 plant renders already shipped with Vride. Intersecting,
  // curved sprays provide a fine verge silhouette between the 3-D trees.
  function vergeSpray(){
    const p=[],uv=[],ix=[];
    for(let k=0;k<3;k++){
      const a=k*Math.PI/3,dx=Math.cos(a),dz=Math.sin(a),start=p.length/3;
      for(let j=0;j<=2;j++)for(const side of [-1,1]){
        const t=j/2,bend=t*t*.055;
        p.push(dx*.55*side-dz*bend,.64*t,dz*.55*side+dx*bend);
        uv.push(side<0?.012:.988,.035+t*.56);
      }
      for(let j=0;j<2;j++){const i=start+j*2;ix.push(i,i+1,i+2,i+1,i+3,i+2);}
    }
    const g=new THREE.BufferGeometry();g.setIndex(ix);
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
  }
  const vergeGeo=vergeSpray();
  function vergeMaterial(file){
    const map=new THREE.TextureLoader().load(new URL('../'+file,import.meta.url).href);
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
    const m=new THREE.MeshStandardMaterial({map,alphaTest:.32,alphaToCoverage:true,side:THREE.DoubleSide,roughness:.98});
    m.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb=diffuseColor.rgb*vec3(2.0,2.4,1.55)+vec3(.012,.02,.004);')
        .replace('#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n normal=normalize(mix(normal,normalize(mat3(viewMatrix)*vec3(0.,1.,0.)),.62));');
    };
    if(region==='albula'&&file==='verge-grass.webp')bindNativeStandaloneGrassPhotoAlbedo(m);
    return m;
  }
  const vergeGrass=vergeMaterial('verge-grass.webp'),vergeScrub=vergeMaterial('verge-scrub.webp');
  const coverForms=Object.fromEntries(['fern','herbs','cushion','turf'].map(k=>[k,makeProvenceGroundcover(THREE,k)]));
  const coverMaterial=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1});
  coverMaterial.onBeforeCompile=shader=>{
    shader.uniforms.uWindTime=windTime;shader.uniforms.uWindVector=windVector;shader.uniforms.uWindStrength=windStrength;
    shader.vertexShader='uniform float uWindTime; uniform vec2 uWindVector; uniform float uWindStrength;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 direction=normalize(vec2(dot(instanceMatrix[0].xz,uWindVector),dot(instanceMatrix[2].xz,uWindVector)));
        float gust=sin(uWindTime*1.6+instanceMatrix[3].x*.13+instanceMatrix[3].z*.17);
        transformed.xz+=direction*gust*uWindStrength*pow(clamp(position.y*2.,0.,1.),2.)*.26;
      #endif`);
  }; 
  const signMaterials=new Map();
  let chaletBand=null;
  function chaletSign(){
    if(chaletBand)return chaletBand;
    const c=document.createElement('canvas');c.width=2048;c.height=64;const ctx=c.getContext('2d');
    ctx.fillStyle='#ded1ac';ctx.fillRect(0,0,2048,64);ctx.fillStyle='#4f3b2b';ctx.textBaseline='middle';
    ctx.font='bold 28px sans-serif';ctx.textAlign='left';ctx.fillText('HÔTEL RESTAURANT',40,33,580);
    ctx.font='italic 42px Georgia';ctx.textAlign='center';ctx.fillText('Le Chalet Reynard',1024,33,750);
    ctx.font='bold 28px sans-serif';ctx.textAlign='right';ctx.fillText('SNACK BAR',2008,33,360);
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    chaletBand=new THREE.MeshStandardMaterial({map,roughness:.95});return chaletBand;
  }
  function signMaterial(name,palette=hospitalityFrontagePalette()){
    const key=name+'|'+palette.id;if(signMaterials.has(key))return signMaterials.get(key);
    const c=document.createElement('canvas');c.width=512;c.height=100;const ctx=c.getContext('2d');
    ctx.fillStyle=palette.background;ctx.fillRect(0,0,512,100);ctx.strokeStyle=palette.border;ctx.lineWidth=5;ctx.strokeRect(5,5,502,90);
    ctx.fillStyle=palette.text;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 '+Math.min(49,740/Math.max(1,name.length))+'px Georgia';
    ctx.fillText(name,256,51,480);
    const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
    const material=new THREE.MeshStandardMaterial({map:texture,roughness:.85});signMaterials.set(key,material);return material;
  }
  const mastGeo=new THREE.CylinderGeometry(1,1,1,10);
  const mastRedMat=new THREE.MeshStandardMaterial({color:0xb84d3e,roughness:.8});
  const mastWhiteMat=new THREE.MeshStandardMaterial({color:0xe9e5d8,roughness:.8});
  const origin=data.origin,step=data.terrain.stepMeters,N=1000/step+1;
  const context=createTerrainContext(THREE,scene,contextBase,origin,terrainMaterial,data.terrain.tiles,{projection:region==="albula"?"EPSG:2056":"EPSG:2154",region,registerGroundMaterial});
  // The mapped terrace meets a gravel forecourt visible in the reference photo.
  // Its outer edge is an interpretation and fades into the surveyed ground.
  const terraceRing=data.features.find(f=>f.osmId==='83907060')?.ring;
  const forecourt=(()=>{
    if(!terraceRing||terraceRing.length<3)return null;
    const [a,b]=terraceRing,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    if(!len)return null;
    let area=0;for(let i=0;i<terraceRing.length;i++){
      const p=terraceRing[i],q=terraceRing[(i+1)%terraceRing.length];area+=p[0]*q[1]-q[0]*p[1];
    }
    const sign=area>0?1:-1;
    return {x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,nx:sign*dz/len,nz:-sign*dx/len,half:len/2};
  })();
  function inForecourt(x,z){
    if(region!=='ventoux')return false;
    if(simpsonSite&&Math.abs(x-simpsonSite.x)<13&&Math.abs(z-simpsonSite.z)<13){
      const dx=x-simpsonSite.x,dz=z-simpsonSite.z,[sin,cos]=simpsonAxes;
      const along=dx*sin+dz*cos,across=dx*cos-dz*sin;
      if(along>-1.5&&along<10.8&&Math.abs(across)<1.6)return true;
    }
    if(!forecourt)return false;
    const {x:cx,z:cz,nx,nz,half}=forecourt,dx=x-cx,dz=z-cz;
    const along=dx*nz-dz*nx,out=dx*nx+dz*nz;
    return Math.abs(along)<half+2&&out>-1&&out<16;
  }
  const orthoTiles=new Set((data.ortho?.tiles??[]).map(t=>t.id)),
    hdOrthoTiles=new Set(data.ortho?.hdTileIds||[]),orthoLoader=new THREE.TextureLoader(),tileImages=new Map();
  function tileMaterial(spec,geometry,stride,shade,x0,z0){
    if(!orthoTiles.has(spec.id)&&!shade)return terrainMaterial;
    const material=terrainMaterial.clone();registerGroundMaterial(material);
    const folder=stride===1&&hdOrthoTiles.has(spec.id)?'ortho-hd/':'ortho/';
    const imageUrl=tileImages.get(spec.id);
    const texture=orthoTiles.has(spec.id)?(imageUrl?
      orthoLoader.load(imageUrl,()=>{URL.revokeObjectURL(imageUrl);needsRender=true;},undefined,()=>URL.revokeObjectURL(imageUrl)):
      orthoLoader.load(new URL(folder+spec.id+'.webp',base).href)):null;
    tileImages.delete(spec.id);
    if(texture){
      texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
      material.userData.ventouxOwnedTexture=texture;
    }
    if(shade)material.userData.ventouxOwnedCanopy=shade;
    material.onBeforeCompile=shader=>{
      terrainMaterial.onBeforeCompile(shader);
      if(texture){
      shader.uniforms.uOrtho={value:texture};
      shader.uniforms.uForecourt={value:forecourt?new THREE.Vector4(forecourt.x,forecourt.z,forecourt.nx,forecourt.nz):new THREE.Vector4(1e8,1e8,0,1)};
      shader.uniforms.uForecourtHalf={value:forecourt?.half??0};
      shader.vertexShader='attribute vec2 orthoUv; varying vec2 vOrthoUv;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n vOrthoUv=orthoUv;');
      shader.fragmentShader='uniform sampler2D uOrtho; uniform vec4 uForecourt; uniform float uForecourtHalf; varying vec2 vOrthoUv;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`#include <color_fragment>
        float eyeDist=length(cameraPosition-vLandWorld);
          float photoWeight=${region==="albula"?"mix(.40,.90,smoothstep(4.0,55.0,eyeDist))":"mix(.25,.68,smoothstep(4.0,65.0,eyeDist))"}*
            (1.-.30*smoothstep(.35,.90,vRock));
        vec3 photo=texture2D(uOrtho,vOrthoUv).rgb;
        float grit=texture2D(uLandDetail,vLandWorld.xz/1.35).b;
        float small=texture2D(uLandDetail,mat2(.8,-.6,.6,.8)*vLandWorld.xz/5.7).r;
        diffuseColor.rgb=mix(diffuseColor.rgb,photo,photoWeight)*mix(.78,1.18,small)*mix(.85,1.14,grit);
        vec2 fd=vLandWorld.xz-uForecourt.xy,fn=uForecourt.zw;
        float across=dot(fd,vec2(fn.y,-fn.x)),outward=dot(fd,fn);
        float plaza=(1.-smoothstep(uForecourtHalf+1.,uForecourtHalf+3.,abs(across)))*
          smoothstep(-2.,-.8,outward)*(1.-smoothstep(14.,18.,outward));
          vec3 gravel=texture2D(uRockPhoto,vLandWorld.xz/2.1).rgb;
        float worn=texture2D(uLandDetail,vLandWorld.xz/11.).r;
        float dust=texture2D(uLandDetail,mat2(.8,-.6,.6,.8)*vLandWorld.xz/2.7).g;
          vec3 asphalt=texture2D(uLandDetail,mat2(.8,-.6,.6,.8)*vLandWorld.xz/1.1).rgb;
          gravel=mix(gravel*.60,vec3(.23,.22,.20),.77)*mix(.73,1.15,worn)*
            mix(.87,1.13,dust)*mix(.90,1.10,asphalt.b);
          diffuseColor.rgb=mix(diffuseColor.rgb,gravel,plaza*.94);`);
      }
      if(shade){
        shader.uniforms.uCanopyShade={value:shade};
        shader.uniforms.uCanopyOrigin={value:new THREE.Vector2(x0,z0)};
        shader.uniforms.uCanopySun={value:sunVector};
        shader.fragmentShader='uniform sampler2D uCanopyShade; uniform vec2 uCanopyOrigin; uniform vec3 uCanopySun;\n'+
          shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            vec2 cuv=(vLandWorld.xz-uCanopyOrigin)/1000.;
            vec2 ray=uCanopySun.xz/max(uCanopySun.y,length(uCanopySun)*.26);
            float shade3=texture2D(uCanopyShade,clamp(cuv+ray*.003,0.,1.)).r;
            float shade7=texture2D(uCanopyShade,clamp(cuv+ray*.007,0.,1.)).g;
            float shade13=texture2D(uCanopyShade,clamp(cuv+ray*.013,0.,1.)).b;
            float shade22=texture2D(uCanopyShade,clamp(cuv+ray*.022,0.,1.)).a;
            float edgeFade=smoothstep(0.,.012,cuv.x)*smoothstep(0.,.012,cuv.y)*
              (1.-smoothstep(.988,1.,cuv.x))*(1.-smoothstep(.988,1.,cuv.y));
            float sunFactor=smoothstep(.04,.30,uCanopySun.y/max(length(uCanopySun),.001));
            float nearShade=(1.-smoothstep(95.,230.,length(cameraPosition-vLandWorld)))*edgeFade;
            float leafShade=max(max(shade3,shade7),max(shade13,shade22));
            diffuseColor.rgb*=1.-nearShade*(.28*leafShade*sunFactor+.10*texture2D(uCanopyShade,clamp(cuv,0.,1.)).r);
          `);
      }
    };
    material.customProgramCacheKey=()=> 'ventoux-ortho-canopy-v3-'+region+'-'+Number(!!texture)+'-'+Number(!!shade);
    return material;
  }
  const tileIndex=new Map(data.terrain.tiles.map(t=>[t.id,t])),loaded=new Map(),pending=new Set();
  const canopyTiles=new Map((data.canopy?.tiles||[]).map(t=>[t.id,t]));
  let wanted=new Set(),detailWanted=new Map(),queue=[];
  const features=data.features.map(f=>{
    const landmark=region==="ventoux"?VENTOUX_LANDMARKS[f.osmId]:null;
    const tags=landmark?{...f.tags,name:landmark.name,...(landmark.style==='restaurant'?{amenity:'restaurant'}:{})}:f.tags;
    return {...f,tags,box:bounds(f.ring)};
  });
  const mappedHospitality=mappedHospitalityFrontages(features,data.pois);
  const buildingGrid=new Map(),buildingCell=32,buildingKey=(x,z)=>Math.floor(x/buildingCell)+','+Math.floor(z/buildingCell);
  for(const f of features.filter(f=>f.kind==='building')){
    for(let i=Math.floor((f.box[0]-12)/buildingCell);i<=Math.floor((f.box[2]+12)/buildingCell);i++)
      for(let j=Math.floor((f.box[1]-12)/buildingCell);j<=Math.floor((f.box[3]+12)/buildingCell);j++){
        const k=i+','+j;if(!buildingGrid.has(k))buildingGrid.set(k,[]);buildingGrid.get(k).push(f);
      }
  }
  function nearBuilding(x,z,padding=3){
    for(const f of buildingGrid.get(buildingKey(x,z))||[]){
      if(inFeature(x,z,f))return true;
      for(let i=1;i<f.ring.length;i++){
        const a=f.ring[i-1],b=f.ring[i],dx=b[0]-a[0],dz=b[1]-a[1];
        const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);
        if(Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<padding)return true;
      }
    }return false;
  }
  function buildingDistance(x,z){
    let best=12;
    for(const f of buildingGrid.get(buildingKey(x,z))||[]){
      if(inFeature(x,z,f))return 0;
      for(let i=1;i<f.ring.length;i++){
        const a=f.ring[i-1],b=f.ring[i],dx=b[0]-a[0],dz=b[1]-a[1];
        const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);
        best=Math.min(best,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
      }
    }return best;
  }
  const roadGrid=new Map(),cell=32,key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  for(const e of data.edges)for(let i=1;i<e.points.length;i++){
    const a=e.points[i-1],b=e.points[i],h0=e.elevationProfile[i-1]?.[1],h1=e.elevationProfile[i]?.[1];
    const seg={a,b,h0,h1,edgeId:e.id};
    for(let x=Math.floor((Math.min(a[0],b[0])-42)/cell);x<=Math.floor((Math.max(a[0],b[0])+42)/cell);x++)
      for(let z=Math.floor((Math.min(a[1],b[1])-42)/cell);z<=Math.floor((Math.max(a[1],b[1])+42)/cell);z++){
        const k=x+','+z;if(!roadGrid.has(k))roadGrid.set(k,[]);roadGrid.get(k).push(seg);
      }
  }
  const junctions=mappedJunctions(data.edges),junctionGrid=new Map();
  for(const j of junctions)for(let x=Math.floor((j.x-15)/cell);x<=Math.floor((j.x+15)/cell);x++)
    for(let z=Math.floor((j.z-15)/cell);z<=Math.floor((j.z+15)/cell);z++){
      const k=x+','+z;if(!junctionGrid.has(k))junctionGrid.set(k,[]);junctionGrid.get(k).push(j);
    }
  function roadGroundWeight(x,z,d){
    let w=roadCutWeight(d);
    for(const j of junctionGrid.get(key(x,z))||[])w=Math.max(w,junctionCut(j,x,z));
    return w;
  }
  // The train sees the same close vegetation as the cyclist. Underground
  // sections leave surface vegetation in place.
  const railGrid=new Map();
  if(region==='albula')for(const section of data.rail||[]){
    if(section.tunnel)continue;
    for(let i=1;i<section.points.length;i++){
      const a=section.points[i-1],b=section.points[i],seg={a,b};
      for(let x=Math.floor((Math.min(a[0],b[0])-85)/cell);x<=Math.floor((Math.max(a[0],b[0])+85)/cell);x++)
        for(let z=Math.floor((Math.min(a[1],b[1])-85)/cell);z<=Math.floor((Math.max(a[1],b[1])+85)/cell);z++){
          const k=x+','+z;if(!railGrid.has(k))railGrid.set(k,[]);railGrid.get(k).push(seg);
        }
    }
  }
  function railDistance(x,z){
    let best=Infinity;
    for(const {a,b} of railGrid.get(key(x,z))||[]){
      const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);
      best=Math.min(best,(x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2);
    }
    return Math.sqrt(best);
  }
  const railEarthworks=region==='albula'?createRailEarthworks(data.rail):null;
  const viewDistance=(x,z)=>region==='albula'?Math.min(nearest(x,z).distance,railDistance(x,z)):nearest(x,z).distance;
  function nearest(x,z){
    let best=Infinity,height=0,closestX=0,closestZ=0,edgeId=null;
    for(const s of roadGrid.get(key(x,z))||[]){
      const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],t=clamp(((x-s.a[0])*dx+(z-s.a[1])*dz)/(dx*dx+dz*dz||1),0,1);
      const d=(x-s.a[0]-t*dx)**2+(z-s.a[1]-t*dz)**2;
      if(d<best){best=d;height=s.h0+(s.h1-s.h0)*t;closestX=s.a[0]+t*dx;closestZ=s.a[1]+t*dz;edgeId=s.edgeId;}
    }return {distance:Math.sqrt(best),height,x:closestX,z:closestZ,edgeId};
  }
  function otherRoadInfo(x,z,edgeId){
    let best=Infinity,height=0;
    for(const s of roadGrid.get(key(x,z))||[]){
      if(s.edgeId===edgeId)continue;
      const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],t=clamp(((x-s.a[0])*dx+(z-s.a[1])*dz)/(dx*dx+dz*dz||1),0,1),
        d=(x-s.a[0]-t*dx)**2+(z-s.a[1]-t*dz)**2;
      if(d<best){best=d;height=s.h0+(s.h1-s.h0)*t;}
    }return {distance:Math.sqrt(best),height};
  }
  function otherRoadDistance(x,z,edgeId){return otherRoadInfo(x,z,edgeId).distance;}
  function tileAt(x,z){
    const east=origin[0]+x,north=origin[1]-z;
    return loaded.get(String(Math.floor(east/1000)).padStart(4,'0')+'_'+String(Math.floor(north/1000)+1).padStart(4,'0'));
  }
  function ground(x,z){
    const tile=tileAt(x,z);if(!tile)return null;
    if(region==='albula')return tile.heightAt(x,z);
    const {step,N}=tile;
    const [x0,, ,y1]=tile.spec.bounds,ix=clamp((origin[0]+x-x0)/step,0,N-1),iz=clamp((y1-(origin[1]-z))/step,0,N-1);
    const i=Math.min(N-2,Math.floor(ix)),j=Math.min(N-2,Math.floor(iz)),u=ix-i,v=iz-j,a=j*N+i,arr=tile.heights;
    return (arr[a]*(1-u)*(1-v)+arr[a+1]*u*(1-v)+arr[a+N]*(1-u)*v+arr[a+N+1]*u*v)/10;
  }
  const paintPositions=[],paintIndices=[],postPositions=[];
  function addRoad(edge){
    const curve=region==='albula'?null:createVentouxRoadCurve(THREE,edge);
    const length=edge.lengthMeters,n=Math.max(2,Math.ceil(length/1.5));
    const vertices=[],uv=[],indices=[],shoulder=[],suv=[],si=[];
    function at(t){
      if(region==='albula'){
        const d=clamp(t,0,1)*length,p=pointAt(edge,d),a=pointAt(edge,Math.max(0,d-3)),b=pointAt(edge,Math.min(length,d+3));
        const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
        return {x:p[0],z:p[1],nx:-dz/l,nz:dx/l,y:profileHeight(edge.elevationProfile,d)};
      }
      const p=curve.getPointAt(clamp(t,0,1)),v=curve.getTangentAt(clamp(t,0,1));
      return {x:p.x,z:p.z,nx:-v.z,nz:v.x,y:profileHeight(edge.elevationProfile,t*length)};
    }
    for(let i=0;i<=n;i++){
      const t=i/n,p=at(t);
      for(const side of [-1,1]){
        vertices.push(p.x+p.nx*3.1*side,p.y+.22,p.z+p.nz*3.1*side);
        uv.push(side<0?0:6.2/6,t*length/6);
      }
      // At a fork the neighbouring carriageway owns the surface. Sink the
      // verge smoothly under it, including where the profiles differ in height.
      const nearJunction=otherRoadDistance(p.x,p.z,edge.id)<10;
      for(const side of [-1,1])for(const w of [3.1,3.8]){
        const x=p.x+p.nx*w*side,z=p.z+p.nz*w*side;
        let y=p.y+(w===3.1?.18:-.14);
        if(nearJunction){
          const other=otherRoadInfo(x,z,edge.id),q=clamp((other.distance-3.1)/2.4,0,1),blend=1-q*q*(3-2*q);
          if(Number.isFinite(other.distance))y+=Math.min(0,other.height-.30-y)*blend;
        }
        shoulder.push(x,y,z);suv.push(w/3,t*length/3);
      }
      if(i){
        const k=i*2;indices.push(k-2,k-1,k,k-1,k+1,k);
        const j=i*4;si.push(j-4,j-3,j,j-3,j+1,j,j-2,j-1,j+2,j-1,j+3,j+2);
      }
    }
    function mesh(pos,tex,ind,material,name){
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));g.setIndex(ind);g.computeVertexNormals();
      const m=new THREE.Mesh(g,material);m.name=name;m.receiveShadow=true;scene.add(m);
    }
    // Give the existing exact static triangle-probe accelerator an explicit
    // source ribbon identity. No geometry, material or road clearance changes.
    mesh(vertices,uv,indices,roadMaterial,'Native surveyed road ribbon');mesh(shoulder,suv,si,shoulderMaterial,'Native surveyed shoulder ribbon');
    // Rounded pavement ends descend below the shoulder before another road.
    for(const side of [-1,1]){
      const strip=makePavementStrip(at,length,side,(p,side)=>{
        const building=buildingDistance(p.x+p.nx*side*5,p.z+p.nz*side*5);
        if(building>=8)return {building,clearance:Infinity};
        const clearance=Math.min(...[3.4,4.4,5.2].map(w=>
          otherRoadDistance(p.x+p.nx*side*w,p.z+p.nz*side*w,edge.id)));
        return {building,clearance};
      });
      if(strip.indices.length)mesh(strip.positions,strip.uv,strip.indices,pavingMaterial,'Native surveyed pavement strip');
    }
    function mark(from,to,offset,width){
      const count=Math.max(1,Math.ceil((to-from)/2)),first=paintPositions.length/3;let clearBefore=false;
      for(let j=0;j<=count;j++){
        const p=at((from+(to-from)*j/count)/length);
        for(const d of [offset-width/2,offset+width/2])
          paintPositions.push(p.x+p.nx*d,p.y+.253,p.z+p.nz*d);
        const clear=otherRoadDistance(p.x+p.nx*offset,p.z+p.nz*offset,edge.id)>4.4;
        if(j&&clear&&clearBefore){const k=first+j*2;paintIndices.push(k-2,k-1,k,k-1,k+1,k);}
        clearBefore=clear;
      }
    }
    for(let d=12;d+3<length-12;d+=12)mark(d,d+3,0,.105);
    if(length>100)for(const side of [-1,1])mark(12,length-12,side*2.83,.085);
    for(let d=35;d<length-20;d+=55){
      const p=at(d/length);if(p.y<600)continue;
      for(const side of [-1,1]){
        const x=p.x+p.nx*4.05*side,z=p.z+p.nz*4.05*side;
        if(!nearBuilding(x,z,2))postPositions.push([x,p.y-.15,z,Math.atan2(p.nx*side,p.nz*side)]);
      }
    }
  }
  for(const e of data.edges)addRoad(e);
  // The mapped arms share a continuous paved surface with rounded corners.
  // A low verge returns the fillet to the graded ground.
  const junctionMaterial=roadMaterial.clone();surfaceWeather?.register(junctionMaterial,"pavement",{baseMaterial:roadMaterial});
  junctionMaterial.onBeforeCompile=shader=>{
    roadMaterial.onBeforeCompile(shader);
    shader.fragmentShader=shader.fragmentShader.replace('float edge=smoothstep(.31,.50,abs(vRoadUv.x-.51));','float edge=0.;');
  };
  function junctionMesh(p,uv,indices,material,name){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    const m=new THREE.Mesh(g,material);m.name=name;m.receiveShadow=true;scene.add(m);
  }
  for(const j of junctions){
    const p=junctionSurface(j);junctionMesh(p.positions,p.uv,p.indices,junctionMaterial,'Native surveyed junction pavement');
    junctionMesh(p.vergePositions,p.vergeUv,p.vergeIndices,shoulderMaterial,'Native surveyed junction verge');
  }
  const paintGeometry=new THREE.BufferGeometry();
  paintGeometry.setAttribute('position',new THREE.Float32BufferAttribute(paintPositions,3));
  paintGeometry.setIndex(paintIndices);paintGeometry.computeVertexNormals();
  const markings=new THREE.Mesh(paintGeometry,paintMaterial);markings.name='Native surveyed road markings';scene.add(markings);
  function placedBoxes(list,material,size,offset=0){
    if(!list.length)return;
    const mesh=new THREE.InstancedMesh(boxGeo,material,list.length),o=new THREE.Object3D();
    list.forEach(([x,y,z,angle],i)=>{
      o.position.set(x,y+offset,z);o.rotation.y=angle;o.scale.set(...size);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
    });scene.add(mesh);
  }
  placedBoxes(postPositions,postMat,[.14,1.05,.14],.50);
  placedBoxes(postPositions,reflectorMat,[.15,.22,.15],.85);
  const colour=new THREE.Color(),soil=new THREE.Color(0x899160),grass=new THREE.Color(0x72874f),
    forest=new THREE.Color(0x4f6941),rock=new THREE.Color(0xbab8ae);
  function overlaps(b,x0,z0,x1,z1){return b[0]<=x1&&b[2]>=x0&&b[1]<=z1&&b[3]>=z0;}
  // One measured off-road pair, validated together before either tile can
  // retessellate. Both consume a fixed source boundary even when the neighbour
  // is not resident. No late geometry/reservation/prop mutation.
  let summitEdgeVerification=null;
  function summitEdgeSourceClear(scope){
    if(region!=='albula'||origin[0]!==2780000||origin[1]!==1167000||!tileProvider)return false;
    for(let dz=0;dz<=1000;dz+=5)for(let dx=-20;dx<=20;dx+=5){
      const x=scope.x+dx,z=scope.z+dz,nr=nearest(x,z);
      if(nr.distance<35||roadGroundWeight(x,z,nr.distance)!==0||railDistance(x,z)<35||railEarthworks?.coversCell(x,z,20))return false;
    }
    return true;
  }
  async function summitEdgeFor(spec,buf,stride,gridStep){
    if(region!=='albula'||!albulaSummitEdgeSide(spec.id))return null;
    const expected=spec.id===ALBULA_SUMMIT_EDGE.west?[2782000,1162000,2783000,1163000]:[2783000,1162000,2784000,1163000];
    if(spec.bounds.length!==4||!expected.every((v,i)=>spec.bounds[i]===v))return null;
    summitEdgeVerification??=verifyAlbulaSummitEdge(async id=>(await tileProvider(id)).height,{clear:summitEdgeSourceClear});
    return albulaSummitEdgeForTile(await summitEdgeVerification,spec.id,buf,{stride,gridStep});
  }
  function buildTile(spec,heights,stride=1,gridStep=step,canopy=null,nativeEdge=null){
    const step=gridStep,N=1000/step+1;
    const group=new THREE.Group(),[east,,east1,north1]=spec.bounds;
    const architecture=frenchArchitecture(group);
    const x0=east-origin[0],z0=origin[1]-north1,x1=east1-origin[0],z1=z0+1000;
    const local=features.filter(f=>overlaps(f.box,x0,z0,x1,z1)),land=local.filter(f=>f.kind!=='building');
    const habitatGrid=new Map(),habitatCell=100,habitatKey=(x,z)=>Math.floor(x/habitatCell)+','+Math.floor(z/habitatCell);
    for(const f of land){
      for(let i=Math.floor(Math.max(x0,f.box[0])/habitatCell);i<=Math.floor(Math.min(x1,f.box[2])/habitatCell);i++)
        for(let j=Math.floor(Math.max(z0,f.box[1])/habitatCell);j<=Math.floor(Math.min(z1,f.box[3])/habitatCell);j++){
          const k=i+','+j;if(!habitatGrid.has(k))habitatGrid.set(k,[]);habitatGrid.get(k).push(f);
        }
    }
    function habitatAt(x,z){
      return (habitatGrid.get(habitatKey(x,z))||[]).find(f=>x>=f.box[0]&&x<=f.box[2]&&z>=f.box[1]&&z<=f.box[3]&&inFeature(x,z,f));
    }
    const shadeSize=512,shadePixels=stride===1&&canopy&&canopy.validFraction>=.98?
      new Uint8Array(shadeSize*shadeSize*4):null;
    const shadeTexture=shadePixels?new THREE.DataTexture(shadePixels,shadeSize,shadeSize,THREE.RGBAFormat):null;
    if(shadeTexture){shadeTexture.magFilter=shadeTexture.minFilter=THREE.LinearFilter;shadeTexture.needsUpdate=true;}
    const M=(N-1)/stride+1,pos=new Float32Array(M*M*3),colors=new Float32Array(M*M*3),
      rockWeights=new Float32Array(M*M),grassWeights=new Float32Array(M*M),idx=[];
    const patchCells=[],patchMask=railEarthworks?new Uint8Array((M-1)*(M-1)):null,visibleIdx=railEarthworks?[]:null;
    for(let j=0;j<M;j++)for(let i=0;i<M;i++){
      const k=j*M+i,x=x0+i*step*stride,z=z0+j*step*stride,raw=heights[j*stride*N+i*stride]/10,nr=nearest(x,z);
      const s=roadGroundWeight(x,z,nr.distance);
      const habitat=habitatAt(x,z)?.kind;
      pos.set([x,raw+(nr.height-.18-raw)*s+
        (region==="ventoux"?karstReliefAt(x,z,raw,nr.distance,habitat):0),z],k*3);
      const ii=i*stride,jj=j*stride,il=Math.max(0,ii-stride),ir=Math.min(N-1,ii+stride),
        jt=Math.max(0,jj-stride),jb=Math.min(N-1,jj+stride);
      const dx=(heights[jj*N+ir]-heights[jj*N+il])/10/((ir-il)*step||1),
        dz=(heights[jb*N+ii]-heights[jt*N+ii])/10/((jb-jt)*step||1);
      const appearance=terrainAppearance(x,z,raw,Math.hypot(dx,dz),habitat,region);
      colour.copy(habitat==='forest'||habitat==='wood'?forest:
        ['vineyard','orchard','meadow','scrub'].includes(habitat)?grass:soil);
      colour.lerp(rock,appearance.rock).multiplyScalar(appearance.brightness);
      grassWeights[k]=habitat==='forest'||habitat==='wood'?.16:
        ['meadow','scrub','orchard'].includes(habitat)?.92:habitat==='vineyard'?.64:.52;
      rockWeights[k]=appearance.rock;colors.set([colour.r,colour.g,colour.b],k*3);
      if(i<M-1&&j<M-1){
        const tri=[k,k+M,k+1,k+1,k+M,k+M+1];idx.push(...tri);
        const spacing=step*stride;
        if(railEarthworks?.coversCell(x+spacing/2,z+spacing/2,spacing)){
          patchCells.push([i,j]);patchMask[j*(M-1)+i]=1;
        }else if(visibleIdx)visibleIdx.push(...tri);
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    g.setAttribute('terrainRock',new THREE.BufferAttribute(rockWeights,1));
    g.setAttribute('terrainGrass',new THREE.BufferAttribute(grassWeights,1));g.setIndex(idx);g.computeVertexNormals();
    if(patchCells.length)g.setIndex(visibleIdx);
    const seam=nativeEdge?retessellateNativeVerticalEdge({...nativeEdge,stride,gridStep:step,M,positions:pos,colors,rock:rockWeights,grass:grassWeights,visibleIndices:patchCells.length?visibleIdx:idx,patchMask,x0,z0}):null;
    if(seam){
      const originalNormals=g.attributes.normal.array.slice(),touched=new Set(seam.faces.flat(2));
      g.setAttribute('position',new THREE.BufferAttribute(seam.positions,3));
      g.setAttribute('color',new THREE.BufferAttribute(seam.colors,3));
      g.setAttribute('terrainRock',new THREE.BufferAttribute(seam.rock,1));
      g.setAttribute('terrainGrass',new THREE.BufferAttribute(seam.grass,1));g.setIndex(seam.indices);g.deleteAttribute('normal');g.computeVertexNormals();
      const n=g.attributes.normal;
      for(let i=0;i<M*M;i++)if(!touched.has(i))n.setXYZ(i,originalNormals[i*3],originalNormals[i*3+1],originalNormals[i*3+2]);
      // The exact same source-derived normal is used on both border vertices,
      // independent of adjacent tile residency or the current LOD stride.
      seam.edgeIndices.forEach((id,j)=>n.setXYZ(id,seam.edgeNormals[j*3],seam.edgeNormals[j*3+1],seam.edgeNormals[j*3+2]));n.needsUpdate=true;
    }
    const roadSupport=region==='albula'&&!seam?retessellateAlbulaRoadSupport({tileId:spec.id,origin,stride,gridStep:step,M,heights,positions:pos,colors,rockWeights,grassWeights,visibleIndices:patchCells.length?visibleIdx:idx,railMask:patchMask,nearest,roadGroundWeight,railEarthworks,x0,z0}):null;
    if(roadSupport){
      const originalNormals=g.attributes.normal.array.slice();
      g.setAttribute('position',new THREE.BufferAttribute(roadSupport.positions,3));
      g.setAttribute('color',new THREE.BufferAttribute(roadSupport.colors,3));
      g.setAttribute('terrainRock',new THREE.BufferAttribute(roadSupport.rock,1));
      g.setAttribute('terrainGrass',new THREE.BufferAttribute(roadSupport.grass,1));
      g.setIndex(roadSupport.indices);g.deleteAttribute('normal');g.computeVertexNormals();
      const n=g.attributes.normal;
      for(let k=0;k<M*M;k++)n.setXYZ(k,originalNormals[k*3],originalNormals[k*3+1],originalNormals[k*3+2]);
      const normal=new THREE.Vector3();
      for(const {id,i,j,fx,fz} of roadSupport.borderVertices){
        const a=j*M+i,at=c=>triangleHeight(originalNormals[a*3+c],originalNormals[(a+1)*3+c],originalNormals[(a+M)*3+c],originalNormals[(a+M+1)*3+c],fx,fz);
        normal.set(at(0),at(1),at(2)).normalize();n.setXYZ(id,normal.x,normal.y,normal.z);
      }
      n.needsUpdate=true;
    }
    surfaceUV(THREE,g,'ground',32);
    if(orthoTiles.has(spec.id)){
      const uv=new Float32Array(g.attributes.position.count*2);
      if(seam||roadSupport){const a=g.attributes.position;for(let i=0;i<a.count;i++){uv[i*2]=(a.getX(i)-x0)/1000;uv[i*2+1]=1-(a.getZ(i)-z0)/1000;}}
      else for(let j=0;j<M;j++)for(let i=0;i<M;i++){const k=(j*M+i)*2;uv[k]=i/(M-1);uv[k+1]=1-j/(M-1);}
      g.setAttribute('orthoUv',new THREE.BufferAttribute(uv,2));
    }
    const groundMesh=new THREE.Mesh(g,tileMaterial(spec,g,stride,shadeTexture,x0,z0));groundMesh.receiveShadow=true;groundMesh.userData.placementGround=true;group.add(groundMesh);
    const railPatch=railEarthworks?createRailTerrainPatch({earthworks:railEarthworks,positions:pos,colors,
      rockWeights,grassWeights,M,x0,z0,spacing:step*stride,cells:patchCells}):null;
    if(railPatch){
      const pg=new THREE.BufferGeometry();
      pg.setAttribute('position',new THREE.Float32BufferAttribute(railPatch.positions,3));
      pg.setAttribute('color',new THREE.Float32BufferAttribute(railPatch.colors,3));
      pg.setAttribute('terrainRock',new THREE.Float32BufferAttribute(railPatch.rockWeights,1));
      pg.setAttribute('terrainGrass',new THREE.Float32BufferAttribute(railPatch.grassWeights,1));
      pg.setIndex(railPatch.indices);pg.computeVertexNormals();surfaceUV(THREE,pg,'ground',32);
      if(orthoTiles.has(spec.id)){
        const uv=[],a=pg.getAttribute('position');
        for(let i=0;i<a.count;i++)uv.push((a.getX(i)-x0)/1000,1-(a.getZ(i)-z0)/1000);
        pg.setAttribute('orthoUv',new THREE.Float32BufferAttribute(uv,2));
      }
      const mesh=new THREE.Mesh(pg,groundMesh.material);
      mesh.userData.ventouxBorrowedMaterial=true;mesh.userData.placementGround=true;mesh.receiveShadow=true;group.add(mesh);
    }
    // Exposed tile edges are joined to the context with a sloping transition.
    const transitionSides=[
      {dx:-1,dy:0,out:[-1,0],indices:Array.from({length:M},(_,j)=>j*M)},
      {dx:1,dy:0,out:[1,0],indices:Array.from({length:M},(_,j)=>j*M+M-1)},
      {dx:0,dy:1,out:[0,-1],indices:Array.from({length:M},(_,i)=>i)},
      {dx:0,dy:-1,out:[0,1],indices:Array.from({length:M},(_,i)=>(M-1)*M+i)}
    ];
    if(seam)transitionSides[seam.side==='west'?0:1].indices=seam.edgeIndices;
    if(roadSupport)transitionSides[roadSupport.side==='west'?0:1].indices=roadSupport.edgeIndices;
    // Building footprints follow OSM. Heights without height/levels tags are estimates.
    const windows=[],frames=[],shutters=[],slats=[],verticalBars=[],horizontalBars=[],sills=[],doors=[],
      balconySlabs=[],balconyRails=[],balconyBars=[],downpipes=[],lintels=[],shopFrames=[],shopGlass=[],
      chimneys=[],chimneyCaps=[],eaves=[],mastRed=[],mastWhite=[],walls=wallMaterials.map(()=>[]),roofs=roofMaterials.map(()=>[]);
    const awningLight=[],awningDark=[],cafeSets=[],terraceTables=[],placementPaths=[],
      pathPositions=[],pathUV=[],pathIndices=[],gravel=[];
    function pavedStrip(a,b,width,purpose='access',terraceId=null){
      const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<.1)return;
      placementPaths.push({a,b,width,purpose,terraceId});
      const nx=-dz/length,nz=dx/length,count=Math.max(1,Math.ceil(length/1.5)),first=pathPositions.length/3;
      for(let j=0;j<=count;j++)for(const side of [-1,1]){
        const t=j/count,x=a[0]+dx*t+nx*width*side/2,z=a[1]+dz*t+nz*width*side/2;
        const road=nearest(x,z),q=clamp((road.distance-3.15)/2.0,0,1),blend=1-q*q*(3-2*q);
        const groundY=tileHeight(x,z)+.065;
        const y=Number.isFinite(road.distance)?groundY+Math.min(0,road.height-.30-groundY)*blend:groundY;
        pathPositions.push(x,y,z);pathUV.push(side<0?0:width/2,t*length/2);
        if(j&&side===1){const k=first+j*2;pathIndices.push(k-2,k-1,k,k-1,k+1,k);}
      }
    }
    for(const f of local.filter(f=>f.kind==='building')){
      const ring=f.ring.slice(0,-1),cx=ring.reduce((s,p)=>s+p[0],0)/ring.length,cz=ring.reduce((s,p)=>s+p[1],0)/ring.length;
      if(cx<x0||cx>=x1||cz<z0||cz>=z1||ring.length<3)continue;
      if(environment?.addBuilding?.(f,group,tileHeight,viewDistance(cx,cz)))continue;
      const detailFacade=stride===1&&nearest(cx,cz).distance<(region==="ventoux"&&VENTOUX_LANDMARKS[f.osmId]?100:35);
      const landmark=f.osmId==='431141320'; // OSM: Émetteur du Mont-Ventoux
      // The overlapping industrial outline describes the tower complex.
      // Keep its low base separate from the authored tower.
      const summitUtility=region==="ventoux"&&Math.hypot(cx-7596.7,cz+5743.8)<160&&!f.tags.amenity&&!f.tags.tourism;
      const hasHeight=Number.isFinite(f.ign?.eaveHeight)||!!f.tags.height||!!f.tags['building:levels'];
      const style=region==="ventoux"?VENTOUX_LANDMARKS[f.osmId]?.style:null;
      const h0=tileHeight(cx,cz),h=landmark?42:f.osmId==='83906092'?3.45:f.osmId==='83909060'?6.5:
        style==='fortified-church'?Math.max(9,heightOf(f.tags,f.ign)-5):
        summitUtility&&!hasHeight?3.2+hash(cx,cz)*.9:heightOf(f.tags,f.ign);
      const sacred=['basilica','chapel','clock-basilica','fortified-church'].includes(style);
      if(style==='radome'){architecture.addRadome(f,tileHeight);continue;}
      if(f.osmId==='83907060'){
        // This adjoining outline shares the Chalet frontage. The reference
        // shows an open terrace, so keep its sides open beneath the canopy.
        const shape=new THREE.Shape();ring.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
        const top=h0+2.72;
        // The striped canvas rises towards the building. Each strip follows
        // the mapped terrace outline and ends in a dark front valance.
        const fabrics=[0xd4cabb,0x67665b].map(color=>new THREE.MeshStandardMaterial({
          color,map:surfaces.plaster,roughness:1,side:THREE.DoubleSide}));
        const mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
        const strips=Math.max(2,Math.round(Math.hypot(ring[1][0]-ring[0][0],ring[1][1]-ring[0][1])/1.1));
        for(let k=0;k<strips;k++){
          const a=mix(ring[0],ring[1],k/strips),b=mix(ring[0],ring[1],(k+1)/strips);
          const c=mix(ring[4],ring[3],k/strips),d=mix(ring[4],ring[3],(k+1)/strips);
          const g=new THREE.BufferGeometry();
          g.setAttribute('position',new THREE.Float32BufferAttribute([
            a[0],top,a[1],b[0],top,b[1],c[0],top+.58,c[1],d[0],top+.58,d[1]
          ],3));g.setIndex([0,1,2,2,1,3]);g.computeVertexNormals();surfaceUV(THREE,g,'ground',2);
          const cloth=new THREE.Mesh(g,fabrics[k%2]);cloth.castShadow=cloth.receiveShadow=true;group.add(cloth);
        }
        const floor=new THREE.ShapeGeometry(shape);floor.rotateX(-Math.PI/2);
        const pos=floor.attributes.position;
        for(let i=0;i<pos.count;i++)pos.setY(i,tileHeight(pos.getX(i),pos.getZ(i))+.06);
        floor.computeVertexNormals();surfaceUV(THREE,floor,'ground',2);
        const terrace=new THREE.Mesh(floor,pavingMaterial);terrace.receiveShadow=true;terrace.userData.placementGround=true;group.add(terrace);
        let area=0;for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];area+=a[0]*b[1]-b[0]*a[1];}
        for(let i=0;i<ring.length;i++){
          const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
          if(len<.5)continue;
          const count=Math.ceil(len/3.2);
          for(let k=0;k<count;k++){
            const x=a[0]+dx*k/count,z=a[1]+dz*k/count,y=tileHeight(x,z),height=top-y;
            if(height<1.6||height>6)continue;
            const post=new THREE.Mesh(boxGeo,terraceWood);post.userData.sharedGeometry=true;
            post.position.set(x,y+height/2,z);post.scale.set(.105,height,.105);post.castShadow=true;group.add(post);
          }
          if(i===0){
            const sign=area>0?1:-1,nx=sign*dz/len,nz=-sign*dx/len;
            const board=new THREE.Mesh(signGeo,chaletSign());board.position.set((a[0]+b[0])/2+nx*.05,top-.18,(a[1]+b[1])/2+nz*.05);
            board.rotation.y=Math.atan2(nx,nz);board.scale.set(len,.52,1);group.add(board);
          }
        }
        // Furniture is interpreted within the mapped terrace outline.
        for(let k=-2;k<=2;k++){
          const x=cx+k*2.7,z=cz+k*1.3;if(!inFeature(x,z,f))continue;
          const y=tileHeight(x,z);
          // Keep the entire set within the mapped terrace boundary.
          if([[x-1.1,z],[x+1.1,z],[x,z-1.1],[x,z+1.1]].every(([xx,zz])=>inFeature(xx,zz,f)))
            {const table=[x,y+.06,z,-.45];cafeSets.push(table);}
        }
        continue;
      }
      const wallIndex=style==='restaurant'?5:summitUtility&&!style?4:
        (f.tags.building==='church'||f.tags.building==='chapel'||f.tags.historic||hash(cx,cz)<.045)?4:Math.floor(hash(cx+5,cz)*4);
      if(landmark){
        const holder=new THREE.Group(),fallback=new THREE.Group();
        holder.position.set(cx,h0-.12,cz);
        let longest=0,angle=0;
        for(let i=0;i<ring.length;i++){
          const a=ring[i],b=ring[(i+1)%ring.length],d=Math.hypot(b[0]-a[0],b[1]-a[1]);
          if(d>longest){longest=d;angle=Math.atan2(a[1]-b[1],b[0]-a[0]);}
        }
        holder.rotation.y=angle;
        const shaft=new THREE.Mesh(boxGeo,wallMaterials[3]);shaft.scale.set(6.5,42,6.4);shaft.position.y=21;fallback.add(shaft);
        const mast=new THREE.Mesh(mastGeo,mastRedMat);mast.scale.set(.4,27,.4);mast.position.y=55.5;fallback.add(mast);
        holder.add(fallback);group.add(holder);
        towerPromise.then(model=>{if(model){holder.remove(fallback);const copy=model.clone(true);
          copy.traverse(o=>{o.userData.sharedGeometry=true;if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});holder.add(copy);}});
        continue;
      }
      const shape=new THREE.Shape();ring.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
      for(const hole of f.holes||[]){
        const path=new THREE.Path();hole.forEach(([x,z],i)=>i?path.lineTo(x,-z):path.moveTo(x,-z));path.closePath();shape.holes.push(path);
      }
      const bottom=Math.min(h0-4.35,...ring.map(([x,z])=>tileHeight(x,z)-1.5));
      const wall=new THREE.ExtrudeGeometry(shape,{depth:h0+h-.35-bottom,bevelEnabled:false});
      wall.rotateX(-Math.PI/2);wall.translate(0,bottom,0);surfaceUV(THREE,wall,'wall',8);wall.clearGroups();
      walls[wallIndex].push(wall);
      // The square TDF tower has a flat top and a red/white mast. Its
      // architectural proportions are an approximation based on public references.
      if(landmark){
        for(let band=0;band<9;band++){
          const radius=1.05-band*.095;
          (band%2?mastWhite:mastRed).push([cx,h0+h-.35+1.5+band*3,cz,radius,3,radius,0]);
        }
        mastWhite.push([cx,h0+h-.35+.4,cz,1.8,.8,1.8,0]);
      }
      if(landmark||(f.holes||[]).length){
        const flat=new THREE.ShapeGeometry(shape);flat.rotateX(-Math.PI/2);flat.translate(0,h0+h-.33,0);
        surfaceUV(THREE,flat,'roof',3.2);const nonIndexed=flat.toNonIndexed();flat.dispose();roofs[2].push(nonIndexed);
      }else{
      const area=Math.abs(ring.reduce((s,p,i)=>s+p[0]*ring[(i+1)%ring.length][1]-ring[(i+1)%ring.length][0]*p[1],0))/2;
      const rise=Number.isFinite(f.ign?.roofRise)?clamp(f.ign.roofRise,.15,6):clamp(Math.sqrt(area)*.20,1,4);
      let ax=1,az=0,longest=0;
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(l>longest){longest=l;ax=(b[0]-a[0])/l;az=(b[1]-a[1])/l;}
      }
      const along=ring.map(([x,z])=>(x-cx)*ax+(z-cz)*az);
      const across=ring.map(([x,z])=>-(x-cx)*az+(z-cz)*ax);
      const span=Math.max(...along)-Math.min(...along),width=Math.max(...across)-Math.min(...across);
      let winding=0,convex=true;
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length],c=ring[(i+2)%ring.length];
        const cross=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
        if(Math.abs(cross)<.01)continue;
        if(winding&&Math.sign(cross)!==winding)convex=false;winding=Math.sign(cross);
      }
      const rectangular=(sacred&&width>2)||(convex&&ring.length<=18&&width>2&&span>width*.9);
      const gabled=rectangular&&(sacred||f.tags['roof:shape']==='gabled'||
        (!f.tags['roof:shape']&&span>width*1.35));
      const flat=style==='restaurant'||(summitUtility&&!Number.isFinite(f.ign?.roofRise))||f.tags['roof:shape']==='flat'||
        (Number.isFinite(f.ign?.roofRise)&&f.ign.roofRise<=.25);
      const rp=[],ru=[],wallP=[],wallU=[],floor=h0+h-.35;
      function roofTri(a,b,c){
        for(const p of [a,b,c]){rp.push(...p);ru.push(((p[0]-cx)*ax+(p[2]-cz)*az)/3.2,
          (-(p[0]-cx)*az+(p[2]-cz)*ax)/3.2);}
      }
      function gableTri(a,b,c){
        for(const p of [a,b,c]){wallP.push(...p);wallU.push((p[0]+p[2])/8,p[1]/8);}
      }
      const edge=ring.map(([x,z])=>{
        const l=Math.hypot(x-cx,z-cz)||1;
        return [x+(x-cx)/l*.3,floor,z+(z-cz)/l*.3];
      });
      if(rectangular&&!flat){
        const half=Math.max(0,span/2-(gabled?0:Math.min(width/2,span/3)));
        const ridge=along.map(t=>{
          const d=clamp(t,-half,half);return [cx+ax*d,floor+rise,cz+az*d];
        });
        for(let i=0;i<ring.length;i++){
          const j=(i+1)%ring.length,a=edge[i],b=edge[j],r=ridge[i],s=ridge[j];
          if(gabled&&Math.abs(along[i]-along[j])<width*.3){
            gableTri(a,b,[(r[0]+s[0])/2,floor+rise,(r[2]+s[2])/2]);
          }else{
            roofTri(a,b,r);
            if(Math.hypot(r[0]-s[0],r[2]-s[2])>.01)roofTri(r,b,s);
          }
        }
        if(span>5&&hash(cx+8,cz)>.23){
          const d=(hash(cz,cx)-.5)*half*.9,xx=cx+ax*d,zz=cz+az*d,yy=floor+rise+.4;
          chimneys.push([xx,yy,zz,0]);chimneyCaps.push([xx,yy+.58,zz,0]);
        }
      }else if(flat){
        const roof=new THREE.ShapeGeometry(shape);roof.rotateX(-Math.PI/2);roof.translate(0,floor,0);
        surfaceUV(THREE,roof,'roof',3.2);const expanded=roof.toNonIndexed();roof.dispose();
        roofs[summitUtility||style==='restaurant'?3:2].push(expanded);
      }else{
        for(let i=0;i<edge.length;i++)roofTri(edge[i],edge[(i+1)%edge.length],[cx,floor+rise,cz]);
      }
      function triGeometry(p,u){
        const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
        geo.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));geo.computeVertexNormals();return geo;
      }
      if(rp.length)roofs[summitUtility?3:Math.floor(hash(cz,cx)*3)].push(triGeometry(rp,ru));
      if(wallP.length)walls[wallIndex].push(triGeometry(wallP,wallU));
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
        if(l>1)eaves.push([(a[0]+b[0])/2,floor-.08,(a[1]+b[1])/2,Math.atan2(-dz,dx),l+.18]);
      }
      }
      const area=ring.reduce((s,p,i)=>s+p[0]*ring[(i+1)%ring.length][1]-ring[(i+1)%ring.length][0]*p[1],0);
      let front=-1,best=Infinity;
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len<3)continue;
        const nr=nearest((a[0]+b[0])/2,(a[1]+b[1])/2),score=nr.distance===Infinity?1000-len:nr.distance-len*.03;
        if(score<best){best=score;front=i;}
      }
      if(sacred){
        // A church portal belongs on an end of the nave. The closest street
        // can run along its long side, so prefer a face across the main axis.
        let ax=1,az=0,longest=0;
        for(let i=0;i<ring.length;i++){
          const a=ring[i],b=ring[(i+1)%ring.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
          if(l>longest){longest=l;ax=(b[0]-a[0])/l;az=(b[1]-a[1])/l;}
        }
        let endScore=Infinity;
        for(let i=0;i<ring.length;i++){
          const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
          if(l<2||Math.abs((dx*ax+dz*az)/l)>.45)continue;
          const r=nearest((a[0]+b[0])/2,(a[1]+b[1])/2),score=r.distance-l*.05;
          if(score<endScore){endScore=score;front=i;}
        }
      }
      if(style==='clock-basilica'||style==='fortified-church'){
        let score=-Infinity;
        const area=ring.reduce((s,p,i)=>s+p[0]*ring[(i+1)%ring.length][1]-ring[(i+1)%ring.length][0]*p[1],0);
        for(let i=0;i<ring.length;i++){
          const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
          if(len<2)continue;
          const sign=area>0?1:-1,nx=sign*dz/len,nz=-sign*dx/len;
          const facing=style==='clock-basilica'?-nx:-nz;
          if(facing*len>score){score=facing*len;front=i;}
        }
      }
      // The reference photograph shows the broad terrace on this face.
      if(style==='restaurant')front=0;
      architecture.add(f,h0,h,front,{tileHeight,signMaterial:region==='ventoux'?signMaterial:null,detail:stride===1&&nearest(cx,cz).distance<85});
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
        if(len<3||(len<5&&i!==front))continue;
        const sign=area>0?1:-1,nx=sign*dz/len,nz=-sign*dx/len,angle=Math.atan2(nx,nz),tx=Math.cos(angle),tz=-Math.sin(angle);
        const spot=(d,y,out)=>[a[0]+dx*d/len+nx*out,h0+y-.35,a[1]+dz*d/len+nz*out,angle];
        const atFront=i===front;
        const frontX=(a[0]+b[0])/2,frontZ=(a[1]+b[1])/2,frontRoad=atFront?nearest(frontX,frontZ):null;
        const identity=mappedHospitality.get(String(f.osmId));
        const mappedFrontage=atFront&&detailFacade&&!style&&len>=3.2&&h>=3.35&&identity&&
          frontageFacesRoad(frontX,frontZ,nx,nz,frontRoad)&&frontRoad.distance>4.1?identity:null;
        if(atFront){
          const p=spot(len/2,1.12,.07);if(!sacred&&style!=='restaurant')doors.push(p);
          const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,road=nearest(mx,mz);
          if(stride===1&&road.distance>5&&road.distance<28){
            const vx=(mx-road.x)/road.distance,vz=(mz-road.z)/road.distance;
            pavedStrip([mx+nx*.12,mz+nz*.12],[road.x+vx*3.9,road.z+vz*3.9],1.45);
          }
          // Street furniture is an interpretation beside mapped hospitality buildings.
          if(detailFacade&&style!=='restaurant'&&len>6&&['restaurant','cafe','bar'].includes(f.tags.amenity)&&road.distance>8){
            const terraceId='osm:'+String(f.osmId)+':front:'+i;
            pavedStrip([mx-dx/len*2.7+nx*1.9,mz-dz/len*2.7+nz*1.9],
              [mx+dx/len*2.7+nx*1.9,mz+dz/len*2.7+nz*1.9],3.7,'terrace',terraceId);
            const stripes=Math.min(18,Math.floor(len/.42));
            for(let s=0;s<stripes;s++){
              const d=len/2+(s-(stripes-1)/2)*.40;
              const [x,y,z,rot]=spot(d,2.95,.58);
              (s%2?awningLight:awningDark).push([x,y,z,rot]);
            }
            for(const d of [len/2-1.6,len/2+1.6]){
              const x=a[0]+dx*d/len+nx*2.1,z=a[1]+dz*d/len+nz*2.1,y=tileHeight(x,z)+.08;
              const table=[x,y,z,angle-Math.PI/2,terraceId];cafeSets.push(table);terraceTables.push(table);
            }
          }
          if(style!=='restaurant'&&f.tags.name&&(f.tags.tourism==='hotel'||f.tags.amenity==='restaurant'||f.tags.amenity==='cafe'||
            /hotel|restaurant|auberge|café/i.test(f.tags.name))&&len>4){
            const [x,y,z,rot]=spot(len/2,Math.min(h-.55,2.85),.19);
            const sign=new THREE.Mesh(signGeo,signMaterial(f.tags.name));sign.position.set(x,y,z);
            sign.rotation.y=rot;sign.scale.set(Math.min(len*.85,Math.max(2.2,f.tags.name.length*.19)),.63,1);group.add(sign);
          }else if(mappedFrontage){
            // Exact mapped business identity, illustrative plaque using the
            // same native facade sign geometry/material; no terrace inferred.
            const [x,y,z,rot]=spot(len/2,Math.min(h-.55,2.85),.19);
            const sign=new THREE.Mesh(signGeo,signMaterial(mappedFrontage.name,hospitalityFrontagePalette(mappedFrontage.kind)));
            sign.position.set(x,y,z);sign.rotation.y=rot;
            sign.scale.set(Math.min(len*.82,Math.max(2.2,mappedFrontage.name.length*.19)),.63,1);
            sign.name='Mapped hospitality facade plaque';
            sign.userData.ventouxHospitality={...mappedFrontage,face:[[...a],[...b]],normal:[nx,nz],frontRoadDistance:frontRoad.distance};
            sign.userData.sharedGeometry=true;group.add(sign);
          }
        }
        if(sacred||style==='restaurant'||(summitUtility&&h<4.8))continue;
        const hospitality=f.tags.tourism==='hotel'||['restaurant','cafe','bar','pub'].includes(f.tags.amenity);
        const spacing=2.8+hash(cx+19,cz-4)*1.1;
        const floorHeight=3.0+hash(cz+14,cx-3)*.35;
        if(detailFacade&&len>6&&hash(cx-4,cz+8)>.22){
          const d=len-.28;
          for(let y=1.55;y<h-.55;y+=floorHeight){
            const [x,yy,z,rot]=spot(d,y,.105);downpipes.push([x,yy,z,rot]);
          }
        }
        for(let d=spacing*.57;d<len-1;d+=spacing)for(let y=2;y<h-1;y+=floorHeight){
          if(atFront&&y<3&&Math.abs(d-len/2)<1.55)continue;
          if(!atFront&&hash(cx+Math.round(d),cz+Math.round(y))<.12)continue;
          if(atFront&&(hospitality||mappedFrontage)&&y<3&&detailFacade){
            const [x,yy,z,rot]=spot(d,1.53,.10);
            shopFrames.push([x,yy,z,rot]);shopGlass.push([x+nx*.07,yy,z+nz*.07,rot]);
            continue;
          }
          const [x,yy,z,rot]=spot(d,y,.04);
          frames.push([x,yy,z,rot]);windows.push([x+nx*.08,yy,z+nz*.08,rot,
            glassPalette[Math.floor(hash(x+11,z+y)*glassPalette.length)]]);
          if(detailFacade){
            verticalBars.push([x+nx*.14,yy,z+nz*.14,rot]);
            horizontalBars.push([x+nx*.14,yy,z+nz*.14,rot]);
            if(hash(cx+4,cz)>.40)lintels.push([x+nx*.09,yy+.78,z+nz*.09,rot]);
            if(atFront&&y>3&&hash(cx+8,cz-5)>.68){
              // Small iron French balconies project from the street-facing wall.
              const sy=yy-.76;
              balconySlabs.push([x+nx*.30,sy,z+nz*.30,rot]);
              balconyRails.push([x+nx*.56,sy+.83,z+nz*.56,rot]);
              for(let k=-2;k<=2;k++)
                balconyBars.push([x+nx*.56+tx*k*.22,sy+.43,z+nz*.56+tz*k*.22,rot]);
            }
          }
          sills.push([x+nx*.12,yy-.68,z+nz*.12,rot]);
          if(!summitUtility&&!['church','civic','hotel','retail'].includes(f.tags.building)&&
            !(style==='restaurant'&&y<3)&&hash(cx+2,cz+8)>.12)for(const side of [-1,1]){
            const sx=x+tx*.72*side+nx*.07,sz=z+tz*.72*side+nz*.07;
            shutters.push([sx,yy,sz,rot,shutterPalette[Math.floor(hash(cx,cz)*shutterPalette.length)]]);
            if(detailFacade)for(const dy of [-.38,0,.38])slats.push([sx+nx*.06,yy+dy,sz+nz*.06,rot]);
          }
        }
      }
    }
    if(stride===1&&forecourt){
      const {x:cx,z:cz,nx,nz,half}=forecourt,angle=Math.atan2(nx,nz),tx=nz,tz=-nx;
      // The reference view shows a paved parking area in front of the café.
      // Vehicle positions are illustrative and keep the carriageway clear.
      const cars=[],carPaint=[0xd0cec5,0x69757d,0x913e32,0xc0c1ba,0x343b40,0x85939b];
      for(const row of [7.6,13.4])for(let along=-half+1.5;along<half-1;along+=2.65){
        const seed=hash(along+cx,row+cz);
        if(seed<.28||along< -half*.08)continue;
        const x=cx+tx*along+nx*row,z=cz+tz*along+nz*row;
        if(x<x0||x>=x1||z<z0||z>=z1||nearest(x,z).distance<6||nearBuilding(x,z,2))continue;
        const dx=(tileHeight(x+1,z)-tileHeight(x-1,z))/2,dz=(tileHeight(x,z+1)-tileHeight(x,z-1))/2;
        if(Math.hypot(dx,dz)>.13)continue;
        cars.push([x,tileHeight(x,z)+.015,z,angle+Math.PI/2+(seed-.5)*.12,
          carPaint[Math.floor(seed*carPaint.length)],[-dx,1,-dz]]);
      }
      addParkedCars(THREE,group,cars);
      const parked=[],paints=[0x3e6572,0xa13d2e,0xb7b8ad,0x35463c,0x545450];
      for(let k=0;k<3;k++){
        const along=half-1.6-k*1.30,row=4.5+(k%2)*.25;
        const x=cx+tx*along+nx*row,z=cz+tz*along+nz*row;
        if(x<x0||x>=x1||z<z0||z>=z1||nearest(x,z).distance<6||nearBuilding(x,z,1))continue;
        parked.push([x,tileHeight(x,z)+.015,z,angle+.15+(k%3)*.10,paints[k%paints.length]]);
      }
      const rack=authoredBikeRack({parked,cars,ground:tileHeight,
        clear:(x,z)=>x>=x0&&x<x1&&z>=z0&&z<z1&&inForecourt(x,z)&&!nearBuilding(x,z,1)&&!pathBlocked(x,z),
        roadDistance:(x,z)=>Math.max(0,nearest(x,z).distance-3.5)});
      if(rack){
        sharedNativeLife??=createRouteLife(THREE);
        const model=sharedNativeLife.make('bikes',Math.abs(Math.round(rack.x*10)^Math.round(rack.z*10))%4);model.position.set(rack.x,rack.y,rack.z);model.rotation.y=rack.yaw;
        if(rack.tilt){const normal=new THREE.Vector3(-rack.tilt.x,1,-rack.tilt.z).normalize();model.quaternion.multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),normal));}
        model.name='Shared route-life cafe bikes';model.userData.placementLibrary='route-life';tagPlacement(model,rack);
        model.traverse(o=>{if(o.geometry)o.userData.sharedGeometry=true;});group.add(model);
      }else addParkedRoadBikes(THREE,group,parked);
      // Gravel is a sparse 3-D layer over the continuous textured ground.
      for(let x=Math.max(x0,cx-40);x<Math.min(x1,cx+40);x+=.65)
        for(let z=Math.max(z0,cz-40);z<Math.min(z1,cz+40);z+=.65){
          const xx=x+(hash(x,z)-.5)*.58,zz=z+(hash(z,x)-.5)*.58;
          if(!inForecourt(xx,zz)||nearest(xx,zz).distance<4||nearBuilding(xx,zz,1))continue;
          const v=hash(xx+11,zz+7),r=.015+v*v*.055;
          gravel.push([xx,tileHeight(xx,zz)+.008,zz,r*1.25,r*.46,r,v*6.28]);
        }
    }
    architecture.finish();environment?.finishBuildings?.(group);
    function mergeBatch(batch,materials){
      batch.forEach((geos,i)=>{
        if(!geos.length)return;
        const merged=mergeGeometries(geos,false);
        for(const g of geos)g.dispose();
        if(merged){const mesh=new THREE.Mesh(merged,materials[i]);mesh.name='Native mapped building batch';mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);}
      });
    }
    mergeBatch(walls,wallMaterials);mergeBatch(roofs,roofMaterials);
    function facadeBatch(list,material,size){
      if(!list.length)return;
      const m=new THREE.InstancedMesh(boxGeo,material,list.length),o=new THREE.Object3D();
      list.forEach(([x,y,z,angle,color],i)=>{o.position.set(x,y,z);o.rotation.y=angle;o.scale.set(...size);o.updateMatrix();m.setMatrixAt(i,o.matrix);
        if(color!==undefined)m.setColorAt(i,new THREE.Color(color));});
      m.castShadow=stride===1;m.receiveShadow=true;group.add(m);
      if(m.castShadow)facadeShadowCompactor.register(m,group);
    }
    facadeBatch(frames,trimMat,[1.02,1.4,.09]);facadeBatch(windows,glassMat,[.80,1.17,.08]);
    facadeBatch(shutters,shutterMat,[.38,1.22,.10]);facadeBatch(sills,trimMat,[1.18,.12,.27]);
    facadeBatch(slats,shutterDetailMat,[.32,.055,.035]);
    facadeBatch(verticalBars,trimMat,[.045,1.12,.05]);facadeBatch(horizontalBars,trimMat,[.78,.045,.05]);
    facadeBatch(lintels,trimMat,[1.22,.13,.20]);facadeBatch(downpipes,railMat,[.085,3.04,.085]);
    facadeBatch(balconySlabs,trimMat,[1.42,.12,.65]);facadeBatch(balconyRails,railMat,[1.36,.055,.055]);
    facadeBatch(balconyBars,railMat,[.035,.82,.035]);
    facadeBatch(shopFrames,doorMat,[1.85,1.96,.14]);facadeBatch(shopGlass,glassMat,[1.62,1.66,.08]);
    facadeBatch(doors,doorMat,[1.04,2.23,.12]);
    facadeBatch(chimneys,wallMaterials[1],[.65,1.15,.62]);facadeBatch(chimneyCaps,trimMat,[.86,.16,.83]);
    facadeBatch(awningLight,postMat,[.40,.065,1.2]);facadeBatch(awningDark,shutterMat,[.40,.065,1.2]);
    const furnitureStart=group.children.length;cafeFurniture.add(group,cafeSets);
    for(const o of group.children.slice(furnitureStart))o.userData.placementFurniture=true;
    if(pathIndices.length){
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pathPositions,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(pathUV,2));g.setIndex(pathIndices);g.computeVertexNormals();
      const m=new THREE.Mesh(g,pavingMaterial);m.receiveShadow=true;m.userData.placementGround=true;group.add(m);
    }
    if(eaves.length){
      const mesh=new THREE.InstancedMesh(boxGeo,trimMat,eaves.length),o=new THREE.Object3D();
      eaves.forEach(([x,y,z,a,len],i)=>{o.position.set(x,y,z);o.rotation.y=a;o.scale.set(len,.18,.26);
        o.updateMatrix();mesh.setMatrixAt(i,o.matrix);});group.add(mesh);
    }
    const broad=[[],[],[]],pines=[],cedars=[],aleppos=[],saplings=[],deadwood=[],cutEnds=[],shrubs=[],rocks=[],vines=[],tufts=[],chalk=[],grassSprays=[],scrubSprays=[],treeContacts=[];
    const coverLists={fern:[],herbs:[],cushion:[],turf:[]},karstSites=[],wildlifeSites={hare:[],buzzard:[],kestrel:[]};
    function tileHeight(x,z){
      // Anchor objects to the displayed triangles, including the coarser
      // terrain levels and the road blend, to prevent floating trees.
      const u=clamp((x-x0)/(step*stride),0,M-1),v=clamp((z-z0)/(step*stride),0,M-1);
      const i=Math.min(M-2,Math.floor(u)),j=Math.min(M-2,Math.floor(v)),a=j*M+i,fx=u-i,fy=v-j;
      if(patchMask?.[j*(M-1)+i])return railPatch.heightAtCell(i,j,fx,fy);
      const refined=roadSupport?.heightAtCell(i,j,fx,fy);if(Number.isFinite(refined))return refined;
      const stitched=seam?.heightAt(x,z);if(Number.isFinite(stitched))return stitched;
      const y00=pos[a*3+1],y10=pos[(a+1)*3+1],y01=pos[(a+M)*3+1],y11=pos[(a+M+1)*3+1];
      return triangleHeight(y00,y10,y01,y11,fx,fy);
    }
    // OSM supplies the line and type. Unrecorded wall heights are estimates.
    for(const marker of roadMarkers)if(marker.x>=x0&&marker.x<x1&&marker.z>=z0&&marker.z<z1){
      const object=marker.model.clone(true);object.position.set(marker.x,tileHeight(marker.x,marker.z),marker.z);
      object.rotation.y=marker.angle;group.add(object);
    }
    if(simpsonSite&&simpsonSite.x>=x0&&simpsonSite.x<x1&&simpsonSite.z>=z0&&simpsonSite.z<z1){
      const {x,z,angle}=simpsonSite,y=tileHeight(x,z),cos=Math.cos(angle),sin=Math.sin(angle);
      const ground=(lx,lz)=>tileHeight(x+cos*lx+sin*lz,z-sin*lx+cos*lz)-y;
      if(!simpsonModel)simpsonModel=createTomSimpsonMemorial(THREE,{ground});
      const object=simpsonModel.clone(true);
      object.position.set(x,y,z);object.rotation.y=angle;group.add(object);
    }
    if(summitSign&&summitSign.x>=x0&&summitSign.x<x1&&summitSign.z>=z0&&summitSign.z<z1){
      const object=summitSignModel.clone(true);
      object.position.set(summitSign.x,tileHeight(summitSign.x,summitSign.z)-.10,summitSign.z);
      object.rotation.y=summitSign.angle;group.add(object);
    }
    const wp=[],wu=[],wi=[],beams=[],railPosts=[],wallBlocks=[];
    function wallFace(a,b,c,d,length,height,cap=false){
      const n=wp.length/3,axis=Math.abs(b[0]-a[0])>=Math.abs(b[2]-a[2])?0:2;
      wp.push(...a,...b,...c,...d);
      // Horizontal coping needs horizontal UVs or the stone becomes stripes.
      for(const p of [a,b,c,d])wu.push(p[axis]/3,p[cap?(axis===0?2:0):1]/3);
      wi.push(n,n+1,n+2,n+2,n+1,n+3);
    }
    for(const f of data.roadside?.features||[]){
      if(f.points.length<2)continue;
      for(let j=1;j<f.points.length;j++){
        const a=f.points[j-1],b=f.points[j],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
        if(len<.1)continue;
        const n=Math.ceil(len/3),nx=-dz/len,nz=dx/len;
        for(let i=0;i<n;i++){
          const x=a[0]+dx*(i+.5)/n,z=a[1]+dz*(i+.5)/n;
          if(x<x0||x>=x1||z<z0||z>=z1)continue;
          const ax=a[0]+dx*i/n,az=a[1]+dz*i/n,bx=a[0]+dx*(i+1)/n,bz=a[1]+dz*(i+1)/n;
          const ay=tileHeight(ax,az),by=tileHeight(bx,bz);
          if(f.kind==='guard_rail'||f.kind==='handrail'){
            beams.push([[ax,ay+.77,az],[bx,by+.77,bz]]);
            railPosts.push([ax,ay+.35,az,Math.atan2(-dz,dx)]);
            continue;
          }
          const tagged=parseFloat(f.height),h=Number.isFinite(tagged)&&tagged>.3&&tagged<8?tagged:
            f.kind==='retaining_wall'?1.65:f.kind==='jersey_barrier'?.85:1.05;
          const w=f.kind==='retaining_wall'?.34:.24,seg=len/n;
          const p=(xx,yy,zz,s)=>[xx+nx*w*s,yy,zz+nz*w*s];
          for(const s of [-1,1])wallFace(p(ax,ay-1,az,s),p(bx,by-1,bz,s),
            p(ax,ay+h,az,s),p(bx,by+h,bz,s),seg,h+1);
          wallFace(p(ax,ay+h,az,-1),p(bx,by+h,bz,-1),p(ax,ay+h,az,1),p(bx,by+h,bz,1),seg,w*2,true);
          if(stride===1&&nearest(x,z).distance<85&&['wall','retaining_wall'].includes(f.kind)){
            const angle=Math.atan2(-dz,dx),palette=[0xb5ab98,0xbfb5a1,0xaaa18f,0xc2b8a5,0xb2a693];
            const at=(d)=>[a[0]+dx*d/len,a[1]+dz*d/len];
            for(let row=0;row<Math.ceil(h/.31);row++){
              let d=i*seg,stop=(i+1)*seg,k=0;
              while(d<stop-.08){
                const v=hash(x+row*13+k*7,z+row*19),width=Math.min(stop-d,.46+v*.65);
                const mid=d+width/2,[xx,zz]=at(mid),y=ay+(by-ay)*(mid-i*seg)/seg;
                const bh=Math.min(.307,h-row*.31-.008);
                if(bh>.06)for(const side of [-1,1])wallBlocks.push([
                  xx+nx*(w+.006)*side,y+row*.31+bh/2,zz+nz*(w+.006)*side,
                  width-.007,bh,.075,angle,null,palette[Math.floor(v*palette.length)]]);
                d+=width;k++;
              }
            }
            const slope=(by-ay)/seg;
            for(let k=0;k<4;k++){
              const d=(i+(k+.5)/4)*seg,[mx,mz]=at(d),y=ay+(by-ay)*(k+.5)/4;
              wallBlocks.push([mx,y+h+.018,mz,seg/4-.009,.09,w*2+.07,angle,
                [-dx/len*slope,1,-dz/len*slope],palette[(i+k)%palette.length]]);
            }
          }
        }
      }
    }
    if(wp.length){
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(wu,2));g.setIndex(wi);g.computeVertexNormals();
      const m=new THREE.Mesh(g,wallStone);m.name='Native mapped wall surface';m.castShadow=true;m.receiveShadow=true;group.add(m);
    }
    if(beams.length){
      const mesh=new THREE.InstancedMesh(railGeo,railMat,beams.length);
      const a=new THREE.Vector3(),b=new THREE.Vector3(),axis=new THREE.Vector3(1,0,0),o=new THREE.Object3D();
      beams.forEach(([p,q],i)=>{
        a.fromArray(p);b.fromArray(q);const d=b.clone().sub(a),len=d.length();
        o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(axis,d.normalize());
        o.scale.set(len+.04,1,1);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
      });group.add(mesh);
      const posts=new THREE.InstancedMesh(boxGeo,railMat,railPosts.length);
      railPosts.forEach(([x,y,z,angle],i)=>{o.position.set(x,y,z);o.rotation.set(0,angle,0);o.scale.set(.12,1.05,.12);
        o.updateMatrix();posts.setMatrixAt(i,o.matrix);});group.add(posts);
    }
    // IGN height maxima anchor trees to observed elevated surfaces. A height
    // maximum can also be a building or a structure, so mapped habitat,
    // building and road masks exclude unsuitable candidates.
    const useCanopy=canopy&&canopy.validFraction>=.98;
    if(useCanopy)for(const [col,row,height,width] of canopy.peaks){
      const x=x0+col*2,z=z0+row*2,hab=habitatAt(x,z),rd=viewDistance(x,z);
      if(height<3||height>32||rd<5.5||nearBuilding(x,z,3)||inForecourt(x,z))continue;
      if(hab&&!['forest','wood','orchard','scrub','meadow'].includes(hab.kind))continue;
      const y=tileHeight(x,z);if(y>(region==="albula"?2200:1600)||(!hab&&height<4.5))continue;
      const v=hash(x+2,z+9),angle=hash(z+3,x)*Math.PI*2;
      if(stride>1&&v>1/Math.sqrt(stride))continue;
      if(shadePixels)stampCanopyShade(shadePixels,shadeSize,col,row,height,width);
      const cedarZone=region==="ventoux"&&y>780&&y<1050&&Math.hypot((x-6400)*.8,z+900)<5500&&z>-5400;
      const moisture=landNoise(x/130-9,z/130+4);
      if(cedarZone&&landNoise(x/310+7,z/310-8)>.53&&v>.44)
        cedars.push([x,y,z,width,height,angle]);
      else if(y<700&&landNoise(x/195+12,z/195-5)>.54&&v>.49)
        aleppos.push([x,y,z,width,height,angle]);
      else if(y>800&&v>1-(region==="albula"?clamp(.48+(y-950)/1750+(1-moisture)*.12,.42,.98):clamp(.16+(y-950)/1700+(1-moisture)*.24,.10,.62)))
        pines.push([x,y,z,width,height,angle]);
      else broad[y>850&&moisture>.39?2:Number(y<850||moisture<.43)]
        .push([x,y,z,width,height,angle]);
    }
    // Low vegetation and fallback trees follow the mapped habitat.
    const vegetationStep=stride===1?12:stride===2?24:48;
    for(let x=x0+vegetationStep/2;x<x1;x+=vegetationStep)for(let z=z0+vegetationStep/2;z<z1;z+=vegetationStep){
      const px=x+(hash(x,z)-.5)*9,pz=z+(hash(z,x)-.5)*9;
      const habitat=habitatAt(px,pz);
      const roadDistance=viewDistance(px,pz);
      const baseHeight=tileHeight(px,pz);
      if(stride===1&&roadDistance<22&&baseHeight<(region==="albula"?2550:1560)){
        const field=landNoise(px/18+4,pz/18-7),count=Math.round(68+field*70);
        for(let k=0;k<count;k++){
          const x=px+(hash(px+k*7+3,pz+4)-.5)*11.8,
            z=pz+(hash(pz+k*11+8,px-2)-.5)*11.8,rd=nearest(x,z).distance;
          if(x<x0||x>=x1||z<z0||z>=z1||rd<4.4||rd>17||nearBuilding(x,z,2)||inForecourt(x,z))continue;
          const kind=habitatAt(x,z)?.kind;
          if(kind&&!['forest','wood','scrub','meadow'].includes(kind))continue;
          const v=hash(x+11,z-4),density=landNoise(x/3-6,z/3+9);
          if(v>density*.55+.37)continue;
          const size=.68+v*.74;
          coverLists.turf.push([x,tileHeight(x,z)-.018,z,size,size*(.78+density*.45),size,v*6.28]);
        }
      }
      if(stride===1&&roadDistance<28){
        // Fine 3-D plants occur in patches, with open soil between them.
        for(let k=0;k<5;k++){
          const cx=px+(hash(px+k*29+6,pz)-.5)*10,cz=pz+(hash(pz+k*31+2,px)-.5)*10;
          const hab=habitatAt(cx,cz)?.kind,y=tileHeight(cx,cz);
          const dx=(tileHeight(cx+1,cz)-tileHeight(cx-1,cz))*.5,
            dz=(tileHeight(cx,cz+1)-tileHeight(cx,cz-1))*.5;
          const cover=provenceGroundcover(cx,cz,y,Math.hypot(dx,dz),hab);
          if(!cover||hash(cx+19,cz-7)>cover.density*.78)continue;
          for(let j=0;j<3;j++){
            const x=cx+(hash(cx+j*17+2,cz)-.5)*1.8,z=cz+(hash(cz+j*13+1,cx)-.5)*1.8;
            const rd=nearest(x,z).distance;
            if(x<x0||x>=x1||z<z0||z>=z1||rd<5.2||rd>27||habitatAt(x,z)?.kind!==hab||
              nearBuilding(x,z,2)||inForecourt(x,z))continue;
            const v=hash(x+7,z-5),size=.70+v*.78;
            coverLists[cover.type].push([x,tileHeight(x,z)-.045,z,size,size*(.85+v*.30),size,v*6.28]);
          }
        }
      }
      if(stride===1&&roadDistance<65&&baseHeight<1550){
        // Regeneration is clustered along the forest edge and in clearings.
        // Sampling the habitat at each plant avoids a straight planted border.
        const growth=landNoise(px/37+18,pz/37-6),count=Math.round(3+growth*15);
        for(let k=0;k<count;k++){
          const xx=px+(hash(px+k*19+5,pz+6)-.5)*12,
            zz=pz+(hash(pz+k*23+1,px+2)-.5)*12,hab=habitatAt(xx,zz),rd=nearest(xx,zz).distance;
          if(!hab||!['forest','wood','scrub'].includes(hab.kind)||rd<4.8||
            nearBuilding(xx,zz,3)||inForecourt(xx,zz))continue;
          const v=hash(xx+9,zz+3),h=tileHeight(xx,zz);
          if(v>.72&&rd>6){
            saplings.push([xx,h-.12,zz,1.15+v*1.9,1.35+v*2.7,hash(zz,xx)*6.28]);
          }else{
            const s=.36+v*.78;
            scrubSprays.push([xx,h-.09,zz,s*1.5,s*1.35,s*1.5,v*6.28]);
          }
        }
        if(habitat&&['forest','wood'].includes(habitat.kind)&&roadDistance>10&&hash(px+13,pz-9)>.82){
          const a=hash(px,pz)*Math.PI*2,len=2.2+hash(pz+3,px)*2.6,
            dx=Math.cos(a)*len/2,dz=Math.sin(a)*len/2,
            ax=px-dx,az=pz-dz,bx=px+dx,bz=pz+dz;
          if(nearest(ax,az).distance>6&&nearest(bx,bz).distance>6&&
            !nearBuilding(px,pz,4)&&!inForecourt(px,pz)){
            const ay=tileHeight(ax,az)+.12,by=tileHeight(bx,bz)+.12,
              dir=[bx-ax,by-ay,bz-az],length=Math.hypot(...dir),r=.13+hash(px+4,pz)*.12;
            deadwood.push([px,(ay+by)/2,pz,r,length,r,0,dir]);
            cutEnds.push([ax,ay,az,r*.91,.015,r*.91,0,dir],
              [bx,by,bz,r*.70,.015,r*.70,0,dir]);
          }
        }
      }
      if(region==='ventoux'&&stride===1&&baseHeight>1450&&roadDistance>6&&roadDistance<92&&!inForecourt(px,pz)&&
        (!habitat||['bare_rock','scree'].includes(habitat.kind))&&landNoise(px/31+8,pz/31-4)>.40){
        const dx=(tileHeight(px+1,pz)-tileHeight(px-1,pz))*.5,
          dz=(tileHeight(px,pz+1)-tileHeight(px,pz-1))*.5;
        karstSites.push([px,pz,dx,dz]);
      }
      if(stride===1&&baseHeight>1550&&roadDistance<62&&
        (!habitat||['bare_rock','scree'].includes(habitat.kind))){
        // Loose, flat limestone fragments lie on the local slope. Patches
        // vary in density, leaving exposed bedrock between them.
        const patch=landNoise(px/21+8,pz/21-4),amount=Math.round(45+patch*115);
        for(let k=0;k<amount;k++){
          const xx=px+(hash(px+k*11+3,pz+9)-.5)*11.8,
            zz=pz+(hash(pz+k*17+2,px+4)-.5)*11.8;
          if(nearest(xx,zz).distance<4.2||nearBuilding(xx,zz,2)||inForecourt(xx,zz))continue;
          const v=hash(xx+4,zz+12),r=.045+.26*v*v,h=tileHeight(xx,zz);
          const gx=(tileHeight(xx+.8,zz)-tileHeight(xx-.8,zz))/1.6,
            gz=(tileHeight(xx,zz+.8)-tileHeight(xx,zz-.8))/1.6;
          gravel.push([xx,h+r*.025,zz,r*(.9+v*.45),r*.32,r*(.58+v*.22),v*6.28,[-gx,1,-gz]]);
        }
      }
      if(stride===1&&baseHeight>1550&&roadDistance<28&&
        (!habitat||['bare_rock','scree'].includes(habitat.kind))){
        for(let k=0;k<42;k++){
          const xx=px+(hash(px+k*13+2,pz+3)-.5)*11,zz=pz+(hash(pz+k*17+7,px+5)-.5)*11;
          if(nearest(xx,zz).distance<4.2||nearBuilding(xx,zz,2)||inForecourt(xx,zz))continue;
          const r=hash(xx+11,zz+23),size=.025+r*r*.14,h=tileHeight(xx,zz);
          gravel.push([xx,h+size*.035,zz,size*(.85+r*.5),size*(.35+r*.30),size*(.8+r*.5),r*6.28]);
        }
      }
      if(stride===1&&baseHeight>1550&&roadDistance<38&&(!habitat||['bare_rock','scree','scrub'].includes(habitat.kind))){
        const amount=baseHeight>1700?22:8;
        for(let k=0;k<amount;k++){
          const xx=px+(hash(px+k*7,pz)-.5)*11,zz=pz+(hash(pz+k*9,px)-.5)*11,rd=nearest(xx,zz).distance;
          if(rd<4.2||nearBuilding(xx,zz,3)||inForecourt(xx,zz))continue;
          const r=hash(xx+7,zz),h=tileHeight(xx,zz),sz=.045+r*r*.29;
          const gx=(tileHeight(xx+1,zz)-tileHeight(xx-1,zz))*.5,
            gz=(tileHeight(xx,zz+1)-tileHeight(xx,zz-1))*.5;
          chalk.push([xx,h+sz*.025,zz,sz*(.9+r),sz*(.36+r*.32),sz*(1.1-r*.3),r*6.28,[-gx,1,-gz]]);
        }
      }
      if(stride===1&&baseHeight<1600&&roadDistance<22&&
        (!habitat||['meadow','scrub','farmland','forest','wood','orchard'].includes(habitat.kind))){
        // The roadside in woodland has a broken layer of grasses and herbs,
        // with bare soil in the shade. Keep the patch field continuous.
        const cover=landNoise(px/13+23,pz/13-11);
        const sprays=Math.round(32+cover*(habitat&&['forest','wood'].includes(habitat.kind)?65:43));
        for(let k=0;k<sprays;k++){
          const xx=px+(hash(px+k*3,pz)-.5)*10,zz=pz+(hash(pz+k*5,px)-.5)*10;
          const rd=nearest(xx,zz).distance;
          if(rd>4.5&&rd<13&&!nearBuilding(xx,zz,2)&&!inForecourt(xx,zz)){
            const r=hash(xx,zz),h=tileHeight(xx,zz);
            const size=.40+r*.67;
            grassSprays.push([xx,h-.055,zz,size*1.35,size*(.50+cover*.32),size*1.35,r*6.28]);
            if(k%11===0&&r>.55)tufts.push([xx,h-.13,zz,.7+r*.6,.75+r*.65,.7+r*.6,r*6.28]);
          }
        }
        if(habitat&&['forest','wood','scrub'].includes(habitat.kind)&&cover>.40){
          const clusters=Math.round(1+cover*3);
          for(let k=0;k<clusters;k++){
            const cx=px+(hash(px+k*29+6,pz)-.5)*10,cz=pz+(hash(pz+k*31+2,px)-.5)*10;
            for(let j=0;j<4;j++){
              const x=cx+(hash(cx+j*7+3,cz)-.5)*3.1,z=cz+(hash(cz+j*11+5,cx)-.5)*3.1;
              if(nearest(x,z).distance<5.4||!inFeature(x,z,habitat)||nearBuilding(x,z,3)||inForecourt(x,z))continue;
              const v=hash(x+13,z-8),s=.42+v*.78;
              shrubs.push([x,tileHeight(x,z)-.13,z,s*1.6,s*(.9+cover*.5),s*1.5,v*6.28]);
            }
          }
        }
      }
      if(!habitat||roadDistance<8||nearBuilding(px,pz,5)||inForecourt(px,pz))continue;
      const h=tileHeight(px,pz),r=hash(px+2,pz);
      if(stride===1&&roadDistance<32&&['forest','wood','scrub'].includes(habitat.kind)){
        for(let k=0;k<5;k++){
          const xx=px+(hash(px+k*19,pz+11)-.5)*11,zz=pz+(hash(pz+k*23,px+9)-.5)*11;
          if(nearest(xx,zz).distance<5||!inFeature(xx,zz,habitat)||nearBuilding(xx,zz,3))continue;
          const v=hash(xx,zz),size=.65+v*1.35;
          scrubSprays.push([xx,tileHeight(xx,zz)-.10,zz,size*1.45,size*1.6,size*1.45,v*6.28]);
        }
      }
      // These are illustrative habitats, not recorded animal sightings.
      // Keep anchors off the road and stable across tile reloads.
      if(stride===1&&roadDistance>=12&&roadDistance<38){
        const site=[px,h,pz],v=hash(px+43,pz-27),kind=habitat.kind;
        if(h<1450&&['meadow','scrub','forest','wood'].includes(kind)&&v>.985&&wildlifeSites.hare.length<8)
          wildlifeSites.hare.push(site);
        if(h<1700&&['forest','wood','meadow','scrub'].includes(kind)&&v>.962&&wildlifeSites.buzzard.length<8)
          wildlifeSites.buzzard.push(site);
        if(h<1850&&['meadow','scrub','scree','bare_rock'].includes(kind)&&v>.948&&wildlifeSites.kestrel.length<8)
          wildlifeSites.kestrel.push(site);
      }
      if(['forest','wood','orchard'].includes(habitat.kind)&&h<(region==="albula"?2200:1600)){
        if(useCanopy)continue;
        // Jittered groups follow the mapped woodland. Orchard spacing is wider
        // and more regular, while forest gaps follow a larger moisture field.
        const orchard=habitat.kind==='orchard',patch=landNoise(px/85,pz/85);
        const count=orchard||stride!==1?1:Math.round(2+patch*5);
        for(let k=0;k<count;k++){
          const xx=k?px+(hash(px+k*13,pz+7)-.5)*10:px,
            zz=k?pz+(hash(pz+k*17,px+3)-.5)*10:pz;
          if(!inFeature(xx,zz,habitat)||viewDistance(xx,zz)<8||nearBuilding(xx,zz,5))continue;
          const v=hash(xx+2,zz+9),y=tileHeight(xx,zz),a=hash(zz+3,xx)*Math.PI*2;
          const moisture=landNoise(xx/130-9,zz/130+4);
          const pineShare=region==="albula"?clamp(.48+(y-950)/1750+(1-moisture)*.12,.42,.98):clamp(.16+(y-950)/1700+(1-moisture)*.24,.10,.62);
          // The documented Bédoin cedar forest lies at roughly 800–1000 m.
          // Its exact species boundaries are not surveyed here.
          const cedarZone=region==="ventoux"&&y>780&&y<1050&&Math.hypot((xx-6400)*.8,zz+900)<5500&&zz>-5400;
          if(!orchard&&cedarZone&&landNoise(xx/310+7,zz/310-8)>.53&&v>.44)
            cedars.push([xx,y,zz,6.1+v*2.6,8.0+v*4.7,a]);
          else if(region==="ventoux"&&!orchard&&y<700&&landNoise(xx/195+12,zz/195-5)>.54&&v>.49)
            aleppos.push([xx,y,zz,6.2+v*3.4,6.8+v*5.2,a]);
          else if(!orchard&&y>800&&v>1-pineShare)
            pines.push([xx,y,zz,4.7+v*2.2,8.0+v*5.6,a]);
          else {
            const beech=!orchard&&y>850&&y<1550&&moisture>.39;
            const oak=orchard||y<850||(moisture<.43&&hash(zz,xx)>.30);
            broad[beech?2:Number(oak)].push([xx,y,zz,orchard?3.5+v:4.7+v*3.5,
              orchard?4.3+v*1.6:beech?9.2+v*5.8:6.4+v*6.2,a]);
          }
        }
      }else if((habitat.kind==='scrub'&&r>.49)||(habitat.kind==='meadow'&&r>.94))
        shrubs.push([px,h,pz,.9+r*1.5,1.1+r*1.3,.9+r*1.5,r*6.28]);
      else if(['scree','bare_rock'].includes(habitat.kind)&&r>.70){
        const gx=(tileHeight(px+1,pz)-tileHeight(px-1,pz))*.5,
          gz=(tileHeight(px,pz+1)-tileHeight(px,pz-1))*.5;
        chalk.push([px,h-.04,pz,.22+r*.55,.16+r*.28,.29+r*.52,r*6.28,[-gx,1,-gz]]);
      }
    }
    for(const f of land.filter(f=>f.kind==='vineyard')){
      let best=0,angle=0;
      for(let i=1;i<f.ring.length;i++){
        const a=f.ring[i-1],b=f.ring[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len>best){best=len;angle=Math.atan2(b[1]-a[1],b[0]-a[0]);}
      }
      const c=Math.cos(angle),s=Math.sin(angle);
      for(let x=Math.max(x0,f.box[0]);x<Math.min(x1,f.box[2]);x+=3.5)
        for(let z=Math.max(z0,f.box[1]);z<Math.min(z1,f.box[3]);z+=3.5){
          const across=(-x*s+z*c)/2.8,phase=across-Math.floor(across);
          if(phase>.45||!inFeature(x,z,f)||nearest(x,z).distance<7||nearBuilding(x,z,2))continue;
          vines.push([x,tileHeight(x,z)+.85,z,2.1,1.35,.48,-angle]);
        }
    }
    function instances(geo,material,list,treeKind=null){
      if(region==='albula')list=list.filter(row=>railDistance(row[0],row[2])>2.6);
      if(!list.length)return;
      // Spatial batches allow the renderer to reject trees behind the rider.
      const cells=new Map(),cellSize=geo===coverForms.turf?40:200,o=new THREE.Object3D();
      for(const entry of list){
        const k=list.length<400?'all':Math.floor(entry[0]/cellSize)+','+Math.floor(entry[2]/cellSize);
        if(!cells.has(k))cells.set(k,[]);cells.get(k).push(entry);
      }
      for(const entries of cells.values()){
        const m=new THREE.InstancedMesh(geo,material,entries.length);
        m.receiveShadow=true;m.userData.sharedGeometry=true;
        // The small fragments fade in the surface shader. Their unfaded
        // depth material must not cast distant shadows after they disappear.
        if(stride===1&&treeKind&&entries.some(([x,,z])=>nearest(x,z).distance<65))m.castShadow=true;
        entries.forEach(([x,y,z,sx,sy,sz,a,normal,color],i)=>{
          o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(0,a,0);
          if(normal){
            const tilt=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),
              new THREE.Vector3(...normal).normalize());
            o.quaternion.premultiply(tilt);
          }
          o.updateMatrix();m.setMatrixAt(i,o.matrix);
          if(geo===limestoneGeo||geo===gravelGeo){
            const t=hash(x+17,z+31),shade=.79+t*.30;
            m.setColorAt(i,new THREE.Color(shade*(1+t*.035),shade,shade*(1-t*.045)));
          }
          if(color!==undefined)m.setColorAt(i,new THREE.Color(color));
          if(treeKind&&nearest(x,z).distance<80){
            const groundY=tileHeight(x,z);
            nearTrees.addEntry({mesh:m,index:i,worldPosition:[x,groundY,z],width:2*Math.max(sx,sz),
              height:y+sy-groundY,rotation:o.quaternion,biome:region==='albula'?'Alps':'Provence',sourceKind:'exact-'+treeKind,owner:group});
          }
        });m.computeBoundingSphere();group.add(m);
      }
    }
    function plantLibraryRows(list,groupType,plant=false,grass=false,register=true){
      const buckets=new Map(),o=new THREE.Object3D(),names=['fescue','tufted-hairgrass','cocksfoot','ryegrass'];
      for(const row of list){
        const [x,y,z,sx,sy,sz,a]=row,dist=distToRoad(x,z);
        if(region==='albula'&&railDistance(x,z)<2.6+(plant?0:Math.max(sx,sz)*.25))continue;
        const species=grass?names[Math.floor(hash(x+12,z-9)*names.length)]:
          plant?(region==="albula"?(y>1900?(hash(x,z)>.5?"dwarf-pine":"juniper"):
            hash(x,z)>.55?"hazel":"dogwood"):ventouxUnderstorySpecies(x,z,y,habitatAt(x,z)?.kind)):
          (region==="albula"?(groupType==="pine"?
            (y>1700&&hash(x,z)>.30?"larch":hash(x,z)>.47?"spruce":"fir"):
            (hash(x,z)>.70?"maple":hash(z,x)>.65?"birch":"beech")):ventouxTreeSpecies(groupType,x,z,y));
        const level=plant?(dist<40?'mid':'far'):
          region==='albula'?(stride===1&&dist<80?'mid':stride===1&&dist<450?'far':'distant'):
          (stride===1&&dist<160?'mid':'far');
        const variant=!plant&&level==='mid'?Number(hash(x+37,z-19)>.5):0;
        const cell=region==='albula'?(level==='mid'?220:550):(level==='mid'?110:300);
        const key=species+':'+level+':'+variant+':'+Math.floor(x/cell)+','+Math.floor(z/cell);
        if(!buckets.has(key))buckets.set(key,{species,level,variant,rows:[]});
        buckets.get(key).rows.push(row);
      }
      for(const {species,level,variant,rows} of buckets.values()){
        const model=flora.model(species,level,plant,variant);
        const wood=model.trunk.getAttribute('position').count?
          new THREE.InstancedMesh(model.trunk,model.trunkMaterial,rows.length):null;
        const crown=new THREE.InstancedMesh(model.crown,model.crownMaterial,rows.length);
        for(const m of [wood,crown])if(m){
          m.userData.sharedGeometry=true;m.receiveShadow=true;
          m.castShadow=stride===1&&level==='mid'&&!grass&&rows.some(r=>distToRoad(r[0],r[2])<55);
        }
        rows.forEach(([x,y,z,sx,sy,sz,a],i)=>{
          const width=grass?sx*.42:plant?sx*1.65:sx,
            height=grass?sy*.25:plant?sy*1.15:sy,depth=grass?sz*.42:plant?sz*1.65:sz;
          o.position.set(x,y-(plant?.055:.12),z);o.rotation.set(0,a,0);
          o.scale.set(width/model.width,height/model.height,depth/model.width);o.updateMatrix();
          crown.setMatrixAt(i,o.matrix);if(wood)wood.setMatrixAt(i,o.matrix);
          const shade=.94+hash(x+13,z-8)*.15,warm=hash(x-6,z+12)-.5,
            c=new THREE.Color(shade*(1+warm*.14),shade*(1+warm*.04),shade*(1-warm*.15));
          crown.setColorAt(i,c);if(wood)wood.setColorAt(i,c);
          if(!plant&&register&&stride===1&&viewDistance(x,z)<80)
            nearTrees.addEntry({mesh:crown,trunk:wood,index:i,worldPosition:[x,y-.12,z],
              width,height,rotation:o.quaternion,biome:region==='albula'?'Alps':'Provence',type:species,tint:[c.r,c.g,c.b],
              sourceKind:'exact-'+(['pine','fir','spruce','cedar'].includes(species)?'pine':'broadleaf'),
              owner:group});
        });
        for(const m of [wood,crown])if(m){m.computeBoundingSphere();group.add(m);}
      }
    }
    function distToRoad(x,z){return viewDistance(x,z);}
    function plantTrees(kind,variant,list,register=true){
      if(region==='albula')list=list.filter(([x,,z,w])=>railDistance(x,z)>2.6+w*.25);
      if(flora.available&&(register||list===saplings)){
        const groupType=kind==='pine'?['pine','cedar','aleppo'][variant]:['broad','oak','beech'][variant];
        plantLibraryRows(list.map(treeRowToPlantRow),groupType,false,false,register);return;
      }
      const cells=new Map(),o=new THREE.Object3D(),fallbackCellOptions={stride,registered:register,count:list.length};
      for(const row of list){
        const detailed=register&&stride===1&&nearest(row[0],row[2]).distance<105;
        const k=nativeFallbackCellKey(row[0],row[2],fallbackCellOptions)+':'+Number(detailed);
        if(!cells.has(k))cells.set(k,[]);cells.get(k).push(row);
      }
      for(const rows of cells.values()){
        const detailed=register&&stride===1&&nearest(rows[0][0],rows[0][2]).distance<105;
        const form=detailed?detailedTreeForms[kind][variant]:treeForms[kind][variant];
        const mesh=new THREE.InstancedMesh(form.geometry,form.material,rows.length);
        mesh.userData.sharedGeometry=true;mesh.receiveShadow=true;
        mesh.castShadow=stride===1&&rows.some(([x,,z])=>nearest(x,z).distance<65);
        // Small, angled leaf sprays break up the close canopy silhouette. The
        // near-tree replacement hides both layers together as the rider moves.
        const sprays=detailed&&register?new THREE.InstancedMesh(
            kind==='pine'?(variant===1?cedarFoliageGeo:variant===2?broadFoliageGeo:pineFoliageGeo):broadFoliageGeo,foliageMaterials[kind==='pine'?1:0],rows.length):null;
        if(sprays){sprays.userData.sharedGeometry=true;sprays.receiveShadow=true;sprays.castShadow=mesh.castShadow;}
        rows.forEach(([x,y,z,width,height,angle,depth=width],i)=>{
          o.position.set(x,y-form.minY*height/form.height-.12,z);o.rotation.y=angle;
          const coreWidth=detailed?(variant?.43:.64):1,coreHeight=detailed?(variant?.74:.84):1;
          o.scale.set(width/form.width*coreWidth,height/form.height*coreHeight,depth/form.width*coreWidth);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
          const tint=.84+hash(x,z)*.25;mesh.setColorAt(i,new THREE.Color(tint,tint,tint));
          if(register&&stride===1&&nearest(x,z).distance<85){
            const gx=(tileHeight(x+1,z)-tileHeight(x-1,z))/2,gz=(tileHeight(x,z+1)-tileHeight(x,z-1))/2;
            const radius=clamp(width*.34,.9,3.8);
            treeContacts.push([x,tileHeight(x,z)+.035,z,radius,1,radius,angle,[-gx,1,-gz]]);
            // Understory grows in small groups near some mapped tree crowns.
            // Keep the carriageway, buildings and mapped non-forest clear.
            const habitat=habitatAt(x,z)?.kind;
            if(nearest(x,z).distance<48&&['forest','wood'].includes(habitat)&&hash(x+41,z-19)>.53){
              for(let k=0;k<5;k++){
                const t=hash(x+k*17,z+31)*Math.PI*2,
                  r=width*(.20+hash(x-11,z+k*7)*.34),
                  xx=x+Math.cos(t)*r,zz=z+Math.sin(t)*r;
                if(xx<x0||xx>=x1||zz<z0||zz>=z1||nearest(xx,zz).distance<5.5||
                  nearBuilding(xx,zz,2)||inForecourt(xx,zz)||
                  !['forest','wood'].includes(habitatAt(xx,zz)?.kind))continue;
                const v=hash(xx+3,zz-8),sz=.42+v*.54;
                scrubSprays.push([xx,tileHeight(xx,zz)-.07,zz,sz*1.35,sz*.82,sz*1.35,t]);
              }
            }
          }
          if(sprays){
            o.position.set(x,y+height*(kind==='pine'?(variant===2?.76:.55):.70)-.12,z);
            o.scale.set(width*.49,height*(kind==='pine'?(variant===2?.23:1.04):.28),depth*.49);
            o.updateMatrix();sprays.setMatrixAt(i,o.matrix);
            const tint=hash(x+13,z-8);
            sprays.setColorAt(i,new THREE.Color(.85+tint*.16,.90+tint*.10,.79+tint*.18));
          }
          if(register&&viewDistance(x,z)<80)nearTrees.addEntry({mesh,trunk:sprays,index:i,worldPosition:[x,y-.12,z],
            width,height,rotation:o.quaternion,biome:'Provence',sourceKind:'exact-'+(kind==='pine'?'pine':'broadleaf'),
            type:kind==='pine'?(variant===1?'cedar':null):(variant===1?'oak':variant===2?'beech':null),owner:group});
        });
        mesh.computeBoundingSphere();group.add(mesh);
        if(sprays){sprays.computeBoundingSphere();group.add(sprays);}
      }
    }
    broad.forEach((list,k)=>plantTrees('broad',k,list));
    plantTrees('pine',0,pines);
    plantTrees('pine',1,cedars);
    instances(contactGeo,contactMat,treeContacts);
    plantTrees('pine',2,aleppos);
    plantTrees('broad',1,saplings,false);
    instances(mastGeo,mastRedMat,mastRed);instances(mastGeo,mastWhiteMat,mastWhite);
    // Scale low-volume Vride tree forms for understory and vines. Their broken
    // silhouettes remain visible in the middle distance.
    if(flora.available){
      const close=[],far=[];
      for(const row of shrubs)(stride===1&&distToRoad(row[0],row[2])<125?close:far).push(row);
      plantLibraryRows(close,'shrub',true,false,false);
      plantTrees('broad',1,far.map(([x,y,z,sx,sy,sz,a])=>[x,y,z,sx*1.7,sy*1.2,a,sz*1.7]),false);
    }else plantTrees('broad',1,shrubs.map(([x,y,z,sx,sy,sz,a])=>[x,y,z,sx*1.7,sy*1.2,a,sz*1.7]),false);
    instances(rockGeo,stone,rocks);
    instances(trunkGeo,bark,deadwood);
    instances(trunkGeo,new THREE.MeshStandardMaterial({color:0xbda179,roughness:1}),cutEnds);
    plantTrees('broad',0,vines.map(([x,y,z,sx,sy,sz,a])=>[x,y-.85,z,sx*1.2,sy*1.1,a,sz*1.8]),false);
    instances(tuftGeo,tuftMat,tufts);
    instances(vergeGeo,vergeGrass,grassSprays);
    if(flora.available&&stride===1){
      const detailed=[],other=[];
      for(const row of scrubSprays){
        const [x,,z]=row;
        (distToRoad(x,z)<58&&hash(x+31,z-18)>.69?detailed:other).push(row);
      }
      plantLibraryRows(detailed,'shrub',true,false,false);instances(vergeGeo,vergeScrub,other);
      const grasses=[],rest=[];
      for(const row of coverLists.turf){
        const [x,,z]=row;
        (distToRoad(x,z)<25&&hash(x-21,z+14)>.94?grasses:rest).push(row);
      }
      coverLists.turf=rest;plantLibraryRows(grasses,'grass',true,true,false);
    }else instances(vergeGeo,vergeScrub,scrubSprays);
    for(const k of Object.keys(coverLists))instances(coverForms[k],coverMaterial,coverLists[k]);
    if(region==='ventoux'&&karstSites.length){
      const patch=makeKarstPatches(THREE,karstSites,{
        heightAt:tileHeight,
        clearAt:(x,z)=>x>x0+1&&x<x1-1&&z>z0+1&&z<z1-1&&
          nearest(x,z).distance>5.1&&!nearBuilding(x,z,3)&&
          (!habitatAt(x,z)||['bare_rock','scree'].includes(habitatAt(x,z).kind)),
        appearanceAt:(x,z,y)=>{
          const habitat=habitatAt(x,z)?.kind,dx=(tileHeight(x+1,z)-tileHeight(x-1,z))*.5,
            dz=(tileHeight(x,z+1)-tileHeight(x,z-1))*.5,
            a=terrainAppearance(x,z,y,Math.hypot(dx,dz),habitat);
          const c=colour.clone().copy(soil).lerp(rock,a.rock).multiplyScalar(a.brightness);
          return {color:[c.r,c.g,c.b],rock:a.rock,grass:.52};
        },
        uvAt:(x,z)=>[(x-x0)/1000,1-(z-z0)/1000]
      });
      if(patch){
        const surface=new THREE.Mesh(patch,groundMesh.material);surface.receiveShadow=true;
        surface.userData.ventouxBorrowedMaterial=true;surface.userData.placementGround=true;group.add(surface);
      }
    }
    instances(limestoneGeo,limestone,chalk);
    instances(gravelGeo,gravelMaterial,gravel);
    instances(wallBlockGeo,wallBlockMaterial,wallBlocks);
    if(shadeTexture)shadeTexture.needsUpdate=true;
    function pathBlocked(x,z,ignore){return (region==='albula'&&railDistance(x,z)<3)||pavedPlacementBlocked(placementPaths,x,z,ignore);}
    scene.add(group);return {spec,heights,group,wildlifeSites,stride,step,N,transitionSides,
      heightAt:tileHeight,habitatAt,pathBlocked,terraceTables,mappedLand:land,
      terrainGeometry:g,terrainColors:seam?.colors??roadSupport?.colors??colors,terrainRock:seam?.rock??roadSupport?.rock??rockWeights,terrainGrass:seam?.grass??roadSupport?.grass??grassWeights,transitions:[],nativeEdge:seam?{side:seam.side,addedTriangles:seam.addedTriangles,edgeSamples:seam.edgeIndices.length}:null};
  }
  function refreshTransitions(){
    const id=(x,y)=>String(x).padStart(4,"0")+"_"+String(y).padStart(4,"0");
    for(const t of loaded.values()){
      const [west,,,north]=t.spec.bounds,ix=Math.floor(west/1000),iy=Math.floor(north/1000);
      t.transitionSides.forEach((side,k)=>{
        const exposed=!loaded.has(id(ix+side.dx,iy+side.dy));
        let mesh=t.transitions[k];
        if(exposed&&!mesh){
          const p=t.terrainGeometry.attributes.position,n=t.terrainGeometry.attributes.normal;
          const edge=side.indices.map(i=>({x:p.getX(i),y:p.getY(i),z:p.getZ(i),
            normal:[n.getX(i),n.getY(i),n.getZ(i)],color:Array.from(t.terrainColors.slice(i*3,i*3+3)),
            rock:t.terrainRock[i],grass:t.terrainGrass[i]}));
          mesh=makeTerrainTransition(THREE,edge,side.out,(x,z)=>context.surfaceAt(x,z),terrainMaterial,(x,z,y)=>{
            const nr=nearest(x,z),w=roadGroundWeight(x,z,nr.distance);return y+(nr.height-.18-y)*w;
          });
          if(mesh){t.transitions[k]=mesh;t.group.add(mesh);}
        }
        if(mesh)mesh.visible=exposed;
      });
    }
  }
  const nativeStartReadiness=createNativeStartReadiness();
  let nativeContextReady=false;
  context.onReady(()=>{nativeContextReady=true;refreshTransitions();needsRender=true;});
  async function load(spec){
    if(loaded.has(spec.id)||pending.has(spec.id))return;pending.add(spec.id);
    try{
      const stride=detailWanted.get(spec.id)||1;
      const meta=canopyTiles.get(spec.id);
      const canopyPromise=meta&&meta.validFraction>=.98?
        (canopyProvider?canopyProvider(meta):fetch(new URL('canopy/'+spec.id+'.u40',base)).then(r=>{
          if(!r.ok)throw Error('Vegetatietegel ontbreekt');return r.arrayBuffer();
        })).then(async buffer=>{
          return {...meta,peaks:decodeCanopyTile(buffer,meta.count)};
        }).catch(error=>{console.warn('Geschatte vegetatie voor tegel:',spec.id,error);return null;}):Promise.resolve(null);
      let buf,gridStep=step,packedImage=null;
      if(!tileProvider&&stride===1&&typeof DecompressionStream!=='undefined'){
        try{
          const fine=await fetch(new URL('../refined/'+spec.id+'.u16z',terrainBase));
          if(!fine.ok||!fine.body)throw Error('Fijne tegel ontbreekt');
          const decoded=await new Response(fine.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
          if(decoded.byteLength!==501*501*2)throw Error('Ongeldige fijne tegel');
          buf=decoded;gridStep=2;
        }catch(error){console.warn('Terugval naar 5 m-terrein:',spec.id,error);}
      }
      if(!buf){
        if(tileProvider){
          const tile=await tileProvider(spec.id);buf=tile.height;
          packedImage=tile.image;
        }else{
          const response=await fetch(new URL('tiles/'+spec.id+'.u16',terrainBase));
          if(!response.ok)throw Error('Terreintegel ontbreekt '+spec.id);
          buf=await response.arrayBuffer();
        }
      }
      const count=1000/gridStep+1;
      if(buf.byteLength!==count*count*2)throw Error('Onjuiste tegelgrootte');
      const [canopy,,nativeEdge]=await Promise.all([canopyPromise,flora.ready,summitEdgeFor(spec,buf,stride,gridStep)]);
      if(!wanted.has(spec.id))return;
      const view=new DataView(buf),h=new Uint16Array(count*count);for(let i=0;i<h.length;i++)h[i]=view.getUint16(i*2,true);
      if(packedImage&&orthoTiles.has(spec.id))tileImages.set(spec.id,URL.createObjectURL(packedImage));
      loaded.set(spec.id,buildTile(spec,h,stride,gridStep,canopy,nativeEdge));
      context.setTile(spec,true);refreshTransitions();renderer.shadowMap.needsUpdate=true;needsRender=true;treeLayoutChanged=true;
    }catch(error){console.error(error);}finally{const unused=tileImages.get(spec.id);if(unused){URL.revokeObjectURL(unused);tileImages.delete(spec.id);}pending.delete(spec.id);pump();}
  }
  function pump(){
    while(pending.size<2&&queue.length){
      const spec=queue.shift();
      if(wanted.has(spec.id)&&!loaded.has(spec.id)&&!pending.has(spec.id))load(spec);
    }
  }
  // Wildlife follows local habitat anchors. Paths are illustrative.
  const wildlife=[],faunaAnchors={},fallbackBirds=[];
  const birdMat=new THREE.MeshStandardMaterial({color:0x514b42,side:THREE.DoubleSide});
  const wing=new THREE.BufferGeometry();
  wing.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,.7,.04,-.15,1.1,0,.17,0,0,0,1.1,0,.17,.35,0,.22],3));
  wing.computeVertexNormals();
  for(const species of ['buzzard','kestrel']){
    const body=new THREE.Group(),left=new THREE.Mesh(wing,birdMat),right=new THREE.Mesh(wing,birdMat);
    left.scale.x=-1;body.add(left,right);body.scale.setScalar(species==='buzzard'?.56:.33);
    body.visible=false;scene.add(body);fallbackBirds.push({species,body,left,right});
  }
  for(const species of ['buzzard','kestrel','hare'])roadsideModels.request(species).then(template=>{
    if(!template)return;
    const actor=roadsideModels.mount(species,85);if(!actor)return;
    actor.body.visible=false;scene.add(actor.body);wildlife.push({species,actor});
  }).catch(error=>console.warn('Ventoux fauna:',species,error));
  function faunaAnchor(species){
    const c=camera.position,old=faunaAnchors[species],distance=p=>Math.hypot(p[0]-c.x,p[2]-c.z);
    const limit=species==='hare'?160:330;
    if(old&&distance(old)<limit&&ground(old[0],old[2])!==null)return old;
    let best=null,score=Infinity;
    for(const tile of loaded.values())for(const p of tile.wildlifeSites[species]){
      const d=distance(p);
      if(d<score&&d<limit&&ground(p[0],p[2])!==null){best=p;score=d;}
    }
    faunaAnchors[species]=best;return best;
  }
  function placeBird(body,species,anchor,t){
    const p=wildlifeFlight(species,t,anchor),floor=ground(p.x,p.z);
    body.position.set(p.x,Math.max(p.y,Number.isFinite(floor)?floor+12:p.y),p.z);
    body.rotation.set(0,p.yaw,p.roll);
  }
  let bearing=NaN,windSpeed=NaN;
  function setWind(from,speed){
    if(bearing===from&&windSpeed===speed)return;
    bearing=from;windSpeed=speed;
    const a=from*Math.PI/180;windVector.value.set(-Math.sin(a),Math.cos(a));windStrength.value=Math.min(.09,.008*speed);
    skyWind.set(-Math.sin(a)*speed,Math.cos(a)*speed);
  }
  setWind(0,2);
  let visible=false,lastTile='';
  function unload(id,t){
    nearTrees.removeOwner(t.group);facadeShadowCompactor.removeOwner(t.group);treeLayoutChanged=true;scene.remove(t.group);context.setTile(t.spec,false);
    t.group.traverse(o=>{if(o.userData.albulaSharedBatch)o.dispose();
      if(o.geometry&&!o.userData.sharedGeometry&&! [treeGeo,farCrownGeo,boxGeo,pineGeo,broadCrownGeo,pineCrownGeo,farPineGeo,broadFoliageGeo,pineFoliageGeo,railGeo,rockGeo,trunkGeo,mastGeo,signGeo,tuftGeo,limestoneGeo].includes(o.geometry))o.geometry.dispose();
      const owned=o.material?.userData;
      if(!o.userData.ventouxBorrowedMaterial&&(owned?.ventouxOwnedTexture||owned?.ventouxOwnedCanopy)){
        owned.ventouxOwnedTexture?.dispose();owned.ventouxOwnedCanopy?.dispose();o.material.dispose();
      }});
    loaded.delete(id);refreshTransitions();
  }
  function stream(x,z){
    const ix=Math.floor((origin[0]+x)/1000),iy=Math.floor((origin[1]-z)/1000)+1,k=ix+','+iy;
    if(k===lastTile)return;lastTile=k;
    wanted=new Set();detailWanted=new Map();const candidates=[];
    const radius=graphics.streamRadius??(region==="albula"?2:window.innerWidth<900?2:3);
    for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){
      const id=String(ix+dx).padStart(4,'0')+'_'+String(iy+dy).padStart(4,'0'),t=tileIndex.get(id);
      if(t){const ring=Math.max(Math.abs(dx),Math.abs(dy));wanted.add(id);detailWanted.set(id,ring===0?1:ring===1?2:4);candidates.push({spec:t,d:dx*dx+dy*dy});}
    }
    for(const [id,t] of loaded)if(!wanted.has(id)||t.stride>detailWanted.get(id))unload(id,t);
    queue=candidates.sort((a,b)=>a.d-b.d).map(c=>c.spec);pump();
  }
  let lookYaw=0,lookPitch=0,drag=null,trainCab=null,trainLights=null,trainView=false;
  function setTrainView(enabled){
    if(trainView===enabled)return;
    trainView=enabled;
    if(enabled&&!trainCab){trainCab=createTrainCab(THREE);camera.add(trainCab);}
    if(trainCab)trainCab.visible=enabled;
    if(!enabled)trainLights?.forEach(light=>{light.intensity=0;});
    environment?.setTrainView?.(enabled);
  }
  const lookTarget=new THREE.Vector3();
  function aim(){
    camera.lookAt(lookTarget);camera.rotateY(lookYaw);camera.rotateX(lookPitch);
  }
  function look(yaw,pitch){
    lookYaw=(lookYaw+yaw)%(Math.PI*2);lookPitch=clamp(lookPitch+pitch,-.7,.7);aim();needsRender=true;
    canvas.setAttribute('aria-label',`3D-rit, kijkrichting ${Math.round(lookYaw*180/Math.PI)} graden`);
  }
  function resetLook(){lookYaw=0;lookPitch=0;aim();needsRender=true;
    canvas.setAttribute('aria-label','3D-rit, kijkrichting 0 graden');}
  if(!sharedRenderer)canvas.addEventListener('pointerdown',e=>{
    if(!visible)return;
    drag=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);
  });
  if(!sharedRenderer)canvas.addEventListener('pointermove',e=>{
    if(!drag||drag[0]!==e.pointerId)return;
    look(-(e.clientX-drag[1])*.004,-(e.clientY-drag[2])*.004);
    drag=[e.pointerId,e.clientX,e.clientY];
  });
  const stopDrag=()=>{drag=null;};
  if(!sharedRenderer){
    canvas.addEventListener('pointerup',stopDrag);canvas.addEventListener('pointercancel',stopDrag);
    canvas.addEventListener('lostpointercapture',stopDrag);canvas.addEventListener('dblclick',resetLook);
  }
  function seek(route,d){
    setTrainView(false);
    const a=sampleRoute(route,d),b=sampleRoute(route,Math.min(route.lengthMeters,d+9)),c=sampleRoute(route,Math.min(route.lengthMeters,d+20));
    if(!a||a.height===null)return;
    const previous=sampleRoute(route,Math.max(0,d-9));
    const dx=(b.point[0]-a.point[0])||0,dz=(b.point[1]-a.point[1])||0;
    const vx=Math.hypot(dx,dz)>.01?dx:a.point[0]-previous.point[0],
      vz=Math.hypot(dx,dz)>.01?dz:a.point[1]-previous.point[1],len=Math.hypot(vx,vz)||1;
    camera.position.set(a.point[0]+vz/len*.65,a.height+1.65,a.point[1]-vx/len*.65);
    if(Math.hypot(c.point[0]-a.point[0],c.point[1]-a.point[1])<.01)
      lookTarget.set(a.point[0]+vx,a.height+1.45,a.point[1]+vz);
    else lookTarget.set(c.point[0],c.height+1.45,c.point[1]);
    aim();stream(a.point[0],a.point[1]);needsRender=true;
  }
  function seekPosition(x,y,z){
    // Free ride retraces have temporary graph IDs; preserve the active native
    // scenery and stream against the actual rider position instead.
    setTrainView(false);camera.position.set(x,y+1.65,z);stream(x,z);needsRender=true;
  }
  function seekRail(p,ahead,reverse=false){
    setTrainView(true);
    const sign=reverse?-1:1;
    camera.position.set(p.x,p.y+2.85,p.z);
    if(Math.hypot(ahead.x-p.x,ahead.z-p.z)<.01)
      lookTarget.set(p.x+sign*p.dx*20,p.y+2.7,p.z+sign*p.dz*20);
    else lookTarget.set(ahead.x,ahead.y+2.7,ahead.z);
    aim();stream(p.x,p.z);needsRender=true;
    if(p.tunnel&&!trainLights){
      trainLights=[new THREE.PointLight(0xffe6bc,0,30,2),new THREE.PointLight(0xffe6bc,0,30,2)];
      trainLights.forEach(light=>scene.add(light));
    }
    if(trainLights)trainLights.forEach((light,i)=>{
      const d=(i?18:-5)*sign;
      light.position.set(p.x+p.dx*d,p.y+3.8,p.z+p.dz*d);
      light.intensity=p.tunnel?90:0;
    });
  }
  const shadowCenter=new THREE.Vector3(Infinity,Infinity,Infinity);
  function render(playing=true){if(!visible)return;
    const now=performance.now();
    // Pausing stops full-rate rendering. Still refresh periodically for assets
    // that finish loading asynchronously and for a resized canvas.
    if(!sharedRenderer&&!playing&&!needsRender&&now-lastDraw<500&&canvas.width===Math.round(canvas.clientWidth*renderer.getPixelRatio())&&
      canvas.height===Math.round(canvas.clientHeight*renderer.getPixelRatio()))return;
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    if(!sharedRenderer&&(canvas.width!==Math.round(w*renderer.getPixelRatio())||canvas.height!==Math.round(h*renderer.getPixelRatio()))){
      renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    const t=performance.now()/1000;windTime.value=t;environment?.update?.(now,playing,camera.position);
    if(shadowCenter.distanceToSquared(camera.position)>36){
      shadowCenter.copy(camera.position);
      sun.target.position.set(camera.position.x,camera.position.y-1,camera.position.z);
      sun.position.copy(sun.target.position).add(sunVector);
      renderer.shadowMap.needsUpdate=true;
    }
    context.updateWoodland(camera.position.x,camera.position.z,nativeWoodlandDetail,contextWoodlandView(camera,canvas.width,canvas.height));
    nearTrees.update(camera.position.x,camera.position.z,{force:treeLayoutChanged});treeLayoutChanged=false;
    balanceNearTrees();
    for(const {species,actor} of wildlife){
      const site=faunaAnchor(species);actor.body.visible=!!site;
      if(!site)continue;
      actor.animate(t,0);
      if(species==='hare'){
        const p=harePose(t,site),y=ground(p.x,p.z);
        actor.body.visible=Number.isFinite(y)&&nearest(p.x,p.z).distance>8;
        if(region==='albula'&&railDistance(p.x,p.z)<3)actor.body.visible=false;
        if(actor.body.visible){actor.body.position.set(p.x,y,p.z);actor.body.rotation.y=p.yaw;}
      }else placeBird(actor.body,species,site,t);
    }
    for(const {species,body,left,right} of fallbackBirds){
      const site=faunaAnchor(species);
      body.visible=!!site&&!wildlife.some(w=>w.species===species);
      if(!body.visible)continue;
      placeBird(body,species,site,t);
      const flap=Math.sin(t*5)*.16*(.5+.5*Math.sin(t*.7));
      right.rotation.z=flap;left.rotation.z=-flap;
    }
    sky.update(t,sunVector,skyWind,externalCloudiness,externalNight,externalHaze);
    facadeShadowCompactor.render(renderer,scene,camera,sun);lastDraw=now;needsRender=false;return true;
  }
  let nativeWoodlandDetail=85;
  let sharedNativeLife=null;
  const placements=createVentouxPlacements(THREE,scene,{offset:[0,0],tileAt,tiles:loaded,nearest});
  let placementStartKey='',placementStartupRequired=false;
  const startupPlacementSettled=()=>nativePlacementTilesSettled({contextReady:nativeContextReady,queue,pending,wanted:detailWanted,loaded});
  let hostBike=null,localBike=null,bikePairs=[],hostCameraChild=null,cameraPairs=[];
  function renderExternal(hostCamera,bike,offset,lighting={},placement=null,playing=true){
    if(!sharedRenderer||!visible)return false;
    const startup=performance.now();
    if(!trainView){
      camera.copy(hostCamera,false);
      camera.far=140000;camera.updateProjectionMatrix();
      camera.position.x-=offset[0];camera.position.z-=offset[1];
    }else{
      camera.fov=hostCamera.fov;camera.aspect=hostCamera.aspect;camera.updateProjectionMatrix();
      trainCab?.setSpeed?.(lighting.speedMps);
    }
    camera.updateMatrixWorld(true);
    const cockpit=trainView?null:hostCamera.children[0]??null;
    if(cockpit!==hostCameraChild){
      for(const [a,b] of cameraPairs)if(a===hostCameraChild)camera.remove(b);
      hostCameraChild=cockpit;cameraPairs=[];
      if(cockpit){
        const clone=cockpit.clone(true),source=[],copy=[];
        cockpit.traverse(o=>source.push(o));clone.traverse(o=>copy.push(o));
        cameraPairs=source.map((o,i)=>[o,copy[i]]);camera.add(clone);
      }
    }
    for(const [a,b] of cameraPairs){
      b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.scale.copy(a.scale);b.visible=a.visible;
    }
    if(lighting.sunDirection){
      sunVector.copy(lighting.sunDirection).normalize().multiplyScalar(1000);
      sun.position.copy(sun.target.position).add(sunVector);
    }
    if(Number.isFinite(lighting.sunIntensity))sun.intensity=lighting.sunIntensity;
    if(Number.isFinite(lighting.hemiIntensity))hemi.intensity=lighting.hemiIntensity;
    // The global golden-hour preset is strongly orange. Limestone and asphalt
    // need a neutral daylight response in this landscape. Keep the night tint.
    externalNight=clamp(Number(lighting.night)||0,0,1);
    const daylight=1-externalNight;
    if(lighting.sunColor)sun.color.copy(lighting.sunColor).lerp(daylightWhite,.56*daylight);
    if(Number.isFinite(lighting.hemiIntensity))hemi.intensity=lighting.hemiIntensity*(1+.28*daylight);
    if(lighting.hemiSky)hemi.color.copy(lighting.hemiSky);
    if(lighting.hemiGround)hemi.groundColor.copy(lighting.hemiGround).lerp(daylightGround,.45*daylight);
    externalCloudiness=clamp(Number(lighting.cloudiness)||1,0,3);
    if(surfaceWeather&&lighting.surfaceWeather)surfaceWeather.apply(lighting.surfaceWeather);
    if(Number.isFinite(lighting.fogDensity))scene.fog.density=clamp(lighting.fogDensity*.09,.000012,.00065);
    if(lighting.fogColor){scene.background.copy(lighting.fogColor);scene.fog.color.copy(lighting.fogColor);externalHaze=lighting.fogColor;}
    if(sharedHeadlamp)syncRideHeadlamp(sharedHeadlamp,trainView?null:lighting.headlamp,offset);
    const root=trainView?null:bike?.root;
    if(root!==hostBike){
      if(localBike)scene.remove(localBike);
      hostBike=root;localBike=root?.clone(true)??null;bikePairs=[];
      if(localBike){
        const source=[],copy=[];root.traverse(o=>source.push(o));localBike.traverse(o=>copy.push(o));
        bikePairs=source.map((o,i)=>[o,copy[i]]);scene.add(localBike);
      }
    }
    for(const [a,b] of bikePairs){
      b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.scale.copy(a.scale);b.visible=a.visible;
    }
    if(localBike){localBike.position.x-=offset[0];localBike.position.z-=offset[1];}
    if(Number.isFinite(placement?.detail)&&placement.detail!==nativeWoodlandDetail){
      nativeWoodlandDetail=placement.detail;
      nearTrees.setDetail(nativeWoodlandDetail,{treeShadowsEnabled:renderer.shadowMap.enabled,composerEnabled:false});
      treeLayoutChanged=true;
    }
    placements.setOffset(offset);
    const preparingPlacement=region==='albula'&&!trainView&&placement?.prepareStart===true;
    if(preparingPlacement){
      placementStartupRequired=true;
      const next=placements.windowKey(placement?.config);
      if(next!==placementStartKey){placementStartKey=next;nativeStartReadiness.reset();nativeStartReadiness.begin(performance.now());}
    }else if(placementStartupRequired){placementStartupRequired=false;placementStartKey='';}
    placements.update(trainView||preparingPlacement&&(document.hidden||!startupPlacementSettled())?null:placement,camera);
    const placementReady=!preparingPlacement||startupPlacementSettled()&&placements.readyFor(placement?.config);
    // Transfer the original atmosphere only. No cloned clouds, sky or particles.
    // On ownership failure the host renderer gets its objects back before fallback.
    const sharedWeather=lighting.weatherPresentation;
    if(sharedWeather&&!sharedWeather.present(scene,camera,hostCamera)){sky.setVisible(true);return false;}
    sky.setVisible(!sharedWeather);
    try{const presented=render(playing)===true;
      if(document.hidden)nativeStartReadiness.reset();
      else nativeStartReadiness.observe({now:performance.now(),renderMs:performance.now()-startup,sourceReady:!!tileAt(camera.position.x,camera.position.z),
        streamSettled:[...detailWanted].every(([id,stride])=>stride>2||loaded.has(id)&&!pending.has(id)),contextReady:nativeContextReady,presented,placementReady});
      return presented;}catch(error){nativeStartReadiness.reset();sharedWeather?.release?.(scene);sky.setVisible(true);throw error;}
  }
  return {seek,seekPosition,seekRail,render,renderExternal,setWind,look,resetLook,
    invalidatePlacementStart(){nativeStartReadiness.reset();placements.dispose();placementStartKey='';},
    releaseWeatherPresentation(presentation){return presentation?.release?.(scene)??false;},
    diagnostics(){return {position:camera.position.toArray(),direction:camera.getWorldDirection(new THREE.Vector3()).toArray(),
      tile:tileAt(camera.position.x,camera.position.z)?.spec.id??null,loadedTiles:loaded.size,startup:{...nativeStartReadiness.diagnostics(),contextReady:nativeContextReady,pending:pending.size,queued:queue.length,wanted:wanted.size},surfaceWeather:surfaceWeather?.snapshot()??null,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles};},
    ready(){return !!tileAt(camera.position.x,camera.position.z);},
    startStatus(config=null,requirePlacement=false){
      if(document.hidden){nativeStartReadiness.reset();if(requirePlacement){placements.dispose();placementStartKey='';}}
      const status=nativeStartReadiness.status(performance.now());
      if(status==='error'||!requirePlacement)return status;
      if(!startupPlacementSettled())return 'loading';
      if(!config||!placements.readyFor(config)||placementStartKey!==placements.windowKey(config)||status!=='ready')return 'placement';
      return 'ready';
    },
    suspend(){nativeStartReadiness.reset();placements.dispose();setTrainView(false);environment?.suspend?.();visible=false;wanted=new Set();queue=[];lastTile='';for(const [id,t] of loaded)unload(id,t);},
    show(){visible=true;nativeStartReadiness.begin(performance.now());needsRender=true;},hide(){visible=false;nativeStartReadiness.reset();}};
}
