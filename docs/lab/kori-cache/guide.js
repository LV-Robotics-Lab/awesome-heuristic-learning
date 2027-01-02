export const project='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/cache/';
export function guide(t,blend,raw){
  const file=blend?'blend.hpp':'v2.hpp',offset=blend?2:0;
  const lines=[],source=[],linenos=[];
  function add(n,english,chinese,en,zh,f=file){
    lines.push([lines.length+1,t(english,chinese),t(en,zh),f]);
    linenos.push(n);
    source.push(raw[f].text.split('\n')[n-1].trim());
  }
  add(114,'Read one block','读入块编号',
    'Both caches start empty. Feed each the same block number x. We run ARC alongside the selected policy and record its hit, victim and miss count for comparison.',
    '两边的缓存从空开始，每次各读入同一个块编号 x。我们并行运行 ARC 作对照，记录它是否命中、淘汰哪个块和累计未命中数。','cache.cpp');
  source[0]=source[0].slice(source[0].indexOf('for(auto'),source[0].indexOf('return k;'));
  add(11+offset,'Look up x','查找块 x',
    'The clock t counts requests. A record stores the last access time, a running score and whether the block is still in memory.',
    '时钟 t 统计请求次数。记录里有上次访问时间、近期热度，以及数据块是否还在内存中。');
  add(12+offset,'Is it in memory?','还在内存里吗？',
    'A hit avoids a fetch. A ghost holds history only. The data must come back from storage on a ghost visit.',
    '命中时无需再读外部存储。历史表只保存曾经的记录，访问已淘汰块仍要重新读取。');
  add(16+offset,'Retire its old score','撤下旧分数',
    'On a hit the block stays in its slot. Remove its old priority before scoring it again.',
    '命中的块留在原槽位。先从优先级队列里撤掉旧分数，再重新计算。');
  add(17+offset,'Recover a past score','拾回历史记录',
    'Take the entry out of the ghost list. Its old heat and last visit still count.',
    '从历史表取回该块的热度和上次访问时间，用来更新分数。');
  add(20+offset,'Evict the lowest priority','淘汰优先级最低的块',
    'On a miss in a full cache, free one slot. The lowest saved rank loses. An exact tie goes to the smaller block number.',
    '未命中且缓存已满，腾出一个槽位。分数最低的块被淘汰，同分时淘汰编号更小的块。');
  add(21+offset,'Remember the victim','记住被淘汰的块',
    'Keep just the access history of the removed block. It no longer occupies a data slot.',
    '只保留被淘汰块的访问历史，实际数据已不占槽位。');
  add(22+offset,'Limit the history','限制历史表长度',
    'There is room for as many ghosts as slots. Forget the oldest ghost if the history grows larger.',
    '历史表的条目上限等于槽位数。超过上限时抹去最早的记录。');
  add(24+offset,'Time since last visit','离上次访问多久',
    'Subtract the previous timestamp from t. New blocks start with no heat. The decay time is six times the slot count c.',
    '用 t 减去上次访问时间。没有历史的块从零热度开始。衰减时间常数是容量 c 的六倍。');
  if(blend){
    add(28,'Update short and medium rates','更新短、中期重访率',
      'Lines 27–28 track two averages. A short return takes fewer than 0.1 × c requests. A medium return takes at least that long but fewer than 3 × c. Each update weighs the new sample by 1/c.',
      '第 27、28 行更新两种移动平均。短间隔小于 0.1 × c，中等间隔从这里起到 3 × c 之前。新样本的权重为 1/c。');
    add(29,'Count spaced visits','累计重访',
      'A revisit after more than four requests adds three to the frequency score. Other revisits add one. The score stops at eight.',
      '间隔超过四次请求的重访给频次分加三，其他重访加一，最高为八。');
    add(30,'Forget stale visits','淡忘过远的访问',
      'Halve the frequency score after a gap longer than 8 × c. Round down as in the integer C++ field.',
      '间隔超过 8 × c 时，频次分减半并按 C++ 的整数规则向下取整。');
  }
  add(blend?31:25,'Fade old heat and add credit','衰减旧热度，再加分',
    'Multiply stored heat by exp(−gap / (6c)). Add 0.22 if the last visit was fewer than four requests ago, otherwise add 1. Each heat update waits for the next read of that block.',
    '先将旧热度乘以 exp(−gap / (6c))。若重访间隔小于四次请求，增加 0.22，否则增加 1。只在再次访问该块时更新热度。');
  if(blend)add(32,'Choose the Decay weight','确定衰减项权重',
    'Frequent medium gaps push w toward one. Rapid bursts pull it back toward zero. The mixture changes online. The constants were tuned using the published comparison panel.',
    '中等间隔的重访较多时，w 趋近 1。密集重读让它回落到 0。混合权重在线变化，公式的常数则参考过这一组公开实验结果。');
  add(blend?33:26,'Assign a new priority','给出新优先级',
    blend?'w scales the logarithmic heat score. The remaining weight, 1 − w, scales the frequency score. Larger rank stays longer.':
      'The request number t rewards recent use. The logarithm of heat protects blocks that earned credit on earlier visits. Larger rank stays longer.',
    blend?'用 w 加权热度的对数项，用 1 − w 加权频次项。分数越高，越容易留下。':'请求序号 t 奖励较近的访问，热度的对数项则保护多次重访的块。分数越高，越容易留下。');
  add(blend?34:27,'Store x and count misses','放回块并统计',
    'Save the new rank. Every miss fills a slot and adds one to the miss count. Fewer misses mean fewer reads from slower storage.',
    '写入新优先级。每次未命中都要填入一个槽位并计数。未命中越少，从外部存储读取的次数就越少。');
  return {file,lines,source,linenos};
}
