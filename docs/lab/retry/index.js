import {view} from '../program-view/view.js?v=retry1';
import {stage} from './stage.js';
import manifest from './manifest.js';

const rules=['B','B-timer','Immediate','Delayed','Two-read'];
const work='workcell.py',timed='timed.py',rule='rules/supervisor_b.py';
const url='https://github.com/'+manifest.repo+'/blob/'+manifest.sha+'/TIMED.md';
const sec=k=>(k/500).toFixed(3)+' s';
const mm=x=>Number(x).toFixed(1)+' mm';
const names=t=>[t('Rule B','规则 B'),t('B + timer','B + 计时器'),t('Immediate','立即确认'),t('Delayed','延时确认'),t('Two reads','两次读数')];

function program(t,arm){
  const b=arm.startsWith('B'),delay=arm==='B-timer'||arm==='Delayed',twice=arm==='Two-read';
  const first=b?rule:timed;
  const obs=t('Read the pickup zone','查看取料区');
  const sensor=t('observe can return a noisy centre in mm, an empty zone or an occlusion. The rule cannot inspect the simulator. Each read costs 100 ms. Four reads are available in total.',
    'observe 返回带噪的中心坐标（毫米）、取料区为空或被遮挡。策略看不到仿真真值。每次读取耗时 100 毫秒，总共只有 4 次。');
  const retry=t('Retry at the measured x','按测得的 x 重抓');
  const ret=t('The supervisor can retry once. Only the horizontal target of the approach, grip and lift changes. The bin stays put.',
    '只能重试一次。只改变靠近、夹取和抬升时的横向目标。料箱位置保持不变。');
  const bin=t('Check the bin','检查料箱');
  const check=t('check_bin tests one noisy point. A positive report says nothing about the corners or time in the bin. The judge checks both.',
    'check_bin 仅检查一个带噪点。阳性读数无法说明八个角都在箱内，也无法证明已停留足够久。两者都由裁判检查。');
  const help=t('Ask for help','请求帮助');
  const stop=t('The rule can decline to claim completion even when the block is physically inside. Help ends the decision loop.',
    '即使方块已经在箱内，策略也可以放弃宣告完成。求助会终止决策。');
  const lines=[
    [98,t('Settle the block','让方块静止'),t('The case sets a horizontal offset within ±20 mm. The 500 Hz world settles for 250 steps before the clock starts. The rule never sees the case ID or seed.',
      '每个开局给定 ±20 毫米内的横向偏移。500 Hz 的仿真先运行 250 步，再开始计时。开局编号和种子都不传给策略。'),work],
    [79,t('Plan one pick','生成一次抓放'),t('tape calls Scripted.act 800 times. Each row gives x, y, z and the two finger openings in metres. The first pick aims at x = 0. A retry uses the sensor reading.',
      'tape 调用 Scripted.act 800 次。每行是 x、y、z 和两指的张开量，单位为米。首次对准 x = 0，重试使用传感器读数。'),work],
    [90,t('Move and judge','运动与判定'),t('The current target stays fixed for five 2 ms steps. A scratch state measures all eight corners at every step. The mint frame marks the bin interior. Leaving it restarts the one-second clock.',
      '每组目标保持 5 个物理步，每步 2 毫秒。每步都用独立状态检查八个角。青色框是料箱内部，任一角离开后都要重新计时 1 秒。'),work],
    [47,t('Choose the supervisor','选择决策规则'),t('At 8 s the initial pick returns. B and B + timer run the same generator. The other three treatments run pickup. All receive the same public interface.',
      '8 秒时首次抓放结束。B 和 B 加计时器调用同一生成器。另三组运行 pickup。各组通过同一接口读数。'),timed],
    [b?6:21,obs,sensor],
    ...(b?[[13,t('Look past occlusion','遮挡后再看'),t('If the first image is hidden, B can spend a second read before deciding whether to retry.',
      '首次遮挡时，B 可以再花一次读取机会，然后决定是否重抓。')]]:[]),
    [b?24:25,help,b?t('If a retry would leave too few reads or too little time, B stops here.','如果重试后剩余的读取次数或时间不足，B 在这里停下。'):stop],
    [b?27:29,retry,ret],
    [175,t('Hand back control','交还决策权'),t('A retry returns after 2,400 ticks (4.8 s). The gripper keeps retracting in the background. The part may have just landed.',
      '重试经过 2,400 拍（4.8 秒）就交还决策权。夹爪会继续回程，这时方块可能刚落下。'),work],
    [b?37:32,bin,check],
    ...(delay?[[55,t('Wait one extra second','额外等待 1 秒'),t('The dispatcher adds 500 ticks once, before the first bin check after a retry. The rule and the motion stay the same. Physics keeps running.',
      '重试后首次检查料箱前，调度程序额外等 500 拍。规则和运动轨迹保持不变，仿真继续推进。'),timed]]:[]),
    ...(twice?[[64,t('Record the next allowed check','记住下次读取时刻'),t('The next bin sample can be taken no earlier than 500 ticks after this positive reading. This can exhaust the read budget under occlusion.',
      '下一次检查至少要等到首次阳性读数后 500 拍。遮挡可能耗尽读数预算。'),timed]]:[]),
    [57,t('Set dispatch time','设定检查时刻'),t('The decision allowance is 10 ticks, or 20 ms. A timer can push this check later.','每次决策预留 10 拍，即 20 毫秒。计时器可以推迟检查。'),timed],
    [156,t('Capture the sensor','采集读数'),t('The simulated sensor adds ±2 mm noise per axis. In partial view, alternate calls to each tool are hidden. Only a reading at capture time is returned.',
      '模拟传感器每轴加入 ±2 毫米噪声。部分遮挡时，每个工具的读数交替可见。返回的只是采集时那一刻的读数。'),work],
    [58,t('Receive the reply','收到回复'),t('The sensor took its sample before the 100 ms read delay. The supervisor also learns the time and how many reads and picks remain.',
      '采集后过 100 毫秒才能收到传感器回复。策略还会得知当前时间和剩余的读取、抓取次数。'),timed],
    [b?53:39,t('Signal done','发出完成信号'),b||twice?t('Two positive samples at least one second apart can support completion. The rule cannot read the judge’s timer.',
      '间隔至少一秒的两次阳性读数可以支持完成判断。策略读不到裁判的计时器。'):t('This rule accepts the first visible positive bin reading. A delay changes when the sensor measures it.',
      '这条规则接受首次可见的阳性读数。等待会改变传感器采集它的时刻。')],
    [b?62:43,b?t('Decide from remaining evidence','根据已有读数决定'):help,b?t('After a retry, B accepts two positives if no empty bin was seen. Without a retry, one positive can be enough if the bin never read empty.',
      '重试后，B 要求两次阳性且未见空箱。未重试时，如果始终没看到空箱，一次阳性也可能足够。'):stop],
    [177,t('Record the stop time','记录停止时刻'),t('The request arrives after the decision delay. This is the instant at which a done claim will be judged.',
      '完成或求助请求在决策延时后送达。裁判按这一时刻判定是否过早。'),work],
    [202,t('Finish the physical trial','继续仿真至时限'),t('Even after the supervisor stops, the judge watches until 24 s. Delivery is the first tick after all corners have stayed inside for 500 consecutive intervals.',
      '即使决策已结束，裁判仍观察至 24 秒。所有角连续留在箱内满 500 个间隔，首次达到条件的那一拍记为送达。'),work],
    [224,t('Compare both clocks','比较两个时刻'),t('A verified claim requires the delivery tick to be no later than the stop tick. An early claim can coexist with a successful physical delivery.',
      '送达时刻不晚于完成请求的时刻才能通过。物理上最终成功，也可能宣告过早。'),work]
  ];
  return {size:'500 Hz',file:first,lines};
}

