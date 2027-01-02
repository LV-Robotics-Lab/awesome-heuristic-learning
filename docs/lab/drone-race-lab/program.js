import {tag} from '../program-view/view.js?v=line2';
import {recorded} from '../program-view/recorded.js';
import {repo as slug} from './pins.js';
const files=['src/sim.js','src/vision/policy.js','src/vision/pixels.js','src/planner.js','src/vision/rules.js'];
const fileOf=n=>files[Math.floor(n/1000)],placeOf=n=>n%1000,fileName=n=>fileOf(n).split('/').at(-1);
const f=(x,n=3)=>x.toFixed(n),vector=(v,n=2)=>v.map(x=>f(x,n)).join('  '),g=i=>'G'+i+' · ';
function value([n,a,b,c,d],t){
  switch(n){
    case 166:return '352 × 352 · '+f(a)+' s';
    case 167:return t('Black frame','全黑图像');
    case 168:return (b?t('Plan to ','规划至 '):t('Brake to ','制动至 '))+f(a)+' s';
    case 1142:return t('Braking','制动中')+' · '+f(a)+' s';
    case 1145:return a+t(' coarse waypoints',' 个粗略航点');
    case 1146:return vector(a,2)+' s';
    case 1156:case 4040:return g(a)+f(b)+' s';
    case 2052:return t(['Pink','Cyan','Amber','Violet'][a-1],['粉','青','黄','紫'][a-1])+' · ('+f(b,1)+', '+f(c,1)+') · '+f(d,2)+' m';
    case 1160:return '● '+a.join(' / ');
    case 1162:return g(a)+f(b)+' s · '+c+t(' hits',' 次观测');
    case 1169:return g(a)+t(' brake',' 刹停')+' · '+f(c)+' s';
    case 1032:return f(a,2)+' m';
    case 1055:return a+' × '+b;
    case 1069:return 'cost '+f(a);
    case 1113:return vector(a,3)+' m';
    case 1171:return g(a)+(b?t('matched','匹配成功'):t('no match','未匹配'));
    case 1173:return g(a)+'w '+f(b,2);
    case 1180:return g(a)+'Δ '+vector(b.map(x=>100*x),1)+' cm';
    case 1181:return g(a)+b+t(' hits',' 次观测');
    case 1184:return g(a)+'q '+vector(b);
    case 1188:return f(a)+' m/s';
    case 3127:return f(a)+' s · '+b+t(' corrections',' 个修正项');
    case 75:return vector(a)+' N';
    case 87:return vector(a,4)+' N·m';
    case 95:return f(a)+' N · scale '+f(b);
    case 204:return vector(a)+' N';
    case 48:return f(a)+' N · '+vector(b.map(x=>x*100),0)+'%';
    case 49:return f(a)+' s · '+vector(b)+' m';
    case 209:return f(a*100,2)+' cm';
    case 215:return g(b)+t(a.replace('旋翼','Rotor').replace('机身','Body'),a);
    case 221:return g(a)+f(100*b,2)+' cm';
    case 236:return t('Finish','完赛')+' · '+f(a)+' s';
  }
}
function stack(n){
  const sim='simulate',camera=sim+' › update',policy=camera+' › trajectory';
  let owner=sim,call='';
  if(n===166||n===167||n===168)owner=camera;
  else if(n===2052)owner=policy+' › blobs';
  else if(n>=1000&&n<2000)owner=policy+(n<1140?' › observe':'');
  else if(n===3127)owner=policy+' › plan';
  else if(n===4040)owner=policy+' › schedule';
  else if(n===75||n===87||n===95)owner=sim+' › control';
  else if(n===48||n===49)owner=sim+' › step';
  if(n===166)call='capture';
  if(n===1145)call='initial';
  if(n===1169)call='brake';
  if(n===49)call='mj_step';
  if(n===209)call='sweep';
  return {owner,calls:call?[{path:owner+' › '+call,n:1}]:[]};
}
const hints={
  166:['The 190° fisheye updates every 50 ms. The small view shows the actual camera buffer before any masking.','190° 鱼眼相机每 50 毫秒采样一次，小窗显示遮挡前的实际图像。'],
  167:['The ablation replaces every pixel with black. The vehicle still receives the same state and waypoints.','消融实验把所有像素置黑，机体状态和粗航点保持不变。'],
  168:['The returned trajectory now drives the 500 Hz controller. The orange line samples the next second of this plan.','把返回的轨迹交给 500 Hz 控制器。橙线画出这次规划的未来一秒。'],
  1142:['Braking is latched. Later camera frames leave the stop trajectory unchanged.','制动一旦触发，后来的图像也不会解除它。'],
  1145:['Initialize one pose estimate per noisy waypoint. The pilot cannot inspect gate meshes.','从带噪航点初始化每道门的估计姿态。策略读不到门框的精确几何形状。'],
  1146:['Estimate crossing times once from the coarse route.','首次根据粗航点估计各道门的到达时刻。'],
  1156:['Smooth a travel time with its neighbours. The adjusted clock stays fixed even when later images change the path.','用相邻路段的时间做平滑。后续图像可以改变路径，不能改这个时钟。'],
  4040:['The Sprint rule budgets extra time for a turn using the bends at both ends of a segment.','Sprint 根据路段两端的转弯程度增加过弯时间。'],
  2052:['A connected patch passed the brightness and size checks. Its centroid fixes the bearing. Apparent area gives a range estimate.','色块通过亮度和面积筛选。质心确定视线方向，像素面积用来估计距离。'],
  1160:['These are the counts of pink, cyan, yellow and violet patches. One picture may contain several gates.','依次统计粉、青、黄、紫四种色块。一帧中可能出现多道门。'],
  1162:['Compare the fixed crossing time to the camera clock. A gate is eligible for a new measurement only when 0.4 to 2.8 seconds remain.','过门时刻减去相机时间。只在还剩 0.4 至 2.8 秒时尝试更新这道门。'],
  1169:['Fewer than two measurements arrived in time. Slow down along the current velocity and hover.','临近门框时没有得到两次可靠观测，沿当前速度方向减速至悬停。'],
  1032:['Reject a gate if its estimated distance falls outside 1.8–15 m.','估计距离不在 1.8 至 15 米之间的门会被跳过。'],
  1055:['Pair opposite colours. These counts show horizontal and vertical candidate pairs after geometric filtering.','把相对的颜色配对，统计几何筛选后横向和纵向的候选对数。'],
  1069:['Pick two pairs whose centres agree with each other and the current gate estimate.','选择中心最接近彼此和当前门位置估计的两对标记。'],
  1113:['The four beacons give this measured centre in world coordinates. A second estimate represents orientation.','四个标记给出世界坐标下的实测门中心，同时估计朝向。'],
  1171:['Only a valid match can move the gate estimate.','只有匹配成功的观测才能改变门的位置估计。'],
  1173:['Trust nearby pairs more than distant ones.','离得越近，标记测距的权重越大。'],
  1180:['Limit the update along the viewing direction separately and cap the total shift at 9.5 cm.','分别限制视线方向和横向的修正量，单次位移不超过 9.5 厘米。'],
  1181:['Count successful measurements of this gate. The unseen-gate brake uses this count.','累积每道门的有效观测数，用于决定是否需要制动。'],
  1184:['Blend the measured orientation into the gate quaternion while there is still time to change the bank angle.','趁还有时间改变倾角，把测到的朝向融合进门姿态四元数。'],
  1188:['Refit the trajectory through corrected estimates using the fixed arrival clock.','使用修正后的门位置和固定时钟，重新生成飞行轨迹。'],
  3127:['The planner returns a time-dependent position, orientation and force. The first call establishes the clock.','规划器返回随时间变化的位置、姿态和力。第一次调用用于确定时钟。'],
  75:['Correct thrust with position and velocity errors in world coordinates.','用世界坐标系中的位置误差和速度误差修正推力向量。'],
  87:['Combine attitude and angular rate errors with the planned angular acceleration to request a body torque.','结合姿态、角速度误差和计划角加速度得到机体力矩。'],
  95:['Adjust the torque mix to the available motor headroom.','根据各电机剩余推力调整力矩分配。'],
  204:['The controller updates four thrust commands every 2 ms. Between updates the same commands drive the motors.','控制器每 2 毫秒更新四个电机的目标推力。两次更新之间保持上一组指令。'],
  48:['Compute applied force and torque after motor lag and drag. Percentages show delivered thrust divided by 9 N for each motor.','考虑电机滞后与阻力后施加力和力矩。百分比表示每台电机实际推力与 9 牛顿上限之比。'],
  49:['MuJoCo advances the free body by one millisecond with RK4. The drone in the scene moves at this step.','MuJoCo 用四阶龙格库塔法推进 1 毫秒，在这一步更新场景中的飞机姿态。'],
  209:['The evaluator checks the swept body and rotors. This gap is a score, unavailable to the policy.','评测器检查机身和桨盘扫过的区域。净距仅供评分，策略看不到。'],
  215:['A rotor or the body touched a gate. The simulation stops on this step.','桨盘或机身碰到门框，仿真在这里结束。'],
  221:['The centre crossed the next gate in order. This is the distance from the centre of its opening.','机体中心按顺序穿过下一道门。数值是过门点与门中心的距离。'],
  236:['The last gate is behind every rotor. The official time uses the earlier centre crossing.','桨盘已完全离开最后一道门。成绩按此前机体中心过门的时刻计算。'],
};
const tip=(n,t)=>t(...hints[n]);
function code(n,lines){
  const extent={75:[72,75],87:[82,87],1032:[31,32],1055:[54,55],1188:[188,195],221:[221,227]}[n];
  if(!extent)return;
  return lines.slice(extent[0]-1,extent[1]).map(x=>x.trim()).join(' ');
}
export function program(context,jump,pause){
  const t=context.tr;
  return recorded(context,jump,pause,{repo:'https://github.com/'+slug,first:166,fileOf,fileName,placeOf,
    value,tip,stack,code,note:t('The latest camera update and the current control and physics steps. Select any recorded call to inspect that instant.',
      '本次相机更新与当前控制、物理步骤。选中任意一次调用回到对应瞬间。'),
    intro(guide,numbered){
      const s=tag(guide,'section','ms-summary');
      tag(s,'h4','',t('How does the drone find a gate?','飞机怎么找到下一道门？'));
      tag(s,'p','',t('A 352 × 352 fisheye, the simulated body state and noisy waypoints are the inputs. Every 50 ms the pilot pairs coloured beacons and corrects its route. A controller reads that route every 2 ms and outputs four motor commands.',
        '输入是 352 × 352 鱼眼图、仿真机体状态和带噪航点。每 50 毫秒根据有色标记修正路线，控制器每 2 毫秒沿新路线计算四个电机指令。'));
      tag(s,'p','',t('Switch to a blank camera to see it stop. Disable the brake as well to find which gate the noisy route misses. Teal marks the recent path. Orange marks the latest one-second plan.',
        '试试把镜头遮黑，看它在哪里刹车。再关掉制动，看粗航点会让它撞上哪道门。青线是已经飞过的轨迹，橙线是未来一秒的规划。'));
      numbered(s,files[1],141);
    }});
}
