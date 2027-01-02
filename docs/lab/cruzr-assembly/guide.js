const P='plant.py',S='pilot_seat.py',A='assess.py',F='friction_world.py';
export const stages={
  survey_fixtures:['Survey the table','扫描工作台'],fixtures_registered:['Register the fixture','标定夹具'],
  locate:['Locate the flywheel','定位飞轮'],approach_pick:['Approach the part','靠近飞轮'],
  close:['Close the fingers','合拢夹指'],initial_lift:['Lift the part','抬升飞轮'],lift:['Check the lift','检查抬升'],
  rotary_approach:['Move to the pin','移至导向销'],rotary_force_seat:['Seat on the pin','对准入销'],
  rotary_clear:['Clear the fixture','退出夹具'],regrasp_approach:['Approach again','再次靠近'],
  regrasp_close:['Grasp again','重新抓取'],regrasp_lift:['Lift off the pin','提离导向销'],
  desk_dropoff_approach:['Return to the table','移回桌面'],desk_dropoff_place:['Set down and withdraw','放下并退出'],
  finished:['Final checks','终局判定']
};
export function guide(t){
  const rows=[
    [P,220,'Read the setpoint','读取设定值','Interpolate each of 20 joint references from the last motion command. The readout follows left shoulder pitch.','用上一条动作指令插值出 20 路关节参考值。仪表跟踪左肩俯仰角。'],
    [P,221,'Lead the motion','速度前馈','Add a velocity term to compensate for drive lag.','把速度前馈项加在目标角上，补偿电机响应滞后。'],
    [P,223,'Compare the encoder','比较编码器读数','Subtract the measured angle from its reference.','参考角减去实测角，得到伺服误差。'],
    [P,226,'Freeze large errors','冻结大误差积分','Keep the previous correction when the error exceeds the integration window or the motor is already saturated in that direction.','误差超窗，或电机在同一方向已经饱和时，保留上一步修正量。'],
    [P,228,'Limit the correction','限制修正量','Integrate the remaining errors within a half-milliradian cap.','对其余误差积分，把修正量限制在正负 0.5 毫弧度。'],
    [P,231,'Write 20 commands','写入 20 路指令','Clip every target to the original actuator range. The jaw drive and the pre-step contact settings come from the native checkpoint.','用原始执行器范围裁剪目标。夹指驱动与接触设置取自原生检查点。'],
    [P,1023,'Step the plant','推进物理仿真','Take one MuJoCo substep. The next sample restores a new recorded state 40 ms later.','推进一个 MuJoCo 物理子步。下个采样点从 40 毫秒后的实测状态恢复。'],
    [S,64,'Estimate uncertainty','估计不确定性','Use the larger of the alignment residual and three times the depth noise.','取对准残差和三倍深度噪声中的较大值。'],
    [S,73,'Account for the taper','考虑锥形销','The measured clearance and tapered pin profile constrain the lowest safe feed height.','利用实测间隙和销的变径轮廓限制最低进给高度。'],
    [S,79,'Reserve insertion depth','保留插入深度','Leave enough engagement and radial clearance when choosing a free drop.','安排自由落下距离时保留足够的入销深度和径向间隙。'],
    [S,93,'Divide the stroke','划分行程','Round the feed span up to whole intervals.','按步长向上取整得到进给区间数。'],
    [S,674,'Plan three heights','规划三次进给','The first command tests entry. Two further strokes lower the casting. Wrist perception was recorded offline.','先试探入销，再分两段下降。腕部视觉观测来自离线仿真。'],
    [S,689,'Check the force sensor','核对力传感器','After each native stroke, require a fresh force reading before continuing.','每段实际行程后都要有新的力读数，才能继续。'],
    [S,691,'Check clearance','检查间隙','Check the measured motion stop flag, insertion depth and clearance. A failed guard would end this reconstruction.','检查停止标志、入销深度和间隙。若本次检查未过，复算将中止。'],
    [S,716,'Estimate deflection','估计受载偏差','Compare the commanded and measured poses at the bore entrance.','在孔入口处比较指令位姿与实测位姿。'],
    [S,721,'Limit the next correction','限制下一步修正','Remove positive axial lag before bounding a lateral correction.','先消除轴向正滞后，再约束横向修正量。'],
    [S,767,'Fit bore and pin','计算孔销配合','Evaluate the radial margin along the engaged part of the tapered pin.','在入销区间内逐段计算变径导向销与孔的径向间隙。'],
    [S,771,'Check contact load','检查接触力','Allow shoulder contact only with sufficient insertion, tracking progress and low loads.','只有入销充分、运动跟踪正常且受力较小时，才允许接触轴肩。'],
    [S,772,'Allow release','判断能否松开','The controller checks engagement, depth, margin and force before opening the fingers.','控制器确认啮合、深度、间隙和接触力后才松开夹指。'],
    [A,42,'Score each lift','判定抬升','The independent scorer measures rise while the part stays attached. It requires at least 20 mm.','独立评分器要求抓稳后沿桌面法向升高至少 20 毫米。'],
    [F,1048,'Check settling','检查静止','Use the last two measured poses at the rotary fixture to test translation and rotation.','根据转台阶段最后两次位姿观测，判断平移和旋转是否已停止。'],
    [F,1067,'Check seated depth','检查入座深度','Compare axial position with the native reference envelope, extended by 0.02 mm at both ends.','用原版参考区间检查轴向位置，上下界各放宽 0.02 毫米。'],
    [F,1100,'Score the seat','判定入座','Apply the native rest, carrier, release, depth and penetration rules to recorded contact evidence.','在记录的接触证据上应用原版静止、支承、释放、深度和穿透判据。'],
    [A,171,'Measure edge clearance','量取边缘间距','Subtract the radii of the turntable and the part from their center distance.','中心距减去转台和飞轮的半径。'],
    [A,172,'Measure tilt','量取倾角','Compare the final part axis with the table normal.','比较放回后飞轮轴线与桌面法线。'],
    [A,180,'Score the drop','判定放回','Use the native desk-footprint test with release, finish, 25 mm clearance, 6° tilt and 15 mm height tolerance.','沿用原生桌面覆盖判定，复查释放、流程结束、25 毫米边距、6 度倾角和 15 毫米高度容差。'],
    [A,199,'Combine the checks','汇总五项判定','All five checks must pass on this layout. One clean layout cannot establish a success rate.','此布局的五项判定必须全部通过。单个无噪声布局无法估计成功率。']
  ];
  return {lines:rows.map(([key,n,en,zh,info,cn],i)=>[i+1,t(en,zh),t(info,cn),key]),sourceLine:i=>rows[i-1][1]};
}
export function readout(e,t){
  const [x,y,z]=e.raw,f=(n,d=3)=>n.toFixed(d),ok=v=>v?t('Pass','通过'):t('Fail','未过');
  switch(e.pos){
    case 1:case 2:return f(x,4)+' rad';
    case 3:case 5:return f(x*1000,4)+' mrad';
    case 4:return x+'/20';
    case 6:return 'L · '+f(x[6],4)+' rad';
    case 7:return x.toFixed(5)+' s · '+y+' µs';
    case 8:case 9:case 10:case 24:return f(x)+' mm';
    case 11:return String(x);
    case 12:return x.map(n=>f(n,2)).join(' → ')+' mm';
    case 13:return ok(!x)+' · '+f(y,4)+' N';
    case 14:case 19:return ok(e.pos===14?!x:x)+' · '+f(y,2)+' mm';
    case 15:case 16:return f(x)+' µm';
    case 17:return f(x,2)+' / '+f(y,3)+' mm';
    case 18:return f(y,4)+' N';
    case 20:return t(...stages[x])+' · '+f(y,2)+' mm';
    case 21:return ok(x)+' · '+f(y)+' mm';
    case 22:return ok(!x)+' · '+f(y,4)+' mm';
    case 23:case 26:case 27:return ok(x);
    case 25:return f(x,2)+'°';
  }
}
