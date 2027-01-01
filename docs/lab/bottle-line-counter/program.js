import {tracePanel} from '../trace-panel.js';
import {stops} from './counter.js';
export const origin='https://github.com/tsuyoshi-otake/bottle-line-counter/';
const source=origin+'blob/4781743f2be7cd49b927f7ad9b965cf567054e7e/firmware/heuristic/';

function guide(t){
  return [
    t('Read a 512 × 192 frame. Three consecutive planes hold red, green and blue. The cap scan examines columns 0–299.','读取 512 × 192 图像，依次存放红、绿、蓝三个通道。先在第 0–299 列找红色瓶盖。'),
    t('At ten heights per column, compare red with the brighter of green and blue. The threshold falls from 58 to 8 in the shadow. The trace counts columns with at least two red hits.','每列取十个高度，用红色减去绿、蓝通道中的较大值。阴影区阈值从 58 降到 8。下方计数表示至少两点命中的列数。'),
    t('On the right of the machine, bottles still have no caps. A second scan looks for their rims at 97 positions.','机器右侧是还没装盖的瓶子。第二次扫描在 97 个位置找瓶口。'),
    t('Each rule in R compares two green pixels and votes if their difference exceeds its threshold. Eleven of sixteen votes make a candidate. Open Rules to see all 48 integers.','R 中每组规则比较两个绿色像素，差值超过阈值就投一票。16 票中拿到 11 票即成为候选。点「规则」可看全部 48 个整数。'),
    t('With both scans complete, the tracker receives the elapsed time in milliseconds. It can retain a missing bottle for up to a second.','两侧扫描完毕，跟踪器收到毫秒时间。瓶子消失不超过一秒仍可能恢复原编号。'),
    t('Join nearby red columns. The machine partly hides some caps, so a small cluster can still count near the left edge.','合并靠近的红色列。机器遮挡了部分瓶盖，靠近左边缘时也允许较小的红色区域。'),
    t('Keep local maxima along the belt. A tie goes to the leftmost neck.','沿传送带保留局部最高票。票数相同就取更靠左的瓶口。'),
    t('Build the box using the conveyor perspective. q ranks detections on this camera. The integer score is uncalibrated.','按传送带的透视关系画框。q 是当前相机下的检测排序分数，未标定成概率。'),
    t('No recent track matches the detection. Assign the next ID and clear its crossing state.','没有近期轨迹匹配这个框。分配新编号并清空过线状态。'),
    t('Smooth the motion by averaging the old velocity and the displacement since the preceding detection.','把上次速度和这次位移取平均，估计瓶子下一步的位置。'),
    t('The bottle moved from right to left across x = 652.8 in the original frame. Interpolate between detections to estimate the crossing time.','瓶子从右往左穿过原画面的 x = 652.8 像素。在两次检测间插值，估算过线时刻。'),
    t('The bottle must start to the right of x = 661.5. Starting on the counting line never suffices.','瓶子先要出现在 x = 661.5 像素右侧。初次检测就在计数线上的瓶子不能直接计数。'),
    t('Confirm only after x reaches 644.1 or less, with crossing height between 270 and 972 pixels. Count each ID once.','等瓶子中心到达 x = 644.1 或更左，并核对过线高度在 270 至 972 像素之间。每个编号只加一次。'),
    t('Attach the ID and its counted flag to the box. Coordinates in C use tenths of an original pixel.','把编号和是否计数写回检测框。C 中的坐标以原图像素的十分之一为单位。')
  ];
}

