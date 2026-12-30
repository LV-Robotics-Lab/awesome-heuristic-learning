import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';

const splits={dev:[0,224,3],test:[30000,512,30000],stress:[40000,128,40000]};
export function settings(params){
  const wanted=params.get('task');
  const split=Object.hasOwn(splits,wanted)?wanted:'dev';
  const [start,n,first]=splits[split];
  const k=Number(params.get('layout')||NaN);
  return {split,seed:Number.isInteger(k)&&k>=start&&k<start+n?k:first};
}

function el(type,className,label=''){
  const node=document.createElement(type);
  node.className=className;node.textContent=label;
  return node;
}

function bytes(panel,t){
  const box=panel.querySelector('.blurb'),code=el('span','pods-bytes'),note=el('span','pods-decode');
  const label=el('span','pods-names'),title=el('span','',t('Height','高度')),time=el('span','',t('Time','时间'));
  label.append(title,time);
  box.replaceChildren(label,code,note);
  let last='';
  return function paint(s){
    if(!code.childElementCount){
      // Both ASCII strings come from the live Python code object's constants.
      for(let j=0;j<s.height.length;j++){
        const col=el('span','pods-byte');
        col.append(el('span','',s.height[j]),el('span','',s.duration[j]));
        col.title='j = '+j+' · '+s.hs[j]+' / 580 m · '+s.ts[j]+' × 10 ms';
        code.append(col);
      }
    }
    const j=s.sample?s.j:null;
    const key=[j,s.sample,s.op==='probe',s.result?.ok].join();
    if(last===key)return;
    last=key;
    for(const [i,node] of [...code.children].entries())node.classList.toggle('used',j===i);
    if(s.result){
      const names={ok:t('seated','到位'),miss:t('no lift','未抬起'),pose:t('pose check failed','姿态未通过'),
        drop:t('dropped','掉落'),rim:t('on the rim','落在孔沿'),aborted:t('aborted','中止'),warning:t('warning','仿真报警')};
      note.textContent=s.result.earbuds.map(({reason},i)=>(i?t('R ','右耳 '):t('L ','左耳 '))+(names[reason]||reason)).join(' · ')+
        ' · '+s.moves+t(' commands',' 条指令');
    }else if(j===null)note.textContent=t('Two bytes per stage. Each time unit is 10 ms.','每列对应一个阶段。每个时间单位为 10 毫秒。');
    else{
      const height=j===7?t('Probe uses lift − 0.30 mm','探孔取实测高度 − 0.30 mm'):
        s.hs[j]+' ÷ 580 m = '+(s.hs[j]*1000/580).toFixed(2)+' mm';
      note.textContent=height+' · '+s.sample+' / '+s.ts[j]+' × 10 ms';
    }
  };
}

const num=x=>(1000*x).toFixed(2);
const x0=60;
function axes(ctx){
  ctx.fillStyle='#192824';ctx.fillRect(0,0,120,120);
  ctx.strokeStyle='#40584d';ctx.lineWidth=1;
  for(const d of [5,10]){
    ctx.beginPath();ctx.arc(x0,x0,d*4,0,Math.PI*2);ctx.stroke();
  }
  ctx.beginPath();ctx.moveTo(x0,4);ctx.lineTo(x0,116);ctx.moveTo(4,x0);ctx.lineTo(116,x0);ctx.stroke();
  ctx.fillStyle='#acd3c4';ctx.font='10px monospace';ctx.fillText('+Y',65,13);ctx.fillText('+X',102,55);
}
function drawXY(ctx,items){
  axes(ctx);
  for(const [i,dx,dy] of items){
    const x=x0+dx*4000,y=x0-dy*4000;
    const active=i===items.length-1;
    if(i){
      const [,px,py]=items[i-1];
      ctx.beginPath();ctx.moveTo(x0+px*4000,x0-py*4000);ctx.lineTo(x,y);
      ctx.strokeStyle='#96c0ae5e';ctx.stroke();
    }
    ctx.fillStyle=active?'#ffab71':'#9be6bf';ctx.beginPath();ctx.arc(x,y,active?4.25:2.5,0,Math.PI*2);ctx.fill();
  }
}
function drawLift(ctx,probe,attempt){
  const values=probe.map(x=>x*1000);
  if(attempt)values.push(attempt[0]*1000);
  const lo=Math.min(141,...values)-1,hi=Math.max(157,...values)+1;
  const y=z=>8+57*(hi-z)/(hi-lo);
  ctx.fillStyle='#192824';ctx.fillRect(0,0,146,75);ctx.lineWidth=1;
  ctx.strokeStyle='#de975f';ctx.setLineDash([3,3]);
  ctx.beginPath();ctx.moveTo(0,y(146));ctx.lineTo(115,y(146));ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle='#ffbd8f';ctx.font='10px monospace';ctx.fillText('146',120,y(146)+3);
  if(!values.length)return;
  ctx.strokeStyle='#93e7bd';ctx.lineWidth=2;ctx.beginPath();
  for(const [i,z] of values.entries())ctx.lineTo(3+i*2.43,y(z));
  ctx.stroke();
  ctx.fillStyle=attempt?'#ffab71':'#93e7bd';ctx.beginPath();
  ctx.arc(3+(values.length-1)*2.43,y(values.at(-1)),3,0,Math.PI*2);ctx.fill();
}

