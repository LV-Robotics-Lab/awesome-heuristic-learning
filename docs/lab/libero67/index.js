import {mountFrame,view} from '../program-view/view.js?v=novak1';
import {home,sources,receive} from './assets.js';
import {askMissing} from './request.js';
import {top,layout,cover,jumpOptions} from './layout.js';
import {program,summary} from './guide.js';
import {panel as instruments,update} from './panel.js';
import {locations} from './lines.js';

const cues={
  start:e=>e.kind==='init'||e.kind==='initDemo',
  vision:e=>e.kind==='targets', push:e=>e.kind==='force'&&e.push,
  retry:e=>e.kind==='retry',basket:e=>e.kind==='force'&&e.push?.type==='basket',
  follow:e=>e.kind==='shiftBasket',release:e=>e.kind==='servo'&&e.phase==='release',end:e=>e.last
};
function config(j,push,freeze){
  return {j,push,freeze,mode:push+(freeze?'-frozen':'')};
}
function query(){
  const a=new URLSearchParams(location.search),j=Number(a.get('layout')),k=a.get('push');
  return config(Number.isInteger(j)&&j>=30&&j<50?j:48,
    ['none','item','basket'].includes(k)?k:'both',a.get('sight')==='frozen');
}
function updateUrl(c,demo,cue,change=false){
  const next=new URL(location.href),q=next.searchParams;
  for(const k of ['layout','push','sight','cue'])q.delete(k);
  if(c.j!==48)q.set('layout',c.j);
  if(c.push!=='both')q.set('push',c.push);
  if(demo||c.freeze)q.set('sight',demo?'demo':'frozen');
  if(cue&&cue!=='start')q.set('cue',cue);
  if(change)location.assign(next.href);else history.replaceState(null,'',next);
}

