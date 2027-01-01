import {project,model,terms,release} from './assets.js';

export const id='microduck-repair';
export const app='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/'+id+'/';
export const link=(href,text)=>'<a href="'+href+'" target="_blank" rel="noopener noreferrer">'+text+' ↗</a>';
const select=(name,caption,opts)=>'<select class="dr-'+name+'" aria-label="'+caption+'" title="'+caption+'">'+
  opts.map(([v,s])=>'<option value="'+v+'">'+s+'</option>').join('')+'</select>';
export const put=(x,s)=>{if(x.textContent!==s)x.textContent=s};
export const fmt=(n,p=2)=>Number.isFinite(n)?n.toFixed(p):'—';
export const jobOf=test=>['sit_stand','ground_pick'].includes(test)?test:'walk';
export const trialOf=(config,test)=>config.tests[jobOf(test)].find(x=>x.test_id===test);

export function layout(t){
  const top='<b class="dz-title">Microduck</b>'+
    select('env',t('Change in the simulator','仿真变化'),[
      ['env_02',t('IMU offset','IMU 偏角')],['env_03',t('6° uphill','上坡 6°')],['env_01',t('Worn gears','齿轮磨损')],
      ['env_04',t('Ice','冰面')],['env_05',t('Weak knee','膝关节无力')],['env_06',t('120 g load','负载 120 g')]
    ])+
    select('test',t('Task and speed in m/s','任务与速度（米/秒）'),[
      ['nominal',t('Walk · 0.20','行走 · 0.20')],['slow',t('Slow · 0.10','慢走 · 0.10')],
      ['heldout',t('Held out · 0.15','留出 · 0.15')],['endurance',t('10 s · 0.20','10 秒 · 0.20')],
      ['sit_stand',t('Sit & stand','坐下起立')],['ground_pick',t('Beak reach','低头触地')]
    ])+
    select('seed',t('Same random seed for both robots','两台机器人使用同一随机种子'),
      Array.from({length:10},(_,i)=>[1000+i,String(1000+i)]));
  const lane='<button class="dr-lane"><span></span><strong></strong><small></small></button>';
  const html=`
    <div class="dr-display">
      <div class="dr-world" role="group" aria-label="${t('Matched simulation runs','配对仿真')}">
        <div class="dr-options">
          ${select('view',t('Camera','镜头'),[['pair',t('Both','对照')],[0,t('Frozen','原版')],[1,t('Selected','锁定版')]])}
          <button class="dr-center" title="${t('Reset camera','重置镜头')}" aria-label="${t('Reset camera','重置镜头')}">⌖</button>
        </div>
        <output class="dr-clock"></output>
        <div class="dr-edge"><span></span><span></span></div>
      </div>
      <div class="dr-results">${lane}${lane}</div>
      <div class="dr-caption"><span></span><button>${t('Scorecard','判据')}</button></div>
    </div>
    <div class="dr-open">
      <strong>${t('Can the same gait handle a tilted sensor?','传感器装歪后，同一套步态还能走吗？')}</strong>
      <div class="dr-preview"><span></span><b>→</b><span></span></div>
      <p class="dr-note"></p>
      <button class="dr-load">${t('Run both robots','同时运行两台机器人')}</button>
      <output></output>
      <small>${t('Robot by ','机器人模型 ')}${link(model,'Pollen Robotics')} · ${link('https://creativecommons.org/licenses/by-nc-sa/4.0/','CC BY-NC-SA 4.0')}
        · <button class="dr-import">${t('Use local STLs','导入本地 STL')}</button></small>
      <input type="file" accept=".stl" multiple hidden>
    </div>
    <aside class="dr-score" hidden><header><strong>${t('How this test is scored','本项如何判分')}</strong>
      <button aria-label="${t('Close scorecard','关闭判据')}">×</button></header><div></div></aside>`;
  return {id,top,html,style:new URL('./style.css',import.meta.url),link:project};
}

export function context(env,t){
  return ({
    env_02:t('The IMU is mounted 4° forward in pitch and 3° off in roll. Both robots start in the same pose.',
      'IMU 的俯仰和横滚分别偏了 4°、3°。两台机器人从同一姿态起步。'),
    env_03:t('The floor rises 6° along the direction of travel. Height is measured above the tilted surface.',
      '沿行进方向上坡 6°，高度以倾斜地面为基准。'),
    env_01:t('Worn gears introduce ±1° of free play and multiply gearbox drag by 1.4. Encoders read the output shaft.',
      '齿轮有 ±1° 的回差，传动阻力为原来的 1.4 倍。编码器读到的是输出轴。'),
    env_04:t('The coefficient of friction drops to 0.15. A leg can move while its foot slides.',
      '摩擦系数降至 0.15，脚可能打滑，腿部动作与行进距离不再一致。'),
    env_05:t('The left knee delivers 55% of the usual torque, even if both legs receive symmetric commands.',
      '即使两腿给定对称指令，左膝转矩也只有正常值的 55%。'),
    env_06:t('A 120 g mass sits forward and to the right of the trunk. The orange block shows its mounting position.',
      '躯干右前方加装 120 克负载。橙色方块标出安装位置。')
  })[env];
}

