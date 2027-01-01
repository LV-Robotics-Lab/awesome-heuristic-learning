import {fmt,label,pass,source,arm} from './layout.js';
import {jointNames} from './trace.js';

const external=(file,text)=>`<a target="_blank" rel="noopener noreferrer" href="${source}${file}">${text} ↗</a>`;
const tr=(...items)=>'<tr>'+items.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
const table=(head,body)=>`<table><thead>${tr(...head)}</thead><tbody>${body.join('')}</tbody></table>`;

export function explain(box,t){
  const joints=jointNames(t);
  box.innerHTML=`<h3>${t('What does one sine term change?','少一个髋部摆动项，会怎样？')}</h3>
    <p class="kd-pair-tip"></p>
    <div class="kd-sample"></div>
    <div class="kd-track" aria-hidden="true">${Array.from({length:16},(_,i)=>'<i>'+i+'</i>').join('')}</div>
    <p>${t('The knees alternate over 16 ticks. Ankle and hip pitch respond to gravity and pitch rate. The same sine term enters both hips. Select either walk to inspect its current tick.','膝关节交替摆动，一周期 16 拍。踝和髋的俯仰角都根据重力分量、俯仰角速度调节。两个髋都加上同一个正弦项。点 A 或 B 查看这一拍。')}</p>
    <h3 class="kd-sub">${t('Encoder → target → limited goal','编码器 → 原始目标 → 限幅指令')}</h3>
    <p>${t('Radians. First limit the requested change to one radian, then enforce joint bounds, apply 87.5% of the error and clip again. Lines 44–51 run this for each joint.','单位为弧度。先限制每次目标改变量至 1 弧度，再限制到关节范围，只取误差的 87.5%，最后再次限幅。第 44–51 行逐关节执行。')}</p>
    <div class="kd-grid"></div>
    <h3>${t('From a goal to a step','从关节指令到一步')}</h3>
    <p>${t('The adapter adds a separate jaw command. The Plant updates the actuators every 5 ms. Only the next sensor sample can tell the controller how the body responded. Coloured dots show ankle contacts from the last physics evaluation. Pinch to zoom or choose Feet.','适配器另加嘴部指令。仿真器每 5 毫秒更新一次电机，控制器等下一拍采样才知道机身反应。彩点表示最近一次物理计算的踝部接触。可双指缩放或切换双脚视角。')}</p>
    <p>${t('The dotted gold guide sits 2 cm ahead of the initial base. The camera follows the base in each view. Simulation clocks include packet timing variation.','黄色虚线距基座起点 2 厘米。两台相机分别跟随自己的基座。仿真时间包含数据包间隔的波动。')}</p>
    <p>${t('Press Line for individual calls and expressions. Highlighted source is the last pause point. Select a line for the most recent value in this tick. The count records actual visits. Seeking back computes again from reset.','点单步逐次进入函数或计算表达式。高亮为刚停下的位置。点一行可看这一拍最近一次的计算值，右侧次数是实际访问次数。向前回看时从开局重算。')}</p>
    <p>${external('EXPERIMENTS.md',t('Experiments','实验记录'))}</p>`;
  const stages=Array.from(box.querySelectorAll('.kd-track i'));
  const sample=box.querySelector('.kd-sample'),grid=box.querySelector('.kd-grid');
  return (lane,c)=>{
    box.querySelector('.kd-pair-tip').textContent=c.initial?t(
      'A uses the first constants. B uses the smaller hip swing, lift and sway found in short simulation trials, with a trim offset and sine drive. This comparison changes several constants.',
      'A 用最初常数。B 换用短仿真筛出的较小髋摆、抬膝与侧移幅度，另有踝偏移和正弦驱动。此对照同时更改多项。'):t(
      'A uses −0.079 × amplitude × sin(phase). B sets just this coefficient to zero. Start, ground, actuator model and noise seed are paired. Look at line 37 and compare the braking motion.',
      'A 在髋俯仰角上加 −0.079 × 步幅 × sin(相位)，B 只把这个系数置零。两边站姿、地面、电机模型和噪声种子相同。可对照第 37 行和两边的制动动作。');
    const at=k=>lane.rows[k]?.[1];
    const phase=at('W27');
    stages.forEach((el,i)=>el.classList.toggle('kd-lit',phase===i));
    const vars=[['gₓ',lane.obs.g?.[0]],['ωᵧ',lane.obs.gyro?.[1]],['a',at('W26')],['e',at('W30')],['b',at('W31')],[t('sine','正弦'),lane.obs.drive]];
    sample.innerHTML=vars.map(([k,v])=>`<span>${k}<b>${fmt(v,4)}</b></span>`).join('');
    const read=lane.obs.q,goals=at('W51'),raw=at('W42'),active=lane.event[5];
    const lines=joints.map((joint,i)=>{
      const q=read?.[i<9?i:i+1];
      const y=goals?.[i]??lane.obs.computed?.[i];
      const bar=Number.isFinite(y)?`<i style="--p:${50+Math.max(-47,Math.min(47,47*y/1.57))}%"></i>`:'';
      return `<tr class="${i===active?'kd-selected':''}"><td>${joint}</td><td>${fmt(q,3)}</td><td>${fmt(raw?.[i],3)}</td><td>${fmt(y,3)}</td><td>${bar}</td></tr>`;
    });
    grid.innerHTML=table([t('Joint','关节'),t('Read','实测'),t('Raw','目标'),t('Goal','指令'),'±π/2'],lines);
  };
}

