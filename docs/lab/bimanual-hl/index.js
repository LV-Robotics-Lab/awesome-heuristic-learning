import {mountFrame,view} from '../program-view/view.js?v=notes1';
import {programs,github,receive} from './assets.js';
import {askMissing} from './request.js';
import {layout,top} from './layout.js';
import {suite} from './models.js';
import {phase,guide,value} from './guide.js';
import {protocol,folders} from './lines.js';
import {panel as controls,update} from './panel.js';

const params=()=>new URLSearchParams(location.search);
function query(trial){
  const p=params(),id=Number(p.get('layout')??14),release=p.get('revision');
  return {index:Number.isInteger(id)&&id>=0&&id<suite.cases.length?id:14,
    version:trial?'r12':['v1','r12'].includes(release)?release:'r13'};
}
function sync(c,trial,cue,reload=false){
  const url=new URL(location.href),p=url.searchParams;
  for(const k of ['layout','revision','sight','cue'])p.delete(k);
  if(reload)p.delete('rect');
  if(trial)p.set('sight','trial');
  else{p.delete('jpeg');p.delete('ledger');p.set('layout',c.index);p.set('revision',c.version)}
  if(cue)p.set('cue',cue);
  if(reload)location.assign(url.href);else history.replaceState(null,'',url);
}

