import {settings,first,total,valid,example,root,lab} from './options.js';
import {published} from './picker.js';
import {inspect,set,num,strip} from './inspect.js';
import {scorecard,record} from './comparison.js';

const recorded=new Map();
const entries=Array.from({length:total},(_,i)=>first+i);
const category=seed=>['ws','base','neither'].find(k=>published[k].includes(seed-first))||'both';

function choose(seed,t,svg){
  const samples=new Map([
    [example,t('Last five seconds','末五秒')],
    [11937686784,t('Both pass','均通过')],
    [11937686786,t('365 B drops','365 B 掉笔')],
    [11937686802,t('30,019 B drops','大程序掉笔')],
    [11937686877,t('Native double drop','原生均掉笔')],
    [11937686905,t('Late native drop','原生末段掉笔')],
    [11937687496,t('Chrome drop','Chrome 掉笔')],
    [11937687697,t('365 B · 53.300 s','365 B · 53.300 秒')],
    [11937686791,t('Recenter','重新居中')],
    [11937686887,t('Transfer','换指')],
    [11937686828,t('Delayed catch','延后接笔')],
    [11937687807,t('Both drop early','均早早掉笔')]
  ]);
  const group=(title,list)=>'<optgroup label="'+title+'">'+list.map(s=>
    '<option value="'+s+'"'+(s===seed?' selected':'')+'>'+s+(samples.has(s)?' · '+samples.get(s):'')+'</option>'
  ).join('')+'</optgroup>';
  const more=(key,title)=>group(title,entries.filter(s=>!samples.has(s)&&category(s)===key));
  return '<label class="seed ws-seed"><span>'+t('Seed','种子')+'</span><select aria-label="'+
    t('Paired releases by published result','按原作判定选择配对开局')+'">'+
    group(t('Examples · measured','代表开局 · 独立复测'),[...samples.keys()])+
    more('ws',t('More · 30,019 B alone passed','其余 · 仅 30,019 B 通过'))+
    more('base',t('More · 365 B alone passed','其余 · 仅 365 B 通过'))+
    more('neither',t('More · Neither passed','其余 · 都未通过'))+
    more('both',t('More · Both passed','其余 · 都通过'))+
    '</select>'+svg('down')+'</label>';
}