function say(e,t){
  const a=e.action;
  if(a)return a.tool+(a.target_x==null?'':' · '+mm(a.target_x));
  if(e.sensor){
    const r=e.reading;
    return e.sensor+' · '+(r.occluded?t('hidden','遮挡'):r.part_xy_mm?r.part_xy_mm.join(', ')+' mm':
      e.sensor==='observe'?t('clear zone','无物体'):r.occupied?t('occupied','有物体'):t('empty','空箱'));
  }
  if(e.reply)return e.reply.reads_left+t(' reads left',' 次读数剩余')+' · '+sec(e.tick);
  if(e.report)return e.report.claim||e.report.stop;
  if(e.stop)return e.stop+' · '+sec(e.tick);
  if(e.targets)return '800 × 5 · x '+mm(e.target);
  if(e.steps)return sec(e.tick)+' · '+e.steps+' × 2 ms';
  if(e.offset!=null)return 'x '+mm(e.offset);
  if(e.arm)return e.arm;
  if(e.wait!=null)return 'Δt '+sec(e.wait);
  if(e.earliest!=null)return '≥ '+sec(e.earliest);
  if(e.ends!=null)return '→ '+sec(e.ends);
  return e.delivery!=null?sec(e.delivery):'—';
}

function html(t){
  const fields=[
    [t('Sensor','传感器'),'read'],[t('In bin','留在箱内'),'dwell'],[t('Reported','宣告完成'),'stop']
  ];
  return `<div class="rp-tools">
    <select disabled class="rp-arm" aria-label="${t('Decision rule','决策规则')}">${names(t).map((n,i)=>'<option value="'+rules[i]+'">'+n+'</option>').join('')}</select>
    <select disabled class="rp-view" aria-label="${t('Visibility','可见性')}"><option value="clear">${t('Clear','清晰')}</option><option value="partial">${t('Occluded','交替遮挡')}</option></select>
    <button disabled class="rp-skip">${t('Skip first pick','跳过首次抓取')} ⤳</button>
  </div>
  <div class="rp-scene">
    <canvas aria-label="${t('Gantry, moving gripper, orange block and blue bin','滑轨、移动夹爪、橙色方块和蓝色料箱')}"></canvas>
    <div class="rp-lane"><output class="rp-phase"></output><output class="rp-clock"></output></div>
    <div class="rp-lens">${[t('Bench','全景'),t('Gripper','夹爪'),t('Bin','料箱')].map((name,i)=>'<button data-lens="'+['bench','grip','bin'][i]+'" aria-pressed="'+(i===0)+'">'+name+'</button>').join('')}</div>
  </div>
  <div class="rp-meter">${fields.map(([label,id])=>'<div><span>'+label+'</span><output class="rp-'+id+'">—</output></div>').join('')}</div>
  <div class="rp-summary"><div class="rp-rail"><i></i><b></b><em></em></div><output></output></div>`;
}