export async function mount(context){
  const {panel,signal,tr:t}=context;
  const params=new URLSearchParams(location.search),demo=params.get('sight')==='demo';
  const initial=params.get('cue');
  const note=demo?t('Author’s lossless recording. Recompute controls on the requested camera frames and measured poses. No physics runs in this mode.',
      '原作无损记录。按相机请求和实测位姿重新计算指令。本模式不推进物理。'):
    t('Pick up the cream cheese and place it in the basket. One LIBERO-Object task, twenty starts. Move both in #48 to see the retry, or move just the basket and compare live RGB with frame 0.',
      '把奶油奶酪放进篮子。这里有原版 LIBERO-Object 一项任务的二十个开局。第 48 局可移动两者看重抓，或只拖篮子对比实时画面与首帧。');
  const spec={
    id:'libero-67kb',worker:new URL('../program-view/worker.js?v=l671',import.meta.url),
    style:new URL('style.css',import.meta.url),link:home,
    cycles:true,showInitial:true,followFiles:true,chunk:96,seekChunk:30,delay:22,
    top:top(t,demo),html:layout(t,demo),note,
    traceNote:t('These are executed checkpoints. Inside one Python call, step through captured branches and returns before applying the action. × counts selected Python frame entries and generator resumes on the same path. Each arm command spans 25 substeps.',
      '这里展示已执行的停点。单次 Python 调用内可查看实际经过的分支和返回值，然后才应用指令。× 统计同一路径的选定函数进入和生成器恢复次数。实跑时每条指令对应 25 个物理子步。'),
    loading:demo?t('Opening the lossless sequence and Python…','正在打开无损序列和 Python…'):
      t('Loading Python, OpenCV, MuJoCo 3.3.1 and the two cameras…','正在加载 Python、OpenCV、MuJoCo 3.3.1 和双相机…')
  };
  mountFrame(context,spec);
  context.onFrame?.();
  const box=panel.querySelector('.rv-wait');
  const progress=cover(box,t,demo,'');
  const msg=demo?t('Checking the author’s visual bank and recorded inputs','校验原作视觉模板及记录输入'):
    t('Loading and checking the original object models and images · 47 MB','读取并核验原始模型和图像 · 47 MB');
  progress.textContent=msg;
  const cancel=new AbortController();
  signal.addEventListener('abort',()=>cancel.abort(),{once:true});
  const local=document.createElement('button');
  local.textContent=t('Read matching local files','选择本机原件');
  local.onclick=()=>{cancel.abort();local.disabled=true};
  box.append(local);
  const [files,loader]=await Promise.all([sources(signal),receive(demo,signal,(n,m)=>{
    progress.textContent=msg+' · '+n+'/'+m;
  },cancel.signal)]);
  if(signal.aborted)return;
  if(loader.need().length)await askMissing(loader,box,signal,t,demo);
  if(signal.aborted)return;
  const boot={data:loader.data,demo};
  const order=['policy/agent.py','policy/priors.json','benchmark/controller.py',
    'benchmark/simulation.py','benchmark/assess.py','benchmark/protocol.py','benchmark/shove.py',
    'benchmark/cases.py','robosuite/controllers/osc.py','robosuite/controllers/base_controller.py',
    'robosuite/utils/control_utils.py','robosuite/utils/transform_utils.py',
    'robosuite/controllers/config/osc_pose.json','libero/site_object.py','demo.py','cell.py',
    'experiment.py','LICENSE','NOTICE.md','libero/LICENSE','robosuite/LICENSE'];
  const catalog=Object.fromEntries(order.map(k=>[k,files[k]]));
  const snippets=Object.fromEntries(order.map(k=>[k,files[k].text.split('\n')]));
  const spans={'benchmark/simulation.py:106':109};
  const at=n=>locations[Object.keys(locations)[n-1]];
  return view(context,{...spec,boot,bind(api){
    const {$,bench}=api;
    const mode=$('.l67-mode'),index=$('.l67-j'),push=$('.l67-push'),jump=$('.l67-jump'),slow=$('.l67-fine');
    let c=query(),last=null,cache=new WeakMap(),fine=false,landmark=initial,found=false;
    let desiredCue='';
    function allowed(k){
      if(!Object.hasOwn(cues,k))return false;
      if(demo)return !['push','basket'].includes(k);
      if(k==='push')return c.push!=='none';
      if(k==='basket')return c.push==='both'||c.push==='basket';
      if(k==='follow')return !c.freeze&&(c.push==='both'||c.push==='basket');
      return true;
    }
    function select(){
      mode.value=demo?'demo':c.freeze?'frozen':'live';
      if(index)index.value=String(c.j);
      if(push)push.value=c.push;
      jump.replaceChildren(new Option(t('Run to…','运行至…'),''));
      for(const [key,en,zh] of jumpOptions)if(allowed(key))jump.add(new Option(t(en,zh),key));
      jump.value=allowed(landmark)?landmark:'';
    }
    function restart(next,k){
      c=next;landmark=k||'';updateUrl(c,demo,k);
      api.start(next,!k&&!matchMedia('(prefers-reduced-motion: reduce)').matches);
      if(k)api.forwardTo(cues[k]);
    }
    const screen=instruments(api,demo,()=>restart(config(c.j,c.push,!c.freeze),'end'));
    if(index)for(let n=30;n<=49;n++)index.add(new Option('#'+n,n));
    mode.value=demo?'demo':c.freeze?'frozen':'live';
    mode.onchange=()=>{
      const next=config(c.j,c.push,mode.value==='frozen');
      if((mode.value==='demo')!==demo)return updateUrl(next,!demo,'',true);
      restart(next,'');
    };
    if(push)push.onchange=()=>restart(config(c.j,push.value,c.freeze),'');
    if(index)index.onchange=()=>restart(config(Number(index.value),c.push,c.freeze),'');
    jump.onchange=()=>{
      if(!jump.value)return;
      desiredCue=jump.value;found=false;
      api.note(note);updateUrl(c,demo,desiredCue);
      if(!api.seekTo(cues[desiredCue]))api.note(t('This event did not occur in this run.','这一局未发生所选事件。'));
    };
    slow.onclick=()=>{
      fine=!fine;slow.setAttribute('aria-pressed',String(fine));
    };
    return {
      files:()=>catalog,
      ready(info){
        // The worker has its own copy. Drop the large transport buffers.
        for(const key of Object.keys(boot.data))delete boot.data[key];
        screen.ready(info);bench.dataset.liberoMode=demo?'recording':'simulation';
        for(const node of [mode,index,push,jump])if(node)node.disabled=false;
        select();
        return c;
      },
      landmark(){return allowed(landmark)?cues[landmark]:null},
      program(next){
        c=next;last=null;cache=new WeakMap();
        desiredCue=allowed(landmark)?landmark:'';
        found=false;screen.boot(next);select();landmark='';api.note(note);
        return program(demo,t);
      },
      byLine:()=>fine,
      delay:()=>fine?280:22,
      sourceLine:n=>at(n)[1],
      statement(n,path){
        const i=at(n)[1];
        return snippets[path].slice(i-1,spans[path+':'+i]||i).map(s=>s.trim()).join(' ');
      },
      value:e=>summary(e,t),
      received(e){
        const [path,i]=locations[e.kind];
        const row=$('.rv-row[data-pos="'+e.pos+'"]');
        if(!row||row.dataset.source!==path||Number(row.dataset.number)!==i)
          throw Error('LIBERO execution line mismatch · '+e.kind);
        last=update(last,e,c);
        cache.set(e,last);
      },
      paint(e){
        const s=e?cache.get(e):null;
        if(desiredCue&&e&&cues[desiredCue]?.(e))found=true;
        if(e?.last&&desiredCue&&!found)api.note(t('This event did not occur. The final result is shown.','所选事件未发生，显示本局最终结果。'));
        bench.dataset.operation=e?.kind||'';
        bench.dataset.cycle=e?.cycle??'';
        bench.dataset.phase=s?.phase||'';
        bench.dataset.force=s?.push?.type||'';
        bench.dataset.layout=demo?'recording':String(c.j);
        bench.dataset.condition=c.mode;
        bench.dataset.verdict=e?.last?demo?'verified':e.result.success?'pass':'fail':'';
        screen.show(s,c);
      },
      report:reply=>screen.report(reply)
    };
  }});
}
