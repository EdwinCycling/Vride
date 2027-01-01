import {terrainAppearance,makeContextColour} from './terrain-style.mjs';
import {surfaceUV} from './surface-materials.mjs';
import {addVentouxHorizon} from './horizon-scene.mjs';
import {createLandscapeSampler,landscapeCurvature} from './landscape-surface.mjs';
import {addContextWoodland,backgroundGround,updateContextWoodland} from './context-woodland.mjs';
import {TRANSITION_METERS} from './terrain-transition.mjs';

// Broad SRTM terrain is background only. Loaded IGN tiles take precedence.
export function createTerrainContext(T,scene,base,origin,terrainMaterial,tiles=[],{projection="EPSG:2154",region="ventoux",registerGroundMaterial=null}={}){
  const tileKeys=new Set(tiles.map(t=>Math.floor(t.bounds[0]/1000)+','+Math.floor(t.bounds[1]/1000)));
  const active=new Map(),chunks=new Map(),listeners=[],woodland=[];
  let woodlandX=Infinity,woodlandZ=Infinity,woodlandDetail=null;
  let surfaceOrigin=null,contextColour=null,ready=false;
  let mask=null,meta=null,maskWidth=0,maskHeight=0;
  function update(){
    if(!mask)return;
    mask.image.data.fill(0);
    const [west,, ,north]=meta.bounds;
    for(const spec of active.values()){
      const [x0,, ,y1]=spec.bounds;
      const col=Math.floor((x0-west)/1000),row=Math.floor((north-y1)/1000);
      if(col>=0&&col<maskWidth&&row>=0&&row<maskHeight)
        mask.image.data[(row*maskWidth+col)*4]=255;
    }
    mask.needsUpdate=true;
  }
  async function load(){
    const manifest=new URL('context/terrain.json',base);
    const response=await fetch(manifest);
    if(!response.ok)throw Error('Contextmanifest ontbreekt');
    meta=await response.json();
    const [west,south,east,north]=meta.bounds||[];
    if(meta.schema!==(region==='albula'?'vride.albula.context.v1':'vride.ventoux.context.v1')||meta.projection!==projection||
      ![50,100,200].includes(meta.stepMeters)||![west,south,east,north].every(Number.isFinite)||
      [west,south,east,north].some(n=>n%1000!==0)||east<=west||north<=south||
      meta.width!==(east-west)/meta.stepMeters+1||meta.height!==(north-south)/meta.stepMeters+1||
      meta.width*meta.height>8000000)throw Error('Ongeldig contextmanifest');
    const raw=await fetch(new URL('terrain.u16',manifest)).then(r=>{
      if(!r.ok)throw Error('Contextdata ontbreekt');return r.arrayBuffer();
    });
    if(raw.byteLength!==meta.width*meta.height*2)throw Error('Ongeldige contextgrootte');
    const view=new DataView(raw),heights=new Uint16Array(meta.width*meta.height);
    for(let i=0;i<heights.length;i++)heights[i]=view.getUint16(i*2,true);
    maskWidth=(east-west)/1000;maskHeight=(north-south)/1000;
    mask=new T.DataTexture(new Uint8Array(maskWidth*maskHeight*4),maskWidth,maskHeight,T.RGBAFormat);
    mask.magFilter=mask.minFilter=T.NearestFilter;update();
    const material=terrainMaterial.clone();registerGroundMaterial?.(material);
    const bounds=new T.Vector4(west-origin[0],origin[1]-north,east-west,north-south);
    material.onBeforeCompile=shader=>{
      terrainMaterial.onBeforeCompile(shader);
      shader.uniforms.uDetailMask={value:mask};
      shader.uniforms.uDetailBounds={value:bounds};
      shader.uniforms.uDetailSize={value:new T.Vector2(maskWidth,maskHeight)};
      shader.fragmentShader='uniform sampler2D uDetailMask; uniform vec4 uDetailBounds; uniform vec2 uDetailSize;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 coord=(vLandWorld.xz-uDetailBounds.xy)/1000.0;
        ${region==='albula'?`
          vec2 cell=floor(coord);
          if(all(greaterThanEqual(cell,vec2(0.0)))&&all(lessThan(cell,uDetailSize)))
            if(texture2D(uDetailMask,(cell+0.5)/uDetailSize).r>0.5)discard;`:`
          vec2 cell=floor(coord),f=fract(coord);
          for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){
            if(dx!=0&&dy!=0)continue;
            bool closeX=dx==0||(dx<0&&f.x<${TRANSITION_METERS/1000})||(dx>0&&f.x>${1-TRANSITION_METERS/1000});
            bool closeY=dy==0||(dy<0&&f.y<${TRANSITION_METERS/1000})||(dy>0&&f.y>${1-TRANSITION_METERS/1000});
            vec2 c=cell+vec2(float(dx),float(dy));
            if(closeX&&closeY&&all(greaterThanEqual(c,vec2(0.0)))&&all(lessThan(c,uDetailSize)))
              if(texture2D(uDetailMask,(c+0.5)/uDetailSize).r>0.5)discard;
          }`}
        #include <map_fragment>`);
    };
    material.customProgramCacheKey=()=> 'ventoux-context-v1-'+region;
    const group=new T.Group();contextColour=makeContextColour(T,region);
    // A continuous, depth-free background fills subpixel gaps where streamed
    // tiles and different terrain resolutions meet. The detailed meshes render
    // over it, and the sky is drawn first.
    const underlay=region==='albula'?new T.MeshStandardMaterial({vertexColors:true,
      roughness:1,side:T.FrontSide,depthTest:true,depthWrite:true}):null;
    surfaceOrigin=[west-origin[0],origin[1]-north];
    const w=meta.width,h=meta.height,step=meta.stepMeters,chunk=8000/step;
    const at=(i,j)=>heights[j*w+i]===65535?null:heights[j*w+i]/10;
    const sample=createLandscapeSampler(w,h,step,at);
    for(let j0=0;j0<h-1;j0+=chunk)for(let i0=0;i0<w-1;i0+=chunk){
      const endI=Math.min(w-1,i0+chunk),endJ=Math.min(h-1,j0+chunk);
      const mx=west+(i0+endI)*step/2-origin[0],mz=origin[1]-north+(j0+endJ)*step/2;
      const distance=region==='albula'?Math.hypot(mx,mz):Math.hypot(mx-9000,mz+2500);
      const stride=region==='albula'?(distance>35000?4:distance>17000?2:1):
        distance>30000?4:distance>15000?2:distance>11000?1:.5;
      const nx=Math.ceil((endI-i0)/stride)+1,nz=Math.ceil((endJ-j0)/stride)+1;
      const pos=[],colors=[],normals=[],weights=[],grass=[],indices=[],valid=new Uint8Array(nx*nz);
      for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
        const c=Math.min(endI,i*stride+i0),r=Math.min(endJ,j*stride+j0),v=sample(c,r);
        const x=west+c*step-origin[0],z=origin[1]-north+r*step;
        const shape=v?landscapeCurvature(x,z,v.height,v.dx,v.dz):{height:0,dx:0,dz:0};
        const y=shape.height,dx=shape.dx,dz=shape.dz,slope=Math.hypot(dx,dz);
        const a=v?terrainAppearance(x,z,v.height,slope,null,region):{rock:0,brightness:1};
        const colour=contextColour(x,z,v?.height??0,slope,a),length=Math.hypot(dx,1,dz);
        valid[j*nx+i]=Number(!!v);
        pos.push(x,y,z);colors.push(colour.r,colour.g,colour.b);weights.push(a.rock);
        grass.push((1-a.rock)*.62);normals.push(-dx/length,1/length,-dz/length);
      }
      for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){
        const k=j*nx+i;
        if(valid[k]&&valid[k+1]&&valid[k+nx]&&valid[k+nx+1])indices.push(k,k+nx,k+1,k+1,k+nx,k+nx+1);
      }
      if(!indices.length)continue;
      const surfaceIndexCount=indices.length;
      woodland.push(...addContextWoodland(T,group,{x0:west+i0*step-origin[0],z0:origin[1]-north+j0*step,
        x1:west+endI*step-origin[0],z1:origin[1]-north+endJ*step,origin,tileKeys,region,...(region==='albula'?{centre:[0,0]}:{}),
        groundAt:(x,z)=>backgroundGround(pos,valid,nx,nz,west+i0*step-origin[0],
          origin[1]-north+j0*step,step*stride,x,z)}));
      // Join adjacent context chunks at different sample densities. A short
      // skirt prevents slivers of sky showing through the distant landscape.
      const rim=[...Array.from({length:nx},(_,i)=>i),
        ...Array.from({length:nz-1},(_,j)=>(j+1)*nx+nx-1),
        ...Array.from({length:nx-1},(_,i)=>(nz-1)*nx+nx-2-i),
        ...Array.from({length:nz-2},(_,j)=>(nz-2-j)*nx)];
      let prev=-1;
      for(const k of [...rim,rim[0]]){
        const n=pos.length/3;
        pos.push(pos[k*3],pos[k*3+1],pos[k*3+2],pos[k*3],pos[k*3+1]-Math.min(160,step*stride*1.1),pos[k*3+2]);
        colors.push(...colors.slice(k*3,k*3+3),...colors.slice(k*3,k*3+3));
        normals.push(...normals.slice(k*3,k*3+3),...normals.slice(k*3,k*3+3));
        weights.push(weights[k],weights[k]);grass.push(0,0);
        if(prev>=0)indices.push(prev,prev+1,n,prev+1,n+1,n);
        prev=n;
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      g.setAttribute('terrainRock',new T.Float32BufferAttribute(weights,1));
      g.setAttribute('terrainGrass',new T.Float32BufferAttribute(grass,1));g.setIndex(indices);
      chunks.set((i0/chunk)+','+(j0/chunk),(x,z)=>backgroundGround(g.attributes.position.array,valid,nx,nz,
        west+i0*step-origin[0],origin[1]-north+j0*step,step*stride,x,z));
      // This is background ground, not a physical roadside obstacle. Near placement
      // already uses the authoritative streamed survey triangle height. Do not tag
      // the parent group: actual woodland meshes must still obstruct placements.
      surfaceUV(T,g,'ground',32);const mesh=new T.Mesh(g,material);mesh.userData.placementGround=true;group.add(mesh);
      if(underlay){
        // Keep only the terrain surface in the fallback. The vertical skirts
        // must never appear in the sky when the rider moves above a chunk.
        const bed=new T.BufferGeometry();bed.setIndex(g.index);
        for(const [name,attribute] of Object.entries(g.attributes))bed.setAttribute(name,attribute);
        bed.setDrawRange(0,surfaceIndexCount);
        const backdrop=new T.Mesh(bed,underlay);backdrop.position.y=-60;
        backdrop.renderOrder=-999;backdrop.userData.placementGround=true;group.add(backdrop);
      }
    }
    scene.add(group);ready=true;woodlandX=Infinity;
    for(const fn of listeners)fn();listeners.length=0;
    addVentouxHorizon(T,scene,base,origin,terrainMaterial,meta.bounds,{projection,region,registerGroundMaterial})
      .catch(error=>console.warn('Ventoux verre horizon:',error.message));
  }
  load().catch(error=>console.warn('Ventoux achtergrond:',error.message));
  return {
    onReady(fn){if(ready)fn();else listeners.push(fn);},
    surfaceAt(x,z){
      if(!ready||!surfaceOrigin)return null;
      const key=Math.floor((x-surfaceOrigin[0])/8000)+","+Math.floor((z-surfaceOrigin[1])/8000);
      const g=chunks.get(key)?.(x,z);if(!g)return null;
      const slope=Math.hypot(g.dx,g.dz),a=terrainAppearance(x,z,g.height,slope,null,region),
        c=contextColour(x,z,g.height,slope,a);
      return {...g,color:[c.r,c.g,c.b],rock:a.rock,grass:(1-a.rock)*.62};
    },
    updateWoodland(x,z,detail=85,view=null){if(!ready||!Number.isFinite(x)||!Number.isFinite(z))return;
      const updateDistance=detail!==woodlandDetail||(x-woodlandX)**2+(z-woodlandZ)**2>=80**2;
      if(updateDistance){woodlandX=x;woodlandZ=z;woodlandDetail=detail;}
      // Near/far cadence unchanged. Pixel safety is evaluated even on pure
      // camera rotations or canvas resolution changes, without replanting.
      updateContextWoodland(woodland,x,z,detail,view,updateDistance);},
    setTile(spec,on){if(on)active.set(spec.id,spec);else active.delete(spec.id);update();}
  };
}
