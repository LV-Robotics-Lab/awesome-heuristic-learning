import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=survey4';
import {programs} from './listings.js?v=swing2';

export const revision='bd16f80ac0af9e481e76219068283aaf3c201b87';
export const github='https://github.com/zxem/Reflex-Forge';
const swingRevision='40c2f50e6d64e2110b8b684bbdec81a24eead3fc';
const up=github+'/blob/'+revision+'/src/sim/';
const own='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/reflex-forge/';
export const labels=t=>({
  'lab-final':t('Lab · search A','Lab · 搜索 A'),
  'lab-swing':t('Lab · search B','Lab · 搜索 B'),
  'lab-start':t('Lab · initial','Lab · 初稿'),
  gen0:t('Gen 0 · zxem','第 0 代 · zxem')
});
export const set=(el,s)=>{if(el.textContent!==s)el.textContent=s};
const num=v=>Array.isArray(v)?v.map(num).join(' '):
  typeof v==='number'&&Number.isFinite(v)?String(+v.toFixed(5)):String(v);
const fmt=data=>Object.entries(data).map(([k,v])=>k+' '+num(v)).join(' · ');
const lineNo=id=>id>2000?id-2000:id>1000?id-1000:Math.abs(id);
const fileOf=(id,key)=>id<0?key:id>2000?'swing':id>1000?'worker':'engine';
const owner=id=>{
  if(id>2000)return 'B › stepSim'+(id>=2323&&id<=2330?' › computePartialScore':'');
  if(id===1073)return 'runEpisodes › buildObs';
  if(id===1074)return 'runEpisodes › policy';
  if(id<0)return 'runEpisodes › policy'+(id===-13?' › clip':'');
  return 'runEpisodes › stepSim'+(id===93?' › computeRays':id===103?' › pointRectHit':
    id===143||id===144?' › computeGateBars':id>=322&&id<=326?' › computePartialScore':'');
};
function follow(el,container,margin=6){
  if(!el||el.offsetHeight===0)return;
  const top=el.getBoundingClientRect().top-container.getBoundingClientRect().top;
  if(top<margin||top+el.offsetHeight>container.clientHeight-margin)
    container.scrollTop+=top-Math.max(margin,container.clientHeight*.30);
}

