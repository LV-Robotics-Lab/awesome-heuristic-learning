import {START,configs} from './simulation.js';

// Keep the original #ant and #envpool links. Both routes select the same tab.
export function sceneMenu(id,search,t,svg){
  const key=search.get('control');
  const scene=id==='ant'?(key==='gait'?'gait':'ant'):Object.hasOwn(configs,key)?key:'double';
  const labels={
    double:t('Double pendulum','双倒立摆'),pole:t('Single pendulum','单倒立摆'),
    reach:t('Reacher','机械臂触点'),swim:t('Swimmer','游泳机器人'),ant:t('Ant · MPC','四足 · MPC'),gait:t('Ant · Gait','四足 · 步态')
  };
  const notes={
    ant:t('Each action tests 96 plans in MuJoCo. Choose Gait to compare the earlier policy on the same start. Contact dynamics can change the final score.',
      '每步在 MuJoCo 里试走 96 个方案。切换到步态版，可从同一起点比较。接触动力学的数值差异会影响最终得分。'),
    gait:t('The early gait reads the robot’s posture at every step. Choose MPC to run the later controller with planning.',
      '早期步态每一步都会读取机器人的姿态。切到 MPC 可对比后来加入规划的版本。'),
    reach:t('The arm has one second to reach the orange target. Change the seed to move the goal and reset both joints.','机械臂有一秒时间靠近橙色目标。切换种子，改变目标和两个关节的初始状态。'),
    swim:t('Three links swim in a viscous fluid. Watch how the last 35 actions change as the 1,000-step limit approaches.','三段连杆在黏性流体中游动。观察临近第 1,000 步时，最后 35 步的动作如何变化。'),
    pole:t('The cart must keep the pole within 0.2 radians of vertical for 1,000 steps. Pushing it changes the test.','小车要在 1,000 步内把倾角控制在 0.2 弧度以内。推车会改变测试条件。'),
    double:t('Keep the tip above 1 m for 1,000 steps. Try a push to see how the cart recovers, then reset for a clean run.','连续 1,000 步让摆尖高于 1 米。可推车观察如何恢复，重置后回到无干扰测试。')
  };
  const opt=k=>'<option value="'+k+'"'+(scene===k?' selected':'')+'>'+labels[k]+'</option>';
  const selector='<label class="pool-scene"><select aria-label="'+t('MuJoCo environment','MuJoCo 环境')+'">'+
    '<optgroup label="EnvPool 1.4.0">'+['double','pole','reach','swim'].map(opt).join('')+'</optgroup>'+
    '<optgroup label="Learning Beyond Gradients">'+opt('ant')+opt('gait')+'</optgroup></select>'+svg('down')+'</label>';
  const seed=Number(search.get('seed'));
  const seeds='<label class="seed"><span>'+t('Seed','种子')+'</span> <select aria-label="'+t('Seed','种子')+'">'+
    Array.from({length:256},(_,i)=>'<option'+(seed===START+i?' selected':'')+'>'+(START+i)+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const push=scene==='double'||scene==='pole'?'<button class="push">'+t('Push cart','推车')+'</button>':'';
  const reset=Number(search.get('episode'));
  const episode='<label class="seed"><span>'+t('Episode','局次')+'</span> <select aria-label="'+t('Episode','局次')+'">'+
    [1,2,3,4,5].map(i=>'<option value="'+i+'"'+(i===reset?' selected':'')+'>'+i+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const head=selector+(id==='ant'?episode:seeds+push);
  return {scene,head,note:notes[scene]};
}
