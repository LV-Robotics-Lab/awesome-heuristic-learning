import {base,extra,preset as hand} from '../myo-hand/preset.js';
export {base,extra};
export const example=15970075;
export function preset(mode,seed,policy){
  const cfg=hand(mode,seed==null||seed===''?example:seed);
  return {...cfg,myoTask:'body',task:'myo-body',policy:policy==='open'?'open':'feedback'};
}
