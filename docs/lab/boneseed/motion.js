// Local import for demo.read_motion's qpos/fps interface. Numeric NPY 1–3
// only, stored or deflated. Never unpack filenames to disk or load pickles.
import {framesMax} from './kernel.js';
const fail=()=>{throw Error('Expected a 50 Hz NPZ with finite qpos[T,36]')};
const max=framesMax*36*8+2048;
const text=b=>new TextDecoder('ascii').decode(b);
async function unpack(b,n,method){
  if(n>max||!n)fail();
  if(method===0){if(b.length!==n)fail();return b}
  if(method!==8)fail();
  const reader=new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const dst=new Uint8Array(n);
  let i=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    if(i+value.length>n){await reader.cancel();fail()}
    dst.set(value,i);i+=value.length;
  }
  if(i!==n)fail();
  return dst;
}
function array(data){
  const v=new DataView(data.buffer,data.byteOffset,data.length);
  if(v.getUint8(0)!==147||text(data.slice(1,6))!=='NUMPY')fail();
  const ver=v.getUint8(6);
  if(ver<1||ver>3)fail();
  const start=ver===1?10:12,offset=start+(ver===1?v.getUint16(8,true):v.getUint32(8,true));
  if(offset>2048||offset>data.length)fail();
  const h=text(data.subarray(start,offset));
  const desc=h.match(/['"]descr['"]\s*:\s*['"]([<>=|])([fiu])([1248])['"]/);
  const size=h.match(/['"]shape['"]\s*:\s*\(([0-9, ]*)\)/);
  const order=h.match(/['"]fortran_order['"]\s*:\s*(True|False)/);
  if(!desc||!size||!order)fail();
  const dims=size[1].split(',').map(i=>i.trim()).filter(Boolean).map(Number);
  const count=dims.reduce((a,b)=>a*b,1),w=Number(desc[3]),little=desc[1]!=='>';
  if(offset+w*count!==data.length||dims.length>2||!count)fail();
  const type=desc[2],read=w===8&&type!=='f'?(type==='u'?v.getBigUint64:v.getBigInt64):
    v['get'+({f:'Float',i:'Int',u:'Uint'}[type])+w*8];
  if(typeof read!=='function')fail();
  const values=new Float64Array(count);
  for(let i=0;i<count;i++){
    const j=order[1]==='True'&&dims.length===2?(i%dims[1])*dims[0]+Math.floor(i/dims[1]):i;
    values[i]=Number(read.call(v,offset+j*w,little));
    if(!Number.isFinite(values[i]))fail();
  }
  return {dims,values};
}

export async function motionBytes(data){
  if(data.length>4*1024*1024)fail();
  const v=new DataView(data.buffer,data.byteOffset,data.length);
  const u=i=>v.getUint16(i,true),d=i=>v.getUint32(i,true);
  let end=data.length-22;
  while(end>0&&end>=data.length-65557&&d(end)!==0x06054b50)end--;
  if(end<=0||d(end)!==0x06054b50||u(end+10)>512)fail();
  const seen=new Set();
  let q;
  for(let i=0,p=d(end+16);i<u(end+10);i++){
    if(d(p)!==0x02014b50)fail();
    const name=text(data.slice(p+46,p+46+u(p+28)));
    if(name==='qpos.npy'||name==='fps.npy'){
      const head=d(p+42);
      if(seen.has(name)||d(head)!==0x04034b50||u(p+8)&1)fail();
      seen.add(name);
      const start=head+30+u(head+26)+u(head+28);
      const payload=data.subarray(start,start+d(p+20));
      if(payload.length!==d(p+20))fail();
      const bytes=await unpack(payload,d(p+24),u(p+10));
      let crc=0xffffffff;
      for(const byte of bytes){
        crc^=byte;
        for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
      }
      if((~crc>>>0)!==d(p+16))fail();
      const {dims,values}=array(bytes);
      if(name==='fps.npy'){
        if(values.length!==1||Math.abs(values[0]-50)>1e-6)fail();
      }else{
        if(dims.length!==2||dims[1]!==36||dims[0]<2||dims[0]>framesMax)fail();
        q=values;
      }
    }
    p+=46+u(p+28)+u(p+30)+u(p+32);
  }
  if(!q)fail();
  for(let i=3;i<q.length;i+=36){
    const norm=Math.sqrt(q[i]**2+q[i+1]**2+q[i+2]**2+q[i+3]**2);
    if(norm<1e-8||!Number.isFinite(norm))fail();
    for(let k=i;k<i+4;k++)q[k]/=norm;
  }
  return q;
}
