import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=line2';
import {operation, machine, signed} from './schedule.js';

const upstream='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/';
export const sourceURL=upstream+'extensions/optimization/shop.cpp';
const cpp='main',build=cpp+' › State::build',evaluator='shopStage › State::eval';
export function observations(plan,state,search,split,t) {
  const {stage:s,parent,ops,n,M}=plan, x=state.selected;
  const entries=[];
  function row(line,owner,title,value){
    entries.push({line:line-1,sourceLine:line,owner,title,value:String(value)});
  }
  const id=i=>i===-1?'∅':operation(ops[i]);
  if(search){
    if(s.parent){
      row(108,cpp+' › State::neighborhood',t('Trace the bottleneck','回溯原排程关键路径'),s.path.length+' · '+parent.cost);
      row(163,cpp,t('Start from schedule','基准排程'),'#'+s.parent);
      if(s.kick)row(166,cpp,t('Random kick','随机换序'),s.kick+' → '+(s.kick-1));
      row(169,cpp,t('Adjacent operations','相邻工序'),id(s.a)+' → '+id(s.b));
      row(37,cpp+' › State::flip',t('Reverse their order','交换顺序'),id(s.b)+' → '+id(s.a));
      row(54,cpp+' › State::eval',t('Recompute completion','重算完工时间'),parent.cost+' → '+s.cost+' ('+signed(s.cost-parent.cost)+')');
      row(171,cpp,t('Tabu test','禁忌判断'),s.allowed?t('eligible','可选'):t('blocked','禁选'));
    }else{
      row(62,build,t('Construction trial','构造轮次'),s.trial);
      if(split){
        const head=ops.slice(x.job*M,x.job*M+split).reduce((a,b)=>a+b.p,0);
        const tail=ops.slice(x.job*M+split,(x.job+1)*M).reduce((a,b)=>a+b.p,0);
        row(67,build,t('Stage priority','前后段优先级'),tail+' − '+head+' = '+(tail-head));
        if(s.trial)row(68,build,t('Randomized priority','优先级扰动'),x.build.rank);
      }
      row(75,build,t('Earliest finish','最早完工'),machine(x)+' · '+x.build.first);
      if(split&&s.trial)row(82,build,t('Winner’s stage score','入选的阶段分数'),x.build.score);
      else row(s.trial?81:80,build,t('Winner’s priority','入选的优先级'),x.build.score);
      row(86,build,t('Dispatch order','派工序号'),'#'+x.build.pick+' · '+operation(x));
      row(88,build+' › State::link',t('Order on this machine','设备加工顺序'),id(s.prev[x.x])+' → '+operation(x));
      row(54,build+' › State::eval',t('Completion time','完工时间'),s.cost);
    }
    row(143,cpp+' › save',t('Compare to the best','与此前最好值比较'),s.cost+' < '+(s.before===100000000?'∞':s.before)+' · '+(s.best?t('yes','是'):t('no','否')));
    if(s.best)row(144,cpp+' › save',t('Keep this schedule','保留改善结果'),s.cost);
    if(s.parent&&s.chosen)row(189,cpp,t('Move here next','下一步从这里开始'),'#'+s.i);
  }else{
    const i=x.x,a=s.prev[i],b=s.next[i],prevs=+(a>=0)+ +(x.seq>0);
    row(43,evaluator,t('Predecessors','前置依赖'),prevs);
    if(prevs===0)row(44,evaluator,t('Ready immediately','立即可排'),operation(x));
    row(48,evaluator,t('Evaluation order','计算顺序'),'#'+x.rank+' / '+n+' · '+operation(x));
    row(49,evaluator,t('Earliest finish','最早完工'),x.p+' + max('+x.free+', '+x.ready+') = '+x.end);
    row(50,evaluator,t('Latest end so far','当前最晚完工'),s.info[3*i]);
    if(b>=0)row(51,evaluator,t('Next on machine','设备后继工序'),id(b)+' · '+s.info[3*i+1]+t(' left',' 项待满足'));
    if(x.seq<M-1)row(52,evaluator,t('Next in job','工件后继工序'),id(i+1)+' · '+s.info[3*i+2]+t(' left',' 项待满足'));
    if(timeOver(state,plan))row(54,evaluator,t('All operations assigned','全部工序已排入'),n+' / '+n);
  }
  return entries;
}
const timeOver=(state,plan)=>state.time>=plan.cost;

