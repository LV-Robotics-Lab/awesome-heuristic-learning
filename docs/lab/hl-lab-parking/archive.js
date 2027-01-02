import {exact} from '../jepa2265/simulation.js';
import {verified} from '../upstream.js';
export const repo='zysilm/heuristic-learning-lab',rev='5933bddd1261942bdd7af36b4813228f6747e1be';
const file='sessions/chrono_parallel_parking/20270101-030714-487edc.zip';
export const link='https://github.com/'+repo+'/blob/'+rev+'/'+file;
export const home='https://github.com/'+repo+'/tree/'+rev+'/projects/chrono_parallel_parking';
const digest='697aeecf3cffda12fe80e019a56b08a629c796e2cd3b5cf28418be818f4a63e2';
export const size=12075980;
export function validate(bytes){
  if(bytes?.length!==size)throw Error('Wrong session length');
  return verified(bytes,digest);
}
export async function download(signal){
  const sources=[
    ['https://raw.githubusercontent.com/'+repo+'/'+rev+'/'+file,{}],
    ['https://api.github.com/repos/'+repo+'/contents/'+file+'?ref='+rev,{Accept:'application/vnd.github.raw+json'}],
    ['https://cdn.jsdelivr.net/gh/'+repo+'@'+rev+'/'+file,{}]
  ];
  const pending=sources.map(async ([url,headers],index)=>{
    const stop=new AbortController();
    const result=(async()=>{
      if(index)await new Promise(resolve=>setTimeout(resolve,index*3200));
      stop.signal.throwIfAborted();
      const r=await fetch(url,{headers,credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.any([signal,stop.signal,AbortSignal.timeout(21000)])});
      if(!r.ok)throw Error('ZIP request '+r.status);
      return exact(r.body,size,digest);
    })();
    return {result,stop};
  });
  const requests=await Promise.all(pending);
  try{return await Promise.any(requests.map(r=>r.result))}
  finally{requests.forEach(r=>r.stop.abort())}
}
