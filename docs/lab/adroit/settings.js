export const tasks={
  relocate:{name:['Relocate','搬球'],seed:20000,layout:7,
    versions:{steady:['Soft grip','抬起后放松'],feedback:['Offset','偏置抓取'],center:['Center','居中抓取']}},
  hammer:{name:['Hammer','钉钉子'],seed:10000,layout:2,
    versions:{feedback:['Height','读取钉高'],fixed:['Fixed','固定俯仰'],pulse:['Advay · 286 B','Advay · 286 B']}}
};
export function settings(params){
  const task=params.get('task')==='hammer'?'hammer':'relocate',def=tasks[task];
  const rev=params.get('revision'),n=Number(params.get('layout'));
  return {task,revision:Object.hasOwn(def.versions,rev)?rev:Object.keys(def.versions)[0],
    layout:Number.isInteger(n)&&n>=1&&n<=64?n:def.layout};
}
