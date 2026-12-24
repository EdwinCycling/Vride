// Build the public offline gazetteer from the pinned GeoNames source downloads.
// Usage: node tools/build-reverse-geo-gazetteer.cjs <directory>
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const dir=process.argv[2];if(!dir)throw Error('Source directory required');
const hashes={
 'cities500.zip':'7dfc2a1911bfb80b4f6b0d943860b00178be4dfc1fd16a694f69992a48582c07',
 'countryInfo.txt':'79f8f59ea01cbb40438bf1856dd6c2ff201f03f8fc72d0530b2646aaf603ef04',
 'admin1CodesASCII.txt':'f8f097f17c62ce2d751a235be3cae5ca5d099c5794d8eab3afb0385f08f05813'
};
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
for(const [file,expected] of Object.entries(hashes))if(sha(fs.readFileSync(path.join(dir,file)))!==expected)throw Error('Unexpected GeoNames source: '+file);
// Extract cities500.zip with the operating system archive tool before building.
// Verify the extracted content against the exact entry in the pinned ZIP.
const zip=fs.readFileSync(path.join(dir,'cities500.zip'));
let end=-1;for(let i=zip.length-22;i>=Math.max(0,zip.length-65557);i--)if(zip.readUInt32LE(i)===0x06054b50){end=i;break;}
if(end<0)throw Error('Invalid ZIP');
let pos=zip.readUInt32LE(end+16),entry=null;
for(let i=0;i<zip.readUInt16LE(end+10);i++){
 if(zip.readUInt32LE(pos)!==0x02014b50)throw Error('Invalid ZIP directory');
 const method=zip.readUInt16LE(pos+10),size=zip.readUInt32LE(pos+20),n=zip.readUInt16LE(pos+28),extra=zip.readUInt16LE(pos+30),comment=zip.readUInt16LE(pos+32),offset=zip.readUInt32LE(pos+42);
 if(zip.toString('utf8',pos+46,pos+46+n)==='cities500.txt')entry={method,size,offset};
 pos+=46+n+extra+comment;
}
if(!entry||![0,8].includes(entry.method)||zip.readUInt32LE(entry.offset)!==0x04034b50)throw Error('Missing ZIP entry');
const offset=entry.offset+30+zip.readUInt16LE(entry.offset+26)+zip.readUInt16LE(entry.offset+28);
const compressed=zip.subarray(offset,offset+entry.size),raw=entry.method===8?zlib.inflateRawSync(compressed):compressed;
const lines=x=>x.toString('utf8').replace(/^\uFEFF/,'').split(/\r?\n/).filter(s=>s&&!s.startsWith('#'));
const countries=new Set(lines(fs.readFileSync(path.join(dir,'countryInfo.txt'))).map(s=>s.split('\t')[0]).filter(s=>/^[A-Z]{2}$/.test(s)));
const regions={};for(const line of lines(fs.readFileSync(path.join(dir,'admin1CodesASCII.txt')))){
 const [key,name]=line.split('\t');if(/^[A-Z]{2}\.[A-Z0-9]+$/.test(key)&&name&&name.length<=200)regions[key]=name;
}
const places=[],seen=new Set();
for(const line of lines(raw)){
 const f=line.split('\t'),id=Number(f[0]),lat=Number(f[4]),lon=Number(f[5]),code=f[8],name=f[1]?.trim();
 if(f.length!==19||!Number.isSafeInteger(id)||seen.has(id)||!name||name.length>200||f[6]!=='P'||!/^PPL(?:$|A[1-5]?$|C$|G$|L$|S$|X$)/.test(f[7])||!countries.has(code)||!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180)continue;
 seen.add(id);const region=code+'.'+f[10];places.push([Math.round(lat*100000),Math.round(lon*100000),name,code,regions[region]||'']);
}
places.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2].localeCompare(b[2]));
const data=Buffer.from(JSON.stringify({schema:1,places})),packed=zlib.gzipSync(data,{level:9,mtime:0});
const manifest={schema:1,snapshotDate:'2026-12-24',provider:'GeoNames',license:'CC-BY-4.0',
 source:'https://download.geonames.org/export/dump/cities500.zip',sourceHashes:hashes,
 attribution:'GeoNames (geonames.org)',places:places.length,plainBytes:data.length,compressedBytes:packed.length,
 plainSha256:sha(data),compressedSha256:sha(packed)};
const dest=path.join(__dirname,'..','assets','geo-public');
fs.writeFileSync(path.join(dest,'geonames-cities500-20261224.json.gz'),packed);
fs.writeFileSync(path.join(dest,'geonames-cities500-20261224.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({places:places.length,plainBytes:data.length,compressedBytes:packed.length,sha256:sha(packed)}));
