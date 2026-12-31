// Fits the Tabletop controls contract. The two test plans are disjoint.
// Picking another controller keeps both the seed and the exact current offset.
import {stackOptions,stackControls} from './stack/menu.js';
import {richOptions,richControls} from './richard/menu.js';
import seeds from './seeds.js';
import {settings as solveSettings} from '../solve/cases.js';
import {solveControls} from './solve-controls.js';
import manifest from './manifest.js';
import {defaults,planShift,pairSeeds} from './starts.js?v=push1';
import {verdict} from './notes.js?v=push1';

export function copulaOptions(params){
  if(params.get('task')==='stack')return stackOptions(params);
  if(params.get('task')==='shuffle')return solveSettings(params);
  if(['richard','richard-base'].includes(params.get('revision')))return richOptions(params);
  const task=Object.hasOwn(seeds,params.get('task'))?params.get('task'):'cube';
  const rev=params.get('revision');
  const revision=task==='cube'&&['fixed','measured','center'].includes(rev)?rev:'center';
  const requested=Number(params.get('layout'));
  const push=params.get('push');
  if(task==='disturb'&&/^[12]r?$/.test(push)){
    const force=Number(push[0]),ids=pairSeeds(force);
    return {task,seed:ids.includes(requested)?requested:ids[0],revision,shifted:false,offset:null,
      force,flip:push.endsWith('r')};
  }
  const seed=seeds[task].includes(requested)?requested:defaults(task);
  const plan=planShift(task,seeds[task].indexOf(seed));
  const shifted=params.get('shift')==='5'?true:params.get('shift')==='0'?false:plan;
  const xy=params.get('offset')?.split(',').map(Number);
  const offset=xy?.length===2&&xy.every(a=>Number.isFinite(a)&&Math.abs(a)<=10)?xy:null;
  return {task,seed,revision,shifted,offset};
}

function el(tag,name,label){
  const node=document.createElement(tag);
  if(name)node.className=name;
  if(label!=null)node.textContent=label;
  return node;
}
function button(name,label,handler){
  const b=el('button',name,label);
  b.type='button';b.onclick=handler;
  return b;
}

