import {tasks,names,seeds} from './starts.js';
import {pilot} from './pilot.js';

export const development=group=>group==='b'||group==='p';
export function input(id){
  const hit=/^([1-7bp])-(0|[1-9]\d{0,2})$/.exec(id);
  if(!hit)return;
  const row=+hit[2],dev=development(hit[1]),group=dev?hit[1]:+hit[1];
  if(dev&&row>=pilot.length)return;
  const [index,seed,extra]=dev?pilot[row]:[Math.floor(row%10/2),seeds[group-1][row],row%2];
  return {group,row,index,task:tasks[index],name:names[index],extra:!!extra,seed,layout:id,
          revision:group==='b'?'r6b':'r6',dev};
}
export function bySeed(n){
  for(const [i,block] of seeds.entries()){
    const j=block.indexOf(n);
    if(j>=0)return input((i+1)+'-'+j);
  }
  const j=pilot.findIndex(row=>row[1]===n);
  if(j>=0)return input('p-'+j);
}
export function entries(group,index){
  if(development(group))return pilot.flatMap(([i],n)=>i===index?[n]:[]);
  return Array.from({length:200},(_,k)=>10*(k>>1)+2*index+(k&1));
}
export function first(group,index){
  return group+'-'+(development(group)&&index===1?41:entries(group,index)[0]);
}
export function settings(params){
  const wanted=params.get('task');
  const match=input(params.get('layout'))||bySeed(Number(params.get('seed')));
  const j=Math.max(tasks.indexOf(wanted),names.indexOf(wanted));
  const row=(j<0||match?.index===j?match:input(first(match?.group??1,j)))||input('1-672');
  const invitation=params.get('shift');
  return {
    ...row,shifted:invitation==='5'?true:invitation==='0'?false:row.extra,
    sight:row.index<2&&/^(?:stale|skip-[2-5])$/.test(params.get('sight'))?params.get('sight'):'live'
  };
}
export function scene(engine,options){
  const {layout,shifted,sight}=options;
  const slot=input(layout);
  if(!slot||slot.task!==options.task||typeof shifted!=='boolean')throw Error('Unknown R6 start');
  if(slot.revision!==engine.revision)throw Error('R6 program mismatch');
  const model=engine.scene(slot.index,slot.seed,shifted);
  if(model.name!==slot.name)throw Error('R6 task mismatch');
  return {...slot,...model,sight,shifted,split:shifted===slot.extra&&sight==='live'?
    slot.dev?'development':slot.group===7?'fresh':'frozen':'comparison'};
}
