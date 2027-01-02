import {criteria} from './criteria.js';
import {view} from '../program-view/view.js?v=line2';
import {program,line,status,describe,angle} from './guide.js';
import {prepare} from './scene.js';

const url=f=>new URL(f,import.meta.url);
const repo='https://github.com/sunyuan1111/go2-hl/blob/c900d51a3d4314f53b402c1e0dc22e63c82f83ac/';
function setup(ui,make){
  const {$,t}=ui;
  const course=$('.lidar-course'),seed=$('.lidar-seed'),eye=$('.lidar-eye'),show=$('.lidar-show');
  const clock=$('.lidar-time'),decision=$('.lidar-decision'),next=$('.lidar-next');
  const range=$('.lidar-range'),direction=$('.lidar-dir'),location=$('.lidar-x'),points=$('.lidar-pts');
  const scores=$('.lidar-score'),card=$('.lidar-card');
  const controls=[course,seed,eye,show,next];
  const entries={
    corridor_3box:t('3 boxes','三箱走廊'),slalom_5box:t('5-box slalom','五箱绕行'),
    corridor_deadend:t('Dead end','封闭走廊'),clear:t('Clear','空场'),box:t('Box','箱子'),
    pole:t('Pole','立柱'),low:t('Low block','矮障碍'),gap:t('Gap','间隙'),clutter:t('Clutter','杂物'),
    loss:t('Scan loss','丢失扫描'),manual:t('Manual stop','手动停车')
  };
  let sim,info,frame,prev,scan,lastScan,sources;
  function scoreCard(c,f){
    const labels={
      contact:t('Contact','碰撞'),tilt:t('Peak tilt','最大倾角'),speed:t('End speed','最终速度'),
      overshoot:t('Drift','停车偏移'),status:t('Stop mode','停车模式'),x:t('Final X','最终 X'),
      delay:t('Loss to halt','失联至停车'),lateral:t('Max |Y|','最大 |Y|')
    };
    const units={tilt:'°',speed:' m/s',overshoot:' m',x:' m',delay:' s',lateral:' m'};
    const row=(text,actual,goal,ok)=>{
      const r=document.createElement('div');
      if(ok===false)r.className='miss';
      for(const item of [text,actual,goal]){
        const a=document.createElement('span');a.textContent=item;r.append(a);
      }
      return r;
    };
    card.replaceChildren(row(t('Check','判定项'),t('Actual','实测'),t('Required','通过条件')));
    for(const [key,v,op,n,ok] of criteria(c,f.result)){
      const value=x=>key==='status'?status(x,t):key==='contact'?(x?t('Yes','有'):t('No','无')):x.toFixed(3)+units[key];
      card.append(row((ok?'✓ ':'✕ ')+labels[key],value(v),(op==='='?'':op+' ')+value(n),ok));
    }
  }
  scores.onclick=()=>{
    card.hidden=!card.hidden;scores.setAttribute('aria-expanded',String(!card.hidden));
    scores.textContent=card.hidden?t('Score','判定明细'):t('Close','关闭');
  };
  function pick(){
    const index=info.cases.findIndex(c=>c.kind===course.value&&c.seed===Number(seed.value));
    return {index:index<0?0:index};
  }
  function change(){
    const u=new URL(window.location.href);
    u.searchParams.set('lidarCourse',course.value);u.searchParams.set('lidarSeed',seed.value);
    history.replaceState(null,'',u);ui.start(pick());
  }
  course.onchange=seed.onchange=change;
  show.onclick=()=>{const on=show.getAttribute('aria-pressed')!=='true';show.setAttribute('aria-pressed',on);sim.scan(on)};
  eye.onchange=()=>sim.camera(eye.value);
  next.onclick=()=>ui.forwardTo(e=>e.pos===78||e.last);
  for(const item of controls)item.disabled=true;
  return {
    files(data){
      sources=Object.fromEntries(Object.entries(data.files).map(([key,text])=>[key,{text,link:repo+key}]));
      return sources;
    },
    ready(data){
      info=data;sim=make(info);
      for(const item of controls)item.disabled=false;
      if(sim.flat)eye.remove(0);
      const params=new URLSearchParams(window.location.search);
      for(const [key,text] of Object.entries(entries))course.add(new Option(text,key));
      for(const k of [...new Set(info.cases.map(c=>c.seed))])seed.add(new Option(String(k),k));
      course.value=params.get('lidarCourse')||'corridor_3box';
      seed.value=params.get('lidarSeed')||'813701';
      return pick();
    },
    program({index}){
      frame=prev=scan=lastScan=null;
      const c=info.cases[index];
      course.value=c.kind;seed.value=c.seed;
      $('.lidar-info').textContent='μ '+c.mu.toFixed(2)+'   ·   '+t('Delay ','延迟 ')+c.delay*2+' ms   ·   '+t('Dropout ','丢点 ')+(c.loss*100).toFixed(1)+'%';
      return program(t);
    },
    sourceLine:line,
    statement(pos,key){
      const n=line(pos),start=({88:87,243:142,343:40,211:110})[pos]||n;
      return sources[key].text.split('\n').slice(start-1,n).map(s=>s.trim()).join('\n');
    },
    value:e=>describe(e,t),
    received(e){
      if(e.frame){
        prev=frame?.u;frame=e.frame;
        lastScan=scan;
        if(frame.scan)scan=frame.scan;
      }
      e.frame=frame;e.previous=prev;
      const old=scan?.tick===frame.tick-1&&e.pos===76;
      e.scan=old?lastScan:scan;
      const fresh=e.scan?.tick===frame.tick-1;
      e.upto=fresh?e.option+1:e.scan?.options.length||0;
      if(e.pos===96)e.upto=e.scan?.options.length||0;

    },
    delay(){return 13},
    paint(e,cfg){
      if(!cfg)return;
      const c=info.cases[cfg.index],f=e?.frame,p=e?.pos;
      const u=f?.u,old=e?.previous,after=p===96;
      const body=f?(after?f.end:f.start):info.home;
      const used=e?.scan,closed=e?.last;
      const calculating=p===76||p===78||[143,146,211,221].includes(p);
      const heading=calculating?old?.[3]:u?.[3];
      const candidate=p===211?[e.a,e.b]:null;
      sim.render({body,boxes:c.boxes,yaw:u?.[0]||0,scan:used,upto:e?.upto||0,candidate,heading});
      const n=calculating?old?.[1]||0:u?.[1]||0;
      clock.textContent=((f?.now||0)+(after?.002:0)).toFixed(3)+' s';
      decision.textContent=closed?(f.pass?t('Pass','通过'):t('Fail','未通过'))+' · '+status(n,t):
        f?.contact?t('Contact','发生碰撞'):status(n,t);
      decision.dataset.result=closed?(f.pass?'ok':'fail'):f?.contact?'fail':'';
      next.disabled=!!closed||!!(f&&Math.ceil(f.tick/50)/10>=c.blind);
      if(closed&&scores.hidden){scoreCard(c,f);scores.hidden=false}
      if(!closed&&!scores.hidden){scores.hidden=true;if(!card.hidden)scores.click()}
      const dist=p===76||p===78?old?.[6]:u?.[6];
      const stale=used&&(f.tick-1-used.tick)*.002>.25;
      location.textContent=body[3].toFixed(2)+' m';
      points.textContent=stale?'—':used?String(used.pts.length/2):'—';
      range.textContent=stale||dist==null||dist===6?'—':dist.toFixed(2)+' m';
      direction.textContent=candidate?e.a+'°':heading==null?'—':angle(heading);
      $('.lidar-label').textContent=candidate?t('Candidate','候选角'):t('Heading goal','期望航向');
      $('.lidar-foot').title=closed?'X, Y, tilt, lateral, contact, status, halt, overshoot, speed\n'+f.result.join(' · '):'';
      ui.bench.dataset.frame=String(f?.tick||0);
    }
  };
}