export async function mount(context){
  const {signal,panel,tr:t}=context;
  const trial=params().get('sight')==='trial',ledger=trial&&params().get('ledger')==='1';
  const rect=params().get('rect')!=='411';
  const turbo=trial&&params().get('jpeg')!=='pillow';
  const note=trial?
    t('Trial 14 · The frozen r12 policy reads the author’s photos and measured arm states. Each command is recomputed locally and compared with the log. No live device is accessed.',
      '实机记录 14 · 冻结的 r12 策略读取作者照片与双臂实测状态，在本机逐条重算并核对指令。不访问设备。'):
    t('Metal braces the box while PiPER releases the latch. Compare r13 and r12 on the same H1.5 model. The 3D camera is for inspection. Select an RGB thumbnail to see a policy input.',
      'Metal 夹稳盒子，PiPER 解锁翻盖。可在同一 H1.5 场景比较 r13 与 r12。3D 视角用于观察，点 RGB 缩略图查看策略收到的图像。');
  const rectLabel=' · minAreaRect '+(rect?'4.13':'4.11')+(trial?' · '+(turbo?'libjpeg-turbo 3.1.3':'Pillow 12.2'):'');
  const spec={
    id:'bimanual-hl',worker:new URL('../program-view/worker.js?v=bi1',import.meta.url),
    style:new URL('style.css',import.meta.url),link:github+'README.md',
    top:top(t,trial),html:layout(t,trial),note:note+rectLabel,
    cycles:true,showInitial:true,followFiles:true,chunk:100,seekChunk:5,delay:22,
    traceNote:t('Python calls are captured at each decision and on sampled physics steps. Step inspects one executed checkpoint in that call. Counts include generator resumes. An image keeps its acquisition time.',
      '每次决策及抽样的物理步均采集 Python 调用。单步逐项查看当次已执行的停点。次数含生成器恢复。照片保留采集时刻。'),
    loading:trial?t('Checking recorded inputs and opening Python…','正在核对输入记录并启动 Python…'):
      t('Opening the two arm models, Python and MuJoCo 3.6.0…','正在加载双臂模型、Python 与 MuJoCo 3.6.0…')
  };
  mountFrame(context,spec);context.onFrame?.();
  const box=panel.querySelector('.rv-wait');
  box.textContent=spec.loading;
  const [files,trialFiles]=await Promise.all([programs(signal,rect,turbo),trial?receive(signal,(j,n)=>{
    box.textContent=t('Checking the author’s input files','正在核对原作者的输入文件')+' · '+j+'/'+n;
  },ledger):null]);
  if(signal.aborted)return;
  if(trialFiles?.missing().length)await askMissing(trialFiles,box,signal,t);
  if(signal.aborted)return;
  const boot={trial,ledger,rect,turbo,data:trialFiles?.data};
  const order=['hl/policy','releases/release_r12','releases/release_sim_v1'].flatMap(name=>
    ['policy.py','parameters.json','perception.py','contact.py','primitives.py','adapter.py'].map(s=>name+'/'+s));
  order.push('hl/arena.py','hl/observation_model.py','hl/physics_audit.py','hl/referee.py','hl/contract.py',
    'sim/lid_scene.py','sim/arms.py','sim/drives.py','sim/solvers/slip_friction.py','hl/scripts/verify_provenance.py',
    'mujoco.py','engine.py',...Object.keys(files));
  const catalog=Object.fromEntries(order.map(path=>[path,files[path]]));
  const lines=Object.fromEntries(Object.entries(catalog).map(([path,f])=>[path,f.text.split('\n')]));
  const task=view(context,{...spec,boot,bind(api){
    const {$,bench}=api,index=$('.bh-index'),version=$('.bh-revision'),jump=$('.bh-jump');
    const marks={
      start:e=>e.key===(trial?'restore':'reset'),camera:e=>e.packet?.images?.length,
      brace:e=>e.phase==='brace',engage:e=>e.phase==='engage',unhook:e=>e.phase==='unhook',
      sweep:e=>e.phase==='sweep',regrip:e=>e.phase==='regrip',proof:e=>e.phase==='proof',
      ...(trial?{mismatch:e=>e.packet?.report?.exact===false}:{collision:e=>e.packet?.state?.collisions>0,
        verdict:e=>e.key==='open'}),
      end:e=>e.last
    };
    let c=query(trial),landmark=Object.hasOwn(marks,params().get('cue'))?params().get('cue'):'',
      rows,positions,last,cache,fine=false,desired=landmark,hit=false,sample;
    function select(){
      version.value=trial?'trial':c.version;
      if(index)index.value=String(c.index);
      jump.value='';
    }
    function restart(ver=c.version,cue='',index=c.index){
      c={...c,index,version:ver};desired=cue;hit=false;sync(c,trial,cue);
      api.start(c,!cue&&!matchMedia('(prefers-reduced-motion: reduce)').matches);
      if(cue)api.forwardTo(marks[cue]);
    }
    const display=controls(api,files,trial,restart);
    version.onchange=()=>{
      if((version.value==='trial')!==trial){
        if(trial)c.version=version.value;
        return sync(c,!trial,'',true);
      }
      restart(version.value);
    };
    if(index){
      const hints={
        0:t('Free lid pull','自由拉盖'),1:t('High brace','高位支撑'),2:t('Slip and opening','打滑与开盖'),
        3:t('Far pad','远端指垫'),4:t('After timeout','超时落稳'),5:t('Corner brace','角部支撑'),
        6:t('Elastic rebound','弹性回弹'),7:t('Latch undercut','倒扣卡滞'),8:t('55 ms CAN gap','CAN 中断 55 毫秒'),
        9:t('Stale telemetry','搬运读数过期'),10:t('Shallow bevel','浅斜面'),
        11:t('Flexible walls','盒壁挤压'),12:t('−8 mm X bias','X 偏差 −8 毫米'),13:t('Wide pose and light','大位姿与照明变化'),
        14:t('Compare three releases','比较三个版本'),22:t('Inspect image evidence','核对图像证据'),
        23:t('Inspect arm contact','核对双臂接触'),31:t('Platform comparison','平台差异'),37:t('Compare brace loss','支撑卸力差异')
      };
      for(const [start,end,label] of [[0,22,t('Golden cases','回归开局')],[22,38,t('Development','开发集')]]){
        const group=tagGroup(label);
        for(let j=start;j<end;j++){
          const x=suite.cases[j],o=new Option('#'+j+' · '+(hints[j]?hints[j]+' · ':'')+t('Seed ','种子 ')+x.seed,j);
          o.title=x.label;
          group.append(o);
        }
      }
      function tagGroup(name){
        const el=document.createElement('optgroup');el.label=name;index.append(el);return el;
      }
      index.onchange=()=>{c.index=+index.value;restart()};
    }
    jump.add(new Option(t('Run to…','运行至…'),''));
    for(const key of Object.keys(marks))jump.add(new Option(({start:t('Start','起点'),camera:t('First RGB','首幅图像'),
      mismatch:t('First mismatch','首次差异'),collision:t('Arm collision','双臂相撞'),verdict:t('Judge','判定条件'),
      end:t('Result','最终结果')})[key]||phase(key,t),key));
    jump.onchange=()=>{
      if(!jump.value)return;
      desired=jump.value;hit=false;sync(c,trial,desired);
      api.note(note+rectLabel);
      if(!api.seekTo(marks[desired]))api.note(t('That event was absent in this run.','本局未出现所选事件。'));
    };
    const fineBtn=$('.bh-line');
    fineBtn.onclick=()=>{
      fine=!fine;fineBtn.setAttribute('aria-pressed',String(fine));
      fineBtn.title=fine?t('Play each checkpoint','逐项播放停点'):t('Follow the motion','跟随动作播放');
    };
    const one=$('.bh-one');
    if(one)one.onclick=()=>{
      if(!last||last.e!==sample||last.e.last||$('.step').disabled||api.playing())return;
      api.pause();api.check({single:true});api.forwardTo(e=>e.key==='audit'||e.key==='ack');
    };
    return {
      files:()=>catalog,
      ready(info){
        if(boot.data)for(const key of Object.keys(boot.data))delete boot.data[key];
        bench.dataset.bimanual=trial?'recorded':'simulation';display.ready(info);
        for(const node of [index,version,jump])if(node)node.disabled=false;
        select();return c;
      },
      program(next){
        c=next;last=sample=null;cache=new WeakMap();rows=protocol(c.version,trial);positions=Object.values(rows);
        display.boot(c);select();api.note(note+rectLabel);
        return guide(t,rows,c.version,trial);
      },
      landmark(){return marks[landmark]||null},
      byLine:()=>fine,delay:()=>fine?190:15,
      statement:(n,path)=>lines[path][positions[n-1].line-1].trim(),
      sourceLine:n=>positions[n-1].line,
      value:e=>value(e,e.packet||last?.packet,t),
      received(e){
        const row=$('.rv-row[data-pos="'+e.pos+'"]'),ref=rows[e.key];
        if(row?.dataset.source!==ref.file||Number(row.dataset.number)!==ref.line)throw Error('Unexpected line · '+e.key);
        last=update(last,e);cache.set(e,last);
      },
      paint(e){
        const s=e?cache.get(e):null;sample=e;
        if(e&&desired&&marks[desired]?.(e))hit=true;
        if(e?.last&&desired&&!hit)api.note(t('This run ended without reaching the selected event.','本局结束前未出现所选事件。'));
        Object.assign(bench.dataset,{operation:e?.key||'',cycle:e?.cycle??'',phase:s?.phase||'',
          layout:trial?'trial':String(c.index),revision:c.version,steps:s?.state?.steps??'',
          angle:s?.state?.lid??'',armCollisions:s?.state?.collisions??'',verdict:e?.last?s.report?.error?'key-error':s.report?.passed?'pass':'fail':''});
        if(one)one.disabled=!(e&&last?.e===e&&!e.last&&e.key==='audit');
        display.show(s);
      }
    };
  }});
  context.onFrame?.();
  return task;
}
