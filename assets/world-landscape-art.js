import { farmsteadModel } from './landscape-homestead.js?v=1';
import { createPolylineSampler, worldSceneryProfile } from './world-scenery.js?v=7';

const ZONES = ['flanders', 'borderlands', 'tuscan'];
const CONFIG = {
  flanders: { step: 76, grove: .50, orchard: .18, hedge: .32, farm: .29, color: [0.105, 0.192, 0.060] },
  borderlands: { step: 104, grove: .72, orchard: .03, hedge: .14, farm: .22, color: [0.091, 0.159, 0.053] },
  tuscan: { step: 93, grove: .38, orchard: .23, hedge: .12, farm: .29, color: [0.155, 0.198, 0.068] }
};
export const artBiome = segment => worldSceneryProfile(segment).biome;
function noise(x, z, salt = 0) {
  let n = Math.imul(x | 0, 0x9e3779b1) ^ Math.imul(z | 0, 0x85ebca77) ^ Math.imul(salt, 0xc2b2ae3d);
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad); n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

export function makeLandscapeZones(segments) {
  return ZONES.map(biome => {
    const bounds = [Infinity, Infinity, -Infinity, -Infinity];
    for (const segment of segments) {
      if (segment.kind !== 'gpx-route' || artBiome(segment) !== biome) continue;
      for (const [x, z] of segment.mapPoints) {
        bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], z);
        bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], z);
      }
    }
    return Number.isFinite(bounds[0]) ? bounds : [1e6, 1e6, 1e6, 1e6];
  });
}
export function landscapeZoneWeight(bounds, x, z) {
  const d = Math.max(bounds[0] - x, x - bounds[2], bounds[1] - z, z - bounds[3], 0);
  const t = Math.max(0, Math.min(1, (d - 140) / 630));
  return 1 - t * t * (3 - 2 * t);
}

