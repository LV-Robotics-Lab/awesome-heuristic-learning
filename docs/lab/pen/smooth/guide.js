export function describe(mode,t,pushed){
  const lines=[],keys={},notes=[],base=mode==='base',hybrid=mode==='hybrid';
  const add=(key,code,en,zh)=>{keys[key]=lines.length;lines.push(code);notes.push(t(en,zh))};
  add('eye','e = camera_at_release()','One reading gives position and shaft direction relative to the palm. Position is compressed with tanh. The same drop keeps the same sensor bias across all three policies.','松笔时的一次读数包含掌心坐标系下的位置和笔轴方向。位置经过 tanh 压缩。同一开局下三种程序的传感器偏差相同。');
  if(hybrid){
    add('init','phase, w, shift = reset(e)','The first reading sets a 48-tick phase and a one-time correction. Fifteen features also set 22 finger offsets for catching. Original includes the full lean, catch and spin tables.','第一次观测设定 48 拍循环里的起点及一次性修正量。15 个特征还决定接笔所用的 22 个手指偏移量。原始代码含完整的预倾、接笔和转笔参数。');
    add('read','eye = make_camera_reading(hand, pen)','The simulated camera reads the moving pen every 20 ms. Fresh measurement jitter is added to a fixed bias.','每 20 毫秒观测一次运动中的笔。在固定偏差之上，每次都加入新的测量噪声。');
    add('camera','pos, axis = decode_eye(eye)','Recover position in meters and normalize the axis. The value shown is the current height above the palm.','恢复以米为单位的位置并将笔轴归一化。这里显示当前笔心相对掌心的高度。');
    add('gate','caught |= tick >= 25 and z_ema < .11','Blend 70% previous position and 30% fresh reading. At or after tick 25, a filtered height under 11 cm triggers spinning. Contact is measured separately.','旧位置占七成，新观测占三成。从第 25 拍开始，滤波后高度低于 11 厘米就触发旋转。真实接触另行检测。');
    add('shift','if tick > w and not shifted: shift_once()','Apply the release-dependent phase correction once, independently of the height test.','超过预定时间 w 后只修正一次相位，与高度判据独立。');
    add('lean','catch = POSES_CATCH[int(p // 6)] + lean','A temporary finger offset guides the catch and fades near w. Values give phase, offset scale and first target in radians.','临时调整手指姿态接笔，接近 w 时逐渐收回。数值依次为相位、调整幅度与第一个目标角。');
    add('catch','if not caught: target = catch.copy()','Before the height trigger, only the catch gesture reaches the actuators.','高度触发前，手指只执行接笔姿态。');
    add('weight','if caught: spin = interpolate(p - 3)','The trace shows both pose indices, the second pose’s weight and the share of spin in the final command. The interpolation averages a linear ramp and a cosine ramp.','显示相邻手势编号、后一姿态的权重以及最终指令中转笔动作的占比。插值取直线与余弦过渡的平均。');
    add('blend','    target = mix(catch, spin + lean, blend)','Move from catching to spinning over 20 commands. The camera still runs after this transition, but it no longer changes the gait.','用 20 拍从接笔过渡到转笔。此后仍继续观测，但观测不再改变转笔动作。');
    add('advance','phase = (p + (.68 if caught else 1)) % 48','The phase advances by one tick while catching, then 0.68 per command during rotation.','接笔时每条指令前进一拍，开始旋转后改为 0.68 拍。');
  }else{
    if(!base)add('decode','P = decode(packed, 8, 22)','Each character encodes one joint target. Original contains all 176 characters. Read every eighth character to recover one hand pose.','一个字符对应一个关节目标角。原始代码含全部 176 个字符，每隔八个取一个可恢复一种手势。');
    add('init',base?'phase = release_phase(e)':'p, w = phase_and_wait(e)','Pen height and direction set the starting phase. '+(base?'This version changes pose in steps.':'The wait w is at least 25 ticks, even if the hand misses the pen.'),'笔的高度和方向决定初始相位。'+(base?'此版本直接切换姿态。':'等待时长 w 至少 25 拍，即使手没有接到笔也是如此。'));
    add('plan',base?'R = expand_48_commands(phase)':'R = blend_poses(P, p, w, cycle=72)',base?'Each of eight hand poses lasts six ticks. The same 48 commands repeat for the whole minute.':'The original Python combines a linear ramp with a cosine ramp. After w, each command advances the phase by two thirds. Only the last 72 commands repeat.',base?'每种手势保持六拍，共八种，整分钟循环播放这 48 条指令。':'Python 原程序将直线与余弦插值各取一半。w 之后每条指令推进三分之二拍，只重复最后 72 条指令。');
    add('row',base?'target = R[tick % 48]':'target = R[row_index(tick, intro, 72)]','After planning, only the clock chooses commands. The pose indicators show which table entries contributed to the row now in use.','规划结束后只按时钟选指令。画面中的手势编号对应当前指令实际用到的表项。');
  }
  add('write','d.ctrl[::2] = target','Send 22 angles in radians to alternate actuator slots. Compare a commanded joint against its measured angle below.','将 22 个目标角写入偶数编号的执行器，单位为弧度。下方可以对照任一关节的目标角与实测角。');
  if(pushed)add('force','d.xfrc_applied[24, :3] = poke_force(tick)','A push acts directly on the pen for three consecutive 20 ms commands. These events run only in the push and mixed tests.','推力直接作用于笔，连续维持三条 20 毫秒指令。只有推扰和综合测试执行这一步。');
  add('step','for _ in range(4): step_with_friction()','Each 5 ms step updates joint friction from joint speed and advances MuJoCo. The friction multiplier in the readout scales hand contact friction.','每 5 毫秒按关节速度更新关节摩擦并推进 MuJoCo。画面下方的摩擦倍数专指手部接触摩擦。');
  add('measure','check_spin(contact, bottom, turns)','Sum signed horizontal cross products between successive shaft directions. Opposite turns cancel. Passing requires contact, ten effective turns and no floor hit or simulation warning over 60 seconds.','逐步累加相邻笔轴在水平面上投影的有向叉积，反转会抵消。60 秒内需发生接触、达到十个有效圈且不落地、不触发仿真警告。');
  return {lines,keys,guide:{notes,title:t('Will the pen slip?','笔会滑落吗？'),
    summary:t('Compare the same drop with abrupt changes, smoother transitions or a camera-triggered switch. Each trace line groups operations from one call or a physics step.',
      '用同一开局比较直接切换、平滑过渡和由相机触发切换的三种程序。每行归纳一次调用中的实际操作或一个物理步。')}};
}
