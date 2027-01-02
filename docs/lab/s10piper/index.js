import {view} from '../program-view/view.js?v=line2';
import {stage} from './stage.js';
import {listing,deg,fmt,value} from './program.js';

const release='https://github.com/Ytydt-Reuz/heuristic-learning-s10piper/tree/28fbd5e117419906d35743f1d8ffe5d4e6b76558';
const choices=t=>({
  descent:t('Down · 10 s','下楼 · 10 秒'),short:t('Down · 8 s','下楼 · 8 秒'),
  ascent:t('Upstairs','上楼'),ramp_up:t('Uphill · 30°','上坡 · 30°'),ramp_down:t('Downhill · 30°','下坡 · 30°'),
  left:t('Sidestep left','向左横移'),right:t('Sidestep right','向右横移'),
  cw:t('Turn right','向右转'),ccw:t('Turn left','向左转'),forward:t('Forward','前进'),backward:t('Reverse','后退'),
  reach:t('Reach','原地伸臂'),carry:t('Reach & drive','边走边伸臂')
});
function read(menu){
  const q=new URLSearchParams(location.search),key=q.get('lesson');
  const lesson=Object.hasOwn(menu,key)&&key!=='short'?key:'descent';
  const short=lesson==='descent'&&q.get('drive')==='8';
  const version=q.get('version')==='initial'?'initial':'selected';
  return {lesson,short,version};
}
function populate(sel,map,chosen){
  for(const [k,v] of Object.entries(map))sel.add(new Option(v,k));
  sel.value=chosen;
}
function milestone(lesson,t){
  if(lesson==='ascent')return [t('Check pitch','查俯仰角'),e=>e.cycle===2201&&e.pos===2154];
  if(lesson==='descent')return [t('At 8 s of driving','驱动满 8 秒'),e=>e.cycle===1761&&e.pos===1149];
  if(lesson==='reach'||lesson==='carry')return [t('Arm update','看机械臂'),e=>e.cycle>=361&&e.pos===3159];
  if(['left','right'].includes(lesson))return [t('Lift a pair','看抬腿'),e=>e.cycle>=303&&e.pos===2086];
  if(['ccw','cw'].includes(lesson))return [t('Turn','看转弯'),e=>e.cycle>=436&&e.pos===2100];
  if(lesson.startsWith('ramp'))return [t('On the slope','看坡度补偿'),e=>e.cycle>=1140&&e.pos===2077];
  return [t('First request','首次驱动'),e=>e.cycle===161&&e.pos===1149];
}
function note({lesson},t){
  if(lesson==='ascent')return t(
    'At tick 2,201 the climb checks for −30° to −8°. Step once to see whether it freezes the targets. Try the initial parameters on the same stairs.',
    '第 2,201 拍检查俯仰角是否在 −30° 到 −8° 之间。单步一次看它是否冻结目标。换成初始参数，比较同一段楼梯。');
  if(lesson==='descent')return t(
    'After eight seconds of driving, watch the rear wheels. Switch between 8 s and 10 s with the same gains. A hub on the floor is about 81 mm high.',
    '驱动满 8 秒时看后轮。保持同一套参数，比较驱动 8 秒和 10 秒。轮子落到平地时，轮心高度约为 81 毫米。');
  if(lesson==='reach'||lesson==='carry')return t(
    'The arm updates every fourth tick. Follow its tool target and tracking error as the chassis pitches. The gripper carries no load.',
    '机械臂每四拍更新一次。看底盘俯仰如何影响工具目标与跟踪误差。夹爪没有负载。');
  if(lesson.startsWith('ramp'))return t('A gyroscope estimates pitch. The wheel speeds compensate for the slope. Drag the scene to look down the ramp.',
    '用陀螺仪估计俯仰角，再根据坡度修正轮速。拖动视角可沿斜坡观察。');
  return t('Compare the initial and selected parameters. The controller steers using relative joint angles, rates and gyro readings. The evaluator measures travel.',
    '比较初始参数和搜索选出的参数。控制器使用关节角、关节速度和陀螺仪读数，评测器测量位移。');
}
export function mount(context){
  const t=context.tr,menu=choices(t),c0=read(menu);
  const startAt=new URLSearchParams(location.search).get('s10At')==='check';
  const select=(k,title)=>`<select class="s10-${k}" aria-label="${title}"></select>`;
  return view(context,{
    id:'s10piper',style:new URL('style.css',import.meta.url),link:release,worker:new URL('worker.js',import.meta.url),
    top:`<span class="s10-title"></span>${select('lesson',t('Lesson','动作'))}${select('version',t('Parameters','参数'))}`,
    html:`<div class="s10-camera">
        <canvas aria-label="${t('Drag to orbit the S10 and PiPER arm','拖动旋转视角，观察 S10 底盘和 PiPER 机械臂')}"></canvas>
        <div class="s10-hud"><span class="s10-time"></span><span class="s10-state"></span></div>
        <div class="s10-strip">${select('angle',t('View','视角'))}<button class="s10-jump" disabled></button></div>
      </div>
      <div class="s10-stats">${['one','two','three'].map(k=>`<button class="s10-metric ${k}" disabled><small></small><output></output></button>`).join('')}</div>`,
    note:note(c0,t),boot:c0.lesson,cycles:true,cyclesPerFrame:4,chunk:880,seekChunk:704,delay:13,
    showInitial:true,followFiles:true,
    loading:t('Loading S10 meshes and Python…','正在加载 S10 网格与 Python…'),
    traceNote:t('These stops follow the Python calls in this tick. The pose changes at mj_step after five 1 ms physics steps. Open Original to see the intervening code.',
      '暂停点按本拍 Python 实际调用排列。执行 mj_step 的五个 1 毫秒物理步后更新姿态。完整语句见原始代码。'),
    bind(api){
      const {$,all,signal}=api;
      const choose=$('.s10-lesson'),version=$('.s10-version'),angle=$('.s10-angle'),button=$('.s10-jump');
      const state=$('.s10-state'),time=$('.s10-time'),canvas=$('.s10-camera canvas');
      const metrics=all('.s10-metric').map(btn=>({btn,key:btn.firstElementChild,val:btn.lastElementChild}));
      let world,code,jump,done=false,landed=false;
      const [selected,seed]=[t('Selected','发布参数'),t('Initial','初始参数')];
      populate(choose,menu,c0.short?'short':c0.lesson);
      populate(version,{selected,initial:seed},c0.version);
      populate(angle,{track:t('Follow','跟随'),side:t('Side','侧面'),wide:t('Wide','全景')},'track');
      version.disabled=choose.disabled=angle.disabled=true;
      function route(){
        const short=choose.value==='short',lesson=short?'descent':choose.value;
        const u=new URL(location.href);
        u.searchParams.set('lesson',lesson);u.searchParams.set('version',version.value);
        if(short)u.searchParams.set('drive','8');else u.searchParams.delete('drive');
        u.searchParams.delete('s10At');
        history.replaceState(null,'',u);
        api.start({lesson,version:version.value,short},!matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
      choose.onchange=version.onchange=route;
      angle.onchange=()=>world.camera(angle.value);
      button.onclick=()=>api.seekTo(jump);
      const byLine=document.createElement('option');
      byLine.value='0.125';byLine.textContent=t('By call','逐项');$('.speed select').add(byLine,0);
      const detailed=()=>byLine.selected;
      function meter(i,k,v,path,n){
        const {btn,key,val}=metrics[i];
        if(key.textContent!==k)key.textContent=k;
        if(val.textContent!==v)val.textContent=v;
        if(btn.dataset.target!==path+n){
          btn.dataset.target=path+n;
          btn.title=t('Open source · ','查看源码 · ')+path+' L'+n;
          btn.onclick=()=>{api.pause();api.detail(path,n)};
        }
        btn.disabled=false;
      }
      function prepare(c){
        const [label,condition]=milestone(c.lesson,t);
        jump=condition;button.textContent=label;button.disabled=true;
        api.note(note(c,t));
        state.textContent=t('Building terrain…','正在构建地形…');
        state.classList.remove('warning');
        time.textContent='';canvas.hidden=true;
        for(const {key,val,btn} of metrics){key.textContent='';val.textContent='—';btn.disabled=true}
        done=landed=false;
      }
      function paint(e,c){
        if(!e){prepare(c);return}
        if(!e.stage)return;
        const {lesson}=c,{pose,protection,pitch,time:seconds,yaw,error}=e.stage;
        world.pose(pose);
        const {pos,cycle,raw}=e,ascent=lesson==='ascent',arm=['reach','carry'].includes(lesson);
        const trigger=ascent&&pos===2154,rawPitch=e.freshPitch??pitch;
        const degrees=deg(rawPitch);
        const inRange=trigger&&degrees>=raw[0]&&degrees<=raw[1];
        const flag=pos===2157||pos===2144&&raw||protection;
        const index=cycle-1,lead=ascent?600:160;
        time.textContent=fmt(seconds,3)+' s · #'+cycle;
        let phase=e.last?t('Complete','已结束'):trigger?raw.join(' … ')+'°':flag?(protection&2||pos===2144&&raw?t('Rate lock','超速锁定'):t('Pitch hold','俯仰保持')):
          index<lead?t('Preparing','准备'):cycle>e.total-160?t('Settling','收尾'):arm?t('Tool tracking','工具跟踪'):
          ascent?t('Climb','攀爬'):t('Driving','驱动');
        if(!e.last&&pos===1149&&lesson==='descent'&&cycle===1761)phase=raw[0]?t('Keep driving','继续驱动'):t('Brake','开始制动');
        state.textContent=phase;state.classList.toggle('warning',!!flag||trigger&&!inRange);
        const lateral=['left','right'].includes(lesson),turn=['cw','ccw'].includes(lesson);
        meter(0,turn?t('Heading','航向'):lateral?t('Lateral','横移'):t('Travel','前进位移'),
          turn?fmt(deg(e.result?.yaw??yaw),1)+'°':fmt(pose[lateral?4:3],3)+' m','train/rollout.py',turn?55:lateral?59:58);
        if(e.last)meter(1,t('Loss ↓','损失 ↓'),fmt(raw,4),'train/rollout.py',88);
        else meter(1,t('Pitch estimate','俯仰估计'),(ascent&&cycle<=600?'—':fmt(degrees,2)+'°'),'s10/motion.py',ascent?152:29);
        if(arm)meter(2,e.last?t('Mean tool error','平均工具误差'):t('Tool error','工具误差'),fmt(1000*(e.last?e.result.mean_tool_error:error),2)+' mm',
          e.last?'train/rollout.py':'s10/arm.py',e.last?64:144);
        else meter(2,t('Rear hubs · mm','后轮心 · 毫米'),[13,17].map(i=>fmt(1000*pose[i*3+2],0)).join(' / '),'train/rollout.py',63);
        api.bench.dataset.tick=String(cycle);api.bench.dataset.s10=String(pos);
        if(e.last!==done||trigger!==landed){
          done=e.last;landed=trigger;
          if(trigger){
            api.note(t(`At ${fmt(degrees)}° the estimate is ${inRange?'inside':'outside'} the gate. Step once to see the next command.`,
              `估计值 ${fmt(degrees)}° ${inRange?'在':'超出'}允许区间。单步一次看下一条指令。`));
          }else if(done){
            const r=e.result;
            const msg=r.hold?t('Protection engaged.','已触发保护。'):t('Rollout complete.','本次运行结束。');
            api.note(t(`${msg} Final x ${fmt(r.x,3)} m, y ${fmt(r.y,3)} m, yaw ${fmt(deg(r.yaw),1)}°. Select Loss to see the scoring rule.`,
              `${msg}最终 x 为 ${fmt(r.x,3)} 米，y 为 ${fmt(r.y,3)} 米，偏航 ${fmt(deg(r.yaw),1)}°。点「损失」查看评分公式。`));
          }else api.note(note(c,t));
        }
      }
      let total,result,lastPitch;
      return {
        files:info=>info.files,
        ready(info){
          code=listing(info.files,t);world=stage(canvas,info.shapes,signal);
          version.disabled=choose.disabled=angle.disabled=false;
          return c0;
        },
        statement:(...a)=>code.statement(...a),sourceLine:p=>p%1000,
        program(c){
          total=lastPitch=result=undefined;
          return code.program(c);
        },
        value,paint,byLine:detailed,delay:()=>detailed()?36:13,
        landmark:()=>startAt?milestone(c0.lesson,t)[1]:null,
        received(e,c){
          if(e.first){
            world.start(c.lesson,e.terrain);total=e.raw;button.disabled=false;canvas.hidden=false;
          }
          if(e.pos===2152||e.pos===2030)lastPitch=e.pos===2030?e.raw[0]:e.raw;
          if(e.pos===56)result=e.raw;
          e.total=total;e.result=result;e.freshPitch=lastPitch;
        }
      };
    }
  });
}
