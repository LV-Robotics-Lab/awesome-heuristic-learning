import {first,miss} from './seeds.js';
export const tasks=['shoves','letters','cube','pens','earbuds'];
export const historyFor=task=>task==='shoves'||task==='letters';
export const filename=revision=>revision==='once'?'01_once.py':revision==='rescan'?'02_rescan.py':'policy.py';
export function settings(params=new URLSearchParams()){
  const task=tasks.includes(params.get('task'))?params.get('task'):'shoves';
  const shift=params.get('shift')==='1'?1:0;
  const source=params.get('revision');
  const revision=historyFor(task)&&['once','rescan'].includes(source)?source:'release';
  const fixture=params.get('fixture')==='software'?'software':'auto';
  const raw=params.get('layout');
  const layout=/^\d{1,16}$/.test(raw)&&Number.isSafeInteger(Number(raw))?String(Number(raw)):first[task][shift];
  return {task,shift,layout,revision,fixture};
}
export function layouts({task,shift,layout},t){
  const choices=[
    [first[task][shift],t('Trial #1','第 1 次')],
    ['1',t('Seed 1','种子 1')],
    ['41783',t('Seed 41783','种子 41783')]
  ];
  if(task==='shoves'&&!shift)choices.splice(1,0,[miss,t('Trial #1372','第 1372 次')]);
  if(!choices.some(([seed])=>seed===layout))choices.push([layout,'#'+layout]);
  return choices;
}
