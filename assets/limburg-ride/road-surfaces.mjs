import {surfaceUV} from '../ventoux-runtime/surface-materials.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// The same triangles provide the rendered pavement and bicycle contact.
export function createRoadSurfacePlanner(T,model){
  function edge(f,d){
    return [f.x+f.tz*d,f.y,f.z-f.tx*d];
  }
  function quad(a,b){
    return [edge(a,-a.negativeWidth),edge(a,a.positiveWidth),
      edge(b,b.positiveWidth),edge(b,-b.negativeWidth)];
  }
  function point(poly,u,v){
    return [0,1,2].map(k=>u+v<=1
      ?poly[0][k]+v*(poly[1][k]-poly[0][k])+u*(poly[3][k]-poly[0][k])
      :poly[2][k]+(1-v)*(poly[3][k]-poly[2][k])+(1-u)*(poly[1][k]-poly[2][k]));
  }
  function section(s){
    s=clamp(Number(s)||0,0,model.length);
    const pair=model.bracket(s),a=model.stations[pair.a],b=model.stations[pair.b];
    return {a,b,u:(s-a)/(b-a||1),poly:quad(model.frameAt(a),model.frameAt(b))};
  }
  function sample(s,lane=0,reverse=false,out={}){
    const f=model.frameAt(s),r=section(s);
    const d=clamp(-(Number(lane)||0)*(reverse?-1:1),-f.negativeWidth+Math.min(.08,f.negativeWidth*.2),
      f.positiveWidth-Math.min(.08,f.positiveWidth*.2));
    const v=(d+f.negativeWidth)/(f.negativeWidth+f.positiveWidth||1);
    const p=point(r.poly,r.u,clamp(v,0,1));
    [out.x,out.y,out.z]=p;out.tx=f.tx*(reverse?-1:1);out.tz=f.tz*(reverse?-1:1);
    out.lane=lane;out.laneAvailable=Math.max(0,Math.min(f.negativeWidth+d,f.positiveWidth-d));
    return out;
  }
  function heightAt(s,x,z){
    const f=model.frameAt(s);
    // Project the tyre position along this local road branch.
    const at=clamp(s+(x-f.x)*f.tx+(z-f.z)*f.tz,0,model.length),q=model.frameAt(at);
    const d=(x-q.x)*q.tz-(z-q.z)*q.tx;
    return sample(at,-d,false,{}).y;
  }
  function mesh(start,end,kind){
    if(kind!=='road')return null;
    const positions=[],indices=[];
    for(let i=model.bracket(start).a;i<model.stations.length-1&&model.stations[i]<end;i++){
      const s=model.stations[i],b=model.stations[i+1],poly=quad(model.frameAt(s),model.frameAt(b)),n=positions.length/3;
      for(const p of poly)positions.push(...p);
      indices.push(n,n+1,n+3,n+1,n+2,n+3);
    }
    if(!indices.length)return null;
    const g=new T.BufferGeometry();g.setIndex(indices);
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.computeVertexNormals();surfaceUV(T,g,'ground',5);return g;
  }
  return {sample,heightAt,mesh};
}
