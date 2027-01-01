export const release='2095b8177ff00eb85df38405d7b30a46fb469317';
export const upstream='0a8b3111993b4d71584fcee4a73641dab42c0d54';
export const repo='Trinkle23897/beating-neural-nets';
export const root='https://github.com/woosukji/hl-pen-spin-reproduction/blob/'+release+'/';
export const lab='https://github.com/'+repo+'/blob/'+upstream+'/unitree/';
export const first=11937686784, total=1024, example=11937687497;
export const valid=seed=>Number.isSafeInteger(seed)&&seed>=first&&seed<first+total;
export const sha={
  policy:'b1965ecdcb91fd657cf999106c58034770358d9d548a93424d4c849f4e260c2d',
  base:'03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b',
  oracle:'890fc9a8efd994de7a630c39385edc22c754c6aaed591ed8b029f7cb212c84ea',
  bridge:'21c7928d9ac1cf9796308542e62af4460c6de45f1a248fe6cec182d6bd947d73',
  draws:'4cf84c12db825832e97772df400122b6adf3c661c29a2a2028c1f9ca796cfdd8'
};

export function settings(grip){
  if(grip==='whole')return {base:false,source:root+'policy.py',digest:sha.policy};
  if(grip==='whole-base')return {base:true,source:lab+'365b.py',digest:sha.base};
  throw Error('Unknown whole-turn comparison');
}