export function program({panel,t,signal,pretty,files,pause,pick}){
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const tabs=all('[data-bc-view]'),scroll=$('.bc-code'),menu=$('.bc-files');
  const details=guide(t),host=files['host.c'].split('\n')[11].trim().split(';');
  const core=files['core.c'].split('\n');
  let mode='trace',pinned=-1,last=null;
  const listing=stops.map(([n,half],i)=>{
    const file=n===9||n===56?'host.c':'core.c';
    const line=file==='host.c'?12:n;
    const code=file==='host.c'?host[half??2]+';':core[n-1].trim();
    const div=document.createElement('div'),b=document.createElement('button');
    b.className='statement';b.type='button';
    b.title=file+' · L'+line;
    b.innerHTML='<b>'+line+'</b><code></code>';
    b.lastChild.append(pretty(code));
    b.onclick=()=>{
      pause();
      const index=last?.ops.findLastIndex(op=>op.line===i)??-1;
      if(index>=0)pick(index);
      pinned=i;paint(last);
    };
    div.append(b);$('.listing').append(div);
    const entry=document.createElement('section');
    entry.innerHTML='<code></code><p></p>';
    entry.firstChild.append(pretty(code));entry.lastChild.textContent=details[i];
    $('.bc-guide').append(entry);
    return div;
  });
  const calls=tracePanel($('.bc-body'),t,(line,i)=>{
    pause();pick(i);pinned=line;paint(last);
  },{signal,note:t('One input frame. Select an operation to inspect its boxes. Repeated pixel tests are grouped by scan.','此帧的实际调用。点选一步查看当时的检测框。重复的像素比较按扫描分组。')});
  const desc=$('.bc-lead');
  desc.textContent=t('A conveyor carries bottles right to left. One program finds uncapped necks, follows each bottle through the machine and counts the red caps as they cross the yellow line. The 16 rules came from 116 boxes in 29 frames.','瓶子沿传送带从右向左移动。程序先认出空瓶口，跟着瓶子穿过机器，等红盖瓶经过黄线后计数。16 组规则从 29 帧的 116 个标注框中选出。');
  for(const file of Object.keys(files))menu.add(new Option(file,file));
  function original(){
    const file=menu.value;
    $('.bc-source pre').textContent=files[file];
    $('.bc-source a').href=source+file;
  }
  original();
  function view(next){
    if(next!=='trace'){pause();calls.close()}
    mode=next;
    for(const tab of tabs){
      const id=tab.dataset.bcView;
      tab.setAttribute('aria-pressed',String(id===next));
      $('.bc-'+id).hidden=id!==next;
    }
    paint(last);
  }
  tabs.forEach(tab=>tab.onclick=()=>view(tab.dataset.bcView));
  $('.bc-rules').onclick=()=>{menu.value='rules.h';original();view('source')};
  function paint(state){
    last=state;
    if(!state)return;
    const {ops,k,at}=state;
    const seq=k+1,line=ops[at].line,visited=[],values=[];
    const live=ops.slice(0,at+1);
    for(const op of live){visited[op.line]=seq;values[op.line]=op.value}
    const current=pinned>=0?pinned:line;
    for(const [i,el] of listing.entries()){
      el.classList.toggle('on',i===line);
      el.classList.toggle('picked',pinned===i&&i!==line);
    }
    calls.paint({line,values,trace:{seq,label:t('Frame ','第 ')+seq+t('',' 帧'),ops:live,visited,complete:at===ops.length-1}},
      mode==='trace',listing,pinned);
    const selected=listing[current].firstChild;
    const detail=$('.bc-detail');
    detail.hidden=mode!=='trace'||pinned<0;
    detail.textContent=pinned>=0?details[current]:'';
    $('.bc-src').textContent=mode==='source'?menu.value:selected.title;
    $('.bc-amount').textContent=mode==='source'?new TextEncoder().encode(files[menu.value]).length+' B':
      values[current]??t('Not reached','尚未执行');
    if(mode==='trace'&&!calls.expanded){
      const node=listing[current];
      const y=node.offsetTop;
      if(y<scroll.scrollTop||y+node.offsetHeight>scroll.scrollTop+scroll.clientHeight)
        scroll.scrollTop=y-.25*scroll.clientHeight;
    }
  }
  const resize=new ResizeObserver(()=>{
    if(!last||mode!=='trace'||calls.expanded)return;
    const row=listing[pinned>=0?pinned:last.ops[last.at].line];
    const y=row.offsetTop;
    if(y<scroll.scrollTop||y+row.offsetHeight>scroll.scrollTop+scroll.clientHeight)
      scroll.scrollTop=y-.25*scroll.clientHeight;
  });
  resize.observe(scroll);
  resize.observe(scroll.querySelector('.listing'));
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  menu.onchange=()=>{original();paint(last)};
  return {paint,trace(){pinned=-1;if(mode!=='trace')view('trace')},get mode(){return mode},get expanded(){return calls.expanded}};
}
