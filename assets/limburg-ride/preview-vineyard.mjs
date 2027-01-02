import {randomAt} from './preview-geometry.mjs';

// Generate trellises only in mapped vineyard parcels. Fixed row coordinates
// keep the planting stable as the viewer moves.
export function vineyardLayout(vineyards,{x,z,ground,roadDistance,obstacles}){
  const leaves=[],farLeaves=[],stems=[],cordons=[],posts=[],wires=[],grapes=[];
  const palette=[0xe4edcf,0xf2f1d9,0xcbdcba,0xe3e9bc];
  const clear=(xx,zz)=>roadDistance(xx,zz)>1.4&&Number.isFinite(ground(xx,zz))&&
    !obstacles.conflict({x:xx,z:zz,width:.8,depth:.8,yaw:0},.2);
  for(const vineyard of vineyards)for(const row of vineyard.rows){
    const [a,b]=row,ax=a[0],az=-a[1],dx=b[0]-ax,dz=-b[1]-az,len=Math.hypot(dx,dz);
    if(len<5)continue;
    const along=((x-ax)*dx+(z-az)*dz)/len;
    const closest=Math.max(0,Math.min(len,along));
    if(Math.hypot(ax+dx*closest/len-x,az+dz*closest/len-z)>470)continue;
    const yaw=Math.atan2(dx,dz),at=d=>[ax+dx*d/len,az+dz*d/len];
    const begin=Math.max(0,Math.floor((along-460)/1.3)*1.3),end=Math.min(len,along+460);
    for(let d=begin+.65;d<end;d+=1.3){
      const [xx,zz]=at(d),dist=Math.hypot(xx-x,zz-z);
      const step=Math.round((d-.65)/1.3);
      if(dist>120&&step%(dist>280?5:3)!==0)continue;
      if(dist>460||!clear(xx,zz))continue;
      const y=ground(xx,zz),seed=randomAt(Math.round(xx*3),Math.round(zz*3),25);
      const color=palette[Math.floor(seed*palette.length)];
      const leaf={x:xx,y:y+1.12,z:zz,w:.48,h:.49,d:dist<120?.78:dist<280?1.95:3.25,yaw,color};
      (dist<120?leaves:farLeaves).push(leaf);
      if(dist<145){
        stems.push({x:xx,y:y+.48,z:zz,w:.075,h:.98,d:.075,yaw});
        cordons.push({x:xx,y:y+.88,z:zz,w:.055,h:.055,d:1.04,yaw});
      }
      if(dist<35&&seed>.28){
        const gx=xx+Math.cos(yaw)*.25,gz=zz-Math.sin(yaw)*.25;
        for(let i=0;i<5;i++){
          const a=i*2.4,r=i===4?0:.047;
          grapes.push({x:gx+Math.cos(a)*r,y:y+.94-i*.036,z:gz+Math.sin(a)*r,
            w:.044,h:.052,d:.044,yaw,color:seed>.6?0x59465f:0x748547});
        }
      }
    }
    const first=Math.max(0,Math.floor((along-150)/5.2)*5.2);
    for(let d=first;d+5.2<len&&d<along+150;d+=5.2){
      const [xx,zz]=at(d),[bx,bz]=at(d+5.2);
      if(Math.hypot(xx-x,zz-z)>150||!clear(xx,zz)||!clear(bx,bz))continue;
      const y=ground(xx,zz),by=ground(bx,bz);
      posts.push({x:xx,y:y+.85,z:zz,w:.10,h:1.75,d:.10,yaw});
      if(Math.hypot(xx-x,zz-z)<90)for(const h of [.72,1.37]){
        wires.push({x:(xx+bx)/2,y:(y+by)/2+h,z:(zz+bz)/2,w:.018,h:.018,d:Math.hypot(5.2,by-y),
          yaw,pitch:-Math.atan2(by-y,5.2)});
      }
    }
  }
  return {leaves,farLeaves,stems,cordons,posts,wires,grapes};
}
