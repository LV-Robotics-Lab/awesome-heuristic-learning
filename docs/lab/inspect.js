import {inspectHand} from './dex-keypoints/inspect.js';
import {inspectWuji} from './wuji/inspect.js';
import {guide} from './guide.js?v=readout';

function add(parent, tag, className, label) {
  const el=document.createElement(tag);
  if(className)el.className=className;
  if(label!=null)el.textContent=label;
  parent.append(el);
  return el;
}
function set(el,value){if(el.textContent!==value)el.textContent=value}

// Show the vector actually used by the controller. Its position components
// are encoded by the evaluator, so do not label these fields as meters.
function release(box,t) {
  const list=add(box,'div','sensors');
  const cells=['x','y','z','nx','ny','nz'].map((axis,i)=>{
    const used=i===2||i===3||i===4;
    const el=add(list,'span',used?'used':'');
    add(el,'small','', 'e['+i+']  '+axis);
    return add(el,'b','','—');
  });
  add(box,'p','legend',t('Highlighted inputs drive the policy. The first row is encoded position, the second is shaft direction.',
    '高亮的三项参与决策。第一排是编码后的位置，第二排是笔轴的方向。'));
  return s=>cells.forEach((el,i)=>set(el,s.observation?.[i].toFixed(5)??'—'));
}

function timing(box,t){
  const headline=add(box,'div','timing');
  const caption=add(headline,'strong');
  const link=add(headline,'a','',t('Compare 48 starts ↗','比较 48 个起点 ↗'));
  link.href='./essay/#phase-sweep';
  const tiles=add(box,'div','cycle');
  const ticks=Array.from({length:48},(_,i)=>add(tiles,'i',i%6===0?'boundary':''));
  let before;
  return s=>{
    const k=s.phaseTick;
    if(k===before)return;
    if(before!=null)ticks[before].classList.remove('chosen');
    if(k!=null)ticks[k].classList.add('chosen');
    set(caption,k==null?t('Waiting for the first command','等待第一条指令'):
      t('Start at tick '+k+' · pose '+(1+Math.floor(k/6)),'从第 '+k+' 拍开始 · 手势 '+(1+Math.floor(k/6))));
    before=k;
  };
}

function joint(box,task,t){
  const newer=task.guide?.revo91;
  if(newer?.fixed)return ()=>{};
  const literal=newer?.literal??task.lines[2].match(/\[\*b"([^"]+)"\]/)[1];
  const controls=add(box,'div','joint');
  const picker=add(controls,'select');
  picker.ariaLabel=t('Actuator','控制通道');
  for(let i=0;i<literal.length;i++)picker.add(new Option('ctrl['+i+']',String(i)));
  picker.value='5';
  const source=add(controls,'code'), live=add(controls,'b');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 400 80');
  svg.classList.add('waveform');
  svg.setAttribute('role','img');
  svg.ariaLabel=t('One cycle of the chosen joint command','选定关节的一个控制周期');
  svg.innerHTML='<path class="axis" d="M 4 40 H 396"/><path class="curve"/><circle r="4"/>';
  box.append(svg);
  const marker=svg.querySelector('circle'), curve=svg.querySelector('.curve');
  if(newer){
    add(box,'p','legend',t('One cycle takes π/8 s, about 0.393 s. The dot tracks the last command written to this channel.',
      '一个周期是 π/8 秒，约 0.393 秒。圆点标出这个通道最近写入的指令。'));
  }else{
    add(box,'p','legend',t('One cycle takes π/4 s, about 0.785 s. The dot tracks the actual motor command. Change the joint to see its timing.',
      '一个周期是 π/4 秒，约 0.785 秒。圆点表示实际控制指令。切换关节可以比较动作节奏。'));
    add(box,'p','legend',literal[5]==='.'?
      t('Channel 5 drives the thumb. Here the period (46) replaces the original comma (44). Original shows Xu’s unmodified source. Switch to the 10 s original for a paired run.',
        '第 5 号通道控制拇指。这里把逗号（44）改成了句点（46）。原始代码保留 Xu 的逗号，切换回 10 秒原脚本可以配对比较。'):
      t('The sixth byte is the thumb’s CMR channel. Try the one-bit change. A comma (44) becomes a period (46), so all three coefficients for this joint change.',
        '第六个字节对应拇指的 CMR 通道。试试改一位，把逗号（44）变成句点（46）。这个关节的三个系数都会改变。'));
  }
  const tau=2*Math.PI;
  let last, j, y;
  function draw(){
    j=Number(picker.value);
    const b=literal.charCodeAt(j);
    set(source,(newer?'x[':'b[')+j+'] = '+JSON.stringify(literal[j])+' → '+b);
    let mean,amp,at;
    if(newer){
      mean=b/80-.4; amp=newer.amplitude;
      at=angle=>mean+amp*Math.sin(b+angle);
    }else{
      const [offset,sine,cosine]=[15n,16n,17n].map(p=>Number(BigInt.asIntN(64,BigInt(b)**p))*3e-20);
      mean=.5+3*offset;
      amp=Math.max(1e-9,Math.hypot(sine,cosine));
      at=angle=>mean+Math.sin(angle)*sine+Math.cos(angle)*cosine;
    }
    y=u=>40-31*(u-mean)/amp;
    curve.setAttribute('d',Array.from({length:161},(_,i)=>{
      const a=i*tau/160;
      return (i?'L':'M')+(4+392*i/160)+' '+y(at(a));
    }).join(' '));
    update(last);
  }
  function update(s){
    last=s;
    const w=s?.wave;
    marker.style.display=w?'':'none';
    set(live,w?w.ctrl[j].toFixed(5):'—');
    if(w){
      marker.setAttribute('cx',4+392*(w.angle%tau)/tau);
      marker.setAttribute('cy',y(w.ctrl[j]));
    }
  }
  picker.onchange=draw;draw();
  return update;
}

