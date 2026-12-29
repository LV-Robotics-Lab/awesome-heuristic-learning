const layouts={pods:[376298603,4,42],marker:[4,42],cube:[4,42],jepa:[4,42],disturb:[42,4]};
export function tableOptions(params){
  const task=Object.hasOwn(layouts,params.get('task'))?params.get('task'):'pods';
  const seed=layouts[task].includes(+params.get('layout'))?+params.get('layout'):layouts[task][0];
  const revisions=task==='pods'?['first','sample','slide','revised']:task==='cube'?['first','revised']:['revised'];
  const revision=revisions.includes(params.get('revision'))?params.get('revision'):'revised';
  return {task,seed,revision,revisions,variant:['sample','slide'].includes(revision)};
}
export function controls({panel,options,t,reload,send}){
  const {task,seed,revision,revisions,variant}=options;
  const q=s=>panel.querySelector(s);
  const names={pods:t('Earbuds','耳机入盒'),marker:t('Marker','笔入杯'),cube:t('Cube','旋转方块'),
    jepa:t('Letters','拼字'),disturb:t('Two pushes','两次扰动')};
  const rev={first:t('First','首版'),sample:t('12 reads only','只增采样'),slide:t('Slide only','只加侧推'),revised:t('Revised','改版')};
  const root=q('.bench'),header=q('.stage-head');
  root.classList.add('tabletop');
  header.querySelector('strong').remove();
  const change=(field,v)=>{
    const url=new URL(location.href);
    url.searchParams.set(field,v);
    if(field==='task'){url.searchParams.delete('revision');if(!layouts[v].includes(seed))url.searchParams.delete('layout')}
    url.searchParams.delete('line');
    history.replaceState(null,'',url);
    reload();
  };
  function select(name,key,choices,current){
    const el=document.createElement('select');
    el.className='table-'+key;
    el.title=name;el.setAttribute('aria-label',name);
    for(const id of Object.keys(choices))el.add(new Option(choices[id],id));
    el.value=String(current);
    el.onchange=()=>change(key,el.value);
    header.insertBefore(el,q('.elapsed'));
  }
  select(t('Task','任务'),'task',names,task);
  if(revisions.length>1)select(t('Policy','程序版本'),'revision',Object.fromEntries(revisions.map(r=>[r,rev[r]])),revision);
  select(t('Layout seed','布局种子'),'layout',Object.fromEntries(layouts[task].map(n=>[n,t('Seed ','种子 ')+n])),seed);
  q('.program-size').textContent=variant?t('Control','实验对照'):revision==='first'?'4,262 B':'4,796 B';
  const blurb={pods:t('Try layout 376298603. Watch the right earbud as the gripper approaches the lid.','试试布局 376298603。观察夹爪靠近盒盖时，右耳机会发生什么。'),
    cube:t('Two grippers lift a cube and turn just its top layer by 90°.','两个夹爪配合抬起方块，只让顶层转 90°。'),
    marker:t('The gripper rechecks the marker over the cup to correct for slip.','夹爪在杯口再次测量笔的位置，补偿抓取中的滑动。'),
    jepa:t('Arrange the letters in order. Each placement is followed by a fresh scan.','按顺序摆好字母，每放好一个就重新检查一遍。'),
    disturb:t('Two pushes knock letters off course. The controller has to find and fix each mistake.','两次外力会把字母推走。程序必须重新找出偏离目标的字母，再放回去。')};
  const diff=revision==='sample'?t('Control built here. Keep 12 readings and omit the clearance check and slide.','本站对照。保留 12 次采样，去掉距离检测和侧推。'):t('Control built here. Keep the clearance check and slide with six readings.','本站对照。距离检测与侧推保留，每次只采样 6 次。');
  q('.blurb').textContent=variant?diff+t(' Base shows the published revision.','“底本”显示作者的改版。'):blurb[task];
  const overlay=document.createElement('div');
  overlay.className='table-actions';
  const info=document.createElement('span');info.className='table-status';info.hidden=true;
  const finish=document.createElement('button');
  finish.textContent=t('Run to end','运行到底');finish.onclick=()=>send('finish');
  overlay.append(finish);
  const sheet=document.createElement('section');sheet.className='table-sheet';sheet.hidden=true;
  const close=document.createElement('button');close.className='sheet-close';close.textContent=t('Back to scene','返回仿真');
  const compare=document.createElement('button');compare.className='table-compare';compare.textContent=t('Compare','同布局对比');
  const body=document.createElement('div');
  if(revisions.length>1){
    overlay.append(compare);
    sheet.append(close,body);
    compare.onclick=()=>{
      sheet.hidden=false;
      body.textContent=t('Running each policy on this layout…','正在同一布局下逐个运行各个版本…');
      close.focus({preventScroll:true});
      send('compare');
    };
  }
  function hide(){if(!sheet.hidden){sheet.hidden=true;compare.focus({preventScroll:true})}}
  close.onclick=hide;
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hide()}};
  function comparison(data){
    const pods=task==='pods',label=pods?t('Right tip','右尖端'):t('Turn error','转角误差');
    const note=pods?t('The two controls isolate sampling and the clearance routine. Extra readings also change timing. A pass includes both tips, lift height, depth, tilt and lid closure.',
      '两组本站对照分别保留增加采样和距离检测与侧推。额外读数也改变了时间。通过须同时满足两只耳机的抬升高度、尖端偏差、深度、倾斜及盒盖角度。'):
      t('The revision averages two base poses and opens the upper gripper in stages. Scoring also checks the grip and the displacement of the base.',
        '改版平均两次底座位姿，分阶段松开上方夹爪。判分还会检查夹持接触与底座偏移。');
    body.innerHTML='<h3>'+names[task]+' · '+seed+'</h3><table><thead><tr><th>'+t('Run again','重跑')+'</th><th>'+label+'</th><th>'+t('Moves','动作')+'</th><th>'+t('Result','结果')+'</th></tr></thead><tbody></tbody></table><p>'+note+'</p>';
    const tb=body.querySelector('tbody');
    for(const r of data){
      const row=tb.insertRow(),btn=document.createElement('button');
      btn.textContent=rev[r.revision]+' ↗';btn.onclick=()=>change('revision',r.revision);
      row.insertCell().append(btn);
      row.insertCell().textContent=pods?r.metrics.R_tip_mm.toFixed(2)+' mm':r.metrics.turn_error_deg.toFixed(2)+'°';
      row.insertCell().textContent=r.moves;
      const flag=row.insertCell();flag.textContent=r.ok?t('Pass','通过'):t('Fail','失败');flag.className=r.ok?'pass':'miss';
    }
    if(pods&&seed===376298603){
      const p=document.createElement('p');
      p.textContent=t('These are fresh browser runs. Native Python measured 80.82 mm in the 12-read control. The loose earbud can settle in a different spot.','上表来自本次浏览器运行。只增采样时原生 Python 测得 80.82 毫米，未入槽的耳机滑停位置会有差异。');
      body.append(p);
    }
  }
  function mount(){
    q('.viewport').append(overlay,info,sheet);
  }
  function paint(s){
    finish.hidden=!!s.done;
    if(s.reset)sheet.hidden=true;
    const result=s.score;
    info.classList.toggle('miss',result?.ok===false);
    info.textContent=result?result.ok?t('All checks passed','全部通过'):
      result.fail.includes('R_tip_mm')?t('Right earbud missed','右耳机未入槽'):result.fail[0]:
      s.push?t('Push on ','外力推 ')+s.push:s.slides?t('Slide · ','已执行侧推 · ')+s.slides:'';
    info.hidden=!info.textContent;
  }
  return {mount,paint,comparison,hide};
}