export async function editor({panel,tr:t,pretty,signal},visit,stop){
  const $=k=>panel.querySelector(k),names=labels(t);
  const scroll=$('.scrollcode'),listing=$('.listing'),raw=$('.rv-raw'),guide=$('.rv-guide');
  const chooser=$('.rv-raw select'),link=$('.rv-raw a'),source=$('.rv-raw pre');
  const where=$('.watch span'),value=$('.watch output'),switcher=$('.rv-location');
  const buttons=Array.from(panel.querySelectorAll('[data-version]'));
  async function local(path){
    const resp=await fetch(new URL(path,import.meta.url),{signal});
    if(!resp.ok)throw Error(path+' · HTTP '+resp.status);
    return resp.text();
  }
  const [engine,worker,swing]=await Promise.all([local('environments.ts'),local('sandboxWorker.ts.txt'),local('swing.ts')]);
  if(signal.aborted)return;
  const strings={...programs,engine,worker,swing};
  const files=Object.fromEntries(Object.entries(strings).map(([k,v])=>[k,v.trimEnd().split('\n')]));
  const titles={...names,engine:'A · environments.ts',swing:'B · environments.ts',worker:'sandboxWorker.ts'};
  const urls={'lab-final':own+'lab-final.js','lab-start':own+'lab-start.js',
    'lab-swing':own+'lab-swing.js',gen0:up+'environments.ts',engine:up+'environments.ts',worker:up+'sandboxWorker.ts',
    swing:github+'/blob/'+swingRevision+'/src/sim/environments.ts'};
  for(const [id,name] of Object.entries(titles))chooser.add(new Option(name,id));

  let mode='trace',key,packet,current,signature='',rows=[];
  const calls=tracePanel(scroll,t,(_,pos)=>visit(pos),{signal,python:true,activeCall:true,
    note:t('One flight step in execution order. Rows are probes in the source, including both pendulum updates, each range reading and each contact test. The second engine runs the same thrust and shows its scoring lines. Select a visit to see its state. At speed the panel follows the active decision.',
      '按执行顺序显示一拍的源码记录，包括两次吊绳积分、每条测距射线和每次接触判断。第二套引擎使用相同推力，只展开计分代码。点选记录可回看当时的状态。连续播放时跟随当前决策。')});
  $('.exec-button').addEventListener('click',stop,{signal,capture:true});
  const drawRaw=(file,line)=>{
    chooser.value=file;source.replaceChildren();
    link.href=urls[file]+(line?'#L'+(file==='gen0'?179+line:line):file==='gen0'?'#L180-L187':'');
    let hot;
    const fragment=document.createDocumentFragment();
    files[file].forEach((s,n)=>{
      const row=tag(fragment,'span','rv-srcrow');
      tag(row,'i','',String(n+1));tag(row,'code','',s);
      if(n+1===line){row.classList.add('rv-hot');hot=row}
    });
    source.append(fragment);scroll.scrollTop=0;follow(hot,scroll,54);
    set(where,t('Source','源码'));set(value,titles[file]+(line?' · L'+line:''));
  };
  chooser.onchange=()=>drawRaw(chooser.value);
  function explain(){
    guide.replaceChildren();
    const add=(title,body)=>{
      const box=tag(guide,'section');
      tag(box,'h4','',title);tag(box,'p','',body);return box;
    };
    if(current){
      const {id,data}=current;
      const explainLine=id<0&&key==='gen0'?
        t('The direct controller handles horizontal and vertical errors independently. It saturates both outputs at ±1. The vertical constant offsets gravity.','直飞控制器分别处理水平和垂直误差，输出限制在 ±1。竖直方向的常数项抵消重力。'):
        id===-13?t('clip(a, m) bounds the request to [−m, m]. Caller gives the policy source line that asked for the limit.','clip(a, m) 把输入限制在 [−m, m]。caller 记录调用这个函数的策略行号。'):
        id===-2?t('Nine constants control speed, feedback, damping, clearance, vertical tracking and anticipation. Open the source to see every value.','9 个常数决定速度、反馈、阻尼、避障余量、竖向跟踪和预判。可以查看源码里的每个值。'):
        id<=-14&&id>=-16?t('pace is the horizontal speed target. aim is the vertical target in pixels. rate starts at zero and changes when a gate moves.','pace 是目标水平速度，aim 是像素坐标中的目标高度。rate 初值为零，会根据闸门运动更新。'):
        id<=-17&&id>=-22?t('Ignore gates already cleared. The center of the next opening determines aim. If the drone needs time to line up, it slows to 35% of the planned speed.','跳过已通过的闸门。下一道闸门的中心决定目标高度。如果来不及对齐，水平目标速度会减至原来的 35%。'):
        id<=-24&&id>=-30?t('Check each wall within the look-ahead distance. top includes rope length and clearance. low includes clearance underneath. Skip walls behind the drone.','遍历前视范围内的墙。top 留出绳长和上方余量，low 留出下方余量。跳过已从机身后方通过的墙。'):
        id===-34?t('The controller compares target and actual horizontal speed. Rapid rope rotation feeds into the correction through damping × ropeOmega.','程序比较实际和目标水平速度，通过 damping × ropeOmega 根据绳子的摆动速度调整。'):
        id<=-33?t('climb is the desired vertical velocity. fx and fy convert desired acceleration into thrust after subtracting current wind and gravity.','climb 是目标竖向速度。fx 和 fy 从期望加速度中扣除当前风和重力，再换算成推力。'):
        id===93?t('The index selects one of eight directions separated by 45°. Multiply range by maxDist for distance in pixels.','索引 i 对应 8 个相隔 45° 的方向之一。range 乘以 maxDist 得到像素距离。'):
        id===103?t('Find the nearest point on the rectangle. Contact occurs if its squared distance is no greater than r². r is 13 for the drone, 10 for cargo and 3 for the midpoint.','取矩形上距离圆心最近的点，距离平方不超过 r² 时算接触。机身半径 13、货箱 10、绳中点 3。'):
        id>=374&&id<=385?t('Each pendulum step contains two half steps. theta and omega are angle and angular velocity. The new box position follows from the drone and rope geometry.','每拍用两个半步积分。theta 和 omega 分别表示绳角和角速度。由机身位置和绳的几何关系得到货箱的新位置。'):
        id===2385?t('Engine B adds the absolute rope angle once per step, after both half steps. Dividing this sum by the step count gives mean swing in radians.','引擎 B 每拍积分两个半步，再累计一次绳角绝对值。总和除以步数是平均摆角，单位为弧度。'):
        id===2435?t('Hard delivery ends this run. Engine B awards four more points for exactly the same impact. Both engines still count it as a failure.','硬着陆立即结束。相同的落地状态在 B 版多得 4 分，两版都判失败。'):
        id===2424?t('A soft landing earns the same score in both engines. Time and the final rope angle affect these points.','平稳送达时两套引擎同分。分数取决于用时和落地绳角。'):
        id>2000?t('B uses the mean absolute rope angle in radians. Above 0.22 it rounds the excess times 36 to a penalty of up to 24 points. At most 0.28 and past x = 250, it adds 8. The bonus and penalty can both apply.','B 用平均绝对绳角计分。超过 0.22 弧度的部分乘 36 再四舍五入，最多扣 24 分。最远位置超过 x = 250 且均值不大于 0.28 时加 8 分。两项可能同时生效。'):
        id>1000?t('runEpisodes builds the current observation, passes it to the selected policy and applies one physics step. The first observation has step 0.','runEpisodes 读取当前观测，调用所选策略，再推进一拍物理仿真。第一拍的输入 step 为 0。'):'';

      const box=add(owner(id)+' · L'+lineNo(id),fmt(data));
      box.classList.add('rv-hot');
      if(explainLine)tag(box,'p','',explainLine);
      tag(box,'button','rf-link',t('See this line','定位到源码')).onclick=()=>show('raw');
    }
    add(t('Two scores for one flight','同一次飞行，两套评分'),t(
      'The score button shows the original points on the left and the revised points on the right. Tap it to inspect the calculation. A and B see identical thrust. In B the partial score uses the mean absolute rope angle, progress and new gate thresholds. Hard deliveries gain four points. The pass test stays fixed.',
      '得分按钮左侧是原版，右侧是修订版。点击可看计分过程。A 和 B 读取相同推力。B 的过程分纳入平均绝对绳角，调整了进度权重和过闸阈值。硬着陆加 4 分。送达条件保持不变。'));
    add(t('What does the controller see?','策略能看到什么？'),t(
      'Each step starts with rounded position, velocity, rope angle and swing rate, the current wind, wall rectangles, moving gaps and landing pad. The program receives numbers in pixels and steps. Neither policy needs the 16 range rays. Turn on Rays to inspect them.',
      '每拍输入取整到指定精度的位置、速度、绳角、摆动角速度，以及风、墙的矩形范围、闸门开口和投放区。坐标单位是像素，时间单位是步。两个策略都没用到另外提供的 16 条测距射线，可以打开“射线”查看。'));
    if(key==='gen0')add(t('Why Gen 0 hits a wall','第 0 代为何撞墙'),t(
      'The original code aims straight at the pad. It subtracts the rope length to set the drone height. It ignores obstacles. In all eight original starts the drone hits the first barrier.',
      '原程序直接瞄准投放区，减去绳长得到目标高度，没有读取障碍信息。原始八局都撞上了第一道墙。'));
    else add(t('How the Lab policy threads the gaps','Lab 如何让货箱也通过闸门'),t(
      'The blue marker shows aim. Start with the pad, then center the rope midpoint in the next gate. Use gapVy to follow its motion. If a wall cuts across that route, steer above or below it. The rope’s angular velocity corrects horizontal thrust.',
      '蓝色标记是目标高度 aim。先瞄准投放区，再把绳子中点对准下一道门的中心，用 gapVy 跟随门的运动。如果途中有墙，就往上或往下绕。横向推力还会根据吊绳角速度修正。'));
    add(t('What the white arrow means','白色箭头表示什么'),t(
      'fx and fy are horizontal and vertical thrust commands in [−1, 1]. Positive y points down. The simulator adds gravity, wind and drag, then updates the pendulum in two half steps. Only the two circles and the midpoint of the tether count in obstacle checks.',
      'fx 和 fy 是区间 [−1, 1] 内的水平与竖直推力指令，y 轴正向朝下。仿真加入重力、风和阻力，再用两个半步更新摆动。检测障碍只检查机身圆、货箱圆和吊绳中点。'));
    add(t('What counts as a delivery?','怎样才算送达？'),t(
      'The box center must enter the green zone. At first entry its speed must be at most 2.6 px/step, the absolute rope angle at most 0.34 rad and the absolute swing rate at most 0.08 rad/step. The simulator ends immediately even on a hard delivery.',
      '货箱中心首次进入绿色区域时，速度最多 2.6 像素/步，绳角绝对值最多 0.34 弧度，角速度绝对值最多 0.08 弧度/步。首次触达就结算，硬着陆也会结束。'));
    add(t('Whose program is running?','运行的是谁的程序？'),t(
      'zxem published the simulator, Gen 0 and both parameter searches. The project reports separate cloud runs of 4/8 at Gen 4 and 1/8 at Gen 8. Neither controller was available. We wrote the Lab draft. After five hard deliveries in eight starts, search A reduced maxVx from 2.5 to 1.375 and kp from 0.19 to 0.105, and raised anticipate from 0.7 to 2.8.',
      'zxem 发布了仿真器、第 0 代和两版搜索器。两次云端实验分别报告第 4 代 4/8 和第 8 代 1/8，都未提供对应源码。Lab 初稿由我们独立编写，8 局中有 5 次硬着陆。搜索 A 将 maxVx 从 2.5 降到 1.375，kp 从 0.19 降到 0.105，anticipate 从 0.7 提到 2.8。'));
    add(t('Where search B loses time','搜索 B 为什么会超时'),t(
      'We ran both published local optimizers on the same Lab draft. Revision B also changes the search steps, bounds and time budget. Its chosen speed target was 0.75 px/step, down from A’s 1.375. Try seed 505. B delivers at step 836 of 840. Add the overhead wall and B runs out of time. Overlay shows the other tuned flight.',
      '两版公开搜索器从相同的 Lab 初稿出发。B 也修改了搜索步长、参数范围和时间预算。B 选出的目标速度是每步 0.75 像素，A 为 1.375。试试种子 505，B 到第 836 步才送达，上限 840 步。加悬挂墙后 B 超时。打开叠加可查看另一版调参轨迹。'));
    add(t('Try a failure','试着复现一次失败'),t(
      'With search A, seed 1404 catches the box on the first wall. Seed 2707 reaches the pad too hard. Switch wind off to change the start. This also shifts the random draw for both gate phases. Draw a wall to change just the layout.',
      '搜索 A 的策略在种子 1404 下，货箱会被第一道墙挂住，2707 会硬着陆。关闭风也会改变原程序中两道闸门的随机初相。只想改变障碍时，可以画一面墙。'));
    scroll.scrollTop=0;
  }

  function show(next){
    mode=next;$('.bench').dataset.mode=mode;
    if(next!=='trace')calls.close();
    listing.hidden=next!=='trace';guide.hidden=next!=='guide';raw.hidden=next!=='raw';
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.version===next));
    set(switcher,next==='trace'?t('Explain','讲解'):t('Live trace','逐行执行'));
    scroll.scrollTop=0;
    if(next==='guide'){
      explain();
      set(where,t('Reading','查看'));
      set(value,current?owner(current.id)+' · L'+lineNo(current.id):names[key]);
    }
    if(packet)paint();
    if(next==='raw')drawRaw(current?fileOf(current.id,key):key,current?lineNo(current.id):0);
  }
  function paint(){
    const {ops,pin,visited,values,tick,complete}=packet;
    calls.paint({trace:{seq:tick,ops,visited,complete,label:t('Step ','第 ')+tick+t('',' 步')},
      line:pin,values},mode==='trace',rows,pin);
    if(mode!=='trace')return;
    rows.forEach((r,i)=>{
      r.classList.toggle('on',i===pin);
      set(r.lastElementChild.querySelector('output'),values[i]||'');
    });
    if(!calls.expanded)follow(rows[pin],scroll);
    set(where,current?(current.id>2000?'B · ':'')+t('Line ','行 ')+lineNo(current.id):t('Start','起点'));
    set(value,current?fmt(current.data):'');value.title=value.textContent;
  }
  function list(ids){
    listing.replaceChildren();rows=[];
    const sectionNames={worker:'runEpisodes',engine:'A · stepSim',swing:'B · stepSim',[key]:names[key]+' · policy'};
    let prev;
    for(const id of ids){
      const currentFile=fileOf(id,key),line=lineNo(id);
      if(currentFile!==prev){
        tag(listing,'div','rf-section',sectionNames[currentFile]);
        prev=currentFile;
      }
      const row=tag(listing,'div','rf-row'),b=tag(row,'button','statement');
      row.dataset.source=id;
      const stopLine=currentFile==='engine'?({396:400,402:406,438:443,451:456,374:374})[line]:
        (id===-2&&key!=='gen0'?12:0);
      const first=id===2424?416:id===2435?431:currentFile==='engine'&&line===374?371:line;
      const statement=files[currentFile].slice(first-1,stopLine||line).map(s=>s.trim()).join(' ');
      tag(b,'b','',String(line));
      const mid=tag(b,'span','rf-src');
      tag(mid,'code').append(pretty(statement));
      tag(mid,'output');
      b.title=titles[currentFile]+' · L'+line+'\n'+statement;
      b.onclick=()=>{stop();const n=packet.ops.findLastIndex(op=>op.id===id);if(n>=0)visit(n);else{show('raw');drawRaw(currentFile,line)}};
      rows.push(row);
    }
  }
  buttons.forEach(b=>b.onclick=()=>{stop();show(b.dataset.version)});
  switcher.onclick=()=>{stop();show(mode==='trace'?'guide':'trace')};
  show('trace');
  return {
    live(){calls.close();if(mode!=='trace')show('trace')},
    draw(k,record,pos,focus,step){
      key=k;
      $('.bench').dataset.activeLine=String(record?.events[focus]?.id||0);
      const shown=record?.events.slice(0,pos+1)||[],ids=Array.from(new Set(shown.map(e=>e.id)));
      if(!record){
        // Unvisited policy lines are available as a source preview at reset.
        files[key].forEach((line,i)=>{if((key==='gen0'||i<2||i>=12)&&line.trim()&&!line.trim().startsWith('//'))ids.push(-i-1)});
      }
      const next=key+':'+(!record?'idle:':'')+ids.join();
      if(next!==signature){list(ids);signature=next}
      const index=new Map(ids.map((id,i)=>[id,i]));
      const visited=[],values=[],tick=step;
      const ops=shown.map(({id,data},n)=>{
        const line=index.get(id),value=fmt(data);
        visited[line]=tick;values[line]=value;
        return {id,line,sourceLine:lineNo(id),owner:owner(id),value};
      });
      current=shown[focus];const pin=index.get(current?.id)??-1;
      if(current)values[pin]=fmt(current.data);
      packet={ops,pin,visited,values,tick,complete:!!record&&pos===record.events.length-1};
      paint();
    }
  };
}

