import {config,lab,vmRoot} from './options.js';
import {inputs} from './inputs.js';
import {set,num,sec,pose,reader,fileFallback} from './reader.js';
import {inspect} from './inspect.js';
import {comparison} from './pairs.js';

const range=(first,n)=>Array.from({length:n},(_,i)=>i+first);
function seeds(cfg,seed,t,svg){
  const choices=new Map(cfg.seven?[
    [1034312,t('8 drops at 10.445 s','八姿 10.445 秒触地')],
    [1034241,t('8 drops at 28.635 s','八姿 28.635 秒触地')],
    [1034281,t('Linux and Mac differ','原生两端有别')],
    [1034242,t('Early change loses','早换掉笔')],
    [1034218,t('Early change wins','早换接住')],
    [1034228,t('Held but slow','接住但转速不足')],
    [1034320,t('Miss before switch','切换前掉笔')],
    [1034200,t('+1 h · 7 alone','加一小时仅七姿通过')],
    [1034202,t('+1 h · 8 alone','加一小时仅八姿通过')],
    [1034201,t('+1 h · both drop','加一小时均掉笔')]
  ]:[
    [inputs.boundary,t('Extra · starts 32 and 33','额外开局 · 起拍 32 与 33')],
    [845230,t('Regular · pass','普通笔通过')],
    [845239,t('16 mm · floor at 0.970 s','16 mm · 0.970 秒触地')],
    [845298,t('17.6 mm · floor at 56.905 s','17.6 mm · 56.905 秒触地')],
    [845308,t('Regular · delayed drop','普通笔中途掉落')],
    [1845266,t('17.6 mm · Chrome alone','17.6 mm · 仅 Chrome 通过')],
    [1845536,t('17.6 mm · Mac alone','17.6 mm · 仅 Mac 通过')],
    [1845270,t('Largest gap · same commands','相位差最大 · 动作相同')],
    [1845230,t('First extra-set release','扩展集首局')]
  ]);
  const group=(title,list)=>'<optgroup label="'+title+'">'+list.map(s=>
    '<option value="'+s+'"'+(s===seed?' selected':'')+'>'+s+(choices.has(s)?' · '+choices.get(s):'')+'</option>'
  ).join('')+'</optgroup>';
  const rest=list=>list.filter(s=>!choices.has(s));
  const examples=group(cfg.seven?t('Examples · author’s records','代表开局 · 作者记录'):t('Examples · measured results','代表开局 · 本机实测'),[...choices.keys()]);
  return '<label class="seed pp-seed"><span>'+t('Seed','种子')+'</span><select aria-label="'+
    t('Choose a paired release','选择配对开局')+'">'+examples+(cfg.seven?
      group(t('All other releases','其余开局'),rest(range(inputs.first,inputs.count))):
      group(t('More · set of 128','其余 · 128 组'),rest(range(845230,128)))+
      group(t('More · set of 1,024','其余 · 1,024 组'),rest(range(1845230,1024))))+
    '</select>'+svg('down')+'</label>';
}

function controls(cfg,t,svg){
  const select=(label,options)=>'<label><select aria-label="'+label+'">'+options.map(([v,name])=>
    '<option value="'+v+'"'+(v===cfg.grip?' selected':'')+'>'+name+'</option>').join('')+'</select>'+svg('down')+'</label>';
  if(cfg.seven){
    const swap=cfg.base?t('Try 7','切七姿'):t('Try 8','切八姿');
    return select(t('Pose schedule and duration','手势与时长'),[
      ['seven-base',t('8 · original','八姿 · 原版')],
      ['seven',t('7 · after 10 s','七姿 · 十秒后')],
      ['seven-early',t('7 · at release','七姿 · 从开局')],
      ['seven-third',t('7 · P3→P2','七姿 · P3→P2')],
      ['seven-hour-base',t('8 · +1 hour','八姿 · 加一小时')],
      ['seven-hour',t('7 · +1 hour','七姿 · 加一小时')]
    ])+'<button type="button" data-pp="swap" title="'+t('Compare on this release','同一开局对照')+'">'+swap+'</button>';
  }
  const postfix=cfg.base?'-base':'';
  return select(t('Pen diameter','笔杆直径'),[['noesis'+postfix,'16 mm'],['noesis-wide'+postfix,'17.6 mm']])+
    '<button type="button" data-pp="rust" aria-pressed="'+!cfg.base+'">Noesis</button>'+
    '<button type="button" data-pp="base" aria-pressed="'+cfg.base+'">365 B</button>';
}

