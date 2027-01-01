import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js';
import {definitions,reading} from './guide.js';
import {article,paper} from './data.js';

const names=['solver.js','fit.js','data.js','experiment.js','worker.js'];
const text=(node,s)=>{if(node.textContent!==s)node.textContent=s};
const root='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/';
function link(owner,caption,url){
  const a=tag(owner,'a','',caption+' ↗');
  a.href=url;a.target='_blank';a.rel='noopener noreferrer';
}
function center(row,scroll){
  if(!row||scroll.hidden||!row.offsetHeight)return;
  const rect=row.getBoundingClientRect(),box=scroll.getBoundingClientRect();
  if(rect.top<box.top+28||rect.bottom>box.bottom-5)scroll.scrollTop+=rect.top-box.top-scroll.clientHeight*.26;
}

export async function sources(signal){
  const set={};
  await Promise.all(names.map(async name=>{
    const r=await fetch(new URL(name,import.meta.url),{signal});
    if(!r.ok)throw Error('Source '+r.status);
    set[name]=(await r.text()).trimEnd().split('\n');
  }));
  return set;
}

export function editor({panel,tr:t,pretty,signal},files,inspect,halt){
  const $=s=>panel.querySelector(s),bench=$('.bench');
  const scroll=$('.scrollcode'),list=$('.listing'),help=$('.rv-guide'),raw=$('.rv-raw');
  const selector=$('.rv-rawbar select'),pre=$('.rv-raw pre'),jump=$('.rv-rawbar a');
  const where=$('.watch span'),value=$('.watch output'),button=$('.rv-location');
  const defs=definitions(t),keys=new Map(defs.map((d,i)=>[d.key,i]));
  const views=Array.from(panel.querySelectorAll('[data-version]'));
  text($('[data-version="raw"]'),t('Local code','本地代码'));
  const history=tracePanel(scroll,t,(_,i)=>inspect(i),{signal,activeCall:true,
    note:t('Executed operations in the latest sample. Pick one to recompute up to that statement. Two boundary calls consume the start and end readings. Only the selected model expands its helpers.',
      '列出最近一次采样中执行的操作。点选可重新计算至该语句。两次边界调用分别读取间隔早晚的数值。仅展开当前模型的辅助计算。')});
  const rows=[],details=[],readouts=[],sourceLines=[];
  let mode='trace',selected=0,last=-1,packet;
  const tip=tag(raw,'p','yr-disclosure',t('Independent implementation. Yang published a description and scores.','本页独立实现。Yang 公开了方法说明和误差。'));
  raw.insertBefore(tip,pre);
  const intro=tag(help,'section','yr-intro');
  tag(intro,'h4','',t('Heat lost to air','空气带走了多少热量？'));
  tag(intro,'p','',t('Only the two outer temperature histories are inputs after the start. Set the same time in all three models to compare the four inner predictions. Switch from diffusion to a loss proportional to excess temperature, or subtract a fixed amount per second.',
    '从第二个样点起，输入只有两端的温度记录。在相同时刻切换三种方程，比较中间四处的预测。可以只模拟导热、按温差散热，或每秒减去固定温度。'));
  tag(intro,'p','',t('Yang reports a single equation edit. The solver and coefficient fit here are independent. The six training runs use 50 and 75 °C. Three 100 °C runs are held out. These labels identify heater settings. The plot shows temperature above ambient.',
    'Yang 报告了一次方程修改。本页求解器与参数拟合为独立实现。六次训练采用 50 和 75 °C 条件，三次 100 °C 试验留作测试。这些是加热条件，图中显示高于环境的温度。'));
  link(intro,t('Yang’s report','Yang 原文'),article);link(intro,t('Experiment','原实验'),paper);
  link(intro,t('Independent Python fit','独立 Python 拟合'),root+'tools/yang-rod/reference.py');
  link(intro,t('Data credits and changes','数据署名及变更'),root+'docs/lab/yang-rod/NOTICE.md');
  for(const file of names)selector.add(new Option(file,file));
  for(const [i,d] of defs.entries()){
    const line=files['solver.js'].findIndex(s=>s.includes("yield probe(trace,'"+d.key+"'"));
    if(line<1)throw Error('Missing statement '+d.key);
    d.line=line;const statement=files['solver.js'][line-1].trim();
    const row=tag(list,'div','rv-row');row.dataset.event=d.key;
    const b=tag(row,'button','statement');b.title='solver.js L'+line+' · '+statement;
    tag(b,'b','',String(line));
    const mid=tag(b,'span','rv-statement');
    tag(mid,'code').append(pretty(statement));tag(mid,'small','',d.label);
    readouts.push(tag(b,'output',''));
    b.onclick=()=>{halt();selected=i;show('guide',false)};
    const box=tag(help,'section','');
    tag(box,'h4','',d.label+' · L'+line);
    tag(box,'code').append(pretty(statement));tag(box,'p','',d.note);
    const src=tag(box,'button','yr-source',t('Open this statement','定位本句'));
    src.onclick=()=>{selected=i;show('raw',false)};
    const back=tag(box,'button','yr-source',t('Back to trace','回到执行'));
    back.onclick=()=>show('trace');
    rows.push(row);details.push(box);
  }
  function source(file,line){
    selector.value=file;jump.href=root+'docs/lab/yang-rod/'+file+(line?'#L'+line:'');
    text(jump,t('File','源文件')+' ↗');
    const frag=document.createDocumentFragment();sourceLines.length=0;
    for(const [i,s] of files[file].entries()){
      const row=tag(frag,'span','rv-srcrow');
      tag(row,'i','',String(i+1));tag(row,'code','',s);
      if(i+1===line)row.classList.add('rv-hot');
      sourceLines[i+1]=row;
    }
    pre.replaceChildren(frag);
    text(where,t('Local JS','本地 JS'));text(value,file+(line?' L'+line:''));
    scroll.scrollTop=0;center(sourceLines[line],scroll);
  }
  function paint(){
    if(!packet)return;
    const current=last;
    history.paint({...packet,line:current},mode==='trace',rows,current);
    for(let i=0;i<rows.length;i++){
      const val=packet.values[i]||'';
      text(readouts[i],val);if(readouts[i].title!==val)readouts[i].title=val;
      rows[i].classList.toggle('on',i===current);
      details[i].classList.toggle('rv-hot',i===selected);
    }
    const idx=mode==='guide'?selected:current;
    if(mode!=='raw'){
      text(where,idx<0?t('Initial state','初值'):'L'+defs[idx].line);
      text(value,idx<0?t('Six measured temperatures','六个实测温升'):packet.values[idx]||t('Not run','未执行'));
      value.title=value.textContent;
    }
    text(button,mode==='trace'?t('Explain','讲解'):t('Live trace','逐行执行'));
    if(mode==='trace'&&!history.expanded)center(rows[current],scroll);
  }
  function show(next,follow=true){
    if(follow)selected=Math.max(0,last);
    mode=next;bench.dataset.mode=mode;
    if(next!=='trace')history.close();
    list.hidden=next!=='trace';help.hidden=next!=='guide';raw.hidden=next!=='raw';
    for(const v of views)v.setAttribute('aria-pressed',String(v.dataset.version===next));
    scroll.scrollTop=0;
    if(next==='raw')source('solver.js',defs[selected].line);
    paint();
    if(next==='guide'&&(selected>0||!follow))center(details[selected],scroll);
  }
  selector.onchange=()=>source(selector.value);
  button.onclick=()=>{halt();show(mode==='trace'?'guide':'trace')};
  for(const v of views)v.onclick=()=>{halt();show(v.dataset.version)};
  show('trace');
  return {show,file(name){show('raw');source(name)},
    live(){history.close();if(mode!=='trace')show('trace')},
    render(trace,active){
      const values=[],visited=[];
      const ops=trace.ops.map(op=>{
        const line=keys.get(op.tag);
        if(line==null)throw Error('Unknown operation '+op.tag);
        visited[line]=trace.seq;values[line]=reading(op,t);
        return {...op,line,sourceLine:defs[line].line,value:values[line]};
      });
      packet={trace:{seq:trace.seq,ops,visited,complete:trace.complete,
        label:t('Sample ','样点 ')+trace.seq},values};
      last=keys.get(active??trace.ops.at(-1)?.tag)??-1;
      bench.dataset.line=last>=0?defs[last].key:'';
      bench.dataset.source=last>=0?String(defs[last].line):'';
      bench.dataset.path=ops.findLast(op=>op.line===last)?.owner||'';
      paint();
    }
  };
}
