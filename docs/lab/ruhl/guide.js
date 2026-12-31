import {sha} from './pin.js';
export const repository='https://github.com/xwzhang221/RUHL/tree/'+sha;
export const source='https://github.com/xwzhang221/RUHL/blob/'+sha+'/XPolicyLab/policy/RUHL/';
export const kinds=['phone','display','cup','handle','clear','contrast','dish','lift'];
export const titles=t=>[t('Phone','手机'),t('Display','显示件'),t('Cup','杯子'),t('Handle','手柄'),
  t('Tall leader','高物避让'),t('Cup vs dish','杯盘辨别'),t('Dish wall','盘沿跟随'),t('Extra lift','追加抬升')];
export const branch=c=>kinds.indexOf(c.kind)<4?'batch':c.kind;
export const velocity=c=>({clear:.0045,contrast:.004,dish:.004,lift:0}[branch(c)]||
  (branch(c)==='lift'?0:c.direction===1?.004:.0032))*c.direction;
export const names=t=>({
 'lead belt':t('Lead the target','移向拦截点'),
 'ready over belt':t('Ready above belt','带面上方预备'),
 'follow over belt':t('Clear tall object','绕开高物'),
 'approach match':t('Approach','接近目标'),
 'drop to match':t('Descend','下探'),
 'track and close':t('Follow and close','跟随合拢'),
 'lift match':t('Lift','抬升'),
 'raise payload':t('Raise tool','追加抬高')
});
export const side=(s,t)=>s==='right'?t('Right','右臂'):t('Left','左臂');
export const mm=x=>(x*1000).toFixed(2);
export const vec=(v,n=1)=>v.map(x=>(x*1000).toFixed(n)).join(' · ');