function intro(cfg,seed,t){
  if(cfg.hour&&seed===1034312){
    return t('All three seven-pose runs lasted 60 s. The first floor hit came at 350.775 s in the published run, 1,374.180 s on Mac and 2,059.845 s in Chrome. Run to end can take a few minutes.',
      '三次七姿试验都撑过了首分钟。笔首次触地的时刻分别为原作 350.775 秒、Mac 1,374.180 秒和 Chrome 2,059.845 秒。「运行到结束」可能需要几分钟。');
  }
  if(cfg.hour&&(seed===1034200||seed===1034202)){
    const lost=seed===1034200?8:7;
    return t('The published '+lost+'-pose run fell during the extra hour. Both Mac reruns kept spinning in all 360 ten-second intervals. Run to end simulates every step and can take a few minutes.',
      '原作的'+lost+'姿版在额外一小时中掉笔。Mac 原生复测中，两版都在连续 360 个十秒窗口里保持转动。「运行到结束」会逐步计算，可能需要几分钟。');
  }
  if(cfg.hour)return t('Both versions start with eight poses. The first P8 at or after 10 s starts a series of 360 ten-second checks. Run to end simulates up to 722,188 physics steps and can take a few minutes. An early floor hit ends this test at 60 s.',
    '两种方案先用八姿接笔。从第十秒或之后首次完整进入 P8 起，再观察 360 个十秒窗口。「运行到结束」最多计算 722,188 个物理步，可能需要几分钟。若在首分钟内触地，试验到 60 秒结束。');
  if(cfg.grip==='seven-third')return t('The control replaces P3 with P2 after 10 s. It lost all 128 published trials. Jump to the first replacement and inspect the six changed ticks.',
    '负对照在十秒后将 P3 改为 P2。原作 128 局全部失败。跳到首次替换，看哪六拍变了。');
  if(cfg.grip==='seven-early')return t('This version replaces P8 from the moment of release. The 48-tick clock stays intact. Compare the catch before and after the change on the same seed.',
    '这一版从释放开始就用 P7 代替 P8，保留 48 拍时钟。对照同一开局，观察提前替换如何影响接笔。');
  if(cfg.seven){
    if(seed===1034312)return t('Jump to 10.100 s. The same hand has just caught the same pen. Keep P8 or repeat P7 for 120 ms. In the original test P8 dropped the pen 345 ms later, while seven poses lasted the minute.',
      '跳至 10.100 秒，同一只手已经接住同一支笔。下一步用 P8，还是把 P7 多保持 120 毫秒？原作中八姿在 345 毫秒后触地，七姿撑满一分钟。');
    if(seed===1034281)return t('One start, different outcomes. Linux dropped the pen at 49.375 s with eight poses. Our Mac run held it through 60 s. Compare your run with both.',
      '同一开局，八姿在 Linux 上第 49.375 秒触地，Mac 原生复测坚持到 60 秒。可以和本次结果逐项比较。');
    return t('The original loop holds eight poses for six ticks each. Replace P8 with more of P7 after ten seconds. Compare the release, motion and last ten seconds in Explain.',
      '原循环的八个手势各保持六拍。十秒后将 P8 换成多保持六拍的 P7。打开「讲解」对照相同的开局、动作与末十秒。');
  }
  if(seed===inputs.boundary)return t('An extra release outside the 1,152 paired tests. The same reading puts Python just below 33 and Noesis just above. Jump to the first of eight changed commands. In Explain, inspect the actual angle differences.',
    '这是 1,152 组配对试验之外的额外开局。相同读数让 Python 的结果略低于 33，Noesis 略高于 33。跳到八条不同命令中的第一条，到「讲解」查看真实角度差。');
  if(seed===1845266)return t('Choose 17.6 mm. Python and Noesis both start at 40 and supply identical commands. The native Mac run hit the floor at 47.515 s. Chrome passed with the same targets. Compare your run in the table.',
    '用 17.6 毫米配套抓握时，Python 和 Noesis 都从第 40 拍开始，目标角逐项相同。Mac 原生复测在 47.515 秒触地，Chrome 用相同的目标通过了一分钟。结束后可与本次结果对比。');
  if(seed===1845536)return t('With 17.6 mm, both programs start at 31 and return the same targets. The native Mac run passed. Chrome hit the floor at 45.340 s. Compare 1845266 for the opposite outcome.',
    '17.6 毫米版在两端都从第 31 拍开始，两个程序的目标角相同。Mac 原生通过，Chrome 在 45.340 秒触地。对照 1845266，看看相反的结果。');
  if(seed===1845270)return t('The largest phase gap among 1,152 Mac releases still picks tick 5 in both programs. Compare the smaller gap at 10075554, where an integer falls between them.',
    '这个开局在 Mac 的 1,152 组比较中相位差最大，两套程序仍都从第 5 拍开始。再看 10075554，差距更小，却刚好跨过整数。');
  if(seed===845298)return t('On the Mac, the 17.6 mm version scored 28.98 net turns before hitting the floor at 56.905 s. That still fails the minute. Try 16 mm with its matching grip on this release.',
    '在 Mac 原生试验中，17.6 毫米版已累积 28.98 圈，却在第 56.905 秒触地，仍未通过一分钟。试试同一开局的 16 毫米笔与配套抓握。');
  if(seed===845239)return t('The 16 mm version hit the floor at 0.970 s on the Mac. The 17.6 mm pen with its matching grip lasted the minute. Inspect which 62 of the 176 targets change.',
    '在 Mac 原生试验中，16 毫米版在第 0.970 秒触地。17.6 毫米版使用配套参数撑过一分钟。查看 176 个目标中改变的 62 个。');
  return t('The Rust interpreter and Python both run on one reading. The selected program drives the hand. Changing the diameter also changes 62 of 176 grip values. Inspect all 48 generated rows in Explain.',
    'Rust 解释器和 Python 共用一次观测，由选中程序驱动手。切换笔径也会改变 176 个抓握参数中的 62 个。到「讲解」可查看输出的 48 拍。');
}

