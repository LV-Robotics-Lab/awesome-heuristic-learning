import {runtime} from '../jepa2265/source.js';
import {exact,fixed} from '../jepa2265/simulation.js';
import {data} from './starts.js';

const repo='proroklab/VectorizedMultiAgentSimulator',revision='7fd3a7719be3d04ae2bbb3e7bd64929b1a4d8ece';
const file='vmas/scenarios/transport.py',digest='0c1dff43cb46b351d7180c6cfcde1a14cff231d85563a03895a57dae8efd8aaa';
const official=['https://raw.githubusercontent.com/'+repo+'/'+revision+'/'+file,
  'https://cdn.jsdelivr.net/gh/'+repo+'@'+revision+'/'+file];

async function builtin(signal,local){
  let urls=official;
  if(local){
    if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('Loopback only');
    urls=[new URL('./transport-1.5.2.py',import.meta.url)];
  }
  let failure;
  for(const url of urls){
    signal.throwIfAborted();
    try{
      const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.any([signal,AbortSignal.timeout(16000)])});
      if(!response.ok)throw Error('HTTP '+response.status);
      const bytes=await exact(response.body,12795,digest);
      return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    }catch(e){failure=e}
  }
  throw Error('Could not verify the VMAS 1.5.2 policy. '+failure.message);
}

export function starts(seed){
  const bytes=Uint8Array.from(atob(data.starts[seed]),c=>c.charCodeAt(0));
  const view=new DataView(bytes.buffer);
  return Array.from({length:128},(_,i)=>Float32Array.from({length:12},(_,k)=>view.getFloat32((i*12+k)*4,true)));
}

export async function controller(method,signal,compare,local){
  const team=method==='hold';
  const [py,text,bridge]=await Promise.all([runtime(),
    team?fixed(new URL('./policy.py.txt',import.meta.url),data.team,signal):builtin(signal,local),
    fixed(new URL('./bridge.py',import.meta.url),data.bridge,signal)]);
  signal.throwIfAborted();
  py.runPython(bridge);
  const fn=key=>py.globals.get(key),prepare=fn('prepare');
  try{prepare(text,method,compare)}finally{prepare.destroy()}
  const reset=fn('reset'),begin=fn('begin'),advance=fn('advance'),end=fn('finish');
  return {
    raw:text,source:team?'https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+data.revision+'/extensions/transport/policy.py':
      'https://github.com/'+repo+'/blob/'+revision+'/'+file+'#L194-L348',
    reset,begin,next:()=>JSON.parse(advance()),
    action(){
      const array=end();
      try{return array.toJs()}finally{array.destroy()}
    },
    destroy(){for(const obj of [reset,begin,advance,end])obj.destroy()}
  };
}
