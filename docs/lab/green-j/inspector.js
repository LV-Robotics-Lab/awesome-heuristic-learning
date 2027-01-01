const letters='JEPA',ink=['#77b3ff','#7fe5a1','#ff8c7b','#ffdf64'];
function el(tag,name,text){
  const node=document.createElement(tag);
  if(name)node.className='gj-'+name;
  if(text!=null)node.textContent=text;
  return node;
}

export function inspector(panel,t,{paint,revision},sensor){
  const highlights=globalThis.CSS?.highlights;
  const clearBranch=()=>highlights?.delete('gj-source-branch');
  clearBranch();
  function sourceLine(n,text){
    // A link is offered only when the actual interpreter visit is still
    // in this worker packet. The real suspension keeps its orange mark.
    if(!record.paired.visits.includes(n))return el('small',null,text);
    const link=el('button','branch','L'+n+' · '+text+' ↗');
    link.type='button';link.dataset.line=String(n);link.title=t('Inspect this executed line','查看此次执行过的源码行');
    link.onclick=()=>{
      if(!record.paired.visits.includes(n))return;
      panel.querySelector('[data-version="raw"]').click();
      const node=panel.querySelector('.compact').firstChild,scroll=panel.querySelector('.scrollcode');
      if(!node||node.nodeType!==Node.TEXT_NODE)return;
      const lines=node.data.split('\n'),offset=lines.slice(0,n-1).reduce((m,line)=>m+line.length+1,0);
      const range=document.createRange();
      range.setStart(node,offset);range.setEnd(node,offset+lines[n-1].length);
      if(highlights&&globalThis.Highlight){
        const branch=new Highlight(range);branch.priority=2;
        highlights.set('gj-source-branch',branch);
      }
      // Switching tabs also restores the paused interpreter line. Reveal the
      // selected calculation after that layout pass, only while still paused here.
      const selected=record;
      function show(){
        if(record===selected&&node.isConnected&&!node.parentElement.hidden)
          scroll.scrollTop+=range.getBoundingClientRect().top-scroll.getBoundingClientRect().top-scroll.clientHeight*.24;
      }
      show();
      requestAnimationFrame(()=>requestAnimationFrame(show));
    };
    return link;
  }
  const camera={head:t('Head','头部'),wrist0:t('Left','左腕'),wrist1:t('Right','右腕')};
  const names=t(['blue','green','red','yellow'],['蓝','绿','红','黄']);
  const root=el('div','inspect'),top=el('button','badge'),colors=el('span','colors');
  top.type='button';top.setAttribute('aria-expanded','false');
  top.title=t('Inspect the masks and joint targets','查看掩码和关节目标');
  for(const [i,id] of Array.from(paint).entries()){
    const k=letters.indexOf(id),chip=el('b',null,letters[i]);
    chip.style.color=ink[k];chip.title=letters[i]+' · '+names[k];colors.append(chip);
  }
  colors.title=t('Physical paint · ','实物颜色 · ')+Array.from(paint,(id,i)=>letters[i]+' '+names[letters.indexOf(id)]).join(' · ');
  colors.setAttribute('aria-label',colors.title);
  const result=el('strong'),more=el('span','more',t('Inspect +','检查 +'));
  top.append(colors,result,more);
  const details=el('div','details'),maskRow=el('div','masks'),lead=el('div','lead');
  const maskButtons=[],clear=el('button','rgb','RGB'),status=el('div','status');
  const explanation=el('p','explain'),costs=el('div','costs'),ctrl=el('div','ctrl');
  const fields=el('div','fields'),tabs=el('div','tabs'),vision=el('button','vision',t('Camera','相机')),
    joints=el('button','joints','d.ctrl · 14');
  vision.type=joints.type='button';
  tabs.append(vision,joints);
  fields.append(lead,maskRow,status,costs,explanation);
  details.append(tabs,fields,ctrl);
  root.append(top,details);
  let rgb=null,mask=null,label='',current=-1,last=null,record=null,seen=0;
  function updateImage(){
    clear.setAttribute('aria-pressed',String(current===-1));
    for(let k=0;k<4;k++)maskButtons[k].setAttribute('aria-pressed',String(current===k));
    if(!rgb)return;
    if(current<0||!mask){
      sensor.paint(rgb,label);return;
    }
    const frame=new Uint8Array(rgb.length);
    for(let i=0;i<mask.length;i++){
      if(mask[i]&(1<<current))frame.fill(255,3*i,3*i+3);
    }
    sensor.paint(frame,t('Mask ','掩码 ')+(last?.adapted?'#'+(current+1):names[current]));
  }
  clear.type='button';clear.onclick=()=>{current=-1;updateImage()};
  maskRow.append(clear);
  for(let k=0;k<4;k++){
    const button=el('button','mask');
    button.type='button';button.style.color=ink[k];button.title=names[k];
    button.onclick=()=>{current=current===k?-1:k;updateImage()};
    maskButtons.push(button);maskRow.append(button);
  }
  function choose(camera){
    fields.hidden=!camera;ctrl.hidden=camera;
    vision.setAttribute('aria-pressed',String(camera));
    joints.setAttribute('aria-pressed',String(!camera));
    if(!camera){current=-1;updateImage();renderNumbers()}
    root.scrollTop=0;
  }
  vision.onclick=()=>choose(true);
  joints.onclick=()=>choose(false);
  choose(true);
  function show(open){
    details.hidden=!open;top.setAttribute('aria-expanded',String(open));
    more.textContent=open?t('Close −','收起 −'):t('Inspect +','检查 +');
    if(!open){current=-1;updateImage();choose(true)}
    if(open&&record)renderNumbers();
  }
  top.onclick=()=>show(details.hidden);
  root.onkeydown=e=>{if(e.key==='Escape'){show(false);top.focus();e.stopPropagation()}};
  function renderNumbers(){
    if(!record)return;
    const {green:g,paired:p}=record;
    const pair=i=>[g.ctrl[i],g.ctrl[i+7]].map(v=>(i===6?1000*v:v).toFixed(i===6?2:4).padStart(8)).join(' ');
    const lines=[t('L / R · rad','左 / 右 · 弧度')+'  '+(p.steps*.002).toFixed(3)+' s'];
    for(let i=0;i<7;i++)lines.push((i===6?'mm  ':'q'+(i+1)+'  ')+pair(i));
    lines.push(t('Peak z · JEPA (mm)','最高点 · JEPA (mm)'),Array.from(letters,n=>g.lift[n].toFixed(1)).join('  '));
    ctrl.textContent=lines.join('\n');
  }
  function readings(){
    costs.replaceChildren();
    lead.textContent=last?'Q · L'+last.qline+' · '+t('pixels','像素'):t('Waiting for Q to return','等候 Q 返回');
    result.textContent=t('Physical paint','实际配色');result.style.color='';
    for(let k=0;k<4;k++){
      maskButtons[k].disabled=!last;
      maskButtons[k].textContent=last?last.counts[k]:'–';
      maskButtons[k].title=last?.adapted?'#'+(k+1):names[k];
      maskButtons[k].style.color=last?.adapted?'#eee':ink[k];
      maskButtons[k].setAttribute('aria-label',maskButtons[k].title+' · '+maskButtons[k].textContent);
    }
    status.textContent='';explanation.textContent='';
    if(!last)return;
    const {mapping,center,arm,destination,c,adapted,cost,scores,best}=last;
    if(mapping&&!adapted&&mapping[0]>=0){
      result.textContent='J ← '+names[mapping[0]];
      result.style.color=ink[mapping[0]];
      const line=el('div','order',t('Slots','目标'));
      for(let i=0;i<4;i++){
        const chip=el('b',null,letters[i]);chip.style.color=ink[mapping[i]];line.append(chip);
      }
      costs.append(line);
    }else if(destination!=null){
      result.textContent=t('Slot ','目标 ')+letters[destination];
    }else if(adapted){
      result.textContent=t('Regions','空间分区');
    }else if(c!=null){
      result.textContent=t('Approach ','靠近 ')+names[c];
      result.style.color=ink[c];
    }else result.textContent=t('No new pick','未发起新抓取');
    if(center&&arm!=null){
      status.textContent=(arm?t('Right','右臂'):t('Left','左臂'))+' · n = ('+center.map(x=>x.toFixed(1)).join(', ')+') mm';
    }
    explanation.textContent=adapted?t('This branch uses spatial or adapted regions. Q masks and the assigned regions can differ.',
      '此分支使用空间或自适应分区，Q 掩码与最终使用的区域可能不同。'):
      t('Tap a count to see its mask in white.','点计数查看掩码，白色表示入选。');
    if(cost){
      costs.append(sourceLine(revision==='301'?41:55,t('Template cost ↓','模板代价 ↓')));
      const grid=el('div','grid');
      grid.append(el('b',null,''));
      for(let i=0;i<4;i++){
        const hd=el('b',null,adapted?'#'+(i+1):t(['B','G','R','Y'][i],names[i]));
        if(!adapted)hd.style.color=ink[i];
        grid.append(hd);
      }
      for(let i=0;i<4;i++){
        grid.append(el('b',null,letters[i]));
        for(let j=0;j<4;j++)grid.append(el('span',mapping[i]===j?'picked':'',cost[i][j].toFixed(1)));
      }
      costs.append(grid);
      if(revision==='306')costs.append(el('small',null,t('306 also adds 0.5 per changed slot.','306 对每个换位额外加 0.5。')));
    }
    if(scores)costs.append(sourceLine(62,'JEPA · '+scores.map(n=>n.toFixed(2)).join(' / ')));
    if(best!=null)costs.append(sourceLine(48,t('Minimum ','最低代价 ')+best.toFixed(3)));
    const at={302:29,303:27,305:24,307:20}[revision];
    if(at&&mapping&&last.seen===1){
      const [blue,,red]=last.counts;
      costs.append(sourceLine(at,blue+(blue>red?' > ':' ≤ ')+red+' → '+names[mapping[0]]));
    }
  }
  show(false);readings();updateImage();
  return {
    mount(){panel.querySelector('.viewport').append(root)},
    paint(s){
      const {paired:p,green:g}=s;
      if(record&&record!==s){
        clearBranch();
        const link=costs.querySelector('.gj-branch');
        if(link&&!s.paired.visits.includes(Number(link.dataset.line)))
          link.replaceWith(el('small',null,link.textContent.slice(0,-2)));
      }
      record=s;
      if(s.reset||p.at==null&&rgb){
        rgb=last=mask=null;seen=0;current=-1;
        sensor.clear();readings();
      }
      if(p.pixels){
        label=camera[p.which]+' · '+(p.at*.002).toFixed(3)+' s';
        rgb=p.pixels;mask=last=null;current=-1;
        readings();updateImage();
      }
      if(g.latest&&g.mask&&g.latest.seen!==seen){
        last=g.latest;seen=last.seen;mask=g.mask;
        readings();updateImage();
      }
      if(!details.hidden&&!ctrl.hidden)renderNumbers();
    }
  };
}
