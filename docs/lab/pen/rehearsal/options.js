export const release='6616530a650d6fbe1a734e5c7d988b2031fe4b55';
export const challenge='bbf62bc062c414a93d293769867ca0a9adfae2ae';
export const repository='ArtificialZeng/PenRehearsal';
export const origin='Trinkle23897/beating-neural-nets';
export const site='https://github.com/'+repository+'/blob/'+release+'/';
export const baseline='https://github.com/'+origin+'/blob/'+challenge+'/unitree/365b.py';
export const first=845230,extra=179201;
export const valid=s=>Number.isInteger(s)&&((s>=first&&s<first+128)||(s>=extra&&s<extra+256));
export function settings(grip){
  if(grip==='rehearse')return {plan:true,source:site+'rehearse.py'};
  if(grip==='rehearse-base')return {plan:false,source:baseline};
  throw Error('Unknown PenRehearsal policy');
}
export function label(i,t){
  if(i==null)return '—';
  if(i<5)return [t('Original','原相位'),'+2','−2','+4','−4'][i];
  if(i<9)return t('Hold ','停留 ')+['−1','+1','−3','+3'][i-5];
  return ['×0.78','×1.16'][i-9];
}
