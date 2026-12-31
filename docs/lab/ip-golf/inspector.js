import {tracePanel} from '../trace-panel.js';
import {badge,board,describe,guide,link,policy} from './details.js';
import {brief} from '../classic-golf/details.js';

const el=(tag,content,css)=>{
  const e=document.createElement(tag);if(content!=null)e.textContent=content;if(css)e.className=css;return e;
};
function show(view,line){
  if(!line||!view.clientHeight)return;
  const area=view.getBoundingClientRect(),r=line.getBoundingClientRect();
  if(r.top<area.top||r.bottom>area.bottom)view.scrollTop+=r.top-area.top-(area.height-r.height)*.48;
}
function external(a,url){
  a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a;
}
export function inspector({q,t,pretty,signal,onPick,pause,onExample}){
  const scroll=q('.cg-scroll'),listing=q('.listing'),tabs=q('.version');
  const fields=q('.cg-reading'),here=q('.cg-line'),detail=q('.cg-reading output'),why=q('.cg-reading p');
  const select=q('.cg-source select'),code=q('.cg-code'),guideDiv=q('.cg-guide');
  const sensor=el('aside',null,'cg-sensors'),grid=el('div');
  sensor.append(el('b',t('Live inputs in play(o)','play(o) 的本次输入')),grid);scroll.append(sensor);
  const guideLink=external(el('a',t('Board result','作者榜单结果')+' ↗'),board);
  guideDiv.append(el('h3','InvertedPendulum-v5 · 25 B'));
  const examples=[{step:0,seed:851028023,label:t('Strong push','大推力')},
    {step:849,seed:851027616,label:t('Earlier','提前一步')},
    {step:850,seed:851027616,label:t('Later','延后一步')}];
  guideDiv.append(el('p',t('Choose a trial below. It computes the prefix, then stops before applying −3.',
    '选择下列试验。页面会实际算到所选决策，在施加 −3 指令前停下。')));
  const demo=el('div',null,'ip-presets');
  for(const [i,e] of examples.entries()){
    const b=el('button',e.label+' · #'+(e.step+1));b.type='button';b.dataset.example=i;
    b.title=t('Seed ','种子 ')+e.seed+' · #'+(e.step+1)+' → −3';
    b.onclick=()=>{pane('trace');onExample(e)};
    demo.append(b);
  }
  guideDiv.append(demo);
  for(const [title,body] of guide(t))guideDiv.append(el('h4',title),el('p',body));
  guideDiv.append(guideLink);
  const cells=[t('Position','位置')+' · m',t('Angle','摆角')+' · rad',t('Speed','速度')+' · m/s',
    t('Spin','角速度')+' · rad/s'].map((title,i)=>{
    const box=el('div',null,i?'cg-used':''),value=el('output');
    box.append(el('small','o['+i+'] · '+title),value);grid.append(box);return value;
  });
  const ui=tracePanel(scroll,t,(_,i,row)=>onPick(row.at),{python:true,signal,note:t(
    'Each path comes from the running Python frames. Both calls to the engine appear here. Pick an operation to inspect its state.',
    '路径来自本次运行的 Python 调用栈。两次物理步进分别记录。选择一行查看当时的输入和状态。')});
  const rows=[];
  let mode='trace',current,files,rendered=null,pinned=policy,marked,log;
  function inline(target,text,key){
    const range={read:[14,15],gains:[15,25],raw:[14,25]}[key];
    if(!range){target.replaceChildren(pretty(text));return}
    const [a,b]=range;
    target.replaceChildren(document.createTextNode(text.slice(0,a)),
      el('mark',text.slice(a,b)),document.createTextNode(text.slice(b)));
  }
  function source(file,line,active){
    if(rendered!==file){
      select.value=rendered=file;
      code.replaceChildren();
      const part=document.createDocumentFragment();
      files[file].forEach((s,i)=>{
        const row=el('div'),c=el('code');c.append(pretty(s));
        row.append(el('b',i+1),c);part.append(row);
      });
      code.append(part);code.scrollTop=0;
    }
    marked?.classList.remove('cg-here');
    marked=line?code.children[line-1]:null;
    if(marked){marked.classList.add('cg-here');show(code,marked)}
    if(file===policy)inline(code.firstChild.lastChild,files[file][0],active);
    external(q('.cg-source a'),link(file)+(line?'#L'+line:''));
  }
  function pane(tab,follow=false){
    mode=tab;
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.pane===tab));
    q('.cg-trace').hidden=tab!=='trace';
    q('.cg-source').hidden=tab!=='source';
    guideDiv.hidden=tab!=='explain';
    if(tab==='source')pinned=follow?null:policy;
    if(tab==='explain')guideDiv.scrollTop=0;
    if(current)render(log,current);
  }
  for(const b of tabs.children)b.onclick=()=>{pause();pane(b.dataset.pane)};
  select.onchange=()=>{pause();pinned=select.value;render(log,current)};
  here.onclick=()=>{pause();pane('source',true)};
  q('.cg-one').onclick=()=>{pause();pane('source')};
  q('.exec-button').addEventListener('click',pause,{signal});
  function setup(bodies){
    current=log=rendered=marked=null;
    files=Object.fromEntries(Object.entries(bodies).map(([file,body])=>[file,body.split('\n')]));
    const filesInOrder=[policy,'common.py',...Object.keys(files).filter(f=>f.startsWith('gymnasium/')),
      'mujoco.py','bridge.py'];
    select.replaceChildren(...filesInOrder.map(file=>{
      let name=file.split('/').at(-1);
      if(file.startsWith('gymnasium/'))name=(file.includes('wrappers')?'TimeLimit':'Gym')+' · '+name;
      if(file==='mujoco.py'||file==='bridge.py')name=t('Browser adapter','网页桥接')+' · '+name;
      return new Option(name,file);
    }));
    q('.cg-one').title=t('Open the original 25 bytes','打开 25 字节原程序');
    q('.cg-one').setAttribute('aria-label',q('.cg-one').title+' · '+bodies[policy]);
    pane('trace');
  }
  function append(){
    const row=el('div'),b=el('button',null,'statement'),tag=el('b'),c=el('code');
    b.type='button';b.onclick=()=>onPick(Number(b.dataset.event));
    c.append(el('small'),el('output'));b.append(tag,c);row.append(b);
    rows.push(row);listing.append(row);return row;
  }
  function render(tape,event){
    current=event;log=tape;
    const {op,state,turn,index}=event;
    const [,value,note]=describe(event,t);
    const sourceText=files[op.file][op.line-1].trim();
    if(!sourceText)throw Error('Missing trace source');
    here.textContent=badge(op.file)+' · L'+op.line;here.title=sourceText;
    detail.textContent=detail.title=value;why.textContent=why.title=note;
    fields.dataset.active=op.key;
    if(mode==='source'){
      const file=pinned||op.file;
      source(file,op.file===file?op.line:null,op.file===file?op.key:'');
      return;
    }
    if(mode!=='trace')return;
    q('.cg-one').classList.toggle('cg-active',op.file===policy);
    inline(q('.cg-one code'),files[policy][0],op.key);
    sensor.hidden=!['reset','setup','read','gains','raw'].includes(op.key);
    if(!sensor.hidden)cells.forEach((c,i)=>{
      const v=(state.input||state.obs)[i];c.textContent=brief(v,7);c.title=String(v);
    });
    const count=index-turn.first+1,values=[],ops=[];
    while(rows.length>count)rows.pop().remove();
    for(let i=0;i<count;i++){
      const item=tape.events[turn.first+i],rec=item.op,[name,text]=describe(item,t);
      const row=rows[i]||append(),b=row.firstChild;
      const label=badge(rec.file)+' · L'+rec.line+'    '+files[rec.file][rec.line-1].trim();
      if(b.title!==label||b.lastChild.lastChild.textContent!==text||b.dataset.event!==String(item.index)){
        b.dataset.event=String(item.index);
        b.title=label;b.firstChild.textContent=name;b.lastChild.firstChild.textContent=label;
        b.lastChild.lastChild.textContent=text;
        b.setAttribute('aria-label',name+' · '+label+' · '+text);
      }
      row.classList.toggle('on',i===count-1);
      values.push(text);
      ops.push({owner:rec.path.join(' › '),line:i,sourceLine:rec.line,value:text,at:item.index});
    }
    const seq=turn.cycle||0;
    const trace={seq,label:t('Step ','第 ')+seq+t('',' 步'),ops,visited:ops.map(()=>seq),
      complete:['setup','reward','judge'].includes(op.key)};
    ui.paint({trace,values,line:count-1},true,rows,-1);
    if(!ui.expanded)show(scroll,rows.at(-1));
  }
  return {setup,render,pane,get mode(){return mode}};
}
