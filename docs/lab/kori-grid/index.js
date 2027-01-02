import {view} from '../program-view/view.js';
import {action,file,line,glossary,goal,item,read} from './guide.js';
import {update,draw} from './room.js';
const id='kori-grid';
const root='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/methods/';
const short=['maze','box','corridor','boss','sequence','unlock','blocked','key','place'];
const order=[6,3,4,5,7,8,1,0,2];
const isDoor=e=>e.pos===52&&(e.label==='unlock'||e.label==='open door');
function mission(s,t){
  if(t(1,0))return s[0].toUpperCase()+s.slice(1);
  const terms={'go to':'走到','pick up':'拿起','put':'把','next to':'放到旁边，靠近',
    'open':'打开','in front of you':'前方的','behind you':'身后的','on your left':'左边的',
    'on your right':'右边的','and':'和','key':'钥匙','ball':'球','box':'箱子','door':'门',
    red:'红色',green:'绿色',blue:'蓝色',purple:'紫色',yellow:'黄色',grey:'灰色','a':'','the':''};
  const translate=part=>part.replace(/go to|pick up|next to|in front of you|behind you|on your left|on your right|\w+/g,k=>terms[k]??k)
    .replaceAll(' ','').replace(/([红绿蓝紫黄灰]?色?[钥匙球箱子门]+)(前方的|身后的|左边的|右边的)/g,'$2$1')
    .replace(/把(.*?)放到旁边，靠近(.*?)(和|$)/g,'把$1放到$2旁边$3');
  return (s.includes(' after you ')?s.split(' after you ').reverse():s.split(', then ')).map(translate).join('，再');
}

