// 2026 season snapshot. Shared identities have one entry and two eligible fields.
const palette=[
  ['CANYON','15181d'],['TREK','c81827'],['BIANCHI','72ddd3','102027'],['SPECIALIZED','fafafa','d51226'],
  ['VAN RYSEL','101d39'],['cannondale','a0ea32','131916'],['Wilier','bc0e2b'],['PINARELLO','17171a'],
  ['ORBEA','073467'],['SCOTT','fdea20','141419'],['GIANT','1446b8'],['LAPIERRE','061f46'],
  ['cervélo','181819'],['COLNAGO','fff7ec','171719'],['RIDLEY','cb1432'],['X-LAB','0c2436'],
  ['FACTOR','131313'],['Liv','67206e']
];
export const raceBrands=palette.map(([text,color,ink='ffffff'])=>({text,color:'#'+color,ink:'#'+ink}));
const teams=[
 ['Alpecin','Premier Tech',0,'083f97','ec162a'],
 ['Bahrain','Victorious',2,'fffcfa','af8845','152642'],
 ['Decathlon','CMA CGM',4,'123ebd','00e7d0'],
 ['EF Education','EasyPost',5,'ff62ad','ffcfeb','221326'],
 ['Groupama','FDJ United',6,'0b2854','ed293f'],
 ['Netcompany','INEOS',7,'003939','ff4200'],
 ['Lidl','Trek',1,'073fa6','ffdd00'],
 ['Lotto','Intermarché',8,'bb0015','fcdc5a'],
 ['Movistar','Team',0,'042654','00c5fa'],
 ['NSN','Cycling Team',9,'65d6e5','ff7268','152736'],
 ['Red Bull','BORA hansgrohe',3,'101e43','ffce00'],
 ['Soudal','Quick-Step',3,'034aa2','ed2939'],
 ['Jayco','AlUla',10,'463388','11bcee'],
 ['Picnic','PostNL',11,'192447','fd7410'],
 ['Visma','Lease a Bike',12,'ffda00','191a19','111111'],
 ['UAE','Team Emirates XRG',13,'ffffff','e51934','14171e'],
 ['Uno-X','Mobility',14,'ffc400','ea1922','1b1513'],
 ['XDS','Astana Team',15,'3cd3e3','ffda15','0a2652'],
 ['AG Insurance','Soudal',3,'082f55','93d027'],
 ['CANYON','//SRAM',0,'4f1d77','ff4988'],
 ['EF Education','Oatly',5,'ff70ae','171319','1f131c'],
 ['FDJ United','SUEZ',3,'102458','ec1c35'],
 ['Fenix','Premier Tech',0,'c83218','111b34'],
 ['Human Powered','Health',16,'572177','ff7629'],
 ['Liv','AlUla Jayco',17,'6d348e','edb6fc'],
 ['SD Worx','Protime',3,'bb0053','ff8c17'],
 ['UAE Team',"L’IMAD",13,'54d6cd','ff6c30','0a2637']
];
export const raceTeams=teams.map(([text,sub,bike,color,accent,ink='ffffff'],id)=>({
 id,text,sub,bike:raceBrands[bike],color:'#'+color,accent:'#'+accent,ink:'#'+ink,
 division:id>=18?'W':[6,8,13,14,16].includes(id)?'MW':'M'
}));
export const summitBrands=[
 ['Red Bull','11224d','ffce00'],['Heineken 0.0','05366e','00ae62'],
 ['Amstel','ac0820','ffda84'],['Duvel','fffdf7','cf0922','be0720'],
 ['Kwaremont','151b30','ee7129'],['Stella Artois','ae0523','e6c997']
].map(([text,color,accent,ink='ffffff'],i)=>({id:27+i,text,color:'#'+color,accent:'#'+accent,ink:'#'+ink}));

// One 10 m module. Reverse the order on the left when the road frame turns by pi.
export function raceCampaign({zone='final',division='M',index=0,side=1,alcohol=true}={}){
 if(!['final','summit'].includes(zone)||!['M','W'].includes(division)||![-1,1].includes(side)||
    !Number.isSafeInteger(index)||index<0)throw new RangeError('Invalid race campaign');
 const pool=raceTeams.filter(t=>t.division.includes(division));
 const team=pool[index%pool.length];
 const [energy,...beers]=summitBrands;
 const beer=beers[index%(alcohol?beers.length:1)];
 const [a,b]=zone==='summit'?[energy,beer]:[team,team.bike];
 const [lead,other]=side===1?[a,b]:[b,a];
 const brands=[lead,lead,null,other];
 return {brands:side===1?brands:brands.reverse(),flag:lead,team};
}

// Optional local artwork. Text and team colours also work without loading any images.
export async function loadRaceLogos(){
 const atlas=new Image();
 atlas.src=new URL('./race-logos-2026.jpg',import.meta.url).href;
 await atlas.decode();
 return atlas;
}
