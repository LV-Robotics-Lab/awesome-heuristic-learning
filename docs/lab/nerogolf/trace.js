import {script as earlier} from '../nerone/trace.js';

export function script(t,rule){
  const trace=earlier(t,13);
  if(rule===13)return trace;
  const {lines,guide}=trace;
  lines[2]='clouds, hidden = i(arm, camera)';
  lines[3]='cost = q / d  # d = min(h / 2, h - tip)';
  lines[4]='for grip in x(cloud):';
  guide.title=t('How deep can the fingers reach?','指尖可以探多深？');
  guide.summary=t('The wrist measures the part. The arm favors well supported contacts near its center, then gives deeper grips a lower cost. The last two steps evaluate the physical outcome.',
    '腕部相机测量物体。机械臂优先选择靠近中心、支撑点多的接触对，再根据可下探的深度降低代价。最后两步评估物理结果。');
  guide.notes[3]=t('Line 110 takes the larger of the two r²/(n+1) costs as q. Of the best 48, line 111 ranks positive depths by q/d. d credits the reach below the top up to half the height h. h is the 98th percentile of the cloud’s heights. See the contact points below.',
    '第 110 行取两侧 r²/(n+1) 的较大值 q。第 111 行在最好的 48 组中保留正深度，按 q/d 升序排列。d 是指尖从顶部下探的深度，最多计高度 h 的一半。h 取点云高度的第 98 百分位。下方可检查接触点。');
  guide.notes[4]=t('Each cloud is searched over 45 orientations and 17 offsets. The generator yields another grip only if the previous one failed a check.',
    '每片点云试算 45 个朝向和 17 个偏移。仅当前一个方案未通过检查时，生成器才给出下一组。');
  guide.notes[13]=guide.notes[13].replaceAll('v.','w.');
  return trace;
}
