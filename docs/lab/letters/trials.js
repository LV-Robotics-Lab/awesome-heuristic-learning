export const modes=['normal','aHold','aOpen','pHold','p2','revoke','combo','holdA','missA','stack'];
export const layouts=Array.from({length:80},(_,i)=>3640000+i);
export function settings(params){
  const task=params.get('task'),layout=Number(params.get('layout'));
  return {task:modes.includes(task)?task:'stack',layout:layouts.includes(layout)?layout:3640001,
    revision:params.get('revision')==='plain'?'plain':'lines'};
}