export function mount(context){
  const {tr:t}=context;
  view(context,{
    id,style:new URL('./style.css',import.meta.url),worker:new URL('./worker.js',import.meta.url),
    cycles:true,followFiles:true,cyclesPerFrame:1,showInitial:true,chunk:192,seekChunk:48,
    loading:t('Loading MiniGrid, BabyAI and the Python policies…','加载 MiniGrid、BabyAI 环境与 Python 策略…'),
    note:t('The robot can carry one item. It sees seven cells across and six ahead. Compare V1 and V3 on the same blocked door. You can switch from the whole room to what the robot sees or remembers.',
      '机器人一次只能拿一件物品，视野横向 7 格，向前 6 格。在同一扇被挡住的门前对比 V1 与 V3，还可以切换全景、局部观测和记忆。'),
    traceNote:t('One cycle reads an observation, may plan, then tries one command. Calls count actual Python policy functions and environment calls. The visible set groups the writes on line 34.',
      '每轮读取一次观测，按需规划，再尝试一个动作。调用记录来自实际的 Python 策略函数和环境接口。可见集合汇总第 34 行的写入。'),
    link:root+'babyai/baby.py',
    top:`<select class="kg-task" disabled aria-label="${t('Mission family','任务类型')}"></select>
      <div class="kg-versions" role="group" aria-label="${t('Policy','策略版本')}"></div>
      <select class="kg-seed" disabled aria-label="${t('Room seed','房间种子')}"></select>`,
    html:`<div class="kg-layout">
      <header class="kg-order"><span class="kg-title"></span><output class="kg-count"></output></header>
      <div class="kg-field"><canvas role="img"></canvas></div>
      <div class="kg-toolbar">
        <div class="kg-modes" role="group" aria-label="${t('View','视图')}">
          <button data-room="full">${t('Room','全景')}</button>
          <button data-room="eye">${t('Input · 7×7','观测 · 7×7')}</button>
          <button data-room="map">${t('Memory','记忆')}</button>
        </div>
        <button class="kg-next" disabled>${t('Next plan','下一计划')} ${context.svg('right')}</button>
      </div>
      <div class="kg-facts">
        <div><small>${t('Plan','计划')}</small><output class="kg-job"></output></div>
        <div><small>${t('Action','动作')}</small><output class="kg-action"></output></div>
        <div><small>${t('In hand','手中')}</small><output class="kg-item"></output></div>
      </div>
      <div class="kg-bottom"><span class="kg-info"></span>
        <label><input class="kg-by-line" type="checkbox">${t('Line by line','逐行演示')}</label>
      </div>
    </div>`,
    bind(actions){
      const {$,all,signal,start}=actions;
      const task=$('.kg-task'),seed=$('.kg-seed'),tabs=$('.kg-versions'),canvas=$('.kg-field canvas');
      const modes=all('[data-room]'),next=$('.kg-next'),fine=$('.kg-by-line'),desc=$('.kg-title'),count=$('.kg-count');
      const job=$('.kg-job'),cmd=$('.kg-action'),hand=$('.kg-item'),hint=$('.kg-info');
      const names=[t('Obstructed maze','多房间迷宫'),t('Fetch a box','取指定箱子'),t('Key corridor','钥匙走廊'),
        t('Boss level','组合指令'),t('Follow a sequence','依次前往'),t('Two locks','连续解锁'),
        t('Blocked door','挡门的球'),t('Key corridor','钥匙走廊'),t('Put next to','相邻摆放')];
      let latest,current,info,version,anim,mode='full';
      const config=()=>({task:+task.value,seed:+seed.value,version});
      const save=()=>{
        const url=new URL(location.href),p=url.searchParams;
        p.set('gridTask',short[+task.value]);p.set('gridSeed',seed.value);p.set('gridV',version);
        if(mode==='full')p.delete('gridView');else p.set('gridView',mode);
        p.delete('gridCue');history.replaceState(history.state,'',url);
      };
      function paintFrame(){
        cancelAnimationFrame(anim);draw(canvas,current,mode);
      }
      function compact(){
        if(!info)return;
        const slim=canvas.clientWidth<500;
        for(const option of task.options){
          const n=+option.value;
          option.label=slim?names[n]:(n>2?'BabyAI':'MiniGrid')+' · '+names[n];
        }
        for(const [i,o] of Array.from(seed.options).entries())o.label='#'+(i+1)+(slim?'':' · '+o.value);
        seed.title=t('Seed ','种子 ')+seed.value;
        task.title=info.tasks[+task.value].id;
      }
      const ro=new ResizeObserver(()=>{paintFrame();compact()});
      ro.observe(canvas);
      signal.addEventListener('abort',()=>{ro.disconnect();cancelAnimationFrame(anim)},{once:true});
      function selectVersion(v){
        version=v;
        for(const el of tabs.children)el.setAttribute('aria-pressed',String(+el.dataset.v===v));
      }
      function populate(n,s,v){
        task.value=n;
        const {seeds,versions}=info.tasks[n];
        tabs.replaceChildren();seed.replaceChildren();
        for(const k of versions){
          const b=document.createElement('button');b.type='button';b.dataset.v=k;b.textContent='V'+k;
          b.onclick=()=>{if(version!==k){selectVersion(k);save();start(config())}};
          tabs.append(b);
        }
        selectVersion(versions.includes(v)?v:versions.at(-1));
        for(const [i,k] of seeds.entries())seed.add(new Option('#'+(i+1)+' · '+k,k));
        seed.value=seeds.includes(s)?s:n===1?413106491:seeds[0];
        compact();
      }
      function switchMode(k){
        mode=k;
        for(const el of modes)el.setAttribute('aria-pressed',String(el.dataset.room===k));
        if(current)show(current,false);
      }
      function show(e,animate){
        const st=e.state,f=st.frame;
        desc.textContent=mission(st.task,t);desc.title=st.task;
        count.textContent=String(f.turn)+' '+t('moves','步');
        count.className='kg-count';
        if(e.last){
          count.classList.add(e.win?'kg-ok':'kg-out');
          count.textContent=(e.win?t('Solved','成功'):t('Stopped','未完成'))+' · '+f.turn;
        }
        job.textContent=e.decision!=null||st.goal!=null?goal(e.decision??st.goal,t):'—';
        cmd.textContent=st.pending!=null?action(st.pending,t)+' ↗':st.last!=null?action(st.last,t):'—';
        hand.textContent=item(f.bag,t);
        hand.style.setProperty('--dot',f.bag[0]<2?'transparent':['#e5524b','#25b990','#4589e9','#ab8bec','#ffc135','#9aa3ad'][f.bag[1]]);
        hand.classList.toggle('kg-has',f.bag[0]>1);
        next.disabled=!!e.last;
        const know=t('Memory updates on observe()','调用 observe() 时更新记忆');
        hint.textContent=e.last?(e.win?t('Reward ','奖励 ')+e.reward:st.repeat>=3?t('Same planning state three times','三次回到同一规划状态'):t('No valid plan remains','没有可行计划')):
          mode==='eye'?t('Agent view · forward is up','自身视角 · 前方朝上'):
          mode==='map'?know:t('Bright tiles are in view','浅色格为当前视野');
        canvas.setAttribute('aria-label',[desc.textContent,job.textContent,cmd.textContent,hand.textContent,count.textContent].join(' · '));
        cancelAnimationFrame(anim);
        if(animate&&st.before&&st.last<=2&&mode!=='eye'&&!fine.checked&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
          const began=performance.now(),dur=154/Number($('.speed select').value);
          const tween=now=>{
            const x=Math.min(1,(now-began)/dur);draw(canvas,e,mode,x*x*(3-2*x));
            if(x<1&&current===e&&actions.playing())anim=requestAnimationFrame(tween);
            else draw(canvas,current,mode);
          };
          anim=requestAnimationFrame(tween);
        }else draw(canvas,e,mode);
      }
      return {
        files(data){
          info=data;
          return Object.fromEntries(Object.entries(data.src).map(([k,text])=>[k,{text,
            link:root+(['explore.py','run.py'].includes(k)?'minigrid/':'babyai/')+k}]));
        },
        ready(){
          const p=new URL(location.href).searchParams;
          for(const name of ['BabyAI','MiniGrid']){
            const group=document.createElement('optgroup');group.label=name;
            for(const n of order.filter(n=>info.tasks[n].id.startsWith(name)))
              group.append(new Option(name+' · '+names[n],n));
            task.append(group);
          }
          task.disabled=seed.disabled=false;
          const n=short.indexOf(p.get('gridTask'));
          populate(n<0?6:n,+p.get('gridSeed'),+p.get('gridV'));
          switchMode(['eye','map'].includes(p.get('gridView'))?p.get('gridView'):'full');
          for(const btn of modes)btn.onclick=()=>{switchMode(btn.dataset.room);save()};
          task.onchange=()=>{populate(+task.value,+seed.value);save();start(config())};
          seed.onchange=()=>{compact();save();start(config())};
          next.onclick=()=>actions.forwardTo(e=>e.pos===52);
          return config();
        },
        landmark(){
          return ({unlock:isDoor,finish:e=>e.last,plan:e=>e.pos===52})[new URL(location.href).searchParams.get('gridCue')];
        },
        program(c){
          latest=current=null;cancelAnimationFrame(anim);
          canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
          for(const e of [cmd,job,hand,hint,count,desc])e.textContent='';
          next.disabled=true;
          return {size:'V'+c.version+' · 7×7',file:c.task>2?'baby.py':'explore.py',lines:glossary(c.task>2,t)};
        },
        sourceLine:line,
        statement(p){return info.src[file(p)].split('\n')[line(p)-1].trim()},
        received(e){latest=e.state=update(latest,e)},
        value(e){return read(e,t)},
        byLine(){return fine.checked},
        pause(){paintFrame()},
        delay(){return fine.checked?190:current?.mission?820:current?.pos===52?540:current?.action>=3?540:245},
        paint(e){
          const animate=e&&current&&!e.yieldFrame&&e.state?.stepped===e.cycle&&e.cycle>=current.cycle&&actions.playing();
          current=e;if(e)show(e,animate);
        }
      };
    }
  });
}