function copyCode(box,source,label,t){
  const copy=add(box,'button','copy-key',label);
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(source.textContent);
      copy.textContent=t('Copied','已复制');
    }catch{
      const selection=getSelection(),range=document.createRange();
      range.selectNodeContents(source);
      selection.removeAllRanges();selection.addRange(range);
      copy.textContent=t('Selected','已选中');
    }
  };
  return copy;
}

function bytes(box,key,source,t){
  const b=BigInt(key[0]);
  copyCode(box,source,t('Copy key','复制 key'),t);
  add(box,'p','legend',t('All '+key.length+' bytes in decimal. Spaces count too.','全部 '+key.length+' 个字节的十进制值，空格也计入。'));
  add(box,'code','payload',Array.from(key).join(' '));
  if(!source.textContent.includes('fromhex')){
    add(box,'p','legend',t('The first weight for digit 0 uses an 11th power.','数字 0 的第一个权重取 11 次幂。'));
    add(box,'code','payload','W[0, 0] = int64('+b+' ** 11) = '+BigInt.asIntN(64,b**11n));
  }
}

// Wrap only between joints. The text itself stays byte-for-byte copyable.
function packedTargets(source,box,task,t) {
  source.replaceChildren("packed = ");
  add(source,'span','str',"'");
  const columns=Array.from({length:8},()=>[]);
  for(let j=0;j<22;j++){
    const group=add(source,'span','str target-group');
    for(let p=0;p<8;p++){
      const k=j*8+p,changed=task.original&&task.original[k]!==task.weights[k];
      const item=add(group,'span',changed?'target-edited':'',task.packed[k]);
      if(changed)item.title=t('Joint ','关节 ')+j+' · '+(task.original[k]*.014).toFixed(3)+' → '+(task.weights[k]*.014).toFixed(3)+' rad';
      columns[p].push(item);
    }
  }
  add(source,'span','str',"'");
  const controls=add(box,'div','joint');
  const picker=add(controls,'select');
  picker.ariaLabel=t('Joint index','关节下标');
  for(let j=0;j<22;j++)picker.add(new Option(t('Joint ','关节 ')+j,String(j)));
  const index=add(controls,'code');
  copyCode(controls,source,t('Copy packed','复制 packed'),t);
  const changed=task.original?.some((v,k)=>v!==task.weights[k]);
  if(changed)add(box,'p','legend',t('Orange selects the current pose. Underlines show the 62 angles that changed for the wider pen.','橙色标注当前手势，下划线标注粗笔调整版改过的 62 个目标角。'));
  const angle=add(box,'code','payload');
  let pose;
  function inspect(){
    if(pose==null){
      set(index,t('Waiting for a pose','等待手势'));
      angle.hidden=true;
      return;
    }
    const j=Number(picker.value), k=8*j+pose, ch=task.packed[k];
    angle.hidden=false;
    set(index,"p = "+pose+" · packed["+k+"] = '"+ch+"'");
    set(angle,'(('+ch.charCodeAt(0)+' + 26) % 226 − 127) × 0.014 = '+(task.weights[k]*.014).toFixed(3)+' rad'+
      (changed?t(' · original ',' · 原始值 ')+(task.original[k]*.014).toFixed(3)+' rad':''));
  }
  picker.onchange=inspect;
  inspect();
  return s=>{
    if(pose===s.pose)return;
    if(pose!=null)for(const ch of columns[pose])ch.classList.remove('target-active');
    pose=s.pose;
    if(pose!=null)for(const ch of columns[pose])ch.classList.add('target-active');
    inspect();
  };
}

