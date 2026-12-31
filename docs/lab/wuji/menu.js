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
export const firstPair=seeds.dice[257];
export const isPaired=seed=>seeds.dice.indexOf(seed)>256;
export function startPicker(name,seed,t=en,svg=()=>'',wide=false){
  const value=validSeed(name,seed);
  const choices=matchedStarts(name,t);
  const dice=group(name)==='dice';
  if(dice)for(const n of [4,19,22]){
    const seed=seeds.dice[n+256];
    choices.push({seed,label:seedLabel(name,seed,t)});
  }
  if(!choices.some(c=>c.seed===value))choices.push({seed:value,label:seedLabel(name,value,t)});
  function option({seed,label},doubled=false){
    const selected=value===seed&&doubled===wide;
    const suffix=dice&&isPaired(seed)?doubled?' · 2×':' · 1×':'';
    return '<option value="'+seed+(doubled?':2':'')+'"'+(selected?' selected':'')+'>'+label+suffix+'</option>';
  }
  let options;
  if(dice){
    const paired=choices.filter(c=>isPaired(c.seed)).sort((a,b)=>seeds.dice.indexOf(a.seed)-seeds.dice.indexOf(b.seed));
    const same=choices.filter(c=>!isPaired(c.seed)).map(c=>option(c)).join('');
    const block=(label,two)=>'<optgroup label="'+label+'">'+paired.map(c=>option(c,two)).join('')+'</optgroup>';
    options=same+block(t('Standard offsets','标准偏移'),false)+block(t('Double offsets','双倍偏移'),true);
  }else options=choices.map(c=>option(c)).join('');
  return '<label class="pen-grip wuji-seed"><select aria-label="'+t('Matched start','配对起点')+'" title="'+
    t('Seed ','种子 ')+value+'">'+options+'</select>'+svg('down')+'</label>';
}