export function verdict(r,t){
  if(!r)return '—';
  if(pass(r))return t('Pass','通过');
  if(r.stop==='current')return t('Current stop','电流保护');
  if(r.stop!=='complete')return t('Guard stop','姿态保护');
  return t('Too short','距离不足');
}
export function results(box,t,lanes,c,reference){
  const native=reference?.[label(c)];
  const heading=['',t('Verdict','短程'),t('At 64','第64拍'),t('Final','结束时'),t('Wood','双足木板')];
  const wood=v=>v==null?'—':v?t('Yes','是'):t('No','否');
  const body=[];
  lanes.forEach((lane,i)=>{
    const r=lane.result,ref=native?.[lane.arm],id='AB'[i];
    const cm=fmt(r?.active_ticks===64?r.distance_cm:lane.measured);
    body.push(tr(id+' · '+arm(lane.arm,t),r?verdict(r,t):t('Running','待判'),cm,fmt(r?.finish_cm),wood(r?.wood_finish)));
    if(r&&ref)body.push(tr(id+' · '+t('Native','原生'),ref[1]?t('Pass','通过'):t('Fail','失败'),ref[3]<64?'—':fmt(ref[0]),fmt(ref[4]),wood(ref[2])));
  });
  const edge=c.surface==='edge';
  box.innerHTML=`<h3>${t('This run · forward cm','本局 · 前进厘米数')}</h3>
    ${table(heading,body)}
    <p>${t('Measure at the end of 64 forward commands. Rounded travel must exceed 2.00 cm, then the controller must finish 50 braking ticks without a guard stop. A dash means unmeasured or outside the test.','发完 64 拍前进指令，沿初始朝向量距离。保留两位小数后须超过 2.00 厘米，且随后 50 拍制动也无保护中止。未测得或不适用的项目记为横线。')}</p>
    ${edge?`<p>${t('The base starts 5 cm from the drop. Crossing requires both feet touching only wood in each of the last ten samples and no stop. Contact alone does not measure load.','基座起点离垫边有 5 厘米。跨出垫子须在最后十次采样中每次都双脚只接触木板，且不中止。接触判据不测实际负重。')}</p>`:''}
    <p>${t('Native scores appear after each walk ends. Both versions use MuJoCo 4.1.0. Small numerical differences can change contacts, later inputs and outcomes. Each walk freezes when it stops.','每边运行结束后再显示原生对照。两端均用 MuJoCo 4.1.0，微小数值差别可能改变接触、后续输入和判定。每边停在自己的结束时刻。')}</p>
    <h3>${t('216 paired starts · corrected floor','修正地面后 · 216 组配对开局')}</h3>
    ${table(['',t('Hip sine','含正弦'),t('No sine','去正弦'),t('Crossed','跨出垫子')],[
      tr(t('Author','作者'),'138','191','1 → 0 / 72'),
      tr(t('Native','原生'),'138','191','1 → 0 / 72'),
      tr('Chrome 159','134','193','0 → 0 / 72')])}
    <p>${t('Removing sine added 58 passes but lost 5 in the native run. On 133 joint passes, median travel fell from 5.57 to 4.08 cm. Chrome agreed on 414 of 432 pass decisions.','原生去正弦后新增 58 次通过，也失去 5 次通过。两版都过的 133 组中，距离中位数从 5.57 降为 4.08 厘米。Chrome 的 432 个短程判定有 414 个和原生相同。')}</p>
    <h3>${t('Which starting set?','本局属于哪组？')}</h3>
    <p>${c.seed>=431501?t('The later seeds span 431501–431512. Only the original experiment used them for the first time. The corrected rerun reused them.','后设种子为 431501–431512。只有最早的冻结试验首次用到它们，修正后沿用这些种子。'):t('This is a development start. The corrected native counts are 10 initial, 111 tuned and 139 without sine out of 162 each.','这是开发组开局。修正版原生复算每版各 162 局，初始参数过 10 局、调参后过 111 局、去正弦后过 139 局。')}</p>
    <p>${c.original?t('Historical reset. Some feet could start inside the mat. The original fresh run scored 144 vs 189.','正在用旧初始化，一些脚会从垫内开始。作者旧版后设种子试验通过数为 144 和 189。'):t('The corrected reset probes close to the surface and estimates support with both floor materials.','本局用修正版，靠近表面再次探测高度，并计入两种地面的支撑。')}</p>
    <p>${t('The refit used nine calibration windows and changed motor delay from 20 to 25 ms along with gains and contact parameters. On seven separate windows, mean planar RMSE rose from 3.03 to 3.57 cm.',
       '重标定用了九个时间窗，把电机延迟从 20 改为 25 毫秒，并更改增益和接触参数。另七个核验窗口的平面均方根误差均值反而从 3.03 增至 3.57 厘米。')}</p>
    <p>${external('PROTOCOL.md',t('Frozen protocol','冻结规则'))}</p>`;
}

