import {mountFrame,view,tag} from '../program-view/view.js?v=notes1';
import {home,inspected,manifest,originals} from './sources.js';
import {program,describe,label,fmt,verdict} from './guide.js';
import {sensor,instruments,score} from './inspect.js';
import {viewer,cutaway} from './scene.js';
import {top,layout} from './layout.js';

const cues={vision:'estimate',grip:'grip',raised:'transfer',settle:'settle',end:'done'};
const test=cue=>e=>cue==='end'?e.last:cue==='vision'?e.kind==='estimate':e.kind==='peak'&&e.stage===cues[cue];
const layoutKey=c=>String(c.seed)+(c.flip?'r':'');
function current(){
  const u=new URLSearchParams(location.search),n=Number(u.get('seed'));
  const seed=Number.isInteger(n)&&(n>=200&&n<220||n>=300&&n<320)?n:300;
  return {seed,flip:seed>=300&&seed<305&&u.get('pose')==='flipped',
    program:u.get('revision')==='initial'?'v1':'v2',geometry:u.get('layout')==='block'?'v1':'v2'};
}
function remember(c,cue,layer){
  const url=new URL(location.href);
  for(const k of ['seed','pose','revision','layout','cue','draw'])url.searchParams.delete(k);
  if(c.seed!==300)url.searchParams.set('seed',c.seed);
  if(c.flip)url.searchParams.set('pose','flipped');
  if(c.program==='v1')url.searchParams.set('revision','initial');
  if(c.geometry==='v1')url.searchParams.set('layout','block');
  if(cue)url.searchParams.set('cue',cue);
  if(layer)url.searchParams.set('draw','boxes');
  history.replaceState(null,'',url);
}
function restore(s){
  if(!s)return '';
  if(s.result||s.judge)return 'end';
  if(['close','grip','lower'].includes(s.stage))return 'grip';
  if(['lift','transfer'].includes(s.stage))return 'raised';
  if(['insert','settle','open'].includes(s.stage))return 'settle';
  if(['retreat','done'].includes(s.stage))return 'end';
  return s.estimate?'vision':'';
}
function snapshot(last,e){
  const s={...last,e};
  if(e.kind==='setup'){
    s.scene=e.scene;s.both=0;s.peak=0;
  }
  if(e.pose){
    s.pose=e.pose;s.contacts=e.contacts;s.bits=e.bits;s.z=e.z;s.ctrl=e.ctrl;
    if(e.kind==='step'&&(e.bits&3)===3)s.both++;
  }
  if(e.kind==='images'){s.pixels=e.pixels;s.digests=e.digests;s.std=e.std}
  if(e.kind==='mask'){
    s.filtered=e;
    if(e.phase==='threshold'||e.phase==='global'){s.boxes={};s.widths=null}
  }
  if(e.kind==='box')s.boxes={...s.boxes,[e.target]:e};
  if(e.kind==='width')s.widths={...s.widths,[e.direction]:e.width};
  if(e.kind==='estimate')s.estimate=e.estimate;
  if(e.kind==='pick')s.pick=e.pick;
  if(e.kind==='place')s.place=e.place;
  if(e.kind==='command'){s.ctrl=e.command;s.speed=e.speed}
  if(e.kind==='peak')s.peak=e.peak;
  if(['touch','margin','judge'].includes(e.kind))s[e.kind]=e;
  if(e.result)s.result=e.result;
  if(['command','step','peak'].includes(e.kind))s.stage=e.stage;
  return s;
}

