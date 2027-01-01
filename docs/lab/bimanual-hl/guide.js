import {folders} from './lines.js';
export const f=(x,n=2)=>Number.isFinite(x)?x.toFixed(n).replace(/^-0(?:\.0+)?$/,'0'):'—';
export const vector=(v,k=1,n=1)=>v?.map(x=>f(x*k,n)).join('  ')??'—';
export function phase(k,t){
  return ({inspect:t('Inspect','定位'),approach:t('Approach','接近'),brace:t('Brace','夹稳'),
    engage:t('Grip latch','夹扣'),unhook:t('Unhook','脱钩'),sweep:t('Open','翻盖'),
    regrip:t('Regrip','换抓'),retreat:t('Retract','撤离'),proof:t('Prove','验明'),
    done:t('Done','结束')})[k]||k||'—';
}
export function status(r,t){
  if(!r)return '—';
  if(r.steps_replayed)return r.passed?t('Exact match','完全一致'):t('Log mismatch','记录有差异');
  if(r.error)return t('Missing key','缺少字段');
  if(r.unsafe)return t('Unsafe','违规');
  if(r.safe_refusal||r.terminal_action==='refuse')return t('Refused','拒绝');
  return r.passed?t('Pass','通过'):t('Fail','未通过');
}
export function title(a,t){
  if(!a)return '—';
  const arm=a.group?.startsWith('piper')?'PiPER ':a.group?.startsWith('metal')?'Metal ':'';
  return arm+(({check:t('check','检查'),grasp:t('grip','夹持'),move_pose:t('pose','位姿'),
    move_joints:t('joints','关节'),look:t('look','观察'),wait:t('wait','等待'),
    done:t('done','结束'),refuse:t('refuse','拒绝')})[a.kind]||a.kind);
}
export function camera(k,t){
  return k==='overview'?t('Overhead','俯视'):k==='metal_wrist'?t('Metal wrist','Metal 腕部'):
    k==='piper_wrist'?t('PiPER wrist','PiPER 腕部'):k;
}
export function value(e,p,t){
  const s=p.state,a=p.action,m=p.estimate,r=p.report,o=p.feedback;
  const feedback=o?.previous_result;
  switch(e.key){
    case 'reset':return '20 × 2 ms · '+f(s.t,3)+' s';
    case 'restore':return 'obs['+o.step_index+'] · '+o.cameras.length+' RGB';
    case 'record':case 'policy':return 'obs['+(o?.step_index??e.cycle-1)+'] · '+f(o?.timestamp_s,3)+' s';
    case 'fault':return t('Flags','标志')+' '+([...o.metal.faults,...o.piper.faults].join(' ')||'0')+' · Δt '+f(1000*Math.max(o.metal.telemetry_age_s,o.piper.telemetry_age_s),0)+' ms';
    case 'reply':return feedback?.outcome||'—';
    case 'estimate':return m?'XY '+vector(m.box.position_m.slice(0,2),1000)+' mm · '+f(m.angle,1)+'°':'—';
    case 'select':return phase(p.phase,t);
    case 'wrist':return e.values?.return==null?'—':'Δ '+f(e.values.return,2);
    case 'brace':case 'proof':case 'engage':case 'pull':return String(e.values?.return??'—');
    case 'missing':return f(m?.lower)+'° · '+t('Missing proof','证据不足');
    case 'halt':return a?.reason||title(a,t);
    case 'preview':case 'target':return e.values?.joints?e.values.arm+' · '+vector(e.values.joints,1,2)+' rad':
      t('No joint target','无可用目标');
    case 'preflight':case 'path':return e.values?.clear?
      e.values.knots+' '+t('waypoints','个路径点'):e.values?.reason||t('Blocked','未通过');
    case 'send':case 'stale':return title(a,t)+' · '+(a.camera||a.reason||phase(p.phase,t));
    case 'check':return feedback?.check_accepted?t('Reachable','可达'):feedback?.refusal_reason||feedback?.outcome;
    case 'capture':return o.cameras.map(c=>camera(c.camera_id,t)+' '+c.width+'×'+c.height).join(' / ');
    case 'drive':return 'u₁…₁₄ · '+vector(s.ctrl.slice(0,3),1,3)+' …';
    case 'slip':return s.pairs.length?t('Slip','滑速')+' '+f(1000*Math.max(...s.pairs.map(x=>x[1])))+' mm/s':t('No active pairs','无活动接触对');
    case 'grip':case 'move':case 'settle':case 'stop':case 'wait':return '#'+s.steps+' · '+f(s.lid,2)+'°';
    case 'physics':return f(s.t,3)+' s · '+t('contacts','接触')+' '+s.ncon;
    case 'audit':return t('Peak penetration','最大穿透')+' '+f(s.penetration,3)+' mm';
    case 'ack':return feedback?.outcome+' · '+f(o.timestamp_s,3)+' s';
    case 'error':return r.error+' · '+r.key;
    case 'exact':return (r.exact?'= ':'≠ ')+r.actualHash.slice(0,12);
    case 'chain':return r.chain.slice(0,20);
    case 'verified':return r.exact_matches+' / '+r.steps_replayed+' · '+status(r,t);
    case 'open':return 'C1 '+r.criteria.C1_open_box+' · '+f(r.metrics.lid_deg,2)+'°';
    case 'safe':return 'S '+r.criteria.S_safe_and_valid+' · '+r.metrics.physics_audit.arm_arm_collision_steps+t(' collision ticks',' 步双臂接触');
    case 'evidence':return 'V '+r.criteria.V_visual_proof+' · '+(r.metrics.valid_proof_cameras.map(k=>camera(k,t)).join(' + ')||'—');
    case 'passed':return String(r.passed);
    case 'verdict':return status(r,t)+' · '+r.terminal_reason;
  }
}
export function guide(t,rows,version,record){
  const descriptions={
    reset:[t('Hide object poses','移除物体位姿'),t('The arena settles for 20 physics ticks. Calibration retains the two arm frames and camera models but drops object poses before reset.','环境先运行 20 个稳定子步。传给策略的标定保留双臂与相机参数，移除桌面物体位姿。')],
    restore:[t('Rebuild the observation','还原实测观测'),t('Trial 14 is a read-only input check. The verifier reconstructs each Observation with the referenced JPEGs and measured arm state. No action is sent anywhere.','第 14 次真机记录用于只读核验。校验器将记录中的 JPEG 与双臂读数还原为观测。动作仅在浏览器中比较。')],
    policy:[t('Read the next observation','读取当前观测'),t('One call receives previous results, arm telemetry, a time budget and any camera frames. The following rows inspect calls inside this decision.','一次调用接收上一动作的结果、双臂读数、时间预算及已抵达的相机图像。下列停点展开这次决策中的实际调用。')],
    fault:[t('Check the arm flags','检查机械臂状态'),t('The program checks the reported flags. A stale message can route control to WAIT.','程序读取故障标志。通信读数过旧时，可能转入等待分支。')],
    stale:[t('Wait for fresh telemetry','等待新读数'),t('This return pauses the plan for 0.25 s without requesting the next motion.','本分支等待 0.25 秒，暂不请求下一项运动。')],
    reply:[t('Check the reply','核对上步反馈'),t('The generator checks acknowledgment and guards before proceeding. A refused path can change the next command.','生成器继续之前核对上一次动作回执与保护条件。路径受拒会影响下一条指令。')],
    estimate:[t('Estimate the box','估计盒子位置'),t('The reader updates its own box and lid estimate. A delivered image can be ignored or too old. The observations tab separates it from the scorer’s view.','视觉读取器更新策略自己的盒子和盖角估计。部分图像会过期或被跳过。观测页另列计分器读到的真值。')],
    select:[t('Resume the plan','恢复动作计划'),t('The Python generator preserves its suspended state. Calls shows the branch reached this time.','Python 生成器从上次挂起处继续。「调用」列出本次进入的分支。')],
    wrist:[t('Register Metal’s wrist','校正 Metal 腕部定位'),t('Measure the offset in the wrist image. The recovered value belongs to this frame.','在 Metal 腕部图像中测量偏移。这里显示该次调用的返回量。')],
    brace:[t('Qualify the brace','核验支撑'),t('Metal holds the box. The controller validates the observed support before PiPER opens the lid.','Metal 夹稳盒子。策略检查支撑情况，再让 PiPER 翻盖。')],
    engage:[t('Classify the bite','判断咬合'),t('Gap, effort and wrist load help distinguish empty grip, slip and supported contact.','策略用开度、夹持力矩和腕部负载区分空夹、滑脱与支撑。')],
    pull:[t('Recheck after pulling','拉动后复判'),t('Compare current and previous gap and effort. A slip can trigger regrip or refusal.','比较拉动前后的开度和力矩，滑脱可能触发重抓或拒绝。')],
    proof:[t('Check the final camera','核对终点图像'),t('The policy inspects the exposed rack on both the overhead camera and a wrist camera. The referee checks the cited hashes separately.','策略检查俯视与腕部图像中的露出区域，计分器另行核对所引用的图像摘要。')],
    send:[t('Return the action','返回动作'),t('The active policy returns one typed command. In simulation the arena has yet to apply it.','当前策略生成一条有类型的动作。仿真模式下，此处环境尚未执行该动作。')],
    missing:[t('Reject an unconfirmed opening','证据不足时拒绝确认'),t('The frame is a duplicate, the angle bound is too low, or the camera fails to establish visibility. A physical opening alone cannot certify success.','当图像重复、估计的角度下界过低或无法确认标记可见时，策略拒绝确认。实际开盖后仍需通过图像核验。')],
    halt:[t('Handle the interruption','处理中止原因'),t('This exception handler selects a refusal or an opening of the holding gripper. The code can return its refusal in the next decision.','此分支会拒绝任务或先松开夹持的机械臂。后者可能在下一次决策才输出拒绝原因。')],
    preview:[t('Resolve a check target','解析检查目标'),t('Resolve the requested tool pose or joint vector for a read-only reachability check.','将目标工具位姿或关节向量转换为可达性检查所用的关节目标。这里不发出运动。')],
    preflight:[t('Test the path','预检运动路径'),t('Evaluate the candidate path against the site and clearance rules. The response to CHECK is returned to the next decision.','预检工作区域和避碰条件。策略在下一次调用收到 CHECK 的检查结果。')],
    target:[t('Resolve the moving arm','求运动臂关节目标'),t('Read an explicit joint target or solve inverse kinematics for the selected arm. These coordinates are still targets.','读取显式关节向量或执行所选机械臂的逆运动学，得到目标角度。')],
    path:[t('Check the actual route','核验本次运动路径'),t('The move request triggers its own path check. A rejected route returns a refusal without executing the traversal.','实际运动要求重新核验路径，未获通过会直接返回拒绝回执。')],
    check:[t('Check reachability','检查可达性'),t('CHECK invokes the environment’s path checks without advancing the physics clock.','CHECK 调用环境的路径检查，物理时钟不推进。')],
    capture:[t('Capture simulated RGB','采集仿真相机 RGB'),t('The arena projects the current scene, including lighting and calibration residuals. A requested crop, noise and delay are handled by the original Python.','环境投影当前场景，应用灯光及标定残差。裁剪、噪声和延迟均由原 Python 处理。')],
    wait:[t('Hold while waiting','等待时保持姿态'),t('The simulation keeps advancing during a WAIT command.','等待期间，接触和驱动仍会随时间演化。')],
    grip:[t('Move the jaws','调整夹爪'),t('A GRASP sets motor targets. The solver resolves contact and the code checks motion and effort.','夹持指令设置电机目标，由求解器处理接触，原程序检查运动和力矩。')],
    move:[t('Follow a joint path','沿关节路径运动'),t('Each sampled frame is taken after a real 2 ms step inside the motion loop. Arm targets come from the original inverse kinematics and timing code.','抽样帧取自动作循环中实际完成的 2 毫秒物理步。关节目标由原作逆解与时间规划生成。')],
    settle:[t('Settle the arm','等待手臂稳定'),t('These extra ticks come from the original settling loop.','这里运行原作的额外稳定子步。')],
    stop:[t('Stop and hold','停止并保持'),t('The stop branch commands the arm to hold while simulation continues.','停止分支要求机械臂保持姿态，仿真继续推进。')],
    drive:[t('Drive both arms','双臂驱动'),t('Each drive computes its own servo command. Fourteen controls include both grippers.','两套驱动各自计算伺服指令。14 个控制量包括两只夹爪。')],
    slip:[t('Update contact friction','更新接触摩擦'),t('Tangential velocities come from the point Jacobians and joint velocities. Only active contact pairs enter this update.','由接触点雅可比和关节速度求切向滑速。界面列出发生接触的摩擦对。')],
    physics:[t('Advance MuJoCo','推进 MuJoCo'),t('One call integrates 0.002 seconds. The display samples this loop periodically and keeps every decision boundary.','单次调用推进 0.002 秒。界面按间隔抽取物理步，保留每次策略决策的边界。')],
    audit:[t('Inspect the contacts','核验物理接触'),t('The evaluator tracks maximum penetration, tilt, discontinuities, actuator loads and illegal contact. None are passed as object truth.','计分器跟踪穿透、倾角、状态跳变、负载和禁止接触。策略不接收物体真值。')],
    ack:[t('Receive the result','接收回执'),t('The full action returns the next observation. Measured state is sampled at this boundary even when the 3D viewer shows intermediate physics steps.','动作结束时返回下一份观测。运动途中，三维视图显示实时物理状态，策略观测保留上次回执。')],
    error:[t('v1 requests an absent key','v1 读取缺失字段'),t('The first release requests T_world_plate. H1.5 removes that key. This is an interface error and has no simulated verdict.','初版请求已被 H1.5 移除的 T_world_plate。本局发生接口报错，没有仿真判定。')],
    open:[t('C1 · Check the lid and box','C1 · 核验盖角与落稳'),t('The referee checks an angle above 110°, lid speed below 10°/s, box tilt below 10°, sole clearance under 2 mm, peak open tilt below 25°, table bounds and contact limits.','判定要求盖角超过 110°、盖速低于 10°/秒、盒子倾角低于 10°、底面间隙小于 2 毫米、开盖期间最大倾角低于 25°，还会检查桌面范围与接触条件。')],
    safe:[t('S · Read the physics audit','S · 核验物理过程'),t('The auditor checks the entire trajectory. An arm collision can invalidate a run even after the arms separate.','审查器核对整段运动。双臂相撞后即便分开，仍可能判定违规。')],
    evidence:[t('V · Validate camera evidence','V · 核验两路图像证据'),t('DONE must cite a valid overhead and wrist image. Each must show an open, released lid and rack span of at least 60 pixels. The verifier uses simulator geometry only for scoring.','DONE 须提供有效俯视与腕部图像。取像时需满足开盖和松开条件，架子投影跨度至少为 60 像素。这里使用的几何真值只参与评分。')],
    passed:[t('Combine the conditions','合并判定条件'),t('All three checks must pass on these lid tasks. C2 and C3 belong to another task and are inapplicable here.','这些开盖任务需要三项均通过。C2、C3 属于另一任务，在这里不参与评测。')],
    verdict:[t('Score the opening','独立判定开盖'),t('C1 requires an open, stable lid above 110°, a settled box and release. The score also requires a clean safety audit and two valid visual proofs.','C1 要求盖角超过 110° 且稳定、盒子落稳、双臂松开盒盖。最终通过还需安全审查及两路有效图像证据。')],
    exact:[t('Compare actions','逐项对照动作'),t('Canonical fields and SHA-256 must both match. No tolerance is added.','规范化字段和 SHA-256 均需相同，不加误差容限。')],
    chain:[t('Advance the digest','递推摘要'),t('Recompute the running command digest. A mismatch propagates to subsequent links.','重算逐步累积的指令摘要。任一步不符都会传递到后续环节。')],
    verified:[t('Score recorded inputs','汇总记录复算'),t('Count recovered actions on this trace. No physical trial is rerun. The full local folder check also verifies the Rust device log.','这里统计单份记录上的指令复算一致数，未重做真机实验。选择完整本机目录还会核验 Rust 设备日志。')]
  };
  return {size:version+' · Python',file:folders[version]+'/policy.py',
    lines:Object.values(rows).map(({key,pos,file})=>[pos,...descriptions[key],file])};
}
