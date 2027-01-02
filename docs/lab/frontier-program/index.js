import {mountFrame,tag} from '../program-view/view.js';
import {study} from './read.js';
import {why,build,pct,fmt,mean,timing,budget} from './events.js';
import {comparison,keys,model,titles,drafts,summary,short} from './notes.js';
import {mapScene} from './scene.js';
import {editor} from './editor.js';

const base='https://github.com/InfronAI/FlightBench/blob/878f6039632aff3119e98c9f0a93954716e17e56/';
const text=(el,s)=>{if(el.textContent!==String(s))el.textContent=String(s)};
const pressed=(el,b)=>el.setAttribute('aria-pressed',String(b));
const select=(name,label)=>'<select class="ft-'+name+'" aria-label="'+label+'" disabled></select>';
const pairDefault=19;
const defaults={17:'first',18:'blind',19:'blind',20:'feedback',21:'feedback',22:'blind',23:'feedback',24:'first'};
const home='rooms-7300';
const mapKey=map=>map.join('-');
const viewNames=['map','sensor','follow'];

function spec({pool,tr:t}){
  return {
    id:'frontier-program',link:base+'docs/v13.md',
    style:new URL('./style.css',import.meta.url),
    top:pool.selector+select('pair',t('Model and generation seed','模型和生成种子'))+
      select('map',t('Map family and seed','地图类型和种子')),
    html:'<div class="ft-layout">'+
      '<div class="ft-versions"><span>'+t('Held-out','留出均分')+'<small>'+t('60 maps','60 张图')+'</small></span></div>'+
      '<div class="ft-world">'+
        '<div class="ft-scene"><canvas class="ft-canvas" role="img" aria-label="'+
          t('Exploration grid. Orange is the main route. Drag to orbit.','室内探索网格，橙色为当前路线。拖动可旋转视角。')+'"></canvas>'+
        '</div>'+
        '<aside class="ft-side">'+
          '<div class="ft-count"><small>'+t('Moves','移动步数')+'</small><output></output></div>'+
          '<div class="ft-known"><small>'+t('Coverage','覆盖率')+'</small><output></output></div>'+
          '<div class="ft-vs"><small></small><output></output></div>'+
          '<div class="ft-candidates"><header><span>'+t('Target','目标')+'</span><span>'+t('Score','评分')+'</span></header>'+
            '<div class="ft-ranks"></div></div>'+
          '<div class="ft-map-score" hidden><small>'+t('Map reward','本图奖励')+'</small><output></output></div>'+
        '</aside>'+
      '</div>'+
      '<div class="ft-options">'+
        select('camera',t('Map view','地图视角'))+
        '<button class="ft-reset-camera" aria-label="'+t('Reset camera','重置视角')+'">◎</button>'+
        '<span class="ft-tint">'+t('Route','路线')+'</span>'+
        '<label class="ft-against"><i></i>'+select('compare',t('Second program on this map','同图叠加对照'))+'</label>'+
      '</div>'+
      '<section class="ft-block" hidden>'+
        '<div><span></span><h3></h3><pre></pre><p></p><button></button></div>'+
      '</section>'+
      '<div class="ft-context"><span></span><button class="ft-more" aria-expanded="false" aria-controls="ft-report">'+
        t('Scores & prompts','分数与提示')+' ↗</button></div>'+
      '<section class="ft-report" id="ft-report" hidden>'+
        '<header><strong>'+t('What did the model see?','模型看到了什么？')+'</strong>'+
        '<button class="ft-close" aria-label="'+t('Close','关闭')+'">×</button></header>'+
        '<div class="ft-detail"></div>'+
      '</section>'+
    '</div>'
  };
}

function assertRun(data,key,index,run){
  const released=data.reference[key];
  if(run.error){
    if('dev.py: error: '+run.error.message!==released.public.error)throw Error('Unexpected validator result');
    return;
  }
  const {family,seed,reward}=run.result;
  if(released.public.error||mapKey([family,seed])!==mapKey(data.maps[index]))throw Error('Unexpected episode');
  if(index>=12&&index<72&&reward!==released.episodes[index-12])throw Error('Unexpected held-out reward');
}

