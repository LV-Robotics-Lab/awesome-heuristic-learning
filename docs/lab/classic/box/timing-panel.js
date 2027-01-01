import {firstSeed,lastSeed,settings} from './timing.js';
import {choices} from './choices.js';
import {timingGuide} from './timing-guide.js';

const study='https://github.com/SatoriYoukai/heuristic-learning-studies/tree/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/selected/menu';
const seedOk=n=>Number.isInteger(n)&&n>=firstSeed&&n<=lastSeed;
export function timingPanel({panel,start,viewport,t,params,seekTo,configure}){
  let selected=seedOk(Number(params.get('start')))?Number(params.get('start')):72050;
  let variant=/^(?:[0-9]|1\d|2[01])$/.test(params.get('edit'))?Number(params.get('edit')):20;
  let lastOrdinary=selected;
  const nav=document.createElement('div'),hud=document.createElement('div');
  nav.className='lt-settings';hud.className='lt-hud';
  nav.hidden=hud.hidden=true;
  nav.innerHTML=`<span>A · ${t('Contact','触地规则')}</span>
    <select class="lt-edit" aria-label="${t('Change on the right','右侧改动')}"></select>
    <button class="lt-swap" type="button" title="${t('Go to start 72050','回到开局 72050')}">↺ 72050</button>`;
  const modes=new Map([
    [20,t('Gain 0.35','高度系数 0.35')],[19,t('Flip once','侧推反向一次')],[16,t('Flip every time','每次侧推反向')],
    [18,t('Tuned','调参版')],[0,t('No edits','全关')],[15,t('All four edits','全开')],[17,t('Flip only','仅保留反向侧推')]
  ]);
  const names=[t('Cut','停机'),t('Jet','侧推'),t('Turn','转向'),t('Lift','升力')];
  const mode=nav.querySelector('.lt-edit'),favorite=nav.querySelector('.lt-swap');
  for(const [k,name] of modes)mode.add(new Option('B · '+name,k));
  const group=document.createElement('optgroup');
  group.label=t('Fixed edits','固定组合');
  for(let i=1;i<15;i++){
    const words=names.filter((_,n)=>i&(1<<n)).join(' + ');
    group.append(new Option('B · '+words,i));
  }
  mode.append(group);
  mode.add(new Option(t('B · Offline switches','B · 离线切换'),21));
  mode.value=String(variant);
  hud.innerHTML=['A','B'].map(k=>`<div><strong>${k}</strong><span></span><output></output></div>`).join('');
  const legs=[...hud.children];
  const jump=document.createElement('div');
  jump.className='lt-jump';jump.hidden=true;
  jump.innerHTML=`<button type="button" class="lt-split">${t('First split','首次分歧')}</button>
    <button type="button" class="lt-rule">${t('First rule','首次触发')}</button>
    <button type="button" class="lt-finish">${t('Finish both','跑到终点')}</button>`;
  const [split,rule,finish]=jump.children;
  viewport.before(nav);viewport.append(hud);panel.append(jump);
  let prev,prevOptions,active=false,run,caption,basic;
  function highlight(){
    if(variant===21){
      mode.title=t('Offline switches · Uses future outcomes','离线切换开关 · 使用终局信息');
      favorite.hidden=true;
      return;
    }
    const mask=settings(variant).mask;
    mode.title=mode.selectedOptions[0].text+' · '+(names.filter((_,n)=>mask&(1<<n)).join(' + ')||'∅');
    favorite.hidden=start.value==='72050';
  }
  let offline=false,all=[];
  function filterSeeds(){
    if(offline===(variant===21))return;
    offline=variant===21;
    if(offline){
      lastOrdinary=Number(start.value);
      all=[...start.children];
      start.replaceChildren(...Object.keys(choices).map(k=>new Option(k,k)));
      start.value=Object.hasOwn(choices,lastOrdinary)?String(lastOrdinary):'72500';
    }else{
      const seed=start.value;
      start.replaceChildren(...all);
      start.value=seed;
      all=[];
    }
  }
  function setSeeds(open){
    if(active===open)return;
    active=open;
    nav.hidden=hud.hidden=jump.hidden=!open;
    panel.classList.toggle('lt-open',open);
    if(open){
      prev=start.value;prevOptions=[...start.children];
      const opts=document.createDocumentFragment();
      for(let i=firstSeed;i<=lastSeed;i+=64){
        const g=document.createElement('optgroup');
        g.label=i+'–'+(i+63);
        for(let k=i;k<i+64;k++)g.append(new Option(String(k),String(k)));
        opts.append(g);
      }
      start.replaceChildren(opts);start.value=String(selected);
      start.setAttribute('aria-label',t('Study start','研究开局'));
    }else{
      selected=Number(start.value);offline=false;all=[];
      start.replaceChildren(...prevOptions);start.value=prev;
      start.setAttribute('aria-label',t('Holdout seed','测试种子'));
      if(caption)caption.textContent=basic;
      run=null;
      for(const key of ['a','b','phase','edit','split','rule'])delete panel.dataset[key];
    }
  }
  function go(test){
    run=restartPair();
    seekTo(()=>test(run));
  }
  let restartPair;
  mode.onchange=()=>{variant=Number(mode.value);configure()};
  favorite.onclick=()=>{start.value='72050';configure()};
  split.onclick=()=>go(r=>r.phase==='ready'&&r.firstSplit>=0);
  rule.onclick=()=>go(r=>r.phase==='ready'&&r.pair[0].firstRule>=0);
  finish.onclick=()=>go(()=>false);
  const actions=[t('Coast','滑行'),t('Jet 1','侧推 1'),t('Main','主发动机'),t('Jet 3','侧推 3')];
  const result={landed:t('Landed','已着陆'),impact:t('Impact','机身触地'),outside:t('Outside','飞出范围'),limit:t('Limit','超时')};
  const pitch=e=>(e.state[4]*180/Math.PI).toFixed(1)+'°';
  return {
    close(){setSeeds(false)},
    get variant(){return variant},
    setup(reset){
      restartPair=reset;setSeeds(true);filterSeeds();highlight();
      if(!caption){
        caption=panel.closest('.bench')?.parentElement.querySelector('.blurb');
        basic=caption?.textContent;
      }
      if(caption)caption.textContent=offline?t('With hindsight, switching among 16 settings saves 19 extra flights and brings the ceiling to 764 of 1,024. Each digit chooses an engine command where the settings disagree.', '已知结局后，逐步切换 16 种组合能多救 19 局，上限为 764/1,024。代码里的每个数字对应一次规则分歧时所选的发动机指令。'):t('A uses the published contact rule. B changes one decision rule or a set of coefficients. Try start 72050 and select First split to compare the engines before they fire.',
        'A 使用原触地规则，B 改动规则或参数。在开局 72050 点「首次分歧」，对照点火前两侧选了什么。');
      if(caption&&start.value==='72615'&&!offline){
        caption.textContent=variant===20?t(
          'None of the 16,650,617 paths through the four rule switches lands here. B changes the height gain and fires differently at step 42, before the first rule triggers at 119.',
          '四个开关能走出的 16,650,617 条路径全都失败。B 改高度系数后，第 42 步就换了发动机指令。A 要到第 119 步才首次触发规则。'
        ):t('Even with hindsight all 16,650,617 paths through the four switches fail on this launch. Try Gain 0.35 to change the descent earlier.',
          '在这个开局，四个开关的 16,650,617 条路径都无法着陆。试试高度系数 0.35，让飞船提前改变下降过程。');
      }
      return {...timingGuide(variant,t,offline?choices[start.value]:null),reference:study};
    },
    render(e){
      run=e;
      const [a,b]=run.pair;
      for(const [i,world] of run.pair.entries()){
        const row=legs[i],pending=world.pending!=null,command=world.pending??world.action;
        row.dataset.read=String(run.focus===i&&!world.done&&run.phase==='read');
        row.dataset.result=world.outcome||'';
        row.children[1].textContent=world.done?result[world.outcome]:command==null?t('Ready','就绪'):(pending?'→ ':'')+actions[command];
        row.children[2].textContent=world.done?world.score.toFixed(2):pitch(world);
      }
      const diff=run.firstSplit,first=a.firstRule;
      panel.dataset.phase=run.phase;panel.dataset.edit=variant;
      const tick=run.steps-(run.phase==='moved'?1:0);
      split.classList.toggle('lt-at',tick===diff);
      rule.classList.toggle('lt-at',tick===first);
      panel.dataset.a=a.outcome||'';panel.dataset.b=b.outcome||'';
      panel.dataset.split=diff;panel.dataset.rule=first;
      split.textContent=run.done&&diff<0?t('No split','无分歧'):t('First split','首次分歧')+(diff<0?'':' · '+diff);
      rule.textContent=a.done&&first<0?t('No trigger','未触发'):t('First rule','首次触发')+(first<0?'':' · '+first);
      split.disabled=run.done&&diff<0;rule.disabled=a.done&&first<0;finish.disabled=run.done;
    },
    time(e){return 't = '+(e.phase==='moved'?e.steps-1:e.steps)},
    readout(e){
      const [a,b]=e.pair;
      return [['A · '+t('Return','回报'),a.score.toFixed(2)],['B · '+t('Return','回报'),b.score.toFixed(2)],
        !a.done&&!b.done&&a.approach!=null&&b.approach!=null&&!a.state[6]&&!a.state[7]&&!b.state[6]&&!b.state[7]&&panel.clientWidth>458?
          [t('Lift A / B','升力 A / B'),a.approach.toFixed(3)+' / '+b.approach.toFixed(3)]:
        [t('Feet A / B','触地 A / B'),[a,b].map(x=>x.state[6]+x.state[7]).join(' / ')]];
    }
  };
}
