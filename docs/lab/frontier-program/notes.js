import {tag} from '../program-view/view.js';
import {fmt,mean,vars,why} from './events.js';

export const keys=['first','blind','feedback','starter'];
export const titles=t=>({
  first:t('Draft 1','初稿'),blind:t('No feedback','无反馈二稿'),feedback:t('With feedback','有反馈二稿'),
  starter:t('Starter','起始程序'),off:t('No overlay','关闭对照')
});
export const short=t=>({
  first:t('Draft 1','初稿'),blind:t('No feedback','无反馈'),feedback:t('Feedback','有反馈'),
  starter:t('Starter','起始程序'),off:t('No overlay','关闭对照')
});
export const model=p=>p.model.startsWith('Qwen')?'Qwen3':'Phi-4';
export const drafts=(p,data)=>({
  first:p.blind.first,blind:p.blind.second,feedback:p.feedback.second,starter:data.starter
});

function winner(t,run){
  if(run.selected===null)return t('R2 · invalid','二稿 · 未通过');
  return run.selected===1?t('Draft 1','初稿'):t('Draft 2','二稿');
}
function addRow(body,kind,cells,classes=''){
  const tr=tag(body,'tr',classes);
  for(const text of cells)tag(tr,kind,'',text);
}

export function summary(t,v,p,r){
  if(v==='starter')return t('The prompt included this rule, without its score.','提示词提供了这条规则，没有提供它的分数。');
  if(v==='first')return t('Both versions started with this exact draft.','两组从这份完全相同的初稿开始。');
  const run=p[v],result=r[run.first].public;
  const note=v==='blind'?t('Feedback hidden','未显示初评'):result.error?
    t('Error shown','已显示初评报错'):t('Score shown ','已显示初评 ')+mean(result.reward);
  return note+' · '+t('Submitted ','提交了')+winner(t,run);
}

export function comparison(el,t,v,p,data){
  const hashes=drafts(p,data),r=data.reference;
  el.replaceChildren();
  tag(el,'h4','',p.model+' · '+p.seed+t(' generation seed',' 生成种子'));
  tag(el,'p','',t('Both runs saw the task, starter and their identical first answer. Only the second prompt in the shown arm included the public check. The grader kept the higher public reward, keeping the first on a tie. If both drafts were invalid, it submitted the last file.',
    '两组都看到任务、起始程序和完全相同的初稿。只有反馈可见组在第二轮提示里看到了公开评测结果。评测器提交公开分更高的版本，同分保留初稿。两稿均无效则提交二稿。'));
  const table=tag(el,'table');
  addRow(tag(table,'thead'),'th',['',t('Public · 12','公开 · 12'),t('Held · 60','留出 · 60'),t('Fresh · 300','迁移 · 300')]);
  const body=tag(table,'tbody');
  for(const k of keys){
    const x=r[hashes[k]];
    addRow(body,'td',[titles(t)[k],
      x.public.error?t('Invalid','未通过'):mean(x.public.reward),
      mean(x.held),mean(x.panels.reduce((a,b)=>a+b,0)/5)],k===v?'ft-current':'');
  }
  tag(el,'p','ft-fine',t('Each number averages per-map rewards. Invalid files score zero and fly no maps. Only the public panel guides selection.',
    '表中为平均奖励。未通过校验的文件得分为零，没有进入仿真。只用公开集的得分选择提交版本。'));
  for(const arm of ['blind','feedback']){
    const x=p[arm];
    const row=tag(el,'div','ft-select-result');
    tag(row,'span','',short(t)[arm]);
    tag(row,'strong','',winner(t,x));
    tag(row,'output','',mean(r[x.submitted].held));
  }
  tag(el,'p','',studyNote(t,p));
  tag(el,'h4','',t('Original revision prompts','原始修订提示'));
  for(const arm of (v==='feedback'?['feedback','blind']:['blind','feedback'])){
    const detail=tag(el,'details');
    tag(detail,'summary','',titles(t)[arm]+' · '+p[arm].seed);
    tag(detail,'pre','',p[arm].message);
    tag(detail,'small','',t('Trial ','试验 ')+p[arm].trial+'\nSHA-256 '+p[arm].digest);
    detail.open=arm===v;
  }
  tag(el,'p','ft-fine',t('The two programs were generated in the published trial. The browser reruns their evaluation. Same model, seed and first draft within each pair. Different map seeds select buildings.',
    '原作实验生成了这两份程序，浏览器重新执行评测。每组配对使用相同模型、生成种子和初稿。切换地图种子可以更换建筑。'));
}

