import {comparison} from './graphics.js';
import {xy,pct} from '../pixel/timeline.js';

const equal=(a,b)=>a?.length===b?.length&&a.every((v,i)=>v===b[i]);

export function experiment(q,t){
  const bench=q('.pg'),button=q('.pg-try'),board=q('.pcp-board');
  const drawing=document.createElement('canvas');
  drawing.width=drawing.height=1024;
  drawing.className='pg-comparison';
  drawing.hidden=true;
  drawing.tabIndex=0;
  drawing.setAttribute('aria-label',t('Pick a target. Use arrow keys to move and Enter to try.','点选试推目标，或方向键移动、回车确认。'));
  board.append(drawing);
  const box=document.createElement('aside');
  box.className='pg-outcomes';
  box.hidden=true;
  box.innerHTML='<small></small><output role="status"></output><div></div>';
  const status=box.querySelector('output'),result=box.querySelector('div');
  const normal=q('.pcp-lab aside');
  normal.after(box);
  const meter=q('.measure>span:first-child small');
  let controls,held=null,seq=0,requested=null,busy=false;
  function off(){
    if(!held)return;
    ++seq;held=null;busy=false;
    drawing.hidden=box.hidden=true;
    normal.hidden=false;
    bench.classList.remove('pg-trying');
    meter.textContent=t('Overlap','覆盖率');
    button.textContent=t('Try a push','试推一步');
    button.setAttribute('aria-pressed','false');
  }
  function start(){
    if(held){off();return}
    controls.stop();
    held=controls.current();
    if(!held||held.end){off();return}
    const index=held.issued;
    normal.hidden=true;
    drawing.hidden=box.hidden=false;
    bench.classList.add('pg-trying');
    meter.textContent=t('Run overlap','正式局');
    delete box.dataset.verified;
    button.textContent=t('Back to run','回到验收');
    button.setAttribute('aria-pressed','true');
    box.querySelector('small').textContent=t('Unscored','不计分')+' · #'+(index+1);
    status.textContent=t('Click a target on the board. Compare one 0.1 s move and the next decision. The run stays paused.',
      '点选场内目标，对照 0.1 秒的动作和下一条指令。原局保持暂停。');
    result.replaceChildren();
    requested=held.physical.slice(0,2);
    comparison(drawing,held,null,null);
    drawing.focus({preventScroll:true});
  }
  function run(point){
    if(!held||busy)return;
    requested=point;
    busy=true;
    delete box.dataset.verified;
    comparison(drawing,held,point,null);
    status.textContent=t('Recomputing two branches…','独立重算两条分支…');
    result.replaceChildren();
    controls.send({kind:'trial',seed:Number(bench.dataset.seed),ticket:++seq,index:held.issued,target:point});
  }
  const clamp=x=>Math.min(512,Math.max(0,x));
  drawing.addEventListener('click',e=>{
    const b=drawing.getBoundingClientRect();
    run([clamp((e.clientX-b.left)*512/b.width),clamp((e.clientY-b.top)*512/b.height)]);
  });
  drawing.onkeydown=e=>{
    if(e.key==='Escape'){off();button.focus();e.stopPropagation();return}
    if(!held||busy)return;
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault();run(requested);return;
    }
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
    if(!delta)return;
    e.preventDefault();
    delete box.dataset.verified;
    requested=requested.map((v,i)=>clamp(v+delta[i]*(e.shiftKey?1:8)));
    status.textContent=xy(requested)+' ↵';
    result.replaceChildren();
    comparison(drawing,held,requested,null);
  };
  function trial(d){
    if(!held||d.ticket!==seq)return;
    busy=false;
    const [a,b]=d.pair||[];
    // Reject stale responses or a world that did not reconstruct exactly.
    if(d.message||!a||!b||!equal(a.start,held.latest)||!equal(b.start,a.start)||
        !equal(a.initial,held.physical)||!equal(b.initial,held.physical)||
        (held.vision&&(!equal(a.image,held.pixels)||!equal(b.image,held.pixels)))||
        !equal(a.original,b.original)||!equal(a.action,a.original)||
        (held.target&&held.op.key!=='step'&&!equal(held.target,a.action))||
        !equal(b.action,requested.map(Math.fround))||d.pair.some(r=>r.track.length!==10)){
      status.textContent=d.message?.includes('Non-finite policy command')?
        t('The program gave no valid XY for this input. Try the preceding decision.',
          '本次输入没有产生有效目标，可试推上一次决策。'):
        t('This comparison could not be verified. The run remains unchanged.',
          '这次对照未通过核对，原局保持不变。');
      status.title=d.message||'Branch mismatch';
      box.dataset.verified='false';return;
    }
    box.dataset.verified='true';
    status.title='';
    status.textContent=t('Target → 0.1 s → next XY','目标 → 0.1 秒 → 新指令');
    comparison(drawing,held,requested,d.pair);
    for(const [i,row] of d.pair.entries()){
      const record=document.createElement('section');
      record.className=i?'pg-manual':'pg-policy';
      const name=document.createElement('b');
      name.textContent=(i?t('Yours','试推'):t('Policy','策略'))+' · '+pct(row.overlap);
      name.title=t('Overlap after 0.1 s','0.1 秒后覆盖率')+' '+row.overlap;
      record.append(name);
      for(const [j,v] of [row.action,row.state.slice(0,2),row.following].entries()){
        const cell=document.createElement('code');
        cell.textContent=['× ','● ','↳ '][j]+(v?xy(v):row.invalidNext?t('Invalid XY','指令无效'):t('End','终局'));
        cell.title=[t('Sent XY','实际指令'),t('Disc XY','盘坐标'),t('Next policy XY','下一条策略指令')][j]+
          (v?' '+v.join(', '):'');
        record.append(cell);
      }
      result.append(record);
    }
  }
  button.onclick=start;
  return {
    connect(c){controls=c},
    trial,
    controls(s,running,blocked){
      button.disabled=!s||!!s.end||!!s.invalid||running||blocked;
      button.title=running?t('Pause to compare one push','暂停后可对比一步'):
        t('Compare a pointer target in a separate simulation','在独立仿真中比较鼠标目标');
      if(s!==held||running)off();
    }
  };
}
