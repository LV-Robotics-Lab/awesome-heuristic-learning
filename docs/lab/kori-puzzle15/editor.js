import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=line2';

const root='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/';
export const url=name=>root+'extensions/puzzle15/'+name;

function explanations(t){
  return [
    ['solve.cpp',52,t('Why try more than one threshold?','为什么尝试多个阈值？'),
      t('Each slide costs one. IDA* adds the moves so far (g) to a lower bound on moves left (h). It cuts a branch when g + h exceeds the threshold. If no solution fits, it raises the threshold by two and searches again. Every move alternates the blank’s square color, fixing the parity of the solution length.',
        '每步代价为 1。IDA* 把已走步数 g 和剩余步数的下界 h 相加，超过阈值就剪枝。当前轮无解时，阈值加 2 重试。空格每次都会换到另一种棋盘格颜色，因此解的步数奇偶性固定。')],
    ['solve.cpp',43,t('Mode 1 · Distance and conflicts','模式 1 · 距离与冲突'),
      t('Manhattan distance counts horizontal and vertical steps to each goal. A reversed tile order within a goal row or column forces a detour. The code keeps the longest increasing subsequence and charges two extra slides per displaced tile.',
        '曼哈顿距离统计离目标位置的横纵距离。同行或同列中应归位的滑块顺序相反就需要绕行。程序保留最长递增子序列，其余滑块各加两步。')],
    ['patterns.h',36,t('Mode 2 · Count moves together','模式 2 · 统计联合移动'),
      t('A lookup table tracks five tiles. A move of one tracked tile costs one. Moving any other tile costs zero. The solver builds each table from the goal. The three disjoint color groups share the cost of a solution, so their lower bounds can be added. Aᵀ applies the same method to the transposed puzzle.',
        '查表跟踪五个滑块。只给组内滑块的移动计一步，其余移动代价为零。程序从目标状态反向建表。三个互不重叠的颜色组分摊总代价，各组下界可相加。Aᵀ 对转置后的拼图应用同一规则。')],
    ['patterns.h',98,t('Mode 4 · A stronger estimate','模式 4 · 更强的估计'),
      t('Three partitions and their transposes give six bounds. The maximum is still safe. A larger estimate can rule out a costly branch sooner. Select any partition to see its three groups and their costs. Select it again to follow the maximum. Table construction has its own cost outside the search budget.',
        '三种分组及其转置给出六个下界，取最大值仍然安全。更强的估计能更早排除某些分支。选择任意分组可查看三组颜色与各自代价，再次点击可恢复跟随最大值。建表成本在搜索预算之外。')],
    ['solve.cpp',58,t('Reading the alternatives','如何看备选走法'),
      t('U, D, L and R move the blank. The solver checks them in that order, skipping a direct reversal. Each enabled card shows a child the solver actually entered. A number on a failed sibling counts its expansions. Select a card to inspect that child. Unvisited cards have no score.',
        'U、D、L、R 是空格的上、下、左、右。程序按此顺序检查，跳过原路返回。可点的卡片都是实际访问的子节点。失败分支上的数字为展开次数。点卡片可进到该子节点，未访问的节点没有分数。')],
    ['solve.cpp',71,t('What does the trace retain?','追踪保留了哪些部分？'),
      t('For every threshold the worker keeps the last descending branch, plus the immediate children tried at each level. The solution view follows the successful path when one exists. Earlier thresholds and exhausted runs show their last attempt. By line includes backtracking and summarizes earlier subtrees by expansion counts. It finishes with the original board restored.',
        '每轮只保留最后一条下探路径，以及每层实际尝试过的子节点。有解时默认跟随成功路径，较早轮次和预算耗尽的棋盘展示最后一次尝试。逐行模式包含回溯，先前子树用展开数概括，最终还原初始棋盘。')],
    ['solve.cpp',54,t('What counts as success?','如何判定成功？'),
      t('The blank must reach the upper left and tiles 1 through 15 must follow in row order. All thresholds share four million expansions. An exhausted search leaves the board unresolved. For Korf board 1, mode 1 exhausts its budget. Modes 2 and 4 find the same 57-slide solution in 912,136 and 43,583 expansions respectively.',
        '目标为空格位于左上角，其他滑块按 1 到 15 逐行排列。所有轮次合计最多展开四百万次。预算耗尽时保留未解决状态。Korf 第 1 题中模式 1 耗尽预算。模式 2 和 4 分别用 912,136 和 43,583 次扩展找到同一条 57 步解。')]
  ];
}