/** Deterministic field map; jittered parcel rectangles use a consistent crop direction per field. */
export function makeFieldMap(THREE, canvas2d) {
  const [canvas, ctx] = canvas2d(512, 512);
  const rows = [0, 55, 144, 212, 286, 357, 446, 512];
  ctx.fillStyle = '#87956c'; ctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < rows.length - 1; row++) {
    let x = -24;
    for (let k = 0; x < 516; k++) {
      const w = Math.round(41 + 82 * noise(row, k, 1)), y = rows[row] + 1, h = rows[row + 1] - y - 1;
      const palette = ['#9abb82', '#819f70', '#a5b67b', '#a1af7b', '#b7ac76', '#b5c78b', '#8ba878'];
      ctx.fillStyle = palette[Math.floor(palette.length * noise(row, k, 2))];
      // A low-contrast headland rather than outlining every field.
      ctx.globalAlpha=.46;
      ctx.fillRect(x+1,y+1,w-2,h-2);
      ctx.globalAlpha=.62;
      ctx.fillRect(x+2,y+2,w-4,h-4);
      ctx.globalAlpha=1;
      ctx.fillRect(x+3,y+3,w-6,h-6);
      ctx.save(); ctx.beginPath(); ctx.rect(x + 1, y + 1, w - 2, h - 2); ctx.clip();
      ctx.strokeStyle = noise(row, k, 3) < .5 ? '#365829' : '#f2e6a3';
      ctx.globalAlpha = .12 + noise(row, k, 4) * .18; ctx.lineWidth = 1.15;
      const lean = (noise(row, k, 5) - .5) * 55;
      ctx.beginPath();
      for (let q = -56; q < w + 56; q += 4.5) { ctx.moveTo(x + q, y); ctx.lineTo(x + q + lean, y + h); }
      ctx.stroke(); ctx.restore();
    // Bound the loop by advancing monotonically; seam represents a field margin.
      x += w;
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture; // intentional linear RGB factors, not sRGB photographic colour
}
export function patchLandscapeShader(shader, THREE, fieldMap, zones, enabled) {
  if (!enabled) return;
  shader.uniforms.uVrideFields = { value: fieldMap };
  shader.uniforms.uVrideFieldZones = { value: zones.map(z => new THREE.Vector4(...z)) };
  shader.fragmentShader = `uniform sampler2D uVrideFields;
    uniform vec4 uVrideFieldZones[3];
    float vrideFieldsAt(vec2 p, vec4 bounds) {
      vec2 d = max(bounds.xy - p, p - bounds.zw);
      return 1.0 - smoothstep(140.0, 770.0, max(d.x, d.y));
    }
  ` + shader.fragmentShader.replace('    gc *= 0.91 + 0.18 * l3;', `
    gc *= 0.91 + 0.18 * l3;
    vec2 fieldPosition = vTerrainWorld.xz;
    float f0 = vrideFieldsAt(fieldPosition, uVrideFieldZones[0]);
    float f1 = vrideFieldsAt(fieldPosition, uVrideFieldZones[1]);
    float f2 = vrideFieldsAt(fieldPosition, uVrideFieldZones[2]);
    float fieldPresence = max(f0, max(f1, f2));
    vec3 fieldNormal=normalize(cross(dFdx(vTerrainWorld),dFdy(vTerrainWorld)));
    float cultivatedSlope=smoothstep(.64,.94,abs(fieldNormal.y));
    if(fieldPresence > 0.0 && vTerrainDist < 3250.0) {
      vec2 p = mat2(.934, -.357, .357, .934) * fieldPosition;
      // Field margins follow broad natural swells instead of a repeating Cartesian quilt.
      p += vec2(29.*sin(p.y*.0027)+13.*sin(p.x*.0042+p.y*.002),34.*sin(p.x*.0022-.47)+9.*sin(p.y*.0046));

      float belgium = f0 / max(.001, f0 + f1 + f2);
      float italy = f2 / max(.001, f0 + f1 + f2);
      vec3 parcel = texture2D(uVrideFields, p / mix(680.0, 520.0, belgium)).rgb;
      vec3 tone = (parcel - vec3(.57, .64, .45)) * vec3(1.95, 1.64, 1.82) + vec3(.99,1.06,.96);
      tone *= mix(vec3(1.02, .99, .95), vec3(1.25, 1.08, .83), italy);
      float faded = (1.0 - smoothstep(1600.0, 3250.0, vTerrainDist))
        * (1.0 - smoothstep(.30, .58, vMix.x)) * fieldPresence * mix(.30,1.,cultivatedSlope);
      gc *= mix(vec3(1.0), tone, faded);
    }`);
}

export const landscapeClearance = (road, radius) => !road || road.d >= 4.5 + radius + .65;
const budgetFor = detail => Math.round(920 + 560 * Math.max(0, Math.min(1, detail / 100)));
const minGroundSlopeDifference = 1.35;
export function planLandscapeProps({ segments, nearRoad, groundHeight, detail = 50 }) {
  const result = [], occupied = new Map(), cap = budgetFor(detail);
  const available = segments.filter(segment => !segment.logicalOnly && CONFIG[artBiome(segment)] && segment.kind === 'gpx-route');
  let candidateStation = 0;
  let candidateSegment = '';
  const budget = Math.ceil(cap / Math.max(1, available.length));
  const midCount = 100 + Math.round(30 * detail / 100);
  const width = 25;
  const place = (kind, x, z, scale, rot, biome) => {
    const radius = scale * ({ tree: 3.62, pollard: 2.65, hedge: 2.03, farm: 9.1, flowers: .52 })[kind];
    const road=nearRoad(x,z), roadDistance=road?.d ?? Infinity;
    if (!landscapeClearance(road, radius)) return false;
    const y = groundHeight(x, z), foot = kind === 'farm' ? radius * .7 : Math.min(radius * .35, 2);
    if (!Number.isFinite(y) || y < 2) return false;
    if ([[-foot, 0], [foot, 0], [0, -foot], [0, foot]].some(([u,v]) =>
      Math.abs(groundHeight(x + u, z + v) - y) > (kind === 'farm' ? 1.15 : Math.min(minGroundSlopeDifference, foot * .94)))) return false;
    const bx = Math.floor(x / width), bz = Math.floor(z / width);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (const other of occupied.get(`${bx+dx}:${bz+dz}`) || []) {
        const sum = (radius + other.radius) * (kind === 'hedge' && other.kind === 'hedge' ? .49 : 1.13);
        if ((x-other.x)**2 + (z-other.z)**2 < sum * sum) return false;
      }
    }
    const p = { kind, x, y, z, scale, rot, biome, radius, roadDistance, station: candidateStation, edgeId: candidateSegment };
    const key = `${bx}:${bz}`;
    if (!occupied.has(key)) occupied.set(key, []);
    occupied.get(key).push(p); result.push(p);
    return true;
  };
  for (const segment of available) {
    const biome = artBiome(segment), spec = CONFIG[biome], sample = createPolylineSampler(segment.mapPoints);
    const start = result.length;
    candidateSegment=segment.id;
    if (biome==='flanders') {
      for (const [j,position] of [0.026,.157,.176,.438,.671,.905].entries()) {
        const m=segment.lengthMeters*position+23,c=sample(m/segment.lengthMeters);
        const a=sample((m-10)/segment.lengthMeters),b=sample((m+10)/segment.lengthMeters), len=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
        const tx=(b[0]-a[0])/len,tz=(b[1]-a[1])/len,yaw=Math.atan2(-tz,tx);
        candidateStation=m;
        const side=j%2?1:-1;
        const spot=(kind,along,out,scale,sign=side)=>place(kind,c[0]+tx*along-tz*out*sign,c[1]+tz*along+tx*out*sign,scale,yaw,biome);
        for(let k=0;k<15;k++) {
          const along=k*2.35-8, off=11.4+Math.sin(k/5)*1.8;
          if(!spot('hedge',along,off,1.14+noise(j,k,46)*.26)) spot('hedge',along,off+5,1.14,-side);
        }
        for(let k=0;k<10;k++) {
          spot('flowers',k*3.1+noise(j,k,48)*2.1,7.05+noise(j,k,25)*2.4,.72+noise(j,k,66)*.43,side);
          if(k%2===1)spot('flowers',k*3.1,8.45+noise(j,k,67)*1.24,.92+noise(j,k,31)*.37,-side);
        }
        for(const [k,d] of [[0,12.5],[1,17.6],[2,21.2],[3,28]]) {
          if(!spot(k===2?'pollard':'tree',12+k*7.5,d,1.38+noise(j,k,27)*.62))spot('tree',13+k*7.5,d+4,1.45,-side);
        }
        if(j===0||j===1||j===3){
          const m=j===0?48:54;
          let placed=false;
          for(const along of [m,m+22,m+40]){for(const d of [26,35,48,66,79])if(spot('farm',along,d,1.24,side)||spot('farm',along,d,1.24,-side)){placed=true;break;}if(placed)break;}
        }
      }
    }
    if (biome==='flanders') {
      // The repeated GPX often passes the same spot in a different order. Lay down the
      // main shelter belts in landscape tiles first so budgeting cannot omit a physical hill.
      const bounds=makeLandscapeZones([segment])[0], x0=Math.floor(bounds[0]/105), x1=Math.ceil(bounds[2]/105);
      const z0=Math.floor(bounds[1]/105), z1=Math.ceil(bounds[3]/105), cells=[];
      for(let j=z0;j<z1;j++)for(let k=x0;k<x1;k++) {
        const x=(k+.55+(noise(k,j,35)-.5)*.8)*105,z=(j+.55+(noise(k,j,36)-.5)*.8)*105;
        const road=nearRoad(x,z,160);
        if(road && road.d>=19 && road.d<157) cells.push({x,z,station:Number(road.segmentProgressMeters)||0,k,j,order:noise(k,j,65)});
      }
      cells.sort((a,b)=>a.order-b.order);
      for(const {x,z,station,k,j} of cells) {
        if(result.length-start>=Math.min(midCount,budget*.33))break;
        candidateStation=station;
        const r=noise(k,j,87)*Math.PI*2;
        for(let q=0;q<3 && result.length-start<Math.min(midCount,budget*.33);q++)
          place(q===0&&noise(k,j,60)>.75?'pollard':'tree',x+Math.cos(r)*q*6.4,z+Math.sin(r)*q*6.4,1.3+noise(k,j,q+11)*.72,r+q*.5,biome);
      }
    }
    for (const { m, i } of landscapeStationOrder(segment.lengthMeters,spec.step)) {
      if(result.length-start>=budget)break;
      candidateStation=m;
      const p = sample(m / segment.lengthMeters), a = sample((m - 9) / segment.lengthMeters), b = sample((m + 9) / segment.lengthMeters);
      const dx = b[0] - a[0], dz = b[1] - a[1], nn = Math.hypot(dx, dz) || 1, tx = dx / nn, tz = dz / nn;
      const side = noise(i, 0, 39) < .5 ? -1 : 1, yaw = Math.atan2(-tz, tx), type = noise(i, 0, 46);
      const trees = 1 + Math.floor(noise(i, 0, 63) * 4);
      const add = (kind, along, offset, scale, angle) => {
        if (result.length < cap && result.length - start < budget) place(kind,
          p[0] + tx * along - tz * side * offset, p[1] + tz * along + tx * side * offset, scale, angle, biome);
      };
      if (biome === 'flanders' && i % 4 === 1) {
        const d=76+noise(i,0,89)*90;
        for(let j=0;j<4;j++) add('tree',(j-2)*9,d+j*2,1.42+noise(i,j,30)*.68,yaw+j*.7);
      }
      if (biome === 'flanders' && i % 3 === 0) {
        const d = 10.1 + noise(i, 2, 73) * 11;
        add(i % 6 === 0 ? 'pollard' : 'tree', -4, d, 1.12 + noise(i, 0, 67) * .63, yaw);
        add('tree', 6.5, d + 2.4, 1.3 + noise(i, 1, 67) * .48, yaw + .35);
      }
      if (type < spec.hedge) {
        const d = 9 + noise(i, 0, 13) * 10, count = 5 + Math.floor(noise(i, 0, 51) * 8);
        for (let k = 0; k < count; k++) add('hedge', k * 2.2 - count, d + Math.sin(k * .43) * 1.1, .72 + noise(i, k, 44) * .43, yaw);
        if (biome === 'flanders' && i % 2 === 0) add('pollard', 7.5, d + 2.7, .8 + noise(i, 0, 44) * .4, yaw);
      } else if (type < spec.hedge + spec.orchard) {
        const d = 24 + noise(i, 0, 13) * 22;
        for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++)
          add('tree', k * 9 - 13, d + row * 10, .62 + noise(i, k, 44) * .29, yaw + k * .37);
      } else if (type < spec.hedge + spec.orchard + spec.grove && i % 3 !== 1) {
        const d = 12 + noise(i, 0, 13) * 38;
        for (let k = 0; k < trees; k++) add(biome === 'flanders' && i % 5 === 0 ? 'pollard' : 'tree',
          (k - 1) * 8.5, d + noise(i, k, 59) * 9, .92 + noise(i, k, 44) * .65, yaw + k * .51);
      }
      if (i % 7 === 0 && noise(i, 0, 79) < spec.farm) add('farm', 0, 35 + noise(i, 0, 53) * 29, .75 + noise(i, 1, 44) * .44, yaw);
    }
  }
  return result;
}

