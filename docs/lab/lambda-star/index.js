
import {view} from '../program-view/view.js';
import {stops,names,examples} from './guide.js';
import {scatter,xy} from './plot.js';
import {source} from './manifest.js';

const mainStep=570;
function layout(t){
  const tab=t('Observation number','观测序号');
  return {
    id:'lambda-star',link:source,style:new URL('style.css',import.meta.url),bind,delay:300,chunk:1,
    loading:t('Checking λ-Star source and the numeric observations…','正在核验 λ-Star 程序和数字观测…'),
    note:t('Ma, Yang and Zhao · Try Mid at step 570 to compare commands for the same actor. The arrows show requests on fixed training inputs. No game engine runs.',
           'Ma、Yang、Zhao · 在第 570 步切换到 Mid，比较同一对象收到的不同指令。箭头表示指令请求。这里只用固定训练输入，不运行游戏引擎。'),
    top:'<strong>λ-Star</strong><select class="ls-policy" aria-label="'+t('Policy','策略')+'"><option value="final">Final</option><option value="mid">Mid</option></select>'+
      '<select class="ls-example" aria-label="'+t('Example observation','观测示例')+'"></select>'+
      '<button class="ls-sweep">'+t('Check all','核对全部')+'</button>',
    html:'<div class="ls-stage">'+
      '<div class="ls-nav"><span class="ls-fixed">'+t('Fixed input','固定输入')+'</span>'+
      '<button class="ls-prev" aria-label="'+t('Previous observation','前一条观测')+'">‹</button>'+
      '<input type="number" min="1" step="1" max="1460" inputmode="numeric" aria-label="'+tab+'">'+
      '<span class="ls-count">/ 1460</span><button class="ls-next" aria-label="'+t('Next observation','下一条观测')+'">›</button>'+
      '<output class="ls-clock"></output><button class="ls-fit" aria-pressed="true"></button></div>'+
      '<div class="ls-legend"><span>'+t('Own','己方')+' <b></b></span><span>'+t('Other','对方')+' <b></b></span>'+
      '<span>'+t('Neutral','中立')+' <b></b></span><output></output></div>'+
      '<div class="ls-display"><canvas tabindex="0" aria-label="'+t('Observed points. Click a dot or use the arrow keys to inspect it.','点击观测点或用方向键查看其数据。')+'"></canvas></div>'+
      '<div class="ls-foot"><div class="ls-state"><strong></strong><output></output>'+
      '<select class="ls-row" aria-label="'+t('Inspect a command','选择指令')+'"></select></div>'+
      '<div class="ls-bars" aria-hidden="true"></div>'+
      '<button class="ls-intent" type="button"><b></b><span></span><i>↗</i></button>'+
      '<button class="ls-original" type="button"><b>'+t('Saved','记录')+'</b><span></span><i>↗</i></button>'+
      '<div class="ls-summary"></div></div>'+
      '<div class="ls-inspect" hidden><div><b>'+t('Command details','指令详情')+'</b><button>'+t('Close','关闭')+' ×</button></div>'+
      '<pre tabindex="0"></pre></div></div>'
  };
}
const two=n=>String(n).padStart(2,'0');
const stamp=s=>two(Math.floor(s/60))+':'+two(Math.floor(s%60))+'.'+Math.floor(s*10)%10;
function bind(ui){
  const {t,$,all,signal,bench}=ui;
  const policy=$('.ls-policy'),example=$('.ls-example'),number=$('.ls-nav input');
  const prev=$('.ls-prev'),next=$('.ls-next'),verify=$('.ls-sweep'),fit=$('.ls-fit');
  const clock=$('.ls-clock'),legend=$('.ls-legend output'),counts=all('.ls-legend b');
  const row=$('.ls-row'),state=$('.ls-state strong'),feedback=$('.ls-state output');
  const stats=$('.ls-summary'),live=$('.ls-intent'),original=$('.ls-original');
  const dialog=$('.ls-inspect'),detail=$('.ls-inspect pre'),branches=names(t);
  const fields=[policy,example,number,prev,next,verify,fit];
  let info,labels,config,present=null,inputs,focused=true,i=-1,lastOrdinal=-1;
  const show=(el,x)=>{el.textContent=el.title=x};
  const plot=scatter($('.ls-display canvas'),t,signal,u=>{
    ui.pause();
    if(!u)return paint(present,config);
    show(state,'#'+u.tag);
    show(feedback,t('Type ','类型 ')+u.type+' · ('+xy(u)+') · '+Math.round(u.hp)+'/'+Math.round(u.max));
  });
  const kind=t({train:'Train',move:'Move',attack:'Attack',build:'Build',gather:'Gather',cast:'Cast',research:'Research'},
               {train:'生产',move:'移动',attack:'攻击',build:'建造',gather:'采集',cast:'施放',research:'研究'});
  for(const [n,name] of examples(t))example.add(new Option(n+' · '+name,n));
  example.add(new Option(t('Custom step','自选序号'),'other'));
  for(const el of fields)el.disabled=true;
  const bars=branches.map(name=>{
    const el=document.createElement('i');el.title=name;$('.ls-bars').append(el);return el;
  });
  const params=new URLSearchParams(location.search);
  function choose(n,reset=false){
    if(!info)return;
    const ordinal=Math.max(1,Math.min(info.count,Math.floor(Number(n))||1));
    const key=policy.value;
    if(location.hash==='#lambda-star'){
      const u=new URL(location.href);
      if(ordinal===mainStep)u.searchParams.delete('lambdaStep');else u.searchParams.set('lambdaStep',ordinal);
      if(key==='final')u.searchParams.delete('lambdaPolicy');else u.searchParams.set('lambdaPolicy',key);
      history.replaceState(null,'',u);
    }
    ui.start({policy:key,ordinal,reset});
    if(reset)$('.rv-end').click();
  }
  policy.onchange=()=>choose(number.value);
  example.onchange=()=>{
    if(example.value==='other'){number.focus();number.select();return}
    choose(example.value);
  };
  number.oninput=()=>ui.pause();
  number.onchange=()=>choose(number.value);
  number.onkeydown=e=>{if(e.key==='Enter')number.blur()};
  prev.onclick=()=>choose(+number.value-1);
  next.onclick=()=>choose(+number.value+1);
  verify.onclick=()=>choose(info.count,true);
  verify.title=t('Recompute all 1,460 decisions from the start','从头重算全部 1,460 次决策');
  row.onchange=()=>{ui.pause();i=Number(row.value);paint(present,config)};
  fit.onclick=()=>{focused=!focused;paint(present,config)};
  const closes=$('.ls-inspect button');
  let opener;
  function inspect(saved){
    if(!present)return;
    const arr=saved?present.recorded:present.intents;
    if(!arr||!arr[i])return;
    ui.pause();
    const obs=inputs.get(present.ordinal);
    const cmd=arr[i],ids=[cmd.unit_tag,cmd.target?.tag];
    const positions=obs.units.filter(r=>ids.includes(r[1])).map(([side,tag,type,x,y])=>({side,tag,type,x,y}));
    const name=saved?t('Saved Final command','Final 原记录'):t('Calculated command','实际计算的指令');
    show($('.ls-inspect b'),name+' · '+(i+1));
    detail.textContent=JSON.stringify({observation:present.ordinal,...(!saved&&present.by?{function:present.by[i]}:{}),
      command:cmd,observed:positions},null,2);
    opener=saved?original:live;
    dialog.hidden=false;detail.scrollTop=0;closes.focus({preventScroll:true});
  }
  live.onclick=()=>inspect(false);original.onclick=()=>inspect(true);
  closes.onclick=()=>{dialog.hidden=true;opener?.focus({preventScroll:true})};
  dialog.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closes.click()}};
  function brief(c){
    if(!c)return t('No command','无指令');
    const arg=c.ability_id||c.upgrade_id||c.unit_type;
    const to=c.target?.kind==='unit'?'#'+c.target.tag:c.target?xy(c.target):'';
    return (kind[c.kind]||c.kind)+(arg?' '+arg:'')+' · #'+c.unit_tag+(to?' → '+to:'');
  }
  const cmdCount=n=>n+t(n===1?' command':' commands',' 条指令');
  function value(e){
    if(e.rolling)return '#'+e.ordinal+' · '+cmdCount(e.intents.length);
    if(e.complete)return (e.match?t('Match','相同'):t('Different','有差异'))+' · '+cmdCount(e.intents.length);
    switch(labels.get(e.pos)?.index){
      case 0:return 't = '+e.input.seconds.toFixed(2)+' s';
      case 1:return e.memory+t(' remembered',' 个记忆对象');
      case 3:return 'phase = '+e.phase;
      case 4:return 'drone_target = '+e.notes.drone_target;
      case 5:return 'staging = ('+xy(e.notes.staging)+')';
      case 7:case 8:case 9:case 10:return 'out · '+cmdCount(e.count);
      case 12:case 14:return 'roles · '+e.roles;
      case 18:return 'army_mode = '+e.mode;
      case 19:return 'army_need = '+Number(e.notes.army_need).toFixed(2);
      default:return cmdCount(e.count);
    }
  }
  function paint(e,c){
    config=c;present=e;
    const n=e?.ordinal,obs=e&&inputs.get(n);
    if(e?.complete){
      bench.dataset.prefix=e.digest;
      bench.dataset.metrics=JSON.stringify([e.ordinal,e.same,e.total,e.first,e.empty]);
    }else{delete bench.dataset.prefix;delete bench.dataset.metrics}
    bench.dataset.observation=n||'';
    fit.setAttribute('aria-pressed',String(focused));
    fit.setAttribute('aria-label',focused?t('Show all points','显示全部观测点'):t('Focus on selected command','聚焦所选指令'));
    show(fit,focused?t('All points','全图'):t('Focus','聚焦'));
    show(clock,obs?(e.rolling?'#'+n+' · ':'')+stamp(obs.seconds):'');
    const points=[0,0,0];
    if(obs)for(const unit of obs.units)points[unit[0]]++;
    counts.forEach((b,j)=>show(b,obs?points[j]:'—'));
    show(legend,obs?t('Supply ','容量 ')+obs.resources[2]+' / '+obs.resources[3]:'');
    bars.forEach((b,j)=>b.dataset.status=e&&(j<e.leaf||e.complete)?'done':j===e?.leaf?'active':'');
    live.querySelector('b').textContent=c?.policy==='mid'?'Mid':'Final';
    const len=e?Math.max(e.intents.length,e.recorded?.length||0):0;
    if(n!==lastOrdinal)i=-1;
    lastOrdinal=n;
    if(i<0||i>=len){
      const diff=e?.equal?.findIndex(ok=>!ok)??-1;
      const target=e?.intents?.findIndex(cmd=>cmd.target)??-1;
      i=diff>=0?diff:Math.max(0,target);
    }
    if(len>1&&e?.complete&&row.dataset.for!==String(n)){
      i=e.equal.findIndex(m=>!m);
      if(i<0)i=Math.max(0,e.intents.findIndex(x=>x.target));
      row.dataset.for=String(n);
    }
    row.hidden=len<2;
    if(len>1){
      row.replaceChildren();
      for(let j=0;j<len;j++){
        const item=e.intents[j]||e.recorded?.[j];
        row.add(new Option((j+1)+'/'+len+' · '+kind[item.kind]+(e.equal?.[j]===false?' ≠':''),j));
      }
      row.value=i;
    }
    const cmd=e?.intents?.[i],ref=e?.recorded?.[i];
    live.disabled=!cmd;original.disabled=!ref;
    const pending=cmd&&i>=e.confirmed;
    show(live.querySelector('span'),!e?t('Ready to compute','等待计算'):!e.complete&&!cmd?t('No requests yet','尚无请求'):
      (pending?t('Pending · ','候选 · '):'')+brief(cmd));
    show(original.querySelector('span'),e?.complete?brief(ref):t('Compared after all 7 branches','待 7 个分支全部返回后核对'));
    original.dataset.match=!e?.complete?'':e.equal[i]===false?'different':'match';
    show(state,!e?t('Decision check','指令核对'):e.rolling?t('Computing prefix','计算前序步骤'):
      e.complete?(e.match?t('Exact match','完全一致'):t('Difference','有差异')):(e.leaf+1)+'/7 · '+branches[e.leaf]);
    state.dataset.result=e?.complete?String(e.match):'';
    show(feedback,!e?t('One input sequence · no engine','固定输入 · 无游戏引擎'):e.rolling?
      e.ordinal+' / '+c.ordinal+' · '+cmdCount(e.intents.length):
      e.complete?cmdCount(e.intents.length)+(e.match?'':t(' vs ',' 对照 ')+e.recorded.length):
      labels.get(e.pos).title+' · '+e.value);
    if(e&&e.stepsDone){
      const prefix=t('Matched ','一致 ')+e.same+'/'+e.stepsDone+t(' · both empty ',' · 双方为空 ')+e.empty;
      show(stats,prefix+' · '+cmdCount(e.total));
    }else show(stats,t('Select a point for its tag and coordinates.','点选任意观测点查看编号和坐标。'));
    plot(obs?{obs,e,idx:i,zoom:focused}:null);
  }
  return {
    files(data){
      return Object.fromEntries(Object.entries(data.code).map(([path,text])=>[path,{
        text,title:path.replace('policies/','').replace('prompts/tools/',''),link:source.replace('/tree/','/blob/')+'/'+path
      }]));
    },
    ready(data){
      info=data;
      for(const x of fields)x.disabled=false;
      bench.dataset.python=data.python;
      policy.value=params.get('lambdaPolicy')==='mid'?'mid':'final';
      const at=Number(params.get('lambdaStep')||mainStep);
      return {policy:policy.value,ordinal:Number.isInteger(at)&&at>=1&&at<=data.count?at:mainStep};
    },
    program(c){
      inputs=new Map();dialog.hidden=true;i=-1;lastOrdinal=-1;delete row.dataset.for;
      number.value=c.ordinal;
      prev.disabled=c.ordinal<=1;next.disabled=c.ordinal>=info.count;
      example.value=examples(t).some(x=>x[0]===c.ordinal)?c.ordinal:'other';
      const file='policies/'+c.policy+'/policy.py';
      const lines=stops(t,info.lines[c.policy]);
      labels=new Map(lines.map(([pos,title],index)=>[pos,{index,title}]));
      return {size:c.policy==='final'?t('Final · 4,240 lines','Final · 4,240 行'):t('Mid · 3,661 lines','Mid · 3,661 行'),file,lines};
    },
    received(e){if(e.input)inputs.set(e.ordinal,e.input)},
    resume(){dialog.hidden=true},
    value,paint
  };
}
export function mount(options){view(options,layout(options.tr))}
