export const tasks={
  letters_push:['Flicks','拨动拼字'],letters:['Letters','拼字'],cube:['Cube','魔方'],
  markers:['Markers','记号笔'],earbuds:['Earbuds','耳机入盒']
};
export function resultLabel(result,t){
  if(result.success)return t('Pass','通过');
  if(result.reason==='out of time')return t('Time limit','超时');
  if(result.reason==='arms collided')return t('Collision','碰撞');
  if(result.reason==='simulation diverged')return t('Diverged','发散');
  return t('Policy error','策略异常');
}
export function outline(task,t){
  const rows=[];
  const add=(key,line,en,cn)=>rows.push([key,line,t(en,cn)]);
  const letters=task.startsWith('letters'),push=task==='letters_push';
  const aim=letters?t(
    'Each letter must be within 10 mm and 8° of its slot. A face-down E or A can count if it still reads correctly.',
    '每个字母距槽位小于 10 毫米，方向误差小于 8°。E 或 A 翻面后若形状和朝向仍然正确，也可计入。'):
    task==='cube'?t('One outer layer must turn 90° ± 4°. The other must stay within 4° of zero. Set the cube back on the table with its axis level.',
      '魔方一侧须转过 90°，误差小于 4°，另一侧转角小于 4°。方块须放回台面且转轴保持水平。'):
    task==='markers'?t('The bottom of each marker must lie inside the upright cup at a height between 0 and 30 mm from its base.',
      '两支笔的底端都须在直立的杯内，距杯底 0 到 30 毫米。'):
    t('Seat the two stems in different holes with less than 12° of tilt and close the lid to less than 0.10 rad.',
      '两根耳机柄须分别插入不同孔位，倾角小于 12°，盒盖角度小于 0.10 弧度。');
  add('see','r.see()',
    'Take a fresh 640 × 480 overhead RGB frame. The inset shows exactly what Python gets after seeded camera noise. The free camera only changes your view.',
    '拍摄一帧 640 × 480 的俯视 RGB 图像。小窗展示加入种子噪声后实际交给 Python 的画面。拖动视角不会改变策略看到的内容。');
  add('masks','return v&(b>d)&(b>g),v&(g>d)&(g>=b),w&~y,w&y',
    'I compares channel strengths and ignores the outer rows. These are the four pixel counts, in that order. Only the first frame selects a routine.',
    'I 比较像素通道强度并忽略外围行。数值依次为蓝、绿、红、黄的像素数。程序只用第一帧选择任务分支。');
  add('solve','n.linalg.solve(l, t)',
    'Match four purple dots to their known positions. Solve the eight coefficients of a perspective map. The displayed values are its two translation terms.',
    '将四个紫点与已知位置匹配，解出透视映射的八个系数。读数为其中两个平移项。');
  add('blue','if H[0] > 20000',
    'The blue mat fills much of the frame in the earbud scene. More than 20,000 blue pixels selects that routine.',
    '耳机场景中的蓝色桌垫占据了较大画面。超过 20,000 个蓝色像素便进入耳机分支。');
  add('four','elif min(H) > 250',
    'If each color has more than 250 pixels, the program sorts the letters. Plain and disturbed trials share the same loop.',
    '四种颜色的像素数都超过 250 即进入拼字分支。普通开局和带拨动的开局使用相同循环。');
  add('green','elif H[1] > 800 > 50 > H[3]',
    'Look for a green cup and very little yellow. More than 800 green pixels and fewer than 50 yellow pixels mean markers. Otherwise turn the cube.',
    '寻找绿色杯子且黄色很少的画面。若绿色像素超过 800 且黄色少于 50，就执行插笔；其余情况执行转魔方。');
  if(letters||task==='earbuds')add('axis','B(z, k=1)',
    'Find the center and principal direction of the selected pixels on a horizontal plane. X and Y are in millimeters. The program later offsets this center to aim the fingertips.',
    '估算选定像素在水平面上的中心和主方向。读数是以毫米表示的横纵坐标。程序随后会修正中心位置，用于指尖对准。');
  add('goal','(0, r.L, r.R)[s](p, a, c, w and w/m)',
    'Set an arm’s target position, approach axis, closing axis and opening. Omitted values stay unchanged. Read XYZ and the requested opening in millimeters. Motion starts in the physics step.',
    '设置某只手臂的目标位置、接近方向、闭合方向和开口。省略的项保持不变。读数依次为目标 XYZ 坐标与开口，单位毫米。此步两臂还没有移动。');
  if(letters)add('width','r.width("_LR"[s])',
    'Read the actual finger gap after closing. Below 40 mm the policy opens again and changes its grasp. This sensor is separate from RGB and from the requested opening.',
    '夹取后读取两指真实间距。若小于 40 毫米，程序会重新张开并调整抓取。这个读数来自夹爪传感器，与 RGB 和指令开口值分开。');
  add('run','self.controller.duration_for(max(seconds, CONTROL_DT))',
    'A call to run advances both arms. The arena lengthens the requested time when needed for the linear, angular or finger speed limit. The displayed duration precedes rounding to 20 ms ticks.',
    'run 同时驱动两只手臂。环境按线速度、角速度和手指速度上限延长时间。读数尚未按 20 毫秒周期取整。');
  add('control','self.write_controls()',
    'The arena eases the goals, solves differential inverse kinematics and writes fourteen actuator commands. These are the two commanded openings in millimeters. Live measured gaps appear below the arms.',
    '环境平滑插值目标，经微分逆运动学求解后写入十四个执行器指令。读数为左右爪的目标开口，单位毫米。机械臂下方显示实时测量间距。');
  add('physics','mujoco.mj_step(self.model, self.data) × 20',
    'Advance twenty 1 ms contact steps. Only this operation moves the simulated arms. Elapsed time starts after 0.60 s of settling.',
    '推进二十个 1 毫秒接触仿真步。只有这里会移动仿真手臂。计时从初始静置 0.60 秒后开始。');
  add('judge','arms_touch, touched = self.contacts()',
    (push?'The evaluator flicks a resting letter two or three times. A flick shows the letter and horizontal speed. Python gets no alert. ':'')+
    'Accumulate rest time only with no hand contact, all object speeds below 0.02 and the task condition met. A collision between arms ends the trial.',
    (push?'评测器会拨动静置的字母两到三次。拨动时显示字母及水平速度，策略不会收到通知。':'')+
    '只有手臂与物品分离、物品全部自由度的速度绝对值低于 0.02 且满足任务要求时，才累计静置时间。两臂相撞会终止本局。');
  if(push)add('kick','world.kick(letter, linear, spin)',
    'The evaluator just changed a resting letter’s velocity. The display names the letter and shows its horizontal speed. Motion follows at the next physics step. The policy gets no interrupt.',
    '评测器刚改变某个静止字母的速度。读数给出字母名和水平速度，下一物理步才会出现位移。程序不会收到中断提醒。');
  add('result','return Result(...)',
    'The state must hold for a full second before timeout. '+aim,
    '须在超时前连续保持达标状态一秒。'+aim);
  return {lines:rows.map(r=>r[1]),keys:Object.fromEntries(rows.map(([key],i)=>[key,i])),
    guide:{title:t('The robot picks the routine','机械臂自行选择动作'),summary:aim+t(
      ' No task label enters the 4,999-byte policy. It gets overhead RGB and can read the finger gap. The browser uses WebGL, so its camera pixels can differ from the native renderer.',
      ' 4,999 字节程序不会收到任务标签，只接收俯视 RGB，并可读取指间距。浏览器使用 WebGL，像素可能与原生渲染不同。'),notes:rows.map(r=>r[2])}};
}