export function editor({panel,signal,tr:t,pretty},files,jump,pause){
  const $=q=>panel.querySelector(q);
  const scroll=$('.scrollcode'),area=$('.listing'),guide=$('.rv-guide'),raw=$('.rv-raw'),choices=$('.rv-raw select');
  const tabs=[...panel.querySelectorAll('[data-version]')];
  const sources=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,v.split('\n')]));
  let mode='trace',rows=[],rawFile,rawRows=[],event=null,old=null;
  const trace=tracePanel(scroll,t,(line,i)=>jump(event.packet.start+i),{signal,activeCall:true,
    note:t('This call lists the selected invocation. The threshold and direction identify the board. Earlier sibling subtrees are summarized by their expansion counts.',
      '只列当前调用。阈值与方向可定位棋盘。较早的兄弟子树以展开次数概括。')});
  function reveal(r){
    if(scroll.hidden||trace.expanded||!r)return;
    const b=r.getBoundingClientRect(),a=scroll.getBoundingClientRect();
    if(b.top<a.top+12||b.bottom>a.bottom)scroll.scrollTop+=b.top-a.top-scroll.clientHeight*.34;
  }
  for(const [file,n,title,para] of explanations(t)){
    const section=tag(guide,'section');tag(section,'h4','',title);tag(section,'p','',para);
    const a=tag(section,'a','',file+' · L'+n+' ↗');a.href=url(file)+'#L'+n;a.rel='noopener';a.target='_blank';
  }
  for(const file of Object.keys(files))choices.add(new Option(file,file));
  function original(file,n){
    if(file!==rawFile){
      choices.value=rawFile=file;rawRows=[];$('.rv-raw pre').replaceChildren();
      sources[file].forEach((line,i)=>{
        const row=tag($('.rv-raw pre'),'span','rv-srcrow');rawRows[i+1]=row;
        tag(row,'i','',i+1);tag(row,'code','',line||' ');
      });
    }
    $('.rv-raw a').href=url(file)+(n?'#L'+n:'');
    raw.querySelector('.rv-hot')?.classList.remove('rv-hot');
    if(n){rawRows[n].classList.add('rv-hot');reveal(rawRows[n])}
    else scroll.scrollTop=0;
  }
  choices.onchange=()=>{pause();original(choices.value)};
  function paint(){
    if(!event)return;
    const {packet}=event;
    if(packet!==old){
      old=packet;area.replaceChildren();rows=[];
      packet.rows.forEach((r,i)=>{
        const row=tag(area,'div','rv-row');rows.push(row);row.dataset.pos=r.n;row.dataset.source=r.file;
        const b=tag(row,'button','statement');b.onclick=()=>jump(packet.start+i);
        tag(b,'b','',r.n);
        const span=tag(b,'span','rv-statement'),label=tag(span,'small','',r.title);
        tag(label,'output');
        const code=tag(span,'code'),line=sources[r.file][r.n-1].trim();code.title=r.file+' · '+line;code.append(pretty(line));
      });
    }
    const at=event.pos-packet.start,seq=event.pos+1,ops=[],visited=[],values=[];
    packet.rows.forEach((r,i)=>{
      rows[i].classList.toggle('on',i===at);
      rows[i].querySelector('output').textContent=i<=at?r.value:'';
      if(i>at)return;
      visited[i]=seq;values[i]=r.value;
      ops.push({line:i,sourceLine:r.n,owner:r.owner,value:r.value});
    });
    trace.paint({trace:{seq,label:'d '+packet.depth+' · '+event.file,visited,ops,complete:false},line:at,values},mode==='trace',rows,at);
    $('.watch span').textContent=event.title;$('.watch output').textContent=event.value;
    $('.rv-location').textContent=mode==='raw'?t('Trace','追踪'):'L'+event.n+' ↗';
    if(mode==='trace')reveal(rows[at]);
    if(mode==='raw'&&!rawFile)original(event.file,event.n);
  }
  function set(next){
    mode=next;
    if(next!=='trace')trace.close();
    area.hidden=mode!=='trace';raw.hidden=mode!=='raw';guide.hidden=mode!=='guide';
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.version)));
    if(next==='raw')rawFile='';
    scroll.scrollTop=0;paint();
  }
  $('.rv-location').onclick=()=>{pause();set(mode==='raw'?'trace':'raw')};
  tabs.forEach(b=>b.onclick=()=>{if(b.dataset.version!=='trace')pause();set(b.dataset.version)});
  const p=new URLSearchParams(location.search).get('view');
  set(['guide','raw'].includes(p)?p:'trace');
  const resize=new ResizeObserver(()=>{if(mode==='trace'&&event)reveal(rows[event.pos-event.packet.start])});
  resize.observe(scroll);signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return e=>{event=e;paint()};
}
