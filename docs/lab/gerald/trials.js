import {order,featured,membership as primary} from './plans.js';
import {armPlans,coatings} from './paint.js';

import {lookPlans} from './looks.js';
const membership={...primary,...armPlans,...lookPlans};
export const isLook=plan=>Object.hasOwn(lookPlans,plan);
export function firstLook(task,plan){
  if(plan==='all'&&task==='jepa')return 'all-299';
  if(plan==='table'&&task==='jepa')return 'table-2';
  return layoutsFor(task,plan)[0];
}
export const colours=['original',...Object.keys(coatings)];

export function layoutFor(plan, index) {
  return plan==='orig' ? index : plan+'-'+index;
}
export function slot(layout){
  const m=/^(?:(wide|plus|first|final|table|all)-)?(0|[1-9]\d{0,3})$/.exec(String(layout));
  if(!m)return null;
  const plan=m[1]||'orig',index=Number(m[2]);
  const task=order[membership[plan][index]];
  return task?{plan,index,task,layout:layoutFor(plan,index)}:null;
}
export function settings(search){
  const row=slot(search.get('layout'));
  const task=order.includes(search.get('task'))?search.get('task'):row?.task||'cube_turn';
  const tone=search.get('arm');
  const plan=isLook(row?.plan)?row.plan:!row&&isLook(tone)?tone:null;
  const choices=plan==='all'?['original','table','other','all']:plan?['original','table']:colours;
  const arm=choices.includes(tone)?tone:plan||'original';
  const revision=['small','robust','masked','adapt'].includes(search.get('revision'))?
    search.get('revision'):plan?'adapt':arm==='original'?'small':'masked';
  const start=plan?firstLook(task,plan):arm==='original'?featured[task][0]:layoutsFor(task,'first')[0];
  return {task,arm,layout:row?.task===task?row.layout:start,revision};
}
export function layoutsFor(task,plan){
  const out=[],code=String(order.indexOf(task)),map=membership[plan];
  for(let i=0;i<map.length;i++)if(map[i]===code)out.push(layoutFor(plan,i));
  return out;
}
