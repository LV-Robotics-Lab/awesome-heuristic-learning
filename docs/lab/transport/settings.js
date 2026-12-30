export const panels={
  '50':{seeds:[7201,7202,7203],layout:1},
  '70':{seeds:[9300],layout:11}
};
export const methods={hold:['Team','团队策略'],vmas:['VMAS','VMAS']};
export function settings(params){
  const task=Object.hasOwn(panels,params.get('task'))?params.get('task'):'50',panel=panels[task];
  const layout=Number(params.get('layout')),method=params.get('revision');
  return {task,revision:Object.hasOwn(methods,method)?method:'hold',
    layout:Number.isInteger(layout)&&layout>0&&layout<=panel.seeds.length*128?layout:panel.layout,
    shift:params.get('shift')==='mass'?'mass':'study',
    local:params.get('transportAssets')==='local'&&['127.0.0.1','localhost','[::1]'].includes(location.hostname)};
}
export function trial({task,layout,revision,shift}){
  const seed=panels[task]?.seeds[Math.floor((layout-1)/128)];
  if(!seed||!Number.isInteger(layout)||!Object.hasOwn(methods,revision))throw Error('Invalid Transport trial');
  return {seed,index:(layout-1)%128,mass:shift==='mass'?120-Number(task):Number(task),method:revision};
}
