import {release} from './release.js';

export const repository=release.repo+'/tree/'+release.commit;
export const raw=release.repo+'/blob/'+release.commit+'/';
export const title=(k,t)=>({
  setup:t('Bench ready','台面就绪'),layout:t('Place parts','摆放物体'),camera:t('Camera','相机取图'),
  seen:t('Visual estimate','视觉估计'),sense:t('Encoders','读取关节'),command:t('Motor targets','舵机目标'),
  step:t('Physics','推进物理'),grasp:t('Grasp bar','夹取长条'),ik:t('Grip pose','求解夹姿'),pull:t('Pull up','拔出长条'),
  aim:t('Aim for slot','槽口对齐'),adjust:t('Refine aim','修正落点'),depth:t('Insertion depth','插入深度'),
  realign:t('Realign','回原槽校正'),release:t('Release bar','松开长条'),scored:t('Swap result','本轮判定'),
  turn:t('Choose yaw','选择朝向'),pick:t('Pick ring','夹取环件'),scoop:t('Aim for post','对准柱尖'),
  hop:t('Try nearby','微移重试'),through:t('Check depth','判断套入'),drop:t('Slide down','松指下落'),
  placed:t('Ring report','单环报告'),fault:t('Stop condition','停止原因'),done:t('Physics verdict','物理判定')
})[k];

