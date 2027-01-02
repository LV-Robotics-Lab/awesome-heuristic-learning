import {verified} from '../upstream.js';
const repo='Acerola-OvO/Heuristic-Dexterous-Manipulation',rev='67db7d272b929d6bcb2652b4460b838d6b64b88d';
export const project='https://github.com/'+repo+'/blob/'+rev+'/cube/';
const hashes={
  '810b.py':'8b42fe27d4f9a27697b5958ab59e29e2573ef418b2e35b7475caec8ac4cce9ea',
  'readable.py':'ad9b3987a62c22a1fe947f616eec8a98ed1e6efa5ab199b15d87614dac70db2f',
  'world.py':'ea26d7dcb60f2f3d02cdfa4c4398fa31a811b173afbc4127b54c95683a44b2e6',
  'evaluate.py':'d46e026732e16a47aafc8a0e6cfa5bfadf90ab64f78b1cc7027ddeb6ac708e4f'
};
// Fetch as text for the Original tab, never as executable instructions.
export async function sources(){
  const jobs=Object.entries(hashes).map(async([path,hash])=>{
    const text=await Promise.any([
      'https://raw.githubusercontent.com/'+repo+'/'+rev+'/cube/'+path,
      'https://cdn.jsdelivr.net/gh/'+repo+'@'+rev+'/cube/'+path
    ].map(async url=>{
      const r=await fetch(url,{signal:AbortSignal.timeout(3400),credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error(String(r.status));
      return new TextDecoder().decode(await verified(await r.arrayBuffer(),hash));
    })).catch(()=>null);
    return [path,{link:project+path,text}];
  });
  return Object.fromEntries(await Promise.all(jobs));
}
export const locations=[3,5,7,9,10,11,11,13,65,195,202,206,68,72,73];
export function describe(t,key){
  const definitions=[
    ['P, Q, J, C, O = decode(key, scale=35, bias=-2)',t('Unpack grasps','拆解抓握参数'),
      t('Each of 128 bytes becomes b / 35 − 2. The first 48 give two wrist frames and a retreat transform. The other 80 specify closed angles and opening increments. Key','128 个字节分别按 b / 35 − 2 解码。前 48 个给出两个手腕姿态和退让变换，后 80 个是闭合角及张开增量。完整字节串')+' → '+key],
    ['face, axis, turn = select(moves, nearest, turn)',t('Locate the face','确定目标面'),t('The move list is given. The right hand can turn only the +Z face. If needed, it rolls the whole cube so the requested face points up in the tilted task frame.','输入已经给定转动顺序。右手只能转任务坐标系的 +Z 面，必要时先整体翻转魔方，让目标面朝向这个方向。')],
    ['active = turn and phase == 3',t('Choose the grasp phase','选择抓握阶段'),t('Each regrip or face turn has eight phases. Phase 3 either releases the left hand for a roll or lets the right hand twist one layer.','换握和转面都分八阶段。第 3 阶段，左手松开供整体翻转，或由右手单独转动一层。')],
    ['v += clip(goal - v, -1, 1)',t('Move toward the grip','逼近抓握位置'),t('Two rotation controls and two hand openings move one unit at a time. A turn can finish early after reaching 94% of one quarter turn.','两个旋转量和两手的张开程度每步最多改变一个单位。转角达到四分之一圈的 94% 后可以提前结束转动。')],
    ['R = swing(Q, v[1], v[0])',t('Orient the right hand','调整右手朝向'),t('Two planar rotations position the wrist. A step of 45 units here means 90 degrees.','用两次平面旋转调整腕姿。这里 45 个单位对应 90 度。')],
    ['yield wrist_poses, C - clip(h, 0, 1) * O',t('Send 40 angles','发送 40 个关节角'),t('h is the opening of each hand. The readout shows the first joint of the right and left thumb in radians before clamping.','h 表示双手的张开程度。读数依次为限位前的右、左拇指第一关节角，单位为弧度。')],
    ['error = (X @ round(X).T - I) / 74 + error/2',t('Correct cube drift','纠正魔方漂移'),t('On resume the program compares the measured cube pose with a rounded orientation. The hand holding the cube corrects the smoothed error.','恢复执行时，比较魔方位姿和取整后的朝向。持物手利用平滑误差修正偏移。')],
    ['if progress > 0.5: moves = moves[1:]',t('Advance or retry','继续或重试'),t('After the eight phases, advance only if the face moved more than half a quarter turn. A regrip normally keeps the same target.','八阶段结束后，只有该面转过 45° 才会进入下一项。换握通常会保留当前目标。')],
    ['force[core] = direction * magnitude if pulse else 0',t('Apply a pulse','施加脉冲'),t('An external force acts for 150 ms every 1–2 s. These directions come from the published test seed.','每隔 1–2 秒对魔方施力 150 毫秒，方向由公开测试种子生成。'),'evaluate.py'],
    ['X, A = see(cube_pose, face_angles, delay)',t('Read the cube','读取魔方状态'),t('X gives the cube pose and A gives the six accumulated quarter turns. These are simulator values. With delay enabled the controller receives a sample from five ticks ago.','X 是魔方位姿，A 为六面的累计转角，以 90° 为单位。它们来自仿真真值。启用延迟后控制器看到五拍前的状态。'),'world.py'],
    ['cmd = limit(wrists, fingers, previous)',t('Limit both wrists','限制手腕速度'),t('The simulator mirrors the right hand, clamps all finger joints and limits wrist speeds to 1 m/s and 4.8 rad/s.','仿真器镜像右手、限制手指角度，并把腕速限制为每秒 1 米及 4.8 弧度。'),'world.py'],
    ['for substep in range(10): mj_step(m, d)',t('Advance 10 ms','推进 10 毫秒'),t('Actuator targets interpolate at 1 kHz. The environment supports the cube only for the first 250 ms.','执行器目标以 1 kHz 插值。环境只在前 250 毫秒托住魔方。'),'world.py'],
    ['fell = tick > 40 and offset_mm > 60',t('Check for a drop','检测掉落'),t('After the first 40 ticks, a center more than 60 mm from the task origin ends the trial.','前 40 拍之后，中心距原点超过 60 毫米就判定掉落。'),'evaluate.py'],
    ['worst = max(wrapped_face_errors) * 90',t('Check all six faces','检查六面角误差'),t('Compare each accumulated angle with the requested total, wrapping errors at one revolution.','逐面比较实际与目标累计角度，整圈旋转视作等价。'),'evaluate.py'],
    ['ok = done and not fell and worst < 15',t('Score the three moves','三步测试判分'),t('The program must finish without dropping the cube, with all six errors below 15°. This test starts from a solved cube and asks for three moves.','要求程序执行结束、魔方未掉落、六个面的误差均低于 15°。本测试从已还原状态开始，执行指定三步。'),'evaluate.py']
  ];
  return {statement:i=>definitions[i-1][0],lines:definitions.map(([,title,note,path],i)=>[i+1,title,note,path||'810b.py'])};
}
