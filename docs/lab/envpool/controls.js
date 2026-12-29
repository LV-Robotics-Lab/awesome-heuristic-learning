import {START,configs} from './simulation.js?v=stand';

// Keep the original #ant and #envpool links. Both routes select the same tab.
export function sceneMenu(id,search,t,svg){
  const key=search.get('control');
  const scene=id==='ant'?(key==='gait'?'gait':'ant'):key==='cheetah'||Object.hasOwn(configs,key)?key:'double';
  const cpg=scene==='cheetah'&&search.get('policy')==='cpg';
  const labels={
    humanoid:t('Humanoid','人形奔跑'),stand:t('Stand up','起身站稳'),
    double:t('Double pendulum','双倒立摆'),pole:t('Single pendulum','单倒立摆'),
    reach:t('Reacher','机械臂触点'),swim:t('Swimmer','游泳机器人'),ant:t('Ant','四足机器人'),cheetah:'HalfCheetah'
  };
  const notes={
    cheetah:t('Try both controllers on the same seed. Each has 50 seconds to cover ground using six motors. The score rewards forward speed and charges for effort.',
      '固定种子，比较两种控制器。机器人有 50 秒，用六个驱动器向前跑。速度越快得分越高，动作幅度越大扣分越多。'),
    stand:t('Watch the robot roll up, plant its feet and balance. At the end the torso must be above 1.05 m and upright. All 256 outcomes match. One published return differs by 0.000031.',
      '观察机器人如何卷身、蹬腿，再交替支撑。结束时躯干要高于 1.05 米且保持直立。256 局站立判定全部一致，1 局累计奖励与原表相差约 0.000031。'),
    humanoid:t('The runner uses its height, tilt and joint motion to balance each stride. Try seed 60040211 to see it fall. Orange marks the right limbs and five-metre intervals.',
      '机器人读取高度、躯干朝向和关节运动来保持平衡。选择种子 60040211 可观察摔倒。橙色标出右侧肢体，跑道上每隔 5 米有一道橙线。'),
    ant:t('Each step tests 96 plans. All 5,000 choices matched Python on identical inputs. Independent simulations diverge, first at step 86 on reset 1.',
      '每步试走 96 个方案。相同观测下 5,000 次选择都与 Python 一致。独立仿真时轨迹有差异，第一局从第 86 步起选出不同方案。'),
    gait:t('The early gait reads the robot’s posture at every step. Choose MPC to run the later controller with planning.',
      '早期步态每一步都会读取机器人的姿态。切到 MPC 可对比后来加入规划的版本。'),
    reach:t('The arm has one second to reach the orange target. Change the seed to move the goal and reset both joints.','机械臂有一秒时间靠近橙色目标。切换种子，改变目标和两个关节的初始状态。'),
    swim:t('Three links swim in a viscous fluid. Watch how the last 35 actions change as the 1,000-step limit approaches.','三段连杆在黏性流体中游动。观察临近第 1,000 步时，最后 35 步的动作如何变化。'),
    pole:t('The cart must keep the pole within 0.2 radians of vertical for 1,000 steps. Pushing it changes the test.','小车要在 1,000 步内把倾角控制在 0.2 弧度以内。推车会改变测试条件。'),
    double:t('Keep the tip above 1 m for 1,000 steps. Try a push to see how the cart recovers, then reset for a clean run.','连续 1,000 步让摆尖高于 1 米。可推车观察如何恢复，重置后回到无干扰测试。')
  };
  const opt=k=>'<option value="'+k+'"'+(scene===k||scene==='gait'&&k==='ant'?' selected':'')+'>'+labels[k]+'</option>';
  const selector='<label class="pool-scene"><select aria-label="'+t('MuJoCo environment','MuJoCo 环境')+'">'+
    '<optgroup label="EnvPool 1.4.0">'+['humanoid','stand','double','pole','reach','swim'].map(opt).join('')+'</optgroup>'+
    '<optgroup label="'+t('Compare policies','对比策略')+'">'+opt('ant')+opt('cheetah')+'</optgroup></select>'+svg('down')+'</label>';
  const policies=id==='ant'?[['ant','MPC'],['gait',t('Gait','步态')]]:scene==='cheetah'?[['gallop',t('Gallop','奔跑')],['cpg','PD–CPG']]:null;
  const active=id==='ant'?scene:cpg?'cpg':'gallop';
  const policy=policies?'<label class="pool-policy"><select aria-label="'+t('Controller','控制器')+'">'+policies.map(([value,title])=>
    '<option value="'+value+'"'+(value===active?' selected':'')+'>'+title+'</option>').join('')+'</select>'+svg('down')+'</label>':'';
  const first=scene==='cheetah'?100:START;
  const seed=Number(search.get('seed'));
  const seeds='<label class="seed"><span>'+t('Seed','种子')+'</span> <select aria-label="'+t('Seed','种子')+'">'+
    Array.from({length:scene==='cheetah'?5:256},(_,i)=>'<option'+(seed===first+i?' selected':'')+'>'+(first+i)+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const push=scene==='double'||scene==='pole'?'<button class="push">'+t('Push cart','推车')+'</button>':'';
  const reset=Number(search.get('episode'));
  const episode='<label class="seed"><span>'+t('Episode','局次')+'</span> <select aria-label="'+t('Episode','局次')+'">'+
    [1,2,3,4,5].map(i=>'<option value="'+i+'"'+(i===reset?' selected':'')+'>'+i+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const head=selector+policy+(id==='ant'?episode:seeds+push);
  return {scene,head,cpg,note:notes[scene]};
}