export function wholeControls(search,t,svg){
  const grip=search.get('grip');
  if(!/^whole(-base)?$/.test(grip))return null;
  if(!document.querySelector('link[data-whole]')){
    const style=document.createElement('link');
    style.rel='stylesheet';style.dataset.whole='';style.href=new URL('./styles.css',import.meta.url);
    document.head.append(style);
  }
  const cfg=settings(grip),base=cfg.base,menu='whole';
  const requested=Number(search.get('seed')),seed=valid(requested)?requested:example;
  const head=choose(seed,t,svg)+
    '<div role="group" class="start-method ws-method" aria-label="'+t('Programs on the same release','同一开局切换程序')+'">'+
    '<button type="button" data-ws="base" title="Jiayi Weng · 365b.py" aria-pressed="'+base+'">365 B</button>'+
    '<button type="button" data-ws="ws" title="woosukji · policy.py" aria-pressed="'+!base+'">30,019 B</button></div>';
  const jump='<button type="button" class="load-decision ws-jump" title="'+t(
    'Run from release and pause after 11,000 physics steps','从开局重算，停在第 11,000 个物理步后')+'">'+
    svg('step')+'<span>'+t('Go to 55 s','跳至 55 秒')+'</span></button>'+
    '<aside class="ws-pulse" hidden><span></span><div>'+Array.from({length:12},()=>'<i></i>').join('')+'</div></aside>';
  let parts,scroller,focus,chars;
  function originals(raw,scroll,task){
    const code=document.createElement('span');code.className='ws-raw';
    parts=task.raw.split('\n').map((line,i)=>{
      if(i)code.append('\n');
      const section=document.createElement('span');
      section.textContent=line;section.dataset.ln=i+1;
      code.append(section);return section;
    });
    chars=null;
    if(base){
      const text=parts[0].textContent,i=text.indexOf(task.packed);
      if(i<0||task.packed.length!==176)throw Error('Missing packed poses');
      parts[0].textContent=text.slice(0,i);
      chars=Array.from(task.packed,(c,k)=>{
        const el=document.createElement('span');
        el.textContent=c;el.dataset.slot=k%8;
        el.title='P'+(k%8+1)+' · q['+Math.floor(k/8)+'] · ord = '+c.codePointAt(0)+' → '+task.weights[k];
        parts[0].append(el);return el;
      });
      parts[0].append(text.slice(i+task.packed.length));
    }
    raw.firstChild.replaceWith(code);
    for(const [file,url] of [['motion_oracle.py',root+'motion_oracle.py'],['eval.py',lab+'eval.py']]){
      const a=document.createElement('a');a.href=url;a.textContent=file+' ↗';
      a.target='_blank';a.rel='noopener noreferrer';raw.append(document.createElement('br'),a);
    }
    scroller=scroll;focus=null;
  }
  function follow(r,q){
    if(!parts||q('.compact').hidden)return;
    const style=r.line?'ws-hot':'ws-data';
    const pose=r.mode==='physics'?r.pose:null;
    const [from,to]=r.line?r.span:pose?[pose.line,pose.line]:[0,0];
    const key=style+from+'-'+to+(chars&&pose?'-'+pose.index:'');
    if(key!==focus){
      focus=key;
      for(let i=0;i<parts.length;i++)
        parts[i].className=i>=from-1&&i<to&&(!chars||r.line)?style:'';
      if(chars)chars.forEach((el,k)=>el.classList.toggle('ws-data',k%8===pose?.index));
      if(from){
        const box=scroller.getBoundingClientRect();
        const a=parts[from-1].getBoundingClientRect(),b=parts[to-1].getBoundingClientRect();
        if(a.top<box.top||b.bottom>box.bottom)scroller.scrollTop+=a.top-box.top-18;
      }
    }
    set(q('.watch output'),r.line?'Python · L'+r.line:r.key==='audit'||r.key==='gate'?'motion_oracle.py':
      chars&&pose?pose.short+t(' · 22 characters',' · 22 个字符'):
      from?t('Target data · L','目标数据 · L')+from:t('Evaluator','评测器'));
  }
  function mount(q,change,checkpoint){
    const u=new URL(location.href);
    u.searchParams.set('seed',String(seed));
    for(const key of ['phase','jointDrag'])u.searchParams.delete(key);
    if(u.href!==location.href)history.replaceState(null,'',u);
    const variant=q('.pen-grip select'),select=q('.ws-seed select'),jump=q('.ws-jump');
    const stage=q('.stage'),pulse=q('.ws-pulse'),bars=[...pulse.querySelectorAll('i')];
    set(q('.stage-head strong'),'Dex5-S');
    set(q('.program-size'),base?'365 B':'30,019 B');
    q('.original-link').href=cfg.source;
    const evidence=q('.phase-link');
    evidence.href=root+'results/genuine-motion.json';evidence.target='_blank';evidence.rel='noopener noreferrer';
    set(evidence,t('Motion records ↗','整圈记录 ↗'));
    const caption=q('.blurb');
    set(caption,seed===example?t(
      'The published 30,019 B run scored 11.52 turns, yet swept only 0.60 turn in the last five seconds. Our Chrome test passed both checks. Jump to 55 s, watch the finish and compare your result below.',
      '原作 30,019 B 程序以 11.52 个有效圈通过原判，但末五秒只转了 0.60 圈。Chrome 复测则两项都通过。跳到 55 秒观察最后一段，结束后可在下方对照。'):
      seed===11937686877?t('Both native programs dropped the pen. Chrome kept it with the larger program in our test. Compare your run to the native score below after the finish.',
        '两套程序在原生测试中都掉了笔，Chrome 复测时较大程序却保住了笔。运行到结束，可在下方对比本次与原生结果。'):
      seed===11937686905?t('Native 30,019 B earned 10.98 turns and still failed. The pen hit the floor at 55.990 s. Our Chrome run held on. Jump to 55 s to see how your run ends.',
        '原生 30,019 B 有 10.98 个有效圈，仍因第 55.990 秒触地而失败。Chrome 复测保住了笔。跳至 55 秒看看这次结果。'):
      seed===11937687496?t('Native 30,019 B passed with 12.19 turns. Our Chrome run dropped the pen at 8.710 s. Watch the first nine seconds, then compare the 365 B loop.',
        '原生 30,019 B 以 12.19 个有效圈通过，Chrome 复测却在第 8.710 秒掉笔。观察前九秒，再换 365 B 对照。'):
      seed===11937687697?t('Select 365 B to inspect its only pass change across the two runs. Native passed at 30.76 turns. Chrome dropped the pen at 53.300 s with 27.08 turns.',
        '切到 365 B 查看这套程序唯一一次跨端原判差异。原生测试以 30.76 个有效圈通过，Chrome 复测已转 27.08 圈，仍在 53.300 秒掉笔。'):
      t('Both programs see the same noisy release once. Switch between them and run to the end. The picker groups seeds by published verdict. This page runs a separate motion check on either program after an official pass.',
        '两套程序都只看一次相同的带噪开局。切换程序并运行到结束。种子按原作判定分组，本页会给两套程序的原判通过局都做独立整圈检查。'));
    const show=scorecard(caption,seed,base,t);
    show(recorded.get(seed));
    q('[data-ws="ws"]').onclick=()=>{if(base)change(menu,null,seed)};
    q('[data-ws="base"]').onclick=()=>{if(!base)change('whole-base',null,seed)};
    select.onchange=()=>change(grip,null,select.value);
    variant.value=menu;
    variant.onchange=()=>change(variant.value);
    jump.onclick=checkpoint;
    return state=>{
      const r=state.whole;
      if(!r)return;
      stage.dataset.wsSeed=r.seed;stage.dataset.wsOp=r.key;
      stage.dataset.wsSteps=r.substep;stage.dataset.wsMode=r.mode;
      stage.dataset.wsGroup=r.group??'';stage.dataset.wsAdjust=r.adjust??'';
      stage.dataset.wsVerdict=r.score?String(r.score.passed):'';
      stage.dataset.wsAudit=r.diag?.passed==null?'':String(r.diag.passed);
      jump.classList.toggle('chosen',r.measured===11000);
      pulse.hidden=!r.measured;
      if(!pulse.hidden){
        const a=r.diag?.windows_5s||r.windows;
        const i=strip(bars,r);
        const text=r.floor?t('Floor · ','触地 · ')+num(r.floor*.005)+' s':
          (i===11?t('Last 5 s','末五秒'):5*i+'–'+(5*i+5)+' s')+' · '+num(Math.abs(a[i]))+t(' rev',' 圈');
        set(pulse.firstChild,text);
        pulse.classList.toggle('ws-low',!!r.floor||r.measured>=12000&&Math.abs(a[11])<1);
      }
      if(state.done){
        const seen=recorded.get(seed),key=base?'base':'ws';
        if(seen?.[key]?.[1]!==r.score.turns){
          const now={...seen,[key]:record(r)};
          recorded.set(seed,now);show(now);
        }
      }
      follow(r,q);
    };
  }
  return {id:'pen30019',grip,menu,head,jump,originals,mount,
    inspect:(task,intro,annotate)=>inspect(task,intro,annotate,cfg,t)};
}
