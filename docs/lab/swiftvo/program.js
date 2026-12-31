export const fmt=(v,n=4)=>v==null?'—':Math.abs(v)>=.001||v===0?Number(v.toPrecision(n)).toString():v.toExponential(2);
export const deg=r=>r*180/Math.PI;
export const titles=t=>[t('Yaw','转向'),t('Forward','向前'),t('Lateral','横向')];
const overview=[9,31,52,70,94,179,216,222];
export function definition(c,t){
  const notes=[
    [5,t('Running mean','滑动均值'),t('The smoothing factor depends on the chosen time scale.','不同时间尺度使用不同的平滑系数。')],
    [9,t('Read green strips','读取绿色通道'),t('The function only uses green from the 512 × 288 image. It averages bands into a 4 × 128 array for the temporal comparisons.','函数只读取 512 × 288 图像的绿色通道。条带平均得到 4 × 128 数组，用于跨帧比较。')],
    [15,t('vote · compare shifts','vote · 比较偏移'),t('For each strip, test several displacements. A smaller mean squared difference gives a larger weight. The adjacent costs refine the winning shift.','逐条尝试多种偏移。均方差越小权重越大，再用相邻代价细化偏移。')],
    [18,t('mid · weighted offset','mid · 加权偏移'),t('Positive and negative votes contribute with opposing signs. The subpixel correction is combined with the weighted estimate.','正负候选按相反方向投票，合并加权估计和亚像素修正。')],
    [31,t('Compare 1, 4 and 12 frames back','回看 1、4、12 帧'),t('Each call tests 13 horizontal shifts across 32 cells. The upper strips give a common offset. The two lower strips separate forward from sideways motion. Missing history uses the first frame.','每次在 32 格中测试 13 个横向偏移。上方条带给出公共偏移，下方两条分离前进和侧移。历史不足时使用首帧填充。')],
    [34,t('Advance the history','更新历史'),t('Calls to pair read the old buffers before the current frame enters the 12-slot window.','pair 先读取旧缓冲区，再把当前帧移入 12 帧窗口。')],
    [40,t('Image texture','图像纹理'),t('Local changes along and across the image provide contrast and orientation features.','沿不同方向比较局部变化，构造对比度和方向特征。')],
    [52,t('Align eight columns','对齐八列'),t('Compare vertical offsets in eight 64-pixel bands. Opposite integer shifts are applied to the previous and current frame.','在八个宽 64 像素的条带内比较上下偏移。前一帧与当前帧使用相反的整数校正。')],
    [59,t('Sample aligned rows','重采对齐行'),t('Shift, clamp, average 16 rows at a time, then smooth along the horizontal axis.','先平移和限制行号，每 16 行平均，再沿水平方向平滑。')],
    [70,t('Match an 18 × 30 grid','匹配 18 × 30 网格'),t('The grid tests 61 horizontal shifts per cell. The overlay shows the measured motion before the shear correction. Bright arrows mark stronger votes.','每格比较 61 个水平位置。画面显示倾斜校正前的位移，箭头亮度随匹配权重变化。')],
    [74,t('Fit scale','拟合尺度'),t('A floor and the measured offset magnitude set the scale for downweighting outliers.','由最小尺度和实测偏移幅值确定异常值降权尺度。')],
    [80,t('Four robust updates','四次稳健更新'),t('The fit repeatedly reduces the influence of poorly explained observations. Calls to f at line 75 are separate from the filter at line 53.','迭代降低残差较大的观测权重。第 75 行的 f 与第 53 行定义的滤波函数作用不同。')],
    [94,t('Fit planar motion','拟合平面运动'),t('Use the upper grid for yaw. Alternate forward and lateral fits on the lower grid. These three numbers precede the packed corrections.','上半区拟合转向，下半区交替拟合前进和侧移。这三个量尚未经过参数校正。')],
    [103,t('Mirror adjacent halves','比较左右半幅'),t('Symmetric and antisymmetric horizontal motion provide additional fit estimates.','对称与反对称的水平运动分别提供额外估计。')],
    [135,t('Motion history','运动历史'),t('Running summaries at several time scales condition the corrections.','多个时间尺度的统计量用作后续校正的输入。')],
    [136,t('Feature products','特征乘积'),t('This helper forms products in the order consumed by the packed weights.','按参数读取顺序展开特征乘积。')],
    [143,t('Decode the next weights','解码权重'),t('The decoder reads byte pairs and occasional extension bytes. The trace groups up to 32 additions. Each factor and the measured running sum is available under Weights.','解码器读取双字节，部分项另读扩展字节。最多合并 32 次累加为一个停点。“权重”可查看每项系数与实测累加值。')],
    [150,t('Scale by lag','按间隔归一'),t('Normalize the three pair measurements by their requested lags and combine them with other motion features.','按各自的目标间隔归一化三组匹配，再与其他运动特征组合。')],
    [160,t('Remember the upper bands','保存上方条带'),t('The recent green-band profiles and estimated rotation are kept in separate windows.','近期绿色条带和预估转向分别保存在两个窗口内。')],
    [179,t('Check 4 and 12 frames back','复查第 4、12 帧'),t('Use accumulated rotation to predict where the earlier strips should land. A second search measures the residual. Large rotations are gated out.','用累计转向预测早前条带的位置，再搜索残差。转向过大时屏蔽本项修正。')],
    [215,t('Compose correction inputs','组合校正输入'),t('The code combines temporal residuals, movement summaries and feature interactions.','合并时间残差、运动统计量与特征的交叉项。')],
    [216,t('Apply 1,065 coefficients','应用 1,065 个系数'),t('Three calls to z apply 465, 354 and 246 coefficients to rotation, forward and lateral motion. Their outputs are the inputs to integration.','三次调用 z，分别以 465、354 和 246 个系数校正转向、前进与侧移。结果送入位姿积分。')],
    [222,t('Return a 4 × 4 pose','返回 4 × 4 位姿'),t('Normalize the heading, integrate using the mean of the old and new heading, and return the pose. The X–Z scale belongs to this monocular estimator.','归一化航向，利用前后航向的平均值积分位移，并返回位姿。X–Z 位移使用单目估计器的自身尺度。')]
  ];
  const keys=c.target<0?overview:Array.from({length:218},(_,i)=>i+5);
  return {size:'9,093 B',file:'swiftvo.py',lines:keys.map(k=>[k,...notes.find(([end])=>k<=end).slice(1)])};
}
const compact=x=>Array.isArray(x)?x.map(compact).join(', '):typeof x==='number'?fmt(x):x;
export function value(e,t,index){
  const dt={input:95,pair:65,vertical:45,grid:120,fit:90,check:35,correct:110,pose:145};
  e.delay=dt[e.kind]||32;
  if(e.kind==='input')return '#'+index+' · '+e.shape.join(' × ');
  if(e.kind==='pair')return 'Δ'+e.lag+' · '+compact(e.match.slice(0,3));
  if(e.kind==='vertical')return 'h = '+e.offset.join(' ');
  if(e.kind==='grid')return '18 × 30 · max '+fmt(Math.max(...e.weights));
  if(e.kind==='fit'||e.kind==='correct')return compact(e.motion);
  if(e.kind==='head')return titles(t)[e.head]+' → '+fmt(e.value);
  if(e.kind==='terms')return 'z · '+(e.start+e.chunk.length)+' / '+e.count+' · '+fmt(e.chunk.at(-1)[3]);
  if(e.kind==='check')return 'Δ'+e.lag+' · '+fmt(e.residual[0]);
  if(e.kind==='pose')return fmt(e.pose[0])+', '+fmt(e.pose[1])+' · '+deg(e.pose[2]).toFixed(2)+'°';
  return e.text?.map(([k,v])=>k+' '+compact(v)).join(' · ')||e.owner.split(' › ').at(-1);
}
export function observe(prev,e){
  const f=prev?.frame===e.frame?{...prev}:
    {frame:e.frame,track:e.prior?.length?e.prior:prev?.track||[],pairs:{},checks:{},heads:[]};
  f.e=e;
  if(e.kind==='pair')f.pairs={...f.pairs,[e.lag]:e};
  if(e.kind==='vertical')f.offset=e.offset;
  if(e.kind==='grid')f.grid=e;
  if(e.kind==='fit')f.raw=e.motion;
  if(e.kind==='check')f.checks={...f.checks,[e.lag]:e.residual};
  if(e.kind==='terms'){
    f.heads=[...f.heads];
    f.heads[e.head]={before:e.initial,size:e.count,terms:[...(f.heads[e.head]?.terms||[]),...e.chunk]};
  }
  if(e.kind==='correct'){f.motion=e.motion;f.heads=e.heads}
  if(e.kind==='pose'){f.pose=e.pose;f.track=[...f.track,e.pose]}
  return f;
}
