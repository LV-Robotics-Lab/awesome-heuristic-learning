export const commit='83185b52689bfb80c1d2c90032ad96faea07c86b';
export const upstream='https://github.com/kaku-san/g1-photoreal-bench/';
const n=(v,d=2)=>Number.isFinite(v)?Number(v).toFixed(d):'—';
function add(p,tag,cls='',text=''){
  const a=document.createElement(tag);
  if(cls)a.className=cls;
  if(text!=='')a.textContent=text;
  p.append(a);return a
}
function pick(d){
  // Focus only a line reached on this boundary, never an anticipated phase.
  const goals=d.stop===336?[
    d.final&&['run',219,220,221,222],
    d.frame===0&&['controller',27,24,21],
    d.gap&&['run',136],
    d.released&&d.phase==='Place'&&['run',138],
    d.phase==='Clear'&&['Plan.target',157,156],
    d.phase==='Place'&&['Plan.target',152,154,147],
    d.phase==='Carry'&&['Plan.target',141,139,136],
    d.phase==='Lift'&&['IK.solve',49,48,46],
    d.phase==='Grip'&&['Plan.target',113,129,128,116],
    d.phase==='Align'&&['Plan.target',111,106,95],
    ['Plan.target',131,132,97,95]
  ]:[
    d.final&&['audit_trial',130,123,134],
    d.mode==='load_grip'&&d.delta>0&&['LoadGrip.act',51],
    d.measured!=null&&['Transfer.act',199,200,191,195],
    d.phase==='Align'&&['Transfer.act',185,183,182],
    d.phase==='Reach'&&['Transfer.targets',148,150,155,114],
    ['Balance.sense',92,93],['Transfer.act',197,199,200]
  ];
  for(const g of goals){
    if(!g)continue;
    for(const line of g.slice(1)){
      const i=d.trace.findLastIndex(c=>c.fn===g[0]&&c.lines.includes(line));
      if(i>=0)return [i,line];
    }
  }
  const i=d.trace.findLastIndex(c=>c.lines.length);
  return i<0?[0,0]:[i,d.trace[i].lines.at(-1)];
}