export function addLandscapeMeshes(THREE, scene, spots, canvas2d, detail=60, atlas=null, sourceWitness=null) {
  if (!spots.length) return [];
  const groupMap = new Map(), matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3();
  const quat = new THREE.Quaternion(), localQ = new THREE.Quaternion(), twigAxis=new THREE.Vector3(), axis = new THREE.Vector3(0, 1, 0), color = new THREE.Color();
  const sourcePartCounts=sourceWitness?new Map():null;
  const add = (part, p, ox, oy, oz, sx, sy, sz, tint, twist = 0, direction=null, tile=0) => {
    const gx=Math.floor(p.x / 760), gz=Math.floor(p.z / 760), key=`${part}:${gx}:${gz}`;
    if (!groupMap.has(key)) groupMap.set(key, { part, items: [] });
    const h = Math.sin(p.rot), c = Math.cos(p.rot);
    const sourceRow=[p.x+(c*ox+h*oz)*p.scale,p.y+oy*p.scale,p.z+(-h*ox+c*oz)*p.scale,
      sx*p.scale,sy*p.scale,sz*p.scale,p.rot+twist,tint,direction,tile,
      p.kind==='farm'?.08:noise(Math.round(p.x*19),Math.round(p.z*37),92),p.biome,p.treeSpec??null];
    if(sourceWitness){const ownerId=sourceWitness.ownerIdFor(p);if(ownerId){const k=JSON.stringify([ownerId,part]),n=sourcePartCounts.get(k)??0;sourcePartCounts.set(k,n+1);sourceRow[13]={ownerId,part,componentId:JSON.stringify([ownerId,part,n])};}}
    groupMap.get(key).items.push(sourceRow);
  };
  const trunk = new THREE.CylinderGeometry(.63, 1, 1, 6, 1, true);
  const leaf = new THREE.IcosahedronGeometry(1, 1);
  const pos=leaf.attributes.position, tints=new Float32Array(pos.count*3);
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    // Same positions keep seams shut, with uneven outer foliage and a softer trunk-side rim.
    const r=1+Math.sin(x*11+z*13)*Math.cos(y*17-z*6)*.105+Math.sin(z*18+y*12)*.046;
    pos.setXYZ(i,x*r,y*r,z*r);
    const t=.77+.14*(y+.7)+.09*Math.sin(x*11+z*13)*Math.cos(y*13+z*8);
    tints.set([t,t,Math.min(1,t+.04)],i*3);
  }
  leaf.setAttribute('color',new THREE.BufferAttribute(tints,3));
  leaf.computeBoundingSphere();
  const walls = new THREE.BoxGeometry(1, 1, 1);
  const roof = new THREE.CylinderGeometry(1, 1, 1, 3, 1, false, 0, Math.PI * 2).rotateX(Math.PI / 2);
  const [crown,crownMat]=makeBroadleafCards(THREE,canvas2d);
  const photo=atlas ? makePhotoFlora(THREE,atlas) : null;
  const [farm,farmMat]=farmsteadModel(THREE,canvas2d);
  const meshes = { farm,trunk, leaf, walls, roof, crown, photo: photo?.geo };
  const mats = { farm:farmMat, trunk: new THREE.MeshStandardMaterial({ roughness: .97 }),
    leaf: new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true }),
    walls: new THREE.MeshStandardMaterial({ roughness: .91 }),
    roof: new THREE.MeshStandardMaterial({ roughness: .95 }), crown: crownMat, photo: photo?.mat };
  for (const p of spots) {
    // Fixed world-position seed: changing the detail slider cannot alter the species/art at a site.
    const i=(Math.round(p.x*11)^Math.imul(Math.round(p.z*11),0x9e3779b1))>>>0;
    const base=CONFIG[p.biome].color, shade=(k)=>base.map((t,ch)=>Math.min(.88,t*(.64+noise(i,k,3)*.55)+(ch===1?.008:0)));
    if (photo &&
        (p.kind==='tree'||p.kind==='pollard')) {
      const tile=p.kind==='pollard'?1:noise(i,9,38)>.57?2:0;
      const tint=[.86+noise(i,3,44)*.14,.90+noise(i,5,45)*.13,.77+noise(i,6,46)*.16];
      const width=p.treeSpec?.width??(tile===1?4.7:tile===2?5.4:5.7), h=p.treeSpec?.height??(tile===1?4.5:tile===2?5.5:6.5);
      add('photo',p,0,0,0,width,h,width,tint,p.treeSpec?0:.27+noise(i,6,48),null,tile);
    } else if (p.kind==='tree' || p.kind==='pollard' || p.kind==='hedge') {
      const photoHedge=photo && p.kind==='hedge';
      if(photoHedge) {
        add('photo',p,0,.01,0,3.8,1.23+noise(i,8,70)*.42,2.1,[.84,.93,.78],.06+noise(i,4,71)*.12,null,3);
      }
      if(photoHedge)continue;
      const rig=landscapeWoodyForm(p.kind, i % 17);
      const wood=p.kind==='hedge' ? 0x564738 : p.kind==='pollard' ? 0x776b5a : 0x71614e;
      for(const {a,b,r} of rig.branches){
        if(detail<40 && r<.029)continue;
        const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], l=Math.hypot(...d);
        add('trunk',p,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r,l+r*.3,r,wood,0,d);
      }
      for(const [j,{point,scale:s,yaw}] of rig.leaves.entries()) {
        if(photoHedge&&j%3!==0)continue;
        add('crown',p,...point,...s,shade(j).map(x=>x*1.6),yaw);
      }
    } else if (p.kind === 'flowers') {
      const tint=[0xe7dcb0,0xe6d787,0xb5c1e0][Math.floor(noise(i,0,28)*3)];
      for(let j=0;j<3;j++){
        const x=(noise(i,j,47)-.5)*.62,z=(noise(i,j,37)-.5)*.53,h=.23+noise(i,j,22)*.16;
        add('trunk',p,x,h*.43,z,.017,h,.017,0x59753a);
        add('leaf',p,x,h,z,.075,.035,.075,tint);
      }
    } else {
      add('farm',p,0,0,0,1,1,1,p.biome==='tuscan'?[1.20,1.12,.96]:[1.04,1.03,1]);
    }
  }
  const batches = [];
  for (const {part,items} of groupMap.values()) {
    // All parts of one plant or farm share one fixed rank, so tuning the slider never
    // leaves loose branches or dismantles a farmhouse. Cold boot and live edits agree.
    items.sort((a,b)=>a[10]-b[10]);
    const geometry=part==='photo'?meshes[part].clone():meshes[part];
    if(part==='photo') geometry.setAttribute('aPhotoFlora',new THREE.InstancedBufferAttribute(Float32Array.from(items.flatMap(item=>photoFloraUv(item[9]))),4));
    const mesh = new THREE.InstancedMesh(geometry, mats[part], items.length);
    if(part==='photo') mesh.customDepthMaterial=photo.depth;
    mesh.name='Landscape '+part;
    mesh.userData.scenicRanks=Float32Array.from(items,item=>item[10]);
    if(part==='photo')mesh.userData.nearTreeSources=items.map((item,index)=>({index,biome:item[11],tile:item[9],type:item[12]?.type??null,sourceKind:item[12]?.sourceKind??null,region:item[12]?.region??null})).filter(row=>row.tile<3);
    items.forEach(([x,y,z,sx,sy,sz,r,tint,d],i)=>{
      quat.setFromAxisAngle(axis,r);
      if(d)quat.multiply(localQ.setFromUnitVectors(axis,twigAxis.set(...d).normalize()));
      matrix.compose(position.set(x,y,z),quat,scale.set(sx,sy,sz));
      const source=items[i][13];
      if(source)sourceWitness.expected({...source,geometry,matrix:Array.from(Float32Array.from(matrix.elements))});
      mesh.setMatrixAt(i,matrix);
      if(source){mesh.getMatrixAt(i,matrix);sourceWitness.observed({...source,geometry:mesh.geometry,matrix:matrix.toArray()});}
      if (Array.isArray(tint)) color.setRGB(...tint); else color.setHex(tint);
      mesh.setColorAt(i,color);
    });
    mesh.receiveShadow = true; mesh.computeBoundingSphere(); scene.add(mesh); batches.push(mesh);
  }
  return batches;
}