export function bounds(c,t){
  switch(branch(c)){
  case 'clear':return t('The test gives the tracker a phone and a known speed. A tall object leads by 136 mm. It checks clearance, then 13 closing positions.',
    '测试给定手机检测结果和带速。高物体在手机前方 136 mm，原用例检查避让间距和 13 个下探、合拢位置。');
  case 'contrast':return t('A shallow dish passes before a cup of similar color. The test ends at the first approach command after tick 256. It never executes a grasp.',
    '先出现颜色接近的浅盘，后出现杯子。原用例等到第 256 拍或更晚出现首条接近指令即结束，未执行抓取。');
  case 'dish':return t('One dish is detected from a single RGB image. The test supplies speed and checks X tracking, lateral offset and tool height on 12 closing commands.',
    '原用例从单张 RGB 图像检测盘子，给定带速，核验 12 次合拢指令的横向跟随、盘沿偏移和高度。');
  case 'lift':return t('The test sets a closed tool at 220 mm. It checks that the tip rises to at least 340 mm with less than 1 mm drift on each horizontal axis.',
    '原用例将闭合夹具设在 220 mm 高度，检查抬升后至少高达 340 mm，两个水平轴的偏移各不超过 1 mm。');
  default:return t('Remember the first object and look for it among four later objects. The fixture hides the target near the center. It checks belt speed, 13 contact positions, closure and lift.',
    '先记住首个物体，再从后来的四件物体中找出同类。夹具在中心附近隐藏目标。用例核对带速、13 个下探与合拢点、闭合和抬升。');
  }
}
export function definition(c,t){
  const lines=[],scene=branch(c),batch=scene==='batch',tall=scene==='clear',
     color=scene==='contrast',dish=scene==='dish',lift=scene==='lift';
  const files={R36:'test_r36_conveyor.py',W5:'test_w5_dynmem.py',Memory:'dynamic_mem.py',Arm:'arm.py',Move:'motion.py'};
  function add(key,n,title,note){
    lines.push([n,title+' · '+key,note,files[key]]);
  }
  add('R36',67,t('Build three RGB views','构造三路 RGB'),
    t('The fixture places the ARX X5 bases and projects a blue rail into a synthetic head image and both home wrist views. Only the head receives object drawings.',
      '夹具设置双臂基座，将蓝色轨道边线投影到头部和两个初始腕部视图。只有头部相机会画入物体。'));
  if(batch||color){
    add('Memory',1838,t('Recheck the deck','复核带面高度'),
      t('The raised-deck test returned its 72 mm fallback. A second test requires both wrist estimates to lie within 10 mm of the table before choosing zero.',
        '高带面检测返回 72 mm 的默认值。二次检查要求两个腕视角估计都在距桌面 10 mm 内，才改用零高度。'));
    add('Memory',1522,t('Read visible faces','读取可见顶面'),
      t('Appearance features come from the actual head pixels. The test redraws them when the program yields for another observation. Boxes mark the detections entering the tracker.',
        '外观特征来自头部画面的实际像素。程序请求新观察时，测试夹具重绘图像。框表示送入追踪器的检测结果。'));
    add('Memory',1565,t('Estimate reference velocity','估计参照速度'),
      t('Long-baseline differences of tracked positions estimate belt speed. The median reduces the effect of partial edge detections. The unit is meters per action tick.',
        '由较长时间间隔的位置差计算带速，再取中位数降低边缘遮挡的影响。原始单位为米每动作拍。'));
    if(batch)add('R36',223,t('Audit speed at tick 112','第 112 拍核对速度'),
      t('The fixture checks the velocity estimate against its configured speed with an absolute tolerance of 0.14 mm per action. This check never supplies a speed to the policy.',
        '用例核对估计速度和夹具设定值，绝对容差为每拍 0.14 mm。这里的真值只用于核验。'));
    add('Memory',1599,t('Compare the printed surfaces','比较表面图案'),
      t('Compare a later track to stored views of the cue. At least two good votes and adequate separation from the runner-up are needed. Lower costs are better.',
        '将后续轨迹与最初物体的外观比较。至少两次投票过关，还需与次优候选拉开差距。代价越小越好。'));
    add('Memory',1617,t('Recover the match center','估计匹配物体中心'),
      t('Shift recent centers to this observation time using the reference velocity. The median supplies the match position.',
        '用参照速度将最近几个中心换算到同一时刻，中位数为匹配物体的位置。'));
    add('Memory',2296,t('Wait or approach','等待或接近'),
      t('The actual observe call either returns a match and velocity or asks the caller to keep looking. A missing observation advances to the next eight-tick boundary.',
        '观察函数可返回匹配和速度，也可继续等待。需要新观察时，计时推进到下一个八拍边界。'));
  }
  if(tall)add('R36',310,t('Start behind the tall object','从高物体后方起步'),bounds(c,t));
  if(dish)add('W5',60,t('Locate the dish','检测浅盘'),bounds(c,t));
  add('Arm',131,t('Solve a wrist candidate','求腕部候选姿态'),
    t('This is a possible inverse-kinematics solution. The code compares both jaw orientations and checks joint limits before issuing a goal. The robot stays at its last command.',
      '此处是逆运动学候选解。程序比较两种夹爪朝向并检查关节限制，再选择指令。画面中的机械臂保持上一条已发指令。'));
  if(lift)add('R36',357,t('Set the initial hold','设置初始闭合位姿'),bounds(c,t));
  if(batch||tall)add('Memory',2237,t('Predict through occlusion','处理目标遮挡'),
    t('A unique visible match updates the track. With no match, the last five samples still predict a current center. Near contact the controller changes to its action clock.',
      '唯一可见匹配用于更新轨迹。没有匹配时仍可根据最近五次采样推算当前位置。临近接触时，控制器改用动作计时。'));
  if(batch||tall||dish)add('Memory',2160,t('Schedule interception','规划拦截时刻'),
    t('The chosen contact time includes travel, waiting, descent and the last one-step drop. A tall object ahead changes the path. A dish offsets the grasp to one wall.',
      '接触时间计入移动、等待、接近和最后一步下探。前方有高物体时会改道，浅盘则将抓点偏向一侧盘壁。'));
  if(!color){
    add('Move',43,t('Set segment duration','计算分段时长'),
      t('Compare the largest joint change with the step speed and its minimum length. Extra ticks keep the requested pose fixed.',
        '依据关节最大变化、速度和最短动作长度确定分段时长。额外停留拍保持在目标姿态。'));
    add('Move',49,t('Issue joint targets','输出关节指令'),
      t('Each yield has already updated six joints and the normalized gripper opening by smoothstep. The arm drawing uses these commands. The fixture advances its own counter after the yield.',
        '每次产出前已用平滑插值更新六个关节和归一化开口。左图直接显示这些指令。夹具在收到指令后再更新其时钟。'));
    add('Arm',44,t('Evaluate forward kinematics','计算正运动学'),
      t('The test calls tip and arm.chain to check the joint commands. The tool center is 145 mm along the final frame’s X axis. Coordinates use the tabletop as zero height.',
        '测试调用 tip 和 arm.chain 核验关节指令。工具中心位于末端坐标系 X 轴前方 145 mm。高度以桌面为零。'));
  }
  if(batch||tall){
    add('R36',batch?242:328,t('Check the intercept','核对拦截点'),
      t('Compare each horizontal coordinate to the fixture target. The test allows 9 mm per axis on the drop and twelve closing commands. The amber marker is the test reference.',
        '下探一次、合拢十二次，逐轴比较水平位置，容差各为 9 mm。琥珀色标记是测试参考位置。'));
    add('Memory',2253,t('Read fixture aperture','读取夹具开口反馈'),
      t('The fixture returns a fixed aperture of ','测试提供固定开口读数 ')+(batch?'0.32':'0.40')+
        t('. The holding flag therefore passes without measuring contact forces. No object attaches to the gripper in this test.',
          '。holding 因此为真。用例未测量接触力，未将物体附在夹爪上。'));
  }
  if(dish)add('W5',72,t('Check the dish rim','核验盘沿位置'),bounds(c,t));
  add(color||dish?'W5':'R36',batch?258:tall?330:dish?73:color?39:366,t('Return from the test','结束原始用例'),bounds(c,t));
  if(new Set(lines.map(x=>x[0])).size!==lines.length)throw Error('Ambiguous RUHL trace');
  return {file:'dynamic_mem.py',lines,size:'RGB · IK'};
}

