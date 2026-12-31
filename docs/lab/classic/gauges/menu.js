import {golfOptions} from '../../classic-golf/menu.js?v=ipgolf1';

export const programs=['A','B1_2','C1_2','B2_2','C2_2','B3_2','C3_2'];
const initial='3088134597945439696';
const demos=[['8288083644044454022','1964250563522369224'],
  ['7731492949263645730','7696683490340433806'],
  ['4172764758649103331','6985472685318386486'],
  ['4942314535217790134','4031476163120155714']];
const group=key=>key==='A'?0:Number(key[1]);
const option=(label,key)=>new Option(label,key);
export function controls(q,t,switchClassic,change){
  const family=q('.cg-task'),track=q('.cg-policy'),start=q('.cg-seed'),next=q('.cg-next');
  const params=new URL(location.href).searchParams;
  let rows=[],name=programs.includes(params.get('gauge'))?params.get('gauge'):'B1_2';
  let seed=params.get('start')||initial;
  const parent=document.createElement('optgroup');
  parent.label=t('Classic control','经典控制');
  for(const [id,label] of Object.entries({acro:'Acrobot',mountain:'MountainCar',lunar:'LunarLander',
    walker:'BipedalWalker',cart:'CartPole'}))parent.append(option(label,id));
  family.append(parent,golfOptions(t));
  family.value='acro';
  const choices=document.createElement('optgroup');
  choices.label=t('RGB input · 6 × 257','RGB 输入 · 6 × 257');
  for(let i=1;i<=3;i++)choices.append(option('RGB · B'+i+' / C'+i,''+i));
  choices.append(option(t('RGB · A alone','RGB · A 首版'),'0'));
  const others=document.createElement('optgroup');
  others.label=t('Other controllers','其他控制器');
  for(const [id,label] of Object.entries({improved:t('Revised','改进版'),initial:t('Initial','初版'),
     tree:t('PPO tree','PPO 蒸馏树'),treeyeert:'178 B',golf:'Policy Golf · 22 B'}))others.append(option(label,id));
  track.append(choices,others);track.value=String(group(name));
  function build(){
    const ids=[initial,...demos[group(name)],'2108742464830733641'];
    const choices=ids.map(key=>rows.find(x=>x[0]===key));
    const buckets=[[t('Examples','示例'),choices],[t('300 standard','标准开局 300'),
      rows.filter(([id,kind])=>kind==='test'&&!ids.includes(id))],[t('100 wider','扩大范围 100'),
      rows.filter(([id,kind])=>kind==='stress'&&!ids.includes(id))]];
    start.replaceChildren();
    for(const [label,list] of buckets){
      const opt=document.createElement('optgroup');
      opt.label=label;
      for(const entry of list){
        const [id,kind,number]=entry;
        const tag=(kind==='test'?'T':'S')+String(number).padStart(3,'0');
        const n=option(tag+'   '+id,id);n.title=id;
        opt.append(n);
      }
      start.append(opt);
    }
    start.value=seed;
    next.disabled=start.disabled=false;
  }
  function pick(){
    start.value=seed;start.title=seed;
    const link=new URL(location.href);
    link.searchParams.set('env','acro');link.searchParams.set('policy','gauges');
    link.searchParams.set('gauge',name);link.searchParams.set('start',seed);
    for(const k of ['threshold','power','line','frame','golfPy'])link.searchParams.delete(k);
    history.replaceState(null,'',link);
  }
  function use(){
    seed=start.value;pick();change(name,seed);
  }
  family.onchange=()=>{
    const env=family.value;
    if(env.startsWith('golf-'))return switchClassic(env.slice(5),'golf',env==='golf-inverted'?851027616:300000);
    switchClassic(env,'improved',1000);
  };
  track.onchange=()=>{
    const id=track.value;
    if(!/^[0-3]$/.test(id))return switchClassic('acro',id,id==='golf'?300000:1000);
    name=id==='0'?'A':(name.startsWith('C')?'C':'B')+id+'_2';
    if(rows.length){build();pick();change(name,seed)}
  };
  start.onchange=use;
  next.onclick=()=>{start.selectedIndex=(start.selectedIndex+1)%start.length;use()};
  return {
    init(samples){
      const index={stress:0,test:0};
      rows=samples.map(([id,k])=>[id,k,++index[k]]);
      if(!rows.some(r=>r[0]===seed))seed=initial;
      build();pick();
    },
    focus(k){name=k;pick()},
    get name(){return name}, get seed(){return seed}
  };
}
