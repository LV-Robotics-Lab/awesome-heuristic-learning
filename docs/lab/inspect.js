import {guide} from './guide.js';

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
  const literal=task.raw.match(/\[\*b"([^"]+)"\]/)[1];
  const controls=add(box,'div','joint');
  const picker=add(controls,'select');
  picker.ariaLabel=t('Actuator','控制通道');
  for(let i=0;i<literal.length;i++)picker.add(new Option('ctrl['+i+']',String(i)));
  const source=add(controls,'code'), live=add(controls,'b');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 400 80');
  svg.classList.add('waveform');
  svg.setAttribute('role','img');
  svg.ariaLabel=t('One cycle of the chosen joint command','选定关节的一个控制周期');
  svg.innerHTML='<path class="axis" d="M 4 40 H 396"/><path class="curve"/><circle r="4"/>';
  box.append(svg);
  const marker=svg.querySelector('circle'), curve=svg.querySelector('.curve');
  add(box,'p','legend',t('One cycle takes π/4 s, about 0.785 s. The dot tracks the actual motor command. Change the joint to see its timing.',
    '一个周期是 π/4 秒，约 0.785 秒。圆点表示实际控制指令。切换关节可以比较动作节奏。'));
  const tau=2*Math.PI;
  let last, j, y;
  function draw(){
    j=Number(picker.value);
    const b=literal.charCodeAt(j);
    set(source,'b['+j+'] = '+JSON.stringify(literal[j])+' → '+b);
    const [offset,sine,cosine]=[15n,16n,17n].map(p=>Number(BigInt.asIntN(64,BigInt(b)**p))*3e-20);
    const mean=.5+3*offset;
    const amp=Math.max(1e-9,Math.hypot(sine,cosine));
    y=u=>40-31*(u-mean)/amp;
    curve.setAttribute('d',Array.from({length:161},(_,i)=>{
      const a=i*tau/160;
      return (i?'L':'M')+(4+392*i/160)+' '+y(mean+Math.sin(a)*sine+Math.cos(a)*cosine);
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

function bytes(box,key,line,t){
  const b=BigInt(key[0]);
  const copy=add(box,'button','copy-key',t('Copy key','复制 key'));
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(line);
      copy.textContent=t('Copied','已复制');
    }catch{
      const selection=getSelection(),range=document.createRange();
      range.selectNodeContents(box.parentNode.querySelector('.statement code'));
      selection.removeAllRanges();selection.addRange(range);
      copy.textContent=t('Selected','已选中');
    }
  };
  add(box,'p','legend',t('All '+key.length+' bytes in decimal. Spaces count too.','全部 '+key.length+' 个字节的十进制值，空格也计入。'));
  add(box,'code','payload',Array.from(key).join(' '));
  if(key.length!==64){
    add(box,'p','legend',t('The first weight for digit 0 uses an 11th power.','数字 0 的第一个权重取 11 次幂。'));
    add(box,'code','payload','W[0, 0] = int64('+b+' ** 11) = '+BigInt.asIntN(64,b**11n));
  }
}

function poses(box,task,t) {
  if(task.packed)add(box,'code','payload',"packed = '"+task.packed+"'");
  else add(box,'p','legend',t('Using the decoded table. The original text is unavailable.','正在使用解码表，暂时无法读取原始字符。'));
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

export function annotations(id,task,t,intro,rows) {
  const {title,summary,notes}=guide(id,task.lines,t);
  if(notes.length!==rows.length)throw new Error('Trace and notes differ for '+id);
  intro.replaceChildren();
  add(intro,'h3','',title);
  add(intro,'p','',summary);
  const gauges=[];
  if(id==='pen'){
    if(!task.lines[0].startsWith('a ='))gauges.push(release(intro,t));
    gauges.push(timing(intro,t));
  }
  if(id==='ball')gauges.push(joint(intro,task,t));
  const parts=rows.map((row,i)=>{
    const body=add(row,'div','comment');
    body.id='note-'+id+'-'+i;
    const read=add(body,'code','current');
    add(body,'p','',notes[i]);
    const line=task.lines[i];
    let change;
    if(id==='pen'&&i===0&&!line.startsWith('a =')){
      const box=add(body,'div','inline-input');
      const render=release(box,t);
      change=(s,all)=>{box.hidden=all;if(!all)render(s)};
    }
    if(id==='pen'&&line.includes('packed['))change=poses(body,task,t);
    if(id==='mnist'&&line.startsWith('key ='))bytes(body,task.key,line,t);
    if(id==='tanks'&&i===1){
      add(body,'code','payload','P = [\n'+Array.from({length:20},(_,k)=>'  ['+task.P.slice(2*k,2*k+2).join(', ')+']').join(',\n')+'\n]');
    }
    return {body,read,change};
  });
  return (state,all,selected)=>{
    if(all)gauges.forEach(render=>render(state));
    for(let i=0;i<rows.length;i++){
      const open=all||selected===i;
      const {read,body,change}=parts[i];
      if(body.hidden===open)body.hidden=!open;
      if(open){
        set(read,state.values[i]??t('Not run yet','尚未执行'));
        change?.(state,all);
      }
    }
  };
}