export function inspector(box,records,t){
  box.innerHTML=`<h3>${t('Recorded sensors · earlier controller','实机传感器记录 · 早期控制器')}</h3>
    <p>${t('Simulation is paused. The original scorer just checked 698 walking packets. These trials used tables derived from a factory network. All nine setup attempts stopped before a timed A/B walk could begin.','仿真已暂停。原判分函数已核对 698 个实机步行数据包。实机用的是从出厂网络提取表格的早期控制器。正弦对照的九次实机准备都在计时前中止。')}</p>
    <div class="kd-trials">${Object.keys(records).map(name=>`<button data-record="${name}">${t('Trial ','试验 ')}${name.slice(-2)}</button>`).join('')}</div>
    <div class="kd-caps"></div>
    <div class="kd-chart"><svg viewBox="0 0 360 112" aria-label="${t('Onboard odometry and inferred lifts','机载里程计与估计抬脚事件')}"></svg></div>
    <div class="kd-keys"><span>${t('Forward cm','前进 cm')}</span><span>${t('Yaw °','转向 °')}</span><span>${t('Left / right lift','左 / 右脚抬起')}</span></div>
    <input type="range" min="0" aria-label="${t('Inspect sensor packet','查看传感器包')}">
    <div class="kd-packet"></div><p class="kd-outcome"></p>
    <p>${t('Three long attempts, zero passes. The ten-second test requires ≥9.8 s continuous drive, >20 cm projected odometry, ≥16 alternating lifts in at least nine one-second windows and gaps under 1.1 s. Trial 13 was a short probe.','三次长尝试全部未过。十秒目标要求连续有效驱动 ≥9.8 秒，里程计投影超过 20 厘米，至少九个一秒窗口内有 ≥16 次交替抬脚，最长间隔 <1.1 秒。第 13 次是短探测。')}</p>
    <p>${t('A lift is inferred from two consecutive foot height differences over 4 mm, alternating sides. Onboard odometry can drift. Trial 15 was itself used to fit the earlier 6 mm model. The paired simulation uses a 5 mm mat.','抬脚由连续两拍足高差超过 4 毫米、左右交替推断。机载里程计可能漂移。早期 6 毫米模型就用第 15 次数据拟合，配对仿真采用 5 毫米垫子。')}</p>
    ${table([t('Trial 15','第 15 次'),t('Distance','距离'),t('Yaw','转角')],[
      tr(t('Uncalibrated','原估计'),'37.5 cm','+14.8°'),tr(t('Fitted to #15','同试验拟合'),'72.3 cm','−30.1°'),
      tr(t('Odometry','里程计'),'73.1 cm','−29.8°')])}
    <p>${t('The historical controller combines four nearby affine responses selected from 2,080 centres. The browser recomputes its stop decisions and lift counts. Only the separate native check rebuilds the four deployed arithmetic graphs.',
      '早期控制器从 2,080 个中心中选邻近的四个，将对应的仿射响应组合起来。浏览器复核的是监督器停止决定和抬脚计数。四份部署用算术图由独立原生脚本重建。')}</p>
    <p>${external('archive/controller.py',t('Earlier law','早期控制器'))} · ${external('archive/NOTICE',t('Table source','表格来源'))} · ${external('evidence/hardware.json',t('Trial settings','实机设置'))}</p>
    <p>${external('archive/verify.py#L125',t('Scorer','判分程序'))} · ${external('archive/supervisor.py',t('Supervisor','监督器'))} · ${external('EXPERIMENTS.md#what-ran-on-hardware',t('Record','原始记录'))}</p>`;
  const $=s=>box.querySelector(s);
  const slider=$('input'),plot=$('svg'),buttons=[...box.querySelectorAll('[data-record]')];
  const notes={
    live13:t('Short probe completed.','完成短探测。'),live14:t('Stopped after large heading drift.','朝向偏移过大，中止。'),
    live15:t('Braked at about 30° right and sat.','右转约 30° 后制动坐下。'),live16:t('Tipped at the mat edge.','在垫边倾倒。')
  };
  function select(name){
    buttons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.record===name));
    const {series,events,seconds,cm,passed,longest}=records[name];
    const end=series.at(-1);
    slider.max=series.length-1;slider.value=slider.max;
    const numbers=[[fmt(seconds)+' s',t('Drive','驱动')],[events.length,t('Lifts','交替抬脚')],[fmt(cm,1)+' cm',t('Odometry','里程计')],[fmt(end[2],1)+'°',t('Heading','朝向')]];
    $('.kd-caps').innerHTML=numbers.map(([x,k])=>`<span>${k}<b>${x}</b></span>`).join('');
    const x=s=>5+350*s/end[0],y=d=>60-.70*d;
    const path=i=>series.map(p=>fmt(x(p[0]))+','+fmt(y(p[i]))).join(' ');
    plot.innerHTML=`<line x1="5" x2="355" y1="60" y2="60" stroke="#4d5954"/>
      <polyline points="${path(1)}" stroke="#94eed3" fill="none" stroke-width="2"/>
      <polyline points="${path(2)}" stroke="#ffac77" fill="none" stroke-width="2"/>
      ${events.map(([time,sign])=>`<circle cx="${x(time)}" cy="${sign>0?97:106}" r="2.5" fill="${sign>0?'#b5cdfc':'#c4a2ed'}"/>`).join('')}
      <line y1="0" y2="111" stroke="#fff" opacity=".7"/>`;
    $('.kd-outcome').textContent=notes[name]+' '+t('Largest gap ','最长间隔 ')+fmt(longest)+' s · '+
      (name==='live13'?t('short command','短指令'):passed?t('pass','通过'):t('10 s failed','未达十秒'));
    slider.oninput=()=>{
      const [time,travel,yaw,applied,l,r]=series[+slider.value];
      plot.lastElementChild.setAttribute('x1',x(time));plot.lastElementChild.setAttribute('x2',x(time));
      $('.kd-packet').textContent=`#${+slider.value+1}/${series.length} · ${fmt(time,3)} s · ${fmt(travel,1)} cm · ${fmt(yaw,1)}°\n${t('Applied','指令')} ${fmt(applied)} m/s · ${t('Knees L/R','膝 左/右')} ${fmt(l,3)} / ${fmt(r,3)} rad`;
    };
    plot.onpointerdown=evt=>{
      // Use the actual SVG viewport, including centred aspect-ratio letterboxing.
      const point=plot.createSVGPoint();point.x=evt.clientX;point.y=evt.clientY;
      const local=point.matrixTransform(plot.getScreenCTM().inverse()).x;
      const t=(local-5)*end[0]/350;
      const k=series.reduce((k,p,i)=>Math.abs(t-p[0])<Math.abs(t-series[k][0])?i:k,0);
      slider.value=k;slider.oninput();
    };
    slider.oninput();
  }
  buttons.forEach(b=>b.onclick=()=>select(b.dataset.record));
  select('live15');
}
