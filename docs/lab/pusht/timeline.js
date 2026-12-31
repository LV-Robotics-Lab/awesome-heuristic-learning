import {xy,pct} from '../pixel/timeline.js';

export function createHistory(){
  const log=[];
  let s;
  function accept(packet){
    if(packet.kind==='reset'){
      log.length=0;
      s={issued:0,seq:1,start:0,camera:0,trail:[],skill:'init'};
    }
    for(const op of packet.events){
      const {key,data}=op;
      s={...s,op};
      if(key==='reset'||key==='step'){
        const {issued,pixels,state:physical,coverage,end}=packet;
        Object.assign(s,{issued,physical,coverage,end,pixels,
          trail:[...s.trail.slice(-29),physical.slice(0,2)]});
        if(key==='reset')s.input=pixels;
        // The step returns the new world. Keep the exact RGB image that
        // produced the command in the inset until play requests the next.
        s.pose=s.route=null;
      }
      if(key==='wait'){
        if(data[0]!==s.issued)throw Error('Decision index mismatch');
        Object.assign(s,{start:s.issued?log.length:0,seq:s.issued+1,camera:s.issued,
          input:s.pixels,evidence:null,pose:null,target:null,route:null,scores:null,
          points:null,selected:null,guess:null,skill:'vision'});
      }
      if(key==='mask'){
        const mask=new Uint8Array(96*96);
        for(const pixel of data[0])mask[pixel]=255;
        s.evidence=mask;
      }
      if(key==='see')s.pose=data[2];
      if(key==='disc')s.guess=data[0];
      if(key==='scores'){
        [s.scores,s.points]=data;
        s.skill='score';
      }
      if(key==='choose'){
        s.selected=data[0];
        s.skill='choose';
      }
      if(['push','align','free','approach','around','escape'].includes(key)){
        s.route=data[0];s.skill=key;
      }
      if(key==='clip'||key==='yield')s.target=data[0];
      log.push(s);
    }
  }
  return {log,accept};
}

export function skill(key,t){
  return ({
    init:t('Ready','就绪'),vision:t('Read RGB','读取像素'),score:t('Score','评分'),
    choose:t('Choose','选点'),push:t('Push','推动'),align:t('Align','对齐'),
    free:t('Back out','退让'),approach:t('Approach','靠近'),around:t('Go around','绕行'),
    escape:t('Recover','脱困')
  })[key]||key;
}

export function describe(op,t,s){
  const {key:k,data:[a,b,c]}=op;
  switch(k){
    case 'reset':return ['#'+a+' · 96×96',t(
      'The seed places the disc and T. The controller gets an RGB image. Disc coordinates and overlap are for inspection only.',
      '由种子生成圆盘和 T 块。策略只收到 RGB 图像，盘坐标与覆盖率仅供观察。')];
    case 'wait':return ['RGB #'+a,t(
      'Resume the generator. It waits for a copy of the current image before choosing one XY target.',
      '继续执行生成器，等候当前图像的副本，再算出一条 XY 指令。')];
    case 'mask':return [a.length+' px',t(
      'Color differences isolate the T. Switch RGB to Mask to see exactly which pixels passed this test.',
      '用色差提取 T 块。切换到「掩码」可看见这一步选中的像素。')];
    case 'see':return [xy(b)+' · '+(c[2]*180/Math.PI).toFixed(1)+'°',t(
      'Image moments give the T’s center and angle. The dashed outline draws the estimate. A second color test finds the blue disc.',
      '用图像矩估计 T 块的重心与角度，虚线画出估计轮廓。另一组色差用于找蓝盘。')];
    case 'disc':return [xy(a),b?t(
      'Keep the position predicted from prior commands. Only the first image initializes the disc tracker.',
      '沿用之前指令推算的圆盘位置。只有首帧蓝盘测量值参与初始化。'):t(
      'Initialize the tracker from the first image. No simulator coordinates enter the controller.',
      '用首帧蓝盘像素初始化位置，控制器不读取仿真器坐标。')];
    case 'scores':return ['g[0…20]',t(
      'Score 21 contacts for translation and torque in the estimated T frame. The Scores tab shows the raw values before weighting.',
      '在估计的 T 块坐标系内为 21 个接触点计算平移和力矩得分。「评分」显示加权前的值。')];
    case 'choose':return ['Q['+a+'] · g = '+s.scores[a].toFixed(2),b===13?t(
      'Choose a contact using the weighted score and travel distance. The gold ring marks its position.',
      '按加权得分和移动距离选择接触点，金圈标出它的位置。'):t(
      'Reuse the chosen contact while the approach window is open. Its position follows the new image estimate.',
      '仍在靠近时间窗内，沿用已有接触点，位置跟随本轮图像估计更新。')];
    case 'cost':return [a+' / '+b+' '+t('blocked','受阻'),t(
      'Test 20 samples along each segment against the expanded T. A crossing incurs a penalty of 10,000.',
      '沿每条线段采样 20 次，检查是否穿过扩张的 T 形区域。穿过的路径代价加 10,000。')];
    case 'align':return [xy(a),t('Move just behind the contact to align for a push.',
      '移到接触点后方，对准推动方向。')];
    case 'push':return [xy(a),t('The disc is lined up. Push along the inward normal and release the contact choice.',
      '圆盘已对齐，沿内法线推动，随后解除当前选点。')];
    case 'free':return [xy(a),t('The estimated disc is inside the safety margin. Back away from its nearest contact.',
      '圆盘估计位置处于安全边距内，从最近的接触点向外退出。')];
    case 'approach':return [xy(a),t('Aim ten units behind the contact. The next test checks whether the direct route is clear.',
      '先瞄准接触点后方 10 个单位的位置，接着检查直线路径是否通畅。')];
    case 'around':return [xy(a),t('The path crosses the T. Use the precomputed distances between eight waypoints to pick a detour.',
      '直线穿过 T 块。用八个绕行点之间预先算好的距离选择中转点。')];
    case 'escape':return [xy(a),t('The approach window expired far from the goal. Move inward, then select a fresh contact.',
      '靠近时间窗到期且仍远离目标。先向内移动，下轮重选接触点。')];
    case 'clip':return [xy(a),t('Compensate for disc dynamics and clip the target to [0, 512]. The orange cross marks this command.',
      '补偿圆盘动力学，将指令限制在 [0, 512]。橙色十字标出指令位置。')];
    case 'yield':return [xy(a),t('Return one float32 target. The controller has updated its disc estimate. Physics has not advanced yet.',
      '交出一对 float32 目标坐标。策略已更新圆盘估计，仿真尚未推进。')];
    case 'contains':return [String(a),t('The evaluator checks that the command has two legal coordinates.',
      '评测程序核对指令是否包含两个合法坐标。')];
    case 'step':return [pct(b)+' · '+c.toFixed(4),t(
      'Ten contact solves advance the world by 0.1 s. The target must be covered by more than 95% within 300 commands.',
      '十次接触求解使场景前进 0.1 秒。300 条指令内必须严格覆盖目标面积的 95% 以上。')];
    default:throw Error('Unknown Push-T operation '+k);
  }
}
