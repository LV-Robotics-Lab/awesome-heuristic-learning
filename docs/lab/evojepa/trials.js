import {starts as holdout} from '../jepa4948/trials.js';

export const starts={plain:holdout.plain,push:holdout.push,late:holdout.late};
export function settings(search){
  const task=Object.hasOwn(starts,search.get('task'))?search.get('task'):'push';
  const revision=search.get('revision')==='v1'?'v1':'v2';
  const [index,seed]=starts[task].find(([,n])=>String(n)===search.get('layout'))??starts[task][task==='push'?1:0];
  return {revision,task,index,seed};
}
