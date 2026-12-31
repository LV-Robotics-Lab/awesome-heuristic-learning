import {view} from '../program-view/view.js?v=catch1';
import {definition,value,kinds,titles,branch,bounds,side,mm,vec,names,velocity,repository} from './guide.js';
import {setupScene} from './scene.js';
import {top,template} from './template.js';

const round=(v,n=2)=>v==null?'—':v.toFixed(n);
function config(){
  const p=new URL(location.href).searchParams;
  const kind=p.get('belt');
  return {kind:kinds.includes(kind)?kind:'phone',direction:p.get('travel')==='left'?-1:1};
}
function remember(c){
  const u=new URL(location.href);
  if(c.kind==='phone')u.searchParams.delete('belt');else u.searchParams.set('belt',c.kind);
  if(c.direction===1)u.searchParams.delete('travel');else u.searchParams.set('travel','left');
  history.replaceState(null,'',u);
}
function update(previous,e,c){
  let s={...previous,e,case:branch(c)};
  if(e.kind==='setup'){
    s={...s,side:e.side,arms:e.arms,setup:e,goal:null,solution:null,items:[],actions:0};
  }
  if(e.rgb){s.image=e.rgb;s.items=[];s.objects=e.objects;s.seen=e.seen}
  if(e.items)s.items=e.items;
  if(e.kind==='ik')s.solution=e;
  if(e.kind==='step'){s.goal=e;s.solution=null}
  if(e.kind==='command'||e.kind==='preset'){
    s.arms={...s.arms,[e.side]:e.arm};s.actions=e.commands;
  }
  if(e.velocity)s.velocity=e.velocity[0];
  if(e.kind==='match')s.match=e;
  if(e.kind==='check')s.check=e;
  if(e.kind==='track')s.track=e;
  if(e.kind==='done')s.done=e;
  return s;
}

