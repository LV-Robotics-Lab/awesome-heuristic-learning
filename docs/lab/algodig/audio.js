// Decode simple RIFF in place. Web Audio is used only for listening, so
// the device's preferred playback rate never changes classifier inputs.
export const maxBytes=10*1024*1024;
const rates=[8000,11025,12000,16000,22050,24000,32000,44100,48000,88200,96000];

export function decode(bytes){
  if(bytes.byteLength>maxBytes)throw Error('size');
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);
  const id=p=>String.fromCharCode(...bytes.subarray(p,p+4));
  if(bytes.length<44||id(0)!=='RIFF'||id(8)!=='WAVE'||u32(4)+8>bytes.length)throw Error('format');
  let fmt=0,start=0,length=0;
  for(let pos=12;pos+8<=bytes.length;){
    const n=u32(pos+4);
    if(pos+8+n>bytes.length)throw Error('length');
    if(id(pos)==='fmt '&&n>=16)fmt=pos+8;
    if(id(pos)==='data'){start=pos+8;length=n;break}
    pos+=8+n+(n&1);
  }
  if(!fmt||!start)throw Error('format');
  const kind=u16(fmt),channels=u16(fmt+2),rate=u32(fmt+4),stride=u16(fmt+12),bits=u16(fmt+14);
  const n=length/stride;
  if(![1,2].includes(channels)||![16,24,32].includes(bits)||stride!==channels*(bits/8)||
    !(kind===1||kind===3&&bits===32)||!Number.isInteger(n)||!rates.includes(rate))throw Error('format');
  if(n<rate/40||n>6*rate)throw Error('length');
  const read=kind===3?p=>v.getFloat32(p,true):bits===16?p=>v.getInt16(p,true)/32768:
    bits===24?p=>(u16(p)+65536*v.getInt8(p+2))/8388608:p=>v.getInt32(p,true)/2147483648;
  const mono=new Float64Array(n);
  let peak=0,lo=Infinity,hi=-Infinity;
  for(let i=0;i<n;i++){
    const pos=start+stride*i;
    const x=mono[i]=channels===1?read(pos):.5*(read(pos)+read(pos+bits/8));
    if(!Number.isFinite(x)||Math.abs(x)>16)throw Error('format');
    lo=Math.min(lo,x);hi=Math.max(hi,x);peak=Math.max(peak,Math.abs(x));
  }
  if(hi===lo)throw Error('flat');
  return {mono,rate,peak};
}