export function definition(c,t){
  const stack=c.mode==='stack',file='sim/'+c.mode+'.py',policy='gso101/'+c.mode+'.py';
  const lines=[];
  function row(source,n,key,en,zh){
    lines.push([n,title(key,t)+' · '+source.split('/').at(-1),t(en,zh),source]);
  }
  if(stack){
    row(file,84,'setup','Seed the ring and desk friction, density and grip friction. The original camera calibration is shifted by the selected distance in a reproducible direction.',
      '原作根据种子抽取环件摩擦、桌面摩擦、密度和夹持摩擦，再把标定结果沿可复算的随机方向平移选定的距离。');
    row(file,87,'layout','Place a post and two rings on the mat after checking reach, arm occlusion and at least 65 mm between centers.',
      '检查可达性、机械臂遮挡和至少 65 毫米的中心间距，在垫面摆好立柱与两环。');
  }else{
    row(file,75,'setup','Sample box mass from 20 to 50 g and desk friction from 0.25 to 0.6. Changing the physical gap leaves the arm’s nominal measurements unchanged.',
      '随机抽取 20 到 50 克的槽盒质量与 0.25 到 0.6 的桌面摩擦。改变实际间隙后，控制器仍使用标称尺寸。');
    row(file,80,'layout','Move the arm out of view. Randomize box position, yaw and occupied slot. Each group attempts two newly placed layouts and may stop early after a failure.',
      '先移开机械臂，再随机摆放槽盒，选定初始槽位。每组尝试两次重新布置的换位，失败后可能提前停止。');
  }
  row('sim/world.py',239,'camera','A named camera renders the current MuJoCo geometry at 1600 × 900. The original lens map and Gaussian noise produce the exact 1280 × 720 BGR array read by the Python vision code.',
    '相机对当前 MuJoCo 场景渲染 1600 × 900 图像。原作再做镜头畸变映射、叠加高斯噪声，将 1280 × 720 的 BGR 数组交给视觉程序。');
  if(stack){
    row(file,92,'seen','Recognize the peg, loose rings and current order from an overhead view before each pick.',
      '每次抓取前都从顶视图识别立柱、散放的环件以及柱上顺序。');
    row(policy,439,'turn','Find a reachable grasp angle using the image estimate and calibrated robot kinematics.',
      '使用图像估计和标定后的运动学，求取可达的夹取角度。');
    row(policy,440,'pick','Reach the selected ring and close the jaws. The ring moves through contact and friction.',
      '接近选中的环件并合拢夹爪。环件由接触力和摩擦力带动。');
    row(policy,450,'scoop','Tilt the ring toward the post and use the measured position and current search offset to try threading it.',
      '根据估计的柱尖位置与本次搜索偏移量，倾斜环件尝试套柱。');
    row(policy,1018,'hop','When the first descent stalls, lift the ring slightly and shift the target before lowering again.',
      '下探受阻时，小幅提起环件并挪动目标，再次下降。');
    row(policy,1023,'through','Check whether the post entered the hole using the recorded descent and grip evidence.',
      '根据下探记录与夹持反馈判断柱尖是否穿入环孔。');
    row(policy,1031,'drop','The controller tests a controlled release. It can still reject the placement if the ring jams.',
      '控制器尝试松指让环件下落。若出现卡住，仍可能判定本次放置失败。');
    row(file,95,'placed','The stacker reports how many attempts it used. This is still a controller claim.',
      '套环程序返回本环尝试次数。这里记录的是控制器的自判。');
    row(file,98,'seen','Inspect the completed stack once more using the camera.',
      '堆叠完成后，用相机再次确认柱上顺序。');
  }else{
    row(file,85,'seen','Estimate center, yaw and occupied slot from the image. The harness also checks that the readout agrees with the initial physical slot.',
      '从图像估计槽盒中心、朝向和已占槽位。原评测还会检查读出的槽位是否与起始物理状态一致。');
    row(policy,218,'grasp','Close the jaw on the exposed end of the bar and try to lift it free.',
      '夹住伸出槽口的部分，准备拔出长条。');
    row(policy,279,'ik','Plan the grip point and yaw, then solve for the five joint angles above the bar.',
      '规划抓取点和朝向，求出长条上方的五个关节角。');
    row(policy,221,'pull','Lift while measuring the seat geometry from the grip and arm position.',
      '在提起长条的过程中，根据夹持和手臂姿态估算槽位。');
    for(const line of [428,431])row(policy,line,'aim','Move above the target. On a retry, the controller can change the lateral offset or locate the box again.',
      '移至目标槽上方。重试时，控制器可以横向微调，也可以重新定位槽盒。');
    row(policy,433,'adjust','Apply the latest visual correction before lowering. A poor wrist view can trigger the overhead fallback.',
      '下探前应用最新视觉校正。腕视不清时，程序可能改用顶视。');
    row(policy,435,'depth','Measure the downward motion. Beyond 2.4 mm the code checks whether the jaws can follow the slot further.',
      '测量下探距离。下沉超过 2.4 毫米后，程序还要继续检查能否沿槽深入。');
    row(policy,233,'realign','If the target insertion fails, try returning to the original slot. Failure here can leave the bar in the gripper.',
      '目标槽插入失败后，尝试放回原槽校正。若再失败，长条可能留在夹爪中。');
    row(policy,229,'release','Release the bar only after the insertion routine accepts the depth and resistance.',
      '插入程序确认深度与阻力后，松开长条。');
    row(file,90,'seen','Read another camera image after release to check which slot appears occupied.',
      '松开后再次拍照，检查图像中哪个槽位被占用。');
    row(file,98,'scored','The scorer records the true bar and box poses. It skips the next layout when the gripper still holds something or no slot is fully seated.',
      '评测记录长条与盒子的真实姿态。仍持物或长条没有完全入槽时，跳过下一次摆放。');
  }
  row('gso101/motion.py',464,'sense','Each 20 ms cycle reads the quantized five-joint encoder and gripper opening. A suspended read has yet to write a new command.',
    '每个 20 毫秒控制周期先读出量化后的五个关节角与夹爪开度。读数停点尚未发出本周期新指令。');
  row('gso101/motion.py',532,'command','Tracking error, sag compensation, the active motion and rate limits determine the motor target. The backend applies its calibrated angle offsets.',
    '跟踪误差、下垂补偿、当前动作和速率限制共同决定舵机目标。仿真后端再加上各轴零偏。');
  row('sim/world.py',182,'step','Advance ten 2 ms MuJoCo steps for one 50 Hz command. Static friction is updated every other step. The viewer reads the same body transforms the simulation makes available to the cameras.',
    '一条 50 Hz 指令对应十次 2 毫秒的 MuJoCo 积分。每两步更新一次静摩擦，画面读取仿真提供给相机的刚体变换。');
  row(file,stack?101:93,'fault','A recognized failure takes the original exception branch. The scorer still checks the physical end state.',
    '程序识别到失败后走原作异常分支。评测依然检查物理终态。');
  row(file,stack?104:101,'done',stack?'Return whether the physical stack contains the flat ring below the tall ring. The scorer checks position and tilt independently of the visual report.':
    'Return the results of all attempted layouts. Success requires the bar to be fully seated in the opposite slot with the box still flat.',
    stack?'用物理终态核对扁环在下、高环在上的顺序。评测独立检查位置和倾角。':'返回已执行各轮结果。长条必须完全进入另一槽，槽盒仍须放平。');
  return {file,lines,size:'50 Hz'};
}
export const fmt=(x,n=1)=>Number.isFinite(x)?x.toFixed(n):'—';
export const vec=(p,n=1)=>p?.map(v=>fmt(v,n)).join(' · ')||'—';
export const part=(v,t)=>({tall:t('tall','高环'),flat:t('flat','扁环'),peg:t('post','立柱'),left:t('left','左槽'),right:t('right','右槽')})[v]||'—';
export function count(results,t){
  return results.filter(r=>r.ok).length+'/'+results.length+t(' passed',' 通过');
}
export function details(e,t){
  const v=e.estimate;
  switch(e.kind){
    case 'setup':return e.sub+' × 2 ms · '+e.hz+' Hz';
    case 'layout':return Array.isArray(e.parts)?'#'+e.round+' · '+part(e.parts[3],t)+' · '+vec(e.parts.slice(0,2))+' mm':part('peg',t)+' · '+vec(e.parts.peg)+' mm';
    case 'sense':return e.job+' · J1 '+fmt(e.encoder[0],2)+'° · '+fmt(e.encoder[5])+'%';
    case 'command':return 'J1 '+fmt(e.goal[0],2)+'° · Δ '+fmt(e.error[0],2)+'° · '+fmt(e.goal[5])+'%';
    case 'step':return '#'+e.tick+' · '+fmt(e.time,3)+' s · '+e.contacts+t(' contacts',' 个接触点');
    case 'camera':return (e.camera==='top'?t('Overhead','顶视'):t('Wrist','腕视'))+' #'+e.number+' · '+fmt(e.stamp,2)+' s';
    case 'seen':return !v?t('Unclear','识别不清'):v.xy?part(v.bar,t)+' · '+vec(v.xy)+' mm · '+fmt(v.yaw)+'°':part('peg',t)+' · '+vec(v.peg)+' mm · '+(v.on||[]).map(x=>part(x,t)).join(' → ');
    case 'grasp':case 'release':case 'realign':return part(e.side||e.to,t);
    case 'pull':case 'ik':return vec(e.xy)+' mm · '+fmt(e.yaw)+'°';
    case 'aim':return part(e.side,t)+' #'+e.attempt+' · Δ '+fmt(e.offset)+' mm';
    case 'adjust':case 'hop':return vec(e.xy)+' mm';
    case 'depth':return fmt(e.depth,2)+' mm · '+fmt(e.limit)+' mm';
    case 'turn':return part(e.ring,t)+' · '+fmt(e.yaw)+'°';
    case 'pick':return part(e.ring,t)+' · '+vec(e.xy)+' mm';
    case 'scoop':return part(e.ring,t)+' #'+e.attempt+' · Δ '+vec([e.side,e.deeper])+' mm';
    case 'through':return (e.through?t('Entered','已穿入'):t('Blocked','未穿入'))+' · '+fmt(e.height,2)+' mm';
    case 'drop':return e.released?t('Released','已松开'):t('Jammed','卡住');
    case 'placed':return part(e.ring,t)+' · '+e.tries+t(' tries',' 次');
    case 'fault':return e.reason;
    case 'scored':case 'done':return count(e.result,t);
  }
}
