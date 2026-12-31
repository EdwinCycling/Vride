// All tokens refer to the shared physical Yorkshire graph. A leading minus
// traverses the same road in reverse. The short network requires a few return
// sections; no distance is added to the source roads.
const revision='herriot-dales-r2';
const routes=[
 ['swaledale','Herriot · Swaledale','darrowby',
  ['dales-road','swaledale','tan-hill-road','moor-return','swaledale','buttertubs-north','buttertubs-south','fleet-moss-road','upper-dale','park-rash-road','market-road'],'hills'],
 ['tan-hill','Herriot · Tan Hill','reeth',
  ['-dales-road','-askrigg-road','-wensleydale','fleet-moss-road','upper-dale','park-rash-road','market-road','-askrigg-road','-wensleydale','-buttertubs-south','-buttertubs-north','tan-hill-road','moor-return'],'hills'],
 ['high-dales','Herriot · High Dales','hawes',
  ['-buttertubs-south','-buttertubs-north','-swaledale','-moor-return','-tan-hill-road','buttertubs-north','buttertubs-south','wensleydale','askrigg-road','-market-road','-park-rash-road','-upper-dale','-fleet-moss-road'],'mountain'],
 ['wensleydale','Herriot · Wensleydale','darrowby',
  ['dales-road','swaledale','buttertubs-north','buttertubs-south','wensleydale','askrigg-road','dales-road','-moor-return','-tan-hill-road','buttertubs-north','buttertubs-south','fleet-moss-road','upper-dale','park-rash-road','market-road'],'hills'],
 ['wharfedale','Herriot · Park Rash','darrowby',
  ['dales-road','swaledale','buttertubs-north','buttertubs-south','wensleydale','askrigg-road','-market-road','-park-rash-road','-upper-dale','-fleet-moss-road','wensleydale','askrigg-road'],'mountain'],
 ['grand-tour','Herriot · Grand Tour','darrowby',
  ['dales-road','swaledale','tan-hill-road','moor-return','-dales-road','-market-road','-park-rash-road','-upper-dale','-fleet-moss-road','wensleydale','askrigg-road'],'combined']
];
const edge=token=>token.startsWith('-')?'-herriot-'+token.slice(1):'herriot-'+token;
const reverse=legs=>[...legs].reverse().map(e=>e.startsWith('-')?e.slice(1):'-'+e);
const descriptions={
 swaledale:'Via Swaledale, Tan Hill en Buttertubs terug naar Darrowby, met een terugkerend stuk bij Muker.',
 'tan-hill':'Langere combinatie met Tan Hill, Wensleydale en de dalwegen rond Hawes.',
 'high-dales':'Bergachtige ronde via Buttertubs, Fleet Moss en Park Rash.',
 wensleydale:'Langere dalronde via Wensleydale, Askrigg en de verbindingen naar Park Rash. Bevat enkele steile passages.',
 wharfedale:'Compactere bergachtige ronde met Park Rash, Upper Dale en de wegen rond Askrigg.'
};
const localCircuits=routes.flatMap(([id,name,start,legs,category])=>{
 const edges=legs.map(edge);
 const base={name,start:'herriot-'+start,category,catalogueKind:'combination',region:'Yorkshire Dales',countryCodes:['GB'],source:'Virtueel ontworpen',
  physicalCourseRevision:revision,
  description:descriptions[id]??'Verbonden wegen door de Yorkshire Dales, met enkele terugkerende dal- en paswegen.'};
 const forwardId='herriot-'+id,reverseId=forwardId+'-reverse';
 return [{...base,id:forwardId,edges},
  {...base,id:reverseId,name:name+' · omgekeerd',edges:reverse(edges)}];
});
const snowridge=['-herriot-access',...([2,3,0,1].map(q=>'scenicloop-snowridge-'+q)),'herriot-access'];
const connection={start:'herriot-darrowby',category:'combined',catalogueKind:'combination',region:'Yorkshire Dales · Snowridge',countryCodes:['GB','CH'],source:'Virtueel ontworpen',physicalCourseRevision:revision,
 description:'Via de westelijke kruising van Snowridge en terug naar Darrowby.'};
export const HERRIOT_CIRCUITS=Object.freeze([...localCircuits,
 {...connection,id:'herriot-snowridge',name:'Herriot · Snowridge',edges:snowridge},
 {...connection,id:'herriot-snowridge-reverse',name:'Herriot · Snowridge · omgekeerd',edges:reverse(snowridge)}
]);

// Short training rounds: simple closed circuits of existing connected roads.
// Independent catalogue entries, not repeats or replacements for main routes.
const shortRoutes=[
 ['dales-buttertubs','Dales & Buttertubs', ['dales-road','swaledale','buttertubs-north','buttertubs-south','wensleydale','askrigg-road'],'hills','Via Reeth en Muker over Buttertubs, gevolgd door Hawes en Askrigg terug naar Darrowby.'],
 ['fleet-park-rash','Fleet Moss & Park Rash',['-askrigg-road','-wensleydale','fleet-moss-road','upper-dale','park-rash-road','market-road'],'mountain','Door Askrigg naar Hawes, over Fleet Moss en Park Rash en langs de markt terug naar Darrowby.'],
 ['dales-panorama','Dales Panorama',['dales-road','swaledale','buttertubs-north','buttertubs-south','fleet-moss-road','upper-dale','park-rash-road','market-road'],'mountain','Afwisselende pasronde via Reeth, Buttertubs, Fleet Moss en Park Rash.'],
 ['tan-buttertubs','Tan Hill & Buttertubs',['dales-road','-moor-return','-tan-hill-road','buttertubs-north','buttertubs-south','wensleydale','askrigg-road'],'hills','Van Reeth over de moorlandweg naar Tan Hill en daarna Buttertubs en Wensleydale. Een pittige korte ronde.']
];
export const HERRIOT_SHORT_CIRCUITS=Object.freeze(shortRoutes.flatMap(([id,title,legs,category,description])=>{
 const edges=legs.map(edge),name=`Herriot · ${title} (kort)`,forwardId='herriot-short-'+id;
 const base={name,start:'herriot-darrowby',category,catalogueKind:'combination',region:'Yorkshire Dales',countryCodes:['GB'],source:'Virtueel ontworpen',physicalCourseRevision:revision,description};
 return [{...base,id:forwardId,edges},{...base,id:forwardId+'-reverse',name:name+' · omgekeerd',edges:reverse(edges)}];
}));
// Finish at the existing Reeth node. Every leg is timed at its full length.
export const HERRIOT_TIME_TRIALS=Object.freeze([{
 id:'tt-herriot-dales-classic',name:'Herriot · Dales Classic',category:'hilly',
 terrainType:'yorkshire-dales',region:'Yorkshire Dales',countryCodes:['GB'],
 start:'herriot-buttertubs',startLabel:'Buttertubs',finishLabel:'Reeth',
 source:'Virtueel ontworpen',description:'Van Buttertubs via Muker, Tan Hill, Hawes, Fleet Moss en Park Rash naar Reeth.',
 physicalCourseRevision:'herriot-dales-classic-r1',
 edges:['-herriot-buttertubs-north','herriot-tan-hill-road','herriot-moor-return','herriot-swaledale',
  'herriot-buttertubs-north','herriot-buttertubs-south','herriot-fleet-moss-road','herriot-upper-dale',
  'herriot-park-rash-road','herriot-market-road','herriot-dales-road']
}]);
