const routes=[
 ['swaledale','Herriot · Swaledale', 'darrowby',['dales-road','swaledale','buttertubs-north','buttertubs-south','wensleydale','askrigg-road'],'hills'],
 ['tan-hill','Herriot · Tan Hill', 'reeth',['swaledale','tan-hill-road','moor-return'],'hills'],
 ['high-dales','Herriot · High Dales', 'hawes',['fleet-moss-road','upper-dale','park-rash-road','market-road','dales-road','swaledale','buttertubs-north','buttertubs-south'],'mountain'],
 ['wensleydale','Herriot · Wensleydale', 'darrowby',['-askrigg-road','-wensleydale','-buttertubs-south','-buttertubs-north','tan-hill-road','moor-return','-dales-road'],'hills'],
 ['wharfedale','Herriot · Park Rash', 'darrowby',['-market-road','-park-rash-road','-upper-dale','-fleet-moss-road','wensleydale','askrigg-road'],'mountain'],
 ['grand-tour','Herriot · Grand Tour', 'darrowby',['dales-road','swaledale','tan-hill-road','moor-return','-dales-road','-market-road','-park-rash-road','-upper-dale','-fleet-moss-road','wensleydale','askrigg-road'],'combined']
];
const edge=token=>token.startsWith('-')?'-herriot-'+token.slice(1):'herriot-'+token;
const reverse=legs=>[...legs].reverse().map(e=>e.startsWith('-')?e.slice(1):'-'+e);
const localCircuits=routes.flatMap(([id,name,start,legs,category])=>{
 const edges=legs.map(edge);
 const base={name,start:'herriot-'+start,category,catalogueKind:'combination',region:'Yorkshire Dales',countryCodes:['GB'],source:'Virtueel ontworpen',
  description:'Virtueel ontworpen Yorkshire-ronde met gedeelde wegen en hoogteprofielen.'};
 return [{...base,id:'herriot-'+id,edges},{...base,id:'herriot-'+id+'-reverse',name:name+' · omgekeerd',edges:reverse(edges)}];
});
const snowridge=['-herriot-access',...([2,3,0,1].map(q=>'scenicloop-snowridge-'+q)),'herriot-access'];
const connection={start:'herriot-darrowby',category:'combined',catalogueKind:'combination',region:'Yorkshire Dales · Snowridge',countryCodes:['GB','CH'],source:'Virtueel ontworpen',
 description:'Via de westelijke kruising van Snowridge en terug naar Darrowby.'};
export const HERRIOT_CIRCUITS=Object.freeze([...localCircuits,
 {...connection,id:'herriot-snowridge',name:'Herriot · Snowridge',edges:snowridge},
 {...connection,id:'herriot-snowridge-reverse',name:'Herriot · Snowridge · omgekeerd',edges:reverse(snowridge)}
]);
