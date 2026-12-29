// A forward-facing narrow-gauge cab. The cab is attached to the camera.
export function createTrainCab(T){
  const cab=new T.Group();
  const dark=new T.MeshStandardMaterial({color:0x303734,roughness:.72,metalness:.18});
  const trim=new T.MeshStandardMaterial({color:0x69716b,roughness:.48,metalness:.45});
  const red=new T.MeshStandardMaterial({color:0x742f2a,roughness:.69,metalness:.12});
  const black=new T.MeshStandardMaterial({color:0x181c1b,roughness:.85});
  const dial=new T.MeshBasicMaterial({color:0xd9e4ce});
  const box=new T.BoxGeometry(1,1,1);
  function part(geometry,material,x,y,z,sx=1,sy=1,sz=1){
    const o=new T.Mesh(geometry,material);o.position.set(x,y,z);o.scale.set(sx,sy,sz);
    cab.add(o);return o;
  }
  // Windshield surround and the sloped dashboard below it.
  part(box,dark,0,.70,-1.18,2.85,.095,.13);
  for(const side of [-1,1]){
    part(box,dark,side*1.12,.03,-1.16,.085,1.35,.13).rotation.z=side*-.04;
    part(box,trim,side*1.075,.03,-1.09,.016,1.30,.025).rotation.z=side*-.04;
  }
  part(box,dark,0,-.70,-1.13,2.85,.43,.3).rotation.x=-.13;
  part(box,red,0,-.485,-1.10,2.7,.026,.26);
  part(box,trim,0,-.512,-.965,2.7,.015,.022);
  const face=new T.MeshBasicMaterial({color:0x202c27});
  let speedNeedle=null;
  for(const [x,r,speed] of [[-.57,.085,true],[-.36,.065,false],[.44,.062,false]]){
    const y=-.60,z=-.91;
    part(new T.CircleGeometry(r,40),black,x,y,z);
    part(new T.CircleGeometry(r*.87,40),face,x,y,z+.001);
    part(new T.RingGeometry(r*.87,r*.97,40),trim,x,y,z+.002);
    for(let i=0;i<=12;i++){
      const a=(-.78+i/12*1.56)*Math.PI;
      const mark=part(new T.PlaneGeometry(r*.035,r*(i%3===0?.19:.10)),dial,
        x+Math.sin(a)*r*.69,y+Math.cos(a)*r*.69,z+.003);
      mark.rotation.z=-a;
    }
    const pivot=new T.Group();pivot.position.set(x,y,z+.004);cab.add(pivot);
    const hand=new T.Mesh(new T.PlaneGeometry(r*.045,r*.61),dial);
    hand.position.y=r*.25;pivot.add(hand);pivot.rotation.z=Math.PI*.7;
    if(speed)speedNeedle=pivot;
    part(new T.CircleGeometry(r*.08,16),trim,x,y,z+.006);
  }
  for(let i=0;i<5;i++){
    const x=.64+i*.085;
    part(box,black,x,-.57,-.92,.044,.055,.025);
    part(box,i===0?red:trim,x,-.558,-.899,.027,.028,.018);
  }
  // Wiper arms rest along the lower edge of the glass.
  for(const side of [-1,1]){
    const arm=part(box,black,side*.77,-.43,-1.08,.32,.012,.014);
    arm.rotation.z=side*.19;
  }
  cab.visible=false;
  cab.setSpeed=metersPerSecond=>{
    if(speedNeedle&&Number.isFinite(metersPerSecond))
      speedNeedle.rotation.z=(.78-Math.max(0,Math.min(1,metersPerSecond*3.6/80))*1.56)*Math.PI;
  };
  return cab;
}
