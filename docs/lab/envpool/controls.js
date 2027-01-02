import {x2Menu} from '../x2/menu.js?v=x291';
import {droneMenu} from '../drone/menu.js';
import {motionMenu,motionHead,swimPolicies} from '../korimove/menu.js?v=pp1';
import {humanoidMenu} from './card/menu.js';
import {walkerMenu} from './mass/menu.js?v=walkcpg1';
import {START,configs} from './simulation.js?v=paths';

// Keep the original #ant and #envpool links. Both routes select the same tab.
export function sceneMenu(id,search,t,svg){
  const key=search.get('control');
  const env=search.get('policy')==='envpool';
  const scene=id==='flight-lab'&&search.has('airTask')?'flight-nav':['skydio','q4flight','drone-race-lab','flight-lab','frontier-program','reflex-forge','lsy-safe4'].includes(id)?id:id==='cbwbt'?'x2':id==='kori-locomotion'?(key==='drone'?'drone':key==='swim'?'kori-swim':'kori-quad'):id==='backflip'?'backflip':id==='ant'?(env?'trot':key==='gait'?'gait':'ant'):
    key==='cheetah'?(env?'stride':'cheetah'):
    ['chairs','hopper','walker','pusher'].includes(key)||Object.hasOwn(configs,key)?key:'double';
  const activeScene=scene==='kori-swim'?'swim':scene==='stride'?'cheetah':['gait','trot'].includes(scene)?'ant':scene;
  const extra=scene==='stride'||scene==='trot';
  const staged=scene==='cheetah'&&search.get('policy')==='staged';
  const cpg=scene==='cheetah'&&search.get('policy')==='cpg';
  // Numbers refer to log lines. Records 2 and 12 repeat 1 and 10.
  const history=[
    [1, t('Rhythm','节律'),t('Eight joint angles feed a single wave per joint. The robot has no way to correct a turn.','每个关节按单一波形跟踪目标角。机器人可以修正角度误差，偏航时还不会转向。')],
    [3, t('Yaw','航向'),t('The first steering rule changes hip targets when the torso turns. Choose gait 1 to remove that feedback.','首次加入航向修正，身体转动会改变髋角目标。切换到步态 1 可去掉这项反馈。')],
    [4, t('Tuning','调参'),t('This grid search changed the timing, stride and joint gains while retaining the heading correction.','网格搜索调整了步频、步幅和关节增益，保留航向修正。')],
    [5, t('Stride','步幅'),t('A second search adjusted the stride and the response to joint angle errors.','再次搜索步态参数，改变步幅和对关节误差的响应。')],
    [6, t('Turn rate','转速'),t('The hips now respond to turn rate as well as heading. Compare gait 5 on the same start.','髋关节开始同时响应转向角速度和航向角。可在相同起点对比步态 5。')],
    [7, t('Search','搜索'),t('A narrower search retuned the same nine coefficients. The robot observes the same quantities as in gait 6.','缩小搜索范围，重新调整九个系数。观测量与步态 6 相同。')],
    [8, t('Search','搜索'),t('This is the last single-frequency gait. Switch to 9 and 10 to add higher harmonics.','最后一组单频步态。切换到步态 9 和 10，观察加入高次谐波的效果。')],
    [9, t('2 waves','双频'),t('A second wave runs at twice the stride frequency, changing how the foot lifts and lands.','加入二倍频波形，改变每步抬脚和落地的动作。')],
    [10,t('3 waves','三频'),t('Three harmonics set the path of each leg. Heading and turn rate steer the robot. Choose MPC to test corrections before committing a step.','每条腿的目标由三种频率合成，航向角和转速控制转向。切换到 MPC 可观察迈步前的试走。')],
    [11,t('CEM','交叉熵'),t('This candidate came from a cross-entropy search. It scored below gait 10 on the five resets.','交叉熵搜索选出的一组候选参数，在五个起点上的平均成绩低于步态 10。')]
  ];
  const picked=history.find(([n])=>search.get('policy')==='gait-'+n)??history.find(([n])=>n===10);
  const trial=picked[0];
  const labels={
    x2:t('Tracking','动作跟踪'),
    chairs:t('Rocket Chairs','火箭抢位'),'lsy-safe4':t('LSY · Replan','LSY · 重规划'),drone:t('LSY · racing','LSY · 竞速'),'flight-lab':t('QuadRace','四旋翼竞速'),'flight-nav':t('Drone navigation','无人机导航'),'frontier-program':t('Frontier flight','室内探索'),'reflex-forge':t('Cargo drone','吊运无人机'),skydio:t('X2 flips','X2 前翻'),'drone-race-lab':t('Fisheye racing','鱼眼竞速'),q4flight:t('Q4 · flight','Q4 · 特技飞行'),
    'kori-quad':t('Quadruped','四足奔跑'),
    backflip:t('Backflip','后空翻'),hopper:t('Hopper','单腿跳'),walker:t('Walker2d','双足走'),pusher:t('Pusher','推圆盘'),
    humanoid:t('Humanoid','人形奔跑'),stand:t('Stand up','起身站稳'),
    double:t('Double pendulum','双倒立摆'),pole:t('Single pendulum','单倒立摆'),
    reach:t('Reacher','机械臂触点'),swim:t('Swimmer','游泳机器人'),ant:t('Ant','四足机器人'),cheetah:'HalfCheetah'
  };
  const notes={
    backflip:t('Compare the four policies from the same start. The final controller rotates three times in eight seconds. A landing only counts after a stable hold.','在同一起点下比较四版控制器。终版在 8 秒内翻转三次，落地后还要保持稳定才计分。'),
    hopper:t('One leg controls the hip, knee and ankle. Below 70 cm or at 0.2 rad of tilt, the run ends. Try another seed to change the landing.',
      '单腿靠髋、膝、踝配合跳跃。躯干不高于 70 厘米或倾角达到 0.2 弧度时结束。切换种子观察落脚的变化。'),
    walker:t('The feet use the same rule on opposite legs. Watch how each foot takes over as the other leaves the ground.',
      '双腿使用同一套反馈规则。观察一只脚离地后，另一只脚如何接过支撑任务。'),
    pusher:t('Push the puck to the ring in 100 actions. The final centres must be within 8 cm on the tabletop. Try a new seed to move the puck.',
      '用 100 步把圆盘推向目标环。结束时两个中心的水平间距要在 8 厘米以内。切换种子可以换一个圆盘起点。'),
    stride:t('Gallop runs on 256 EnvPool starts here. The five-start comparison uses Gymnasium resets and rounds the six commands to float32.',
      '此处用奔跑策略评测 EnvPool 的 256 个起点。五起点对比实验使用 Gymnasium 初始化，并把六个指令转为单精度。'),
    trot:t('Eight commands steer the body along a diagonal. Only the first 27 sensor values enter the policy. Try another of the 256 EnvPool starts.',
      '八个电机沿躯干对角线推动机器人。程序只读观测中的前 27 个数值。可切换 EnvPool 的 256 个起点。'),
    cheetah:staged?t('Before each 50 ms step, the robot scores 509 moves and 1,000 continuations in a second simulator. A full run can take several minutes. Switch to Gallop to compare the same start.',
      '每走 50 毫秒，机器人先在另一个仿真器里试算 509 个动作和 1,000 个后续选择。完整运行需要几分钟。可切换到奔跑策略，对比同一起点。'):
      t('Compare three controllers on the same start. Each has 50 seconds to run. Forward speed earns points and strong motor commands cost points.',
      '固定起点，比较三种控制器。每局仿真 50 秒。速度越快得分越高，动作幅度越大扣分越多。'),
    stand:t('Watch the robot roll up, plant its feet and balance. At the end the torso must be above 1.05 m and upright. All 256 outcomes and returns match the archive.',
      '观察机器人如何卷身、蹬腿，再交替支撑。结束时躯干要高于 1.05 米且保持直立。256 局的站立判定和累计奖励都与原表一致。'),
    humanoid:t('The runner uses its height, tilt and joint motion to balance each stride. Try seed 60040211 to see it fall. Orange marks the right limbs and five-metre intervals.',
      '机器人读取高度、躯干朝向和关节运动来保持平衡。选择种子 60040211 可观察摔倒。橙色标出右侧肢体，跑道上每隔 5 米有一道橙线。'),
    ant:t('Every 50 ms Ant tests 96 plans, takes the first step of the best one and looks again. Chrome matched every action and return across five independent runs.',
      '每 50 毫秒试走 96 个方案，只执行最佳方案的第一步，再重新观测。浏览器独立跑完五局，每步动作和累计得分都与原程序一致。'),
    gait:t('Reconstructed from the recorded parameters. ','按作者记录的参数重建。')+picked[2],
    reach:t('The arm has one second to reach the orange target. Change the seed to move the goal and reset both joints.','机械臂有一秒时间靠近橙色目标。切换种子，改变目标和两个关节的初始状态。'),
    swim:t('Three links swim in a viscous fluid. Watch how the last 35 actions change as the 1,000-step limit approaches.','三段连杆在黏性流体中游动。观察临近第 1,000 步时，最后 35 步的动作如何变化。'),
    pole:t('The cart must keep the pole within 0.2 radians of vertical for 1,000 steps. Pushing it changes the test.','小车要在 1,000 步内把倾角控制在 0.2 弧度以内。推车会改变测试条件。'),
    double:t('Keep the tip above 1 m for 1,000 steps. Try a push to see how the cart recovers, then reset for a clean run.','连续 1,000 步让摆尖高于 1 米。可推车观察如何恢复，重置后回到无干扰测试。')
  };
  const opt=k=>'<option value="'+k+'"'+(activeScene===k?' selected':'')+'>'+labels[k]+'</option>';
  const selector='<label class="pool-scene"><select aria-label="'+t('MuJoCo environment','MuJoCo 环境')+'">'+
    ['humanoid','stand','pusher','reach','ant','cheetah','walker','hopper','backflip','kori-quad','drone','lsy-safe4','flight-lab','flight-nav','frontier-program','reflex-forge','chairs','skydio','q4flight','drone-race-lab','x2','swim','double','pole'].map(opt).join('')+'</select>'+svg('down')+'</label>';
  if(['chairs','skydio','q4flight','drone-race-lab','flight-lab','frontier-program','reflex-forge','lsy-safe4','flight-nav'].includes(scene))return {selector,scene};
  if(scene==='x2')return x2Menu(selector,search,t,svg);
  if(scene==='drone')return droneMenu(selector,search,t,svg);
  if(id==='kori-locomotion')return motionMenu(scene,selector,search,t,svg);
  const gaitId=n=>n===10?'gait':'gait-'+n;
  const envPolicy=['envpool',t('EnvPool · 256','EnvPool · 256 局')];
  const versions=[['golf','223 B'],['r02','855 B'],['r01','814 B'],['r00','124 B']];
  const [round,bytes]=versions.find(a=>a[0]===search.get('policy'))||versions[0];
  let policies=scene==='swim'?swimPolicies(t):id==='backflip'?versions.map(([key,n])=>[key,key+' · '+n]):id==='ant'?[['ant','MPC'],envPolicy,...history.map(([n,name])=>[gaitId(n),n+' · '+name])]:
    activeScene==='cheetah'?[['gallop',t('Gallop','奔跑')],['cpg','PD–CPG'],['staged',t('Tree MPC','树搜索 MPC')],envPolicy]:null;
  if(['reach','hopper','ant','cheetah','double'].includes(activeScene)){
    policies??=[['base','EnvPool']];
    policies.push(['pp1','PromptPO 1'],['pp5','PromptPO 5']);
  }
  const active=scene==='swim'?'envpool':id==='backflip'?round:extra?'envpool':id==='ant'?(scene==='gait'?gaitId(trial):scene):staged?'staged':cpg?'cpg':'gallop';
  const policy=policies?'<label class="pool-policy"><select aria-label="'+t('Controller','控制器')+'">'+policies.map(([value,title])=>
    '<option value="'+value+'"'+(value===active?' selected':'')+'>'+title+'</option>').join('')+'</select>'+svg('down')+'</label>':'';
  const first=id==='backflip'?1000:scene==='cheetah'?100:START;
  const seed=Number(search.get('seed'));
  const seeds='<label class="seed"><span>'+t('Seed','种子')+'</span> <select aria-label="'+t('Seed','种子')+'">'+
    Array.from({length:id==='backflip'?100:scene==='cheetah'?5:256},(_,i)=>'<option'+(seed===first+i?' selected':'')+'>'+(first+i)+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const push=scene==='double'||scene==='pole'?'<button class="push">'+t('Push cart','推车')+'</button>':'';
  const reset=Number(search.get('episode'));
  const episode='<label class="seed"><span>'+t('Episode','局次')+'</span> <select aria-label="'+t('Episode','局次')+'">'+
    [1,2,3,4,5].map(i=>'<option value="'+i+'"'+(i===reset?' selected':'')+'>'+i+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const head=(scene==='swim'?motionHead(selector):selector)+policy+(id==='ant'&&!extra?episode:seeds+push);
  const menu={scene,head,cpg,staged,trial,extra,note:notes[scene],...id==='backflip'?{bytes,round}:{}};
  if(scene==='humanoid')return humanoidMenu(selector,search,t,svg,menu);
  return scene==='walker'?walkerMenu(selector,search,t,svg,menu):menu;
}
