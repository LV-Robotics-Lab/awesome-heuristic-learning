import {order,featured,membership as primary} from './plans.js';
import {armPlans,coatings} from './paint.js';

const membership={...primary,...armPlans};
export const colours=['original',...Object.keys(coatings)];

export function layoutFor(plan, index) {
  return plan==='orig' ? index : plan+'-'+index;
}
export function slot(layout){
  const m=/^(?:(wide|plus|first|final)-)?(0|[1-9]\d{0,3})$/.exec(String(layout));
  if(!m)return null;
  const plan=m[1]||'orig',index=Number(m[2]);
  const task=order[membership[plan][index]];
  return task?{plan,index,task,layout:layoutFor(plan,index)}:null;
}
export function settings(search){
  const row=slot(search.get('layout'));
  const task=order.includes(search.get('task'))?search.get('task'):row?.task||'cube_turn';
  const arm=colours.includes(search.get('arm'))?search.get('arm'):'original';
  const revision=['small','robust','masked'].includes(search.get('revision'))?
    search.get('revision'):arm==='original'?'small':'masked';
  const start=arm==='original'?featured[task][0]:layoutsFor(task,'first')[0];
  return {task,arm,layout:row?.task===task?row.layout:start,revision};
}
export function layoutsFor(task,plan){
  const out=[],code=String(order.indexOf(task)),map=membership[plan];
  for(let i=0;i<map.length;i++)if(map[i]===code)out.push(layoutFor(plan,i));
  return out;
}