function guideText(t){
  return [
    [49,t('What is the job?','要解决什么问题？'),
      t('Each job visits every machine once, in a prescribed order. A machine handles one operation at a time. The solver tries to finish the last job as early as possible. Time is measured in benchmark units.',
        '每个工件按规定顺序通过所有设备，每台设备一次只能加工一道工序。程序要尽量让最后一个工件早完工。时间以题目给出的单位计。')],
    [49,t('Why does a job wait?','工件为什么会等待？'),
      t('Operation x can start once its job arrives and the previous job on that machine finishes. The later of those two times sets the start. Add p[x] for its finish. The orange outline follows the selected machine. Pick a job, a machine or a bar. The numbered row is the job’s machine route. Select a stop to see its timing.',
        '工件到达且设备空闲，工序 x 才能开工。两者较晚的时刻决定开工时间，再加上时长 p[x] 就得到完工时间。橙框跟随选中设备。可选工件、设备或点色块。数字行是该工件的设备路线，点选可查看工序。')],
    [48,t('Two different clocks','两种时间'),
      t('The shop floor runs in schedule time. Its trace follows the selected operation in a fresh C++ evaluation of the recorded order. The evaluator visits dependencies first. Its queue position can differ from the order in which machines start. By line steps through the state evaluator in its actual C++ order, so the shop clock jumps to the start of the highlighted operation.',
        '车间按排程时间运行。追踪面板显示原 C++ 对该排程重新求值时，选中工序的真实计算过程。程序先处理依赖，计算序号可能与实际开工顺序不同。逐行模式按 C++ 实际调用顺序前进，车间时钟跳到高亮工序的开工时刻。')],
    [108,t('Which order matters?','哪种顺序影响总工期？'),
      t('A pale stripe marks zero slack. Delaying that operation would delay completion under the same order. Search follows one critical path in the parent schedule and tries exchanging adjacent operations at the edges of same-machine blocks.',
        '甘特条上的浅色顶线表示零松弛量。顺序不变时，推迟这道工序会拖累总工期。搜索沿上一排程的一条关键路径，交换连续使用同一设备的区段边缘上的相邻工序。')],
    [171,t('Why keep a slower move?','为什么有时会走得更慢？'),
      t('Mode 1 accepts only strict improvements. Mode 2 allows sideways and uphill moves, but temporarily blocks reversing a swap unless it sets a new record. Mode 3 also restarts near the best plan with two to six random swaps.',
        '模式 1 只走向更优解。模式 2 允许持平或变差，短期内禁止立即换回，除非刷新历史最优。模式 3 还会从最优解附近重启，先随机换序两至六次。')],
    [82,t('What did feedback change?','反馈改变了什么？'),
      t('Some jobs use the same set of machines in an early stage. To feed later machines sooner, mode 6 favors short early stages and long later work on randomized builds. This applies to 17 of 82 instances. The first build always uses remaining work. The other 65 cases follow mode 3.',
        '有些实例中，各工件前段使用同一组设备。为让后段更早开工，模式 6 在随机构造时优先选前段短、后段长的工件。82 例中有 17 例满足条件。首次构造总是看剩余工作量，另 65 例沿用模式 3。')],
    [143,t('Search and comparison','搜索与比较'),
      t('Search plays the successive records. Enter any evaluation number to inspect a rejected or accepted plan. Each snapshot shows one operation at its start time. The solver sees only machine IDs and durations. The reference is the upper bound in the author’s results, which can differ from the proven optimum.',
        '搜索模式播放历次最优记录，也可输入任意评估编号，检查未刷新记录的排程。每张快照定位到一道工序的开工时刻。求解器只读取设备编号与时间。参考值来自原作者表格中的上界，可能与已证明的最优值有差别。')]
  ];
}

