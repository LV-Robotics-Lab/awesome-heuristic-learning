import {order,featured,membership} from './plans.js';

export function layoutFor(plan, index) {
  return plan==='orig' ? index : plan+'-'+index;
}
export function slot(layout){
  const m=/^(?:(wide|plus)-)?(0|[1-9]\d{0,3})$/.exec(String(layout));
  if(!m)return null;
  const plan=m[1]||'orig',index=Number(m[2]);
  const task=order[membership[plan][index]];
  return task?{plan,index,task,layout:layoutFor(plan,index)}:null;
}
export function settings(search){
  const row=slot(search.get('layout'));
  const task=order.includes(search.get('task'))?search.get('task'):row?.task||'cube_turn';
  return {task,layout:row?.task===task?row.layout:featured[task][0],
    revision:search.get('revision')==='robust'?'robust':'small'};
}
export function layoutsFor(task,plan){
  const out=[],code=String(order.indexOf(task)),map=membership[plan];
  for(let i=0;i<map.length;i++)if(map[i]===code)out.push(layoutFor(plan,i));
  return out;
}
