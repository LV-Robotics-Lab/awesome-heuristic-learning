import {rev,repo,score,cp} from './trace.js?v=rhl1';
import {square} from '../morue/board.js?v=mc1';

export const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const color=s=>escape(s).replace(/\b(?:fn|pub|impl|Some|None|true|false|const|mut|as|let|for|if|while|return|else|break|struct|self)\b|\b\d+(?:\.\d+)?\b|\b\w+(?=\()/g,
  word=>/^\d/.test(word)?`<u>${word}</u>`:/^(?:fn|pub|impl|Some|None|true|false|const|mut|as|let|for|if|while|return|else|break|struct|self)$/.test(word)?
    `<em>${word}</em>`:`<i>${word}</i>`);
const names=['Bishop pair','Passed pawns','Isolated pawns','Doubled pawns','Guarded pawns','Open file','Half-open file','Rook on 7th','Knight outpost','Pawn shield','Mobility','Tempo','King attack','Guarded passers','Linked passers','Rook behind passer','Pawn storm','Space','Pawn threats','Bishop color','King pressure','Safe queen moves'];
const cn=['双象','通路兵','孤兵','叠兵','受保护兵','开放列','半开放列','七线车','马前哨','兵盾','机动性','先手','王区攻势','受保护的通路兵','相连通路兵','车在兵后','兵潮','空间','兵的威胁','同色象兵','压王','后安全走法'];
function feature(t,i){
  const phase=i<6||(i>=12&&i<396)||(i>=780&&i<802)?t('MG','中'):t('EG','残');
  if(i>=780)return phase+' · '+t(names[(i-780)%22],cn[(i-780)%22]);
  const n=i<12?i%6:Math.floor(((i-12)%384)/64);
  const p=t('PNBRQK'[n],'兵马象车后王'[n]);
  return phase+' · '+p+(i<12?'':(' '+square((i-12)%64)));
}
const raw=file=>file==='bridge.rs'?
  'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/rust-hl-chess/bridge.rs':
  repo+'/blob/'+rev+'/'+file;
const url=(file,line)=>raw(file)+(line?'#L'+line:'');
const rect=(list,row,top=0)=>{
  const offset=row.getBoundingClientRect().top-list.getBoundingClientRect().top;
  if(offset<top||offset+row.offsetHeight>list.clientHeight-1)list.scrollTop+=offset-(list.clientHeight+top)*.4;
};
export async function readSources(signal){
  const r=await fetch(new URL('./source.gz?v=rhl1',import.meta.url),{signal});
  if(!r.ok)throw Error(r.status+' · source.gz');
  const bytes=new Uint8Array(await r.arrayBuffer()),data=new Blob([bytes]);
  return bytes[0]===31?new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).json():JSON.parse(await data.text());
}

