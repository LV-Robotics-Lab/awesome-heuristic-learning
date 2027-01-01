import {sources,original} from './runtime.js';
import {fmt,describe,study,explain} from './guide.js';

const codes=Object.fromEntries(Object.entries(sources).map(([key,v])=>[key,v.code.split(/\r?\n/)]));
const make=(name,text,cls)=>{
  const el=document.createElement(name);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  return el;
};
const put=(el,s)=>{if(el.textContent!==s)el.textContent=s};
function format(x){
  if(x==null)return x===null?'—':'undefined';
  if(typeof x==='number')return Number.isInteger(x)?String(x):Math.abs(x)<.0005&&x!==0?x.toExponential(2):x.toFixed(3);
  if(Array.isArray(x))return '['+x.map(format).join(', ')+']';
  if(typeof x==='object')return '('+Object.values(x).map(format).join(', ')+')';
  return String(x);
}
function details(values){
  return Object.entries(values).map(([k,v])=>k+'='+format(v)).join('  ');
}
function short(e){
  if(!e)return '';
  const v=e.values;
  switch(e.kind){
    case 'end':return fmt(v.time,2)+' s';
    case 'axle':return fmt(v.e);
    case 'probe':return fmt(v.sensor);
    case 'bounds':return v.reason||'✓';
    case 'motion':return fmt(v.yaw);
    case 'integrate':return format(v.turn);
    case 'motorL':return 'L '+fmt(v.l);
    case 'motorR':return 'R '+fmt(v.r);
    case 'valid':return v.ok?'✓':'×';
    case 'input':return '3';
    case 'entry':return e.fn==='limit'?format(v.x):fmt(v.dt,2)+' s';
    case 'return':return format(v.result);
    case 'test':return String(v.condition);
    case 'break':return '↗';
    default:return Object.values(v).map(format).join(' · ');
  }
}
function reveal(parent,item){
  if(!item||!parent.clientHeight)return;
  const off=item.getBoundingClientRect().top-parent.getBoundingClientRect().top;
  if(off<0||off+item.offsetHeight>parent.clientHeight)
    parent.scrollTop+=off-Math.max(0,(parent.clientHeight-item.offsetHeight)*.4);
}
const identity=e=>e.key+'.'+e.row;
const names={
  30:'project(line, x, y)',31:'project(line, probeX, probeY)',35:'|e| > 1.8 · … · finish',
  40:'Object.freeze({line_error,left,right})',42:'admissible(pair)',58:'drive(left, a) · drive(right, b)',
  59:'turn = (dr - dl) / cfg.width',60:'x, y, yaw · left, right',49:'metrics · RMS'
};
export function inspect(q,t,pretty,pause){
  const zone=q('.lp-trace'),scroll=q('.lp-steps'),list=q('.listing'),calls=q('.lp-calls');
  const tab=q('.version'),callButton=q('.exec-button'),guide=q('.lp-guide');
  const raw=q('.lp-raw'),select=q('.lp-files select'),follow=q('.lp-files button'),source=q('.lp-code');
  const here=q('.lp-here'),values=q('.lp-feedback output'),advice=q('.lp-feedback p');
  const size=q('.program-size'),name=q('.lp-name'),stack=q('.lp-path');
  const eyes=q('.lp-input'),wheels=q('.lp-wheels');
  const explainBox=q('.lp-explain');
  q('.lp-experiment').innerHTML=study(t);
  let mode='trace',holder=null,model=null,rawFile=null,caseId=null,selected=null,fromEvent=false;
  let lane,menu,expanded=false,activeRaw=[],lines=new Map(),group;
  function change(view){
    mode=view;
    for(const el of tab.children)el.setAttribute('aria-pressed',String(el.dataset.pane===view));
    zone.hidden=view!=='trace';guide.hidden=view!=='guide';raw.hidden=view!=='raw';
  }
  function display(key,row,end=row,center=true){
    if(rawFile!==key){
      const fragment=document.createDocumentFragment();
      codes[key].forEach((s,i)=>{
        const element=make('div'),code=make('code');
        code.append(pretty(s));element.append(make('b',i+1),code);fragment.append(element);
      });
      source.replaceChildren(fragment);rawFile=key;source.scrollTop=0;
      const info=sources[key];
      const link=q('.lp-hash');
      link.textContent=info.bytes.toLocaleString('en-US')+' B · SHA-256 '+info.sha;
      link.title=info.path;
    }
    select.value=key;
    q('.lp-files a').href=original(sources[key].path)+(row?'#L'+row:'');
    for(const el of activeRaw)el.classList.remove('lp-hit');
    activeRaw=[];
    for(let i=row;i&&i<=end;i++){
      const el=source.children[i-1];
      if(el){el.classList.add('lp-hit');activeRaw.push(el)}
    }
    if(center&&row)reveal(source,source.children[row-1]);
    follow.setAttribute('aria-pressed',String(!fromEvent));
  }
  function jump(key,row,end){
    pause();fromEvent=true;change('raw');display(key,row,end);
  }
  function listing(key){
    const outer=document.createDocumentFragment();
    lines=new Map();
    function add(file,row,title){
      const isEngine=file==='engine';
      const node=make('div',null,isEngine?'lp-machine':'');
      const pick=make('button',null,'statement'),code=make('code'),out=make('output');
      const actual=codes[file][row-1];
      code.append(pretty(title||actual.trimEnd()));
      pick.type='button';pick.title=actual;
      pick.append(make('b',(isEngine?'E':'')+row),code,out);
      pick.onclick=()=>jump(file,row,row);
      node.dataset.key=file;node.dataset.row=row;
      node.append(pick);outer.append(node);
      lines.set(file+'.'+row,{node,out});
    }
    for(const n of [30,31,35,40])add('engine',n,names[n]);
    codes[key].forEach((s,i)=>{
      if(s.trim()&&s.trim()!=='}'&&!s.trim().startsWith('//'))add(key,i+1);
    });
    for(const n of [42,58,59,60,49])add('engine',n,names[n]);
    list.replaceChildren(outer);scroll.scrollTop=0;model=key;selected=null;
  }
  function paintListing(e){
    if(model!==lane.key)listing(lane.key);
    const id=identity(e);
    for(const [k,{node,out}] of lines){
      const seen=lane.rows.get(k);
      node.classList.toggle('on',k===id);
      node.classList.toggle('lp-seen',!!seen);
      const detail=seen?short(seen):'';
      put(out,detail);
      out.title=seen?details(seen.values):'';
    }
    if(selected!==id){
      selected=id;
      reveal(scroll,lines.get(id)?.node);
    }
  }
  function callGraph(){
    const summary=new Map();
    const call=(key,row,path,text,kind,traversal)=>{
      const id=[key,row,path,kind].join('·');
      let cell=summary.get(id);
      if(!cell)summary.set(id,cell={key,row,path,count:0,taken:0,kind});
      cell.text=text;cell.count++;if(traversal)cell.taken++;
    };
    for(const event of lane.events){
      const {key,row,kind,fn,values:v,path}=event;
      for(const helper of event.calls)call(key,helper.row,
        (helper.caller==='limit'?'race › step › limit › ':'race › step › ')+helper.fn,
        '('+helper.args.map(format).join(', ')+') → '+format(helper.value),'helper');
      if(kind==='write'||kind==='iteration'||kind==='integrate')continue;
      const title=fn==='limit'?'step L'+v.caller+' › limit':path.join(' › ');
      const branch=kind==='test',ret=kind==='return';
      call(key,row,title+(branch?' › if':ret?' › return':''),details(v),kind,v.condition);
    }
    const fragment=document.createDocumentFragment();
    fragment.append(make('p',t(
      'This sample, in order of first visit. Repeated calls show their count and latest result. Select a row to open the original.',
      '按本拍首次执行顺序排列。重复调用显示次数与最新结果，点行查看原文。')));
    for(const {key,row,path,count,taken,kind,text} of summary.values()){
      const item=make('button');
      const x=kind==='test'&&count>1?'  ✓ '+taken+'/'+count:count>1?'  ×'+count:'';
      item.append(make('span',(key==='engine'?'E':'L')+row),make('code',path+x),make('small',text));
      item.dataset.kind=kind;
      item.onclick=()=>jump(key,row,row);
      fragment.append(item);
    }
    const top=calls.dataset.program===lane.key?calls.scrollTop:0;
    calls.dataset.program=lane.key;
    calls.replaceChildren(fragment);calls.scrollTop=top;
  }
  function render(){
    if(!lane)return;
    const e=lane.active,s=lane.now,key=lane.key;
    if(holder!==lane){
      holder=lane;fromEvent=false;selected=null;calls.scrollTop=0;
      select.replaceChildren();
      for(const item of new Set([key,menu.a,menu.b,'engine'])){
        select.add(new Option(item==='engine'?'engine.mjs':item+' · '+sources[item].path.split('/').at(-1),item));
      }
      put(size,sources[key].bytes.toLocaleString('en-US')+' B · '+key);
      size.title=sources[key].path;
    }
    const prefix=e.key==='engine'?'E':'L';
    put(here,prefix+e.row+(e.end!==e.row?'–'+e.end:'')+' ↗');
    here.title=t('Show original line','查看原行')+' · '+sources[e.key].path;
    put(values,details(e.values)||e.kind);
    put(advice,describe(lane,e,t));
    const side=group.focus?'B':'A';
    if(mode==='guide'){
      const id=menu.track+key;
      if(caseId!==id){
        explainBox.innerHTML=explain(menu,lane,t);caseId=id;guide.scrollTop=0;
      }
      return;
    }
    if(mode==='raw'){
      if(!fromEvent)display(e.key,e.row,e.end);
      return;
    }
    put(name,side+' · '+key+'  #'+s.i);
    put(stack,e.path.join(' › '));
    stack.title=stack.textContent;
    const sensor=s.after?null:s.probe?.e;
    put(eyes,'line_error '+fmt(sensor)+'   L '+fmt(lane.pose.left,2)+'   R '+fmt(lane.pose.right,2));
    const goal=s.command;
    const next=s.nextLeft==null?'':'   →  '+fmt(s.nextLeft,2)+' / '+fmt(s.nextRight,2);
    const previous=lane.lastCommand?.values.result;
    put(wheels,lane.done&&previous?t('Last target (−20 ms)  ','上拍目标 (−20 ms)  ')+fmt(previous[0],2)+' / '+fmt(previous[1],2)+' m/s':
      t('Target L / R  ','目标 左 / 右  ')+fmt(goal?.[0],2)+' / '+fmt(goal?.[1],2)+' m/s'+next);
    if(expanded)callGraph();else paintListing(e);
  }
  for(const el of tab.children)el.onclick=()=>{
    change(el.dataset.pane);
    if(mode==='raw')fromEvent=false;
    selected=null;render();
  };
  callButton.onclick=()=>{
    expanded=!expanded;
    if(expanded)pause();
    callButton.setAttribute('aria-expanded',String(expanded));
    calls.hidden=!expanded;scroll.hidden=expanded;selected=null;
    render();
  };
  follow.onclick=()=>{
    fromEvent=!fromEvent;
    follow.setAttribute('aria-pressed',String(!fromEvent));
    render();
  };
  select.onchange=()=>{pause();fromEvent=true;display(select.value,0)};
  here.onclick=()=>{if(lane){const e=lane.active;jump(e.key,e.row,e.end)}};
  return (pair,settings)=>{group=pair;lane=pair.active;menu=settings;render()};
}