export function controls({panel,options,t,reload,send}){
  if(!document.querySelector('link[data-copula]')){
    const style=el('link');style.rel='stylesheet';style.dataset.copula='1';
    style.href=new URL('style.css?v=solve1',import.meta.url);document.head.append(style);
  }
  const {task,seed,revision,shifted,offset,force,flip}=options;
  const ids=force?pairSeeds(force):seeds[task];
  const cube=task==='cube',q=s=>panel.querySelector(s),view=q('.viewport');
  const names={cube:t('Cube · turn','魔方转面'),shuffle:t('Cube · solve','魔方复原'),jepa:t('Letters','拼字'),stack:t('Stack · RGB','堆叠 · RGB'),disturb:t('Push','扰动'),
    marker:t('Markers','插笔'),pods:t('Earbud','耳机')};
  if(!options.richard)names.richard=t('Push · 4,897 B','拨回 · 4,897 B');
  const rev={fixed:t('Fixed','固定'),measured:t('Measured','测量'),center:t('Centered','居中')};
  const label=i=>force?'#'+ids[i]:i<500?t('Test ','测试 ')+(i+1):i<1000?'+5 · '+(i-499):cube?t('Dev ','开发 ')+(i-999):t('Prior miss','旧例');
  const header=q('.stage-head');
  q('.bench').classList.add('tabletop','copula');
  header.querySelector(':scope > strong')?.remove();

  function change(fields){
    const url=new URL(location.href);
    for(const [k,v] of Object.entries(fields))v==null?url.searchParams.delete(k):url.searchParams.set(k,String(v));
    url.searchParams.delete('line');
    history.replaceState(null,'',url);reload();
  }
  function select(title,key,choices,selected,action){
    const picker=el('select','table-'+key);
    picker.setAttribute('aria-label',title);picker.title=title;
    if(choices)for(const [value,name] of Object.entries(choices))picker.add(new Option(name,value));
    else{
      const ranges=[['Standard · 500','常规 · 500',0,500],['Extra 5 mm · 500','额外位移 5 毫米 · 500',500,1000]];
      if(cube)ranges.unshift(['Development · 5 mm · 200','开发集 · 5 毫米 · 200',1000,1200]);
      if(task==='pods')ranges.unshift(['Earlier miss · 1','早期失败案例 · 1',1000,1001]);
      for(const [en,zh,start,end] of ranges){
        const group=el('optgroup');
        group.label=t(en,zh);
        for(let i=start;i<end;i++){
          const option=new Option(label(i),ids[i]);
          option.title=String(ids[i]);group.append(option);
        }
        picker.append(group);
      }
      picker.title=t('Seed ','种子 ')+seed;
    }
    picker.value=String(selected);picker.onchange=()=>action(picker.value);
    header.insertBefore(picker,q('.elapsed'));
    return picker;
  }
  select(t('PiPER task','PiPER 任务'),'task',names,task,task=>
    task==='richard'?change({task:'disturb',revision:'richard',layout:'20007',push:2,shift:null,offset:null,seed:null,depth:null,mix:null,pose:null}):
    options.richard&&task!=='shuffle'&&task!=='stack'?change({task,layout:null,push:task==='disturb'?2:null,shift:null,offset:null}):
    change({task,layout:null,revision:null,shift:null,offset:null,push:null,seed:null,depth:null,mix:null,pose:null}));
  if(task==='stack')return stackControls({options,t,q,view,el,button,change,select,send});
  if(options.richard)return richControls({options,t,q,view,el,button,change,select,send});
  if(task==='shuffle')return solveControls({options,t,q,view,el,button,change,select,send});
  const n=ids.indexOf(seed),custom=!!offset||shifted!==planShift(task,n);
  const direction=reverse=>reverse?t('Flip Y','反转 Y'):t('Original','原方向');
  const mode=(scale,rev)=>String(scale)+(rev?'r':'');
  if(task==='disturb'){
    const groups=new Map([['plan',t('Test set','测试集')]]);
    for(const k of [1,2])for(const rev of [false,true])
      groups.set(mode(k,rev),k+'× '+direction(rev));
    const selectMode=select(t('Push test','推力试验'),'force',{},null,push=>{
      const paired=push!=='plan';
      const layout=paired?pairSeeds(Number(push[0]))[force?n:0]:null;
      change({push:paired?push:null,layout,shift:null,offset:null});
    });
    for(const [key,text] of groups)selectMode.add(new Option(text,key));
    selectMode.value=force?mode(force,flip):'plan';
  }
  if(cube)select(t('Cube policy','魔方程序'),'revision',rev,revision,revision=>change({revision}));
  const starts=force?Object.fromEntries(ids.map((v,i)=>[v,label(i)])):null;
  select(t('Start','起点'),'layout',starts,seed,layout=>change({layout,shift:null,offset:null}));
  q('.program-size').textContent=manifest.programs[revision].size.toLocaleString('en-US')+' B';
  const blurb={
    cube:t('Compare all three pickups from the same start. The cube can move. Its stand and target stay fixed.',
      '在相同起点下比较三种抓法。可以移动魔方，支架和目标始终固定。'),
    jepa:t('The policy uses live letter poses, the target word and the first stroke of each letter.',
      '程序读取实时字母位姿、目标单词和每个字母的首笔。'),
    disturb:t('A 110 ms force pushes an active or placed letter. The policy sees its new pose and replans.',
      '水平力持续 110 毫秒，推走当前或已摆好的字母。程序根据新位置重新规划。'),
    marker:t('Two arms take turns lifting the markers. Both caps must touch the cup floor.',
      '双臂依次夹起笔。两支笔的笔帽最终都要接触杯底。'),
    pods:t('The left arm turns one loose earbud upright and seats its stem in the right well. The case remains open.',
      '左臂把一只耳机转正，将耳机柄插进右侧孔位。耳机盒始终打开。')
  };
  if(force)blurb.disturb=t('Flip Y keeps the same start, letter and timing. Only the Y force changes sign. The 1× and 2× groups use different starts.',
    '同组反转 Y 时，开局、字母和时机不变，只改变推力 Y 分量的符号。1 倍和 2 倍两组起点不同。');
  q('.blurb').textContent=(custom?t('Custom start. ','自定起点。'):n>=1000&&!cube?
    t('Earlier miss. Yaw error must be at most 0.06 rad (about 3.438°). ','早期失败案例。偏航误差不得超过 0.06 弧度（约 3.438°）。'):
    n>=1000?t('5 mm development start. ','位移 5 毫米的开发起点。'):
    shifted?t('Extra 5 mm per object. ','每个物体额外移动 5 毫米。'):'')+blurb[task];
  const overlay=el('div','table-actions');
  const info=el('span','table-status');info.hidden=true;
  const finish=button('piper-finish',t('Finish','跑完'),()=>send('finish'));
  finish.title=t('Run to end','运行到结束');finish.setAttribute('aria-label',finish.title);
  const sheet=el('section','table-sheet');
  sheet.hidden=true;
  let returnFocus,frame,full=false,active;
  const close=button('sheet-close',t('Back','返回'),hide);
  const body=el('div');
  sheet.append(close,body);
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hide()}};
  function hide(){
    if(sheet.hidden)return;
    sheet.hidden=true;active=null;returnFocus?.focus({preventScroll:true});
  }
  function open(opener){
    returnFocus=active=opener;sheet.hidden=false;body.replaceChildren();
    sheet.scrollTop=0;close.focus({preventScroll:true});
  }
  const compare=button('table-compare',t('Compare','对比'),()=>{
    open(compare);
    body.textContent=force?t('Running both push directions…','正在分别测试两个推力方向…'):
      t('Running three independent worlds…','正在独立运行三个版本…');
    send('compare');
  });
  const move=button('piper-move',t('Move','移位'),()=>{
    open(move);send('pause');startEditor();
  });
  move.title=t('Change the starting XY offset','改变起始平面位移');
  const overview=button('piper-overview',t('Wide','全景'),()=>{
    full=!full;
    overview.textContent=full?t('Detail','近景'):t('Wide','全景');
    view.dispatchEvent(new CustomEvent('piper-camera',{detail:full?'overview':'detail'}));
  });
  overlay.append(finish);
  if(force)overlay.append(button('piper-impulse',t('Jump to push','跳至施力'),()=>send('checkpoint')));
  if(cube||force)overlay.append(compare);
  if(!force)overlay.append(move);
  overlay.append(overview);

  function startEditor(){
    body.append(el('h3','',t('Move the start','移动初始位置')),el('div','piper-seed',label(n)+' · '+seed));
    const shifts=frame?.shifts||[];
    const xy=offset?.slice()??(shifts.length===1?shifts[0].slice():[0,0]);
    const box=el('div','piper-edit');
    const pad=el('div','piper-pad'),mark=el('span');
    pad.setAttribute('aria-hidden','true');pad.append(mark);
    const input=el('div','piper-input');
    const ranges=['X','Y'].map((name,i)=>{
      const group=el('label'),read=el('output'),range=el('input');
      range.type='range';range.min='-10';range.max='10';range.step='.1';
      range.setAttribute('aria-label',name+' (mm)');
      range.oninput=()=>{xy[i]=Number(range.value);draw()};
      group.append(read,range);input.append(group);
      return {range,read,name};
    });
    function draw(){
      mark.style.left=50+5*xy[0]+'%';mark.style.top=50-5*xy[1]+'%';
      ranges.forEach(({name,range,read},i)=>{
        range.value=String(xy[i]);read.textContent=name+'  '+xy[i].toFixed(2)+' mm';
      });
    }
    function point(e){
      const rect=pad.getBoundingClientRect();
      const snap=a=>Math.max(-10,Math.min(10,Math.round(a*10)/10));
      xy[0]=snap(20*(e.clientX-rect.left)/rect.width-10);
      xy[1]=snap(10-20*(e.clientY-rect.top)/rect.height);
      draw();
    }
    pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);point(e)};
    pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))point(e)};
    draw();box.append(pad,input);
    const actions=el('div','piper-actions');
    actions.append(button('piper-apply',t('Apply','应用'),()=>change({offset:xy.join(','),shift:null})),
      button('',t('No shift','无位移'),()=>change({shift:0,offset:null})),
      button('',t('+5 mm','+5 毫米'),()=>change({shift:5,offset:null})),
      button('',t('Plan','原计划'),()=>change({shift:null,offset:null})));
    body.append(box,actions,el('p','',t('Drag to shift all loose objects equally. +5 mm uses each object’s seeded direction. Fixtures stay fixed. Plan restores the published start.',
      '点击或拖动，让活动物体一起平移。+5 毫米按种子为每个物体选方向。夹具不动。「原计划」恢复作者的起点。')));
  }

  function reason(r){
    // The evaluator combines several tests under one reason. When the
    // rounded measurements guarantee a violation, show that measurement.
    if(r.reason==='earbud not seated'&&r.yaw_error_deg>3.438)
      return t('Yaw error > 0.06 rad','偏航误差大于 0.06 弧度');
    if(r.reason==='face turn or bimanual grip'&&r.max_error_mm>4)
      return t('Error > 4 mm','偏差大于 4 毫米');
    if(r.reason==='right layer not restored'&&r.remaining_deg>1)
      return t('Layer off by ','右层偏离 ')+r.remaining_deg.toFixed(2)+'°';
    return verdict(r,t);
  }

  function comparison(rows){
    if(active!==compare)return;
    if(force){
      body.replaceChildren(el('h3','',t('Same start, opposite Y force','同一起点，反转 Y 方向')),
        el('div','piper-seed','#'+seed+' · '+force+'× · 110 ms'));
      const table=el('table'),head=table.createTHead().insertRow();
      for(const title of [t('Run','运行'),t('Distance','推移'),t('Time','用时'),t('Result','结果')])
        head.append(el('th','',title));
      const tb=table.createTBody();
      for(const row of rows){
        const tr=tb.insertRow(),value=row.push_mm;
        tr.insertCell().append(button('',direction(row.flip)+' ↗',()=>change({push:mode(force,row.flip)})));
        tr.insertCell().textContent=value==null?'—':value.toFixed(1)+' mm';
        tr.insertCell().textContent=row.seconds.toFixed(2)+' s';
        const flag=tr.insertCell();
        flag.className=row.passed?'pass':'miss';
        flag.textContent=row.passed?t('Pass','通过'):reason(row);
      }
      const {push_target,push_index}=rows[0];
      const msg=push_target==='placed'?t('The letter was already in place.','受推字母已经放好。'):
        t('The gripper was approaching the letter.','夹爪正在接近这个字母。');
      body.append(table,el('p','',(push_index==null?'':'JEPA'[push_index]+' · ')+msg+
        t(' Travel is measured 360 ms after the push begins. Select a direction to run it again.',
          '推移量在施力开始 360 毫秒后测得。选择方向可重新运行。')));
      return;
    }
    body.replaceChildren(el('h3','',t('Same cube start','同起点对照')),el('div','piper-seed',label(n)+' · '+seed));
    const table=el('table'),head=table.createTHead().insertRow();
    for(const text of [t('Run','运行'),t('mm','毫米'),t('Turn','转角'),t('Grip','夹持'),t('Result','结果')])head.append(el('th','',text));
    const tb=table.createTBody();
    const mm=x=>x==null?'—':x.toFixed(3);
    for(const r of rows){
      const row=tb.insertRow();
      row.insertCell().append(button('',rev[r.revision]+' ↗',()=>change({revision:r.revision})));
      row.insertCell().textContent=mm(r.max_error_mm);
      row.insertCell().textContent=r.degrees==null?'—':r.degrees.toFixed(2)+'°';
      row.insertCell().textContent=r.dual_steps??'—';
      const flag=row.insertCell();
      flag.className=r.passed?'pass':'miss';flag.textContent=r.passed?t('Pass','通过'):t('Fail','失败');
      flag.title=verdict(r,t);
    }
    body.append(table,el('p','',t('Error < 4 mm. Grip ≥ 540 turn steps with both grippers loaded. A dash marks an early stop.',
      '偏差小于 4 毫米。转动时双爪同时受力至少 540 步。横线表示提前终止。')));
    for(const row of rows)if(!row.passed)
      body.append(el('div','piper-reason',rev[row.revision]+' · '+reason(row)));
  }
  function mount(){view.append(overlay,info,sheet)}
  const phases={ready:'准备',approach:'接近',align:'对齐',grasp:'夹取',center:'居中',turn:'转动',return:'返回',
    recover:'恢复',release:'松开',retract:'撤离',transfer:'移送',place:'放置',lower:'下降',lift:'抬起',done:'静置'};
  function paint(s){
    if(s.copula)frame=s.copula;
    if(s.reset)hide();
    finish.hidden=!!s.done;
    const phase=t(s.phase,phases[s.phase]||s.phase);
    const current=(task==='jepa'||task==='disturb')&&s.item>=0&&s.phase!=='done'?'JEPA'[s.item]+' · ':'';
    const label=s.score?reason(s.score):s.push?t('Push ','外力推 ')+s.push:current+phase;
    info.textContent=(custom?t('Custom · ','自定 · '):'')+label;
    info.classList.toggle('miss',s.score?.passed===false);
    info.classList.toggle('piper-moving',!s.score&&!s.push);
    info.hidden=!label;
  }
  return {mount,paint,comparison,hide};
}