export async function mount(context){
  const {tr:t,signal,panel}=context;
  const canvas=document.createElement('canvas');canvas.className='lidar-canvas';
  canvas.ariaLabel=t('A Go2 walking among obstacles and projected laser returns','Go2 穿过障碍物，显示激光回波投影');
  const make=await prepare(canvas,signal);
  if(signal.aborted)return;
  const select=(key,title,body='')=>'<select class="lidar-'+key+'" aria-label="'+title+'">'+body+'</select>';
  const options=['follow','top','wide'].map((key,j)=>'<option value="'+key+'">'+
    [t('Follow','跟随'),t('Top','俯视'),t('Course','全场')][j]+'</option>').join('');
  const metric=(key,text)=>'<div><small class="lidar-'+key+'-name">'+text+'</small><output class="lidar-'+key+'"></output></div>';
  view(context,{
    id:'go2-lidar',worker:url('worker.js'),style:url('style.css'),link:repo+'real/arena_long.cpp',
    cycles:true,followFiles:true,chunk:512,
    traceNote:t('Live samples every 10th control tick and the last one. Each scan includes every scored direction. The gait trace follows the front left leg.','每十个控制周期取样一次，并记录末帧。每次扫描保留所有已评分的方向。步态部分跟踪左前腿。'),
    loading:t('Loading the C++ controller and MuJoCo 3.10…','正在加载 C++ 控制器与 MuJoCo 3.10…'),
    note:t('Simulation · Blue dots show scan returns, green rays show clearance and the orange arrow shows where to turn. Step through a scan to compare directions.',
      '仿真 · 蓝点表示扫描回波，绿线表示通行空间，橙色箭头表示转向。单步查看每个方向的评分。'),
    top:'<strong class="lidar-title">Go2 · LiDAR</strong>'+select('course',t('Course','场景'))+select('seed',t('Seed','种子')),
    html:'<div class="lidar-scene"><div class="lidar-top"><output class="lidar-time"></output>'+
      '<button class="lidar-show" aria-pressed="true">'+t('Scan','扫描')+'</button>'+select('eye',t('Camera','视角'),options)+'</div>'+
      '<div class="lidar-card" hidden></div><div class="lidar-low"><output class="lidar-decision"></output><button class="lidar-next">'+t('Next scan','下次扫描')+' ↦</button>'+
      '<button class="lidar-score" aria-expanded="false" hidden>'+t('Score','判定明细')+'</button></div></div>'+
      '<div class="lidar-foot"><div class="lidar-row">'+metric('x',t('Forward X','位置 X'))+metric('pts',t('Returns','回波数'))+
      metric('range',t('Front','前方净空'))+metric('dir','<span class="lidar-label"></span>')+'</div><div class="lidar-info"></div></div>',
    bind(ui){
      panel.querySelector('.lidar-scene').prepend(canvas);
      return setup(ui,make);
    }
  });
  context.onFrame?.();
}