function poses(box,task,t) {
  const label=add(box,'p','legend');
  const values=add(box,'code','payload');
  let before=-1;
  return s=>{
    const p=s.pose;
    if(before===p)return;
    before=p;
    set(label,p==null?t('Waiting for a pose','等待手势'):t('p = '+p+' · 22 decoded targets in radians','p = '+p+' · 22 个解码后的目标角（弧度）'));
    set(values,p==null?'':Array.from({length:22},(_,j)=>(.014*task.weights[j*8+p]).toFixed(3)).join(' '));
  };
}

function tankMatrix(box,P,t){
  const groups=new Map([
    [0,t('Initial state','初始状态')], [5,t('Sensor output','传感器输出')],
    [7,t('Linear dynamics','线性项')], [11,t('ReLU inputs','ReLU 输入')], [17,t('ReLU outputs','ReLU 输出')]
  ]);
  const lines=['P = array(['];
  for(let i=0;i<20;i++){
    if(groups.has(i))lines.push('    # '+i+' · '+groups.get(i));
    lines.push('    ['+P.slice(i*2,i*2+2).join(', ')+'],');
  }
  const matrix=add(box,'code','payload matrix',lines.concat('])').join('\n'));
  const copy=copyCode(box,matrix,t('Copy P','复制 P'),t);
  box.insertBefore(copy,matrix);
}

function sensorVoltage(box,task){
  const [w0,w1,bias]=task.P.slice(10,13);
  const value=add(box,'code','payload voltage');
  let previous;
  return ()=>{
    const x=task.readoutX;
    value.hidden=!x;
    if(!x||x===previous)return;
    previous=x;
    set(value,'P[5] = ['+w0+', '+w1+']\nP[6, 0] = '+bias+
      '\nx ≈ ['+x.map(v=>v.toFixed(6)).join(', ')+']\n'+
      'y ≈ '+(w0*x[0]).toFixed(6)+' + ('+(w1*x[1]).toFixed(6)+') + '+bias+
      ' ≈ '+(w0*x[0]+w1*x[1]+bias).toFixed(4)+' V');
  };
}

function moveScores(box,task,t){
  const table=add(box,'table','move-scores');
  const title=add(table,'caption');
  const head=add(add(table,'thead'),'tr');
  for(const label of [t('Point','落点'),t('Base','位置'),t('Tactics','战术'),t('Noise','扰动'),t('Weight','权重')]){
    add(head,'th','',label).scope='col';
  }
  const body=add(table,'tbody');
  const result=add(box,'code','move-total');
  const signed=v=>(v>0?'+':'')+v.toFixed(3);
  let previous;
  return ()=>{
    const d=task.decision;
    table.hidden=result.hidden=!d;
    if(d===previous)return;
    previous=d;
    if(!d)return;
    const side=d.side===1?t('Black','黑'):t('White','白');
    set(title,t('Move '+d.move+' · '+side+' · '+d.legal+' legal points',
      '第 '+d.move+' 手 · '+side+'棋 · '+d.legal+' 个合法落点'));
    body.replaceChildren();
    for(const row of d.top){
      const tr=add(body,'tr');
      add(tr,'th','',row.point).scope='row';
      for(const part of [row.base.toFixed(3),signed(row.tactics),signed(row.noise),row.weight])add(tr,'td','',part);
    }
    const best=d.top[0];
    if(d.stop){
      set(result,d.weak?t('Pass · best score below −2.8','停着 · 最佳分低于 −2.8'):t('Pass · already ahead after komi','停着 · 计入贴目后领先'));
      return;
    }
    set(result,best.point+' · v ≈ '+best.score.toFixed(5)+' → '+best.weight);
  };
}

