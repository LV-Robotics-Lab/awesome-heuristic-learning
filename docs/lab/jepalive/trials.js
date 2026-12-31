// The first recorded seed of each condition. "shifted" uses the published
// rejection sampler, not a manually authored pose. No labels enter the worker.
import {layouts,variants,example} from './arms.js';
export const seeds={
  tracking:[2104918589,2060916916,40100],
  jepa:[2124638313,2075800917,40100],
  cube:[2066731734,2129273315,40100],
  marker:[2109262037,2117010780,40100]
};
export function settings(params){
  const raw=params.get('task'),task=Object.hasOwn(seeds,raw)?raw:'tracking';
  if(raw==='swap'){
    const key=params.get('layout'),rev=params.get('revision');
    return {task:'jepa',seed:layouts.includes(key)?key:example,
      revision:Object.hasOwn(variants,rev)?rev:'reset'};
  }
  const requested=Number(params.get('layout'));
  const seed=seeds[task].includes(requested)?requested:seeds[task][0];
  const revision=task==='tracking'&&params.get('revision')!=='scheduled'?'reactive':'scheduled';
  return {task,seed,revision};
}
export function conditions({task,seed,revision}){
  if(task==='jepa'&&Object.hasOwn(variants,revision)&&layouts.includes(seed))
    return {index:0,reactive:false,shifted:false,recorded:true,paired:variants[revision]};
  const index=seeds[task]?.indexOf(seed),reactive=revision==='reactive';
  if(!(index>=0)||!(revision==='scheduled'||task==='tracking'&&reactive))throw Error('Unknown PiPER start');
  return {shifted:index===1,reactive,index,recorded:task!=='tracking'||(reactive?index!==2:index===2)};
}