function inset(panel,t){
  const box=el('button','pods-search');
  box.type='button';
  const title=el('span','pods-heading'),a=el('span','pods-xy'),b=el('span','pods-z');
  const plot=el('canvas',''),curve=el('canvas','');
  plot.width=plot.height=240;curve.width=292;curve.height=150;
  const map=plot.getContext('2d'),lift=curve.getContext('2d');map.scale(2,2);lift.scale(2,2);
  const coords=el('span','pods-coords'),z=el('span','pods-last'),status=el('span','pods-contact');
  const readings=el('span','pods-motors');
  const eye=el('span','pods-eye');
  const samples=el('span','pods-poses');
  const sense=el('span','',t('One estimate','初始观测'));
  const note=el('span','',t('x/y in mm, yaw in rad','x/y 为 mm，偏航为 rad'));
  eye.append(sense,samples,note);
  const index=el('span','pods-index',t('Rings · 5 mm','每圈 5 mm'));
  const level=el('span','',t('Probe lift · mm','探孔高度 · mm'));
  const close=el('span','pods-close','×');
  a.append(index,plot,coords);b.append(level,curve,z,status);
  const names=[t('Shoulder','肩'),t('Elbow','肘'),t('Lift','升降'),t('Wrist','腕'),'A','B'];
  const row=(label,values)=>[el('span','pods-row',label),...values.map(x=>el('span','',x))];
  const numeric=Array.from({length:2},()=>row('',names.map(()=>'—')));
  numeric[0][0].textContent=t('Target','指令');numeric[1][0].textContent=t('Actual','实测');
  readings.append(...row('',names),...numeric[0],...numeric[1]);
  const units=el('span','pods-units',t('mm and rad · only lift feeds back','平移 mm，旋转 rad。仅升降轴反馈给程序。'));
  box.append(title,a,b,eye,readings,units,close);
  let expanded=false,last,key='';
  function open(value){
    expanded=value;box.setAttribute('aria-expanded',String(value));
    box.title=value?t('Close inspection','收起读数'):t('Inspect search offsets, lift and the six motors','查看探孔偏移、升降轴和六个执行器');
    if(value&&last)paint(last);
  }
  box.onclick=()=>open(!expanded);
  box.onkeydown=e=>{if(e.key==='Escape'&&expanded){e.stopPropagation();open(false)}};
  open(false);
  function paint(s){
    last=s;
    const ear=s.ear;
    const points=s.attempts[ear]||[];
    const which=ear===null?'':ear===0?t('L','左耳'):t('R','右耳');
    const label=points.length?which+' · r'+points.at(-1)[0]:t('XY search','探孔位置');
    const state=[ear,points.length].join();
    if(state!==key){
      title.textContent=label;
      drawXY(map,points);key=state;
      box.setAttribute('aria-label',label+' · '+t('Inspect search and sensors','查看探孔与传感器'));
    }
    if(!expanded)return;
    eye.hidden=!!s.attempts[0].length;
    b.hidden=!eye.hidden;
    if(!eye.hidden){
      const items=[t('Left','左耳'),t('Right','右耳'),t('Case','盒')];
      const values=s.eye?s.eye.flatMap(([x,y,a],i)=>[items[i],(x*1000).toFixed(1),(y*1000).toFixed(1),a.toFixed(2)]):[];
      if(values.length)samples.replaceChildren(...values.map(value=>el('span','',value)));
      else samples.textContent='—';
    }
    const p=points.at(-1);
    coords.textContent=p?[num(p[1]),num(p[2])].join(', ')+' mm':t('No shift yet','尚无落点');
    drawLift(lift,s.probe,s.attempt);
    z.textContent=s.attempt?num(s.attempt[0])+' · '+(s.attempt[1]?
      s.attempt[2]>23?t('Stop','停止'):t('Retry','换位'):t('Insert','插入')):
      s.probe.length?num(s.probe.at(-1))+' · '+s.probe.length+'/'+s.ts[7]:t('Awaiting probe','尚未探孔');
    const contact=s.contacts?.[ear];
    status.textContent=contact?['A','B',t('Floor','仓底')].map((key,i)=>key+(contact[i]?' ●':' ○')).join('  '):'—';
    status.title=t('Latest sampled contact','最近采样的接触')+' · #'+(s.contactTick||0);
    for(const [i,values] of [s.applied,s.arm].entries()){
      for(const [k,v] of values.entries()){
        const distance=k===2||k>3;
        const f=numeric[i][k+1];
        f.textContent=(distance?v*1000:v).toFixed(distance?1:2);
        f.title=v+(distance?' m':' rad');
      }
    }
  }
  return {mount(){panel.querySelector('.viewport').append(box)},paint,
    hide(){if(expanded)open(false)}};
}

