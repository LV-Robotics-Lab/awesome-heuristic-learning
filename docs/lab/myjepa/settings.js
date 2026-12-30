export const repo='HaochenZhao/myjepa';
export const sha='e95d4ab2b841a7b1eec80c48d42be0c1657407fc';
export const source='https://github.com/'+repo+'/blob/'+sha+'/rgb/';
export const tasks=['jepa','cube','marker','buds','push'];
export function settings(search){
  const t=search.get('task'),k=Number(search.get('layout'));
  return {task:tasks.includes(t)?t:'push',index:Number.isInteger(k)&&k>0&&k<=5000?k-1:0};
}