async function requestFiles(source,status,signal,t){
  const paint=()=>{
    status.replaceChildren();
    tag(status,'strong','',t('Some pinned files could not be verified.','部分原始文件未通过校验。'));
    tag(status,'small','',source.missing().map(q=>q.name).join(' · '));
    tag(status,'small','',t('Select matching files or extracted folders from the two revisions below. You can select them separately. Only the requested files are read, entirely on device.',
      '可从下方两个版本中选择对应的原始文件或解压目录，分次选择也可以。只在本机读取清单中的文件。'));
    const links=tag(status,'div','nv-links');
    const revisions=new Set(source.missing().map(q=>q.sha));
    for(const commit of revisions){
      const a=tag(links,'a','',commit.slice(0,8)+' ↗');
      a.href=home+'/tree/'+commit;a.target='_blank';a.rel='noopener noreferrer';
    }
  };
  while(source.missing().length&&!signal.aborted){
    paint();
    const choice=await new Promise(resolve=>{
      const cancel=()=>resolve(null);
      signal.addEventListener('abort',cancel,{once:true});
      const commit=fn=>{signal.removeEventListener('abort',cancel);resolve(fn)};
      const buttons=tag(status,'div','nv-local');
      for(const dir of [false,true]){
        const input=tag(status,'input');input.type='file';input.hidden=true;input.multiple=true;
        if(dir)input.webkitdirectory=true;
        input.onchange=()=>commit(Array.from(input.files));
        tag(buttons,'button','',dir?t('Folder','选择目录'):t('Files','选择文件')).onclick=()=>input.click();
      }
      tag(buttons,'button','',t('Retry','重试')).onclick=()=>commit('retry');
    });
    if(!choice)return;
    status.textContent=t('Verifying…','正在校验…');
    if(choice==='retry')await source.remote();else await source.local(choice);
  }
}