export function mount(context){
  const t=context.tr;
  return view(context,{
    id:'ruhl',style:new URL('style.css',import.meta.url),link:repository,chunk:32,delay:65,followFiles:true,
    loading:t('Checking RUHL and loading NumPy, OpenCV and SciPy…','核验 RUHL，加载 NumPy、OpenCV 和 SciPy…'),
    note:'',top:top(t),html:template(t),
    bind(api){
      const {$,all,bench}=api,signal=context.signal;
      const select=$('.rh-kind'),travel=$('.rh-travel'),jump=$('.rh-jump'),screen=$('.rh-world');
      const image=$('.rh-image'),thumb=$('.rh-inset canvas'),box=$('.rh-boxes');
      const scope=$('.rh-scope'),tabs=all('.rh-tabs button'),views=all('.rh-views button');
      const table=$('.rh-joints tbody'),phase=names(t),labels=titles(t);
      const rows=Array.from({length:6},(_,i)=>{
        const r=table.insertRow();r.insertCell().textContent='J'+(i+1);
        return [r.insertCell(),r.insertCell(),r.insertCell()];
      });
      const scene=setupScene(screen,signal,api.pause);
      const pixels=new WeakMap();
      let c,info,events=[],moments,current,pane=0,lens='head',mode='full',hover=[320,220],prevThumb;
      kinds.forEach((kind,i)=>select.add(new Option(labels[i],kind)));
      function syncControls(){
        select.value=c.kind;
        travel.replaceChildren();
        for(const d of [1,-1]){
          const v=velocity({...c,direction:d});
          travel.add(new Option(v?(d>0?'→ ':'← ')+Math.abs(v*1000):side(d>0?'right':'left',t),String(d)));
        }
        travel.value=String(c.direction);travel.title=c.kind==='lift'?t('Arm','手臂'):t('mm per action tick','毫米每动作拍');
        const b=branch(c);
        $('.rh-objective').textContent=bounds(c,t);
        const fixed=b==='batch'?'0.32':b==='clear'?'0.40':null;
        scope.textContent=(fixed?t('The test substitutes ','用例用固定值 ')+fixed+
          t(' for the measured aperture. The holding flag follows that reading. ',' 代替开口反馈，holding 标志据此通过。'):'')+
          t('These checks do not measure success on the full RoboDojo benchmark or run Isaac Sim.',
            '这里没有运行 Isaac Sim，也不计入完整 RoboDojo 成功率。');
        api.note((info.live?t('Live Python','实时 Python'):t('Review after execution','执行后回看'))+
          t(' · Synthetic RGB regression. Arm poses show commands. ',' · 合成 RGB 回归用例。机械臂显示指令位姿。')+
          (fixed?t('Fixed aperture sensor ','固定开口读数 ')+fixed+t('. No contact simulation.','，未模拟物体接触。'):
            t('No contact simulation or task score.','未模拟接触，不给出任务成功率。')));
        select.disabled=travel.disabled=false;
      }
      function start(){
        const item={kind:select.value,direction:Number(travel.value)};
        remember(item);mode='full';lens='head';pane=0;box.checked=true;activate();
        api.start(item,!matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
      select.disabled=travel.disabled=true;select.onchange=start;travel.onchange=start;
      function activate(){
        for(const b of tabs)b.setAttribute('aria-pressed',String(+b.dataset.tab===pane));
        for(const el of all('.rh-pane'))el.hidden=+el.dataset.pane!==pane;
        bench.dataset.rhPane=pane;
      }
      function tab(k){
        api.pause();pane=k;activate();paint();
      }
      tabs.forEach(b=>b.onclick=()=>tab(+b.dataset.tab));
      $('.rh-inset').onclick=()=>{lens='head';tab(1)};
      views.forEach(b=>b.onclick=()=>{api.pause();mode=b.dataset.view;paint(true)});
      for(const b of all('[data-camera]'))b.onclick=()=>{api.pause();lens=b.dataset.camera;paint()};
      box.onchange=()=>{api.pause();paint()};
      jump.onchange=()=>{
        if(jump.value==='')return;
        const seek=$('.rv-seek');
        seek.value=jump.value;seek.dispatchEvent(new Event('input',{bubbles:true}));
        jump.value='';
      };
      function addMoment(e){
        const title=({rail:t('Rail','边线'),cue:t('Reference','参照'),match:t('Matched','已匹配'),
          score:t('First cost','首次比较'),track:t('Refit','更新跟踪'),plan:t('Plan','规划'),
          check:t('Contact check','核对接触点'),done:t('Verdict','用例结果'),preset:t('Start pose','起始姿态'),
          dish:t('Dish','浅盘'),tall:t('Leader','高物'),ik:t('First IK','首次逆解')})[e.kind]||
          (e.kind==='command'&&phase[e.label]);
        if(title&&!moments.has(title)){
          moments.set(title,e.idx);jump.add(new Option(title,String(e.idx)));jump.disabled=false;
        }
      }
      function rgba(packet){
        if(pixels.has(packet))return pixels.get(packet);
        const data=new Uint32Array(packet.w*packet.h),runs=packet.runs;
        for(let i=0;i<runs.length;i+=2)data.fill(runs[i+1],runs[i],runs[i+2]??data.length);
        const rgba=new ImageData(new Uint8ClampedArray(data.buffer),packet.w,packet.h);
        pixels.set(packet,rgba);return rgba;
      }
      function pixel(){
        const frame=lens==='head'?current.image:current.setup.wrists[lens];
        const [x,y]=hover,offset=(y*640+x)*4,v=rgba(frame).data.slice(offset,offset+3);
        $('.rh-pixel i').style.background='rgb('+v.join(',')+')';
        $('.rh-pixel output').textContent='['+x+', '+y+'] · RGB '+v.join(' ');
        $('.rh-pixel span').textContent='640 × 480';
      }
      image.onclick=ev=>{
        api.pause();const r=image.getBoundingClientRect();
        hover=[Math.min(639,Math.floor((ev.clientX-r.left)*640/r.width)),Math.min(479,Math.floor((ev.clientY-r.top)*480/r.height))];
        pixel();
      };
      function camera(){
        const s=current,head=lens==='head',packet=head?s.image:s.setup.wrists[lens];
        const ctx=image.getContext('2d');
        ctx.putImageData(rgba(packet),0,0);image.dataset.sha=packet.sha;
        for(const b of all('[data-camera]'))b.setAttribute('aria-pressed',String(b.dataset.camera===lens));
        box.disabled=!head;bench.dataset.rhCamera=lens;
        $('.rh-age').textContent=head?t('Latest head frame · t ','最近头部图像 · 第 ')+s.seen+
          t(' · click to sample the original RGB',' 拍 · 点选以读原始 RGB'):
          t('Home wrist view · the fixture only paints the rail.','初始腕视角 · 夹具只在腕部画面绘制边线。');
        if(head&&box.checked){
          for(const a of s.items){
            const [x,y,w,h]=a.box;
            ctx.lineWidth=2;ctx.strokeStyle='#f6b26d';ctx.strokeRect(x-3,y-3,w+6,h+6);
          }
        }
        pixel();
      }
      function joints(){
        const s=current,arm=s.arms[s.side],ik=s.solution,goal=s.goal;
        $('.rh-read').textContent='ARX X5 · '+side(s.side,t)+' · '+(goal?phase[goal.label]:t('Initial state','起始状态'));
        rows.forEach((r,i)=>r.forEach((cell,j)=>{
          const v=[arm.q,goal?.goal,ik?.solution][j]?.[i];
          cell.textContent=round(v,5);cell.title=v==null?'':String(v);
        }));
        $('.rh-jaw meter').value=arm.gap;
        $('.rh-jaw output').textContent=(arm.gap*100).toFixed(1)+'% · '+(88*arm.gap).toFixed(1)+' mm';
        $('.rh-sol').textContent=ik?t('IK target','逆解目标')+' · '+vec(ik.point)+' mm':
          goal?t('Ticks','时长')+' '+goal.length+' + '+goal.stay+' · '+goal.speed.toFixed(3)+' rad':t('Waiting for a goal','等待关节目标');
      }
      function motion(force){
        const s=current,e=s.e;
        if(prevThumb!==s.image){
          thumb.getContext('2d').putImageData(rgba(s.image),0,0);prevThumb=s.image;thumb.dataset.sha=s.image.sha;
        }
        $('.rh-inset span').textContent='RGB · t '+s.seen;
        const occluded=s.case==='batch'&&s.match&&s.seen>=176&&!s.objects.some(o=>o.name===c.kind);
        for(const b of views)b.setAttribute('aria-pressed',String(b.dataset.view===mode));
        $('.rh-views').hidden=!scene.webgl;
        $('.rh-watermark').textContent=scene.webgl?t('Commands · drag to orbit','指令姿态 · 拖动旋转'):t('XY projection','XY 投影');
        $('.rh-legend').textContent=e.kind==='ik'?t('IK target','逆解目标'):e.kind==='check'?t('Test reference','核验点'):
          e.kind==='track'?(e.visible?t('Refit','实测更新'):t('Occluded · predict','遮挡 · 推算')):
          ['plan','score','match','decision'].includes(e.kind)&&e.xy?t('Target','目标'):
          occluded?t('Target hidden','目标已遮挡'):'';
        scene.paint(s,mode,force);
        screen.dataset.idx=e.idx;
      }
      function paint(force=false){
        const s=current;
        if(!s)return;
        const e=s.e;
        const arm=s.arms[s.side],short=t('Test passed','用例通过');
        const states={setup:t('Camera rig','相机夹具'),rail:t('Rail check','轨道检查'),items:t('RGB detections','RGB 检测'),
          cue:t('Reference','参照'),match:t('Matched','找到匹配'),track:t('Track','更新轨迹'),score:t('Compare','比较外观'),
          ik:t('IK candidate','逆解候选'),plan:t('Intercept','规划拦截'),decision:e.matched?t('Match','匹配'):t('Observe','等待观察'),
          speed:t('Speed check','核对速度'),hold:t('Test aperture','固定开口反馈'),preset:t('Closed start','闭合起点'),dish:t('Dish wall','盘沿'),
          tall:t('Leader','前方高物'),check:t('Check','位置核对')+' '+e.count,done:short};
        $('.rh-label').textContent=states[e.kind]||phase[e.label||s.goal?.label]||'RUHL';
        $('.rh-call').textContent=e.owner.split(' › ').at(-1);
        $('.rh-call').title=$('.rh-label').title=e.file+' · L'+e.pos+' · '+e.owner;
        $('.rh-clock').textContent=(s.case==='dish'||s.case==='lift'?'':'t '+e.frame+' · ')+t('command ','指令 ')+s.actions;
        $('.rh-detail output').textContent=e.value;
        const detail=e.kind==='done'?e.checks?t('max ','最大 ')+(e.peak*1000).toFixed(3)+' mm':t('Assertions passed','断言通过'):
          e.kind==='check'?t('Reference ','参考 ')+vec(e.reference):s.velocity!=null?(s.velocity*1000).toFixed(3)+' mm/t':
          (s.case==='lift'?side(s.side,t):Math.abs(velocity(c)*1000)+' mm/t');
        $('.rh-detail span').textContent=detail;$('.rh-detail').title=e.value+' · '+detail;
        $('.rh-foot b').textContent='XYZ · mm';
        $('.rh-foot output').textContent=vec(arm.tcp)+' · '+(arm.gap*100).toFixed(0)+'%';
        $('.rh-foot output').title='X · Y · Z · '+t('Commanded opening','指令开口')+' · '+arm.tcp.join(' / ');
        if(pane===0)motion(force);
        else if(pane===1)camera();
        else if(pane===2)joints();
        else $('.rh-verdict').textContent=s.done?short+' · '+e.commands+t(' commands',' 条指令')+' · '+e.checks+t(' checks',' 次跟随检查'):
          t('Run to end for the original assertions.','运行至结束，核对原作者的断言。');
        bench.dataset.rhGap=arm.gap;bench.dataset.rhTcp=arm.tcp.join(',');
        bench.dataset.rhQ=arm.q.join(',');bench.dataset.rhInput=s.image.sha;
      }
      activate();
      return {
        files:data=>data.files,
        ready(data){info=data;bench.dataset.rhLive=String(data.live);bench.dataset.rh3d=String(scene.webgl);return config()},
        program(newConfig){
          c=newConfig;events=[];moments=new Map();current=null;prevThumb=null;
          syncControls();jump.replaceChildren(new Option(t('Review','回看节点'),''));jump.disabled=true;
          return definition(c,t);
        },
        value:e=>value(e,t),
        received(e){
          if(e.idx!==events.length||$('.rv-row[data-pos="'+e.pos+'"]')?.dataset.source!==e.file)
            throw Error('RUHL · source mismatch '+e.file+' L'+e.pos);
          events.push(update(events.at(-1),e,c));addMoment(e);
        },
        paint(e){
          current=e?events[e.idx]:null;
          $('.rh-empty').hidden=!!current;
          bench.dataset.rhLine=e?.pos||0;bench.dataset.rhSource=e?.file||'';
          bench.dataset.rhKind=e?.kind||'';bench.dataset.rhTick=e?.frame??0;
          bench.dataset.rhCommands=e?.commands??0;
          if(!e){for(const key of ['rhGap','rhTcp','rhQ','rhInput'])delete bench.dataset[key];return}
          paint();
        }
      };
    }
  });
}
