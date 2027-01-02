export function notes(t){
  const pulse={
    15:[t('Read one sample','读取一个点'),t('Only the latest integer enters step. The reference onsets and the identity of the simulated device stay with the evaluator.','step 只接收当前整数。评测器持有真实事件时刻和设备编号。')],
    16:[t('Keep up to 70 values','保存最近 70 点'),t('Append this reading and evict the oldest one when the queue is full. Readings arrive every 10 ms.','加入最新读数，队列满后自动移除最早一点。读数间隔 10 毫秒。')],
    17:[t('Check the timer','检查静默期'),t('After triggering, ignore another 15 readings while still keeping them in the queue.','触发后的 15 个读数不会再次触发，但仍保留在队列中。')],
    18:[t('Count down','倒计时'),t('One more sample has passed in the 150 ms quiet interval.','150 毫秒静默期又过了一个采样点。')],
    20:[t('Wait for a full window','等待窗口填满'),t('The detector needs nine reference readings and six more for confirmation.','需要九个背景读数和六个确认读数。')],
    24:[t('Open the window','查看历史'),t('The detector copies the recent values to take slices. Earlier samples have already left the queue.','取出队列内的读数进行切片。更早的读数已被移除。')],
    25:[t('Estimate the background','估计背景'),t('Take the median of the nine readings just before the newest six. The blue band marks these nine in the history.','取最近六点之前九个读数的中位数。下方蓝色区段标出这九点。')],
    26:[t('Check the rise','检查上升幅度'),t('A rise of less than nine units above the median fails immediately.','当前读数比中位数高出不足九个单位时直接结束。')],
    28:[t('Require persistence','检查是否持续'),t('At least four of the previous five readings must also be high. Green lights indicate readings at least nine units above the background.','前五个点中至少四个也要越过阈值。比背景高出九个单位及以上的点亮绿灯。')],
    32:[t('Measure background noise','测量背景噪声'),t('The median absolute change between consecutive older samples estimates jitter. The six recent readings stay out of this calculation.','用相邻旧读数的绝对差中位数估计抖动，最近六点不参与。')],
    33:[t('Reject noise','排除噪声'),t('The rise must also reach four times the estimated noise. The green needle follows the stricter active threshold.','当前点还需比背景高出至少四倍噪声。绿色指针显示生效的较严门限。')],
    36:[t('Start the quiet interval','开始静默'),t('Suppress a second trigger on the same pulse for 15 samples.','接下来 15 个读数不再触发，避免多次报告同一脉冲。')],
    37:[t('Report an event','发出警报'),t('The evaluator matches each alarm to the earliest unused onset in the current or previous eight samples. Each onset can earn one hit.','评测器把警报配对到当前或前八个点中最早尚未匹配的事件。每个事件只能命中一次。')]
  };
  const common={
    'self.pred':[t('Forecast the next reading','预测下一点'),t('Combine the weighted responses of the frequency candidates to estimate the next sample. This is saved for the following call.','汇总候选频率的加权响应，估计下一点并留给下次调用。')],
    'self.move':[t('Expected change','预期变化'),t('The model estimates how much a clean reading should move by the next sample.','估计信号在下一拍应有的变化量。')],
    'self.err':[t('Adjust for recent noise','根据近期噪声调整'),t('Track recent squared prediction errors. Large deviations have limited influence on the noise estimate.','跟踪近期预测误差的平方，并限制大偏差的影响。')],
    'h':[t('Deviation limit','偏离门限'),t('The filter uses a threshold before it commits an unusual sample to its long-term state.','滤波器用门限判断异常点能否直接进入长期状态。')],
    'p':[t('Previous prediction','此前的预测'),t('Compare the new integer with the prediction from earlier readings. Large differences may be glitches or a genuine change.','把最新的整数读数与先前预测比较。偏差大可能源于毛刺，也可能反映真实变化。')],
    'pair':[t('Do two readings agree?','两次偏差是否一致'),t('Two unusual observations that agree after allowing for motion make a true jump more plausible.','考虑信号原有变化后，连续两次异常若相互吻合，更可能是实际跳变。')],
    'self.pend.append':[t('Hold an outlier','暂存异常值'),t('Keep this reading available for a later decision while still producing an estimate for the present sample.','暂存该点供后续判断，当前仍需马上给出估计。')],
    'dx':[t('Distance from the mean','相对均值的偏差'),t('Measure how far the current observation sits from the running level before correcting it.','更新前先计算读数和当前平均水平的距离。')],
    'lo':[t('Best current fit','当前最佳拟合'),t('Use the lowest accumulated candidate error as a reference. Responses far from the best fit receive less weight.','用累积误差最低的候选作参照，偏差更大的候选贡献更小。')],
    'above':[t('One-step jump','相邻跳变'),t('This baseline signals whenever the reading rises by 23 units or more in one sample. A single spike can meet that condition.','相邻读数上升至少 23 个单位即触发，单点毛刺也可能满足条件。')]
  };
  return (file,[n,method,kind,key])=>{
    const detect=file.startsWith('sensor/');
    const named=file==='sensor/policy.py'&&pulse[n];
    if(named)return [n,...named];
    if(kind==='enter')return [n,method+'()',method==='step'?
      t('Read one integer from 0 to 1023. The hidden reference stays outside this method. Each recording starts with a fresh object.','每次输入一个 0 到 1023 的整数。真值不进入此方法。每段记录开始时创建新对象。'):
      t('Enter the method from the current call path. The trace displays its input and the returned value where available.','从当前调用路径进入此方法。逐行记录可查看方法输入和返回值。')];
    if(kind==='return')return [n,method==='step'?detect?t('Decision','触发判断'):t('Estimate','当前估计'):t('Return to caller','返回上一级'),
      method!=='step'?t('Return control to the calling method inside this sample.','返回本次采样的上一层调用。'):detect?t('True emits one alarm. False leaves the current sample unmarked.','True 发出一次警报，False 表示本次不触发。'):t('The estimator must commit to a value now. The judge measures absolute error against the clean reference.','滤波器必须立即返回估计。评测器计算它与真值之间的绝对误差。')];
    if(kind==='bank')return [n,t('Frequency sweep','候选频率遍历'),t('This stop follows the full loop over the candidate oscillators. Inspect the loop body in Original. The displayed count is the current bank length.','一次停点表示完成整轮候选频率遍历。原始代码中可见循环体，显示的数字是当前候选数量。')];
    if(kind==='history')return [n,t('Review a possible jump','回看可能的跳变'),t('Compare an older exceptional reading with the latest observation.','把早先的异常读数与新观测比较。')];
    if(kind==='test')return [n,t('Branch','分支判断'),t('Evaluate the condition once. The path continues inside the branch only when the result is true.','对条件实际求值一次，成立时进入该分支。')];
    if(key==='self.prev')return [n,detect?t('Remember the reading','记住本次读数'):t('Exponential smoothing','指数平滑'),detect?t('Compare the next input with this value.','下一点将与此读数比较。'):t('The first observation initializes the level. Later estimates combine 35% of the input with 65% of the previous estimate.','用第一点初始化，之后将 35% 当前读数与 65% 上次估计相加。')];
    if(common[key]&&!(key==='p'&&(file.endsWith('/Z.py')||file.endsWith('/Y.py'))))return [n,...common[key]];
    return [n,key||method,t('This line updates the state in ','此行更新当前方法的状态 · ')+method+'().'];
  };
}