function studyNote(t,p){
  if(p.index===19)return t(
    'The first draft used a comparison in a product. The hidden revision passed. The shown revision introduced an if statement that the validator rejected. Across all three tasks, only this pair changed the submitted held-out reward.',
    '初稿把比较结果当作乘数。无反馈二稿通过了校验，有反馈二稿引入的独立 if 语句被拒。三项任务共 24 组配对中，只有这一组最终提交的留出得分发生了变化。');
  if(p.index===18||p.index===23)return p.index===18?t(
    'The hidden revision earned more on the held-out set, but its public score fell. Both arms therefore submitted draft 1. Try Rooms 7300 with draft 1 as the overlay.',
    '无反馈二稿在留出集上分数更高，公开集分数却下降了。两组因此都提交了初稿。可以在房间 7300 上叠加初稿路线。'):t(
    'The shown revision improved its held-out reward. Its public score fell, so both arms submitted draft 1. Try Halls 7307 with draft 1 as the overlay.',
    '有反馈二稿的留出分更高，公开集分数却下降了。两组都提交了初稿。可以在走廊 7307 上叠加初稿路线。');
  if(p.index===20)return t(
    'All three drafts were rejected. Both revisions used a number larger than the grammar allows. The starter remains available for this map.',
    '初稿和两版二稿均未通过。两份二稿的常数都超过了允许范围。可切换到起始程序查看地图。');
  if(p.index===17)return t(
    'Both second drafts were identical. An if statement stopped both at validation, so both runs submitted draft 1.',
    '两份二稿完全相同，都因独立 if 语句未通过校验。两组最后都提交了初稿。');
  return t('Neither second draft improved its public score. The grader submitted the shared first draft in both arms.',
    '两份二稿的公开分都没有提高，评测器在两组都提交了相同的初稿。');
}

const explain=t=>[
  t('Length of the known shortest path, in grid steps.','已知最短路径的格数。'),
  t('Straight-line distance between the current cell and target.','当前位置到目标的直线距离。'),
  t('Number of frontier cells connected to this target, including diagonals.','与目标相连的边界格数量，包括斜向连接。'),
  t('Unseen interior cells within four cells of the target.','目标半径四格内尚未观测的室内网格数。'),
  t('unknown divided by route.','用 unknown 除以 route。'),
  t('One if the first step changes heading, zero otherwise.','第一步改变原方向时为 1，其余为 0。'),
  t('Unused moves out of 115, counting the next step.','115 步预算里剩余的步数，包括下一步。'),
  t('Path cells the vehicle has already passed through.','候选路径中已经走过的格数。'),
  t('Unseen cells on rays from the target, stopping at observed walls. Hidden walls may block them.','从目标发出的射线在已知墙体前能照到的未知网格数，未发现的墙仍可能挡住视线。')
];

