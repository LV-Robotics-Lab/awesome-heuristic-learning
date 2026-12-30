import {trials} from './scrambles.js';

export const examples={
  flick:"R U2 R'",
  ua:"R2 U R U R' U' R' U' R' U R'",
  ub:"R U' R U R U R U' R' U' R2",
  full:"F D' F' R2 U' R2 B2 L2 U' F' L2 B' U B2 R2 F2 D' R2 B2 L2",
};
export function clean(value){
  if(!value||value.length>200)return '';
  const word=value.toUpperCase().trim().replaceAll('′',"'").replaceAll('’',"'").split(/\s+/);
  return word.length<=40&&word.every(t=>/^[URFDLB]['2]?$/.test(t))?word.join(' '):'';
}
export function setup(value){
  const v=String(value||'flick');
  if(Object.hasOwn(examples,v))return {choice:v,word:examples[v]};
  const trial=trials.find(([seed])=>String(seed)===v);
  if(trial)return {choice:v,word:trial[1]};
  const custom=clean(v);
  return custom?{choice:'custom',word:custom}:{choice:'flick',word:examples.flick};
}

export function quarter(word){
  return word.split(' ').flatMap(tok=>tok.endsWith('2')?[tok[0],tok[0]]:[tok]).join(' ');
}
