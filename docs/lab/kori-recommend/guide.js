export function ids(policy){
  const choose=policy==='Posterior'?[1,2]:
    ['Quota','Follow'].includes(policy)?[3,10]:
    ['Work','Freeze','Guard'].includes(policy)?[4]:
    ['Cycle','Random','Burst','CycleBlind','RandomBlind','VarCycle','VarRandom'].includes(policy)?
       [6,7,...(policy.startsWith('Var')?[9]:[])]:[5,...(policy==='Ask2'?[8]:[]),...(policy==='Open'?[]:[9])];
  return [...choose,11,12,...(policy==='Freeze'?[13]:[14,15,16,17]),...(policy==='Guard'?[18]:[]),19];
}
export function guide(t){
  const q='quota.hpp',l='learner.hpp',c='check.hpp',r='run.cpp';
  return [null,
    [q,15,t('First choice','首次选择'),t('Posterior starts with the topic that had the best estimated click rate during warm-up.','Posterior 从预热期估计点击率最高的内容开始。')],
    [q,19,t('Sample a possible world','抽取一种可能情形'),t('Sample one of four explanations using its current weight, then show the favorite under that explanation.','按当前权重从四种解释中抽取一种，展示该情形下最受欢迎的内容。')],
    [q,32,t('Time for a test?','该试探了吗？'),t('Every 192 turns allow eight tests. Follow can spend one early if the last test got a click and still has the most uncertain rate. Quota can act early if potential gain exceeds 0.002.','每 192 次允许试探 8 次。上一次试探得到点击且该选项仍最不确定时，Follow 可以提前再试。Quota 看最大潜在收益是否超过 0.002。')],
    [l,48,t('Stay with the favorite','沿用首选'),t('Work uses the current estimates. Freeze never revises its first choice. Guard can change its default only once.','Work 看当前估计，Freeze 一直用初始首选，Guard 最多更换一次首选。')],
    [l,51,t('Worth a test?','值得试探吗？'),t('Open considers a different topic if its expected upside over the default exceeds 0.0008.','当其他选项相对首选的预期额外收益大于 0.0008 时，Open 会考虑试探。')],
    [l,68,t('Check the schedule','查看试探时间表'),t('Cycle tries another topic every 24 turns. Random picks eight slots per block. Burst may bring them forward.','Cycle 每 24 次试一次，Random 每组随机挑 8 次，Burst 可以提前。')],
    [l,70,t('Try another topic','试另一项'),t('The Blind variants choose a random alternative. Other rules here start with the greatest expected upside.','Blind 系列随机选另一项，其余策略在此先选潜在收益最大的备选。')],
    [c,16,t('Require a larger gain','提高门槛'),t('Ask2 skips a test when its expected gain is at most 0.002.','预期收益不超过 0.002 时，Ask2 取消试探。')],
    [c,23,t('Reduce uncertainty','优先了解不确定的内容'),t('Pick the most uncertain click rate. Other and fixed schedules exclude the current default.','选点击率最不确定的内容。Other 和固定时间表策略排除当前首选。')],
    [q,36,t('Test a challenger','试探备选'),t('The default has been excluded. Show the remaining topic with the greatest variance.','排除首选后，展示剩余内容中点击率方差最大的一项。')],
    [r,46,t('Show one card','展示一张卡片'),t('The policy chooses a topic a. The default g is the topic it would normally show. A difference means a test.','策略选择展示 a，g 是通常会展示的首选项。两者不同时代表一次试探。')],
    [r,49,t('Click or skip','点击或跳过'),t('The simulator compares a saved digit from 0 to 9 with the true click threshold for this card. Only one bit returns to the policy. The flip control reverses it once.','模拟器用预抽的 0 到 9 和该选项的真实点击门槛比较。只有点击或跳过这一位反馈传回策略。反转按钮只改这一次。')],
    [l,76,t('Ignore feedback','忽略反馈'),t('Freeze keeps the estimates from initialization even after a long run of skips.','即使连续被跳过，Freeze 也保留初始估计。')],
    [l,83,t('Weigh four explanations','更新四种解释的权重'),t('The possibilities are no change, or a change to A, B or C. A click favors explanations predicting high interest in this topic. A skip favors low interest. Normalize to a total of one.','四种可能是没变化，或 A、B、C 中的一项变化。点击会提高预测该项受欢迎的解释的权重，跳过则相反。最后让权重之和为 1。')],
    [l,39,t('Allow a change','保留变化的可能'),t('Move one part in 4,096 of the unchanged weight equally to the three alternatives. The policy never sees when the shift occurs.','把未变化权重的 1/4096 平分给三种变化情形。策略不知道何时发生变化。')],
    [l,42,t('Rank the topics','重新排序'),t('Average each topic’s click rate over the four explanations. The highest estimate becomes the default, subject to Guard.','按四种情形的权重计算各项平均点击率。最高者成为首选，Guard 还有一道限制。')],
    [l,45,t('Estimate missed clicks','估算错过的点击'),t('For each topic, average the positive advantage it would have over the default under each possible explanation.','在每种情形下只计该项超过首选的正收益，然后加权平均。')],
    [q,45,t('Allow one switch','只允许一次切换'),t('Guard requires at least 99% weight on the original favorite declining. It then locks in the best alternative.','Guard 等到原首选变差的权重达到 99%，然后锁定最好的备选项。')],
    [r,62,t('Save the decision','记录本轮结果'),t('A single character stores the click, shown topic and next default. The browser computes them from the stream and can be checked against the published paths.','用一个字符记录点击、展示项和下一轮首选。浏览器从模拟输入算出三者，可与作者公布的路径逐步核对。')]
  ];
}
