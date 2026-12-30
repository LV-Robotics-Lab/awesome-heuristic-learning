import {layouts as sets} from './layouts.js?v=layouts';
import {edition} from './layout.js?v=layouts';

const layouts={pods:[376298603,4,42],marker:[4,42],cube:[4,42],jepa:[4,42],disturb:[42,4]};
export function tableOptions(params){
  const task=Object.hasOwn(layouts,params.get('task'))?params.get('task'):'pods';
  const requested=Number(params.get('layout'));
  const seed=layouts[task].includes(requested)||edition(task,requested)?requested:
    task==='disturb'?sets.seeds.pair[0]:layouts[task][0];
  const set=edition(task,seed)?.set;
  const revisions=set==='pair'?['feedback','clean','replay']:
    !set&&['pods','cube'].includes(task)?['first','revised']:['revised'];
  const revision=revisions.includes(params.get('revision'))?params.get('revision'):set==='pair'?'feedback':'revised';
  return {task,seed,revision,revisions,set};
}
export function controls({panel,options,t,reload,send}){
  const {task,seed,revision,revisions,set}=options;
  const pair=set==='pair';
  const q=s=>panel.querySelector(s);
  const names={pods:t('Earbuds','耳机入盒'),marker:t('Marker','笔入杯'),cube:t('Cube','旋转方块'),
    jepa:t('Letters','拼字'),disturb:t('Two pushes','两次扰动')};
  const rev={first:t('First','首版'),revised:t('Revised','改版'),feedback:t('A · Feedback','A · 反馈'),clean:t('B · No push','B · 无扰动'),replay:t('C · Replay','C · 回放')};
  const root=q('.bench'),header=q('.stage-head');
  root.classList.add('tabletop');
  header.querySelector('strong').remove();
  const change=(field,v)=>{
    const url=new URL(location.href);
    url.searchParams.set(field,v);
    if(field==='task'){
      url.searchParams.delete('revision');
      if(!edition(v,seed)&&(v==='disturb'||!layouts[v].includes(seed)))url.searchParams.delete('layout');
    }
    if(field==='layout'&&edition(task,+v)?.set!==set)url.searchParams.delete('revision');
    url.searchParams.delete('line');
    history.replaceState(null,'',url);
    reload();
  };
  function select(name,key,choices,current){
    const el=document.createElement('select');
    el.className='table-'+key;
    el.title=name;el.setAttribute('aria-label',name);
    if(key==='layout'){
      const section=(name,ids,prefix)=>{
        if(!ids.length)return;
        const opt=document.createElement('optgroup');opt.label=name;
        for(const n of ids)opt.append(new Option(prefix+n,n));
        el.append(opt);
      };
      if(task==='disturb')section(t('Feedback vs replay · 24 layouts','反馈与回放对照 · 24 个布局'),sets.seeds.pair,'');
      section(t('Examples · layout seed','示例 · 布局种子'),layouts[task],'');
      const misses=task==='cube'?[2187275887,2065993757]:[];
      section(t('Published failures · 3× noise','作者报告的失败 · 3 倍噪声'),misses,'3× ');
      section(t('Stress test · 3× noise','压力测试 · 3 倍噪声'),sets.seeds.stress.filter(n=>!misses.includes(n)),'3× ');
      section(t('Pose test · 1× noise','位姿测试 · 标准噪声'),sets.seeds.test,'1× ');
    }else for(const id of Object.keys(choices))el.add(new Option(choices[id],id));
    el.value=String(current);
    el.onchange=()=>change(key,el.value);
    header.insertBefore(el,q('.elapsed'));
  }
  select(t('Task','任务'),'task',names,task);
  if(revisions.length>1)select(pair?t('Experiment condition','对照条件'):t('Policy','程序版本'),'revision',Object.fromEntries(revisions.map(r=>[r,rev[r]])),revision);
  select(t('Layout seed','布局种子'),'layout',null,seed);
  q('.program-size').textContent=revision==='replay'?t('Command replay','指令回放'):revision==='first'?'4,262 B':'4,796 B';
  const blurb={pods:t('Try layout 376298603. Watch the right earbud as the gripper approaches the lid.','试试布局 376298603。观察夹爪靠近盒盖时，右耳机会发生什么。'),
    cube:t('Two grippers lift a cube and turn just its top layer by 90°.','两个夹爪配合抬起方块，只让顶层转 90°。'),
    marker:t('The gripper rechecks the marker over the cup to correct for slip.','夹爪在杯口再次测量笔的位置，补偿抓取中的滑动。'),
    jepa:t('Arrange the letters in order. Each placement is followed by a fresh scan.','按顺序摆好字母，每放好一个就重新检查一遍。'),
    disturb:t('Two pushes knock letters off course. The controller has to find and fix each mistake.','两次外力会把字母推走。程序必须重新找出偏离目标的字母，再放回去。')};
  const experiment=pair?t('A uses feedback. B records commands without pushes. C runs B’s commands with both pushes from A. Click Compare to run all three here.','A 组受扰后继续观测。B 组关闭推力并记录动作。C 组恢复 A 的两次推力，照着 B 的指令执行。点击「同布局对比」可重跑三组。'):
    set==='stress'?t('Stress test · Both sensor noise and bias are tripled. ','压力测试 · 噪声和偏差均放大三倍。')+blurb[task]:
    set==='test'?t('Pose test · Standard noise. ','位姿测试 · 标准噪声。')+blurb[task]:blurb[task];
  q('.blurb').textContent=experiment;
  if(pair)q('.table-layout').title=t('Paired layout ','对照布局 ')+seed;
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
    const pods=task==='pods',label=pair?t('Max gap','最大偏差'):pods?t('Right tip','右尖端'):t('Turn error','转角误差');
    const note=pair?t('A reads the displaced letters. B uses the same layout without pushes. C reuses B’s commands at the same times while A’s pushes act on the letters. The gap must be at most 4 mm.','A 组读取被推走的字母。B 组使用同一布局，关闭推力。C 组按 B 的时刻执行 B 的指令，恢复 A 的两次推力。最终位置误差须在 4 毫米内。'):pods?t('The revised program takes 12 readings and nudges a nearby earbud away from the case. Both versions must lift each earbud, align its tip and close the lid.',
      '改版每次采样 12 次，耳机离盒子太近时会先把它推开。两个版本都要把两只耳机抬起、对准并插入槽位，最后合上盒盖。'):
      t('The revision averages two base poses and opens the upper gripper in stages. Scoring also checks the grip and the displacement of the base.',
        '改版平均两次底座位姿，分阶段松开上方夹爪。判分还会检查夹持接触与底座偏移。');
    body.innerHTML='<h3>'+names[task]+' · '+seed+'</h3><table><thead><tr><th>'+t('Run again','重跑')+'</th><th>'+label+'</th><th>'+t('Moves','动作')+'</th><th>'+t('Result','结果')+'</th></tr></thead><tbody></tbody></table><p>'+note+'</p>';
    const tb=body.querySelector('tbody');
    for(const r of data){
      const row=tb.insertRow(),btn=document.createElement('button');
      btn.textContent=rev[r.revision]+' ↗';btn.onclick=()=>change('revision',r.revision);
      row.insertCell().append(btn);
      row.insertCell().textContent=pair?r.metrics.xy_mm.toFixed(2)+' mm':pods?r.metrics.R_tip_mm.toFixed(2)+' mm':r.metrics.turn_error_deg.toFixed(2)+'°';
      row.insertCell().textContent=r.moves;
      const flag=row.insertCell();flag.textContent=r.ok?t('Pass','通过'):t('Fail','失败');flag.className=r.ok?'pass':'miss';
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
      result.fail.includes('turn_error_deg')?t('Turn error ','转角误差 ')+result.metrics.turn_error_deg.toFixed(2)+'° > 3°':
      result.fail.includes('xy_mm')?t('Gap ','偏差 ')+result.metrics.xy_mm.toFixed(1)+' mm > 4 mm':
      result.fail.includes('R_tip_mm')?t('Right earbud missed','右耳机未入槽'):result.fail[0]:
      s.push?t('Push on ','外力推 ')+s.push:s.pushed?t('Pushed ','已推移 ')+s.pushed:
      s.slides?t('Slide target · ','侧推对象 · ')+s.slides:'';
    info.hidden=!info.textContent;
  }
  return {mount,paint,comparison,hide};
}
