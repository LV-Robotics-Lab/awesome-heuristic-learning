import {first,miss,pairs,latest,markerMiss} from './seeds.js';
export const tasks=['shoves','letters','cube','pens','earbuds'];
export const historyFor=task=>task==='shoves'||task==='letters';
const names={release:'policy.py',once:'01_once.py',rescan:'02_rescan.py',next:'next.py',frontier:'frontier.py'};
export const filename=revision=>names[revision];
export const validRevision=(task,revision)=>['release','next','frontier'].includes(revision)||
  (historyFor(task)&&['once','rescan'].includes(revision));
// Old shoves links, including the archived failure, still open the same program.
export const typical=(task,shift)=>task==='earbuds'?pairs[shift*64]:first[task][shift];
export function settings(params=new URLSearchParams()){
  const task=tasks.includes(params.get('task'))?params.get('task'):'shoves';
  const shift=params.get('shift')==='1'?1:0;
  const source=params.get('revision');
  const revision=validRevision(task,source)?source:task==='earbuds'?'frontier':'release';
  const fixture=params.get('fixture')==='software'?'software':'auto';
  const raw=params.get('layout');
  const layout=/^\d{1,16}$/.test(raw)&&Number.isSafeInteger(Number(raw))?String(Number(raw)):typical(task,shift);
  const cue=task==='earbuds'&&params.get('cue')==='white'?'white':'black';
  return {task,shift,layout,revision,fixture,cue};
}
export function layouts({task,shift,layout},t){
  const choices=[
    [first[task][shift],t('V1 · trial 1','初版第 1 次')],
    [latest[task][shift],t('V3 · trial 1','三版第 1 次')],
    ['1',t('Seed 1','种子 1')],
    ['41783',t('Seed 41783','种子 41783')]
  ];
  if(task==='shoves'&&!shift)choices.splice(1,0,[miss,t('V1 · #1372','初版 #1372')]);
  if(task==='pens'&&shift)choices.splice(1,0,[markerMiss,t('V2 · #4279','二版 #4279')]);
  if(task==='earbuds'){
    const start=shift*64;
    choices.unshift(...pairs.slice(start,start+64).map((id,i)=>[id,t('Pair ','配对 ')+(start+i+1)]));
  }
  if(!choices.some(([seed])=>seed===layout))choices.push([layout,'#'+layout]);
  return choices;
}
