import {fixtures} from './fixtures.js';
export const slots=Object.keys(fixtures);
export function settings(params,input={}){
  const slot=params?params.get('sgSlot'):input.slot;
  const pose=Number(params?params.get('sgPose'):input.pose);
  return {graspScene:'general',slot:slots.includes(slot)?slot:'D08',
    pose:Number.isInteger(pose)&&pose>=1&&pose<=25?pose:1};
}