export function editor({panel,signal,tr:t,pretty},source,pause) {
  const $=q=>panel.querySelector(q),area=$('.listing'),scroll=$('.scrollcode');
  const raw=$('.rv-raw'),guide=$('.rv-guide'),sourceLines=source.split('\n'),rawLines=[];
  const buttons=[...panel.querySelectorAll('[data-version]')];
  let mode='trace',last=[],through=0,current=-1,seq=0,cycle='',rows=[],marks=[],signature='';
  function reveal(row){
    if(!row||scroll.hidden||trace.expanded)return;
    const a=scroll.getBoundingClientRect(),b=row.getBoundingClientRect();
    if(b.top<a.top+3||b.bottom>a.bottom-2)scroll.scrollTop+=b.top-a.top-a.height*.38;
  }
  const trace=tracePanel(scroll,t,(line,i)=>select(i),{signal,activeCall:true,
    note:t('Recorded visits for the selected operation or search candidate. The gaps are other operations. Choose a visit to inspect its value.',
      '仅列出这道工序或本次候选排程对应的实际访问。其余工序在中间执行。选中可查看数值。')});
  for(const [line,title,note] of guideText(t)){
    const b=tag(guide,'section');
    tag(b,'h4','',title);tag(b,'p','',note);
    const a=tag(b,'a','','shop.cpp · L'+line+' ↗');
    a.href=sourceURL+'#L'+line;a.target='_blank';a.rel='noopener noreferrer';
  }
  for(const [href,title] of [[upstream+'EXPERIMENTS.md#L99',t('Author’s experiment','原作者实验')],
    ['https://people.brunel.ac.uk/~mastjjb/jeb/orlib/jobshopinfo.html','OR-Library']]){
    const a=tag(guide,'a','ks-external',title+' ↗');a.href=href;a.target='_blank';a.rel='noopener noreferrer';
  }
  $('.rv-raw select').add(new Option('shop.cpp','shop.cpp'));
  sourceLines.forEach((line,i)=>{
    const r=tag($('.rv-raw pre'),'span','rv-srcrow');
    tag(r,'i','',i+1);tag(r,'code','',line||' ');rawLines.push(r);
  });
  function select(i){
    if(!last[i]||i>=through)return;
    pause();current=i;paint();reveal(rows[last[i].line]);
  }
  function paint(){
    const at=last[current];if(!at)return;
    const visited=[],values=[];
    for(const [i,e] of last.entries()){
      const mark=marks[i];
      mark.readout.textContent=i<through?e.value:'';
      mark.row.firstChild.disabled=i>=through;
      mark.row.classList.toggle('on',i===current);
      if(i>=through)continue;
      visited[e.line]=seq;values[e.line]=e.value;
    }
    trace.paint({trace:{seq,label:cycle,visited,ops:last.slice(0,through),complete:false},line:at.line,values},mode==='trace',rows,at.line);
    $('.watch span').textContent=at.title;$('.watch output').textContent=at.value;
    $('.rv-location').textContent=mode==='raw'?t('Trace','追踪'):'L'+at.sourceLine+' ↗';
    $('.rv-raw a').href=sourceURL+'#L'+at.sourceLine;
    raw.querySelector('.rv-hot')?.classList.remove('rv-hot');
    rawLines[at.line].classList.add('rv-hot');
  }
  function change(next){
    mode=next;
    if(mode!=='trace')trace.close();
    area.hidden=mode!=='trace';guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    for(const b of buttons){const on=b.dataset.version===mode;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))}
    scroll.scrollTop=0;paint();
    if(mode==='raw'&&last[current])reveal(rawLines[last[current].line]);
    if(mode==='trace'&&last[current])reveal(rows[last[current].line]);
  }
  for(const b of buttons)b.onclick=()=>change(b.dataset.version);
  $('.rv-location').onclick=()=>{pause();change(mode==='raw'?'trace':'raw')};
  change(['guide','raw'].includes(new URLSearchParams(location.search).get('view'))?new URLSearchParams(location.search).get('view'):'trace');
  return (entries,label,active,partial=false)=>{
    last=entries;cycle=label;seq++;
    const lines=entries.map(e=>e.line).join('/');
    if(signature!==lines){
      signature=lines;area.replaceChildren();marks=[];rows=[];
      entries.forEach((e,i)=>{
        const row=tag(area,'div','rv-row'),button=tag(row,'button','statement');
        row.dataset.source='shop.cpp';row.dataset.pos=e.sourceLine;rows[e.line]=row;
        tag(button,'b','',e.sourceLine);
        const body=tag(button,'span','rv-statement'),title=tag(body,'small','',e.title);
        const readout=tag(title,'output'),code=tag(body,'code'),raw=sourceLines[e.line].trim();
        code.append(pretty(raw));code.title=raw;
        button.onclick=()=>select(i);marks.push({row,readout});
      });
    }
    current=Math.max(0,entries.findIndex(e=>e.sourceLine===active));
    through=partial?current+1:last.length;
    paint();if(mode==='trace')reveal(rows[last[current].line]);
  };
}
