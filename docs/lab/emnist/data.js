import {verified} from '../upstream.js';

export const link='https://x.com/Qsing0/status/2138372049890685343';
// Test split by Cohen, Afshar, Tapson & van Schaik, CC BY-ND 4.0.
// Both local gzip files are byte-for-byte copies. See tools/emnist/README.md.
const prefix='https://huggingface.co/datasets/Heliosoph/EMNIST/resolve/e1ce0ec731a6482d8a708c641c2030d6a6cc1f31/emnist-letters-test-';
export const dataURL='https://www.nist.gov/itl/products-and-services/emnist-dataset';
export const count=20800;
async function idx(name,hash,offset,expected,signal){
  const file=name+'-ubyte.gz',local=new URL('emnist-letters-test-'+file,import.meta.url);
  for(const url of [local,prefix+file,prefix+file+'?download=true']){
    let r;
    try{
      r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.any([signal,AbortSignal.timeout(22000)])});
      if(!r.ok)continue;
    }catch{signal.throwIfAborted();continue}
    const content=await verified(await r.arrayBuffer(),hash);
    const pipe=new Blob([content]).stream().pipeThrough(new DecompressionStream('gzip'));
    const data=new Uint8Array(await new Response(pipe).arrayBuffer(),offset);
    if(data.length!==expected)throw Error('IDX · '+name);
    return data;
  }
  throw Error('EMNIST · '+name);
}

export async function letters(signal){
  const [images,labels]=await Promise.all([
    idx('images-idx3','50f0e93d75b99b463e9760b8345866f22587fa2c2fba472730a5ba09c693412d',16,count*784,signal),
    idx('labels-idx1','924955c31fe7fd809b7303b5c0141282955f4b8390c74cdfd5d80435e0f4b4cb',8,count,signal)
  ]);
  const groups=Array.from({length:26},()=>[]);
  labels.forEach((v,i)=>groups[v-1].push(i));
  const image=(idx,stored=false)=>{
    if(!Number.isInteger(idx)||idx<0||idx>=count)throw Error('EMNIST index');
    const a=images.subarray(784*idx,784*(idx+1));
    return stored?a.slice():Uint8Array.from({length:784},(_,i)=>a[28*(i%28)+Math.floor(i/28)]);
  };
  return {images,labels,image,groups};
}