export async function mount(context){
  const {panel,signal,tr:t}=context;
  const spec={
    id:'novak101',style:new URL('style.css',import.meta.url),link:home,chunk:276,seekChunk:36,
    cycles:true,showInitial:true,followFiles:true,delay:13,
    top:top(t),html:layout(t),note:'',
    traceNote:t('These are real Python stops. Counts aggregate the selected function entries since the previous stop. A control cycle records the six targets, ten physics steps and a height sample. Select a row to inspect that instant.',
      '以下为实际执行的 Python 停点，统计上次停点以后选定函数的进入次数。每个控制周期记录六轴目标、十个仿真子步和高度采样。点选任意一行可回看对应时刻。'),
    loading:t('Loading MuJoCo 3.15.0, the original robot, Python and OpenCV…','正在加载 MuJoCo 3.15.0、原机械臂模型、Python 与 OpenCV…')
  };
  mountFrame(context,spec);
  const status=panel.querySelector('.rv-wait');
  status.textContent=t('Verifying simulation code and the original desk texture from GitHub…','正在从 GitHub 获取仿真源码和桌面纹理并校验…');
  const source=await originals(signal);
  await source.remote();
  if(source.missing().length)await requestFiles(source,status,signal,t);
  if(signal.aborted)return;
  const [files,reference,texture]=await Promise.all([
    inspected(source.files,signal),manifest('reference',signal),
    createImageBitmap(new Blob([source.files['v2/desk_tex.png']],{type:'image/png'}),
      {imageOrientation:'flipY',colorSpaceConversion:'none'})
  ]);
  if(signal.aborted){texture.close();return}
  signal.addEventListener('abort',()=>texture.close(),{once:true});
  const calibration=JSON.parse(files['v2/calib_sim.json'].text);
  for(const [k,v] of Object.entries(files))v.title=(k==='v2/control.py'||k==='v2/calib_sim.json'?
    t('Both','共用'):k.startsWith('v1/')?t('Initial','初版'):t('Final','末版'))+' · '+k.slice(3);
  return view(context,{...spec,boot:source.files,bind(api){
    const {$,all,bench}=api;
    const world=viewer($('.nv-view'),texture,signal,api.pause);
    const photo=sensor(api,t,calibration),joints=instruments(api,t),report=score(api,t,reference,change);
    const seed=$('.nv-seed'),policy=$('.nv-program'),geometry=$('.nv-geometry'),jump=$('.nv-jump'),compare=$('.nv-compare');
    const shot=$('.nv-inset canvas'),proxies=$('.nv-proxy'),tabs=all('[data-nv-tab]'),cams=all('[data-nv-cam]');
    const pages=all('[data-nv-page]');
    const wanted=new URLSearchParams(location.search).get('cue');
    const initial=Object.hasOwn(cues,wanted)?wanted:'';
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let c,info,s,events=[],tab=initial==='vision'?'rgb':'arm',fine=false,overhead=false;
    let cam=['grip','raised','settle'].includes(initial)?'jaw':'arm',layer=false;
    const lines=$('.nv-lines');
    lines.onclick=()=>{fine=!fine;lines.setAttribute('aria-pressed',String(fine))};
    function show(force=false){
      $('.nv-board').classList.toggle('nv-start',!s);
      if(!s){
        for(const key of ['.nv-state strong','.nv-state span','.nv-state output','.nv-values output','.nv-values span'])$(key).textContent='';
        bench.dataset.nvTick='0';bench.dataset.nvKind='';bench.dataset.nvVerdict='';
        return;
      }
      const e=s.e;
      $('.nv-state strong').textContent=label(e,t);
      $('.nv-state span').textContent='#'+e.tick+' · '+fmt(e.time,2)+' s';
      const ref=reference[layoutKey(c)][c.geometry+'-'+c.program];
      const badge=$('.nv-state output');
      badge.textContent=s.result?verdict(s.result.passed,t)+' · '+t('Native ','原生 ')+verdict(ref.pass,t):
        t('Jaws touching ','触件夹爪 ')+((s.bits&1)+((s.bits&2)>>1))+'/2';
      badge.dataset.result=s.result?(s.result.passed?'pass':'fail'):'';
      $('.nv-values span').textContent='Z '+fmt(s.z)+' mm · '+t('Peak ','峰高 ')+fmt(s.peak)+' mm';
      $('.nv-values output').textContent=(s.bits&4?t('On pad','触垫'):t('Off pad','未触垫'))+' · '+t('Goal ≥45 mm','目标 ≥45 mm');
      const data=bench.dataset;
      data.nvKind=e.kind;data.nvSource=e.file;data.nvLine=e.pos;data.nvTime=e.time;
      data.nvTick=e.tick;data.nvCycle=e.cycle;data.nvHeight=s.z;data.nvStage=s.stage||'';
      data.nvQ=Array.from(s.pose.q).join(',');data.nvControl=Array.from(s.ctrl).join(',');
      data.nvBits=s.bits;data.nvPeak=s.peak;data.nvVerdict=s.judge?String(s.judge.passed):'';
      if(tab==='arm'){world.paint(s,force);cutaway(shot,s,overhead)}
      if(tab==='rgb')photo(s,force);
      if(tab==='axes')joints(s);
      if(tab==='tests')report(s,c,info);
    }
    function select(next=tab){
      tab=next;
      for(const b of tabs)b.setAttribute('aria-pressed',String(tab===b.dataset.nvTab));
      for(const p of pages)p.hidden=p.dataset.nvPage!==tab;
      show(true);
    }
    function focus(name){
      cam=name;
      for(const b of cams)b.setAttribute('aria-pressed',String(b.dataset.nvCam===cam));
      world.set(cam);
    }
    function hulls(value,save=true){
      layer=value;proxies.setAttribute('aria-pressed',String(layer));
      world.hulls(layer);
      if(c&&save)remember(c,restore(s),layer);
    }
    for(const b of tabs)b.onclick=()=>select(b.dataset.nvTab);
    for(const b of cams)b.onclick=()=>focus(b.dataset.nvCam);
    function projection(){
      const label=c.geometry==='v1'?t('Solid','单块'):t('33.7 mm gap','33.7 mm 间隙');
      $('.nv-inset span').textContent=label+(overhead?' · X–Y':' · Y–Z');
      if(s)cutaway(shot,s,overhead);
    }
    $('.nv-inset').onclick=()=>{
      if(!c||!s)return;
      api.pause();focus('jaw');hulls(true);overhead=!overhead;projection();
    };
    $('.nv-nogl').hidden=world.available;
    proxies.onclick=()=>hulls(!layer);
    select();focus(cam);hulls(new URLSearchParams(location.search).get('draw')==='boxes',false);
    function change(next,cue){
      const target=cue??restore(s);
      remember(next,target,layer);
      api.start(next,!target&&!reduce);
      if(target)api.forwardTo(test(target));
    }
    for(const [start,n,rot,title] of [[300,20,false,t('Fresh holdout','新留出组')],[200,20,false,t('First holdout','初版留出组')],
      [300,5,true,t('Turned 180°','旋转 180°')]]){
      const block=tag(seed,'optgroup');
      block.label=title;
      for(let i=start;i<start+n;i++)block.append(new Option(t('Seed ','种子 ')+i+(rot?' · 180°':''),i+(rot?'r':'')));
    }
    for(const [key,name] of [['v2',t('Final','末版')],['v1',t('Initial','初版')]])policy.add(new Option(name,key));
    for(const [key,name] of [['v2',t('Two lugs','双耳')],['v1',t('Solid','单块')]])geometry.add(new Option(name,key));
    for(const [key,name] of [['',t('Run to…','运行至…')],['vision',t('Locate part','定位工件')],['grip',t('Closed grip','夹爪合拢')],
      ['raised',t('After lift','提起后')],['settle',t('Lowered','落下后')],['end',t('End','结束')]])jump.add(new Option(name,key));
    seed.onchange=()=>change({...c,seed:parseInt(seed.value,10),flip:seed.value.endsWith('r')});
    policy.onchange=()=>change({...c,program:policy.value});
    geometry.onchange=()=>change({...c,geometry:geometry.value});
    jump.onchange=()=>{
      const target=jump.value;jump.value='';
      if(!target)return;
      if(target==='vision')select('rgb');
      if(['grip','raised','settle'].includes(target)){select('arm');focus('jaw')}
      change(c,target);
    };
    compare.onclick=()=>{
      const next=c.geometry==='v1'?{...c,geometry:'v2'}:c.program==='v1'?{...c,program:'v2'}:{...c,program:'v1',geometry:'v1'};
      select('arm');focus('jaw');hulls(true,false);
      const current=restore(s);
      change(next,['grip','raised','settle','end'].includes(current)?current:'grip');
    };
    function configure(){
      seed.value=layoutKey(c);policy.value=c.program;geometry.value=c.geometry;
      bench.dataset.nvProgram=c.program;bench.dataset.nvGeometry=c.geometry;bench.dataset.nvLayout=seed.value;
      const single=c.geometry==='v1',old=c.program==='v1';
      projection();
      $('.nv-tip span').textContent=old?t('−14 mm · grip at 34 mm','偏移 −14 mm · 高度 34 mm'):
        t('+8.5 mm · grip at 36 mm','偏移 +8.5 mm · 高度 36 mm');
      compare.textContent=single?t('Expose gap','打开空槽'):old?t('Retarget lug','改抓内耳'):t('Try initial','对比初版');
      api.note(t('The controller plans once from two native reset images. The browser computes vision, IK, contact physics and scoring. Select the inset to switch projection. Both early hardware attempts failed. The final update is simulation only.',
        '程序开局读取一对原生仿真图，随后开环执行。浏览器重算视觉、逆解、接触和评分。点小图可以切换投影查看夹爪中心。早期两次真机尝试均失败，末版只验证了仿真。')+
        (info.live?'':t(' This browser calculates the full run before review.',' 当前浏览器会先计算整局，再逐步回看。')));
    }
    return {
      files:()=>files,
      byLine:()=>fine,
      delay:()=>fine?245:0,
      ready(d){
        info=d;bench.dataset.nvLive=String(d.live);bench.dataset.nvWebgl=String(world.available);
        for(const el of [seed,policy,geometry,jump])el.disabled=false;
        return current();
      },
      landmark(){return initial?test(initial):null},
      program(next){
        c=next;s=null;events=[];configure();return program(next,t);
      },
      statement(n,path){
        const source=files[path].text.split('\n');
        if(n===64||n===79||n===88){
          const end={64:66,79:84,88:94}[n];
          return source.slice(n-1,end).map(x=>x.trim()).join(' ');
        }
        return source[n-1].trim();
      },
      received(e){
        const row=$('.rv-row[data-pos="'+e.pos+'"]');
        if(events.length!==e.idx||!row||row.dataset.source!==e.file)
          throw Error('SO-101 checkpoint mismatch · '+e.file+' L'+e.pos+' '+e.kind);
        events.push(snapshot(events.at(-1),e));
        if(e.yieldFrame)e.delay=e.kind==='split'?95:e.kind==='images'?360:160;
      },
      value:e=>describe(e,t),
      paint(e){s=e?events[e.idx]:null;show()}
    };
  }});
}
