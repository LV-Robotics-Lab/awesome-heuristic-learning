// Source-accurate bytes and decoded targets for all 20 × 4 or 20 × 6 entries.
function add(parent,tag,name,text){
  const el=document.createElement(tag);
  if(name)el.className=name;
  if(text!=null)el.textContent=text;
  parent.append(el);
  return el;
}
function update(el,text){if(el.textContent!==text)el.textContent=text}

export function inspectWuji(source,body,task,t){
  const [packed,schedule]=Array.from(task.raw.matchAll(/b"([^"]+)"/g),m=>m[1]);
  const width=packed.length/20,zero=width===4?76:58;
  const columns=Array.from({length:width},()=>[]);
  source.replaceChildren('packed = ');
  add(source,'span','str','b"');
  for(let j=0;j<20;j++){
    const group=add(source,'span','str target-group');
    for(let p=0;p<width;p++){
      const k=j*width+p,b=packed.charCodeAt(k);
      const ch=add(group,'span','',packed[k]);
      ch.title='ctrl['+j+'] · '+b+' → '+((b-zero)*.04).toFixed(2)+' rad';
      columns[p].push(ch);
    }
  }
  add(source,'span','str','"');
  const sensor=add(body,'p','legend');
  const bar=add(body,'div','joint');
  const mode=add(bar,'select');
  mode.ariaLabel=t('Table units','表格单位');
  mode.add(new Option(t('Joint angles · rad','目标角 · 弧度'),'angle'));
  mode.add(new Option(t('Decimal bytes','十进制字节'),'byte'));
  const current=add(bar,'code');
  const copy=add(bar,'button','copy-key',t('Copy packed','复制编码'));
  copy.type='button';
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(source.textContent);copy.textContent=t('Copied','已复制')}
    catch{
      const range=document.createRange();range.selectNodeContents(source);
      getSelection().removeAllRanges();getSelection().addRange(range);
      copy.textContent=t('Selected','已选中');
    }
  };
  add(body,'p','legend',t('Rows are joints 0–19. Columns are poses. Orange follows the live column.',
    '行是关节 0 到 19，列是手势。橙色随程序标出当前列。'));
  const grid=add(body,'code','payload');
  grid.tabIndex=0;
  grid.style.cssText='max-height:220px;overflow:auto;white-space:pre;word-break:normal;user-select:text';
  const cells=Array.from({length:20},()=>[]);
  grid.append(' j ');
  for(let p=0;p<width;p++)columns[p].push(add(grid,'span','',String(p).padStart(6)));
  for(let j=0;j<20;j++){
    grid.append('\n'+String(j).padStart(2)+' ');
    for(let p=0;p<width;p++){
      const cell=add(grid,'span');
      columns[p].push(cell);cells[j].push(cell);
    }
  }
  mode.onchange=()=>{
    for(let j=0;j<20;j++)for(let p=0;p<width;p++){
      const b=packed.charCodeAt(width*j+p);
      cells[j][p].textContent=(mode.value==='byte'?String(b):((b-zero)*.04).toFixed(2)).padStart(6);
    }
  };
  mode.onchange();
  if(schedule){
    add(body,'p','legend',t('All 33 timing bytes, reduced modulo 6.','33 个定时字节及其对 6 取余的结果。'));
    add(body,'code','payload',Array.from(schedule,x=>x.charCodeAt(0)).join(' ')+'\n'+Array.from(schedule).join(' '));
  }
  let pose;
  return state=>{
    if(pose!==state.pose){
      if(pose!=null)columns[pose].forEach(c=>c.classList.remove('target-active'));
      pose=state.pose;
      if(pose!=null)columns[pose].forEach(c=>c.classList.add('target-active'));
    }
    update(current,pose==null?'—':t('Pose ','手势 ')+pose);
    let info=t('Seed ','种子 ')+(state.wujiSeed??task.wujiSeed);
    if(state.drop){
      const {wide,mm,yaw}=state.drop;
      info+=' · '+(wide?'2×':'1×')+' · Δxyz ['+mm.map(x=>x.toFixed(3)).join(', ')+'] mm · '+
        t('yaw ','偏航 ')+yaw.toFixed(3)+'°';
    }
    if(state.reading){
      const r=state.reading;
      info+=' · '+(r.tick*.002).toFixed(3)+' s · '+t('delay ','延迟 ')+2*r.delay+' ms · '+
        r.mcp.toFixed(3)+' + ('+r.dip.toFixed(3)+') / 8 = '+r.value.toFixed(6)+(r.jump?' < ':' ≥ ')+'0.211 · '+
        (r.jump?t('Advance by 66 ms','提前 66 毫秒'):t('Keep timing','保持节奏'));
    }
    if(state.faces?.length)info+=' · '+state.faces.join(' → ');
    if(schedule&&state.holds)info+=' · '+t('Holds ','停顿 ')+state.holds.split('|').join(' / ')+' ms';
    update(sensor,info);
  };
}