export function inspector({el,t,source,pause,jump}){
  const tabs=['trace','guide','src','calls','weights'];
  const weights=JSON.parse(source['weights/learned_weights.json']).weights;
  const files=Object.fromEntries(Object.entries(source).map(([name,s])=>[name,s.split('\n')]));
  const select=el('file');
  for(const f of ['src/eval.rs','src/search.rs','src/position.rs','src/magic.rs','weights/learned_weights.json','bridge.rs','LICENSE'])
    select.add(new Option(f==='bridge.rs'?t('Viewer · bridge.rs','查看器 · bridge.rs'):f.replace(/^src\//,''),f));
  let events=[],current=0,tab='trace',lastFile='',previous=null,focus=null,all=false;
  const rows=el('traceBody');
  function original(follow){
    const op=events[current];
    if(follow)select.value=op.file;
    const f=select.value;
    if(lastFile!==f){
      el('source').innerHTML=files[f].map((line,i)=>`<span data-ln="${i+1}">${color(line)}</span>`).join('');
      el('srcBody').scrollTop=el('srcBody').scrollLeft=0;
      lastFile=f;
    }
    focus?.classList.remove('focus');
    focus=f===op.file?el('source').children[op.line-1]:null;
    el('raw').href=url(f,focus?op.line:0);
    if(focus){focus.classList.add('focus');rect(el('srcBody'),focus,52)}
  }
  function explain(){
    const op=events[current];
    const sections=[
      [op.name+' · '+op.out,op.why],
      [t('What changed after a loss?','输棋后改了什么？'),
        t('The author studied a lost Berlin endgame, then added rules for passed pawns, king distance and trades. Paired games with colors reversed tested the edits. The v5.0 iteration kept the earlier 824 classical coefficients.',
          '作者复盘一局柏林残局的失利，加入通路兵、王的距离和兑子规则，再用互换先后的配对对局测试修改。v5.0 沿用了此前的 824 个古典系数。')],
      [t('Try the same pawn with two kings','比较两种王位'),
        t('Switch between Active king and Distant king. Inspect the black pawn’s next square, c3, and watch the king-distance term change. Promotion race shows a 460 cp bonus when the opposing king cannot catch the pawn.',
          '切换“积极的王”和“远离的王”，比较黑兵前方 c3 格对应的距离项。选择“兵王赛跑”，可看到敌王追不上兵时的 460 厘兵奖励。')],
      [t('Score now or search ahead','静态分和搜索分'),
        t('The viewer calls the original evaluator on the current board and after each legal move. Select a move to inspect its temporary board. Weights shows each linear term. The endgame rules contribute additional signed points. All scores use White’s perspective.',
          '查看器用原估值函数检查当前局面及每种合法走法后的局面。选择候选着法查看试走棋盘。“权重”列出线性模型的每项，残局规则额外加减分。分数都以白方为正。')],
      [t('What the arrows show','怎样读箭头'),
        t('Orange arrows show real root returns from principal variation search. A cached move may be tried first (TT). Bounds marked ≤ or ≥ can rule out branches. The green arrow marks a depth winner. The search can play captures or extend a pawn advance beyond the selected depth.',
          '橙色箭头显示主变搜索实际返回的根节点候选。置换表（TT）中的走法可能先被尝试。≤ 或 ≥ 表示搜索界限。绿色箭头标出各深度优选。吃子搜索和兵推进延伸可能超过标称深度。')],
      [t('Local play','本地对局'),
        t('The WebAssembly worker runs one thread with NNUE, the experience prior, opening book and timers disabled. Each move starts a fresh search. The trace plays the recorded calls at reading speed. Pick a color and tap two squares to play against it.',
          'WebAssembly 单线程运行，关闭 NNUE、经验先验、开局库和计时。每步重新搜索。轨迹以便于阅读的速度展示真实调用。选择执子颜色，依次点击起点和终点即可对弈。')]
    ];
    el('guideBody').innerHTML=sections.map(([title,body],i)=>`<h${i?4:3}>${escape(title)}</h${i?4:3}><p>${escape(body)}</p>`).join('')+
      `<a href="${repo}/blob/${rev}/RESEARCH_LOG.md" target="_blank" rel="noopener">${t('Author’s research log','作者研究记录')} ↗</a>`;
    el('guideBody').scrollTop=0;
  }
  function terms(){
    const {post}=events[current],active=new Map(post.features);
    const items=weights.map((w,i)=>({w,i,x:active.get(i)||0})).filter(v=>all||v.x!==0);
    el('weightsBody').innerHTML=`<div class="rh-weight-head"><button type="button" data-toggle>${all?t('Active only','仅看生效项'):t('All 824','查看 824 项')}</button>
      <span>${post.features.length} ${t('active','项生效')} · Σ ${score(post.dot)}</span></div>
      <p>${t('Linear terms for this board. MG and EG are the two game phases. Black squares are mirrored vertically. The separate rule bonus is ','此局面的线性项。中和残表示中局和残局，黑方位置按上下镜像处理。另加规则分 ')}${score(post.hl)}.</p>
      <table class="rh-weights"><thead><tr><th>#</th><th>${t('Term','项目')}</th><th>x</th><th>w</th><th>cp</th></tr></thead><tbody>${
      items.map(({i,w,x})=>`<tr><td>${i}</td><td>${feature(t,i)}</td><td title="${x}">${+x.toFixed(3)}</td><td title="${w}">${+w.toFixed(3)}</td><td>${cp(x*w)}</td></tr>`).join('')}</tbody></table>`;
    el('weightsBody').querySelector('button').onclick=()=>{all=!all;terms()};
    el('weightsBody').scrollTop=0;
  }
  function calls(){
    const op=events[current],list=el('callsBody');
    list.innerHTML=`<h3>${op.stack.join(' → ')}</h3><p>${t('Selected calls from this turn, in execution order. Search counters include deeper nodes omitted here.',
       '本回合按执行顺序列出的关键调用。搜索计数含未展开的深层节点。')}</p>`+
      events.map(({stack,name,out},i)=>`<button type="button" data-jump="${i}" aria-current="${i===current}"><code>${i+1} · ${escape(stack.at(-1))}</code> ${escape(name)}<span>${escape(out)}</span></button>`).join('');
    rect(list,list.querySelector('[aria-current=true]'));
  }
  function set(key){
    if(key!=='trace')pause();
    tab=key;
    for(const k of tabs){
      el(k).setAttribute('aria-pressed',String(k===key));
      el(k+'Body').hidden=k!==key;
    }
    if(!events.length)return;
    if(tab==='src')original(true);
    else if(tab==='guide')explain();
    else if(tab==='calls')calls();
    else if(tab==='weights')terms();
    else rect(rows,rows.children[current]);
  }
  function bind(next){
    events=next;current=0;previous=null;
    rows.innerHTML=events.map(({line,file,name,out},i)=>`<button class="mc-row" type="button" data-jump="${i}" title="${file} · L${line}"><span>${line}</span>
      <div>${escape(name)}<b>${escape(out)}</b></div><code>${color(files[file][line-1].trim())}</code></button>`).join('');
    rows.scrollTop=0;
    set('trace');
  }
  function show(i){
    const op=events[i]; current=i;
    previous?.removeAttribute('aria-current');
    previous=rows.children[i];
    previous.setAttribute('aria-current','true');
    if(tab==='trace')rect(rows,previous);else set(tab);
    el('scope').textContent=op.d?'d'+op.d+' · '+op.nodes:op.file.split('/').pop();
    el('trail').textContent=op.stack.slice(-2).join(' › ');
    el('trail').title=op.stack.join(' → ');
    el('site').textContent=op.file.split('/').pop()+' · L'+op.line;
    el('result').textContent=op.out;
    el('why').textContent=op.why;
  }
  for(const k of tabs)el(k).onclick=()=>set(k===tab?'trace':k);
  for(const list of [rows,el('callsBody')])list.onclick=e=>{
    const b=e.target.closest('button[data-jump]');
    if(b){set('trace');jump(+b.dataset.jump)}
  };
  select.onchange=()=>original(false);
  el('reveal').onclick=()=>original(true);
  return {set,bind,show};
}
