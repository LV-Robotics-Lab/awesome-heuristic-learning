import {tasks} from '../myjepa/settings.js';
import {misses} from './starts.js';
export const repo='trotsky1997/embodied-hl-15';
export const sha='bfba8728e36c6d11a11ad30d0745a6d201a82c1a';
export const source='https://github.com/'+repo+'/blob/'+sha+'/';
export const example=task=>misses[task]?.[0]??1;
export function settings(search){
  const name=search.get('task'),n=Number(search.get('layout'));
  const task=tasks.includes(name)?name:'push';
  return {task,index:(Number.isInteger(n)&&n>0&&n<=5000?n:example(task))-1,
    actor:search.get('actor')==='ref'?'ref':'hl'};
}
