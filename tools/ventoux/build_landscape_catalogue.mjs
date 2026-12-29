// Derive catalogue scenery from mapped OSM footprints near each Ventoux road.
// This is an approximate, reproducible landscape index, not a vegetation survey.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pointAt,profileHeight} from '../../assets/ventoux-runtime/study-model.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const read=p=>readFileSync(resolve(root,p),'utf8');
const source=JSON.parse(read('assets/ventoux-runtime/source.json'));
const compiled=JSON.parse(read('assets/ventoux-runtime/compiled/compiled.json'));
const radius=120,cell=500,step=200,grid=new Map();
const key=(x,y)=>x+','+y;
function index(item,bounds){
 for(let x=Math.floor((bounds[0]-radius)/cell);x<=Math.floor((bounds[2]+radius)/cell);x++)
  for(let y=Math.floor((bounds[1]-radius)/cell);y<=Math.floor((bounds[3]+radius)/cell);y++){
   const k=key(x,y);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(item);
  }
}
function kindMask(f){
 const t=f.tags??{},k=f.kind;
 if(k==='forest'||k==='wood')return 1;
 if(['farmland','vineyard','orchard','meadow'].includes(k))return 8;
 if(k==='scree'||k==='bare_rock')return 4;
 if(k==='building')return 32|((t.historic||t.amenity==='place_of_worship'||['church','chapel'].includes(t.building))?16:0);
 return 0;
}
for(const f of source.features){
 const mask=kindMask(f);if(!mask||!f.ring?.length)continue;
 const xs=f.ring.map(p=>p[0]),ys=f.ring.map(p=>p[1]),bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
 index({ring:f.ring,holes:f.holes??[],mask,bounds},bounds);
}
for(const p of source.pois??[]){
 const t=p.tags??{},mask=(t.historic||t.amenity==='place_of_worship'||t.tourism==='attraction'?16:0)|(t.place?32:0);
 if(!mask||!p.point)continue;
 const [x,y]=p.point;index({point:p.point,mask,bounds:[x,y,x,y]},[x,y,x,y]);
}
function inside(x,y,ring){
 let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i],[c,d]=ring[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
 }return hit;
}
function nearRing(x,y,ring){
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[j],[c,d]=ring[i],dx=c-a,dy=d-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
  if((x-a-t*dx)**2+(y-b-t*dy)**2<=radius**2)return true;
 }return false;
}
function maskAt(x,y){
 let mask=0;for(const f of grid.get(key(Math.floor(x/cell),Math.floor(y/cell)))??[]){
  const [a,b,c,d]=f.bounds;if(x<a-radius||x>c+radius||y<b-radius||y>d+radius)continue;
  if(f.point){if(Math.hypot(x-f.point[0],y-f.point[1])<=radius)mask|=f.mask;continue;}
  if((inside(x,y,f.ring)&&!f.holes.some(h=>inside(x,y,h)))||nearRing(x,y,f.ring)||f.holes.some(h=>nearRing(x,y,h)))mask|=f.mask;
 }return mask;
}
const sections={};
for(const e of compiled.edges){
 const count=Math.ceil(e.lengthMeters/step),runs=[];
 for(let i=0;i<count;i++){
  const a=e.lengthMeters*i/count,b=e.lengthMeters*(i+1)/count,m=(a+b)/2,[x,y]=pointAt(e,m);
  const lo=Math.max(0,m-50),hi=Math.min(e.lengthMeters,m+50);
  const grade=Math.abs(profileHeight(e.elevationProfile,hi)-profileHeight(e.elevationProfile,lo))/(hi-lo||1);
  const mask=maskAt(x,y)|(grade>=.025?2:0),length=b-a;
  if(runs.at(-1)?.[1]===mask)runs.at(-1)[0]+=length;else runs.push([length,mask]);
 }
 sections[e.id]=runs.map(([length,mask])=>[Math.round(length*1000)/1000,mask]);
 const sum=sections[e.id].reduce((n,r)=>n+r[0],0);
 sections[e.id].at(-1)[0]=Math.round((sections[e.id].at(-1)[0]+e.lengthMeters-sum)*1000)/1000;
}
const start='// BEGIN GENERATED VENTOUX LANDSCAPES',end='// END GENERATED VENTOUX LANDSCAPES';
const block=start+'\nconst VENTOUX_LANDSCAPES='+JSON.stringify(sections)+';\n'+end;
for(const file of ['assets/ventoux-runtime/world-catalogue.mjs','assets/ventoux-study/world-catalogue.mjs']){
 let text=read(file),a=text.indexOf(start),b=text.indexOf(end);
 if(a>=0&&b>=a)text=text.slice(0,a)+block+text.slice(b+end.length);
 else text=text.trimEnd()+'\n\n'+block+'\n';
 if(process.argv.includes('--check')){if(text!==read(file))throw Error('Landscape catalogue out of date: '+file);}
 else writeFileSync(resolve(root,file),text);
}
console.log('Ventoux landscape sections: '+Object.keys(sections).length+' roads');
