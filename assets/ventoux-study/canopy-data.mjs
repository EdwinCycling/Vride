// Five-byte little-endian records from pack_canopy.py.
// 18 bits hold the 500 x 500 cell, 9 bits the height in decimetres,
// and 8 bits the estimated crown width in decimetres.
export function decodeCanopyTile(buffer,count){
  if(!(buffer instanceof ArrayBuffer)||!Number.isInteger(count)||count<0||buffer.byteLength!==count*5)
    throw Error('Ongeldige grootte vegetatietegel');
  const view=new DataView(buffer),peaks=new Array(count);
  for(let i=0;i<count;i++){
    const word=view.getUint32(i*5,true),cell=word&0x3ffff,height=(word>>>18)&0x1ff,
      width=(word>>>27)|(view.getUint8(i*5+4)<<5);
    if(cell>=250000||height<30||width<24||width>140)throw Error('Ongeldige vegetatiehoogte');
    peaks[i]=[cell%500,Math.floor(cell/500),height/10,width/10];
  }
  return peaks;
}
