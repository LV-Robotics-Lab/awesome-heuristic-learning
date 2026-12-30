// Keep a release fixed when switching controllers within either task.
import seeds from './seeds.js';
const en=x=>x;
const group=name=>name==='clock'||name==='pinky'?'balls':'dice';
export const isWuji=name=>['clock','pinky','lite','paced'].includes(name);
export const defaultSeed=name=>group(name)==='balls'?5927607605915811:0;
export function validSeed(name,value){
  const n=Number(value);
  return value!=null&&value!==''&&seeds[group(name)].includes(n)?n:defaultSeed(name);
}
export function seedLabel(name,seed,t=en){
  const kind=group(name),index=seeds[kind].indexOf(validSeed(name,seed));
  if(!index)return t('Centered','中心起点');
  if(kind==='balls')return index<=128?t('Validation ','验证 ')+index:t('Test ','测试 ')+(index-128);
  return index<=256?t('Lite test ','Lite 测试 ')+index:t('Paired ','配对 ')+(index-256);
}
export function matchedStarts(name,t=en){
  const ids=group(name)==='balls'?
    [5927607605915811,0,7192103241176224,7512274662489546,6769068690463615]:
    [0,3109630861213,36827279402726,55198012870139,68325307983991];
  return ids.map(seed=>({seed,label:seedLabel(name,seed,t)}));
}
export function startPicker(name,seed,t=en,svg=()=>''){
  const value=validSeed(name,seed);
  const choices=matchedStarts(name,t);
  if(!choices.some(c=>c.seed===value))choices.push({seed:value,label:seedLabel(name,value,t)});
  const options=choices.map(c=>'<option value="'+c.seed+'"'+(value===c.seed?' selected':'')+'>'+c.label+'</option>');
  return '<label class="pen-grip wuji-seed"><select aria-label="'+t('Matched start','配对起点')+'" title="'+
    t('Seed ','种子 ')+value+'">'+options.join('')+'</select>'+svg('down')+'</label>';
}
