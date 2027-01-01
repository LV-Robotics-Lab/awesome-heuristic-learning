import {tasks,groups} from './starts.js';

export function slot(layout){
  const m=/^(standard|perturbed|dev)-(0|[1-9]\d{0,2})$/.exec(layout);
  if(!m)return;
  const [,split,index]=m;
  return {split,index:Number(index),task:tasks[groups[split][index]]};
}
export function cases(task,split){
  if(!Object.hasOwn(groups,split))return [];
  return [...groups[split]].flatMap((c,i)=>tasks[c]===task?[split+'-'+i]:[]);
}
export function settings(query){
  const want=query.get('task'),layout=query.get('layout'),entry=slot(layout);
  const task=tasks.includes(want)?want:(entry?.task||'airpods_insertion');
  const group=query.get('split'),split=Object.hasOwn(groups,group)?group:entry?.split||'standard';
  const input=query.get('sight');
  const sight=input==='gray'||task==='jepa_perturbation'&&input==='stale'?input:'live';
  return {task,split,sight,layout:entry?.split===split&&entry.task===task?layout:cases(task,split)[0]};
}
