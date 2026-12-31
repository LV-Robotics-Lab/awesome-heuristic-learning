import {view} from '../program-view/view.js?v=so101';
import {repository,definition,details,title,part,count,fmt,vec} from './guide.js';
import {top,template} from './template.js';
import {viewer} from './scene.js';
import {summaries} from './reference.js';

const modes=['swap','stack'],options={swap:[-1,.15,.25,.4],stack:[2,0,3,5]};
const seeds=mode=>mode==='swap'?20:24;
const rad=180/Math.PI;
function settings(){
  const q=new URL(location.href).searchParams,mode=q.get('task')==='stack'?'stack':'swap';
  const n=Number(q.get('seed')),v=mode==='swap'?'gap':'drift';
  const value=q.has(v)?Number(q.get(v)):NaN;
  return {mode,seed:Number.isInteger(n)&&n>=0&&n<seeds(mode)?n:0,
    param:options[mode].includes(value)?value:options[mode][0]};
}
function remember(c){
  const url=new URL(location.href);
  for(const k of ['seed','task','drift','gap'])url.searchParams.delete(k);
  if(c.mode==='stack')url.searchParams.set('task','stack');
  if(c.seed)url.searchParams.set('seed',c.seed);
  if(c.param!==options[c.mode][0])url.searchParams.set(c.mode==='stack'?'drift':'gap',c.param);
  history.replaceState(null,'',url);
}
function sampled(last,e){
  const s={...last,e};
  if(e.kind==='setup'){
    s.scene=e.scene;s.offset=e.offset;s.config=e.config;s.transform=e.transform;s.placed=false;s.round=0;s.frames={};
  }
  if(e.pose){
    s.pose=e.pose;s.contacts=e.contacts;s.targets={};
    for(const n of ['gripper','slots','bar','peg','flat','tall']){
      const k=s.scene.names.indexOf(n);
      if(k>=0)s.targets[n]=e.pose.pos.slice(k*3,3*k+3);
    }
  }
  if(e.kind==='layout'){
    s.placed=true;s.round=e.round;s.fault=null;s.ring=null;s.frames={};s.photo=null;s.estimate=null;s.stage=null;s.result=null;
  }
  if(e.kind==='camera'){s.frames={...s.frames,[e.camera]:e};s.photo=e}
  if(e.kind==='seen')s.estimate=e.estimate;
  if(e.kind==='sense')s.read=e;
  if(e.kind==='command')s.write=e;
  if(e.ring)s.ring=e.ring;
  if(e.kind==='fault')s.fault=e.reason;
  if(e.result)s.result=e.result;
  if(!['sense','command','step','camera'].includes(e.kind))s.stage=e;
  return s;
}
function status(s,t){
  if(s.e.kind==='camera')return details(s.e,t);
  if(s.e.kind==='done')return count(s.e.result,t);
  const active=s.stage;
  if(!active)return 'SO-101';
  const label=title(active.kind,t);
  if(active.kind==='scoop')return label+' · '+part(active.ring,t)+' #'+active.attempt;
  if(active.kind==='aim')return label+' · '+part(active.side,t)+' #'+active.attempt;
  if(active.kind==='pick')return label+' · '+part(active.ring,t);
  return label;
}
function key(c){return c.mode+'-'+c.seed+(c.param===options[c.mode][0]?'':'-'+c.param)}
function verdict(r,t){
  if(!r)return '—';
  return r.map(row=>row.ok?t('pass','通过'):t('fail','失败')).join(' · ');
}
function showScore(s,c,t){
  const ref=summaries[key(c)],finished=s.e.kind==='done';
  const a=t('Here','本次')+' '+(finished?verdict(s.result,t):t('running','运行中'));
  return ref?a+'   /   '+t('Native','原生')+' '+verdict(ref.native,t):a;
}
function dimensions(s,c,t){
  const q=s.config;
  const friction=t('Mat μ ','垫面摩擦系数 ')+fmt(q.desk,3)+' · '+t('Grip μ ','夹持摩擦系数 ')+fmt(q.grip_friction,3);
  if(c.mode==='swap')return [
    t('Slot ','槽 ')+q.slot.join(' × ')+' mm   '+t('Bar ','长条 ')+q.bar.join(' × ')+' mm',
    t('Slot centers Y ','两槽中心 Y ')+q.left+' / '+q.right+' mm · '+t('Box mass ','槽盒质量 ')+fmt(q.box_g,2)+' g',friction
  ].join('\n');
  return [
    t('Post / hole ','柱径 / 孔径 ')+q.post+' / '+q.hole+' mm · '+t('Radial gap ','单侧间隙 ')+fmt((q.hole-q.post)/2)+' mm',
    t('Ring bottoms ','环底目标高度 ')+q.base+' / '+(q.base+q.stride)+' mm · '+fmt(q.density)+' kg/m³',
    friction+' · '+t('Ring μ ','环件摩擦系数 ')+fmt(q.friction,3)
  ].join('\n');
}
function position(s,c,t){
  if(!s.placed)return t('Before random layout','尚未随机摆放');
  const {targets:p}=s;
  if(c.mode==='stack'){
    const name=s.ring||'flat',q=p[name],a=p.peg;
    return part(name,t)+' · '+t('post ΔXY','距柱轴')+' '+fmt(1000*Math.hypot(a[0]-q[0],a[1]-q[1]))+
      ' mm · Z '+fmt(q[2]*1000-s.config.table)+' mm';
  }
  const i=s.scene.names.indexOf('slots')*9,m=s.pose.rot;
  const delta=Array.from(p.bar,(v,k)=>1000*(v-p.slots[k]));
  const axis=j=>delta[0]*m[i+j]+delta[1]*m[i+3+j]+delta[2]*m[i+6+j];
  return t('Bar in box','长条相对槽盒')+' · Y '+fmt(axis(1),2)+' · '+t('floor ΔZ','离槽底')+' '+fmt(axis(2)-s.config.bar[2]/2-s.config.box[2]+s.config.slot[2],2)+' mm';
}
export function mount(context){
  const t=context.tr;
  return view(context,{
    id:'so101',style:new URL('style.css',import.meta.url),link:repository,chunk:288,seekChunk:12,
    cycles:true,showInitial:true,followFiles:true,delay:11,
    top:top(t),html:template(t),note:'',
    loading:t('Loading the SO-101 meshes, Python, OpenCV and MuJoCo…','加载 SO-101 网格、Python、OpenCV 与 MuJoCo…'),
    traceNote:t('One cycle groups a read, a motor command and ten MuJoCo steps. The call list counts selected Python entries since the last stop. Select a row to inspect its exact simulated time.',
      '每周期包含一次读取、一条舵机指令和十次 MuJoCo 积分。调用列表统计上次停点以来选定 Python 函数的实际进入次数。点选一行可回看对应时刻。'),
    bind(api){
      const {$,all,signal,bench}=api;
      const stage=viewer($('.so-view'),signal,api.pause);
      const mode=$('.so-mode'),param=$('.so-param'),seed=$('.so-seed'),jump=$('.so-jump');
      const inset=$('.so-inset'),thumb=$('.so-inset canvas'),color=$('.so-paint');
      const image=$('.so-window canvas'),px=$('.so-pixels'),ctx=image.getContext('2d',{willReadFrequently:true});
      const panes=all('[data-so-pane]'),tabs=all('[data-so-tab]'),lenses=all('[data-so-cam]'),poses=all('[data-so-view]');
      const labels=[t('Pan','底座'),t('Shoulder','肩'),t('Elbow','肘'),t('Pitch','腕俯仰'),t('Roll','腕转'),t('Claw','夹爪')];
      const rows=labels.map((n,i)=>{
        const row=$('.so-servo tbody').insertRow();
        row.insertCell().textContent=(i===5?'':'J'+(i+1)+' ')+n;
        return [row.insertCell(),row.insertCell(),row.insertCell(),row.insertCell()];
      });
      let c,info,current,states=[],tab='world',lens='latest',pose='overview',tint=true,hover=[640,360];
      const loads=new Map();
      const selected=()=>current?.frames[lens]||(lens==='latest'?current?.photo:null);
      const lensName=name=>name==='top'?t('Overhead','顶视'):t('Wrist','腕视');
      function pixel(){
        if(image.hidden)return;
        const [x,y]=hover,rgb=ctx.getImageData(x,y,1,1).data;
        px.querySelector('i').style.background='rgb('+rgb.slice(0,3).join(',')+')';
        px.querySelector('output').textContent='('+x+', '+y+')   BGR '+[rgb[2],rgb[1],rgb[0]].join(' ');
        px.querySelector('small').textContent='SHA '+(selected()?.digest.slice(0,10)||'');
        px.title=selected()?.digest||'';
      }
      image.onpointerdown=e=>{
        api.pause();
        const r=image.getBoundingClientRect();
        hover=[Math.min(1279,Math.max(0,Math.floor((e.clientX-r.left)*1280/r.width))),
          Math.min(719,Math.max(0,Math.floor((e.clientY-r.top)*720/r.height)))];
        pixel();
      };
      async function photo(canvas,ev){
        if(loads.get(canvas)===ev)return;
        loads.set(canvas,ev);
        const full=canvas===image;
        canvas.hidden=true;delete canvas.dataset.sha;
        if(!full)inset.hidden=true;
        else {$('.so-window span').hidden=!!ev;px.hidden=!ev}
        if(!ev)return;
        const bitmap=await createImageBitmap(new Blob([ev.image],{type:'image/png'}),{colorSpaceConversion:'none'});
        if(signal.aborted||loads.get(canvas)!==ev){bitmap.close();return}
        canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
        bitmap.close();canvas.hidden=false;canvas.dataset.sha=ev.digest;
        if(!full){
          inset.hidden=false;
          inset.querySelector('span').textContent=lensName(ev.camera)+' · '+fmt(ev.stamp,2)+' s';
        }else pixel();
      }
      function pictures(){
        const shot=selected();
        $('.so-cameras output').textContent=shot?'#'+shot.number+' · '+fmt(shot.stamp,2)+' s':'—';
        photo(image,shot||null).catch(api.fail);
      }
      function motors(s){
        rows.forEach((row,i)=>{
          [s.read?.encoder[i],s.write?.ref[i],s.write?.goal[i],s.pose.q[i]*rad].forEach((v,k)=>{
            row[k].textContent=fmt(v,2)+(v!=null&&i===5&&k<3?'%':'');
          });
        });
        $('.so-bias').textContent=t('Sag compensation','下垂补偿')+' °   '+vec(s.write?.correction,2);
        $('.so-torque').textContent=t('Last command','上一条指令')+' rad   '+vec(s.write?.ctrl,3);
        $('.so-zero').textContent=t('Zero error','零点误差')+' °   '+vec(s.offset);
      }
      function diagnosis(s){
        const ref=summaries[key(c)];
        $('.so-test h4').textContent=showScore(s,c,t);
        const text=s.result?.map((r,i)=>{
          const status=(r.ok?'✓ ':'× ')+(c.mode==='swap'?part(r.from,t)+' → '+(r.held?t('still held','仍在夹持'):r.now?part(r.now,t):t('unseated','未入槽')):r.on.map(n=>part(n,t)).join(' → '));
          const claim=c.mode==='swap'?(r.claimed?t('yes','是'):t('no','否')):r.claimed+'/2';
          return '#'+(s.result.length===1?s.round:i+1)+'  '+status+'   ·   '+t('Controller','程序自判')+' '+claim+
            '   ·   '+r.seconds+' s'+(r.why?'\n'+r.why:'');
        }).join('\n')||s.fault||t('Run to the end to evaluate the physical placement.','运行到结束，查看物理摆放结果。');
        $('.so-scores').textContent=text;
        $('.so-physical').textContent=position(s,c,t)+' · '+s.contacts+t(' contacts',' 个接触点');
        $('.so-physics').textContent=dimensions(s,c,t);
        $('.so-limit').textContent=(ref?t('Independent Chrome check','独立 Chrome 核验')+' '+verdict(ref.browser,t)+
          ' · '+t('Chrome / native cycles ','Chrome / 原生周期 ')+ref.ticks.join(' / ')+'. ':
          t('No saved comparison for this setting. ','本设置未附独立对照。'))+
          t('The original and browser runs can take different contact paths.','原生与浏览器的接触轨迹可能分叉。')+
          (c.mode==='swap'?t(' The score counts only attempted layouts.',' 只计入本组实际尝试的布局。'):'');
        $('.so-example').hidden=c.mode!=='swap';
        $('.so-example').textContent=c.param===.15&&c.seed===13?
          t('Restore 1 mm · seed 0','恢复 1 毫米 · 种子 0'):t('Try a tight fit · 0.15 mm · seed 13','试试紧配合 · 0.15 毫米 · 种子 13');
        $('.so-version').textContent='Python '+info.versions[0]+' · NumPy '+info.versions[1]+' · OpenCV '+info.versions[2]+' · MuJoCo '+info.versions[4];
      }
      function paint(force=false){
        const s=current;
        $('.so-board').classList.toggle('so-empty',!s);
        if(!s){
          $('.so-bar strong').textContent='SO-101';
          for(const k of ['.so-bar span','.so-bar output','.so-result b','.so-result output','.so-bottom span'])$(k).textContent='';
          for(const key of ['soImage','soSource','soLine','soQ','soTime','soCycle'])delete bench.dataset[key];
          bench.dataset.soTick='0';bench.dataset.soKind='';return;
        }
        const e=s.e;
        $('.so-bar strong').textContent=status(s,t);
        $('.so-bar span').textContent=(c.mode==='swap'&&s.round?t('Layout ','布局 ')+s.round+' · ':'')+'#'+e.cycle;
        $('.so-bar output').textContent=fmt(e.time,3)+' s';
        const measure=position(s,c,t);
        $('.so-bottom span').textContent=measure;$('.so-bottom span').title=measure;
        const done=e.kind==='done';
        $('.so-result b').textContent=done?t('Final','终态'):title(e.kind,t);
        const result=done?showScore(s,c,t):details(e,t);
        $('.so-result output').textContent=result;$('.so-result output').title=result;
        $('.so-result').dataset.result=done?(e.result.every(v=>v.ok)?'pass':'fail'):'';
        bench.dataset.soTick=e.tick;bench.dataset.soCycle=e.cycle;bench.dataset.soKind=e.kind;bench.dataset.soLine=e.pos;
        bench.dataset.soTime=e.time;bench.dataset.soSource=e.file;bench.dataset.soQ=s.pose.q.slice(0,6).join(',');
        bench.dataset.soImage=s.photo?.digest||'';
        if(tab==='world'){stage.paint(s,force);photo(thumb,s.photo||null).catch(api.fail)}
        else if(tab==='camera')pictures();
        else if(tab==='servo')motors(s);
        else diagnosis(s);
      }
      function activate(){
        for(const p of panes)p.hidden=p.dataset.soPane!==tab;
        for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.soTab===tab));
        for(const b of lenses)b.setAttribute('aria-pressed',String(b.dataset.soCam===lens));
        for(const b of poses)b.setAttribute('aria-pressed',String(b.dataset.soView===pose));
        color.setAttribute('aria-pressed',String(tint));paint(true);
      }
      for(const b of tabs)b.onclick=()=>{tab=b.dataset.soTab;activate()};
      for(const b of lenses)b.onclick=()=>{lens=b.dataset.soCam;activate()};
      for(const b of poses)b.onclick=()=>{pose=b.dataset.soView;stage.set(pose);activate()};
      color.onclick=()=>{tint=!tint;stage.shade(tint);activate()};
      inset.onclick=()=>{api.pause();tab='camera';lens='latest';activate()};
      $('.so-no-gl').hidden=stage.available;
      mode.add(new Option(t('Slot swap','槽位互换'),'swap'));
      mode.add(new Option(t('Ring stack','双环套柱'),'stack'));
      function configure(){
        const swap=c.mode==='swap';
        mode.value=c.mode;
        seed.replaceChildren(...Array.from({length:seeds(c.mode)},(_,i)=>new Option(t('Seed ','种子 ')+i,i)));seed.value=String(c.seed);
        param.replaceChildren(...options[c.mode].map(v=>new Option((swap?t('Gap ','间隙 '):t('Drift ','漂移 '))+(v===-1?1:v)+' mm',v)));
        param.value=String(c.param);
        jump.replaceChildren(new Option(t('Jump to…','跳至…'),''),new Option(t('Next photo','下次取图'),'camera'),
          new Option(t('Next wrist view','下次腕视'),'wrist'),new Option(t('Next grip','下次抓取'),swap?'grasp':'pick'),
          new Option(t('Next insertion','下次插入'),swap?'aim':'scoop'),new Option(t('Next verdict','下次判定'),swap?'scored':'placed'));
        $('.so-rule').textContent=swap?
          t('The bar must reach the other slot. The evaluator checks longitudinal and lateral errors below 2 mm, height error below 1.2 mm, tilt below 6°, box lift below 1 mm and box tilt below 2°.',
            '长条必须换到对侧槽。纵向与横向误差各小于 2 毫米，高差小于 1.2 毫米，倾斜小于 6°，槽盒离桌小于 1 毫米且倾斜小于 2°。'):
          t('Place the flat ring then the tall ring. The base must be within 1.5 mm of the table and tilt at most 3°. Each ring must be less than 2 mm off axis, 1.5 mm off its expected height and 7° from upright.',
            '先放扁环，再放高环。底座偏离桌面不超过 1.5 毫米、倾斜不超过 3°。各环偏轴小于 2 毫米，高差小于 1.5 毫米，倾角小于 7°。');
        api.note(t('The released local policy reads simulated overhead and wrist images. Color highlights affect only this 3D view. Earlier hardware reports cover a different code revision.',
          '公开版规则程序读取仿真顶视和腕视图像。零件着色只影响三维观察视图。早期真机成绩来自另一版本。')+
          (info.live?'':t(' This browser computes a whole run before showing the steps.',' 当前浏览器先执行整局，再显示可回看的步骤。')));
      }
      function change(){
        const next=mode.value;
        const value={mode:next,seed:Math.min(+seed.value,seeds(next)-1),param:next===c.mode?+param.value:options[next][0]};
        remember(value);api.start(value);
      }
      $('.so-example').onclick=()=>{
        const baseline=c.param===.15&&c.seed===13;
        const value={mode:'swap',seed:baseline?0:13,param:baseline?-1:.15};
        tab='world';pose='near';stage.set(pose);activate();remember(value);api.start(value);
      };
      mode.onchange=seed.onchange=param.onchange=change;
      jump.onchange=()=>{
        const k=jump.value;jump.value='';
        if(k)api.forwardTo(e=>k==='wrist'?e.kind==='camera'&&e.camera==='wrist':e.kind===k);
      };
      activate();
      return {
        files:d=>d.files,
        ready(d){info=d;bench.dataset.soLive=String(d.live);bench.dataset.soWebgl=String(stage.available);return settings()},
        program(next){
          c=next;current=null;states=[];configure();return definition(c,t);
        },
        received(e){
          if(e.idx!==states.length||$('.rv-row[data-pos="'+e.pos+'"]')?.dataset.source!==e.file)
            throw Error('SO-101 checkpoint mismatch · '+e.file+' L'+e.pos+' '+e.kind);
          states.push(sampled(states.at(-1),e));
          if(e.yieldFrame)e.delay=e.kind==='camera'?330:170;
        },
        value:e=>details(e,t),
        paint(e){current=e?states[e.idx]:null;paint()}
      };
    }
  });
}
