import {settings,valid,first,extra,site,baseline,label} from './options.js';

const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const f=(v,d=3)=>v==null?'—':v.toFixed(d);
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const recorded=new Map();
const trialReason=(why,t)=>({
  ok:t('short test passed','短试算通过'),drop:t('height below 100 mm','笔心低于 100 毫米'),
  spin:t('rotation too small','旋转不足'),y:t('y out of range','y 越界'),
  x:t('x out of range','x 越界'),z:t('height at most 113 mm','终高不超过 113 毫米')
})[why]||'—';
function result(score,t){
  if(!score)return '—';
  if(score.passed)return '✓ '+f(score.turns,2)+t(' turns',' 圈');
  if(score.floor)return '× '+f(score.floor*.005)+' s';
  return '× '+(score.reason==='turns'?f(score.turns,2)+t(' turns',' 圈'):
    score.reason==='no-contact'?t('no contact','未接触'):t('warning','异常'));
}

export function rehearsalControls(search,t,svg){
  const grip=search.get('grip');
  if(!/^rehearse(-base)?$/.test(grip))return null;
  const cfg=settings(grip),menu='rehearse',active=cfg.plan;
  if(!document.querySelector('link[data-rehearsal]')){
    const link=document.createElement('link');
    link.rel='stylesheet';link.dataset.rehearsal='';link.href=new URL('./styles.css',import.meta.url);
    document.head.append(link);
  }
  const value=Number(search.get('seed')),seed=valid(value)?value:first;
  const examples=[first,845241,845231,845321,845286,179207,179299];
  const option=(s,title)=>'<option value="'+s+'"'+(seed===s?' selected':'')+'>'+s+(title?' · '+title:'')+'</option>';
  const group=(name,content)=>'<optgroup label="'+name+'">'+content+'</optgroup>';
  const head='<label class="seed pr-seed"><span>'+t('Seed','种子')+'</span><select aria-label="'+t('Paired release','同一开局')+'">'+
    group(t('Examples','代表开局'),examples.map((x,i)=>option(x,[
      t('Seven tests','七次试算'),t('Rescue','挽回'),t('7/7 · Late drop','7/7 · 晚掉笔'),
      t('Long search','多次试算'),t('Scaled angles','角度缩放'),t('Extra set','追加组'),t('7/7 · ×0.78 · Drop','7/7 · ×0.78 · 落地')][i])).join(''))+
    group(t('Other public releases','其余公开组开局'),repeat(128,i=>examples.includes(i+first)?'':option(i+first)))+
    group(t('Other additional releases','其余追加组开局'),repeat(256,i=>examples.includes(i+extra)?'':option(i+extra)))+
    '</select>'+svg('down')+'</label>'+
    '<div class="start-method pr-method" role="group" aria-label="'+t('Paired programs','同一开局换程序')+'">'+
      '<button type="button" data-pr="base" aria-pressed="'+!active+'" title="Jiayi Weng · 365b.py">365 B</button>'+
      '<button type="button" data-pr="plan" aria-pressed="'+active+'" title="ArtificialZeng · rehearse.py">'+t('Rehearse','试算选招')+'</button></div>';
  const jump='<button class="load-decision pr-jump" title="'+(active?t('Recompute from release and pause at the selected output','从开局重新计算，停在选定的输出'):
    t('Recompute to first hand contact','重新计算到首次触手'))+'">'+svg('step')+'<span>'+
    (active?t('See choice','查看选招'):t('First touch','首次接触'))+'</span></button>'+
    '<aside class="pr-current" hidden><span></span><div>'+repeat(7,()=>'<i></i>')+'</div></aside>';
  let parts,scroller,current;
  function originals(raw,scroll,task){
    const code=document.createElement('span');code.className='pr-raw';
    parts=task.raw.split('\n').map((line,i)=>{
      if(i)code.append('\n');
      const el=document.createElement('span');el.textContent=line;el.dataset.ln=i+1;
      code.append(el);return el;
    });
    raw.firstChild.replaceWith(code);
    scroller=scroll;current=null;
    if(active){
      const link=document.createElement('a');
      link.href=baseline;link.target='_blank';link.rel='noopener noreferrer';
      link.textContent='365b.py ↗';raw.append(document.createElement('br'),link);
    }
  }
  function mount(q,change,checkpoint){
    const url=new URL(location.href);
    url.searchParams.set('seed',String(seed));url.searchParams.delete('phase');
    if(url.href!==location.href)history.replaceState(null,'',url);
    const selector=q('.pr-seed select'),variant=q('.pen-grip select');
    const jump=q('.pr-jump'),badge=q('.pr-current'),dots=[...badge.querySelectorAll('i')];
    const stage=q('.stage');
    set(q('.stage-head strong'),active?'PenRehearsal':'Jiayi Weng');
    set(q('.program-size'),active?'3,189 B + 365 B':'365 B');
    q('.original-link').href=cfg.source;
    const evidence=q('.phase-link');
    evidence.href=site+'report.json';evidence.rel='noopener noreferrer';evidence.target='_blank';
    set(evidence,t('Published pairs ↗','原作对照 ↗'));
    const note=q('.blurb');
    set(note,active?
      t('One noisy reading. The trial hand tests guessed poses, then the scored hand runs for 60 s without another look. Try 845241 and 845231 with both programs.',
        '只读一次带噪观测。先用另一副手试算可能的开局，选好动作后正式执行 60 秒，不再观测。可切换两套程序对照 845241 和 845231。'):
      t('Jiayi Weng’s original loop starts from one noisy measurement. Switch to Rehearse on the same drop to test whether a short forecast helps.',
        '翁家翌的原程序按一次带噪观测决定起拍。切到试算选招可在同一开局检验短试算是否有帮助。'));
    const pair=document.createElement('output');
    pair.className='pr-pair';note.after(pair);
    const showPair=()=>{
      const r=recorded.get(seed);
      pair.hidden=!r;
      if(r)set(pair,t('This page','本页实测')+' · '+seed+'   365 B '+result(r.base,t)+'   '+t('Rehearse ','试算 ')+result(r.plan,t));
    };
    showPair();
    q('[data-pr="base"]').onclick=()=>{if(active)change('rehearse-base',null,selector.value)};
    q('[data-pr="plan"]').onclick=()=>{if(!active)change(menu,null,selector.value)};
    selector.onchange=()=>change(grip,null,selector.value);
    variant.value=menu;
    variant.onchange=()=>change(variant.value);
    jump.onclick=checkpoint;
    return ({rehearsal:r})=>{
      if(!r)return;
      stage.dataset.prState=r.preview?'forecast':r.stage;
      stage.dataset.prOp=r.key||'ready';stage.dataset.prSeed=r.seed;
      stage.dataset.prSteps=r.substep;stage.dataset.prCount=r.count;
      stage.dataset.prChoice=r.choice??'';
      const reached=active?r.choice!=null:!!r.touched;
      jump.classList.toggle('chosen',reached);
      set(jump.querySelector('span'),active?
        (reached?'#'+r.choice+' · '+label(r.choice,t):t('See choice','查看选招')):
        r.touched?f(r.touched*.005)+' s':t('First touch','首次接触'));
      badge.hidden=!active||r.candidate==null;
      if(!badge.hidden){
        const idx=r.preview?r.candidate:r.choice??r.best?.[0]??r.candidate;
        const group=r.matrix[idx];
        const caption=r.preview?t('Forecast ','试算 ')+(r.tests.length+(r.test?0:1)):
          r.choice!=null?t('Scoring · ','计分 · ')+r.count+t(' tests',' 次试算'):t('Selecting','选招中');
        set(badge.firstChild,caption);
        badge.dataset.mode=r.preview?'trial':'official';
        dots.forEach((d,i)=>{
          const key=group[i]?'done '+(group[i]==='ok'?'ok':'miss'):
            r.preview&&i===r.case?'running':'';
          if(d.className!==key)d.className=key;
        });
      }
      if(r.score){
        const seen=recorded.get(r.seed)||{};
        seen[active?'plan':'base']=r.score;
        recorded.set(r.seed,seen);showPair();
      }
      if(parts&&!q('.compact').hidden){
        const next=parts[r.line-1]||null;
        if(next!==current){
          current?.classList.remove('pr-hot');current=next;
          if(next){
            current.classList.add('pr-hot');
            const line=next.getBoundingClientRect(),box=scroller.getBoundingClientRect();
            if(line.top<box.top||line.bottom>box.bottom)scroller.scrollTop+=line.top-box.top-15;
          }
        }
        set(q('.watch output'),r.line?'Python · L'+r.line:t('Evaluator','评测器'));
      }
    };
  }
  function inspect(task,intro,annotate){
    // First worker frame, before the policy can run. Read-only diagnostics in the view.
    const initial=task.rehearsal?.position?.slice();
    const block=document.createElement('section');
    block.className='pr-guide';
    const row=i=>'<tr data-id="'+i+'"><th scope="row">#'+i+' '+label(i,t)+'</th>'+
      repeat(7,j=>'<td><button type="button" disabled data-cell="'+(7*i+j)+'">·</button></td>')+'</tr>';
    block.innerHTML='<b>'+t('One sensor reading','唯一一次传感器观测')+'</b><samp class="pr-eye"></samp>'+
      '<details class="pr-truth"><summary>'+t('Evaluator only · original center','仅评测器持有 · 真实初始笔心')+
        '</summary><samp></samp><p>'+t('These coordinates come from the first displayed frame. The program receives only the six noisy numbers above.',
        '这里从首帧读取真实坐标。控制程序的输入只有上方六个带噪数。')+'</p></details>'+
      (active?'<b>'+t('Forecasts by candidate','各候选的试算')+'</b>'+
        '<table class="pr-matrix"><thead><tr><th scope="col">'+t('Guess','假设')+'</th>'+
        repeat(7,j=>'<th scope="col">'+(j+1)+'</th>')+'</tr></thead><tbody>'+repeat(11,row)+'</tbody></table>'+
        '<p class="pr-legend">'+t('✓ Pass · × Miss · · Untested. Select a completed cell to inspect the simulated test.',
          '✓ 通过　× 失败　· 未试算。点选已经执行的格子可查看该次结果。')+'</p>'+
        '<samp class="pr-case"></samp>':'')+
      '<label>'+t('Joint','关节')+' <select>'+repeat(22,j=>'<option value="'+j+'">q['+j+']</option>')+'</select> <output></output></label>'+
      '<div class="pr-bars">'+repeat(8,()=>'<span></span>')+'</div><samp class="pr-joint"></samp>'+
      '<details><summary>'+t('All 176 decoded integers','全部 176 个解码整数')+'</summary>'+
      '<p>'+t('Rows index joints and columns index poses. Multiply by 0.014 for radians before a possible opening scale.',
        '行是关节编号，列是手势编号。乘 0.014 得弧度，部分候选另对起手段缩放。')+'</p>'+
      '<table class="pr-weights"><thead><tr><th>q</th>'+repeat(8,i=>'<th>'+(i+1)+'</th>')+'</tr></thead><tbody>'+
      repeat(22,j=>'<tr><th>'+j+'</th>'+repeat(8,p=>'<td title="ord = '+task.packed.charCodeAt(8*j+p)+'">'+task.weights[8*j+p]+'</td>')+'</tr>')+
      '</tbody></table></details>'+
      '<details><summary>365b.py · 365 B ↗</summary><pre></pre></details>'+
      '<small>MuJoCo 3.15.0 · Python '+task.guide.version+'</small>';
    block.querySelector('pre').textContent=task.guide.loop;
    intro.append(block);
    const el=s=>block.querySelector(s);
    const select=el('select'),strip=[...block.querySelectorAll('.pr-bars span')];
    const cells=[...block.querySelectorAll('[data-cell]')],rows=[...block.querySelectorAll('.pr-matrix tbody tr')];
    let state,focus=null,lastCount=-1;
    function render(){
      if(!state)return;
      const r=state.rehearsal,j=Number(select.value);
      if(!r)return;
      const eye=state.observation;
      const vector=(a,n=4)=>a?a.map(x=>f(x,n)).join(' '):'—';
      set(el('.pr-eye'),(eye?'e[0:3]  '+vector(eye.slice(0,3))+'\ne[3:6]  '+vector(eye.slice(3)):'—')+
        (r.center?'\n'+t('Estimated xyz ','估算 xyz ')+vector(r.center.map(x=>x*1000),1)+' mm':'')+
        (r.phase!=null?'\n'+t('Original start ','原始起拍 ')+r.phase+' / 48':''));
      set(el('.pr-truth samp'),t('Initial xyz ','真实 xyz ')+vector(initial?.map(x=>1000*x),1)+' mm'+
        (initial&&r.center?'\n'+t('Estimate − actual ','估计 − 真实 ')+vector(r.center.map((x,i)=>1000*(x-initial[i])),1)+' mm':''));
      if(active){
        if(r.count<lastCount||!r.count&&!r.tests.length)focus=null;
        lastCount=r.count;
        let pos=0;
        rows.forEach((tr,i)=>{
          tr.classList.toggle('pr-selected',i===(r.choice??r.best?.[0]));
          for(let j=0;j<7;j++){
            const b=cells[7*i+j],why=r.matrix[i][j];
            const running=r.preview&&i===r.candidate&&j===r.case&&!why;
            const word=why?trialReason(why,t):running?t('running','运行中'):t('untested','未试算');
            const title='#'+i+' / '+(j+1)+' · '+word;
            if(title!==b.title){
              b.title=title;b.setAttribute('aria-label',title);
              b.disabled=!why;b.className=why?why==='ok'?'pass':'fail':running?'current':'';
              set(b,why?why==='ok'?'✓':'×':running?'○':'·');
            }
            if(why){
              b.dataset.pos=pos++;
              b.classList.toggle('picked',focus===7*i+j);
            }
          }
        });
        const index=focus==null?r.tests.length-1:Number(cells[focus].dataset.pos);
        const record=r.tests[index];
        const picked=focus==null?cells.find(b=>!b.disabled&&Number(b.dataset.pos)===index):cells[focus];
        const guess=picked&&r.cases?.[Number(picked.dataset.cell)%7];
        set(el('.pr-case'),!record?t('Waiting for a test.','尚未完成试算。'):
          picked.title+' · '+f(record[1]*.02,2)+' s\n'+
          t('Guess xyz ','假设 xyz ')+vector(guess.slice(0,3).map(x=>1000*x),1)+' mm\n'+
          t('Yaw / pitch ','偏航 / 俯仰 ')+vector(guess.slice(3))+' rad\n'+
          t('End xyz ','结束 xyz ')+vector(record.slice(3).map(x=>1000*x),1)+' mm\n'+
          t('Spin sum ','旋转累加 ')+f(record[2],5));
      }
      set(el('output'),r.pose==null?'—':t('Pose ','手势 ')+(r.pose+1));
      strip.forEach((span,p)=>{
        const k=8*j+p;set(span,f(.014*task.weights[k]));
        span.title='ord = '+task.packed.charCodeAt(k)+' → '+task.weights[k]+' × 0.014 rad';
        span.classList.toggle('chosen',r.pose===p);
      });
      set(el('.pr-joint'),t('Target ','目标 ')+f(r.row?.[j],4)+' · '+t('Actual ','实测 ')+f(r.actual?.[j],4)+' rad');
    }
    select.onchange=render;
    for(const b of cells)b.onclick=()=>{const i=Number(b.dataset.cell);focus=focus===i?null:i;render()};
    return (next,all,...args)=>{
      annotate(next,all,...args);state=next;
      if(all)render();
    };
  }
  return {grip,menu,head,jump,originals,mount,inspect};
}
