import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {data} from './starts.js';

// Expose only fields read by racer.py. The environment knows the geometry.
// The controller sees each object at its nominal position until first sight.
export function observations(buffer,s,scene){
  const m=data.model;
  buffer.set(s.pos);buffer.set(s.vel,3);buffer.set(s.quat,6);buffer.set(m.order,42);
  for(let i=0;i<4;i++){
    const gate=(s.gates>>i)&1,pole=(s.poles>>i)&1;
    buffer[34+i]=gate;buffer[38+i]=pole;
    for(let j=3*i;j<3*i+3;j++){
      buffer[10+j]=(gate?scene.gates:m.nominal)[j];
      buffer[22+j]=(pole?scene.poles:m.poles)[j];
    }
  }
  return buffer;
}

export async function controller(signal,compare){
  const [py,raw,bridge]=await Promise.all([runtime(),
    fixed(new URL('./racer.py.txt',import.meta.url),data.policy,signal),
    fixed(new URL('./bridge.py',import.meta.url),data.bridge,signal)]);
  signal.throwIfAborted();
  py.runPython(bridge);
  const fn=name=>py.globals.get(name);
  const prepare=fn('prepare');
  try{prepare(raw,data.model.mass,compare)}finally{prepare.destroy()}
  const reset=fn('reset'),begin=fn('begin'),next=fn('advance'),end=fn('callback');
  return {
    raw,source:'https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+data.revision+'/extensions/drone/racer.py',
    reset:(obs,tracking)=>JSON.parse(reset(obs,tracking)),
    begin,next:()=>JSON.parse(next()),callback:()=>JSON.parse(end()),
    destroy(){for(const obj of [reset,begin,next,end])obj.destroy()}
  };
}
