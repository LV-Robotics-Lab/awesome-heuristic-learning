export const tasks={cart:'cartpole',acro:'acrobot',mountain:'mountaincar',
  continuous:'mountaincar-cont',pendulum:'pendulum'};
export const golfBytes={cart:25,acro:22,mountain:37,continuous:20,pendulum:29};
export function golfOptions(t){
  const group=document.createElement('optgroup');
  group.label='Policy Golf';
  for(const [key,label] of Object.entries({cart:'CartPole',acro:'Acrobot',mountain:'MountainCar',
          continuous:t('Cont. MountainCar','连续 MountainCar'),pendulum:'Pendulum'}))
    group.append(new Option(label,'golf-'+key));
  group.append(new Option(t('Inverted Pendulum · MuJoCo','倒立摆 · MuJoCo'),'golf-inverted'));
  return group;
}

export function configure(panel,t,switchClassic){
  const q=s=>panel.querySelector(s);
  const env=q('.cg-task'),policy=q('.cg-policy'),start=q('.cg-seed');
  const params=new URL(location.href).searchParams;
  let key=Object.hasOwn(tasks,params.get('env'))?params.get('env'):'cart';
  env.append(golfOptions(t));
  const older=document.createElement('optgroup');
  older.label=t('Other controllers','其他控制器');
  for(const [name,label] of Object.entries({mountain:'MountainCar',lunar:'LunarLander',
    walker:'BipedalWalker',acro:'Acrobot',cart:'CartPole'}))older.append(new Option(label,name));
  env.append(older);

  function options(){
    env.value='golf-'+key;
    policy.replaceChildren(new Option('Golf · '+golfBytes[key]+' B','golf'));
    if(['cart','mountain','acro'].includes(key)){
      policy.add(new Option(t('Revised','改进版'),'improved'));
      policy.add(new Option(t('Initial','初版'),'initial'));
      if(key==='acro')policy.append(new Option('178 B','treeyeert'),new Option('RGB · 6 × 257','gauges'));
    }
    policy.disabled=policy.length===1;
    const saved=start.value||params.get('start');
    const group=(name,values)=>{
      const g=document.createElement('optgroup');g.label=name;
      for(const value of values)g.append(new Option(String(value),String(value)));
      return g;
    };
    const extras={cart:[300172],acro:[300130,300145,300013,300315,300465,300487],
                  mountain:[300011],continuous:[300154,300281],pendulum:[300496]};
    const examples=[300000,...extras[key]];
    const all=Array.from({length:500},(_,i)=>i+300000).filter(n=>!examples.includes(n));
    start.replaceChildren(group(t('Examples','对照开局'),examples),group(t('Test starts','测试开局'),all),
      group(t('Extra starts · Classic','补充开局 · 经典控制'),Array.from({length:50},(_,i)=>i+1000)));
    if(saved&&Array.from(start.options).some(o=>o.value===saved))start.value=saved;
  }
  function sync(){
    const url=new URL(location.href);
    url.searchParams.set('policy','golf');
    url.searchParams.set('env',key);
    url.searchParams.set('start',start.value);
    for(const name of ['power','threshold','frame','line'])url.searchParams.delete(name);
    history.replaceState(null,'',url);
  }
  options();
  function old(env,name){
    if(name==='gauges')return switchClassic('acro',name,'3088134597945439696');
    switchClassic(env,name,Number(start.value)<1050?start.value:1000);
  }
  return {
    get key(){return key},get task(){return tasks[key]},get seed(){return Number(start.value)},
    bind(change){
      env.onchange=()=>{
        if(!env.value.startsWith('golf-')){old(env.value,'improved');return}
        if(env.value==='golf-inverted')return switchClassic('inverted','golf',851027616);
        key=env.value.slice(5);options();sync();change();
      };
      policy.onchange=()=>old(key,policy.value);
      start.onchange=()=>{sync();change()};
      q('.cg-next').onclick=()=>{
        const number=Number(start.value);
        start.value=number===300499?'300000':number===1049?'1000':String(number+1);
        sync();change();
      };
    }
  };
}
