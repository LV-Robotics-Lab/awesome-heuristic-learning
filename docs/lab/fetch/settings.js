import {paired} from './paired.js';

export const tasks={
  slide:{label:['Slide','滑盘'],seed:60000,count:512,layout:15,preferred:'8',
    versions:{1:['1 · Strike','1 · 击打'],8:['8 · Re-aim','8 · 重瞄']}},
  push:{label:['Push','推块'],seed:20000,count:128,layout:85,preferred:'3',
    versions:{0:['0 · Direct','0 · 直推'],1:['1 · Axis','1 · 分轴'],3:['3 · Brake','3 · 减速']}},
  pick:{label:['Pick','抓放'],seed:20000,count:128,layout:11,preferred:'1',
    versions:{0:['0 · Lift','0 · 先抬'],1:['1 · Carry','1 · 斜移']}}
};
export function settings(params){
  const given=params.get('task');
  const task=Object.hasOwn(tasks,given)?given:'slide',cfg=tasks[task];
  const rev=params.get('revision'),n=Number(params.get('layout'));
  const single=task==='slide'&&rev==='single';
  const valid=single?paired.includes(n):Number.isInteger(n)&&n>0&&n<=cfg.count;
  return {task,revision:single?'single':Object.hasOwn(cfg.versions,rev)?rev:cfg.preferred,
    layout:valid?n:cfg.layout,
    local:params.get('fetchAssets')==='local'&&['127.0.0.1','localhost','[::1]'].includes(location.hostname)};
}