export function controls(ctx){
  const {panel,t,reload,options:{split,seed},send}=ctx;
  const select=menus(ctx,(name,value)=>{
    const url=new URL(location.href),group=name==='task'?value:split;
    url.searchParams.set('task',group);
    url.searchParams.set('layout',name==='task'?splits[group][2]:value);
    url.searchParams.delete('line');
    history.replaceState(null,'',url);reload();
  });
  const choices={dev:t('Dev · 224','开发 · 224'),test:t('Test · 512','测试 · 512'),stress:t('Stress · 128','压力 · 128')};
  select('task',t('Protocol','评测集'),Object.keys(splits).map(k=>[k,choices[k]]),split);
  const [first,n]=splits[split];
  select('layout',t('Trial seed','试验种子'),Array.from({length:n},(_,i)=>{
    const k=i+first;
    return [k,'#'+k+(k===3?t(' · Demo',' · 示例'):'')];
  }),seed);
  panel.querySelector('.bench').classList.add('pods499');
  const size=panel.querySelector('.program-size');
  size.textContent='499 B';size.title=t('UTF-8 size of policy499.py','policy499.py 的 UTF-8 字节数');
  const decode=bytes(panel,t);
  const trace=sourceTrace(panel,t,'policy499.py','experiment.py');
  const raw=panel.querySelector('.compact'),out=panel.querySelector('.watch output');
  const scroll=panel.querySelector('.scrollcode');
  const live=panel.querySelector('[data-version="trace"]');
  let showing=false;
  const chart=inset(panel,t);
  const jump=el('button','pods-jump',t('Go to probe','跳到探孔前'));
  jump.type='button';
  jump.title=t('Reset and compute up to the last control before probing','从头计算至首次探孔前的最后一条指令');
  jump.onclick=()=>{jump.disabled=true;chart.hide();send('checkpoint')};
  return {
    liveSource:true,
    mount(){chart.mount();panel.querySelector('.viewport').append(jump)},
    hide:chart.hide,
    paint(state){
      const s=state.dock;
      if(!s)throw Error('Missing arm sample');
      trace(s.lines,s.line);
      if(!raw.hidden&&s.line < -s.scoreOffset){
        out.textContent='score.py · L'+(-s.line-s.scoreOffset);
        out.title=t('Python returned from ','Python 返回于 ')+out.textContent;
      }
      // The tab switch resets the code scroll even if the new cycle stopped
      // at the same source line. Keep that line in view after a checkpoint.
      const visible=live.getAttribute('aria-pressed')==='true';
      if(visible&&(!showing||state.checkpoint)&&state.line>=0){
        const row=panel.querySelector('.listing .on:not(.picked)>.statement');
        if(row){
          const r=row.getBoundingClientRect(),box=scroll.getBoundingClientRect();
          if(r.top<box.top||r.bottom>box.bottom)scroll.scrollTop+=r.top-box.top-box.height*.36;
        }
      }
      showing=visible;
      if(state.start||state.reset){chart.hide();jump.disabled=false}
      jump.hidden=s.readyToProbe||s.reads>0||s.j===7||!!s.result;
      chart.paint(s);decode(s);
    }
  };
}
