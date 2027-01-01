import {sourceTrace} from '../jepa2265/trace.js';
import {choices,names,link} from './settings.js';
export {settings} from './settings.js';

function el(tag,cls,label){
  const a=document.createElement(tag);
  a.className=cls;if(label!=null)a.textContent=label;
  if(tag==='button')a.type='button';
  return a;
}

export function controls({panel,options,t,reload,send}){
  if(!document.getElementById('tt-sheet')){
    const sheet=el('link','');sheet.id='tt-sheet';sheet.rel='stylesheet';
    sheet.href=new URL('./style.css',import.meta.url);document.head.append(sheet);
  }
  const {task,seed,shift,revision}=options,bud=task==='bud',idle=revision==='idle';
  const q=s=>panel.querySelector(s),header=q('.stage-head');
  q('.bench').classList.add('tabletop','tt-bench');
  header.querySelector('strong')?.remove();
  const change=x=>{
    const url=new URL(location.href);
    const opts={...options,...x};
    for(const [k,v] of Object.entries({task:opts.task,layout:opts.seed,shift:+opts.shift,revision:opts.revision}))
      url.searchParams.set(k,v);
    url.searchParams.delete('line');
    history.replaceState(null,'',url);reload();
  };
  function select(cls,label,choices,current,handle){
    const pick=el('select',cls);
    pick.setAttribute('aria-label',label);pick.title=label;
    for(const [value,name] of choices)pick.add(new Option(name,value));
    pick.value=current;pick.onchange=()=>handle(pick.value);
    header.insertBefore(pick,q('.elapsed'));return pick;
  }
  select('tt-task',t('Task','任务'),Object.entries(names).map(([k,v])=>[k,t(...v)]),task,key=>{
    change({task:key,seed:key==='bud'?809:choices(key,shift).example,
      revision:key==='bud'?'before':'after'});
  });
  const versions=bud?[['before',t('120 mm · Before','120 mm · 修改前')],['after',t('185 mm · After','185 mm · 修改后')]]:
    [['after',t('Policy','执行策略')]];
  versions.push(['idle',t('Idle','静止基线')]);
  select('tt-version table-revision',t('Program','程序版本'),versions,revision,v=>change({revision:v}));
  const setup=el('button','tt-open','#'+seed+(shift?' +':''));
  setup.title=t('Layout and shift','开局与偏移');setup.setAttribute('aria-haspopup','dialog');
  header.insertBefore(setup,q('.elapsed'));
  const size=q('.program-size');size.textContent=idle?'101 B':'3,274 B';
  size.title=idle?'base.py':revision==='before'?t('Earlier source reconstructed and verified by SHA-256',
    '依作者说明还原，经首轮 SHA-256 核验'):'policy.py';
  const note={
    bud:t('The lid rises 130 mm. Compare 120 and 185 mm with the same layout. The controller takes one photo before moving.',
      '竖起的盒盖高 130 毫米。同一开局可对比 120 与 185 毫米两种搬运高度。动作前只拍一次照。'),
    markers:t('One image locates the cup and both pens. Watch the first pen settle before the second enters.',
      '用一张图像定位杯子和两支笔。观察第一支落稳后，另一支怎样进入同一个杯子。'),
    disturbed:t('Two blocks are pushed just after release. New camera requests let the program measure the displacement and try again.',
      '两块字母刚放下就会受到推力。程序再次申请图像后，可检测到偏移并重新抓取。'),
    letters:t('The overhead image shows four coloured blocks. Repeated pictures determine whether the grippers should retry.',
      '俯视图显示四块彩色字母。双爪放置后会再次拍照，检查是否需要重试。'),
    cube:t('One gripper holds the core while the other turns the orange layer. Withdrawal and final placement both matter.',
      '一只夹爪托住主体，另一只转动橙色层。退爪和最终落位都要满足条件。')
  };
  const setting=shift?t('Each start adds a 12–21 mm shift.','本开局各物体另加 12–21 毫米偏移。'):t('Standard layout.','标准开局。');
  q('.blurb').textContent=(idle?t('The official idle program issues 30 home commands and requests no image.',
    '作者的静止基线发出 30 条归位指令，全程不读图。'):note[task])+' '+setting;
  const more=el('a','upstream',bud?t('One change','改动依据'):t('Scoring','评分细则'));
  more.target='_blank';more.rel='noopener noreferrer';
  more.href=link+(bud?'README.md#why-the-earpiece-failed':'SCORING.md');
  q('.references').append(more);
  const sheet=el('div','tt-layout'),form=el('form',''),label=el('label','',t('Layout seed','开局种子')),
        input=el('input','tt-seed'),toggle=el('input','tt-shift'),check=el('label','tt-offset'),
        submit=el('button','tt-apply',t('Apply','应用')),cancel=el('button','tt-close','×');
  sheet.setAttribute('role','dialog');sheet.setAttribute('aria-label',setup.title);sheet.hidden=true;
  cancel.setAttribute('aria-label',t('Close','关闭'));input.inputMode='numeric';input.pattern='[0-9]{1,6}';
  input.maxLength=6;input.required=true;input.autocomplete='off';input.value=String(seed);
  label.append(input);toggle.type='checkbox';toggle.checked=shift;
  check.append(toggle,document.createTextNode(t('Shift each object by 12–21 mm','各物体偏移 12–21 毫米')));
  const grid=el('div','tt-presets');
  function list(){
    const {cases,extra,example}=choices(task,toggle.checked);
    grid.replaceChildren();
    for(const [heading,values] of [[t('Public example','公开样例'),[example]],
      [t('Lid stress set','盒盖压力组'),cases],[t('Extra draws','另抽开局'),extra]]){
      if(!values.length)continue;
      grid.append(el('small','',heading));
      for(const code of values){
        const button=el('button','tt-preset',code);
        button.setAttribute('aria-pressed',String(seed===code&&shift===toggle.checked));
        button.onclick=()=>change({seed:code,shift:toggle.checked});grid.append(button);
      }
    }
  }
  toggle.onchange=list;list();
  submit.type='submit';
  form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())change({seed:Number(input.value),shift:toggle.checked})};
  form.append(label,submit,cancel,check,grid);sheet.append(form);
  function dialog(yes){
    sheet.hidden=!yes;setup.setAttribute('aria-expanded',String(yes));
    if(yes){input.value=String(seed);toggle.checked=shift;list();input.focus();input.select()}
    else setup.focus();
  }
  setup.onclick=()=>dialog(sheet.hidden);
  cancel.onclick=()=>dialog(false);
  sheet.onclick=e=>{if(e.target===sheet)dialog(false)};
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();dialog(false)}};
  const tools=el('div','tt-actions'),next=el('button','tt-sample','+10 ms');
  const checkpoint=el('button','tt-point',bud?t('To lid','到盒盖'):task==='disturbed'?t('Push','到推移'):
    task==='cube'?t('To turn','到转动'):t('To lift','到提起'));
  checkpoint.title=bud?t('Restart and find the first contact or the crossing of the left edge.',
    '从头计算到首次碰盖，或耳机中心越过盖板左边缘。'):t('Find the first measured event from reset.','重算到首个实测事件。');
  checkpoint.hidden=idle;
  checkpoint.onclick=()=>send('checkpoint');next.onclick=()=>send('sample');
  tools.append(checkpoint,next);
  const trace=sourceTrace(panel,t,idle?'base.py':'policy.py','sim.py','scene.py');
  function paint(state){
    const s=state.tt;
    if(!s)return;
    next.disabled=state.done;
    trace(s.visits,s.source||undefined);
  }
  return {liveSource:true,paint,mount(){q('.viewport').append(sheet,tools)}};
}