export function worldHorizonColor(rgb) {
  const clean = rgb.map(x => Math.max(0, Number.isFinite(x) ? x : 0));
  const a = Math.min(1, .40 / Math.max(.001, ...clean));
  return clean.map((v,i)=>.67 * v * a + .33 * [.38,.49,.53][i]);
}
export function createHorizonLayer(THREE, fog) {
  const strength = { value: 0 };
  const layer = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true,
    uniforms: { uHorizon: { value: fog.color }, uStrength: strength },
    vertexShader: `varying vec3 vDir; void main() {
      vDir = position;
      gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      gl_Position.z = gl_Position.w;
    }`,
    fragmentShader: `uniform vec3 uHorizon; uniform float uStrength; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir); float a = atan(d.z, d.x), h = d.y;
        float back = .027 + .012*sin(a*4. + .8) + .009*sin(a*7.) + .005*sin(a*13. + .9);
        float front = .015 + .011*sin(a*3. + .9) + .009*sin(a*8. + 2.4) + .004*sin(a*14. + 1.5);
        float f0 = 1. - smoothstep(back-.003, back+.003, h);
        float f1 = 1. - smoothstep(front-.003, front+.002, h);
        vec3 hills = mix(uHorizon, uHorizon*vec3(.76,.85,.85), f0*uStrength);
        hills = mix(hills, uHorizon*vec3(.50,.66,.57), f1*uStrength);
        hills = mix(uHorizon, hills, smoothstep(-.03,.005,h));
        gl_FragColor = vec4(hills, 1.-smoothstep(.030,.145,h));
        #include <colorspace_fragment>
      }`
  }));
  layer.name = 'World sky horizon'; layer.frustumCulled = false; layer.renderOrder = 0;
  return { layer, update(x,z,zones,weather) {
    strength.value = Math.max(0,...zones.map(b=>landscapeZoneWeight(b,x,z)))
      * (1-Math.min(1,weather.paint||0)) * (1-Math.min(1,(weather.fog||0)*115));
  } };
}

