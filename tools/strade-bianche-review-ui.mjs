import * as T from 'three';
import {loadStradeReviewBundle} from '../assets/strade-bianche-review-bundle.mjs';
import {createStradeReviewScene} from '../assets/strade-bianche-review-scene.mjs';
import {habitatTexture} from '../assets/landscape-habitats.js';
import {STRADE_2021} from '../assets/strade-bianche-2021.mjs';
import {makeOpenSky} from '../assets/landscape-sky.js';
import {createRideCloudLayers} from '../assets/ride-cloud-layers.js';

const $=id=>document.getElementById(id);
let renderer;
try{
  renderer=new T.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  $('view').appendChild(renderer.domElement);
}catch(error){$('error').textContent='WebGL kon niet worden gestart. Controleer de browserinstellingen.';throw error;}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.2,1600);
scene.background=new T.Color(0xdacdb3);scene.fog=new T.FogExp2(0xdacdb3,.004);
scene.add(new T.HemisphereLight(0xffefd7,0xa99b86,2.1));
const sun=new T.DirectionalLight(0xffe6bc,2.3);sun.position.set(65,110,-75);scene.add(sun);
const sunDir=sun.position.clone().normalize(),sky=await makeOpenSky(T,scene,sunDir);
const clouds=createRideCloudLayers(T,scene,sunDir,()=>.5);
let owner=null,bundle=null,atlas=null,playing=false,loading=false,pending=null;
let gltfLoader=null;
let nativeKit=null;
function loadKit(){
  nativeKit??=import(new URL('../assets/landscape-objects/strade-kit.mjs',import.meta.url).href);
  return nativeKit;
}
async function loadGltf(bytes){
  gltfLoader??=import('three/addons/loaders/GLTFLoader.js').then(({GLTFLoader})=>new GLTFLoader());
  return (await gltfLoader).parseAsync(bytes,'');
}
let distance=0,wetness=0,seconds=0,last=0,refreshClock=0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rainCount=650,rainPositions=new Float32Array(rainCount*6),drops=[];
let seed=17;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
for(let i=0;i<rainCount;i++)drops.push([(random()-.5)*35,random()*20,(random()-.5)*35,8+random()*5]);
const rainGeometry=new T.BufferGeometry();
rainGeometry.setAttribute('position',new T.BufferAttribute(rainPositions,3));
const rainMaterial=new T.LineBasicMaterial({color:0xc2d8e6,transparent:true,opacity:.38,depthWrite:false});
const rainMesh=new T.LineSegments(rainGeometry,rainMaterial);rainMesh.frustumCulled=false;rainMesh.visible=false;scene.add(rainMesh);
function drawRain(dt){
  rainMesh.visible=$('rain').checked;
  wetness=clamp(wetness+(rainMesh.visible?dt*.18:-dt*.018),0,1);
  scene.background.setHex(rainMesh.visible?0x9ca9ad:0xdacdb3);
  scene.fog.color.copy(scene.background);sun.intensity=rainMesh.visible?1.1:2.3;
  const weather=rainMesh.visible?{dome:.7,cloud:1,paint:0}:{dome:0,cloud:.23,paint:0};
  sky.update(0,weather,seconds);clouds.update(seconds,camera,weather,0,'north',1);
  if(!rainMesh.visible)return;
  for(let i=0;i<rainCount;i++){
    const p=drops[i];p[1]-=p[3]*dt;p[0]-=dt*1.3;
    if(p[1]<0){p[1]=20;p[0]=(random()-.5)*35;p[2]=(random()-.5)*35;}
    const x=camera.position.x+p[0],y=camera.position.y-5+p[1],z=camera.position.z+p[2];
    rainPositions.set([x,y,z,x+.04,y-.36,z],i*6);
  }
  rainGeometry.attributes.position.needsUpdate=true;
}
function resize(){
  const w=innerWidth,h=innerHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();
}
addEventListener('resize',resize);resize();
function setLoading(value){
  loading=value;$('open').disabled=value;$('controls').querySelectorAll('button,input,select').forEach(e=>e.disabled=value);
}
function setPlaying(value){
  playing=value;$('play').textContent=value?'Ⅱ Pauze':'▶ Afspelen';
}
function showStatus(p){
  if(!owner||!p)return;
  const stats=owner.stats(),sample=bundle.runtime.sampleAt(distance);
  $('status').textContent=(distance/1000).toFixed(2)+' km · '+sample.surfaceKind+
    '\n'+p.y.toFixed(1)+' m · '+stats.tiles+' tegels · '+stats.roadChunks+' wegdelen'+
    (stats.paving?' · '+stats.paving+' bestratingstegels':'')+
    (stats.pavingError?'\nBestrating: '+stats.pavingError:'')+
    '\n'+stats.trees+' bosbomen · '+stats.signs+' naamtekens · '+stats.dogPlans+' hondenpassages'+
    '\n'+stats.models.ready+' modellen geladen · '+stats.modelRejected.length+' plaatsen afgewezen'+
    '\n'+stats.plants+' perceelplanten gepland'+
    (stats.plantRejected.some(p=>p.count||p.reason)?' · '+stats.plantRejected.map(p=>
      p.reason??(p.count+' afgewezen ('+p.reasons.join(', ')+')')).join(' · '):'')+
    (stats.models.errors.length?'\nModelfout · '+stats.models.errors[0]:'')+
    (bundle.land?'':'\nGeen landgebruik geladen · objectplaatsing uit')+
    (bundle.intervals.some(s=>s.widthM===undefined)?'\nWegbreedte deels voorlopig':'');
}
function updateView(dt=0){
  if(!owner)return;
  const p=owner.update({distance,dt,seconds,playing,speed:playing?Number($('speed').value):0,
    rain:$('rain').checked?1:0,wetness,viewportHeight:innerHeight});
  if(!p)return;
  const back=owner.frameAt(Math.max(0,distance-8))??p;
  const ahead=owner.frameAt(Math.min(bundle.review.lengthM,distance+12))??p;
  const remaining=Math.max(0,8-distance);
  camera.position.set(back.x-p.x-p.tx*remaining,back.y+2.7,back.z-p.z-p.tz*remaining);
  camera.lookAt(ahead.x-p.x,ahead.y+1.1,ahead.z-p.z);
  $('progress').value=distance;$('km').value=(distance/1000).toFixed(2);
  showStatus(p);
}
async function refreshAt(){
  const p=owner?.frameAt(distance);if(!p)return;
  if(pending)await pending;
  if(!owner)return;
  const current=owner;
  const job=current.refresh(p.x,p.z,distance);pending=job;
  try{await job;}finally{if(pending===job)pending=null;}
}
async function seek(d){
  if(!owner||loading||!Number.isFinite(d))return;
  setPlaying(false);setLoading(true);$('error').textContent='';
  try{
    distance=clamp(d,0,bundle.review.lengthM);$('status').textContent='Tegels laden…';
    await refreshAt();updateView();
  }catch(error){$('error').textContent=error.message;}
  finally{setLoading(false);}
}
$('open').onclick=()=>$('files').click();
$('files').onchange=async()=>{
  const files=Array.from($('files').files??[]);if(!files.length)return;
  setPlaying(false);setLoading(true);$('error').textContent='';$('status').textContent='Bronnen en controlesommen controleren…';
  try{
    if(pending)await pending;
    const next=await loadStradeReviewBundle(files);
    if(!atlas&&next.land)atlas=await habitatTexture(T);
    owner?.dispose();owner=null;bundle=next;
    owner=createStradeReviewScene(T,scene,bundle,{habitatAtlas:atlas,loadGltf,loadKit,
      loadSiena:()=>import('../assets/landscape-objects/siena-campo-kit.mjs')});
    owner.setCamera(camera);
    distance=0;wetness=0;seconds=0;
    $('progress').max=bundle.review.lengthM;$('km').max=(bundle.review.lengthM/1000).toFixed(3);
    $('sector').replaceChildren(new Option('Ga naar sector',''));
    for(const s of STRADE_2021.sectors){
      const d=(s.fromKm-84)/100*bundle.review.lengthM;
      if(d<0||d>bundle.review.lengthM)continue;
      $('sector').add(new Option(s.number+' · '+s.name+' (wegboekschatting)',String(d)));
    }
    $('controls').hidden=false;
    await refreshAt();updateView();
  }catch(error){
    $('error').textContent=error.message;
    if(!owner)$('status').textContent='Controleweergave niet geladen.';
  }finally{setLoading(false);$('files').value='';}
};
$('play').onclick=()=>{if(owner){if(distance>=bundle.review.lengthM)void seek(0);else setPlaying(!playing);}};
$('start').onclick=()=>void seek(0);
$('finish').onclick=()=>void seek(bundle?.review.lengthM);
$('jump').onclick=()=>void seek(Number($('km').value)*1000);
$('progress').onchange=()=>void seek(Number($('progress').value));
$('sector').onchange=()=>{if($('sector').value!=='')void seek(Number($('sector').value));};
renderer.setAnimationLoop(time=>{
  const dt=last?Math.min(.1,(time-last)/1000):0;last=time;
  if(owner&&!loading){
    seconds+=dt;
    if(playing){
      distance=Math.min(bundle.review.lengthM,distance+dt*Number($('speed').value));
      if(distance>=bundle.review.lengthM)setPlaying(false);
    }
    updateView(dt);refreshClock+=dt;
    if(refreshClock>.4&&!pending){
      refreshClock=0;
      void refreshAt().catch(error=>{setPlaying(false);$('error').textContent=error.message;});
    }
  }
  drawRain(dt);renderer.render(scene,camera);
});
addEventListener('pagehide',()=>{
  renderer.setAnimationLoop(null);owner?.dispose();atlas?.dispose();
  for(const name of ['Weather-lit horizon and cloudbanks','Ride cloud layers and contrails']){
    const layer=scene.getObjectByName(name);if(layer){layer.removeFromParent();layer.geometry.dispose();layer.material.dispose();}
  }
  rainGeometry.dispose();rainMaterial.dispose();renderer.dispose();
});
