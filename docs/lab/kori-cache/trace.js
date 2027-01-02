const rev='738948d580e757377e755f0c3bfa2ac8f818ffcd';
const path='/traces/src/main/resources/org/cache2k/benchmark/traces/trace-glimpse.trc.bin.gz';
const repo='cache2k/cache2k-benchmark';
export const raw='https://raw.githubusercontent.com/'+repo+'/'+rev+path;
const cdn='https://cdn.jsdelivr.net/gh/'+repo+'@'+rev+path;
export const sha='a858230a992256f86462f06cd04d3d709b734e5d3dca65aaf7e60a9ac426606e';
export async function parse(buf){
  if(buf.byteLength!==5369)throw Error('Expected Glimpse (5,369 bytes)');
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',buf));
  if(Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')!==sha)throw Error('Wrong Glimpse SHA-256');
  const dec=new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data=new DataView(await new Response(dec).arrayBuffer());
  if(data.byteLength!==6015*4)throw Error('Incomplete Glimpse');
  return Uint32Array.from({length:6015},(_,i)=>data.getUint32(4*i,false));
}
export async function load(){
  return Promise.any([raw,cdn].map(async url=>{
    const r=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(9000)});
    if(!r.ok)throw Error(String(r.status));
    return parse(await r.arrayBuffer());
  }));
}