const smooth01 = n => { const t=Math.max(0,Math.min(1,n)); return t*t*(3-2*t); };
/** Coarse agrarian relief, independent of the model's actual road elevations/fitness. */
export function createFarmTerrain(segments) {
  const regions=makeLandscapeZones(segments).map((bounds,i)=>{
    const elevations=segments.filter(s=>s.kind==='gpx-route'&&artBiome(s)===ZONES[i])
      .flatMap(s=>(s.elevationProfile||[]).map(p=>p[1])).filter(Number.isFinite).sort((a,b)=>a-b);
    const center=[(bounds[0]+bounds[2])*.5,(bounds[1]+bounds[3])*.5];
    const floor=elevations[Math.floor(elevations.length*.40)] ?? [62,188,340][i];
    return {bounds,center,floor,amp:[43,72,92][i],id:ZONES[i]};
  }).filter(r=>r.bounds[0]<1e6);
  return {
    height(x,z,ordinaryHeight){
      let sum=0,weights=0,maxBlend=0;
      for(const {bounds,center,floor,amp} of regions) {
        const d=Math.max(bounds[0]-x,x-bounds[2],bounds[1]-z,z-bounds[3],0);
        const w=1-smooth01((d-310)/780);
        if(w<=0)continue;
        const u=(x-center[0])*.89+(z-center[1])*.45, v=-(x-center[0])*.45+(z-center[1])*.89;
        const swell=Math.sin(u/440+Math.cos(v/505)*.79)*.57+Math.cos(v/315+Math.sin(u/680)*.35)*.33;
        const folds=Math.sin(u/190+v/280)*Math.sin(v/235)*.16+Math.cos(u/88-v/105)*.045;
        sum+=(floor+amp*(swell+folds+.17))*w;weights+=w;maxBlend=Math.max(maxBlend,w);
      }
      return weights ? ordinaryHeight+(sum/weights-ordinaryHeight)*maxBlend : ordinaryHeight;
    },
    shoreline(x,z){
      let fitted=z;
      for(const {bounds,id} of regions){
        // The Flanders course is not a coastline: continue its farmland beyond both shores of the view.
        if(id!=='flanders')continue;
        const dx=Math.max(bounds[0]-x,x-bounds[2],0), w=1-smooth01((dx-460)/1750);
        if(w>0) fitted=Math.max(fitted,z+(bounds[3]+1350-z)*w);
      }
      return fitted;
    }
  };
}

