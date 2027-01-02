import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=line2';

const root='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/';
export const url=name=>root+'extensions/optimization/'+name;
function explanations(t){
  return [
    ['color.cpp',35,t('Coloring · separate neighbors','图着色 · 相邻点异色'),
      t('Give every vertex a color. Adjacent vertices must differ. Use as few colors as possible. DSATUR chooses the vertex touching the most distinct colors, with uncolored neighbors as a tiebreaker. It then takes the first color still available.',
        '相邻顶点必须用不同颜色，目标是让总颜色数尽可能少。DSATUR 先选邻点颜色种类最多的顶点，再比较未着色邻点数，最后取第一个可用颜色。')],
    ['color.cpp',88,t('Try a smaller palette','尝试少用一种颜色'),
      t('TabuCol can tolerate conflicts while it searches. Each move changes one vertex and temporarily forbids a reversal. PartialCol removes conflicting neighbors from their class and tries to empty the uncolored pool. A failed repair leaves the previous legal coloring in place.',
        'TabuCol 在搜索中允许冲突。每步改一个顶点的颜色，短期禁止反向改动。PartialCol 会移出同色的冲突邻点，目标是清空未着色集合。若修复失败，最终结果保留之前的合法解。')],
    ['board.hpp',46,t('A hidden chessboard','识别棋盘'),
      t('In a queen graph, two squares share an edge if a queen could cross from one to the other. The hybrid recognizes this structure from adjacency. It tries row shifts, then searches for a group of queens whose reflections fill the board. Each color must occupy mutually nonattacking squares.',
        '皇后图把皇后能相互攻击的格子连成边。混合方法从邻接关系识别棋盘，先尝试逐行平移，再搜索一组能通过镜像覆盖棋盘的皇后。同一颜色的皇后必须彼此无法攻击。')],
    ['search.cpp',64,t('Clique · keep every pair connected','找团 · 任意两点都相邻'),
      t('Maximize the number of selected vertices while retaining every edge between them. A clique gives a lower bound on the colors needed for this same graph. GRASP draws high-degree vertices from a shortlist. Local search can insert a candidate with no blocker or exchange it for its only blocker.',
        '尽量选出更多顶点，要求任意两点之间都有边。团大小是同一张图所需颜色数的下界。GRASP 从高连接度点中抽取。局部搜索可直接加入无冲突的顶点，也可以换出唯一阻碍它的点。')],
    ['band.hpp',14,t('A second way to find candidates','另一种候选筛选方法'),
      t('Mode 3 screens eligible graphs by size, density and degree variance. It decomposes a centered adjacency matrix, ranks vertices using bands of eigenvectors and tests pairwise edges before adding a vertex. This phase can use up the time allowance on its own.',
        '模式 3 先按规模、密度和度数方差判断是否启用谱筛选。它分解中心化的邻接矩阵，用若干特征向量给顶点排序，再逐对检查边。单次分解可能用完时间预算。')],
    ['USAGE.md',7,t('What the numbers measure','数字的含义'),
      t('Each mode runs in this browser. Color uses 150 ms and clique 180 ms of elapsed time at the original checkpoints. The release used CPU time, so outcomes can differ. Author shows one published result for this seed. A dash means there is no published run for that task on the selected graph. A reference is a benchmark target.',
        '每种模式都在浏览器内运行。着色与找团分别用 150 和 180 毫秒墙钟时间，按原程序的检查点停止。原实验用 CPU 时间，所以结果会有差异。作者一栏对应当前种子的原始记录，短横线表示作者未在这张图上运行此任务。参考值是基准目标。')],
    ['color.cpp',132,t('Which calls are visible?','显示哪些调用？'),
      t('The search runs again with the measured stopping decisions. The answer and counters must agree. The trace shows selected attempts in their original order, with an exact step slider. Long runs skip frames during automatic playback. By line steps through the source statements for one decision. Hover or tap to inspect a vertex. Displayed vertex and palette labels start at one. Source indices start at zero.',
        '记录停止检查点后再次运行，要求结果和计数器一致。展示按实际顺序选取的尝试，可用滑块查看每一步。自动播放长序列会跳帧，逐行模式查看一次决策中的关键语句。悬停或点按可查看顶点。图中顶点和颜色从 1 编号，源码从 0 编号。')]
  ];
}

export function editor({panel,signal,tr:t,pretty},files,jump,pause){
  const $=q=>panel.querySelector(q);
  const scroll=$('.scrollcode'),area=$('.listing'),guide=$('.rv-guide'),raw=$('.rv-raw'),choices=$('.rv-raw select');
  const tabs=[...panel.querySelectorAll('[data-version]')];
  const sources=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,v.split('\n')]));
  let mode='trace',rows=[],rawFile,rawRows=[],event=null,old=null;
  const trace=tracePanel(scroll,t,(line,i)=>jump(i),{signal,activeCall:true,
    note:t('Selected statements in this decision. Earlier restarts are omitted. The sidebar identifies the attempt and current vertex.',
      '列出本次决策的关键语句。此前重启已略去。左侧标出当前尝试与顶点。')});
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
        const b=tag(row,'button','statement');b.onclick=()=>jump(i);
        tag(b,'b','',r.n);
        const span=tag(b,'span','rv-statement'),label=tag(span,'small','',r.title);
        tag(label,'output');
        const code=tag(span,'code'),line=sources[r.file][r.n-1].trim();code.title=r.file+' · '+line;code.append(pretty(line));
      });
    }
    const at=event.pos,seq=packet.index*16+event.pos+1,ops=[],visited=[],values=[];
    packet.rows.forEach((r,i)=>{
      rows[i].classList.toggle('on',i===at);
      rows[i].querySelector('output').textContent=i<=at?r.value:'';
      if(i>at)return;
      visited[i]=seq;values[i]=r.value;
      ops.push({line:i,sourceLine:r.n,owner:r.owner,value:r.value});
    });
    trace.paint({trace:{seq,label:'#'+(packet.index+1)+' · '+event.file,visited,ops,complete:false},line:at,values},mode==='trace',rows,at);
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
  const resize=new ResizeObserver(()=>{if(mode==='trace'&&event)reveal(rows[event.pos])});
  resize.observe(scroll);signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return e=>{event=e;paint()};
}
