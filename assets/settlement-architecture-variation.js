const palettes={
 alpine:{walls:[0xcbbc9e,0xbdae91,0xd3c6b0,0xb7a78a],roofs:[0x56514a,0x534c47,0x615347,0x4a4b47],civic:['stone-chapel']},
 lowlands:{walls:[0x975e49,0xad8060,0xd1b795,0x855b49],roofs:[0x523b35,0x68463b,0x4c4947,0x7d5140],civic:['chapel','reading-room']},
 paris:{walls:[0xd6c4a6,0xc8b79c,0xbbb2a4,0xd9cbb4],roofs:[0x58626b,0x626b72,0x4c555c,0x697176],civic:['reading-room','civic-hall']},
 italy:{walls:[0xc8876e,0xd3a778,0xbfa482,0xc3a490],roofs:[0x925941,0xa26448,0x84523e,0x9b694c],civic:['duomo-facade','loggia']},
 borderlands:{walls:[0xa59c86,0x8e8d80,0xb1a58f,0x998e7c],roofs:[0x464c50,0x5c514b,0x49545a,0x514b45],civic:['stone-chapel','reading-room']}
};
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
export function civicArchetype(site){
 const p=palettes[site.style];if(!p)throw new RangeError(`Unknown settlement style ${site.style}`);
 if(site.id==='tuesday-flanders-route'&&site.type==='kwaremont')return 'kwaremont-church';
 if(site.id==='flanders-net-link-0'&&site.type==='village')return 'kwaremont-church';
 if(site.id==='flanders-net-link-3'&&site.type==='village')return 'chapel';
 // Curated variants avoid duplicate chapel-only sites in the connected world.
 if(site.id==='hill-to-bay'&&site.style==='lowlands')return 'reading-room';
 if(site.id==='tuesday-border-route'&&site.style==='borderlands')return 'reading-room';
 const key=`${site.id}|${Math.round(site.station)}|${site.style}|civic`;
 const h=hash(key);return p.civic[h%p.civic.length];
}
export function buildingPalette(style,variation,kind){
 const p=palettes[style];if(!p)throw new RangeError(`Unknown settlement style ${style}`);
 const i=((variation|0)%p.walls.length+p.walls.length)%p.walls.length;
 return Object.freeze({wall:p.walls[i],roof:p.roofs[(i+(kind==='barn'?1:0))%p.roofs.length]});
}
export const CIVIC_MODEL_TRIANGLE_BUDGET=24000;
export const CIVIC_FOOTPRINT_CLEARANCE_M=.55;