/** A level source order alternates across physical sections of the route before budgets apply. */
export function landscapeStationOrder(length,step) {
  const groups=12, usable=Math.max(0,length-52), stride=usable/groups;
  const countPerGroup=Math.max(1,Math.floor(stride/step));
  return Array.from({length:groups*countPerGroup},(_,i)=>{
    const section=i%groups, slot=Math.floor(i/groups);
    const p=(slot+.28+.32*noise(section,slot,34))/countPerGroup;
    return { m:24+(section+p)*stride, i:section*countPerGroup+slot, section };
  }).filter(p=>p.m<length-24);
}

export function makeBroadleafCards(THREE, canvas2d) {
  const pos=[],nrm=[],uv=[],idx=[];
  const quad = corners => {
    const start=pos.length/3;
    corners.forEach(([x,y,z],i)=>{
      pos.push(x,y,z);uv.push(i===0||i===3?0:1,i<2?0:1);
      const n=Math.hypot(x,y+.28,z)||1;
      nrm.push(x/n,(y+.28)/n,z/n);
    });
    idx.push(start,start+1,start+2,start,start+2,start+3);
  };
  for (const a of [0,Math.PI/3,Math.PI*2/3]) {
    const x=Math.cos(a), z=Math.sin(a);
    quad([[-x,-1,-z],[x,-1,z],[x,1,z],[-x,1,-z]]);
  }
  for(const y of [-.24,.32])quad([[-.84,y,-.84],[.84,y,-.84],[.84,y,.84],[-.84,y,.84]]);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(nrm,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);
  if(!canvas2d)return [g,new THREE.MeshStandardMaterial({color:0x71804b,roughness:.95,side:THREE.DoubleSide})];
  const [canvas,c]=canvas2d(256,256);
  const clusters=[[124,105,68,55],[82,139,47,38],[157,133,61,44],[176,95,46,36],[107,160,50,37],[124,66,51,43],[150,173,39,35]];
  for(let k=0;k<clusters.length;k++) {
    const [cx,cy,w,h]=clusters[k];
    for(let i=0;i<350;i++) {
      const t=noise(i,k,29)*Math.PI*2,r=Math.sqrt(noise(i,k,33)),x=cx+Math.cos(t)*r*w,y=cy+Math.sin(t)*r*h;
      const light=Math.round(85+noise(i,k,53)*122+(128-y)*.15), b=1.6+noise(i,k,63)*3.9;
      c.fillStyle=`rgb(${Math.round(light*.91)},${light},${Math.round(light*.83)})`;
      c.beginPath();c.ellipse(x,y,b,b*.61,noise(i,k,79)*Math.PI,0,Math.PI*2);c.fill();
    }
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  const mat=new THREE.MeshStandardMaterial({map:texture,alphaTest:.47,roughness:.95,side:THREE.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - ?1\.0/,'1.0'));
  };
  return [g,mat];
}

