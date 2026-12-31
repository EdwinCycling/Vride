// Dedicated native diagnostic, reuses production runner WITHOUT changing its source.
// Run with cwd = worktree to test; wrapper can reside outside that worktree.
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
const mode=process.env.HERRIOT_BRIDGE_MODE??'candidate';
if(!['baseline','candidate'].includes(mode))throw Error('HERRIOT_BRIDGE_MODE baseline or candidate');
const validateOnly=process.env.HERRIOT_BRIDGE_VALIDATE_ONLY==='1';
if(!validateOnly&&process.env.HERRIOT_NATIVE_GPU!=='1')throw Error('Hardware GPU slot must be explicitly authorized: HERRIOT_NATIVE_GPU=1');
const evidence=process.env.HERRIOT_EVIDENCE;
if(!validateOnly&&(!evidence||!path.isAbsolute(evidence)))throw Error('Absolute HERRIOT_EVIDENCE required');
if(!validateOnly)fs.mkdirSync(evidence,{recursive:true});
const runner=path.join(process.cwd(),'tools','herriot-native-check.mjs');
let js=fs.readFileSync(runner,'utf8');
const replace=(a,b)=>{if(js.split(a).length!==2)throw Error('Native runner source hook changed: '+a.slice(0,100));js=js.replace(a,b)};
replace("import {HERRIOT_CIRCUITS}","import {HERRIOT_CIRCUITS,HERRIOT_SHORT_CIRCUITS}");
replace("if(!['grand-tour','swaledale'].includes(family))","if(!['grand-tour','swaledale','short-dales-buttertubs'].includes(family))");
replace("const forwardSpec=HERRIOT_CIRCUITS.find","const forwardSpec=[...HERRIOT_CIRCUITS,...HERRIOT_SHORT_CIRCUITS].find");
replace("width:rareNear?1360:1100,height:rareNear?900:700","width:1360,height:900");
replace("      window.__qaHerriotObject=id=>{",`
      window.__qaBridgeProbe=(id,mid)=>{
        const owner=scene.children.find(o=>o.userData.objectId===id&&o.visible),item=window.vridePlacementQA?.audit().items.find(i=>i.objectId===id);
        if(!owner||!item)return null;
        owner.updateMatrixWorld(true);
        const meshes=[];owner.traverse(c=>{
          if(!c.isMesh)return;const m=c.material,texture=t=>t?{width:t.image?.width??0,height:t.image?.height??0,loaded:!!t.image&&Number(t.image.width)>0&&(!('complete' in t.image)||t.image.complete===true),url:t.image?.currentSrc??t.image?.src??null,space:t.colorSpace}:null;
          meshes.push({name:c.name,triangles:(c.geometry.index?.count??c.geometry.attributes.position.count)/3,map:texture(m?.map),bump:texture(m?.bumpMap)});
        });
        const worldBounds=new THREE.Box3().setFromObject(owner);
        const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),point=new THREE.Vector3(),rows=[];
        const probe=(x,y,z)=>{
          point.set(x,y+3,z);ray.set(point,down);const hit=ray.intersectObject(owner,true)[0];
          return {x,y,z,terrain:meshH(x,z),ownerDeck:hit?.point.y??null};
        };
        // Full fixed physical bridge length plus 5m banks. The native actual
        // road contact sampler/tyre fitting and actual mounted owner mesh are queried.
        for(let off=-15.5;off<=15.5001;off+=.25)for(const lane of [-.9,0,.9]){
          const progress=mid+off,ref=worldRouteRuntime.sampleSurfaceAt(progress),center=sampleRoadContact(progress,lane,{},ref),fitted={};
          const grounded=worldRideSurface.fitBicycle(ref,lane,1,fitted,spread=>bicycleProbeStations(progress,spread).map(p=>worldRouteRuntime.sampleSurfaceAt(p)));
          if(!center||!grounded){rows.push({off,lane,grounded:false});continue;}
          rows.push({off,lane,grounded,center:probe(center.x,center.y,center.z),front:probe(fitted.frontX,fitted.frontY,fitted.frontZ),rear:probe(fitted.rearX,fitted.rearY,fitted.rearZ),laneUsed:fitted.laneUsed,pitch:fitted.pitch});
        }
        return {detail:owner.userData.placementDetail,item:{id:item.objectId,asset:item.assetId,x:item.x,y:item.y,z:item.z,yaw:item.yaw,width:item.width,depth:item.depth,height:item.height,scale:item.scale,station:item.station,segment:item.segment},transform:{position:owner.position.toArray(),quaternion:owner.quaternion.toArray(),scale:owner.scale.toArray()},bounds:{min:worldBounds.min.toArray(),max:worldBounds.max.toArray()},meshes,rows,render:window.__qaHerriotRenderInfo()};
      };
      window.__qaHerriotObject=id=>{`);