function message(d,t){
  if(d.stop===336){
    if(d.frame===0)return t('Extra wrist descent ','额外下探 ')+n(d.seat,0)+' mm   ·   '+t('28 free beads','28 颗自由小球');
    if(d.final)return t('Stable landing','落稳')+' '+(d.final.clean?'✓':'×')+'   ·   '+
      t('Early loss','提前失去支撑')+' '+(d.early?t('yes','有'):t('no','无'))+'   ·   '+
      t('Retouch','再触碰')+' '+(d.retouch?t('yes','有'):t('no','无'));
    if(d.gap)return t('No hand or table contact at this sample','这一拍手和目标台都未接触杯子');
    if(d.phase==='Place'||d.phase==='Clear')return t('Wrist descent ','腕部加深 ')+n(d.seat,0)+' mm   ·   '+
      t('Wrist target z ','腕部目标高度 ')+n(d.goal[2]*1000,1)+' mm   ·   '+t('Spilled ','洒出 ')+d.spills;
    if(d.phase==='Carry')return t('Wrist travel ','腕部平移 ')+n(d.motion)+' mm   ·   '+t('Release threshold 3.38 mm','启动放置阈值 3.38 mm');
    return t('Relative motion ','相对位移 ')+n(d.rel)+' mm   ·   '+t('Close threshold 5.36 mm','闭合阈值 5.36 mm')+'   ·   '+t('Waited ','等待 ')+d.delay+t(' ticks',' 拍')
  }
  if(d.final)return t('Standing','站稳')+' '+(d.final.standing?'✓':'×')+'  ·  '+t('On shelf','已入架')+' '+(d.final.shelf?'✓':'×')+
      '  ·  '+t('Opposed lift ticks ','双侧抬起 ')+d.opposed+' / 300';
  return t('Previous load ','上拍载荷 ')+n(d.previous[0]+d.previous[1])+' N   ·   Δ '+n(d.delta)+' N   ·   '+
      t('Squeeze ','夹持指令 ')+n(d.normal)+' N'
}
function notes(t,cup){
  return cup?[
    ['policy.py',95,t('1 · Track the moving cup','1 · 跟着杯子移动'),
      t('The program reads simulated cup and wrist positions. Even seeds move the platform. Odd seeds keep it still. Seven readings estimate relative travel. The closing condition can delay the fingers by up to nine ticks.',
        '程序读取仿真杯子和手腕的位置。偶数种子的底座移动，奇数种子静止。最近七次位置用于估算相对位移，手指最多延迟九拍闭合。')],
    ['skills.json',20,t('2 · What came from demonstrations','2 · 示范提供的先验'),
      t('This task uses ten interpolation values and two movement thresholds from the coffee profile. It was fitted from 134 public mug demonstrations. The other 167 bottle demonstrations are for a different object. No camera or neural network runs here.',
        '本任务使用咖啡杯配置中的十个插值和两个位移阈值，来自 134 条公开杯子示范。另 167 条瓶子示范属于另一物体。运行时没有相机或神经网络。')],
    ['heuristic_fit.py',26,t('3 · What changed after failure','3 · 从掉杯里学到了什么'),
      t('Astra 6.3 inspected eight starts. The largest last-contact height was 9.257 mm. Rounding up and adding 2 mm produced 12 mm of extra wrist descent. It then removed that margin to limit impact. Only 0 and 10 mm were tested on the four new starts.',
        'Astra 6.3 分析八个开局，手指最后接触时的最大杯底间隙为 9.257 毫米。向上取整再加 2 毫米，得到 12 毫米的额外下探。为减小冲击又去掉了这 2 毫米。四个新位置只测原版与 10 毫米版。')],
    ['policy.py',152,t('4 · Lower, then open','4 · 先放低再张手'),
      t('The new term lowers only the wrist target. Inverse kinematics drives real motor targets. There is no weld. Contact determines whether the cup remains supported. The 28 free beads model spills, with no fluid simulation.',
        '新增项只降低手腕目标。逆运动学求出各电机的位置指令。杯子没有与手绑定，能否保持支撑取决于接触。28 颗自由小球近似溢洒，未模拟流体。')],
    ['core/v1_record.py',135,t('5 · Release check','5 · 松手验收'),
      t('Every 60 Hz sample follows ten 600 Hz substeps after initialization. A clean landing can still fail if support vanishes before release or the hand touches again. Peak table load uses sampled normal forces and may miss higher substep values.',
        '初始化之后每十个 600 Hz 物理步采样一次。即使直立落稳，若松手前已失去支撑或之后又碰杯，也会失败。台面峰值只统计 60 Hz 采样法向力，子步可能出现更大值。')]
  ]:[
    ['worlds/warehouse/physics.py',173,t('1 · A different controller','1 · 另一套控制器'),
      t('G1 now balances on its feet. The controller reconstructs the robot from 50 position coordinates, 49 velocities and two wrist force vectors. It gets neither box dimensions nor mass nor camera images. The audit can see the entire scene.',
        '这次 G1 要自己站稳。控制器根据 50 个位置分量、49 个速度分量和两只手腕的测力向量重建机器人。箱子尺寸、重量和相机图像均不输入策略。判定器可读完整场景。')],
    ['worlds/warehouse/physics.py',181,t('2 · Estimate the wrist span','2 · 估计双腕间距'),
      t('From tick 660 through 839, both filtered palm pressures must exceed 1.8 N. The first qualifying half-distance fixes the subsequent grasp width. Hand targets refresh at 120 Hz.',
        '在第 660 到 839 拍，双掌滤波压力都超过 1.8 N 时，取首次触发时双腕间距的一半来控制后续夹持宽度。手腕目标以 120 Hz 更新。')],
    ['scripts/warehouse_discovery.py',51,t('3 · Add squeeze from load','3 · 根据负载追加夹力'),
      t('The baseline already regulates pressure. The revision uses the previous filtered wrist loads after subtracting hand weight. For each newton above 6 N it adds 0.35 N, at most 6 N per side. The existing squeeze envelope still gates the command.',
        '原版已经调节压力。改版读上拍扣除手重后的滤波腕部载荷，总和每超过 6 N 一牛顿，每侧就增加 0.35 N，上限 6 N。最后仍要乘原本的抓握系数。')],
    ['worlds/warehouse/audit.py',60,t('4 · One missed step counts','4 · 哪怕一拍也算失去支撑'),
      t('If the combined deck and shelf normal load drops below 0.1 N, each opposing hand must provide at least 0.1 N. An unsupported step at 600 Hz fails the run. Wrist signals and measured carton contact forces are different quantities.',
        '车台和货架合计法向力低于 0.1 N 时，两侧手掌各需至少 0.1 N 相向支撑。600 Hz 下只缺一拍就失败。腕部信号和箱子接触力是两个量。')],
    ['worlds/warehouse/audit.py',123,t('5 · Full audit','5 · 全部判定条件'),
      t('The offline rule followed diagnostics on starts 100–109. Keep the six pilot pairs separate from the twenty repeat pairs. The judge also checks floors, balance, torque limits, opposing lift, trolley tilt and stable release on the shelf.',
        '这条离线规则来自对 100–109 开局的诊断，六组试验与二十组追加复测分开统计。验收还要检查双脚着地、平衡、力矩上限、双掌抬起时长、推车倾角和入架松手。')]
  ]
}

