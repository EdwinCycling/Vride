/** Raw GPS height/grade observation summary. Never interpolates missing height or implies measured terrain accuracy. */
const R=Math.PI/180,E=6371008.8;
const valid=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
function meters(a,b){const x=(b[1]-a[1])*R,y=(b[0]-a[0])*R,h=Math.sin(x/2)**2+Math.cos(a[1]*R)*Math.cos(b[1]*R)*Math.sin(y/2)**2;return 2*E*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));}
export function summarizeOriginalElevationProfile(coords,{minimumWindowMeters=100,maximumWindowMeters=350}={}){
 if(!Array.isArray(coords)||coords.length<2||coords.length>200000||!valid(minimumWindowMeters,20,1000)||!valid(maximumWindowMeters,minimumWindowMeters,2000))throw new RangeError('valid original coordinates and grade window required');
 let distanceMeters=0,knownDistanceMeters=0,knownPoints=0,ascentKnown=0,min=null,max=null;
 const runs=[],pointRecords=[];
 let current=[];
 for(let i=0;i<coords.length;i++){
   const p=coords[i],prev=coords[i-1];
   if(!Array.isArray(p)||!valid(p[0],-180,180)||!valid(p[1],-90,90)||(p[2]!=null&&!valid(p[2],-12000,10000)))throw new RangeError('invalid original coordinate');
   const d=i?meters(prev,p):0;distanceMeters+=d;
   if(p[2]!==null&&p[2]!==undefined){
     knownPoints++;min=min===null?p[2]:Math.min(min,p[2]);max=max===null?p[2]:Math.max(max,p[2]);
     const row={distanceMeters,elevationMeters:p[2]};current.push(row);pointRecords.push(row);
     if(i&&prev[2]!=null){knownDistanceMeters+=d;ascentKnown+=Math.max(0,p[2]-prev[2]);}
   }else{if(current.length)runs.push(current);current=[];pointRecords.push({distanceMeters,elevationMeters:null});}
 }
 if(current.length)runs.push(current);
 let maxGrade=null,minGrade=null,gradeWindowCount=0,minMeasuredWindow=null,maxMeasuredWindow=null;
 // Only two actual recorded vertices separated by >= min and <= max; no synthetic altitude.
 for(const run of runs){
   let j=1;
   for(let i=0;i<run.length-1;i++){
     j=Math.max(j,i+1);
     while(j<run.length&&run[j].distanceMeters-run[i].distanceMeters<minimumWindowMeters)j++;
     if(j===run.length)break;
     const d=run[j].distanceMeters-run[i].distanceMeters;
     if(d>maximumWindowMeters)continue;
     const grade=100*(run[j].elevationMeters-run[i].elevationMeters)/d;
     maxGrade=maxGrade===null?grade:Math.max(maxGrade,grade);minGrade=minGrade===null?grade:Math.min(minGrade,grade);
     minMeasuredWindow=minMeasuredWindow===null?d:Math.min(minMeasuredWindow,d);maxMeasuredWindow=maxMeasuredWindow===null?d:Math.max(maxMeasuredWindow,d);gradeWindowCount++;
   }
 }
 return {method:'original-gps-raw-actual-vertex-windows-v1',distanceMeters,pointCount:coords.length,knownPoints,pointCoverage:knownPoints/coords.length,
   distanceCoverage:distanceMeters>0?knownDistanceMeters/distanceMeters:0,knownDistanceMeters,
   minElevationMeters:min,maxElevationMeters:max,knownAscentMeters:knownPoints?ascentKnown:null,
   ascentMeters:knownPoints===coords.length?ascentKnown:null,segments:runs,gradeWindowCount,minimumWindowMeters,maximumWindowMeters,
   minMeasuredWindowMeters:minMeasuredWindow,maxMeasuredWindowMeters:maxMeasuredWindow,
   maxUphillPercent:maxGrade===null?null:Math.max(0,maxGrade),maxDownhillPercent:minGrade===null?null:Math.min(0,minGrade)};
}