export function value(e,t){
  e.delay=({command:60,fk:26,step:42,check:100,setup:190,items:80,cue:65,score:115,
    decision:32,match:225,rail:180,track:125,ik:42,plan:205,speed:120,done:210})[e.kind]||90;
  switch(e.kind){
    case 'setup':return '640 × 480 × RGB · 3';
    case 'rail':return vec(e.height,2)+' mm';
    case 'items':case 'dish':case 'tall':return t('visible ','可见 ')+e.items.length+' · t '+e.frame;
    case 'cue':return t('samples ','采样 ')+e.samples+' · '+(e.velocity[0]*1000).toFixed(4)+' mm/t';
    case 'speed':return mm(e.velocity[0])+' / '+mm(e.expected)+' mm/t';
    case 'score':return t('cost ','代价 ')+e.cost.toFixed(4)+' · '+e.votes.length+t(' views',' 个视角');
    case 'decision':return e.matched?t('Match','匹配'):t('Wait','等待');
    case 'match':case 'track':return vec(e.xy)+' mm · '+mm(e.velocity[0])+' mm/t';
    case 'plan':return e.ticks+t(' ticks',' 拍')+' · '+vec(e.xy)+' mm';
    case 'ik':return 'IK '+e.index+' · '+vec(e.point)+' mm';
    case 'step':return names(t)[e.label]+' · '+e.length+' + '+e.stay;
    case 'command':return names(t)[e.label]+' · '+e.k+'/'+e.portions+' · '+Math.round(100*e.arm.gap)+'%';
    case 'preset':return vec(e.arm.tcp)+' mm';
    case 'fk':return 'TCP · '+vec(e.tcp)+' mm';
    case 'check':return 'Δ '+vec(e.delta,3)+' mm';
    case 'hold':return 'holding = '+String(e.holding);
    case 'done':return t('Test passed','用例通过')+' · '+e.commands+t(' commands',' 条指令');
    default:throw Error('Unexpected RUHL stop '+e.kind);
  }
}