export function inspect(panel,t,pause){
  const $=s=>panel.querySelector(s),root=$('.listing'),scroll=$('.scrollcode');
  const raw=$('.rv-raw'),sheet=$('.rv-raw pre'),files=$('.rv-rawbar select'),at=$('.rv-location');
  const guide=$('.rv-guide'),tabs=[...panel.querySelectorAll('[data-version]')];
  const header=add(root,'div','gw-tracehead'),menu=add(header,'select','gw-calls');
  const list=add(header,'button','gw-list',t('All calls','全部调用'));
  menu.setAttribute('aria-label',t('Actual call on this tick','本拍实际调用'));
  const tree=add(root,'div','gw-tree'),crumb=add(root,'div','gw-crumb');
  const info=add(root,'p','gw-input'),focus=add(root,'div','gw-focus');
  const code=add(root,'div','gw-code'),buttons=add(root,'div','gw-line-tools');
  const back=add(buttons,'button','','‹ '+t('Line','上一行')),lineno=add(buttons,'output');
  const next=add(buttons,'button','',t('Line','下一行')+' ›');
  const lookup=add(buttons,'button','',t('Source ↗','源码 ↗'));
  const params=add(root,'div','gw-values');
  add(root,'p','gw-inspect-note',t('Executed Python lines in this call, in first-visit order. Repeated visits fold together. Select a line to inspect the full branch. Step advances the actual controller.',
    '按本次调用中首次执行的顺序列出 Python 代码行，重复经过的行折叠。点行号查看完整分支。单步会推进真实控制器。'));
  let source={},parts={},frame=null,index=0,line=0,open=false,tab='',rawAt='',prevCup,drive='';
  const current=()=>frame?.data.trace[index];
  function rawFile(name,no){
    if(!source[name])return;
    const changed=rawAt!==name;
    if(changed){
      rawAt=name;files.value=name;
      sheet.replaceChildren();
      for(const [j,s] of parts[name].entries()){
        const row=add(sheet,'span','rv-srcrow');row.dataset.line=j+1;
        add(row,'i','',j+1);add(row,'code','',s||' ');
      }
    }
    $('.rv-rawbar a').href=upstream+'blob/'+commit+'/'+name+(no?'#L'+no:'');
    for(const el of sheet.querySelectorAll('.rv-hot'))el.classList.remove('rv-hot');
    const el=no&&sheet.children[no-1];
    if(el){
      el.classList.add('rv-hot');
      scroll.scrollTop+=el.getBoundingClientRect().top-scroll.getBoundingClientRect().top-scroll.clientHeight*.32
    }else scroll.scrollTop=0
  }
  function guideText(cup){
    if(prevCup===cup)return;
    prevCup=cup;guide.replaceChildren();
    for(const [key,row,title,text] of notes(t,cup)){
      const s=add(guide,'section');
      add(s,'h4','',title);add(s,'p','',text);
      const a=add(s,'button','gw-link',key+' · '+row+' ↗');
      a.onclick=()=>{pause();set('raw',key,row)}
    }
  }
  function set(name,file,no){
    if(!['guide','trace','raw'].includes(name))name='trace';
    tab=name;scroll.scrollTop=0;
    $('.bench').dataset.mode=tab;
    root.hidden=tab!=='trace';guide.hidden=tab!=='guide';raw.hidden=tab!=='raw';
    for(const e of tabs){
      const on=e.dataset.version===name;
      e.classList.toggle('active',on);e.classList.toggle('on',on);
      e.setAttribute('aria-pressed',String(on));
    }
    if(name==='raw')rawFile(file||current()?.file||'heuristic.py',no??line);
    if(name==='trace'&&frame)render()
  }
  function chain(i){
    const out=[];
    for(let c=i;c>=0;c=frame.data.trace[c].parent)out.unshift(c);
    return out
  }
  function select(i,l){
    pause();index=i;
    line=l||current()?.lines[0]||current()?.start;
    open=false;render();scroll.scrollTop=0
  }
  function refresh(){
    const a=current();
    if(!a)return;
    const pos=a.lines.indexOf(line),lines=a.lines;
    back.disabled=pos<=0;next.disabled=pos<0||pos>=lines.length-1;
    lineno.textContent=(pos+1)+' / '+lines.length;
    at.textContent=a.file.split('/').at(-1)+' · '+line;
    at.title=a.file+'#L'+line;
    const k=frame.data;
    $('.watch span').textContent=k.final?t('Judge','判定'):t('Target','电机目标');
    $('.watch output').textContent=k.final?
      (k.final.verified?t('Verified','通过'):t('Failed','未通过'))+' · '+t('Gaps ','断开 ')+k.gaps:
      drive;
    $('.watch output').title=$('.watch output').textContent;
  }
  function excerpt(){
    const a=current();
    code.replaceChildren();
    const pos=Math.max(0,a.lines.indexOf(line)),head=Math.min(Math.max(0,a.lines.length-5),Math.max(0,pos-2));
    for(const no of a.lines.slice(head,head+5)){
      const el=add(code,'button','gw-src'+(line===no?' hot':''));
      const text=parts[a.file]?.[no-1]?.trim()||'';
      el.dataset.line=no;el.title=a.file+' · '+no+'  '+text;
      add(el,'i','',no);add(el,'code','',text);
      el.onclick=()=>{pause();line=no;excerpt();set('raw',a.file,no)}
    }
    refresh()
  }
  function render(){
    const d=frame.data,a=current();
    if(!a)return;
    refresh();if(tab!=='trace')return;
    menu.replaceChildren();tree.replaceChildren();
    let j=0;
    for(const c of d.trace){
      const depth=chain(j).length-1,id=j++;
      const text=(id+1)+'   '+'　'.repeat(Math.min(depth,5))+(depth?'↳ ':'')+c.fn;
      const option=new Option(text,id);
      option.disabled=!c.lines.length;menu.add(option);
      if(open){
        const row=add(tree,'button',id===index?'active':'',text+'   · '+c.lines.length);
        row.disabled=option.disabled;row.title=c.args||c.file;
        row.onclick=()=>select(id);
      }
    }
    tree.hidden=!open;menu.value=index;list.setAttribute('aria-expanded',String(open));
    list.textContent=open?t('Close','收起'):t('Calls ','调用 ')+d.trace.length;
    crumb.replaceChildren();
    for(const i of chain(index)){
      if(crumb.childNodes.length)add(crumb,'span','','›');
      const b=add(crumb,'button','',d.trace[i].fn);
      b.disabled=!d.trace[i].lines.length;
      b.onclick=()=>select(i)
    }
    info.textContent=message(d,t);
    focus.textContent=a.args||a.file;focus.title=focus.textContent;
    excerpt();
    params.replaceChildren();
    const part=(name,value)=>{
      const row=add(params,'div');
      add(row,'b','',name);add(row,'code','',value)
    };
    if(a.fn==='LoadGrip.act')part('self.extra',n(d.delta,4)+' N');
    if(a.out)part('→',a.out);
    for(const [name,value] of a.values||[])part(name==='delta'&&a.fn==='LoadGrip.act'?t('Input Δ','传入 Δ'):name,value);
    if(!params.childElementCount)part(t('Tick','拍'),d.frame);
  }
  const jump=by=>{
    const a=current();
    if(a){pause();line=a.lines[a.lines.indexOf(line)+by]??line;excerpt()}
  };
  back.onclick=()=>jump(-1);next.onclick=()=>jump(1);
  at.onclick=lookup.onclick=()=>{pause();set('raw',current()?.file,line)};
  list.onclick=()=>{pause();open=!open;render();scroll.scrollTop=0};
  menu.onchange=()=>select(Number(menu.value));
  files.onchange=()=>{pause();rawFile(files.value)};
  for(const b of tabs)b.onclick=()=>{if(b.dataset.version==='raw')pause();set(b.dataset.version)};
  function ready(src){
    source=src;parts=Object.fromEntries(Object.entries(source).map(([name,s])=>[name,s.split(/\r?\n/)]));
    for(const key of Object.keys(source).sort())files.add(new Option(key,key));
    if(tab==='raw')rawFile('heuristic.py')
  }
  function paint(sample,motor){
    const changed=frame!==sample;
    frame=sample;drive=motor;
    if(changed){
      [index,line]=pick(frame.data);open=false;
      guideText(frame.data.stop===336);
    }
    render();
  }
  set(new URL(location.href).searchParams.get('view'));
  return {ready,paint,set}
}
