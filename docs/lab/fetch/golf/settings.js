import {variants} from '../../mw-golf/settings.js';
import {pandaTasks} from '../../rs-golf/settings.js';
export const tasks={
  pick:{label:['Fetch · Pick','Fetch · 抓放'],size:66,seed:300001},
  hand:{label:['Shadow · Rotate','Shadow · 转块'],size:340,seed:300016},
  reach:{label:['Fetch · Reach','Fetch · 伸手'],size:26,seed:300049},
  push:{label:['Fetch · Push','Fetch · 推块'],size:101,seed:300237},
  slide:{label:['Fetch · Slide','Fetch · 滑盘'],size:319,seed:300029},
  ...variants,
  ...pandaTasks
};
export function settings(params){
  const key=params.get('task'),seed=Number(params.get('seed'));
  const task=Object.hasOwn(tasks,key)?key:'pick',spec=tasks[task];
  const fast=task==='reach'&&params.get('revision')==='30';
  return {task,tag:fast?'reach30':task,revision:String(fast?30:spec.size),
    seed:Number.isInteger(seed)&&seed>=300000&&seed<300500?seed:spec.seed,
    local:params.get('fetchAssets')==='local'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname),
    ...(Object.hasOwn(pandaTasks,task)?{servo:params.get('servo')==='1'}:{}),
    legacy:Object.hasOwn(pandaTasks,task)||task==='hand'||Object.hasOwn(variants,task)||params.get('golfPy')==='312'};
}
