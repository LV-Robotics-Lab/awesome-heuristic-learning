import {view} from '../program-view/view.js?v=rulf1';
import {load} from './assets.js';
import {pinned} from './pin.js';
import {prepare} from './scene.js';
import {line,statement} from './operations.js';
import {adjust,program,verdict,value,f,fmtTime,signed} from './guide.js';
import {titles,modes,branches,variants,config,variant,rows,project,select,urlFor} from './config.js';
import {score,input,signals} from './inspect.js';

const src='https://github.com/amingclawdev/rulf-go2-lab/';
const words=t=>({input:t('Trial setup','试验设置'),signals:t('Sensors & motors','传感器与电机'),score:t('Score','判分')});
const render={input,signals,score};
const text=(el,s)=>{if(el.textContent!==s)el.textContent=s};
const drop=(key,label)=>'<select class="rf-'+key+'" aria-label="'+label+'" disabled></select>';
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
function layout(t,bind){
  const lenses={follow:t('Follow','跟随'),side:t('Side','侧面'),above:t('Above','俯视')};
  const items=(k,names)=>Object.entries(names).map(([v,label])=>'<button data-'+k+'="'+v+'">'+label+'</button>').join('');
  return {id:'rulf-go2',noteId:'rulf-go2',link:src+'tree/'+pinned.sha,
    worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    loading:t('Loading Go2 and its Python controller…','加载 Go2 和 Python 控制器…'),
    note:t('Rulf Go2 Lab · MuJoCo. Compare A and B at the same cutoff, then try the later decision on C.',
      'Rulf Go2 Lab · MuJoCo 仿真。固定阈值对比 A 和 B，然后在 C 尝试延后决策。'),
    cycles:true,cyclesPerFrame:6,showInitial:true,chunk:1200,seekChunk:488,followFiles:true,bind,
    traceNote:t('Each row is an actual Python call or completed statement in this control cycle. Select a visit to see its pose and readings. Repeated calls on the same path are counted together.',
      '每行对应当前控制周期内的实际调用或已完成的语句。点选可回看该次姿态与读数。连续相同路径的调用合并计数。'),
    top:'<strong class="go2-title">Go2</strong>'+drop('trial',t('Starting condition','起始条件'))+drop('mode',t('Decision rule','决策规则')),
    html:'<div class="rf-field">'+
      '<canvas class="rf-world" aria-label="'+t('Simulated Go2 and lateral force','Go2 仿真姿态与侧推')+'"></canvas>'+
      '<div class="rf-top"><output class="rf-time">0.000 s</output><output class="rf-effect"></output>'+
        '<select class="rf-view" aria-label="'+t('Camera','相机')+'">'+Object.entries(lenses).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select>'+
        '<button class="rf-center" aria-label="'+t('Reset camera','重置相机')+'">⌖</button></div>'+
      '<div class="rf-bottom"><button class="rf-about" data-open="input"></button>'+
        '<div class="rf-jump">'+items('jump',{first:t('Push 1','侧推 1'),decision:t('Decision','决策'),second:t('Push 2','侧推 2')})+'</div></div>'+
      '<div class="rf-thinking" hidden>'+t('Preparing the trial…','正在准备试验…')+'</div></div>'+
      '<div class="rf-hud">'+
        '<div class="rf-choices">'+
          '<div class="rf-tune"><label>'+t('Cutoff','阈值')+'<output class="rf-cut-value"></output><input type="range" class="rf-cut" min="535" max="556" value="546" aria-label="'+t('Pitch rate change cutoff, mrad/s','俯仰角速度变化阈值，毫弧度每秒')+'"></label>'+
          '<div class="rf-buttons">'+items('cut',{535:535,546:546,556:556})+'</div></div>'+
          '<div class="rf-fixed" hidden><span></span><button class="rf-restore">'+t('Try the pitch rule','尝试俯仰规则')+'</button></div>'+
          '<div class="rf-pair" hidden><label>'+t('Pair','配对')+drop('pair-index',t('Start pair in archive','档案配对编号'))+'</label>'+
            '<div class="rf-buttons">'+items('push',{0:t('No push','无推力'),1:t('Two pushes','两次侧推')})+'</div></div>'+
        '</div>'+
        '<div class="rf-read">'+
          ['travel','delta','choose','judge'].map((k,i)=>'<button class="rf-'+k+'" data-open="'+(i===3?'score':'signals')+'"><small></small><strong>—</strong></button>').join('')+
        '</div></div>'+
      '<aside class="rf-panel" role="region" hidden><header><strong></strong>'+
        '<button class="rf-close" aria-label="'+t('Close','关闭')+'">×</button></header><div></div></aside>'
  };
}