const siteHook="  const audit=await evaluate('window.vridePlacementQA.audit()'),routeSites=await evaluate('window.__qaHerriotSites()');";
replace(siteHook,siteHook+`
  {
    const site=routeSites.sites.find(s=>s.anchor==='wensley-beck');
    if(audit.error||!site||site.asset!=='yorkshire.1940.bridgeRiver')throw Error('Actual Wensley bridge owner missing or wrong asset');
    const renderer=await evaluate('window.__qaHerriotRenderInfo()');
    if(renderer.lost||/swiftshader|llvmpipe|basic render driver|software/i.test(renderer.renderer))throw Error('Not native hardware '+JSON.stringify(renderer));
    const data={direction,site,version:await evaluate('window.VRIDE_VERSION'),renderer,mode:process.env.HERRIOT_BRIDGE_MODE,checkpoints:[],probe:null,completed:false};
    for(const offset of [-120,-22,-12,-6,-2,0,2,6,12,22]){
      if(!await evaluate('window.__qaHerriotSeek('+(site.distance+offset)+')'))throw Error('Bridge checkpoint seek failed '+offset);
      await evaluate('new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))');
      const deadline=Date.now()+25000;let object=null;
      if(offset<=0){
        do{
          object=await evaluate('window.__qaHerriotObject('+JSON.stringify(site.id)+')');
          if(object?.meshes&&(offset===-120?object.detail==='far':object.detail==='near'))break;
          if(errors.length)throw Error('Bridge exceptions '+JSON.stringify(errors.slice(-5)));
          await sleep(250);
        }while(Date.now()<deadline);
        if(!object?.meshes||(offset===-120?object.detail!=='far':object.detail!=='near'))throw Error('Bridge owner LOD not mounted '+offset);
      }
      if(offset===-6){
        let probe;
        do{
          probe=await evaluate('window.__qaBridgeProbe('+JSON.stringify(site.id)+','+site.distance+')');
          const rubble=probe?.meshes.find(m=>m.name==='bridge-masonry');
          if(process.env.HERRIOT_BRIDGE_MODE==='baseline'?probe?.meshes.some(m=>m.name==='stone'&&m.map?.loaded):rubble?.map?.loaded&&rubble?.bump?.loaded&&rubble.map.width===512&&rubble.bump.width===512)break;
          await sleep(350);
        }while(Date.now()<deadline);
        const rubble=probe?.meshes.find(m=>m.name==='bridge-masonry');
        if(!probe||!probe.rows.every(r=>r.grounded)||probe.rows.length!==375)throw Error('Full native bridge tyre fit incomplete');
        if(process.env.HERRIOT_BRIDGE_MODE==='candidate'&&(!rubble?.map?.loaded||!rubble?.bump?.loaded||!rubble.map.url?.includes('bridge-masonry-color.webp')||!rubble.bump.url?.includes('bridge-masonry-relief.webp')))throw Error('Candidate close textures not loaded');
        if(process.env.HERRIOT_BRIDGE_MODE==='baseline'&&!probe.meshes.some(m=>m.name==='stone'&&m.map?.loaded))throw Error('Baseline stone texture not loaded');
        data.probe=probe;
      }
      const shot=await evaluate('new Promise(resolve=>{window.__qaCaptureResolve=resolve;})');
      if(!shot?.startsWith('data:image/jpeg;base64,'))throw Error('Bridge capture failed '+offset);
      fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,direction+'-wensley-bridge-'+String(offset)+'.jpg'),Buffer.from(shot.split(',')[1],'base64'));
      data.checkpoints.push({offset,object,progress:await evaluate('window.__qaHerriotProgress()')});
      fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'bridge-'+direction+'.json'),JSON.stringify(data,null,2));
    }
    const road=await evaluate('window.__qaHerriotRoadAudit()');data.roadAudit=road;
    if((road.bySegment['herriot-wensleydale']??0)||errors.length||!data.probe||!Number.isFinite(road.max))throw Error('Bridge road or JS fault '+JSON.stringify({road,errors}));
    data.completed=true;summaries.push(data);fs.writeFileSync(path.join(process.env.HERRIOT_EVIDENCE,'bridge-'+direction+'.json'),JSON.stringify(data,null,2));continue;
  }
`);
const temporary=path.join(path.dirname(runner),'herriot-bridge-generated-'+process.pid+'.mjs');
fs.writeFileSync(temporary,js,{flag:'wx'});
try{
 const code=await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,validateOnly?['--check',temporary]:[temporary],{cwd:process.cwd(),env:{...process.env,HERRIOT_BRIDGE_MODE:mode,HERRIOT_ROUTE:'short-dales-buttertubs',HERRIOT_DETAIL:'100',HERRIOT_SKIP_CHOOSER:'1'},stdio:'inherit'});
  child.on('error',reject);child.on('exit',(c,s)=>resolve(c??1));
 });
 if(code)process.exitCode=code;
}finally{fs.unlinkSync(temporary);}
