import {T} from './workshop.mjs';

// Half span (m), stroke frequency (Hz), wrist chord and plumage.
// Positive Z is forward; root is fixed to the caller's reserved perch/path.
const species={
  curlew:[.46,3.8,.135,0x806a54,0x514537],
  lapwing:[.37,4.6,.139,0x304b42,0x252b29],
  skylark:[.165,7.1,.058,0x93724f,0x53432e],
  grouse:[.31,6.1,.145,0x825342,0x503b31],
};
export const birdModes=['perch','takeoff','flight','glide'];
export function wingRig(b,id,size,height){
  const [span,,chord,cover,primary]=species[id];
  for(const s of [-1,1]){
    const side=s<0?'L':'R',length=span-size*.41;
    const shoulder=b.pivot('BirdWing'+side,s*size*.41,height+size*.19,size*.10,inner=>{
      inner.ball(cover,s*length*.235,0,-chord*.19,length*.31,chord*.108,chord*.64);
      const wrist=inner.pivot('BirdWrist'+side,s*length*.43,0,-chord*.10,outer=>{
        const count=b.far?2:5;
        for(let i=0;i<count;i++){
          const k=i/(count-1), broad=id==='lapwing'||id==='grouse';
          const l=length*(.31-(broad?.033:.11)*k);
          outer.ball(i%2?cover:primary,s*l*.76,-chord*.014,-chord*(.02+.44*k),
            l,chord*.044,chord*(b.far?.30:.155), 'plain',0,s*(.07+.36*k));
        }
      });
      wrist.rotation.order='ZYX';
    });
    shoulder.rotation.order='ZYX';
  }
}
// Construct once per clone. No allocations or scene traversal in the frame update.
export function bindBird(item,id,seedPhase){
  const [,hz]=species[id],legs=item.getObjectByName('BirdLegs'),w=[-1,1].map(s=>[s,item.getObjectByName('BirdWing'+(s<0?'L':'R')),item.getObjectByName('BirdWrist'+(s<0?'L':'R'))]);
  return (time,_dist,mode)=>{
    const t=Math.max(0,time);
    const open=mode==='takeoff'?T.MathUtils.smoothstep(t,0,.7):mode==='flight'||mode==='glide'?1:0;
    const u=t*hz*2*Math.PI+seedPhase;
    // Flex on recovery, extend on power stroke. Tip angle lags the shoulder.
    const glide=mode==='glide',stroke=glide?.09+.035*Math.sin(t*.92+seedPhase):.12+.69*Math.sin(u);
    legs.rotation.x=open*(id==='curlew'?1.32:1.04);
    for(const [s,arm,tip] of w){
      arm.rotation.y=s*(1.38*(1-open)+.08*open);
      arm.rotation.z=s*(-.26*(1-open)+stroke*open);
      arm.scale.x=.50+.5*open;
      tip.rotation.y=s*(.22*(1-open)+(.12+(glide?0:.19*(1+Math.cos(u))))*open);
      tip.rotation.z=s*open*(glide?.04:.27*Math.sin(u-.8));
    }
  };
}
