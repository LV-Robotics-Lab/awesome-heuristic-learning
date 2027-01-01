// Only runs completed in this page populate these cells. The controller and
// worker never see the table, the published record or an expected outcome.
import {paints,revisions} from './inputs.js';

const measured=new Map();
let expanded=false;

export function comparison({panel,t,options},type,choose){
  const {layout,revision,paint}=options;
  if(!measured.has(layout))measured.set(layout,new Map());
  const results=measured.get(layout),cells=new Map();
  const section=document.createElement('details'),title=document.createElement('summary');
  const info=document.createElement('p'),table=document.createElement('table');
  const heading=table.createTHead().insertRow(),body=table.createTBody();
  const cap=t(['Program','Blue J','Red J','Green J'],['程序','蓝 J','红 J','绿 J']);
  for(const label of cap){
    const th=document.createElement('th');
    th.scope='col';th.textContent=label;heading.append(th);
  }
  for(const id of revisions){
    const row=body.insertRow(),head=document.createElement('th');
    head.scope='row';head.textContent=id.toUpperCase()+' · '+type(id);
    row.append(head);
    for(const [i,p] of paints.entries()){
      const cell=row.insertCell(),button=document.createElement('button'),key=id+' / '+p;
      button.type='button';
      if(id===revision&&p===paint)button.setAttribute('aria-current','true');
      button.onclick=()=>{
        choose(id,p);
        requestAnimationFrame(()=>panel.querySelector('.bench')?.scrollIntoView({block:'nearest'}));
      };
      cell.append(button);
      cells.set(key,{button,label:head.textContent+' · '+cap[i+1]});
    }
  }
  section.className='gj-comparison';section.open=expanded;
  section.ontoggle=()=>{if(section.isConnected)expanded=section.open};
  info.textContent=t(
    'Select a cell to load that program and paint. Run to the end to fill it. Each result shows pass or miss, 2 ms commands and RGB frames from this page. Reloading clears the table.',
    '点击单元格载入程序与配色，运行到结束后填入结果。每格显示本页实际跑出的成败、2 毫秒指令数和 RGB 图像数。刷新页面清空。');
  section.append(title,info,table);
  panel.querySelector('.lab-note').after(section);
  function update(){
    title.textContent=t('Compare this start','同场对照')+' · YQ #'+layout+' · '+results.size+' / 27';
    for(const [key,{button,label}] of cells){
      const r=results.get(key);
      button.className=r?r.pass?'gj-pass':'gj-miss':'';
      button.textContent=r?(r.pass?'✓ ':'× ')+r.steps+' · '+r.images:'—';
      button.title=label+(r?' · '+(r.pass?t('Pass','通过'):t('Miss','失败'))+
        ' · '+r.steps+t(' commands',' 条指令')+' · '+r.images+t(' frames',' 帧'):t(' · Load',' · 载入'));
      button.setAttribute('aria-label',button.title);
    }
  }
  update();
  let saved=false;
  return ({done,paired})=>{
    if(!done){saved=false;return}
    if(saved||paired.pass==null)return;
    results.set(revision+' / '+paint,{pass:paired.pass,steps:paired.steps,images:paired.frames.reduce((a,b)=>a+b,0)});
    saved=true;update();
  };
}