export function grading(job,t){
  if(job==='walk')return t('Displacement divided by the full test duration must match the target within 30%. Heading may drift at most 30°. A seed passes only if the robot survives and passes all four walks.',
    '用总位移除以预定时长，速度误差最多 30%，航向最大偏移不超过 30°。每个种子须完成并通过四项行走。');
  if(job==='sit_stand')return t('At every sample from 3 to 4 s, trunk height must stay below 7.5 cm and tilt below 20°. From 8 to 9 s it must stand above 10 cm with tilt below 15°.',
    '第 3 到 4 秒每帧躯干高度低于 7.5 厘米、倾角小于 20°。第 8 到 9 秒站高超过 10 厘米、倾角小于 15°。');
  return t('At one tick from 0.8 to 2.4 s, the beak must come within 3.5 cm of the floor with downward alignment ≥ 0.7. Head contact must stay ≤ 1 N. From 3.2 to 4 s it must stand above 10 cm with tilt below 15°. No object is lifted.',
    '第 0.8 到 2.4 秒中至少一帧，喙离地不超过 3.5 厘米且朝下对齐度 ≥ 0.7。头部接触力 ≤ 1 牛。第 3.2 到 4 秒站高超过 10 厘米、倾角小于 15°。这里没有抓起物体。');
}

export function score(area,t,options,programs,lanes){
  const {job,env,seed}=options;
  const labels={speed:t('Speed','速度'),yaw_drift:t('Peak heading drift','最大航向偏移'),max_tilt:t('Peak tilt','最大倾角'),
    beak_height:t('Beak height','喙高度'),beak_down_align:t('Downward alignment','朝下对齐度'),
    head_force:t('Head force','头部接触力'),sit_height:t('Seated height','坐姿高度'),sit_tilt:t('Seated tilt','坐姿倾角'),
    stand_height:t('Standing height','站姿高度'),stand_tilt:t('Standing tilt','站姿倾角')};
  const status=v=>v?t('Pass','通过'):t('Fail','失败');
  const titles=[t('Frozen','原版'),t('Selected','锁定版')];
  const marks=lanes.map(l=>l.verdict);
  const tests=(marks.find(Boolean)?.criteria||[]).map(c=>c.name);
  const cell=v=>v?'<td class="'+(v.passed?'hit':'miss')+'">'+(Number.isFinite(v.value)?
    fmt(v.value,v.unit==='m'||v.unit==='m/s'?4:2)+' '+v.unit:t('Missing','未完成'))+'</td>':'<td>—</td>';
  const item=(key,vals)=>'<tr><th>'+key+'</th>'+vals.map(s=>'<td>'+s+'</td>').join('')+'</tr>';
  area.innerHTML='<p>'+context(env,t)+' '+grading(job,t)+' '+t('A tilt above 60° stops the run.','倾角超过 60° 即终止。')+'</p>'+
    '<table>'+item(t('In this browser · ','浏览器当前测试 · ')+seed,titles)+
    tests.map(k=>'<tr><th>'+labels[k]+'</th>'+marks.map(m=>cell(m?.criteria.find(c=>c.name===k))).join('')+'</tr>').join('')+
    item(t('This test','本项结果'),marks.map(v=>v?status(v.passed):'—'))+
    item(t('Published · all tests for ','公开记录 · 全部子项 ')+seed,programs.map(p=>status(p.passed[seed])))+
    item(t('Published · 10 seeds','公开记录 · 10 个种子'),programs.map(p=>p.passes+'/10'))+'</table>'+
    '<p>'+t('The author froze a separate repair for each fault and task. Try 0 keeps the original program. All ten exam seeds are now public.',
      '每种故障和任务各自锁定一份程序。第 0 版表示保留原版。10 个考试种子现已公开。')+'</p>'+
    '<p>'+link(release,t('Published programs','公开程序'))+' · '+link(app+'results.csv',t('Paired results','配对结果'))+' · '+link(terms,'Pollen Robotics')+'</p>';
}
