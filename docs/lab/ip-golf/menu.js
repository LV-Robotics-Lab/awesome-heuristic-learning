import {golfOptions} from '../classic-golf/menu.js?v=ipgolf1';
export const first=851027616;
export const last=first+499;
export const key='golf-inverted';

export function menu(q,t,switchClassic,change){
  const task=q('.cg-task'),policy=q('.cg-policy'),seed=q('.cg-seed');
  const url=new URL(location.href);
  let chosen=Number(url.searchParams.get('start'));
  if(!Number.isInteger(chosen)||chosen<first||chosen>last)chosen=first;
  const group=(title,options)=>{
    const g=document.createElement('optgroup');g.label=title;
    for(const [label,value] of options)g.append(new Option(label,value));
    return g;
  };
  task.replaceChildren(golfOptions(t),group(t('Other controllers','其他控制器'),
    [['MountainCar','mountain'],['LunarLander','lunar'],['BipedalWalker','walker'],['Acrobot','acro'],['CartPole','cart']]));
  task.value=key;
  policy.replaceChildren(new Option('Golf · 25 B','golf'));policy.disabled=true;
  task.onchange=()=>{
    const value=task.value;
    if(value===key)return;
    if(value.startsWith('golf-'))switchClassic(value.slice(5),'golf',300000);
    else switchClassic(value,'improved',1000);
  };
  const examples=[first,851028023,851027641,851027870,last];
  const rest=Array.from({length:500},(_,i)=>i+first).filter(n=>!examples.includes(n));
  const labels=a=>a.map(n=>[n,n]);
  seed.replaceChildren(group(t('Examples','示例开局'),labels(examples)),
    group(t('Other leaderboard starts','其他榜单开局'),labels(rest)));
  function set(n,emit=true){
    chosen=n;seed.value=String(n);
    const next=new URL(location.href);
    next.searchParams.set('start',String(n));
    next.searchParams.delete('golfPy');
    history.replaceState(null,'',next);
    if(emit)change(n);
  }
  seed.onchange=()=>set(Number(seed.value));
  q('.cg-next').onclick=()=>set(chosen===last?first:chosen+1);
  set(chosen,false);
  return {get seed(){return chosen},set};
}
