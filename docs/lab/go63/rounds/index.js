import {goBoard} from '../board.js?v=rounds1';
import {pass,vertex} from '../engine.js?v=rounds1';
import {describe,media,firstFit,presets} from './history.js?v=rounds1';
import {database} from './loader.js?v=rounds1';
import {markup,example,text,bytes,swatches} from './layout.js?v=rounds1';
import {inspect} from './inspector.js?v=rounds1';
import {annotate,atTime,partner,divergence} from './timeline.js?v=rounds1';

const clamp=(n,lo,hi)=>Math.min(hi,Math.max(n,lo));
const bounded=(s,def,max=300)=>/^\d+$/.test(s)&&Number(s)<=max?Number(s):def;
export function mount(ctx){
  const {panel,signal,svg,tr:t}=ctx;
  panel.innerHTML=markup(ctx);
  const root=panel.querySelector('.g-revisions');
  const nodes=new Map(Array.from(panel.querySelectorAll('[data-gr]'),n=>[n.dataset.gr,n]));
  const el=name=>nodes.get(name)||panel.querySelector('[data-gr="'+name+'"]');
  const params=new URL(location.href).searchParams;
  const board=goBoard(el('board'),signal,move,p=>{if(p>=0)text(el('turn'),t('Tap again ','再点一次 ')+vertex(p));else tellTurn(state)},t);
  let series=ctx.player.startsWith('62')?'6.2':'6.3';
  let a=bounded(params.get('goRound'),firstFit(series)),b=bounded(params.get('goCompare'),Math.max(0,a-1));
  let ply=bounded(params.get('goPly'),8,42),color=bounded(params.get('goSide'),0,2);
  if(!presets.includes(ply))ply=8;
  let which=color?0:bounded(params.get('goFocus'),0,1);
  let startAt=color?-1:bounded(params.get('goSpot'),-1,4095);
  let db,worker,versions=[],tapes=[],index=-1,state=null,loading=0,busy=true;
  let frame=0,playing=false,stamp=0,elapsed=0,confirmed=new Set();
  const files=new Map();
  const ui=inspect({el,t,signal,seek,select});
  const last=()=>tapes[which]?.tape.log.rows-1;
  const stop=()=>{if(worker){worker.terminate();worker=null}};
  const word=()=>color===1?t('Black','黑'):t('White','白');
  const updateURL=()=>{
    const url=new URL(location.href),q=url.searchParams;
    q.set('player',series.replace('.','')+'-selected');
    q.set('goRound',a);q.set('goCompare',b);q.set('goPly',ply);
    if(color)q.set('goSide',color);else q.delete('goSide');
    if(which)q.set('goFocus',which);else q.delete('goFocus');
    if(!color&&!playing&&index>=0)q.set('goSpot',index);else q.delete('goSpot');
    if(location.href!==url.href)history.replaceState(null,'',url);
    for(const link of panel.querySelectorAll('.go-modes a')){
      if(link.hasAttribute('aria-current')){link.href=url.href;continue}
      const alt=new URL(link.href);
      alt.searchParams.set('player',q.get('player'));
      link.href=alt.href;
    }
  };
  function tellTurn(s){
    if(!s){text(el('turn'),t('Move ','第 ')+(ply+1)+t('',' 手'));return}
    let caption='#'+s.ply;
    if(s.finished){
      const margin=s.area-s.komi;
      caption+=' · '+(margin>0?t('B+','黑胜 '):t('W+','白胜 '))+Math.abs(margin);
    }else if(color)caption+=' · '+(s.side===color?t('Your turn','请落子'):t('Thinking…','思考中'));
    text(el('turn'),caption);
  }
  function updateTools(){
    const mod=tapes[which],off=!mod;
    const done=!!mod&&index===last();
    const canMove=color&&state&&!busy&&!playing&&(done||off)&&!state.finished&&state.side===color;
    const undoable=color&&state&&!busy&&state.ply>=ply+(color===2?2:1);
    el('undo').disabled=!undoable;el('pass').disabled=!canMove;
    el('toggle').disabled=off;
    el('seek').disabled=off;
    el('step').disabled=el('end').disabled=off||done;
    if(!off){
      el('seek').max=last();el('seek').value=index;
      text(el('event'),(index+1)+' / '+(last()+1));
    }else{
      el('seek').value=0;text(el('event'),'—');
    }
    const id=playing?'pause':done?'replay':'play';
    if(el('toggle').dataset.action!==id){
      el('toggle').dataset.action=id;
      el('toggle').innerHTML=svg(playing?'pause':'play')+(playing?t('Pause','暂停'):done?t('Replay','重放'):t('Play','播放'));
    }
    return !!canMove;
  }
  function display(i){
    const tape=tapes[which];
    if(!tape){
      board.sync(state,color,updateTools());tellTurn(state);
      if(color&&state){
        text(el('note'),state.finished?t('Final score with komi','终局贴目后分差')+' · '+el('turn').textContent:
          t('You play ','你执')+word()+t('. Select an intersection. On touch screens tap twice.','。点选交叉点落子，触屏连点两次确认。'));
      }
      return;
    }
    index=clamp(i,0,last());
    const overlay=ui.show(index),canMove=updateTools(),atEnd=index===last();
    const atBoard=color&&atEnd&&state&&state.ply>tape.before.ply;
    if(atBoard){
      board.sync(state,color,canMove);tellTurn(state);
    }else{
      board.sync(tape.before,color,false,null,overlay);
      text(el('turn'),t('Move ','第 ')+(1+tape.before.ply)+t('',' 手'));
    }
    if(atEnd){
      const pos=n=>n===pass?t('Pass','停一手'):vertex(n);
      const pick=tapes.map((item,k)=>(k?'B':'A')+' · R'+versions[k].n+' → '+pos(item.result.choice)).join('    /    ');
      const suffix=color?state?.finished?el('turn').textContent:t('Your turn as ','轮到你执')+word()+t('','落子'):
        tapes[0].result.choice===tapes[1].result.choice?t('Same move','落点一致'):t('Different moves','落点不同');
      text(el('note'),pick+' · '+suffix);
    }else{
      text(el('note'),color?t('Step through the reply, then make your move.','逐步查看应手，播放完毕后即可继续落子。'):
        t('Numbers rank candidates. The ring marks the other version’s first choice at the same search event.','数字表示当前排名，圆环标记另一版在同一搜索事件的首选点。'));
    }
  }
  function pause(){
    playing=false;if(frame)cancelAnimationFrame(frame);frame=0;
  }
  function seek(i,save=true){
    pause();display(i);
    if(save&&!color)updateURL();
  }
  function tick(now){
    if(!playing||signal.aborted)return;
    const tape=tapes[which].tape;
    if(stamp)elapsed+=Math.min(100,now-stamp)*Number(el('speed').value);
    stamp=now;
    const n=atTime(tape,elapsed);
    if(n>=last()){seek(last(),false);return}
    if(n!==index)display(n);
    frame=requestAnimationFrame(tick);
  }
  function animate(i){
    pause();playing=true;stamp=0;
    display(i);elapsed=tapes[which].tape.clock[index];
    if(!color)updateURL();
    frame=requestAnimationFrame(tick);
  }
  function showPanel(){
    ui.setPlayers(versions,which,tapes);
    root.style.setProperty('--chosen',swatches[which]);
    root.style.setProperty('--peer',swatches[1-which]);
    const mark=divergence(tapes[which]?.tape,tapes[1-which]?.tape);
    el('diff').hidden=color>0||mark<0;
    text(el('diff'),t('First split ↦','首次分歧 ↦'));
    el('diff').title=t('First matched operation with different leaders','第一次同时给出不同首选点的事件');
    el('diff').onclick=()=>seek(mark);
  }
  function select(i){
    if(!tapes[i]||i===which)return;
    const next=partner(tapes[which].tape,index,tapes[i].tape);
    which=i;showPanel();seek(next<0?0:next);
  }
  function ready(){
    busy=false;el('loading').hidden=true;
    showPanel();
    if(tapes[which]){
      if(startAt>=0)seek(startAt);
      else animate(0);
    }else display(-1);
    startAt=-1;
  }
  function move(point){
    if(!color||!state||busy||playing||state.finished||state.side!==color||!worker)return;
    if(!state.legal[point]){text(el('note'),t('Illegal move','此处不能落子'));return}
    busy=true;index=-1;tapes=[];
    showPanel();board.sync(state,color,false);updateTools();
    text(el('note'),t('Searching from your move…','正在计算应手…'));
    worker.postMessage({type:'play',point});
  }
  function fail(reason){
    stop();pause();
    const target=versions[loading];
    el('loading').hidden=false;el('bar').hidden=true;
    text(el('status'),t('Could not run this player','该版本未能运行'));
    text(el('notice'),t('Retry or use the matching weights from the author. ','可重试或加载作者的对应权重。')+reason);
    el('launch').hidden=false;el('local').hidden=!target?.file;
    if(target?.file)el('get').href=media+target.file;
    el('launch').onclick=()=>db?launch():start();
  }
  function receive({data:x}){
    const {type,i}=x;
    if(type==='error'){fail(x.message);return}
    if(type==='position'){
      state=x.state;
      if(state.finished||state.side===color)ready();
      else{
        board.sync(state,color,false);tellTurn(state);
      }
      return;
    }
    if(type==='decision'){
      const {log,...choice}=x;
      tapes[i]={...choice,tape:annotate(log)};
      return;
    }
    if(type==='finished'){stop();ready();return}
    const d=versions[i],name=d.v+' · R'+d.n;
    if(type==='starting'){
      loading=i;el('bar').hidden=true;
      text(el('status'),name+' · '+t('Loading C++ player…','加载棋手…'));
      return;
    }
    if(type==='progress'){
      const phase={fetch:t('Downloading weights','下载权重'),unpack:t('Checking weights','解压与校验'),load:t('Searching','计算落点')};
      text(el('status'),name+' · '+phase[x.step]);
      el('bar').hidden=!x.total;
      if(x.total){el('bar').max=x.total;el('bar').value=x.count}
      text(el('notice'),x.total?bytes(x.count)+' / '+bytes(x.total):t('No external weights','无需外部权重'));
    }
  }
  function launch(){
    if(!db||signal.aborted)return;
    stop();pause();loading=0;state=null;index=-1;tapes=[];busy=true;
    el('loading').hidden=false;el('launch').hidden=el('bar').hidden=el('local').hidden=true;
    text(el('status'),t('Starting search…','正在启动…'));text(el('notice'),'');
    const w=worker=new Worker(new URL('./worker.js?v=rounds1',import.meta.url),{type:'module'});
    w.onmessage=e=>{if(worker===w)receive(e)};
    w.onerror=e=>{if(worker===w)fail(e.message||'Worker')};
    w.postMessage({type:'setup',series,rounds:versions.map(d=>d.n),ply,random:db.seed,color,files:versions.map(d=>files.get(d.policyHash))});
  }
  function configure(force=false,initial=false){
    if(!db||signal.aborted)return;
    stop();pause();loading=0;state=null;index=-1;tapes=[];busy=true;
    if(!initial){startAt=-1;which=0}
    versions=(color?[a]:[a,b]).map(n=>describe(db,series,n));
    el('series').value=series;el('mode').value=color;
    el('a').value=a;el('b').value=b;el('preset').value=ply;
    el('b').closest('label').hidden=el('example').hidden=!!color;
    el('play').hidden=!color;
    for(const key of ['a','b']){
      el(key+'Minus').disabled=Number(el(key).value)===0;
      el(key+'Plus').disabled=Number(el(key).value)===300;
    }
    const match=Array.from(el('example').options).find(o=>{
      const r=example(o.value,series);
      return r&&series===r[0]&&a===r[1]&&b===r[2];
    });
    el('example').value=match?.value||'custom';
    text(el('run'),color?t('Restart','重开'):t('Run both','运行两版'));
    if(!initial)updateURL();
    showPanel();display(-1);
    const downloads=new Map();
    for(const d of versions)if(d.table&&!files.has(d.policyHash)&&!confirmed.has(d.policyHash))downloads.set(d.policyHash,d.table.download);
    const transfer=Array.from(downloads.values()).reduce((x,y)=>x+y,0);
    const run=()=>{for(const h of downloads.keys())confirmed.add(h);launch()};
    if(force||transfer<=5*1048576){run();return}
    el('loading').hidden=el('launch').hidden=false;
    el('bar').hidden=el('local').hidden=true;
    text(el('status'),versions.map(d=>d.v+' · R'+d.n).join('   /   '));
    text(el('notice'),t('First run downloads up to ','首次运行最多下载 ')+bytes(transfer)+t(' of weights.',' 的权重。'));
    text(el('note'),t('Select a round to run its exact C++ player.','选择轮次，即可在浏览器中运行该轮的 C++ 棋手。'));
    el('launch').onclick=run;
  }
  el('series').onchange=()=>{
    const v=el('series').value;
    const choice=el('example').value;
    const target=choice==='data'?'first':choice;
    [series,a,b]=color?[v,a,b]:example(target,v)||[v,a,b];configure();
  };
  el('mode').onchange=()=>{color=Number(el('mode').value);configure()};
  el('preset').onchange=()=>{ply=Number(el('preset').value);configure()};
  el('example').onchange=()=>{
    const setup=example(el('example').value,series);
    if(!setup){el('a').select();return}
    [series,a,b]=setup;configure();
  };
  for(const id of ['a','b']){
    const step=i=>{
      const prev=id==='a'?a:b;
      const next=clamp(bounded(el(id).value,prev,9999)+i,0,300);
      if(id==='a')a=next;else b=next;
      if(next!==prev)configure();else el(id).value=next;
    };
    el(id+'Minus').onclick=()=>step(-1);el(id+'Plus').onclick=()=>step(1);
    el(id).onchange=()=>step(0);
    el(id).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el(id).blur()}};
  }
  el('pass').onclick=()=>move(pass);
  el('undo').onclick=()=>{
    if(!worker||el('undo').disabled)return;
    pause();tapes=[];index=-1;busy=true;
    showPanel();display(-1);
    text(el('note'),t('Restoring the position…','恢复局面…'));
    worker.postMessage({type:'undo'});
  };
  el('file').onchange=()=>{
    const data=el('file').files[0];if(!data)return;
    files.set(versions[loading].policyHash,data);
    el('file').value='';launch();
  };
  el('run').onclick=()=>configure(true);
  el('toggle').onclick=()=>{if(playing)seek(index);else animate(index===last()?0:index)};
  el('step').onclick=()=>seek(index+1);el('end').onclick=()=>seek(last());
  el('seek').oninput=()=>seek(Number(el('seek').value),false);
  el('seek').onchange=updateURL;
  el('speed').value=1;
  el('expand').onclick=()=>{
    const big=root.classList.toggle('g-full');document.body.classList.toggle('big-lab',big);
    el('expand').ariaLabel=big?t('Collapse','收起'):t('Fullscreen','全屏');
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&root.classList.contains('g-full')&&!document.querySelector('dialog[open]'))el('expand').click();
  },{signal});
  signal.addEventListener('abort',()=>{++stamp;pause();stop();files.clear();document.body.classList.remove('big-lab')},{once:true});
  async function start(){
    el('launch').hidden=true;updateTools();
    try{
      db=await database();
      if(signal.aborted)return;
      configure(false,true);
    }catch(e){if(!signal.aborted)fail(e.message)}
  }
  start();
}