export function pairedControls(search,t,svg,signal){
  const cfg=config(search.get('grip'));
  if(!cfg)return null;
  if(!document.querySelector('link[data-pen-pairs]')){
    const css=document.createElement('link');
    css.rel='stylesheet';css.dataset.penPairs='';css.href=new URL('./styles.css',import.meta.url);
    document.head.append(css);
  }
  const {grip,seven,base,hour,wide,menu}=cfg;
  const n=Number(search.get('seed')),seed=cfg.valid(n)?n:cfg.first;
  const head=seeds(cfg,seed,t,svg)+
    '<div role="group" class="start-method ws-method pp-method" aria-label="'+
    t('Same release','同一开局')+'">'+controls(cfg,t,svg)+'</div>';
  const jump=`<button class="load-decision pp-jump" type="button" title="${t('Rerun from release and stop on the first comparison command','从释放重算，暂停在第一条对照命令')}">${svg('step')}<span>${seven?t('To switch','到切换点'):t('Compare','对照指令')}</span></button>
    <aside class="pp-pulse" hidden><b></b><div>${range(0,48).map(()=>'<i></i>').join('')}</div></aside>`;
  let follow;
  function originals(raw,scroll,task){follow=reader(raw,scroll,task,cfg,t)}
  function mount(q,change,checkpoint){
    const page=new URL(location.href);
    page.searchParams.set('seed',String(seed));
    for(const key of ['phase','jointDrag'])page.searchParams.delete(key);
    if(page.href!==location.href)history.replaceState(null,'',page);
    const stage=q('.stage'),close=fileFallback(stage,cfg,t);
    signal?.addEventListener('abort',close,{once:true});
    const variant=q('.pen-grip select'),select=q('.pp-seed select'),mode=q('.pp-method select');
    const speed=q('.speed select'),jump=q('.pp-jump'),pulse=q('.pp-pulse'),cells=[...pulse.querySelectorAll('i')];
    for(const rate of [8,32])speed.add(new Option(rate+'×',String(rate)),speed.options.length-1);
    const swap=to=>change(to,null,seed);
    mode.onchange=()=>swap(mode.value);
    if(seven){
      q('[data-pp="swap"]').onclick=()=>swap(hour?(base?'seven-hour':'seven-hour-base'):(base?'seven':'seven-base'));
    }else{
      const selected=wide?'noesis-wide':'noesis';
      q('[data-pp="rust"]').onclick=()=>{if(base)swap(selected)};
      q('[data-pp="base"]').onclick=()=>{if(!base)swap(selected+'-base')};
    }
    select.onchange=()=>change(grip,null,select.value);
    variant.value=menu;
    variant.onchange=()=>{
      if(!config(variant.value)&&Number(speed.value)>2)speed.value='1';
      change(variant.value);
    };
    jump.onclick=checkpoint;
    set(q('.stage-head strong'),'Dex5-S');
    set(q('.program-size'),seven?hour?'+1 h':'60 s':base?'365 B':'324 B');
    q('.original-link').href=cfg.source;
    const evidence=q('.phase-link');
    evidence.href=seven?lab+'evidence/'+(hour?'hour78':'seven')+'.csv':vmRoot+'tests/pen_spin_parity.rs';
    evidence.target='_blank';evidence.rel='noopener noreferrer';
    set(evidence,seven?t('Author’s records ↗','作者记录 ↗'):t('Rust tests ↗','Rust 测试 ↗'));
    const caption=q('.blurb');set(caption,intro(cfg,seed,t));
    const scorecard=comparison(caption,cfg,seed,t,v=>{if(!jump.disabled)swap(v)});
    let prev=-1,ready=false;
    return state=>{
      const r=state.paired;
      if(!r)return;
      if(!ready){close();ready=true}
      stage.dataset.ppSeed=r.seed;stage.dataset.ppOp=r.key;stage.dataset.ppGrip=r.grip;
      stage.dataset.ppSteps=r.steps;stage.dataset.ppMeasured=r.measured;
      stage.dataset.ppTick=r.applied??'';stage.dataset.ppPose=r.actual?.pose??'';
      stage.dataset.ppVerdict=r.score?String(hour?r.score.active:r.score.passed):'';
      if(!seven&&r.ready)set(jump.querySelector('span'),r.vm.diff.length?t('To change','到差异拍'):t('First tick','看首拍'));
      jump.classList.toggle('chosen',r.key==='write'&&r.applied===r.first);
      pulse.hidden=!r.ready;
      if(r.ready){
        const row=r.actual,slot=row?row.tick%48:-1;
        if(prev!==r.applied||r.applied==null){
          const marks=seven?r.changed:r.vm.diff;
          const moving=seven?row&&row.tick>=r.split?modulo(slot-r.split):-1:slot;
          for(const [i,el] of cells.entries()){
            el.className=(marks.includes(i)?'pp-diff':'')+(row&&moving===i?' pp-at':'');
          }
          prev=r.applied;
        }
        const prefix=row&&row.tick<r.split,compare=row?.alternate!==row?.pose;
        const title=seven?(hour&&r.window.n?r.window.n+'/360 · '+num(r.window.min,2):
          (prefix?t('Catch','前段'):t('Loop','循环'))+' · '+pose(row?.pose)):
          (r.vm.diff.length?'Δ '+r.vm.diff.length:'= 48')+' · '+pose(row?.pose);
        const different=compare?pose(row.alternate)+'→'+pose(row.pose):title;
        set(pulse.firstChild,r.floor?t('Floor ','触地 ')+sec(r.floor):different);
        pulse.classList.toggle('pp-change',!!r.floor||compare);
      }
      if(state.done)scorecard(r);
      follow?.(r,q);
    };
  }
  return {id:seven?'pen-phase':'noesis-pen',grip,menu,head,jump,originals,mount,
    inspect:(task,intro,annotate)=>inspect(task,intro,annotate,cfg,t)};
}
const modulo=i=>(i%48+48)%48;
