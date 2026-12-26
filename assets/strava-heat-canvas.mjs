const STOPS=[[32,105,181],[0,163,166],[255,205,64],[245,87,36],[163,0,45]];
/** A fixed, contrasting scale for the number of rides through a map cell. */
export function heatColor(count,max){
  const t=max<=1?Math.max(0,Math.min(1,count/Math.max(max,.000001))):Math.max(0,Math.min(1,Math.log1p(Math.max(0,count))/Math.log1p(max)));
  const v=t*(STOPS.length-1),i=Math.min(STOPS.length-2,Math.floor(v)),f=v-i;
  return STOPS[i].map((c,k)=>Math.round(c+(STOPS[i+1][k]-c)*f));
}

/** Draw the visible heat cells on one canvas, above the map and below routes. */
export function mountHeatCanvas(L,map){
  const pane=map.createPane('vride-heat');pane.style.zIndex='350';pane.style.pointerEvents='none';
  const canvas=document.createElement('canvas');canvas.style.position='absolute';canvas.style.pointerEvents='none';pane.append(canvas);
  let cells=[],maximum=0,visible=true,frame=0,destroyed=false;
  function draw(){
    frame=0;if(destroyed)return;
    const size=map.getSize(),dpr=Math.min(globalThis.devicePixelRatio||1,2);
    L.DomUtil.setPosition(canvas,map.containerPointToLayerPoint([0,0]));
    canvas.style.width=size.x+'px';canvas.style.height=size.y+'px';
    canvas.width=Math.round(size.x*dpr);canvas.height=Math.round(size.y*dpr);
    const ctx=canvas.getContext('2d');if(!ctx||!visible)return;ctx.scale(dpr,dpr);
    const bins=new Map(),step=5;
    for(const cell of cells){
      const [[s,w],[n,e]]=cell.bounds;
      const a=map.latLngToContainerPoint([n,w]),b=map.latLngToContainerPoint([s,e]);
      const x=(a.x+b.x)/2,y=(a.y+b.y)/2,r=Math.max(8,Math.min(160,Math.max(Math.abs(b.x-a.x),Math.abs(b.y-a.y))*.85));
      if(x+r<0||y+r<0||x-r>size.x||y-r>size.y)continue;
      const key=Math.floor(x/step)+':'+Math.floor(y/step),old=bins.get(key);
      if(!old||cell.count>old.count)bins.set(key,{x,y,r,count:cell.count});
    }
    for(const {x,y,r,count} of [...bins.values()].sort((a,b)=>a.count-b.count)){
      const rgb=heatColor(count,maximum).join(','),gradient=ctx.createRadialGradient(x,y,0,x,y,r);
      gradient.addColorStop(0,`rgba(${rgb},0.95)`);gradient.addColorStop(.48,`rgba(${rgb},0.72)`);
      gradient.addColorStop(1,`rgba(${rgb},0)`);ctx.fillStyle=gradient;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
  }
  function schedule(){if(!frame&&!destroyed)frame=requestAnimationFrame(draw);}
  map.on('moveend zoomend resize viewreset',schedule);schedule();
  return {
    setCells(next){cells=Array.isArray(next)?next.filter(c=>Array.isArray(c?.bounds)&&c.bounds.length===2&&Number.isFinite(c.count)&&c.count>0):[];
      maximum=cells.reduce((m,c)=>Math.max(m,c.count),0);schedule();},
    setVisible(value){visible=Boolean(value);schedule();},
    destroy(){destroyed=true;if(frame)cancelAnimationFrame(frame);map.off('moveend zoomend resize viewreset',schedule);pane.remove();cells=[];}
  };
}