function bind(api){
  const {$,t,bench,signal}=api;
  const choice=$('.rp-case'),which=$('.rp-arm'),viewMode=$('.rp-view'),skip=$('.rp-skip');
  let scene,track,roster;
  function current(){
    return {id:choice.value,arm:which.value,view:viewMode.value};
  }
  function update(){
    const c=current(),u=new URL(location.href);
    u.searchParams.set('fixture',c.id);
    u.searchParams.set('rule',c.arm);
    u.searchParams.set('sight',c.view);
    history.replaceState(history.state,'',u);
    api.start(c);
  }
  for(const el of [choice,which,viewMode])el.onchange=update;
  skip.onclick=()=>api.forwardTo(e=>e.pos===47);
  const lenses=Array.from(bench.querySelectorAll('.rp-lens button'));
  for(const el of lenses)el.onclick=()=>{
    if(!scene)return;
    scene.preset(el.dataset.lens);
    for(const b of lenses)b.setAttribute('aria-pressed',String(el===b));
  };
  const prog=c=>{
    track={reads:0};
    Object.assign(bench.dataset,{case:c.id,policy:c.arm,visibility:c.view});
    return program(t,c.arm);
  };
  function value(e){
    if(e.sensor){track.read=say(e,t).split(' · ').slice(1).join(' ');track.reads++}
    if(e.stop){track.stop=e.stop;track.stopped=e.stopped}
    if(e.action)track.action=e.action.tool;
    if(e.action?.tool==='pick')track.retry=true;
    if(e.pos===55)track.pending=true;
    if(e.sensor)track.pending=false;
    e.info={...track};
    return say(e,t);
  }
  const hold=t('Verified','已核验'),early=t('Too early','过早'),help=t('Help','求助');
  function paint(e,c){
    const v=e?.info||{},r=e?.report;
    const claim=r?.claim||r?.stop,stopped=v.stopped;
    const inBox=e?.enter!=null;
    const dwell=inBox?(e.tick-e.enter)/500:0;
    const verified=e?.verified!=null;
    const retry=e?.began>0;
    Object.assign(bench.dataset,{tick:e?.tick??'',claim:claim??'',delivery:e?.verified??'',stopped:stopped??'',
      reads:v.reads||0,position:e?.pos??''});
    skip.disabled=!e||e.tick>=4000;
    const time=(e?.tick||0)/500;
    $('.rp-scene canvas').style.visibility=e?'':'hidden';
    if(e?.pose)scene.draw(e);
    $('.rp-read').textContent=v.read||'—';
    $('.rp-dwell').textContent=verified?hold+' · '+sec(e.verified):dwell.toFixed(2)+' / 1 s';
    $('.rp-dwell').dataset.tone=verified?'good':'';
    $('.rp-stop').textContent=stopped==null?'—':v.stop==='request_help'?help:sec(stopped);
    $('.rp-stop').dataset.tone=stopped==null?'':v.stop==='done'&&verified&&stopped>=e.verified?'good':'warn';
    $('.rp-clock').textContent=time.toFixed(2)+' / 24 s';
    const offset=roster?.get(c?.id);
    const phase=r?claim==='verified'?hold:claim==='early'?early:claim==='request_help'?help:t('Missed','未通过'):
      v.stop?t('Judge watching','裁判继续观察'):v.pending?t('Timer running','计时等待'):
      retry?t('Second pick','第二次抓取'):e?.tick>=4000?t('Inspection','检查'):
      t('First pick','首次抓取');
    $('.rp-phase').textContent=phase;
    $('.rp-phase').dataset.tone=claim==='verified'?'good':claim?'warn':'';
    const summary=$('.rp-summary output');
    if(r){
      const difference=(r.stopped-r.delivery)/500;
      if(claim==='request_help'){
        summary.textContent=r.delivery==null?t('Requested help. No delivery.','请求帮助，未送达。'):
          t('Requested help. The block qualified at ','请求帮助。方块达标于 ')+sec(r.delivery);
      }else if(claim==='false'){
        summary.textContent=t('The block never qualified.','方块始终未达标。');
      }else{
        const delta=Math.abs(difference).toFixed(3);
        summary.textContent=t('Reported '+delta+(difference<0?' s before verification':' s after verification')+' · '+v.reads+' reads',
          '比达标时刻'+(difference<0?'早':'晚')+delta+' 秒宣告完成 · 读取 '+v.reads+' 次');
      }
    }else if(v.stop){
      summary.textContent=t('The supervisor stopped. Physics continues until 24 s.','决策已停止，仿真继续到 24 秒。');
    }else if(v.pending){
      summary.textContent=t('Wait 500 ticks before checking the bin.','检查料箱之前多等 500 拍。');
    }else if(e?.tick>=4000){
      const message={observe:t('Read pickup zone','检查取料区'),check_bin:t('Read bin','检查料箱'),
        pick:t('Retry','重试')+(retry?' · x '+mm(e.target):''),done:t('Report done','宣告完成'),request_help:t('Request help','求助')};
      summary.textContent=(message[v.action]||t('Choose next action','选择下一步'))+' · '+(4-v.reads)+t(' reads left',' 次读数可用');
    }else{
      summary.textContent=t('Part at x ','方块 x ')+mm(offset||0)+t(' · gripper aims at 0 mm',' · 夹爪对准 0 毫米');
    }
    $('.rp-rail i').style.width=(100*time/24)+'%';
    for(const [sel,at] of [['b',e?.verified],['em',stopped]]){
      const tick=$('.rp-rail '+sel);tick.hidden=at==null;
      if(at!=null)tick.style.left=100*at/12000+'%';
    }
  }
  return {
    files:info=>info.files,
    ready(info){
      scene=stage($('.rp-scene canvas'),info.geometry,signal);
      roster=new Map(info.roster.map(x=>[x.id,x.offset]));
      const params=new URLSearchParams(location.search);
      for(const x of info.roster)choice.add(new Option(x.id+' · '+mm(x.offset),x.id));
      choice.value=roster.has(params.get('fixture'))?params.get('fixture'):'T001';
      viewMode.value=params.get('sight')==='partial'?'partial':'clear';
      which.value=rules.includes(params.get('rule'))?params.get('rule'):'B-timer';
      for(const el of [which,choice,viewMode])el.disabled=false;
      return current();
    },
    program:prog,
    value,paint
  };
}

export function mount(context){
  const {tr:t}=context;
  view(context,{
    id:'retry',boot:{},style:new URL('./style.css',import.meta.url),
    top:'<strong class="rp-title">'+t('Pick and retry','抓取重试')+'</strong><select class="rp-case" disabled aria-label="'+t('Initial offset','初始偏移')+'"></select>',
    html:html(t),cycles:true,showInitial:true,followFiles:true,chunk:64,seekChunk:16,
    link:url,bind,
    loading:t('Loading the gripper, sensors and Python rules…','加载夹爪、传感器和 Python 规则…'),
    note:t('When is it safe to say “done”? The block must stay entirely inside the bin for one second. Try B and B + timer on T001. Both rules move the same gripper.',
      '什么时候能说完成？方块要完整留在箱内一秒。试试 T001 的 B 和 B 加计时器，比较同一套抓取动作何时宣告完成。'),
    traceNote:t('Step through the Python rule and its dispatcher. Motion rows group MuJoCo steps, each 2 ms. The sensor sees a noisy point. Only the judge sees the eight corners and the dwell clock.',
      '逐行查看 Python 规则和调度过程。运动行合并显示多个 2 毫秒物理步。传感器只读带噪点，八个角和停留计时仅对裁判可见。')
  });
}
