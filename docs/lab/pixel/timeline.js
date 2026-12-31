// Only session-local events are retained. Every view (calls, scene, camera,
// timeline and source highlight) names the same returned Python operation.
export function createHistory() {
  const log=[];
  let state,group=0;
  function accept(packet) {
    if(packet.kind==='reset'){
      log.length=0;
      group=0;
      state={issued:0,seq:1,start:0,camera:0,trail:[],best:0,skill:'init'};
    }
    for(const op of packet.events){
      const {key,data}=op;
      state={...state,op};
      if(key==='reset'||key==='step'){
        const {issued,pixels,state:physical,coverage,end}=packet;
        Object.assign(state,{issued,physical,pixels,coverage,end,
          ticks:packet.ticks||0,best:packet.best||0,
          trail:[...state.trail.slice(-29),physical.slice(0,2)]});
        if(key==='reset')state.input=pixels;
        else state.target=data[0];
      }
      if(key==='make_observation'){
        if(data[0]!==0)group=log.length;
        Object.assign(state,{start:group,seq:1+data[0]/8,camera:data[0],input:state.pixels,
          observation:data[1],evidence:null,pose:null,chunk:null,target:null,proposed:null,mode:null});
      }
      if(key==='evidence')state.evidence=data[1];
      if(key==='_fit'||key==='measure'||key==='_update_block'){
        state.pose=data[0];
        state.mode=key==='_update_block'?data[1]:'fit';
      }
      if(key==='_decide'||key==='_replan'||key==='_escape'){
        state.skill=key==='_escape'?'escape':data[key==='_decide'?0:1];
      }
      if(key==='predict')state.proposed=packet.targets;
      if(key==='check_actions'){
        state.chunk=packet.targets;
        state.debug=packet.debug;
      }
      if(key==='model_step'||key==='_propagate'){
        state.target=data[0];state.pose=data[1];state.mode='model';
      }
      if(key==='on_action_issued')state.target=packet.target;
      log.push(state);
    }
  }
  return {log,accept};
}

