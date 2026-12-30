export const conditions=['before','wait','after','hand'];
export const suites={practice:1,single:96,pair:120};
export function settings(params){
  const task=Object.hasOwn(suites,params.get('task'))?params.get('task'):'practice';
  const choice=params.get('revision');
  const revision=conditions.includes(choice)?choice:task==='practice'?'learn':'after';
  const n=Number(params.get('layout'));
  const layout=Number.isInteger(n)&&n>=1&&n<=suites[task]?n:task==='pair'?12:1;
  return {task,revision,layout};
}
