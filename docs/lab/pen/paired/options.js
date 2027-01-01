import {inputs} from './inputs.js';
export const cSHA='191941b9ecc132bc718a45fd7312597b56931762';
export const nSHA='691b2eed4d5553798826ca21edefc5e112f3462a';
export const cpu='bbf62bc062c414a93d293769867ca0a9adfae2ae';
export const original='e474aa969ba603e232554e2f2ac97b1f5824fb5d';
export const lab='https://github.com/conanmathnotes/pen-spin-lab/blob/'+cSHA+'/';
export const vmRoot='https://github.com/nightwhite/noesis/blob/'+nSHA+'/';
export const repo='Trinkle23897/beating-neural-nets';
export const modes={
  seven:'replace7_late', 'seven-base':'normal', 'seven-early':'replace7_early','seven-third':'replace2_late',
  'seven-hour':'replace7_late','seven-hour-base':'normal',
  noesis:'noesis','noesis-wide':'noesis','noesis-base':'python','noesis-wide-base':'python'
};
export function config(grip){
  if(!Object.hasOwn(modes,grip))return null;
  const mode=modes[grip],base=grip.endsWith('-base'),wide=grip.includes('-wide');
  const seven=grip.startsWith('seven'),hour=grip.includes('-hour');
  const file=wide?'365b-thick.py':'365b.py';
  const noe=wide?'dex_pen_spin_thick.noe':'dex_pen_spin.noe';
  const sha=seven?cpu:original;
  const weng='https://github.com/'+repo+'/blob/'+sha+'/unitree/';
  const primary=seven?'seven':base?'python':'noesis';
  const source=seven?lab+(hour?'hour_compare.py':base?'dynamics.py':'seven.py'):
    base?weng+file:vmRoot+'examples/'+noe;
  const valid=x=>Number.isSafeInteger(x)&&(seven?(x>=inputs.first&&x<inputs.first+inputs.count):
    (x>=845230&&x<845358)||(x>=1845230&&x<1846254)||x===inputs.boundary);
  return {grip,mode,base,wide,seven,hour,file,noe,sha,weng,primary,source,valid,
    first:seven?hour?1034200:1034312:inputs.boundary,menu:seven?'seven':'noesis'};
}