const unit=x=>Number(x).toFixed(1);
export const xy=a=>a?unit(a[0])+' · '+unit(a[1]):'—';
const pose=a=>a?xy(a)+' · '+unit(a[2]*180/Math.PI)+'°':'—';
const rms=n=>n==null?'—':n.toFixed(4);
export const pct=x=>(x*100).toFixed(Math.abs(.95-x)<.001?3:1)+'%';
export function skill(k,t){
  return ({init:t('Reset','复位'),push:t('Push','推移'),search:t('Search','搜索'),
    hold:t('Hold','等待'),escape:t('Escape','脱离')})[k]||k;
}
export function describe(op,t,s){
  const {key:k,data:d}=op;
  const [a,b,c,v]=d;
  switch(k){
    case 'reset':return ['#'+a+' · '+xy(b),t(
      'The seed places a disc and a T. Green marks the fixed goal. Only the disc can be commanded.',
      '种子决定圆盘和 T 块的初始位置。绿色区域是固定目标，程序只能控制圆盘。')];
    case 'make_observation':return ['RGB 96×96 · '+xy(b),t(
      'Read the actual RGB frame and disc XY. The simulator keeps the T pose and coverage private.',
      '读取真实 RGB 图像和圆盘坐标。策略看不到仿真器里的 T 块位姿和覆盖率。')];
    case '_update_agent':return [xy(a),t(
      'Trust the measured disc position. Estimate velocity from targets the evaluator actually sent.',
      '使用实测圆盘位置，速度由实际发出的控制目标估算。')];
    case 'evidence':return [a+' px > 0.5',t(
      'Subtract image brightness from the fitted background. Switch RGB to Δ to inspect these values.',
      '用拟合背景减去图像亮度，再归一化。点击 RGB 旁的 Δ 可看本次差值。')];
    case 'global_candidates':return [a+' → '+b,t(
      'Match rotated T templates and keep distinct hypotheses to refine.',
      '匹配不同旋转角度的 T 模板，保留不同的候选位姿供后续细化。')];
    case '_fit':return ['RMS '+rms(b)+' · '+pose(a),t(
      'Fit a soft T silhouette by least squares, excluding the disc. The orange outline shows this candidate.',
      '遮去圆盘后，用最小二乘拟合 T 轮廓。橙色虚线显示当前候选位姿。')];
    case 'measure':return [(b?t('Global','全局'):t('Local','局部'))+' · '+v+' px · RMS '+rms(c),t(
      'Return the best fit. A poor or abruptly changing local match triggers a global search.',
      '返回最佳拟合。局部拟合不佳或位姿突变时触发全局搜索。')];
    case 'accept':return [a?t('Accepted','接受'):t('Rejected','拒绝'),t(
      'Test the fit residual, visible area and fraction of the template supported by the pixels.',
      '根据拟合误差、可见面积和有图像证据的模板比例决定是否接受。')];
    case '_update_block':return [pose(a),b==='vision_static_mean'?t(
      'Average consistent measurements while the model predicts that the T stayed still.',
      '模型预测 T 块静止时，对前后一致的多次视觉测量取均值。'):b==='vision'?t(
      'The estimator accepted this pose directly from the image.',
      '估算器接受了由图像拟合出的当前位姿。'):t(
      'Inspect the fallback feature state after a rejected or missing visual measurement.',
      '未得到可用视觉测量，查看策略保存的备用状态。')];
    case '_evaluate':return [a+' / '+b,t(
      'Count finite costs over candidate contacts and push distances. A model predicts their effects.',
      '模型预测各接触点和推移距离的效果。这里统计代价为有限数值的候选项。')];
    case '_lookahead':return [String(a),t(
      'Try a second push from promising intermediate poses.',
      '从有希望的中间位姿继续评估第二次推移。')];
    case 'plan':return [d.length?a+' · '+t('edge ','边 ')+b+' · '+c:t('No feasible push','无可行推法'),t(
      'Select a verified approach and push. If none qualifies, the caller can fall back to holding.',
      '选择经模型验证的接近与推移路径。没有合格方案时，调用方可改为等待。')];
    case '_track_progress':return [a+' · '+b,t(
      'Compare observed progress with the previous plan before choosing another push.',
      '把观测到的推进量与上一条计划对比，再决定下一次推移。')];
    case '_escape':return ['d = '+unit(a),t(
      'The disc overlaps the estimated block. Exit first, then plan again.',
      '圆盘与估计的 T 块重叠，先脱离再重新规划。')];
    case '_hold_plan':return [a+' XY',t(
      'Generate a retreat or hold trajectory and predict its effect.',
      '生成后撤或等待轨迹，预测对 T 块的影响。')];
    case '_replan':return [a+' → '+skill(b,t)+' · #'+c,t(
      'Choose a new plan on the first observation, at a skill boundary or when an observation contradicts the prediction.',
      '首次决策、观测偏离预测或当前技能结束时，采用新的计划。')];
    case '_decide':return [skill(a,t)+' · k = '+c,t(
      'Continue the current skill or use the newly chosen one to generate XY targets.',
      '沿用现有技能或执行刚确定的新技能，生成圆盘目标坐标。')];
    case 'predict':return [a+' × 2 · '+c,t(
      'The policy returns sixteen XY pairs. They describe desired disc positions, not block motion.',
      '策略返回 16 对坐标，表示圆盘的目标位置。T 块的运动由接触求解。')];
    case 'check_actions':return [xy(b)+' · 8 / '+a,t(
      'Validate all sixteen rows. Send up to eight before observing again. Dots mark targets in order.',
      '验证 16 行坐标，最多执行前 8 行再重新观测。场景中的圆点按顺序标出目标。')];
    case 'model_step':return [xy(a)+' → '+pose(b),t(
      'Advance the fitted contact model for this command. The orange outline is its prediction before physics.',
      '用本条指令推进拟合的接触模型。橙色虚线是物理步进之前的预测。')];
    case '_propagate':return [xy(a),t(
      'Keep predicted position and velocity for the next observation. The physical disc has not moved yet.',
      '保存预测的位置与速度供下一次观测使用。此刻物理圆盘尚未移动。')];
    case 'on_action_issued':return ['#'+a+' · k = '+b,t(
      'Register the actual command with the policy before stepping the environment.',
      '先向策略确认本次实际发送的指令，再推进环境。')];
    case 'step':return [xy(a)+' · '+pct(b),t(
      'Run '+s.ticks+' contact solves at 100 Hz. The task ends above 95% overlap or at 300 commands.',
      '以 100 Hz 推进 '+s.ticks+' 次接触求解。覆盖率超过 95% 或满 300 条指令时结束。')];
    default:throw Error('Unexpected Python event '+k);
  }
}