/** One shared tube/card rig; slight variant jitter never exceeds the checked exclusion radius. */
export function landscapeWoodyForm(kind, seed = 0) {
  const branches=[], leaves=[], add=(a,b,r)=>branches.push({a,b,r});
  const sprig=(point,scale,yaw)=>leaves.push({point,scale,yaw});
  const ru=(n,m=0)=>noise(seed,n,m);
  const move=(a,x,y,z)=>[a[0]+x,a[1]+y,a[2]+z];
  if(kind==='hedge'){
    for(let i=0;i<5;i++){
      const x=(i-2)*.49+(ru(i,18)-.5)*.11, z=(ru(i,19)-.5)*.36;
      const foot=[x,-.15,z], elbow=[x+(ru(i,24)-.5)*.35,.43+ru(i,17)*.32,z+.10],fly=[x+(ru(i,28)-.5)*.45,.81+ru(i,35)*.38,z+(ru(i,27)-.5)*.32];
      add(foot,elbow,.042+ru(i,34)*.021);add(elbow,fly,.029);
      const left=move(fly,-.21,.13,-.09),right=move(elbow,.29,.26,.17);
      add(elbow,left,.018);add(elbow,right,.016);
      sprig(fly,[.38+ru(i,21)*.21,.31+ru(i,45)*.15,.42+ru(i,22)*.16],ru(i,62)*.9);
      if(i%2===0) {
        sprig(right,[.42,.37,.31],ru(i,55)*1.2);
        sprig(move(elbow,-.14,-.11,.03),[.36,.34+ru(i,58)*.1,.39],.36+ru(i,82));
      }
    }
    return {branches,leaves};
  }
  const pollard=kind==='pollard', stem=pollard?2.45:3.72, tilt=(ru(0,5)-.5)*.58;
  const fork=[tilt,stem,(ru(0,6)-.5)*.35];
  const base=[0,-.17,0], lower=[tilt*.46,stem*.48,.06];
  add(base,lower,pollard?.29:.21);add(lower,fork,pollard?.225:.16);
  if(pollard) {
    add(move(fork,-.09,-.17,.02),move(fork,.04,.32,-.02),.3);
    add(move(fork,.11,-.07,-.12),move(fork,.23,.27,-.28),.19);
  }
  const limbs=pollard?6:5;
  for(let i=0;i<limbs;i++){
    const a=6.283*i/limbs+ru(i,14)*.45, cx=Math.cos(a), sz=Math.sin(a);
    const length=pollard?.62+ru(i,11)*.53:1.04+ru(i,11)*.81;
    const origin=move(fork,0,pollard?ru(i,31)*.17:(ru(i,32)-.75)*1.08,0);
    const knee=move(origin,cx*length*.53,.55+ru(i,17)*.68,sz*length*.53);
    const end=move(origin,cx*length, (pollard?1.31:1.7)+ru(i,18)*.88,sz*length);
    add(origin,knee,pollard?.092:.119);add(knee,end,pollard?.057:.061);
    for(const side of [-1,1]){
      const elbow=move(knee,cx*.26-side*sz*.25,.3+ru(i,76+side)*.46,sz*.26+side*cx*.25);
      const tip=move(end,-side*sz*.37,cx*.19+ru(i,97+side)*.26,side*cx*.37);
      add(knee,elbow,.034);add(elbow,tip,.019);
      const width=pollard?.37+ru(i,43+side)*.26:.51+ru(i,43+side)*.32;
      sprig(tip,[width,.44+ru(i,45+side)*.36,width*.82],a+side*.4);
      if((i+side)%3===0)sprig(elbow,[width*.84,.51,width*.72],a-.6);
    }
  }
  if(!pollard)sprig(move(fork,.13,2.1,.07),[.71,.89,.73],.85);
  return {branches,leaves};
}