export function explainProgram(el,t,p,v,run,raw){
  el.replaceChildren();
  const section=(title,note,file,line)=>{
    const sec=tag(el,'section');
    tag(sec,'h4','',title);tag(sec,'p','',note);
    if(file)tag(sec,'button','',file+' · L'+line).onclick=()=>raw(file,line);
    return sec;
  };
  if(run.error){
    section(t('Why the validator stopped','为什么校验停下了'),why(run.error,t),
      'program.py',run.error.frames.at(-1)[1]);
  }
  section(t('Where should the drone go next?','无人机接下来去哪里探索？'),
    t('The target is a cell beside unknown space. Each program ranks targets from observations, then the planner follows the highest-ranked path. Larger scores win. Equal scores keep the first candidate.',
      '目标是紧邻未知区域的网格。程序利用观测为各个目标打分。规划器沿着得分最高的路线前进。同分优先保留较早的候选。'),
    'program.py',144);
  if(p.index===19&&v==='blind')section(t('A bonus that acts as a cost','加分项为什么反而会扣分'),
    t('With more than 20 moves left, this program adds bonus to final and returns its negative. More gain can therefore make a target less attractive. At 20 moves or less only route and revisited matter.',
      '还剩超过 20 步时，程序把 bonus 加进 final，最后返回负数。因此 gain 越大，目标反而可能越不受青睐。还剩 20 步及以下时只看 route 和 revisited。'),'score.py',7);
  if(v==='starter')section(t('The starter','起始程序'),
    t('Choose a shortest path until fewer than 20 moves remain. Then charge two extra steps for every cell already visited on the proposed path.',
      '剩余步数不少于 20 时优先走最短路径。少于 20 步时，每个已经经过的格子额外计两步代价。'),'score.py',3);
  const block=section(t('Nine inputs per candidate','每个候选的九个输入'),
    t('The values below follow the selected path. A program can ignore any input.','下表跟随当前候选路线。程序可以忽略其中的任意输入。'));
  const list=tag(block,'dl','ft-vars');
  const definitions=explain(t);
  const fields=vars.map((k,i)=>{
    const dt=tag(list,'dt','',k);
    const val=tag(dt,'output','');
    tag(list,'dd','',definitions[i]);
    return val;
  });
  section(t('Read the map','怎么看地图'),
    t('The orange trail records visited cells. Light tiles are observed free space. Mint marks new observations. Map reveals dim walls to the viewer only. Sensor hides unexplored tiles. A dashed blue trail is an independent run on the same map, synchronized by move number.',
      '橙色轨迹标记已走过的网格。浅色地面表示已观测的空地，淡绿色是刚发现的区域。全图模式仅向观看者展示暗色未知墙体，感知模式隐藏未探索区域。蓝色虚线是相同地图下独立运行的对照程序，按步数同步。'),'arena.py',75);
  section(t('How the planner moves','路径规划'),
    t('A radius-four scan stops at walls. Breadth-first search finds paths through observed free cells. Each cluster offers its nearest member. The planner commits to the entire path, scanning each step. It stops when its budget runs out or the map is covered.',
      '半径四格的扫描射线遇墙停止。广度优先搜索只沿着已知空地寻找路径，每簇边界格中最近的一个成为目标。选定路线后规划器沿路逐步扫描，到达目标再重选。步数用尽或全部覆盖时结束。'),'arena.py',85);
  section(t('What counts','如何计分'),
    t('Coverage counts observed free cells in the connected region. Reward combines 70% final coverage and 30% average coverage after each of the 115 moves. If a run ends early, the last value fills the remaining steps.',
      '覆盖率是可达区域中已观测的空地比例。奖励的 70% 来自最终覆盖率，30% 来自 115 次移动后各时刻覆盖率的均值。若提前结束，则将最后一次覆盖率延续到预算用完。'),'program.py',187);
  section(t('What changed between drafts','两稿有何不同'),studyNote(t,p));
  section(t('What runs here','运行范围'),t(
    'The worker runs the original arithmetic parser, planner and grid simulator. The model drafts come from the published trials. The quadcopter marks a grid position. The simulation has no thrust, altitude or attitude dynamics.',
    '浏览器工作线程运行原作的算术解析器、路径规划器和网格仿真器。模型草稿来自公开试验。四旋翼标记网格中的位置，仿真中没有推力、高度或姿态动力学。'),'observe.py',53);
  return input=>fields.forEach((val,i)=>{val.textContent=input?fmt(input[i]):'—'});
}