export function annotations(id,task,t,intro,rows) {
  const {title,summary,notes}=task.guide??guide(id,task.lines,t);
  if(notes.length!==rows.length)throw new Error('Trace and notes differ for '+id);
  intro.replaceChildren();
  add(intro,'h3','',title);
  add(intro,'p','',summary);
  const gauges=[],live=[];
  if(id==='kori-load')gauges.push(release(intro,t));
  if(id==='pen'){
    if(!task.lines[0].startsWith('a ='))gauges.push(release(intro,t));
    gauges.push(timing(intro,t));
  }
  if(id==='dex-keypoints')gauges.push(inspectHand(intro,task,t));
  if(id==='ball')gauges.push(joint(intro,task,t));
  if(id==='go')gauges.push(moveScores(intro,task,t));
  const catalog=window.catalog;
  const entry=task.guide?.revo91?'revo91':id;
  const scope=catalog.entries.find(e=>e.id===entry)?.scope;
  if(scope){
    const detail=add(intro,'details','scope-guide');
    add(detail,'summary','',t('Why it’s here','收录依据'));
    const explanation=add(detail,'p','',t(...scope.why)+' ');
    const link=add(explanation,'a','',t('Source ↗','出处 ↗'));
    link.href=scope.source;link.target='_blank';link.rel='noopener noreferrer';
  }
  const parts=rows.map((row,i)=>{
    const body=add(row,'div','comment');
    body.id='note-'+id+'-'+i;
    const read=add(body,'code','current');
    add(body,'p','',notes[i]);
    const line=task.lines[i];
    let change;
    if((id==='pen'||id==='kori-load')&&i===0&&!line.startsWith('a =')){
      const box=add(body,'div','inline-input');
      const render=release(box,t);
      change=(s,all)=>{box.hidden=all;if(!all)render(s)};
    }
    const statement=row.querySelector('.statement code');
    if(id==='backflip'&&line.trimStart().startsWith('packed =')){
      const [prefix,str]=line.split(' = ');
      const value=JSON.parse(str),groups=[];
      statement.replaceChildren(prefix+' = "');
      for(let k=0;k<value.length;k+=3)groups.push(add(statement,'span','str',value.slice(k,k+3)));
      statement.append('"');
      live.push(state=>groups.forEach((g,k)=>g.classList.toggle('target-active',k===state.backflip?.pulse)));
    }
    if(id==='wuji'&&line.startsWith('packed ='))live.push(inspectWuji(statement,body,task,t));
    if((id==='pen'||id==='kori-load')&&line.startsWith('packed ='))live.push(packedTargets(statement,body,task,t));
    if(id==='pen'&&line.startsWith('chars ='))change=poses(body,task,t);
    if(id==='ink396'&&line.startsWith('key =')){
      statement.replaceChildren('key = b"');
      for(let c=0;c<10;c++){
        const part=add(statement,'span','str',task.key.slice(9*c,9*c+9));
        part.title=t('Digit ','数字 ')+c+' · key['+9*c+':'+(9*c+9)+']';
        if(task.digit===c)part.classList.add('target-active');
      }
      statement.append('"');
      copyCode(body,statement,t('Copy key','复制 key'),t);
      const codes=Array.from(task.key.slice(9*task.digit,9*task.digit+9),s=>s.charCodeAt(0));
      add(body,'code','payload',codes.join(' '));
    }
    if(id==='mnist'&&line.startsWith('key ='))bytes(body,task.key,statement,t);
    if(id==='mnist'&&line.startsWith('W = split_bits')){
      add(body,'p','legend',t('Left to right, each bit selects one feature starting at f[0].','从左到右，每一位对应一个特征，从 f[0] 开始。'));
      task.bitRows.forEach((row,d)=>add(body,'code','payload',d+'  '+row.join('')));
    }
    if(id==='tanks'&&line.startsWith('weights ='))copyCode(body,statement,t('Copy weights','复制 weights'),t);
    if(id==='tanks'&&line.startsWith('P ='))tankMatrix(body,task.P,t);
    if(id==='tanks'&&line.trimStart().startsWith('y ='))change=sensorVoltage(body,task);
    if(id==='go'&&line.startsWith('n =')){
      const box=add(body,'div');
      const render=moveScores(box,task,t);
      change=(_,all)=>{box.hidden=all;if(!all)render()};
    }
    return {body,read,change};
  });
  return (state,all,selected,visit)=>{
    for(const render of live)render(state);
    if(all)gauges.forEach(render=>render(state));
    for(let i=0;i<rows.length;i++){
      const open=all||selected===i;
      const {read,body,change}=parts[i];
      if(body.hidden===open)body.hidden=!open;
      if(open){
        const v=state.trace?.visited[i],prior=v&&v!==state.trace.seq;
        const prefix=prior?t('Last run #','上次执行 #')+v+' · ':'';
        set(read,prefix+(visit?.line===i?visit.value:state.values[i]??t('Not run yet','尚未执行')));
        change?.(state,all);
      }
    }
  };
}
