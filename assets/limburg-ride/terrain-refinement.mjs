// Display-only terrain refinement. The source AHN pack remains unchanged.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function readTerrainRefinement(buffer,source){
  const view=new DataView(buffer);
  if(String.fromCharCode(...new Uint8Array(buffer,0,8))!=='VRLTF002')throw Error('Ongeldige terreinverfijning');
  const count=view.getUint32(8,true),cells=new Map(),tiles=new Map();
  let at=12;
  for(let i=0;i<count;i++){
    const x=view.getInt32(at,true),n=view.getInt32(at+4,true);
    const size=view.getUint8(at+8);
    if(size!==11&&size!==21)throw Error('Ongeldige terreinresolutie');
    const h=new Float32Array(size*size);
    for(let k=0;k<h.length;k++)h[k]=view.getFloat32(at+9+k*4,true);
    at+=9+h.length*4;
    const cell={x,n,h,size};cells.set(x+','+n,cell);
    const tx=Math.floor(x/1000)*1000,tn=Math.floor(n/1000)*1000;
    const key=[tx,tn,Math.floor((x-tx)/500),Math.floor((n-tn)/500)].join(',');
    if(!tiles.has(key))tiles.set(key,[]);tiles.get(key).push(cell);
  }
  if(at!==buffer.byteLength)throw Error('Onvolledige terreinverfijning');
  const key=(x,n)=>Math.floor(x/10)*10+','+Math.floor(n/10)*10;
  const cellAt=(x,z)=>cells.get(key(x,-z));
  function sample(x,z){
    const c=cellAt(x,z);if(!c)return source.sample(x,z);
    const n=c.size,scale=(n-1)/10,u=clamp((x-c.x)*scale,0,n-1),v=clamp((-z-c.n)*scale,0,n-1);
    const i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v)),a=u-i,b=v-j,k=j*n+i,h=c.h;
    const height=a+b<=1?h[k]+(h[k+1]-h[k])*a+(h[k+n]-h[k])*b:
      h[k+n+1]+(h[k+n]-h[k+n+1])*(1-a)+(h[k+1]-h[k+n+1])*(1-b);
    return {height,quality:Number.isFinite(height)?1:0,cover:source.sample(x,z)?.cover??0};
  }
  function geometry(T,tx,tn,cx=0,cn=0){
    const list=tiles.get([tx,tn,cx,cn].join(','));if(!list?.length)return null;
    const p=[],col=[],uv=[],ix=[];
    const palette=[0x71834d,0x435d31,0x97874e,0x718d48,0x758647,0x527f89,0x587039].map(v=>new T.Color(v));
    for(const c of list){
      const start=p.length/3,valid=[];
      const step=10/(c.size-1);
      for(let j=0;j<c.size;j++)for(let i=0;i<c.size;i++){
        const x=c.x+i*step,z=-c.n-j*step,k=j*c.size+i,h=c.h[k];
        const color=palette[source.sample(x,z)?.cover??0]??palette[0];
        valid.push(Number.isFinite(h));p.push(x,Number.isFinite(h)?h:0,z);col.push(color.r,color.g,color.b);uv.push(x/12,z/12);
      }
      for(let j=0;j<c.size-1;j++)for(let i=0;i<c.size-1;i++){
        const a=j*c.size+i,b=a+1,d=a+c.size,e=d+1;
        if(valid[a]&&valid[b]&&valid[d])ix.push(start+a,start+b,start+d);
        if(valid[b]&&valid[e]&&valid[d])ix.push(start+b,start+e,start+d);
      }
    }
    if(!ix.length)return null;
    const g=new T.BufferGeometry();g.setIndex(ix);
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();return g;
  }
  return {cellAt,hasCell:(x,n)=>cells.has(x+','+n),sample,
    ground:(x,z)=>sample(x,z)?.height??NaN,geometry,
    water:(x,z)=>source.water(x,z),get:(x,n)=>source.get(x,n)};
}
