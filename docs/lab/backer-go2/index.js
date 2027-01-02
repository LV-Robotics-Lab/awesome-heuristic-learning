import {view} from '../program-view/view.js';
import {link,policy} from './source.js';
import {lines} from './trace.js';
import {program} from './guide.js';
import {prepare} from './scene.js';

const id='backer-go2';
const url=path=>new URL(path,import.meta.url);
const number=(n,d=2,unit=' m')=>n==null?'—':n.toFixed(d)+unit;
const angle=n=>number(n==null?null:n*180/Math.PI,1,'°');
const put=(node,text)=>{if(node.textContent!==text)node.textContent=text};

function buildScore(card,r,t){
  const three=r.regime==='ood_3leg',lat=three?.75:.55,prog=three?1.8:3.2,yaw=three?24:18;
  const row=(what,value,limit,ok=true)=>{
    const d=document.createElement('div');
    if(!ok)d.className='bk-miss';
    for(const text of [what,value,limit]){
      const span=document.createElement('span');span.textContent=text;d.append(span);
    }
    return d;
  };
  const hit=reason=>!r.reasons.includes(reason);
  card.replaceChildren(row(t('Check','评测项'),t('Measured','结果'),t('Required','通过条件')),
    row(t('Torso height','最低身高'),number(r.min_z_m,3),'≥ 0.165 m',hit('torso_collapse_z')),
    row(t('Peak tilt','最大倾角'),number(Math.max(r.max_roll_deg,r.max_pitch_deg),1,'°'),'≤ 42°',hit('roll_capsize')&&hit('pitch_flip')),
    row(t('Progress','前进距离'),number(r.path_x_m,3),'≥ '+number(prog),hit('insufficient_distance')),
    row(t('Side drift','横向偏移'),number(Math.abs(r.lat_err_m),3),'≤ '+number(lat),hit('lateral_drift')),
    row(t('Yaw · mean / end','平均 / 末航向误差'),number(r.mean_yaw_err_deg,2,'°')+' / '+number(r.final_yaw_err_deg,2,'°'),'≤ '+yaw+'° / '+(yaw+4)+'°',hit('heading_drift')));
}
function setup({$,t,bench,start,seekTo,walkingPicker},make){
  $('.bk-picker').replaceWith(walkingPicker(id));
  const seed=$('.bk-seed'),mode=$('.bk-mode'),eye=$('.bk-eye'),jump=$('.bk-jump');
  const badge=$('.bk-badge'),clock=$('.bk-time'),score=$('.bk-score'),card=$('.bk-card');
  const track=$('.bk-progress'),drift=$('.bk-drift'),estimate=$('.bk-estimate');
  const yaw=$('.bk-yaw'),label=$('.bk-info'),turn=$('.bk-turn');
  const url=new URL(location.href),wanted=Number(url.searchParams.get('backerSeed'));
  let scene,raw,historyData=[],goal=389;
  const config=()=>({seed:Number(seed.value)});
  function choices(){
    const fault=mode.value==='fault';
    seed.replaceChildren();
    for(let i=0;i<(fault?24:100);i++){
      const n=i+(fault?2000:1000);
      seed.add(new Option('#'+n,n));
    }
  }
  function restart(){
    score.hidden=card.hidden=true;
    const current=new URL(location.href);
    current.searchParams.set('backerSeed',seed.value);history.replaceState(history.state,'',current);
    start(config());
  }
  mode.onchange=()=>{choices();restart()};
  seed.onchange=restart;
  eye.onchange=()=>scene.camera(eye.value);
  jump.onclick=()=>seekTo(e=>lines[e.pos-1]===goal);
  score.onclick=()=>{
    card.hidden=!card.hidden;
    score.setAttribute('aria-expanded',String(!card.hidden));
    put(score,card.hidden?t('Score','得分明细'):t('Close','关闭'));
  };
  return {
    files(data){raw=data.raw;return raw},
    ready(data){
      scene=make(data);
      if(scene.flat)eye.hidden=true;
      mode.value=wanted>=2000&&wanted<=2023?'fault':'holdout';choices();
      if([...seed.options].some(o=>Number(o.value)===wanted))seed.value=String(wanted);
      for(const el of [seed,mode,eye])el.disabled=false;
      return config();
    },
    program(){historyData=[];return program(t)},
    sourceLine(pos){return lines[pos-1]},
    statement(pos,path){return raw[path].text.split('\n')[lines[pos-1]-1].trim()},
    value(e){return e.last?(e.frame.result.pass?t('Pass','通过'):t('Fail','未通过')):e.value},
    received(e){
      const f=e.frame;
      if(!historyData.length||lines[e.pos-1]===469)historyData.push(f.pose);
    },
    paint(e,c){
      if(!e){
        jump.disabled=true;
        put(clock,'0.000 s');put(label,'');
        for(const item of [track,drift,estimate,yaw,turn])put(item,'—');
        badge.hidden=score.hidden=card.hidden=true;
        return;
      }
      const f=e.frame,r=f.result,field=f.field,three=c.seed>=2000;
      scene.render(f,historyData);bench.dataset.tick=String(Math.round(f.t*500));
      put(clock,number(f.t,3,' s'));
      put(label,'μ '+number(field.mu,2,'')+' · '+number(field.payload,2,' kg')+' · '+number(field.delay,0,' ms'));
      put(track,number(f.path,2));put(drift,number(f.drift,3));
      put(estimate,number(f.estimated,3));put(yaw,angle(f.yaw));
      put(turn,number(f.steer,2,' rad/s'));
      const recent=f.pulse&&f.t-f.pulse.t<=.36;
      const jumpFault=three&&!f.disabled;
      goal=jumpFault?466:f.pulse?395:389;
      jump.disabled=false;
      jump.hidden=!!r||f.pulse?.index===2;
      put(jump,(jumpFault?t('Leg loss','断电'):t('Push ','侧推 ')+(f.pulse?2:1))+' ↦');
      badge.hidden=false;
      badge.dataset.kind=r?(r.pass?'pass':'fail'):recent?'kick':f.disabled?'fault':'';
      put(badge,r?(r.pass?t('Pass','通过'):r.fall_time!=null?t('Fall','摔倒'):t('Miss','未达标')):
        recent?t('Push ','侧推 ')+f.pulse.index+' · '+number(Math.hypot(...f.pulse.delta),2,' m/s'):
        f.dead!=null?t('Three-leg gait','三足步态'):f.disabled?t('FR motor off','右前腿断电'):
        t('Target ','目标 ')+number(f.speed,2,' m/s'));
      if(r&&score.hidden){score.hidden=false;buildScore(card,r,t)}
      if(!r){
        if(!card.hidden)score.click();
        score.hidden=true;
      }
    }
  };
}
export async function mount(context){
  const {tr:t,signal}=context;
  const canvas=document.createElement('canvas');
  canvas.setAttribute('aria-label',t('Unitree Go2 stepping onto tilted slabs under two sideways pushes',
    '宇树 Go2 跨越倾斜踏板并遭受两次侧推'));
  const make=await prepare(canvas,signal);
  if(signal.aborted)return;
  const select=(cls,title,options=[])=>'<select class="bk-'+cls+'" aria-label="'+title+'" disabled>'+
    options.map(([v,n])=>'<option value="'+v+'">'+n+'</option>').join('')+'</select>';
  const metric=(cls,label)=>'<div><small>'+label+'</small><output class="bk-'+cls+'"></output></div>';
  view(context,{
    id,worker:url('worker.js'),style:url('style.css'),link:link+policy,
    cycles:true,followFiles:true,cyclesPerFrame:4,chunk:1550,seekChunk:1250,showInitial:true,delay:8,
    loading:t('Loading Go2, the frozen Python policy and MuJoCo 4.2…','正在加载 Go2、冻结的 Python 策略和 MuJoCo 4.2…'),
    note:t('Teal points along the target heading. Red marks a sudden velocity change. Compare measured drift with the estimate from delayed sensors. Drag to orbit.',
      '青色箭头指向目标航向，红色标记突发的速度变化。比较实测偏移和策略根据延迟传感器做出的估计。拖动可旋转视角。'),
    traceNote:t('Each cycle calls the Python policy once and normally advances MuJoCo twice. Select a visit to inspect that leg and its result.',
      '每轮调用一次 Python 策略，常规情况下推进两次 MuJoCo。选择一次调用，查看对应腿及结果。'),
    top:'<span class="bk-picker"></span>'+
      select('mode',t('Test','测试'),[['holdout',t('Holdout','留出集')],['fault',t('Leg loss','断电测试')]])+
      select('seed',t('Seed','种子')),
    html:'<div class="bk-scene"><div class="bk-top"><output class="bk-time"></output>'+
      select('eye',t('View','视角'),[['track',t('Follow','跟随')],['top',t('Top','俯视')],['course',t('Course','全景')]])+
      '</div><div class="bk-card" hidden></div><div class="bk-low"><output class="bk-badge" hidden></output>'+
      '<button class="bk-jump" disabled></button><button class="bk-score" aria-expanded="false" hidden>'+t('Score','得分明细')+'</button></div></div>'+
      '<div class="bk-readings"><div class="bk-row">'+metric('progress',t('Progress','前进距离'))+metric('drift',t('Side drift','横向偏移'))+
      metric('estimate',t('Policy estimate','策略估计'))+metric('yaw',t('Yaw error','航向误差'))+'</div>'+
      '<div class="bk-bottom"><span class="bk-info"></span><span>'+t('Steer','转向')+' <output class="bk-turn"></output></span></div></div>',
    bind(ui){
      ui.$('.bk-scene').prepend(canvas);
      return setup(ui,make);
    }
  });
  context.onFrame?.();
}
