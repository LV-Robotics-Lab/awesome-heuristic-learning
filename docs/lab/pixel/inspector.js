import {tracePanel} from '../trace-panel.js';
import {describe,xy} from './timeline.js';
import {raster} from './scene.js';

function text(node,value){
  if(node.textContent!==value)node.textContent=value;
}

function expression(lines,n,key){
  let value=lines[n-1].trim();
  // A few calls span two physical lines, e.g. make_observation().
  for(let i=n;i<n+4&&i<lines.length;i++){
    const opening=value.split('(').length,closing=value.split(')').length;
    if(opening<=closing)break;
    value+=' '+lines[i].trim();
  }
  // Line 86 contains a nested prediction and an outer validator. Keep
  // the inner expression distinct while the prediction returns.
  if(key==='predict'&&value.includes('rt.check_actions(cfg, policy.predict(')){
    return value.slice(value.indexOf('policy.predict('),-1);
  }
  return value;
}

export function inspector({panel,signal,t,pretty,seek,stop,log,profile}){
  const explain=profile?.describe||describe;
  const q=sel=>panel.querySelector(sel);
  const code=q('.pcp-lines'),files=q('.pcp-pick'),full=q('.pcp-source'),listing=q('.pcp-file');
  const tabs=[...panel.querySelectorAll('[data-pcp-view]')];
  const table=q('.pcp-rows'),title=q('.pcp-value'),label=q('.pcp-at');
  const toggles=q('.pcp-auto'),open=q('.pcp-open'),picture=q('.pcp-luma'),pick=q('.pcp-cell');
  const pixels=raster(picture);
  const rows=[],docs=new Map();
  let view='live',packet,position=-1,base=-1,active=-1,root='',doc=null,background;
  const trace=tracePanel(q('.pcp-scroll'),t,(line,i)=>seek(base+i),{
    signal,python:true,note:profile?.note||t(
      'Selected Python returns in this decision. Each row points to its actual caller. Choose a visit to review its scene.',
      '本轮决策中实际返回的关键 Python 调用。每一行指向调用方，点击可查看当时的场景。')
  });
  const frame=code.closest('.exec-view');
  function init(source,commit) {
    root='https://github.com/Jianghanxiao/PixelCodePolicy/blob/'+commit+'/';
    for(const {name,file,body,local} of source)docs.set(name,{name,file,local,lines:body.split('\n')});
    if(profile){
      root=profile.source+commit+'/';
      for(const [name,file] of docs)files.add(new Option(file.local?name+t(' · site',' · 本站'):name,name));
      return;
    }
    docs.set('background.npz',{name:'background.npz',file:'sim_tasks/push_t/policy/background.npz'});
    for(const name of ['eval_pusht.py','policy.py','te_vision.py','te_planner.py','te_model.py',
        'params.json','background.npz','task_graph.json','manifest.json','task_config.json',
        'pcp_runtime.py','observation.py','interface.py','__init__.py']){
      if(docs.has(name))files.add(new Option(name,name));
    }
  }

  function showCell(){
    const i=Number(pick.value);
    q('.pcp-coord').textContent='['+Math.floor(i/96)+', '+(i%96)+'] = '+background[i];
  }
  picture.addEventListener('pointerdown',event=>{
    if(!background)return;
    const box=picture.getBoundingClientRect();
    const cell=v=>Math.max(0,Math.min(95,Math.floor(v*96)));
    pick.value=cell((event.clientY-box.top)/box.height)*96+cell((event.clientX-box.left)/box.width);
    showCell();
  });
  pick.oninput=showCell;

  function original(){
    const op=packet.op;
    if(toggles.checked)files.value=op.file;
    const src=docs.get(files.value);
    if(!src)return;
    const changed=src!==doc;
    const use=op.file===src.name,line=use?op.line:0;
    open.href=src.local?new URL('../push-golf/'+src.file,import.meta.url).href:root+src.file+(line?'#L'+line:'');
    open.textContent=src.local?t('Here ↗','本站 ↗'):'GitHub ↗';
    if(changed) {
      doc=src;
      listing.hidden=!src.lines;
      q('.pcp-artifact').hidden=!!src.lines;
      if(!src.lines){
        pixels(background);
        showCell();
        return;
      }
      const fragment=document.createDocumentFragment();
      for(const [i,row] of src.lines.entries()){
        const el=document.createElement('div');
        el.dataset.line=String(i+1);
        el.append(pretty(row||' '));
        fragment.append(el);
      }
      listing.replaceChildren(fragment);
      listing.scrollTop=0;
    }
    if(!src.lines)return;
    const on=listing.children[line-1],prior=listing.querySelector('.pcp-active');
    if(prior&&prior!==on){
      prior.classList.remove('pcp-active');
      if(prior.querySelector('mark'))prior.replaceChildren(pretty(src.lines[Number(prior.dataset.line)-1]));
    }
    if(on){
      on.classList.add('pcp-active');
      const mark=profile?.highlight?.(on,src.lines[line-1],op,pretty);
      if((changed||prior!==on||mark)&&toggles.checked)
        listing.scrollTop=on.offsetTop+(mark?.offsetTop||0)-listing.clientHeight*.34;
    }
  }

  function makeRow(s,i){
    const op=s.op;
    const source=docs.get(op.file);
    const row=document.createElement('div'),btn=document.createElement('button');
    const num=document.createElement('b'),code=document.createElement('code');
    row.dataset.file=op.file;
    row.dataset.line=String(op.line);
    row.dataset.key=op.key;
    btn.type='button';
    btn.className='statement';
    btn.onclick=()=>seek(base+i);
    num.textContent=String(profile?op.line:i+1);
    btn.title=op.file+' · L'+op.line;
    code.append(pretty(op.span?source.lines[op.line-1].slice(...op.span):expression(source.lines,op.line,op.key)));
    btn.append(num,code);
    profile?.annotate?.(btn,s);
    row.append(btn);
    return row;
  }

  function live(){
    const first=packet.start,amount=position-first+1;
    if(first!==base||log[first]!==rows[0]?.bound){
      code.replaceChildren();
      rows.length=0;
      base=first;
    }
    if(active>=0&&rows[active])rows[active].classList.remove('on');
    while(rows.length>amount)rows.pop().remove();
    while(rows.length<amount){
      const i=rows.length,s=log[first+i],el=makeRow(s,i);
      el.bound=s;
      rows.push(el);code.append(el);
    }
    active=amount-1;
    const here=rows[active];
    here.classList.add('on');
    const ops=rows.map((row,line)=>{
      const s=row.bound;
      return {line,sourceLine:profile?s.op.line:null,owner:s.op.path.slice(0,-1).join(' › '),calls:[{path:s.op.path.join(' › '),n:1}],
        value:explain(s.op,t,s)[0]};
    });
    const seq=packet.seq;
    const snap={seq,ops,visited:rows.map(()=>seq),complete:!!packet.end,
      label:t('Plan ','决策 ')+seq};
    trace.paint({trace:snap,values:ops.map(op=>op.value),line:active},true,rows,-1);
    if(!trace.expanded)q('.pcp-scroll').scrollTop=q('.pcp-scroll').scrollHeight;
  }

  function commands(){
    if(profile)return profile.commands(packet,table,q('.pcp-wait'));
    const values=packet.chunk||packet.proposed;
    q('.pcp-wait').hidden=!!values;
    table.hidden=!values;
    if(!values)return;
    const used=packet.issued-packet.camera;
    for(const [i,p] of values.entries()){
      let row=table.children[i];
      if(!row){
        row=document.createElement('div');
        for(const name of ['b','code','small'])row.append(document.createElement(name));
        table.append(row);
      }
      const issuing=!!packet.target&&['model_step','_propagate','on_action_issued'].includes(packet.op.key);
      const index=issuing?used:packet.op.key==='step'?used-1:0;
      row.className=i>=8?'pcp-extra':i===index?'pcp-current':'';
      text(row.children[0],String(i+1).padStart(2,'0'));
      text(row.children[1],xy(p));
      row.children[1].title=p.join(', ');
      text(row.children[2],i>=8?t('Lookahead','预览'):i<used?t('Sent','已发'):
        i===index?t('Next','当前'):t('Queued','待发'));
    }
  }

  function paint(cursor) {
    position=cursor;
    packet=log[cursor];
    if(!packet)return;
    const {op}=packet;
    const [value,caption]=explain(op,t,packet);
    text(label,op.file+' L'+op.line);
    text(title,value);title.title=value;
    text(q('.pcp-why'),caption);
    const isLive=view==='live';
    frame.hidden=!isLive;
    full.hidden=view!=='original';
    q('.pcp-targets').hidden=view!=='targets';
    if(isLive)live();
    if(view==='original')original();
    if(view==='targets')commands();
  }

  function select(next){
    view=next;
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pcpView===view)));
    if(view!=='live')stop();
    paint(position);
  }
  tabs.forEach(b=>b.onclick=()=>select(b.dataset.pcpView));
  label.onclick=()=>{
    if(view==='original'&&toggles.checked){select('live');return}
    toggles.checked=true;
    select('original');
  };
  files.onchange=()=>{toggles.checked=false;original()};
  toggles.onchange=original;
  return {init,paint,background(values){background=values;doc=null}};
}
