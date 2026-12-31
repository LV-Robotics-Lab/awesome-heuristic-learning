import {cases} from './cases.js';

export const forecasts=['jepa','rgb','latest','constant','linear','clipped'];
export const still=['forward','direct','template','fixed'];
export const confirm=['adaptive','full','softmax'];
export const modes=['preload','velocity','impact','photo','goal','check'];
export const methods=kind=>kind==='photo'?['jepa']:kind==='goal'?still:kind==='check'?confirm:forecasts;
export const dynamic=kind=>!['photo','goal','check'].includes(kind);
export function settings(p){
  const [layout,kind,shift]=cases.find(row=>row[0]===p.get('layout'))??cases[0];
  const group=methods(kind),method=group.includes(p.get('revision'))?p.get('revision'):group[0];
  const twin=dynamic(kind)&&p.get('pair')==='1'?1:0;
  return {layout,kind,twin,method,task:shift?'jepa_perturbation':'jepa'};
}
export function moduleFile(method){
  return method==='jepa'?'compact.py':method==='fixed'?'fixed.py':(still.includes(method)||confirm.includes(method))?'controller.py':'template.py';
}
export const link='https://github.com/jiayaoqijia/jepa-rgb/blob/985953a4f1f403c8e893fa203302fc8a11a592f0/';