function connect(ui,renderer,refs){
  const {$,all,t,signal}=ui,names=titles(t),policies=modes(t);
  const trial=$('.rf-trial'),rule=$('.rf-mode'),world=$('.rf-world'),angle=$('.rf-view'),pair=$('.rf-pair-index');
  const tuning=$('.rf-tune'),slider=$('.rf-cut'),headline=$('.rf-cut-value'),fixed=$('.rf-fixed'),pairing=$('.rf-pair');
  const time=$('.rf-time'),effect=$('.rf-effect'),about=$('.rf-about'),thinking=$('.rf-thinking');
  const cards=['travel','delta','choose','judge'].map(k=>$('.rf-'+k));
  const drawer=$('.rf-panel'),shut=$('.rf-close');
  let c,files,last,shown,board,opened,sourceKind;
  let manual=false;
  const read=(i,k,v,ok=null)=>{
    const card=cards[i];text(card.firstElementChild,k);text(card.lastElementChild,v);
    card.dataset.ok=ok==null?'':String(!!ok);
    card.title=k+' · '+v+' · '+words(t)[card.dataset.open];
  };
  function hide(back=false){
    if(drawer.hidden)return;
    drawer.hidden=true;
    if(back)opened?.focus({preventScroll:true});
    opened=null;
  }
  function open(button,k){
    if(!shown)return;
    ui.pause();
    const label=words(t)[k];opened=button;
    drawer.setAttribute('aria-label',label);
    text(drawer.querySelector('header strong'),label+' · '+titles(t)[variant(c)]);
    drawer.querySelector('div').innerHTML=render[k](t,shown.state,c,refs);
    drawer.hidden=false;drawer.scrollTop=0;
    shut.focus({preventScroll:true});
  }
  for(const btn of all('.rulf-go2 [data-open]'))btn.onclick=()=>open(btn,btn.dataset.open);
  shut.onclick=()=>hide(true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!drawer.hidden){e.preventDefault();e.stopPropagation();hide(true)}
  },{signal,capture:true});
  function run(q){
    if(!c)return;
    hide();history.replaceState(null,'',urlFor(new URL(location.href),q));ui.start(q);
  }
  trial.onchange=()=>run(select(trial.value,c));
  rule.onchange=()=>run({...c,mode:rule.value});
  pair.onchange=()=>run({...c,row:Number(pair.value)+(c.row%2)});
  for(const btn of all('[data-push]'))btn.onclick=()=>run({...c,row:(c.row&~1)+Number(btn.dataset.push)});
  for(const btn of all('[data-cut]'))btn.onclick=()=>run({...c,cut:Number(btn.dataset.cut)});
  $('.rf-restore').onclick=()=>run({...c,mode:'R35'});
  function setThreshold(v){
    text(headline,String(v));
    for(const b of all('.rf-tune [data-cut]'))pressed(b,Number(b.dataset.cut)===v);
  }
  slider.oninput=()=>{ui.pause();setThreshold(Number(slider.value))};
  slider.onchange=()=>run({...c,cut:Number(slider.value)});
  angle.onchange=()=>board.view(angle.value);
  $('.rf-center').onclick=()=>board.view(angle.value);
  for(const btn of all('.rf-jump button'))btn.onclick=()=>{
    hide();
    const which=btn.dataset.jump;
    ui.seekTo(e=>{
      if(which!=='decision')return e.op==='force'&&e.items[0]===e.state.input.at[which==='first'?0:1];
      return ['delta','later','action','middle','raw'].includes(e.op)||
        e.op==='archive'&&e.items[1]!==0||e.op==='imu'&&e.items[0]>=3760;
    });
  };
  function configure(next){
    hide();c=next;shown=last=null;
    const k=variant(c),archive=c.scene==='pair',pitch=c.mode==='R35';
    trial.value=k;
    if(sourceKind!==archive){
      rule.replaceChildren(...(archive?variants:branches).map(x=>new Option(policies[x],x)));
      sourceKind=archive;
    }
    rule.value=c.mode;
    tuning.hidden=!pitch;pairing.hidden=!archive;fixed.hidden=archive||pitch;
    if(archive){
      if(pair.dataset.collection!==k){
        pair.replaceChildren(...rows(k).map(n=>new Option('#'+(n>>1),String(n))));
        pair.dataset.collection=k;
      }
      pair.value=String(c.row&~1);
      for(const b of all('.rf-pair [data-push]'))pressed(b,Number(b.dataset.push)===c.row%2);
    }else if(pitch){
      slider.value=String(c.cut);setThreshold(c.cut);
    }else{
      const note={
        early:t('V29 proposes an early correction.','V29 尝试提前纠偏。'),
        later:t('Test the next legal opening.','测试下一次合法机会。'),
        keep:t('Keep the original gait.','保留原始步态。'),
        3:t('Steer for 416 ms.','调整方向 416 毫秒。'),
        4:t('Lift by up to 8 mm.','额外抬腿至多 8 毫米。'),
        wait:t('Ask again after 4 ms.','延迟 4 毫秒后重新判断。')
      };
      text(fixed.firstElementChild,note[c.mode]);
    }
    const steady=archive&&!(c.row%2);
    text($('[data-jump="first"]'),steady?t('Time 1','时刻 1'):t('Push 1','侧推 1'));
    text($('[data-jump="second"]'),steady?t('Time 2','时刻 2'):t('Push 2','侧推 2'));
    ui.note(archive?
      t('Rulf Go2 Lab · Round 37 in MuJoCo. Keep the pair fixed to compare the same start with and without the two lateral forces.',
        'Rulf Go2 Lab · 第 37 轮 MuJoCo 仿真。固定配对编号即可比较同一起点有无两次侧推。'):
      t('Rulf Go2 Lab · MuJoCo. Compare A and B at the same cutoff, then try the later decision on C.',
        'Rulf Go2 Lab · MuJoCo 仿真。固定阈值对比 A 和 B，然后在 C 尝试延后决策。'));
  }
  function paint(e){
    shown=e;thinking.hidden=!!e;
    if(!e){
      text(time,'0.000 s');text(effect,'');text(about,'');
      for(const el of cards){text(el.firstElementChild,'');text(el.lastElementChild,'—');el.dataset.ok=''}
      return;
    }
    const s=e.state,z=s.result,{input:d,force}=s;
    board.draw(s);text(time,fmtTime(s.time));
    const undo=[0,1].find(i=>s.time>=d.at[i]*2+600&&s.time<=d.at[i]*2+900);
    const peak=Math.max(...(s.peaks?.slice(1,3)??[0]));
    const point=s.intervention||s.decision;
    const explain=s.delta?t('Δ pitch rate','俯仰角速差'):t('Pitch rate','俯仰角速度');
    const reading=s.delta?s.delta[0]:s.imu?s.imu[4][1]*1000:null;
    let status=force?'Y '+signed(force,1)+' N':
      z?verdict(z.passed,t)+' · '+z.metrics.forward_mm+' mm':
      undo!=null?t('Recovery ','恢复 ')+(undo+1)+' · '+Math.ceil(peak*1000)+' mrad':
      point&&s.time-point[0]<280?adjust(point[1],t):'';
    text(effect,status);effect.hidden=!status;
    effect.dataset.type=force?'push':z?z.passed?'ok':'failed':'check';
    text(about,(d.rise?d.rise+t(' mm step',' 毫米台阶'):t('Flat','平地'))+' · μ '+f(d.friction,2)+' ↗');
    about.title=words(t).input;
    read(0,t('Travel','前进'),(z?z.metrics.forward_mm:f(s.q[0]*1000))+' mm');
    read(1,explain,reading==null?'—':signed(reading)+' mrad/s');
    read(2,t('Decision','决策'),point?adjust(point[1],t):s.time>3760?t('No change','无改动'):'—');
    const check=s.peaks&&(s.time>=d.at[0]*2+600);
    read(3,t('Score ↗','判分 ↗'),z?verdict(z.passed,t):check?Math.ceil(1000*peak)+' mrad':'—',z?!!z.passed:null);
  }
  function wait(){
    if(!shown)return 1;
    if(shown.op==='start')return 245;
    if(shown.op==='force'&&shown.state.force)return 330;
    if(['delta','later','middle','raw'].includes(shown.op))return 530;
    if(shown.op==='action'||shown.op==='archive'&&shown.items[1])return 500;
    return shown.state.force?34:5;
  }
  return {
    files(info){
      files=Object.fromEntries(Object.entries(info.src).map(([path,text])=>[path,{text,link:src+'blob/'+pinned.sha+'/'+path}]));
      return files;
    },
    ready(info){
      board=renderer(info.model,world);
      const group=t=>{const g=document.createElement('optgroup');g.label=t;trial.append(g);return g};
      const a=group(t('Three starts','三种开局')),b=group(t('Paired tests','配对试验'));
      for(const [k,v] of Object.entries(names))(k.length===1?a:b).append(new Option(v,k));
      for(const el of [trial,rule,pair])el.disabled=false;
      return config(location.search);
    },
    sourceLine:line,statement:pos=>statement(files,pos),
    program(x){configure(x);return program(c,t)},
    value(e){return value(e,t)},
    received(e){e.state=last=project(e,last)},
    paint(e,x){if(x)paint(e)},
    resume:()=>hide(),delay:wait
  };
}

export async function mount(options){
  const canvas=document.createElement('canvas');
  const [render,refs]=await Promise.all([prepare(canvas,options.signal),load('references.bin',options.signal)]);
  if(options.signal.aborted)return;
  const scene=(model,placeholder)=>{
    canvas.className=placeholder.className;
    canvas.setAttribute('aria-label',placeholder.getAttribute('aria-label'));
    placeholder.replaceWith(canvas);
    return render(model);
  };
  return view(options,layout(options.tr,ui=>connect(ui,scene,refs)));
}
