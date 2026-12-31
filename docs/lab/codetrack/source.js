// Read the public inputs as data, never evaluate a downloaded file.
import {verified} from '../upstream.js';
export const revision='d8d49ca71bb942029c98166ef3deeb31d15816c5';
const root='Huy-Quang-Dao/codeTrack';
const corpus='https://huggingface.co/datasets/lvhaidong/LAFAN1_Retargeting_Dataset/';
const clip='ce1572906efe6157840e8474d5a0d7aa87481e74/g1/dance1_subject3.csv';
export const files={
  rules:['include/codetrack/Rules.h',10323,'7eb74f7e641110c13b719e2bb66d53744232180639f6218d6bfda26e908c893e'],
  estimate:['include/codetrack/estimate.h',1735,'8b9b04fb1db3fba57a39cc1722b1c375abe38d0c810af6eb08c917ff4f561653'],
  constants:['include/codetrack/CodeTrack.h',6716,'fc367e9290d0f8db8f9e7f66a4b256c7b5d9280cb6f73cd7a2bf4b77eca0e4d1'],
  sim:['sim/native.cpp',3291,'1a6a03ab58715fb55fbdd3e9c10503d336d12881b1214dfe17652eda229bbf51'],
  setup:['sim/run.py',7497,'550dea477db48a86f837891c3ad54cfe0292c0f5ac8c9e1193e9ad669573df3a'],
  prepare:['tools/make_reference.py',7046,'94cee8034ea188365581ee6c6ca253fceb2a6d49a55fa7e4aa8da9c7ba3df055'],
  parameters:['config/dance1_subject3.params',1607,'4b1101ddf9fbdf4a2fc32174aa29c29c57b9a019a2379e67f260e4f15cd24fe5'],
  dance:['dance1_subject3.csv',1349707,'983ab290f7ac70fcd4baa56ea5321bc48522f613980986e4a0a83c884b940884']
};
export const link=key=>key==='dance'?corpus+'blob/'+clip:
  'https://github.com/'+root+'/blob/'+revision+'/'+files[key][0];

async function text(url,size,digest,signal){
  const abort=new AbortController(),cancel=()=>abort.abort();
  const timer=setTimeout(cancel,25000);
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    signal?.throwIfAborted();
    const response=await fetch(url,{signal:abort.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('HTTP '+response.status);
    const data=new Uint8Array(size);
    let n=0;
    const reader=response.body.getReader();
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(n+value.length>size){await reader.cancel();throw Error('Long response')}
      data.set(value,n);n+=value.length;
    }
    if(n!==size)throw Error('Missing bytes');
    return new TextDecoder('utf-8',{fatal:true}).decode(await verified(data,digest));
  }finally{
    clearTimeout(timer);signal?.removeEventListener('abort',cancel);
  }
}

export async function read(key,signal){
  const [path,size,digest]=files[key];
  const urls=key==='dance'?[corpus+'resolve/'+clip]:[
    'https://raw.githubusercontent.com/'+root+'/'+revision+'/'+path,
    'https://cdn.jsdelivr.net/gh/'+root+'@'+revision+'/'+path
  ];
  let error;
  for(const url of urls){
    try{return await text(url,size,digest,signal)}
    catch(e){signal?.throwIfAborted();error=e}
  }
  throw Error(path+' · '+error.message);
}

export function constants(params,header){
  const k=Float64Array.from(params.trim().split(/\s+/),Number);
  if(k.length!==64||!k.every(Number.isFinite)||k[42]!==1||k[25]!==0||k.slice(56,60).some(Boolean))
    throw Error('Unexpected controller parameters');
  const limits={};
  for(const [,name,numbers] of header.matchAll(/constexpr double (\w+)\[\]=\{([^}]+)\}/g)){
    if(!['lo','hi','effort','speed','kp','kd'].includes(name))continue;
    const values=Float64Array.from(numbers.split(','),Number);
    if(values.length!==29||!values.every(Number.isFinite))throw Error('Invalid motor table');
    limits[name]=values;
  }
  if(Object.keys(limits).length!==6)throw Error('Missing G1 motor constants');
  return {...limits,k};
}
