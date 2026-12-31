import {runtime} from '../jepa2265/source.js';
import {exact} from '../jepa2265/simulation.js';
import {entered,nested} from '../calls.js';
import spec from './assets.js';

const decode = data=>new TextDecoder('utf-8',{fatal:true}).decode(data);
export const source='https://github.com/'+spec.repo+'/blob/'+spec.commit+'/myo_reach_hl/hand.py';
export async function asset(file,signal){
  const {bytes,sha}=spec.files[file];
  const r=await fetch(new URL(file,import.meta.url),{signal});
  if(!r.ok||!r.body)throw Error(file+' HTTP '+r.status);
  return exact(file==='hand.bin'?r.body.pipeThrough(new DecompressionStream('gzip')):r.body,bytes,sha);
}

export async function controller(signal,check=false){
  const names=['hand_pulses.npz','hand_correction.npz','hand_bursts.npz'];
  const [py,text,bridge,...tables]=await Promise.all([runtime(),asset('hand.py.txt',signal),
    asset('bridge.py',signal),...names.map(n=>asset(n,signal))]);
  signal.throwIfAborted();
  const raw=decode(text);
  py.FS.mkdirTree('/myo');
  names.forEach((name,i)=>py.FS.writeFile('/myo/'+name,tables[i]));
  py.runPython(decode(bridge));
  const prepare=py.globals.get('prepare');
  let config;
  try{config=JSON.parse(prepare(raw,check))}finally{prepare.destroy()}
  const [restart,begin,advance,stimulate,distances,same]=['restart','begin','advance','stimulate',
    'distances','same_input'].map(k=>py.globals.get(k));
  // A growing WASM heap invalidates old views. Rebind at every callback.
  function mem(key,n,dbl=false){
    return new (dbl?Float64Array:Float32Array)(py._module.HEAPU8.buffer,config.addresses[key],n);
  }
  return {
    raw,source,config,
    tables:Object.fromEntries(Object.entries(config.tables).map(([key,[addr,n]])=>
      [key,new Float64Array(py._module.HEAPU8.buffer,addr,n).slice()])),
    get obs(){return mem('obs',115)},
    get tips(){return mem('tips',15,true)},
    get goals(){return mem('goals',15,true)},
    get levels(){return mem('muscle',39,true)},
    get action(){return mem('action',39)},
    get excitation(){return mem('excitation',39)},
    restart(seed,bounds){restart(seed,JSON.stringify(bounds))},
    begin,stimulate,distances:()=>JSON.parse(distances()),
    next(){const s=advance();return s?JSON.parse(s):null},
    sameInput(obs){
      if(!check)throw Error('Verification mode only');
      this.obs.set(obs);
      const a=same();
      try{return a.toJs()}finally{a.destroy()}
    },
    destroy(){[restart,begin,advance,stimulate,distances,same].forEach(proxy=>proxy.destroy())}
  };
}

const biggest=a=>a.reduce((m,v,i)=>Math.abs(v)>Math.abs(a[m])?i:m,0);
const digits=['TH','IF','MF','RF','LF'];
function brief(code,scene,t,kind,data){
  if(kind==='cost')return data[2].length+' '+t('rows','项')+' · '+data[0].toFixed(1)+'–'+data[1].toFixed(1);
  if(kind==='index')return '#'+data+(data===0?' · '+t('no increment','无增量'):'');
  if(kind==='offset'){
    const norms=data.map(v=>Math.hypot(...v)),i=biggest(norms);
    return digits[i]+' · '+data[i].map(x=>x.toFixed(1)).join(' ')+' mm';
  }
  const v=kind==='action'?code.action:code.levels,i=biggest(v);
  return (data==null?'':digits[data+1]+' · ')+(kind==='delta'?'Δ ':'')+
    scene.muscles[i]+' '+v[i].toFixed(4);
}

function* actualFrame(path,n,limit,stop){
  if(n===path.length){
    for(let j=0;j<limit;j++)entered('cap');
    yield stop;
    return;
  }
  // The path comes from gi_yieldfrom on the suspended Python generator.
  // nested records that stack in the gallery's current CallLog.
  yield* nested(path[n],actualFrame(path,n+1,limit,stop));
}
export function* compute(code,scene,t,map,show){
  code.begin();
  for(;;){
    const step=code.next();
    if(!step)return;
    const [src,path,clips,gates,kind,data]=step;
    const gate=gates.length?gates.map(([n,b])=>n+(b?'✓':'×')).join(' '):'';
    const value=brief(code,scene,t,kind,data);
    show({src,end:code.config.spans[src],gate,kind,data,clips,fn:path.at(-1),value});
    yield* actualFrame(path,0,clips,{line:map.get(src),value});
  }
}
