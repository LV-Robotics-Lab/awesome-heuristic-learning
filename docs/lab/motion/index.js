import {outline as handoff} from '../jepa2265/index.js?v=hand';
import {settings,dynamic} from './options.js';
import {experiment} from './engine.js';

function outline({task,kind,method},t){
  const moving=dynamic(kind),model=method==='jepa';
  const arms=handoff({task,revision:'yq'},t);
  const detail={
    preload:t('The last two frames look the same in A and B. Look at the first frame to see which side the spring pulls toward.',
      'A、B 最后两帧的滑块位置重合。看第一帧才能分辨弹簧朝哪边拉。'),
    velocity:t('The slider can arrive at the same position from either side. Follow its earlier path to tell which way it is moving.',
      '滑块能从两边到达同一个位置。看前面的路线才能分辨它正往哪边滑。'),
    impact:t('The slider can hit a stop and rebound while the camera is off. Where will the row go?',
      '相机关掉以后，滑块可能撞到限位再弹回来。字母行应该摆在哪儿？'),
    photo:t('A photo specifies the order of the four letters. Here the target row stays centered.',
      '一张目标照片规定四个字母的顺序。这组目标行居中。'),
    check:t('Compare a full scan with an early stop. An overhead photo checks the move after a placement.', '可比较完整检查和提前停止。每次摆放后，头部相机会回看结果。'),
    goal:t('Give the same arm different ways to choose a slot. The goal photo is the only instruction.',
      '同一套双臂程序可以用不同方法选格。目标照片是唯一的任务指令。')
  }[kind];
  const how={
    jepa:moving?t('The compact controller has 57 fitted coefficients. A small tanh network forecasts the shift. A second fitted model assigns letters to slots.','紧凑程序有 57 个拟合系数。小型 tanh 网络预测位移，另一个拟合模型负责给字母选格。'):
      t('The compact policy uses its 14 slot coefficients. Its motion branch stays idle.','紧凑策略只用到 14 个选格系数，运动预测分支跳过。'),
    rgb:t('This control uses the photo alone. It assumes the row stays centered.','这个对照只用目标照片，假定整行居中。'),
    latest:t('Use the most recent position as the forecast.','用最后一帧估计的位置直接预测。'),
    constant:t('Extrapolate the last two readings at constant speed.','用最近两次读数作匀速外推。'),
    linear:t('Fit a linear forecast to three readings. Clip its output at the end stops.','对三次读数作线性预测，在限位处截断输出。'),
    clipped:t('Fit a linear forecast with clipping in the objective.','用训练时已考虑截断的线性模型预测位置。'),
    adaptive:t('The model stops when both the prediction error and distance to the goal fall below 0.01 in embedding space.','当嵌入空间中的预测误差和目标残差都小于 0.01 时，模型提前停下。'),
    full:t('The forward predictor picks a destination, then the arms run the full check schedule.','正向模型选格后，双臂执行完整的复查流程。'),
    softmax:t('The improved inverse rule normalizes each candidate against all five actions, including leaving the slot alone.','修订后的逆向规则用所有五种动作对候选值归一化，其中包括留在原处。'),
    forward:t('A learned model predicts the four slots after each possible move. Pick the row closest to the photo.','学习得到的模型对每个候选动作预测整行结果。选与照片最接近的那一行。'),
    direct:t('The inverse model chooses a slot by comparing a move with leaving it alone.','逆模型比较放入字母与保持原样的分数来选格。'),
    template:t('Match each color patch against average images from training.','把每块颜色与训练集中各字母的平均图像比较。'),
    fixed:t('Always place J, E, P and A in that order. The arm ignores the goal photo.','双臂忽略目标照片，固定排成 J、E、P、A。')
  }[method];
  const events=[
    ['photo','C = photograph(goal)',t('The benchmark takes a separate goal photo. Only a small strip near the bottom describes the desired row. The page loads the original pre-noise image, applies the sensor seed and checks the pixel digest.','评测单独拍摄目标图，底部窄条给出目标顺序。页面载入原始无噪声图，用相机种子加噪，并核对像素摘要。')]];
  if(moving)events.push(
    ['spring','mj_step(rail, guide)',t('Advance the spring by 2 ms. The arms wait. The camera stops at 0 ms. The next 240 ms stay hidden from the policy.','每次推进弹簧 2 毫秒，双臂等待。相机到 0 毫秒关掉，此后 240 毫秒的运动对策略不可见。')],
    ['capture','H.append(camera.read())',t('Read a 320 × 240 RGB frame. Orange rides the middle rail. The other two colors are distractors. No velocities or spring settings are supplied.','读取 320 × 240 的 RGB 帧。橙色块位于中间轨道，另两种颜色是干扰物。策略看不到速度或弹簧设定。')]);
  events.push(['init',moving?(method==='rgb'?'policy = baseline(C)':'policy = controller(C, H)'):method==='fixed'?'policy = controller()':'policy = controller(C)',how]);
  if(moving){
    if(!model)events.push(['match','columns = match_templates(C)',t('Find the closest of the four patches for each letter using squared distance to the training templates. Numbers in the display start at one.','分别找与各字母训练模板平方距离最小的格子。界面从第一格开始编号。')] );
    if(method!=='rgb')events.push(['feature',model?'I = project(H)':'z = color_moments(H)',model?t('The program weights RGB by [9676, 1473, −5495], measures position around column 159.5, and mixes all three times into eight numbers. These are inputs to tanh.','RGB 的权重是 [9676, 1473, −5495]。程序以 159.5 列为中心加权，再把三个时刻混合成八个数，送给 tanh。'):t('Reduce each camera frame to one horizontal color moment. This leaves three scalars.','每帧沿横向计算一个颜色矩，三帧得到三个数。')]);
    events.push(['predict',model?'N = (tanh(I+K) + tanh(I-K)) @ w':{rgb:'N = 0',constant:'N = clip(3*z[2] - 2*z[1])',latest:'N = clip(z[2])'}[method]??'N = clip(z @ weights)',model?t('Each of the eight inputs uses both signs of the same bias. The final dot product returns millimeters. The forecast is now fixed, before the hidden interval is simulated.','八个输入分别用同一个偏置的正负值。点积给出毫米数。程序先锁定预测，再模拟隐藏时段。'):how],
      ['reveal','origin = guide.position_mm()',t('Only the evaluator uses the true position. A single error shifts every target slot. The arms never receive this value.','只有评测器使用真实位置。一次预测偏差会影响四个格子。双臂程序得不到这个值。')]);
  }
  events.push(['scene','start_arm_clock()',t('The arm scene now takes over. The policy sees the work surface through head and wrist cameras on request.','切换到双臂场景，程序可按需请求头部和腕部相机图像。')]);
  for(const [key,line] of Object.entries(arms.indices)){
    if(key==='action'&&kind==='check')events.push(['monitor','surprise, residual = check(head)',t('The first head image after each placement is compared to the prediction and then the goal. The two mean squared differences are unitless. Only the adaptive program uses them to stop early.','每次摆放后，第一张俯视图依次与预测结果和目标图对比。两项均方误差都没有单位，只有自适应策略会据此提前停止。')]);
    if(key==='action')events.push(['slot','column = choose_slot(letter)',model?t('Read four 40 × 40 patches from the goal and head images. The nearest color change to this letter’s learned offset wins. The arm can try again if a letter moves.','读取目标和头部图像中的四块 40 × 40 区域，选择颜色变化最接近该字母已学偏移的格子。字母被挪动后可以重试。'):how]);
    events.push([key,arms.lines[line],arms.guide.notes[line]]);
  }
  return {indices:Object.fromEntries(events.map(([k],i)=>[k,i])),lines:events.map(e=>e[1]),
    guide:{title:moving?t('Where will the slider be in 240 ms?','240 毫秒后，滑块在哪儿？'):t('How can a photo tell two arms what to spell?','双臂如何从照片读出字母顺序？'),
      summary:detail+' '+how,notes:events.map(e=>e[2])}};
}

export async function load({mj,zh=false,options=settings(new URLSearchParams()),signal=new AbortController().signal}={}){
  const t=(en,cn)=>zh?cn:en;
  const run=await experiment(mj,options,t,signal),{sim,code,table}=run;
  const {indices,lines,guide}=outline(options,t);
  const shapes=sim.visual.shapes.filter(o=>!o.name.startsWith('wall_'));
  return {
    mj:sim.renderer,model:sim.model,data:sim.data,visual:{shapes,meshes:sim.visual.meshes},
    camera:{eye:[0,-.34,1.165],target:[0,-.075,.08],fit:1.14,fov:37,order:sim.trial.order},dt:.002,
    source:code.source,raw:code.code,language:'Python',lines,guide,indices,params:code.params,
    paceByEvent:true,
    *tick(){
      for(const {kind,value,hold} of run.tick())yield {line:indices[kind],value,hold};
      return table.verdict!==null;
    },
    reset:run.reset,detail:run.detail,readout:run.readout,dispose:run.dispose,time:run.time,
    result:()=>table.verdict,diagnostic:run.diagnostic
  };
}
