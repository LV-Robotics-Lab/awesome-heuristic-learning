import {f,feet,signed,fmtTime,verdict,adjust} from './guide.js';
import {limits,passes,comparison,modes,variants,variant,titles} from './config.js';

const heading=txt=>'<h4>'+txt+'</h4>';
const p=txt=>'<p>'+txt+'</p>';
const table=(keys,rows)=>'<table><thead><tr>'+keys.map(x=>'<th scope="col">'+x+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((x,i)=>i?'<td>'+x+'</td>':'<th scope="row">'+x+'</th>').join('')+'</tr>').join('')+'</tbody></table>';
const mark=(txt,ok)=>ok==null?txt:'<strong data-ok="'+!!ok+'">'+txt+'</strong>';
const cell=(k,v)=>v==null?'—':mark(v,passes(k,v));
const meta=(key,v)=>'<div><span>'+key+'</span><b>'+v+'</b></div>';
const keyNames=t=>({
  forward_mm:t('Travel · mm','前进 · mm'),cross_mm:t('Side drift · mm','侧移 · mm'),
  tilt_mrad:t('Tilt · mrad','倾角 · mrad'),yaw_mrad:t('Yaw · mrad','偏航 · mrad'),
  recover_mrad:t('Recovery · mrad','恢复 · mrad'),stop_mm_s:t('Stop · mm/s','停止 · mm/s'),fault:t('Fault','异常')
});
export function score(t,s,c,refs){
  const z=s.result,r=comparison(refs,c,z),now=t('This run','本次'),archive=t('Archive','原档');
  let body=table([t('Check','判据'),t('Limit','限值'),now,archive],
    refs.metrics.map((k,i)=>[keyNames(t)[k],(k==='forward_mm'?'≥ ':k==='fault'?'= ':'≤ ')+limits[k],cell(k,z?.metrics[k]),cell(k,r?.[i+2])]));
  if(!z)return body+p(t('Run to end for the final distance, peak errors and verdict. You can inspect both recovery windows in the meantime.',
    '运行到结束才有最终距离、偏差峰值和判定。运行中也可查看两次恢复窗口。'));
  const agree=r&&r[0]===z.passed&&refs.metrics.every((k,i)=>r[i+2]===z.metrics[k]);
  body+=p(mark(verdict(z.passed,t),z.passed)+' · '+z.steps+t(' physics steps',' 个物理步')+
    (r?' · '+mark(agree?t('Seven values agree','七项数值相符'):t('Values differ','数值有差异'),agree):''));
  body+=p(t('Recovery windows ','两次恢复倾角 ')+z.windows.join(' / ')+' mrad. '+
    t('Any loss of height below 180 mm, non-foot ground contact or simulator fault fails the trial.',
      '机身低于 180 毫米、脚以外的部位触地或仿真异常都会导致失败。'));
  if(c.scene==='pair'){
    const base=c.row&~1;
    body+=heading(t('Same start · published results','同一起点 · 已发表结果'))+
      table([t('Rule','规则'),t('No push','无推力'),t('Two pushes','两次侧推')],
        variants.map((v,i)=>[v,...[base,base+1].map(n=>{
          const [ok,,mm]=refs.archive[n][i];
          return mark(verdict(ok,t)+' · '+mm+' mm',ok);
        })]))+p(t('A pair passes only when both walks pass. Toggle the pushes or change the rule to rerun either walk.',
          '两次均通过才算配对通过。可切换推力或规则，独立重跑同一起点的两次行走。'));
  }else{
    const choices=[0,3,4,5];
    body+=heading(t('At 3.132 s · published results','3.132 秒 · 已发表结果'))+
      table([t('Choice','选择'),'A','B','C'],choices.map(k=>[adjust(k,t),...['A','B','C'].map(id=>{
        const [ok,,mm]=refs.abc[id][String(k)];return mark(mm+' mm',ok);
      })]))+
      p(t('Green distances passed all seven checks. The fourth column above the verdict uses the recorded walk for the same action at 3.132 s. Later decisions have no matching row in this four-action table.',
        '绿色距离表示通过七项检查。上方第四列以 3.132 秒时相同动作的原档作比较。四种动作的对照表中没有延后决策的对应项。'));
  }
  if(r)body+=heading(t('Trajectory fingerprints','轨迹摘要'))+
    p(now+' <code>'+z.history.slice(0,16)+'…</code> · '+archive+' <code>'+r[1].slice(0,16)+'…</code>')+
    p(r[1]===z.history?t('The hashes of all positions, velocities and controls agree.','整段位置、速度和控制的哈希相同。'):
      t('Floating-point values differ from the published run. Use the seven integer checks above to compare outcomes.',
        '浮点轨迹与原始记录有差异。请使用上方七项整数判据比较结果。'));
  return body;
}
export function input(t,s,c){
  const d=s.input,tr=variant(c);
  let body='<section>'+meta(t('Test','试验'),titles(t)[tr])+meta(t('Controller','控制器'),modes(t)[c.mode])+
    meta(t('Step','台阶'),d.rise+' mm')+meta(t('Foot friction','足底摩擦'),f(d.friction,4))+
    meta(t('Start height','起始高度'),f(d.height*1000,1)+' mm')+meta(t('Start yaw','起始偏航'),signed(d.yaw*1000,2)+' mrad')+'</section>';
  if(c.scene==='pair')body+=p(t('Round 37 · walk ','第 37 轮 · 行走编号 ')+c.row+' · '+
    (tr==='target'?t('targeted starts','定向开局'):t('balanced starts','均衡开局'))+
    t('. Each pair shares the starting pose, friction and terrain.','. 每一对的初始姿势、摩擦和地形相同。'));
  else body+=p(t('These three starts test the same policy on a 45 mm step. From A to B the 32 ms pitch rate change differs by only 19 mrad/s. The cutoff matters because lifting helps A but can cost B a pass.',
    '三种开局都使用 45 毫米台阶。A 与 B 在 32 毫秒内的俯仰角速度变化只差 19 毫弧度每秒。抬腿能挽救 A，却可能让 B 失败，因此分界值很重要。'));
  body+=heading(t('Simulator schedule','仿真时序'))+
    table([t('Start','开始'),t('Push · Y','侧推 · Y'),t('Recovery check','恢复检查')],d.at.map((step,i)=>[
      fmtTime(step*2),signed(d.push[i],2)+' N',f(step*.002+.6,3)+' – '+fmtTime(step*2+900)
    ]));
  body+=p(t('Each force lasts 120 ms. The controller sees the joint and IMU signals, with no advance notice. The step starts at 420 mm. The green line marks the 650 mm travel target.',
    '每次侧推持续 120 毫秒。控制器只收到关节与惯性信号，不知道推力时序。台阶从 420 毫米开始，绿线标记 650 毫米前进目标。'));
  return body;
}
export function signals(t,s,c){
  const v=s.imu,pitch=v?.[4]?.[1],known=s.intervention||s.decision;
  const flag=v?v.slice(1,4).map(x=>signed(x*1000)).join(' / ')+' mrad':'—';
  let body=heading(t('Sensors at the last control call','最近一次控制的传感器读数'))+
    '<section>'+meta(t('Roll / pitch / yaw','横滚 / 俯仰 / 偏航'),flag)+
    meta(t('Pitch rate','俯仰角速度'),v?signed(pitch*1000,1)+' mrad/s':'—')+
    meta(t('Estimated X','估计位置 X'),s.estimate?f(s.estimate[0]*1000,2)+' mm':'—')+
    meta(t('Actual X','实际位置 X'),f(s.q[0]*1000,2)+' mm')+
    meta(t('Left height gap','左前脚高差'),s.rise?signed(s.rise[0][0],1)+' mm':'—')+
    meta(t('Right height gap','右前脚高差'),s.rise?signed(s.rise[0][1],1)+' mm':'—')+'</section>';
  body+=p(t('The estimator uses leg motion and body rotation to track X. The simulator supplies the actual position only to the display and judge.',
    '估计器由腿部运动与机身旋转跟踪 X。仿真器只向显示与评测提供实际位置。'));
  if(s.delta){
    const [change,threshold,old,rate]=s.delta;
    body+=heading(t('Recorded change over 32 ms','决策时的 32 毫秒变化'))+
      p(rate+' − ('+old+') = '+change+(change<threshold?' < ':' ≥ ')+threshold+' mrad/s');
  }
  if(known)body+=p(fmtTime(known[0])+' · '+adjust(known[1],t));
  if(c.mode==='later'&&s.prep)body+=p(t('The original experiment first ran the frozen rule from rest. Its travel was ','原始实验先从头执行冻结规则。该次前进 ')+
    s.prep.metrics.forward_mm+' mm. '+(s.prep.tick?t('Next legal opportunity at ','下一个合法干预时刻为 ')+fmtTime(s.prep.tick):t('No later opportunity.','没有后续机会。')));
  body+=heading(t('Latest commands · N·m','最近力矩指令 · N·m'))+
    table([t('Leg','腿'),t('Hip','髋'),t('Thigh','大腿'),t('Knee','膝')],feet.map((k,i)=>[k,...[0,1,2].map(j=>signed(s.motor?.[3*i+j],2))]));
  return body;
}
