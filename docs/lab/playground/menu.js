import {groups,tracks} from './runtime.js';

const names=['Straight','Sweeper','Hairpin','S-bends','Slalom','Changing radius','Late turn','Two bends',
  'Mirrored hairpin','Offset start','Angled start','Mixed turns'];
const english=new Map(tracks.D.index.map((row,i)=>[row[2],names[i]]));
const models={
  V0:['V0 · 6 m/s','V0 · 6 m/s'],P1:['P1 · 3 m/s','P1 · 3 m/s'],
  HL:['HL · V12','HL · V12'],Score:['Score only','只看成绩'],PID:['PID','PID'],
  Once:['Once','单次编程'],Search:['Search','参数搜索']
};
const examples=[
  ['F-003','HL','V0',194,'Stay on the road','发卡弯越界'],
  ['D-007','V5','V6',250,'Brake and turn','边刹边转'],
  ['F-005','HL','Score',540,'HL leads','蛇形弯领先'],
  ['F-054','HL','Score',205,'Score leads','变径弯反转'],
  ['F-003','Score','Once',207,'Speed or accuracy','速度与精度'],
  ['E-020','V12','V0',210,'The faster start','初版更快'],
  ['E-064','V12','V12',443,'One-tick test','一拍差异',true]
];
const order={
  D:groups.D,
  E:['V12','V0','P1'],
  F:['HL','V0','Score','Once','PID','Search','P1']
};
function base(id){
  const set=id.charAt(0);
  return set==='D'?['V5','V6']:set==='E'?['V12','V0']:['HL','V0'];
}
const byCode=new Map();
for(const [set,pack] of Object.entries(tracks)){
  pack.index.forEach(([scenario,family,cn,length],i)=>{
    const code=set+scenario.slice(-4);
    byCode.set(code,{code,set,i,scenario,length,family,cn,en:english.get(cn)||cn});
  });
}
function parse(){
  const p=new URL(location.href).searchParams;
  const track=byCode.has(p.get('track'))?p.get('track'):'F-003';
  const valid=groups[track[0]];
  const [a,b]=['pilot','versus'].map((k,i)=>valid.includes(p.get(k))?p.get(k):base(track)[i]);
  return {track,a,b,device:p.get('lineMath')==='host'};
}
export function controls(q,t,onchange){
  const family=q('.lp-family'),example=q('.lp-preset'),select=q('.lp-track');
  const pick=[q('.lp-a select'),q('.lp-b select')];
  const extra=q('.lp-math');
  const opt=(el,key,title)=>el.add(new Option(title,key));
  opt(family,'car',t('CarRacing','赛道'));
  opt(family,'highway',t('Highway','高速路'));
  opt(family,'roundabout',t('Roundabout','环岛'));
  opt(family,'line',t('Line follower','小车循迹'));
  family.value='line';
  family.onchange=()=>{
    const url=new URL(location.href);
    for(const k of ['traffic','track','pilot','versus','lineMath','line','scenario'])url.searchParams.delete(k);
    if(family.value!=='car')url.searchParams.set('traffic',family.value);
    location.assign(url);
  };
  opt(example,'custom',t('My comparison','自由对照'));
  example.options[0].disabled=true;
  examples.forEach(([id,a,b,,en,cn],i)=>opt(example,i,id+' · '+t(en,cn)));
  for(const [set,title] of [['F',t('F · New holdout','F · 新盲测')],['E',t('E · First holdout','E · 首轮盲测')],['D',t('D · Development','D · 开发集')]]){
    const pack=document.createElement('optgroup');
    pack.label=title;
    for(const row of byCode.values()){
      if(row.set===set)pack.append(new Option(row.code+' · '+t(row.en,row.cn),row.code));
    }
    select.append(pack);
  }
  const current={};
  function change({track,a,b,device=false},update=true){
    const entry=byCode.get(track);
    const id=examples.findIndex(([code,x,y,,,,h])=>code===track&&x===a&&y===b&&!!h===device);
    const cue=id===-1?null:examples[id][3];
    if(current.set!==entry.set){
      for(const el of pick){
        el.replaceChildren();
        for(const k of order[entry.set])opt(el,k,models[k]?t(...models[k]):k);
      }
    }
    Object.assign(current,entry,{track,a,b,device,cue,id});
    example.value=id===-1?'custom':String(id);
    example.title=example.selectedOptions[0].text;
    select.value=track;
    select.title=t('Track','赛道')+' · '+entry.scenario+' · '+entry.length.toFixed(2)+' m';
    pick.forEach((el,i)=>{
      el.value=i?b:a;
      el.title=(i?'B':'A')+' · '+el.selectedOptions[0].text;
    });
    extra.checked=device;
    if(update){
      const url=new URL(location.href);
      for(const [key,v] of Object.entries({traffic:'line',track,pilot:a,versus:b}))url.searchParams.set(key,v);
      if(device)url.searchParams.set('lineMath','host');else url.searchParams.delete('lineMath');
      history.replaceState(history.state,'',url);
      onchange();
    }
  }
  change(parse(),false);
  example.onchange=()=>{
    const [track,a,b,,,,device]=examples[Number(example.value)];
    change({track,a,b,device});
  };
  select.onchange=()=>{
    const track=select.value;
    const [a,b]=track[0]===current.set?[current.a,current.b]:base(track);
    change({track,a,b,device:current.device&&track[0]===current.set});
  };
  for(const el of pick)el.onchange=()=>change({...current,a:pick[0].value,b:pick[1].value});
  extra.onchange=()=>change({...current,device:extra.checked});
  return current;
}
