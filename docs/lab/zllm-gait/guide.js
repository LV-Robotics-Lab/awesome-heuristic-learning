import {summary as summaryOf,measure} from './outcome.js';
import {sourceURL} from './assets.js';
import {pin} from './pin.js';
import {goals,fmt,txt} from './labels.js';
import {tag} from '../program-view/view.js';

const marks={
  step:['Hurdle','跨栏'],auto:['Walk / run','自动走跑'],jump:['Jump','跳跃'],roll:['Back roll','后滚翻'],
  continuous:['Continuity','连续性'],thermal:['Thermal','温度'],arrival:['Arrival','到达'],distance:['Distance','距离'],
  stopped:['Stop','站停'],unsupported:['Only feet','仅脚触地'],lateral:['Drift','横移'],
  upright:['Upright','姿态'],course:['Course','路线'],start:['Start','起步'],finish:['Finish','结束'],
  landing:['Landing','落地'],turn:['Full turn','完整翻转'],axis:['Axis','转轴'],ground_roll:['Contact','支撑'],
  recovered:['Recover','起身'],head_clear:['Head clear','头部离地'],wall_clear:['Walls clear','未碰墙'],
  cleared:['Clearance','越过'],detected:['Height','识别高度'],takeoff:['Takeoff','起跳'],stand:['Stand','站立'],
  drift:['Drift','漂移'],posture_pass:['Posture','姿势'],running_pass:['Running','跑步'],
  transition_pass:['Transitions','走跑切换'],gait_pass:['Gait','步态'],motion_pass:['Motion','运动'],
};
const surfaces={
  start:'起始',wood:'木板',rubber:'橡胶',wet:'湿地',dirt:'泥土',gravel:'碎石',
  mud:'泥浆',obstacles:'障碍',ascent:'上坡',summit:'坡顶',descent:'下坡',finish:'终段'
};
const refLink=sourceURL+'/reference';
const notice='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/zllm-gait';
export function guide(root,t,l,files,travel){
  const pages=[],refs={};
  function section(id,name,body){
    const el=tag(root,'section','zg-topic');pages.push(el);refs[id]=el;
    tag(el,'h4','',name);
    if(body)tag(el,'p','',body);
    return el;
  }
  function link(parent,title,url){
    const a=tag(parent,'a','',title+' ↗');
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';
  }
  function field(parent,title,open=false){
    const b=tag(parent,'details');
    tag(b,'summary','',title);b.open=open;
    return b;
  }
  function table(parent,heads,n,cls=''){
    const out=tag(parent,'div','zg-tablebox '+cls),el=tag(out,'table'),line=tag(el,'tr');
    heads.forEach(h=>tag(line,'th','',h));
    return Array.from({length:n},()=>{
      const tr=tag(el,'tr');return heads.map(()=>tag(tr,'td'));
    });
  }
  const intro=section('story',t('Berkeley Humanoid Lite · 22 joints','Berkeley Humanoid Lite · 22 轴'),
    t('The same C session can cross a bar, walk or run, jump, then roll backward. Try Run until… to catch each transition. Turn on Rays to see geometric intersections from the latest scan. They can be newer than the measurements in the controller packet.',
      '一份 C 控制器状态可从跨栏持续到自动走跑、起跳、后滚翻。用“运行到…”捕捉切换。打开“测距线”可看最近一次扫描的几何交点，这次扫描可能比控制器读到的数据更新。'));
  const build=tag(intro,'code','zg-block');
  tag(intro,'p','',t('The gallery compiles the original native branch to WebAssembly. A 250 Hz call uses delayed reports. Each action queues CAN frames, then drives eight 0.5 ms electrical and MuJoCo steps. Upstream also supports a Zephyr / QEMU board. Board scheduling, DMA timing and hardware results are outside this check.',
    '这里把原作 native 分支编译成 WebAssembly。控制器以 250 Hz 读取有延迟的传感报告。指令经 CAN 排队后，电驱与 MuJoCo 各推进 8 次，每次 0.5 ms。原作另支持 Zephyr / QEMU 联仿。这里未检验板级调度、DMA 时序或真机表现。'));
  tag(intro,'p','',t('Step pauses at a host call boundary. Calls lists the instrumented C paths in first-entry order within the current tick and the final Python calls. Counts group repeated visits on the same path. The numbers describe the current stop, including held values. Inside a C call, the program runs to return.',
    '“单步”默认停在宿主调用边界。“调用”按本拍首次进入顺序列出插桩的 C 路径，末尾另列 Python 判定。重复进入同一路径合并计数。数值取自当前停点，包括沿用的旧读数。每次 C 调用均执行到返回。'));
  link(intro,t('Upstream guide','原作指南'),sourceURL.replace('/tree/','/blob/')+'/GUIDE.md');
  const inputs=section('input',t('What enters the controller','控制器读到什么'),
    t('Assist sends decoded visual cues. Monitor runs the visual code for logging. Off skips exposures. A delivered frame uses its capture-time observation. Under native timing it first reaches control on the next tick. For an older frame the 120 ms freshness gate can disable vision.',
      '“辅助”输入图像特征，“监看”运行视觉程序且只记日志，“关闭”跳过曝光。图像到达时配对曝光时的观测。在 native 时钟下，最快下一控制拍才能使用。画面超过 120 ms 时可触发时效保护。'));
  const cameraBox=tag(inputs,'code','zg-block');
  const sensors=tag(inputs,'code','zg-block');
  const latency=tag(inputs,'code','zg-block');
  tag(inputs,'p','',t('VQF updates on simulated inertial samples at 1 kHz. Four rays are sampled every 20 ms, then held back 4 ms. The eight pressure channels cover heel, toe and arm supports. The controller estimates speed from leg motion during stance. The controller has no absolute pose input.',
    'VQF 以 1 kHz 更新仿真惯导。四束测距每 20 ms 采样，4 ms 后可读。八路压力覆盖脚跟、前掌和手臂支撑。控制器由支撑腿运动估计速度，控制器无法读取世界坐标下的绝对位姿。'));
  const axis=section('axes',t('Joint command and response','关节指令与响应'),
    t('Numbers follow hardware order. q is the measured encoder angle and q* the new target. The orange sphere in the observer marks the selected joint. Net torque follows the bus queue, so it may come from an older command.',
    '表格按硬件顺序排列。q 是编码器角度，q* 是新目标角。场景的橙色球标明所选关节。实际力矩受排队影响，可能来自先前的指令。'));
  const axisBox=tag(axis,'code','zg-block');
  const axes=table(axis,[t('Joint','关节'),'q','q*',t('Sim','实姿'),'τ / Nm'],22,'zg-axes');
  const bus=section('bus',t('Four CAN links · 1 Mbit/s each','四路 CAN · 每路 1 Mbit/s'),
    t('The native scheduler uses zero CPU response delay. It still models the release slot, random bus delay and message queues. In electrical mode the C drive integrates current, PWM, voltage, gearbox losses and winding heat.',
      'native 的 CPU 响应延迟为零，仍保留发送窗口、随机传输延迟和消息排队。电气模式中，C 驱动模型计算电流、PWM、电压、齿轮箱损耗与绕组温升。'));
  const timing=tag(bus,'code','zg-block');
  const rx=field(bus,t('Raw packet words · hexadecimal','原始报文 · 十六进制'));
  const hex=tag(rx,'code','zg-block');
  const plan=section('plan',t('Inside the planner','在线规划'),
    t('On the hurdle task a scan between 18 and 62 mm can unlock a step. On routes the C policy filters corridor width and grade. An open corridor over 1.92 m can request a run if the timing and safety gates agree. The next stage also waits for the robot to settle.',
      '跨栏时扫描高度在 18 到 62 mm 之间才可能获准迈步。自动走跑对通道宽度和坡度做滤波。开阔段超过 1.92 m 且通过时序和安全检查后可请求跑步。切换到下一任务还要等身体站稳。'));
  const routeBox=tag(plan,'code','zg-block');
  const routeNote=tag(plan,'p','',t('Width and the reason code come from the most recent motion report. A request can change before the run flag, and foot placement takes time to switch the active gait.',
    '通道宽与原因码取自最近的运动报文。请求可能先于跑步标志变化，之后还要通过落脚规划才能切换实际步态。'));
  const stages=field(plan,t('Transition log · recompute at a tick','切换记录 · 选择控制拍可重新计算'));
  const timeline=tag(stages,'div','zg-timeline');
  const gNames=goals(files['policy/engine.h']);
  const overview=tag(plan,'code','zg-block');
  const goalDetails=field(plan,gNames.length+t(' goal parameters',' 个目标参数'));
  const matrix=table(goalDetails,['struct goal',t('Initial','初值'),t('Active','当前')],gNames.length);
  matrix.forEach(([el],i)=>txt(el,gNames[i]));
  const score=section('score',t('How this run was judged','本局如何判定'));
  const verdict=tag(score,'p');
  const summary=tag(score,'code','zg-block');
  const safety=tag(score,'code','zg-block');
  const support=tag(score,'code','zg-block zg-support');
  support.title=t('Physical contact flags after the current steps. These flags are used by the judge.',
    '本拍已完成的物理步中的接触标志，供判分使用。');
  const marksList=tag(score,'div','zg-checkrows');
  let contrast,contrastConfig;
  const optional=tag(score,'div','zg-optional');
  const ask=tag(optional,'button','zg-rhythm');
  const sway=tag(optional,'code','zg-block');
  tag(optional,'p','',t('On flat seed 0 the author reports a drop in median trunk roll range from 19.1° to 3.6° between development versions. This optional analysis measures your run. CV is the within-cycle speed deviation divided by mean speed, summarized by the median. It does not affect the verdict.',
    '作者报告，平地种子 0 的单周期躯干侧摆范围中位数由 19.1° 降至 3.6°。这里测量本局轨迹。CV 是周期内速度标准差除以均速的中位数。两项都不改变判定。'));
  link(optional,t('Development log','开发记录'),sourceURL.replace('/tree/','/blob/')+'/iterations/README.md');
  const detail=field(score,t('Complete browser metrics','本次浏览器判分明细'));
  const all=tag(detail,'pre','zg-json');
  tag(score,'p','',t('The reference column is a separate macOS native run with the same settings. Floating-point differences in the drive and contacts can accumulate. Software camera pixels also differ from OpenGL. Each browser run receives its own judgement, including a fall or a missed transition.',
    '原生参考来自相同设置下独立运行的 macOS 程序。驱动和接触的浮点误差会累积，软件相机的像素也与 OpenGL 有差异。本次浏览器轨迹独立计分，摔倒或未完成切换都会保留。'));
  tag(score,'p','',t('For a circuit all four stages, continuity and temperature must pass. A roll only suspends the tilt and height exit from seconds 2 through 7 of that action. On a walk, completing the route alone does not satisfy the posture and human-cycle tests.',
    '联程要求四段动作、连续性、温度都达标。后滚翻只在动作开始后第 2 到第 7 秒暂停倾角和髋高退出条件。单项步行即使走完整条路线，也仍要通过姿势和人体步态周期测试。'));
  link(score,t('Human gait reference','人体步态参考'),refLink);
  const metadata=section('audit',t('Provenance and scope','版本及边界'),
    t('The indoor video linked by the author used 26,801 control cycles during development. This source allocates 27,001 for a circuit. Field10 reuses published regression inputs. Here every sensor and action is generated during the run.',
      '作者的室内开发录像使用了 26,801 个控制拍。当前源码的联程预算为 27,001 拍。Field10 使用已公开的回归开局。这里每一次观测和动作都随运行生成。'));
  const versionInfo=tag(metadata,'code','zg-block');
  tag(metadata,'p','',t('The viewer uses reduced Berkeley visual meshes and hides the near decorative wall. A separate CPU rasterizer uses the full scene and the same simplified visuals. Contacts use the unmodified physical model.',
    '观察窗口使用减面的 Berkeley 外观网格，并隐藏近侧装饰墙。独立 CPU 光栅相机保留完整场景和同一套减面外观，碰撞计算使用未经简化的原物理模型。'));
  link(metadata,t('Methods and licenses','方法与授权'),notice);
  link(metadata,t('Source archive','源码包'),new URL('./source.bin',import.meta.url).href);
  link(metadata,t('Berkeley model · CC BY-SA 4.0','Berkeley 模型 · CC BY-SA 4.0'),
    'https://github.com/HybridRobotics/berkeley-humanoid-lite-assets/tree/'+pin.pins.berkeley);
  const labels=x=>marks[x]?t(...marks[x]):x;
  const bit=b=>b==null?'—':b?t('Pass','通过'):t('Fail','失败');
  const word=v=>'0x'+v.toString(16).toUpperCase().padStart(8,'0');
  function update(c,f,j,ref,engine){
    const a=f.status,b=f.camera,v=f.nav,p=f.power;
    txt(build,c.name+' · '+c.plant+' · '+c.camera+(c.camera==='off'?'':' '+c.fps+' Hz')+'\n'+engine);
    txt(cameraBox,`${t('Exposures','曝光')} ${b.count}  ${t('Lost','丢帧')} ${b.lost}  ${t('Delivered','送达')} ${b.seen}
${t('New view','已读图像')} #${b.view[0]}  ${t('Held','持有')} #${b.held[0]}  ${t('Policy','策略输入')} #${f.use[0]??0}
${t('Width','宽度')} ${v[0]} → ${v[1]} mm  ${t('Grade','坡角')} ${v[2]} mrad
${t('Pairs','成对边缘')} ${b.held[4]}  ${t('Row','行')} ${b.held[8]}  ${t('Votes','票')} ${b.held[9]}`);
    const tick=k=>f.stamp[k]==null?'—':'#'+(f.stamp[k]+1);
    txt(latency,t('Last completed calls by tick','最近一次已完成调用所在拍')+'\n'+
      'measure '+tick('measure')+' · decode '+tick('decode')+' · control '+tick('control')+'\n'+
      'dispatch '+tick('dispatch')+' · see '+tick('see')+' · sample '+tick('sample'));
    const range=f.rays.map(v=>v||'–').join('  '),coords=(a,n=3)=>a.map(x=>fmt(x,n)).join('  ');
    txt(sensors,`hw_input  ·  ${f.us} µs
quat  ${coords(f.obs.slice(66,70))}
gyro  ${coords(f.obs.slice(70,73))} rad/s
accel ${coords(f.obs.slice(73,76))} m/s²
range ${range} mm @ ${f.raysUS} µs
ADC   ${f.pads.join(' ')}
N     ${coords(f.loads,1)}
x̂     ${fmt(a[12],3)} m  ·  x ${fmt(f.q[0],3)} m`);
    txt(axisBox,`${c.joints[j]}
q* ${f.request[j]} rad
dq* ${f.request[j+22]} rad/s
τ ff ${f.request[j+44]} N·m
τ ${fmt(p[j],5)} → ${fmt(p[22+j],5)} N·m`);
    for(let i=0;i<axes.length;i++){
      const values=[l.joint(i),fmt(f.obs[i],3),fmt(f.request[i],3),fmt(f.q[7+c.idx[i]],3),fmt(p[22+i])];
      axes[i].forEach((cell,k)=>txt(cell,values[k]));
      axes[i][0].parentElement.classList.toggle('zg-active',i===j);
    }
    const pair=(list,i)=>[0,1].map(k=>fmt(list[i+2*j+k]/1e6,3)).join(' / ');
    txt(timing,`${l.joint(j)}  ·  ${t('Position / torque · ms','位置 / 力矩 · ms')}
${t('Due','预计')}     ${pair(f.due,0)}
${t('Applied','应用')} ${pair(f.times,88)}
${t('ADC codes','采样码')}  ${f.codes.slice(j*6,j*6+6).join(' ')}
${c.plant==='ideal'?t('Ideal drive','理想驱动'):`${fmt(p[44+j],3)} A · ${fmt(p[66+j])} °C · ${fmt(p[90])} J`}
${t('Samples at saturation','饱和步数')}  ${a[2]} / ${a[1]}`);
    if(rx.open)txt(hex,'RX 640 B\n'+f.rx.map(word).join(' ')+'\n\nTX 576 B\n'+f.tx.map(word).join(' '));
    txt(overview,`${t('Scan','扫描')} ${fmt(a[25],4)} rad · ${v[10]} mm · ${t('Gate','放行码')} ${a[26]}
${t('Settle','稳定拍')} ${a[46]??0} · ${t('Support','支撑')} L ${a[44]??0} R ${a[45]??0}
${t('Odometer','里程计')} ${fmt(a[12],3)} m · ${fmt(a[13],3)} m/s
${t('Stage','动作')} ${l.action(f).join(' · ')}`);
    routeBox.hidden=routeNote.hidden=a[3]!==4;
    if(!routeBox.hidden)txt(routeBox,'hw_motion_report  '+tick('encode')+'\n'+
      t('Reason ','原因码 ')+v[6]+' · '+(l.why[v[6]]??'—')+'\n'+
      t('Request ','请求 ')+v[4]+' · '+t('Run flag ','跑步标志 ')+a[4]+'\n'+
      t('Active ','已执行 ')+v[3]+' · '+t('Switches ','切换次数 ')+v[7]);
    if(stages.open){
      while(timeline.children.length>f.events.length)timeline.lastChild.remove();
      for(const [i,r] of f.events.entries()){
        const button=timeline.children[i]||tag(timeline,'button');
        const flag=r.value;
        const stage=r.kind==='mode'?l.gaits[flag]:r.kind==='jump'?l.jump[flag]:
          r.kind==='roll'?l.roll[flag-10]??(flag===0?l.jump[0]:l.jump[6]):
          r.kind==='flight'?t('Air ','腾空 ')+flag+' ms':
          flag>0?t('Accepted','放行'):t('Held','保持');
        txt(button,'#'+r.tick+' · '+stage+' · x '+fmt(r.x,3)+' m');
        button.onclick=()=>travel(r.tick);
      }
    }
    if(goalDetails.open)matrix.forEach((row,i)=>{
      txt(row[1],f.goal[i]);txt(row[2],a[0]===0&&f.stamp.control==null?'—':f.live[i]??'—');
      row[0].parentElement.classList.toggle('zg-active',f.live[i]!==f.goal[i]);
    });
    const result=f.result?.metrics;
    const paired=ref?.native;
    optional.hidden=!['walk','track_walk','auto','circuit'].includes(c.mode);
    const meter=f.result?.rhythm;
    sway.hidden=!meter;ask.hidden=!!meter;
    txt(ask,!result?t('Finish to measure sway','结束后可测侧摆'):t('Measure sway · SciPy +13 MB','测量侧摆 · SciPy +13 MB'));
    if(meter){
      const context=r=>r.cycles?t('Cycles ','周期 ')+r.cycles+' · '+fmt(r.median.roll_range_deg,3)+'° · CV '+fmt(r.median.speed_cv,4):t('No qualifying cycles','无合格周期');
      txt(sway,'SciPy '+f.result.scipy+'\n'+t('Here · ','本次 · ')+context(meter)+
        (paired?.rhythm?'\n'+t('Native · ','原生 · ')+context(paired.rhythm):''));
    }
    const height=f.q[2]-f.ground,tilt=2*Math.asin(Math.min(1,Math.hypot(f.q[4],f.q[5])))*180/Math.PI;
    const entry=f.events.find(r=>r.kind==='mode'&&r.value===7);
    const age=entry?(f.i-entry.tick)*.004:null;
    const reason=f.stop==='fall'?t('Fall','跌倒'):f.stop==='budget'?t('Budget reached','用尽预算'):t('In progress','进行中');
    txt(safety,reason+'\n'+t('Fall check at tick end','拍末跌倒检查')+'\n'+
      t('Height ','髋高 ')+fmt(height,4)+' m  '+(height<.245?'<':'≥')+' 0.245 m\n'+
      t('Tilt ','倾角 ')+fmt(tilt,2)+'°  '+(tilt>45?'>':'≤')+' 45°'+
      (entry?'\n'+t('Roll clock ','后滚计时 ')+fmt(age,3)+' s\n'+
       t('Fall check skipped at 2–7 s inclusive.','后滚的 2 至 7 秒内暂停跌倒判定，含端点。'):''));
    txt(verdict,t('Browser','浏览器')+' · '+(result?bit(result.success):t('Pending','待判定'))+
      '   /   '+t('Native','原生')+' · '+(paired?bit(paired.pass):t('No paired test','无同设置对照')));
    txt(summary,`${t('Controller ticks','控制拍')} ${f.i} / ${c.frames}
${t('Physics steps','物理步')} ${a[1]}
${t('Distance · here / native','位移 · 此处 / 原生')} ${fmt(result?.distance_m,4)} / ${fmt(paired?.x,4)} m`);
    const contacts=f.row.slice(115,123);
    txt(support,t('Judge · 0.5 ms contact samples','判分 · 每格 0.5 毫秒的接触')+'\n'+
      contacts.map((bits,i)=>i>=f.sub?'·':String(bits&7)).join('  ')+'\n'+
      t('0 air · 1 left · 2 right · 4 other or post','0 腾空 · 1 左 · 2 右 · 4 其他部位或路桩')+'\n'+
      t('Bits combine, e.g. 3 means both feet.','位相加，例如 3 表示双脚接触。'));
    if(result!==contrast||c!==contrastConfig){
      contrast=result;contrastConfig=c;
      marksList.replaceChildren();
      const local=result?summaryOf(result):null,verdicts=local?.checks||{};
      const keys=[...new Set([...Object.keys(verdicts),...Object.keys(paired?.checks||{})])];
      if(keys.length){
        const rows=table(marksList,[t('Check','判据'),t('Here','本次'),t('Native','原生')],keys.length);
        for(const [i,k] of keys.entries()){
          [labels(k),bit(verdicts[k]),bit(paired?.checks[k])].forEach((v,j)=>txt(rows[i][j],v));
        }
      }
      if(c.mode==='track_run'&&(local?.flights||paired?.flights)){
        tag(marksList,'p','',t(
          'The running check requires a flight event in every surface section, including the finish. The judge counts a transfer between opposite feet after at least 12 ms without support. Each event belongs to the section under the hip at landing. Choose an entry tick to compute back to that section.',
          '跑步要求每段路面都记到腾空，包括终段。至少 12 毫秒无支撑，且由一只脚切换到另一只脚，才算一次。判据按落地时髋部所在路段归类。点击进入拍数可重新计算到该处。'));
        const names=Object.keys(local?.flights||paired.flights);
        const sections=table(marksList,[t('Flights','腾空'),t('Entry','进入拍'),t('Here','本次'),t('Native','原生')],names.length,'zg-transfers');
        for(const [i,key] of names.entries()){
          const [name,at,count,host]=sections[i],value=local?.flights[key],other=paired?.flights?.[key];
          const time=result?.track?.sections[key]?.entry_s;
          const tr=name.parentElement;tr.dataset.section=key;
          tr.classList.toggle('zg-active',value===0||other===0);
          txt(name,t(key,surfaces[key]||key));
          if(Number.isFinite(time)){
            const tick=Math.round(time/.004);
            const go=tag(at,'button','zg-goto','#'+tick);
            go.title=t('Recompute to ','重新计算至 ')+fmt(time,3)+' s';
            go.onclick=()=>travel(tick);
          }else txt(at,'—');
          txt(count,value??'—');txt(host,other??'—');
        }
      }
      const channels=[...new Set([...Object.keys(local?.values||{}),...Object.keys(paired?.values||{})])];
      if(channels.length){
        const rows=table(marksList,[t('Measurement','数值'),t('Here','本次'),t('Native','原生')],channels.length);
        for(const [i,key] of channels.entries()){
          const {title,digits}=measure(key,t);
          [title,fmt(local?.values[key],digits),fmt(paired?.values?.[key],digits)].forEach((v,j)=>txt(rows[i][j],v));
        }
      }
      txt(all,result?JSON.stringify({...result,cycles:f.result.cycles},null,2):t('Finish to score.','运行到结束后计分。'));
    }
    txt(versionInfo,`zLLM  ${pin.pins.zllm}
policy_id  ${pin.policy_id}
MuJoCo  3.17.0  ·  ${pin.pins.mujoco}
MJB  ${c.modelHash}
scripts.zip  ${pin.sourcesHash}`);
  }
  return {update,refs};
}