export function mount(context){
  const {panel,signal,tr:t,svg}=context;
  mountFrame(context,spec(context));
  const $=s=>panel.querySelector(s),ui=name=>$('.ft-'+name);
  const bench=$('.bench'),wait=$('.rv-wait'),play=$('.toggle'),step=$('.step'),reset=$('.reset');
  const speed=$('.speed select'),expand=$('.enlarge'),prev=$('.rv-prev'),next=$('.rv-end'),seek=$('.rv-seek');
  const by=tag($('.tools'),'button','ft-by',t('By line','逐行'));
  $('.tools').insertBefore(by,reset);
  const skip=tag($('.measure'),'button','ft-skip',t('Next choice','下一次决策')+' ↦');
  $('.measure').insertBefore(skip,next);
  const versions=ui('versions'),pairs=ui('pair'),maps=ui('map'),view=ui('camera'),alternate=ui('compare');
  const ranks=ui('ranks'),report=ui('report'),more=ui('more'),invalid=ui('block');
  const names=titles(t),shorter=short(t),buttons={};
  const show=editor(context,pause,inspect);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params=new URLSearchParams(location.search);
  let data,worker,world,token=0,pair,version,choice,index,other,camera='map';
  let requested,episode,partner,steps=[],cursor=0,timer=0,prevTime=0,elapsed=0,clock=0;
  let playing=false,byLine=false,busy=true,failed=false,rankId,rankButtons=[];
  const current=()=>steps[cursor];
  const ended=()=>!!steps.length&&cursor===steps.length-1;
  $('.pool-scene select').setAttribute('aria-label',t('Environment','环境'));
  prev.setAttribute('aria-label',prev.title);
  reset.setAttribute('aria-label',t('Reset','重置'));
  step.setAttribute('aria-label',t('Step one operation','前进一步'));
  by.title=t('Show each recorded operation for the same duration','等时播放每个实际执行步骤');
  pressed(by,false);
  for(const k of keys){
    const b=buttons[k]=tag(versions,'button');
    tag(b,'span','',names[k]);tag(b,'output');
    b.disabled=true;
    b.onclick=()=>{if(version!==k)changeDraft(k)};
  }
  function url(paused){
    if(!pair||signal.aborted)return;
    const u=new URL(location.href);
    const set=(key,val)=>{if(val==null)u.searchParams.delete('frontier'+key);else u.searchParams.set('frontier'+key,String(val))};
    set('Pair',pair.index===pairDefault?null:pair.index);
    set('Version',version===defaults[pair.index]?null:version);
    set('Map',mapKey(data.maps[index])===home?null:mapKey(data.maps[index]));
    set('View',camera===viewNames[0]?null:camera);
    set('Compare',other===defaultOverlay()?null:other);
    set('Step',paused&&steps.length?cursor+1:null);
    history.replaceState(null,'',u);
  }
  function status(message=''){
    wait.hidden=!message;
    if(message)text(wait,message);
  }
  function pause(){
    if(!playing)return;
    playing=false;cancelAnimationFrame(timer);elapsed=0;
    if(!busy&&current()){world.show(current(),1,clock);url(true)}
    controls();
  }
  function error(reason){
    if(signal.aborted)return;
    busy=false;failed=true;playing=false;cancelAnimationFrame(timer);
    status(t('Unable to verify this run.','本次运行未能通过核验。'));
    tag(wait,'small','',String(reason));
    const button=tag(wait,'button','',t('Retry','重试'));
    button.onclick=()=>{
      worker?.terminate();
      if(!data||!world){boot();return}
      createWorker();request({play:false});
    };
    controls();
  }
  function controls(){
    const lock=failed||busy||!steps.length,done=ended();
    const title=playing?t('Pause','暂停'):done?t('Rerun','重跑'):t('Play','播放');
    if(play.getAttribute('aria-label')!==title){
      play.innerHTML=svg(playing?'pause':'play')+'<span>'+title+'</span>';
      play.setAttribute('aria-label',title);
    }
    bench.classList.toggle('playing',playing);
    bench.dataset.ready=String(!lock);
    bench.dataset.done=String(done);
    bench.dataset.cursor=String(cursor);
    bench.dataset.move=String(current()?.move??0);
    bench.dataset.line=String(current()?.sourceLine??0);
    bench.dataset.event=current()?.kind||'';
    bench.dataset.version=version||'';
    bench.dataset.rejected=String(!!episode?.error);
    seek.value=cursor;
    text($('.rv-count'),(steps.length?cursor+1:0)+' / '+steps.length);
    play.disabled=reset.disabled=by.disabled=lock;
    step.disabled=next.disabled=lock||done;
    prev.disabled=lock||cursor===0;
    skip.disabled=lock||!current().group.hasNext;
    skip.hidden=!!episode?.error;
    seek.disabled=lock||steps.length<2;
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
    text($('.runstate'),failed?t('Error','出错'):busy?t('Loading','加载中'):done&&episode?.error?
      t('Rejected','未通过'):done?t('Complete','已完成'):playing?t('Running','运行中'):t('Paused','暂停'));
  }
  function ranking(e){
    const d=episode.decisions[e.group.d],group=e.group.seq;
    if(rankId!==group){
      rankId=group;
      ranks.replaceChildren();
      rankButtons=(d?.paths||[]).map((path,j)=>{
        const button=tag(ranks,'button');
        tag(button,'b','',j+1);tag(button,'output');
        button.title=t('Inspect this score at ','查看该目标的评分 ')+path.length+t(' steps',' 步');
        button.onclick=()=>inspect(e.group.returns[j]);
        return button;
      });
      if(!d)tag(ranks,'span','',e.group.d<0&&e.seen>0?t('Finished','已结束'):t('Scanning…','扫描中…'));
    }
    rankButtons.forEach((button,j)=>{
      const [values,value]=d.options[j];
      const computed=j<e.available;
      const active=j===e.option;
      const changed=button.classList.contains('ft-target')!==active;
      button.classList.toggle('ft-target',active);
      button.classList.toggle('ft-choice',e.selected&&active);
      button.disabled=false;
      const val=button.lastChild;
      text(val,computed?fmt(value,2):'—');
      val.title=computed?String(value):'';
      button.setAttribute('aria-label',t('Path ','路线 ')+(j+1)+' · '+values[0]+t(' steps',' 步')+' · '+val.textContent);
      if(active&&changed){
        const box=ranks.getBoundingClientRect(),rect=button.getBoundingClientRect();
        if(rect.bottom>box.bottom||rect.top<box.top)ranks.scrollTop+=rect.top-box.top-box.height*.25;
        if(rect.right>box.right||rect.left<box.left)ranks.scrollLeft+=rect.left-box.left-box.width*.25;
      }
    });
  }
  function showFailure(e){
    const info=episode.error,stopped=e.kind==='error';
    const reason=info.message;
    text($('.ft-block span'),stopped?t('Validation · no flight','校验未通过 · 未起飞'):t('Checking syntax','正在校验语法'));
    text($('.ft-block h3'),stopped?t('Rejected at line ','校验停止于第 ')+info.line+t('',' 行'):
      t('Line ','第 ')+e.line+t(' passed',' 行通过'));
    text($('.ft-block pre'),stopped?reason:data.source[choice[version]].split('\n')[e.line-1].trim());
    text($('.ft-block p'),stopped?why(info,t):t('The parser checks the draft before opening any map.',
      '解析器先校验草稿，通过后才会生成地图。'));
    const button=$('.ft-block button');
    const alternative=['blind','feedback','first','starter'].find(k=>!data.reference[choice[k]].public.error);
    button.hidden=!stopped;
    text(button,t('Run ','运行')+names[alternative]+' ↗');
    button.onclick=()=>changeDraft(alternative);
  }
  function paint(){
    const e=current();
    if(!e)return;
    show.paint(e);
    if(episode.error)showFailure(e);
    else{
      const {scans,result}=episode;
      text($('.ft-count output'),e.move+' / '+budget);
      text($('.ft-known output'),e.seen<0?'—':pct(scans[e.seen][2]/result.reachable));
      ui('known').title=e.seen<0?'':scans[e.seen][2]+' / '+result.reachable;
      if(partner){
        const n=Math.min(e.seen,partner.result.moves);
        text($('.ft-vs output'),n<0?'—':pct(partner.scans[n][2]/partner.result.reachable));
      }
      const final=e.kind==='reward';
      ui('map-score').hidden=!final;
      ui('candidates').hidden=final;
      if(final){
        text($('.ft-map-score output'),mean(result.reward));
        ui('map-score').title=String(result.reward);
      }
      ranking(e);
    }
    controls();
  }
  function inspect(n){
    if(busy||!steps[n])return;
    cancelAnimationFrame(timer);playing=false;elapsed=0;
    cursor=n;paint();world.show(current(),1,clock);url(true);
  }
  function animate(time){
    if(!playing||signal.aborted||busy||document.hidden)return;
    const delta=prevTime?Math.min(110,time-prevTime):0;
    prevTime=time;clock+=delta;
    elapsed+=delta*Number(speed.value);
    const start=cursor;
    while(!ended()&&elapsed>=timing(current(),byLine)){
      elapsed-=timing(current(),byLine);cursor++;
      if(byLine)break;
    }
    if(ended()){playing=false;elapsed=0;url(true)}
    if(start!==cursor)paint();
    world.show(current(),playing?Math.min(1,elapsed/timing(current(),byLine)):1,clock);
    if(playing)timer=requestAnimationFrame(animate);
  }
  function start(){
    if(!steps.length||busy||failed)return;
    closeReport();
    if(ended()){request({play:true});return}
    playing=true;prevTime=0;elapsed=current().kind==='move'?timing(current(),byLine):0;
    controls();url(false);
    cancelAnimationFrame(timer);timer=requestAnimationFrame(animate);
  }
  function defaultOverlay(){
    const options=version==='starter'?['first','blind','feedback']:['first','starter'];
    if(data.reference[choice[version]].public.error)return 'off';
    return options.find(k=>choice[k]!==choice[version]&&!data.reference[choice[k]].public.error)||'off';
  }
  function updateOptions(wanted){
    choice=drafts(pair,data);
    const failed=!!data.reference[choice[version]].public.error;
    alternate.replaceChildren();
    alternate.add(new Option(shorter.off,'off'));
    for(const k of keys){
      const r=data.reference[choice[k]];
      const el=buttons[k];
      pressed(el,version===k);el.disabled=false;
      el.classList.toggle('ft-rejected',!!r.public.error);
      text(el.lastChild,r.public.error?t('Invalid','未通过'):mean(r.held));
      el.title=r.public.error||t('Mean reward on 60 held-out maps · ','60 张留出地图平均奖励 · ')+r.held;
      if(!failed&&!r.public.error&&choice[k]!==choice[version])alternate.add(new Option(shorter[k],k));
    }
    alternate.value=wanted;
    if(alternate.selectedIndex<0)alternate.value=defaultOverlay();
    other=alternate.value;
    pairs.value=String(pair.index);maps.value=mapKey(data.maps[index]);
    pairs.title=pair.model+' · '+pair.seed;maps.title=maps.selectedOptions[0]?.textContent||'';
    pairs.disabled=false;maps.disabled=failed;
    view.disabled=failed;
    alternate.disabled=alternate.options.length===1;
    ui('against').classList.toggle('ft-off',other==='off');
    const detail=summary(t,version,pair,data.reference);
    text($('.ft-context span'),detail);
    $('.ft-context span').title=detail;
    comparison(ui('detail'),t,version,pair,data);
    text($('.blurb'),failed?
      t('FlightCode-Bench · The original parser rejected this draft. Choose another tab to fly.','FlightCode-Bench · 原始解析器拒绝了这份草稿，切换版本可运行。'):
      t('FlightCode-Bench · The drone marks a grid position. Click a numbered target to inspect its score.','FlightCode-Bench · 无人机标记网格位置。点击目标编号可回看当次评分。'));
  }
  function ready(msg){
    if(signal.aborted)return;
    if(msg.loaded){
      status(t('Loading Python','正在加载 Python')+' · '+Math.round(100*msg.loaded/msg.total)+'%');
      return;
    }
    if(msg.token!==token)return;
    if(msg.error){error(msg.error);return}
    try{
      if(choice[version]!==msg.key||msg.index!==index)throw Error('Stale flight');
      assertRun(data,msg.key,index,msg.run);
      if(other!=='off')assertRun(data,choice[other],index,msg.against);
      episode=msg.run;partner=msg.against;
      steps=build(episode,t);
      rankId=null;
      world.set(episode,partner);
      bench.dataset.python=msg.python;
      const stop=episode.error;
      invalid.hidden=!stop;
      ui('world').hidden=ui('options').hidden=!!stop;
      ui('vs').hidden=!partner;
      if(partner)text($('.ft-vs small'),shorter[other]);
      show.load(data,pair,version,msg.key,episode,steps);
      seek.max=steps.length-1;
      busy=false;status();
      const {move,at,play}=requested;
      let n=at??0;
      if(move!=null&&!stop)n=steps.findIndex(e=>e.kind==='scan'&&e.move===move);
      cursor=n>=0&&n<steps.length?n:0;
      if(stop&&at==null&&!play)cursor=steps.length-1;
      paint();
      world.show(current(),1,0);
      url(!play&&at!=null||move!=null);
      if(play&&!ended())start();
    }catch(e){error(e.message);console.error(e)}
  }
  function request(intent){
    cancelAnimationFrame(timer);playing=false;clock=0;elapsed=0;
    token++;requested=intent;failed=false;busy=true;steps=[];cursor=0;episode=partner=null;
    closeReport();
    status(t('Running the original evaluator…','运行原作评测程序…'));
    controls();
    worker.postMessage({token,key:choice[version],index,compare:choice[other]});
  }
  function changeDraft(k){
    const move=!playing&&!busy&&episode?.result?current().move:null;
    version=k;
    updateOptions();
    request({play:move==null&&!reduce,move});url(false);
  }
  function closeReport(){
    report.hidden=true;
    more.setAttribute('aria-expanded','false');
  }
  $('.notes').onclick=()=>{pause();window.dispatchEvent(new CustomEvent('notes',{detail:'frontier-program'}))};
  more.onclick=()=>{
    pause();report.hidden=false;more.setAttribute('aria-expanded','true');
    report.scrollTop=0;
    ui('close').focus({preventScroll:true});
  };
  ui('close').onclick=()=>{closeReport();more.focus({preventScroll:true})};
  pairs.onchange=()=>{
    pair=data.pairs.find(p=>p.index===Number(pairs.value));
    version=defaults[pair.index];updateOptions();
    request({play:!reduce});url(false);
  };
  maps.onchange=()=>{
    index=data.maps.findIndex(m=>mapKey(m)===maps.value);
    request({play:!reduce});url(false);
  };
  alternate.onchange=()=>{
    other=alternate.value;
    ui('against').classList.toggle('ft-off',other==='off');
    request({play:playing&&!ended(),at:cursor});url(false);
  };
  view.onchange=()=>{camera=view.value;world.view(camera);url(!playing)};
  ui('reset-camera').onclick=()=>world.reset();
  by.onclick=()=>{
    byLine=!byLine;pressed(by,byLine);elapsed=0;
    if(!playing)start();
  };
  play.onclick=()=>playing?pause():start();
  step.onclick=()=>inspect(cursor+1);
  prev.onclick=()=>inspect(cursor-1);
  next.onclick=()=>inspect(steps.length-1);
  skip.onclick=()=>{
    const candidate=steps.find(e=>e.index>current().group.last&&e.kind==='candidates');
    if(candidate)inspect(candidate.index);
  };
  seek.oninput=()=>inspect(Number(seek.value));
  reset.onclick=()=>{request({at:0,play:false});url(false)};
  expand.onclick=()=>{
    const yes=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',yes);controls();
  };
  document.addEventListener('visibilitychange',()=>{
    if(playing&&!document.hidden){prevTime=0;cancelAnimationFrame(timer);timer=requestAnimationFrame(animate)}
  },{signal});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return;
    if(!report.hidden){ui('close').click();e.preventDefault()}
    else if(bench.classList.contains('expanded'))expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    worker?.terminate();playing=false;cancelAnimationFrame(timer);
    document.body.classList.remove('big-lab');
  },{once:true});

  function createWorker(){
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onmessage=e=>ready(e.data);
    worker.onerror=e=>error(e.message||'Worker error');
  }
  async function boot(){
    busy=true;failed=false;controls();
    status(t('Verifying the released drafts…','正在核对原始草稿…'));
    try{
      data=await study(signal);
      if(signal.aborted)return;
      world=mapScene(ui('canvas'),signal,inspect,t);
      ui('reset-camera').hidden=!world.three;
      const names=[t('Map','全图'),t('Sensor','感知'),t('Follow','跟随')];
      viewNames.forEach((v,i)=>view.add(new Option(names[i],v)));
      const which=params.get('frontierView');
      if(viewNames.includes(which))camera=which;
      view.value=camera;world.view(camera);
      const namesMap={rooms:t('Rooms','房间'),halls:t('Halls','走廊'),pillars:t('Pillars','立柱')};
      data.maps=data.cases.flat();
      data.cases.forEach((cases,i)=>{
        const opt=tag(maps,'optgroup');
        opt.label=i===0?t('Public','公开地图'):i===1?t('Held-out','留出地图'):t('Fresh panel ','迁移集 ')+(i-1);
        for(const map of cases)opt.append(new Option(namesMap[map[0]]+' · '+map[1],mapKey(map)));
      });
      for(const p of data.pairs)pairs.add(new Option(model(p)+' '+p.seed,String(p.index)));
      pair=data.pairs.find(p=>p.index===Number(params.get('frontierPair')))||data.pairs.find(p=>p.index===pairDefault);
      index=data.maps.findIndex(m=>mapKey(m)===params.get('frontierMap'));
      if(index<0)index=data.maps.findIndex(m=>mapKey(m)===home);
      version=params.get('frontierVersion');
      if(!keys.includes(version))version=defaults[pair.index];
      const n=Number(params.get('frontierStep'));
      const at=Number.isInteger(n)&&n>0?n-1:null;
      updateOptions(params.get('frontierCompare')||undefined);
      createWorker();
      request({play:at==null&&!reduce&&!params.has('view')&&!params.has('calls'),at});
    }catch(e){error(e.message);if(!signal.aborted)console.error(e)}
  }
  boot();
}