// Trim only transparent borders; pass >.43 alpha bbox plus minimum 4 px gutter into the card.
export const photoFloraFrames=Object.freeze([[26,68,361,377],[25,74,353,379],[17,80,370,377],[6,208,375,377]].map(Object.freeze));
export function photoFloraUv(tile) {
  const edge=768,side=384, [left,top,right,bottom]=photoFloraFrames[tile]??photoFloraFrames[0];
  return [(tile%2*side+left)/edge,((tile<2?1:0)*side+(side-bottom))/edge,(right-left)/edge,(bottom-top)/edge];
}
export async function loadLandscapeAtlas(THREE) {
  try {
    const tex=await new THREE.TextureLoader().loadAsync(new URL('./vride-flemish-foliage.webp?v=1',import.meta.url).href);
    tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
  } catch {
    // The local procedural rig remains a complete fallback for offline or asset failures.
    return null;
  }
}
function makePhotoFlora(THREE,atlas) {
  const pos=[],nrm=[],uv=[],idx=[];
  for(const a of [0,Math.PI*.5]){
    const x=Math.cos(a)*.5,z=Math.sin(a)*.5, start=pos.length/3;
    for(const [i,[side,y]] of [[-1,0],[1,0],[1,1],[-1,1]].entries()){
      pos.push(x*side,y,z*side);
      uv.push(i===0||i===3?0:1,y);
      const n=Math.hypot(x*side,.22+y*.55,z*side);
      nrm.push(x*side/n,(.22+y*.55)/n,z*side/n);
    }
    idx.push(start,start+1,start+2,start,start+2,start+3);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(nrm,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  const props={map:atlas,alphaTest:.43,side:THREE.DoubleSide};
  const mat=new THREE.MeshStandardMaterial({...props,roughness:.96});
  const depth=new THREE.MeshDepthMaterial({...props,depthPacking:THREE.RGBADepthPacking});
  // Both the depth camera and the rider see the same alpha/tile, not a rectangular card shadow.
  for(const m of [mat,depth])m.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 aPhotoFlora;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n#if defined( USE_MAP )\n vMapUv=aPhotoFlora.xy+vMapUv*aPhotoFlora.zw;\n#endif');
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - ?1\.0/,'1.0'));
  };
  return {geo,mat,depth};
}
