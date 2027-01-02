import {view,tag} from '../program-view/view.js';
import {offshore} from './sea.js';
import {glossary,reading,pathOf,lineOf,n,sign} from './guide.js';

const id='pywake-steering';
const root='https://github.com/travisergodic/pywake-heuristic-learning/blob/fa663ec448ffd92fb69ff818fd91538db9f8e32e/wake_hl/';
const src='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/'+id+'/';
const valid=new Set(['hornsrev1','lillgrund',...Array.from({length:8},(_,i)=>''+i),
  ...Array.from({length:192},(_,i)=>String(7000+i))]);

// Fold only the current prefix of observed events. Scrubbing must not leak the
// correct wind, new power, or a future candidate into an earlier decision.
export function observe(prev,e){
  const newStep=!!e.meta;
  const s=newStep?{meta:e.meta,vane:{},steer:{},cycle:e.cycle,energy:prev?.energy||0,reference:prev?.reference||0}: {...prev};
  const name=e.baseline?'vane':'steer';
  s[name]={...s[name]};
  const run=s[name];
  for(const a of ['action','heading','yaw','field','mw'])if(e[a]!=null)run[a]=e[a];
  for(const a of ['anemo','wind','speed','wd','ws','energy','reference'])if(e[a]!=null)s[a]=e[a];
  if(e.pos===103)s.plan=new Array(s.meta.pos.length).fill(s.wd);
  if(e.pos===108)s.trying={i:e.turbine,sweep:e.sweep,angles:e.trials};
  if(e.pos===111){
    s.plan=s.plan.slice();s.plan[e.turbine]=s.wd-e.picked;
    s.trying={...s.trying,scores:e.scores,winner:e.index,price:e.price};
  }
  if(e.pos===72)s.trying=null;
  s.referenceRun=e.baseline;
  return s;
}

export function mount(context){
  const {tr:t}=context;
  const show=t('Steer','尾流控制'),ref=t('Face wind','直接迎风');
  view(context,{
    id,style:new URL('./style.css',import.meta.url),worker:new URL('./worker.js',import.meta.url),
    link:root+'policies/v20_restart.py',cycles:true,cyclesPerFrame:1,chunk:2048,delay:550,showInitial:true,
    loading:t('Loading the two Python controllers and the turbine model…','加载两份 Python 控制器和风机模型…'),
    note:t('Each turbine leaves slower air behind it. Turn one a few degrees to divert that wake and the next rotor may produce more. Select a turbine or drag the farm to rotate it.',
      '风机下游的气流会减速。上游风机偏转几度，尾流就可能绕开下一台，让它多发电。点风机查看读数，拖动画面旋转风场。'),
    traceNote:t('Each interval runs a copy of the farm for v00 and v20. The trace stops at actual Python calls and decisions. Turbines are enlarged. Ribbons show two wake widths on each side of the computed centreline.',
      '每十分钟，两套策略各运行一个风场副本。轨迹停在实际执行的 Python 调用和决策上。风机图标已放大，色带画到计算所得尾流中心线两侧各两个标准差。'),
    top:`<select class="ws-farm" disabled aria-label="${t('Wind farm and input','风场和输入')}"></select>
      <div class="ws-mode"><button type="button" disabled aria-pressed="true" data-field="steer">${show}</button><button type="button" disabled aria-pressed="false" data-field="vane">${ref}</button></div>`,
    html:`<div class="ws-inner">
      <div class="ws-sea"><canvas role="img" aria-label="${t('Offshore turbines and wake directions','海上风机和尾流方向')}"></canvas>
        <div class="ws-key"><b></b><span></span></div>
        <button type="button" class="ws-home" aria-label="${t('Restore camera','恢复视角')}">↺</button>
        <output class="ws-clock"></output></div>
      <div class="ws-strip"><select class="ws-turbine" aria-label="${t('Inspect turbine','查看风机')}"></select>
        <div class="ws-read"></div></div>
      <div class="ws-meters"></div>
      <div class="ws-foot"><label><input class="ws-byline" type="checkbox">${t('Follow each line','逐行播放')}</label>
        <button type="button" class="ws-jump" disabled>${t('Next yaw choice →','下次选角 →')}</button></div></div>`,
    bind(actions){
      const {$,all,signal,forwardTo,start}=actions;
      const menu=$('.ws-farm'),unit=$('.ws-turbine'),legend=$('.ws-read'),clock=$('.ws-clock'),jump=$('.ws-jump');
      const mode=Array.from(all('[data-field]'));
      const a=$('.ws-key b'),b=$('.ws-key span'),byLine=$('.ws-byline');
      let info,latest,now,selected=0,field='steer';
      const map=offshore($('.ws-sea canvas'),choose,signal);
      const output=[];
      for(const label of [show+' · MW',ref+' · MW',t('Energy gain','累计增发')]){
        const item=tag($('.ws-meters'),'div');
        tag(item,'span','',label);
        output.push(tag(item,'output','','—'));
      }
      $('.ws-home').onclick=()=>map.home();
      const farmNames=[t('Grid','网格'),t('Sheared','斜列'),t('Staggered','交错'),t('Irregular','不规则')];
      function choose(i){selected=i;unit.value=''+i;draw()}
      function setField(f){
        field=f;
        for(const item of mode)item.setAttribute('aria-pressed',String(item.dataset.field===field));
      }
      function draw(){
        const s=now?.state;
        if(!s)return;
        const active=s.referenceRun?'vane':field;
        const one=s[active],trial=active==='steer'?s.trying:null;
        const turbine=trial?.i??selected;
        if(unit.options.length!==s.meta.pos.length){
          unit.replaceChildren();
          for(let i=0;i<s.meta.pos.length;i++)unit.add(new Option('T'+(i+1),''+i));
        }
        unit.disabled=!!trial;unit.value=''+turbine;
        const solved=!!one.field,wind=s.wind;
        const tentative=!solved&&active==='steer';
        const heading=one.heading||one.action||s.plan||s.vane.action;
        map.render({layout:s.meta,heading,field:one.field,wind,selected:turbine,cycle:s.cycle});
        a.textContent=trial?t('Sweep ','搜索 ')+trial.sweep+' / 3':
          tentative?t('Planning','计算偏角'):active==='vane'?ref:show;
        b.textContent=tentative&&s.wd!=null?
          t('Est. ','估计 ')+n(s.wd,0)+'°'+(s.ws==null?'':' · '+n(s.ws,1)+' m/s'):
          wind==null?t('Vane ','风向标 ')+n(s.vane.action[turbine],0)+'°':n(wind,0)+'° · '+n(s.speed,1)+' m/s';
        const minute=10*(s.cycle-1);
        clock.textContent=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')+'  ·  '+s.cycle+' / '+s.meta.count;
        legend.replaceChildren();
        legend.classList.toggle('ws-trials',!!trial);
        if(trial){
          for(const [i,angle] of trial.angles.entries()){
            const cell=tag(legend,'div',i===trial.winner?'ws-best':'');
            tag(cell,'b','',sign(angle,0)+'°');
            tag(cell,'span','',trial.scores?n(trial.scores[i],2):'—');
            cell.title=trial.price?t('Net score in MW. Yaw penalty ','扣除偏航代价后的分数（兆瓦）。代价 ')+n(trial.price[i],4):'';
          }
        }else{
          for(const label of [
            one.yaw?t('Yaw ','偏航 ')+sign(one.yaw[turbine])+'°':t('Heading ','机头 ')+n(heading?.[turbine],1)+'°',
            solved?n(one.field.inflow[turbine],2)+' m/s':'',
            solved?n(one.field.power[turbine])+' MW':''])if(label)tag(legend,'span','',label);
        }
        output[0].textContent=n(s.steer.mw);output[1].textContent=n(s.vane.mw);
        const gain=s.reference>0?(s.energy/s.reference-1)*100:null;
        output[2].textContent=gain==null?'—':sign(gain,2)+'%';
        output[2].classList.toggle('ws-down',gain!=null&&gain<0);
        output[2].title=n(s.energy)+' / '+n(s.reference)+' MWh';
        jump.disabled=!!now.last||(now.cycle===s.meta.count&&!!s.steer.action);
        for(const button of mode){button.disabled=s.referenceRun&&button.dataset.field==='steer';button.setAttribute('aria-pressed',String(button.dataset.field===active))}
      }
      return {
        files(data){
          info=data;
          const rows={};
          for(const k of ['v20_restart.py','v00_greedy.py','env.py','offshore.py','dtu.json','sites.json']){
            rows[k]={text:info.src[k],link:(k.startsWith('v')?root+'policies/':k==='env.py'?root:src)+k};
          }
          return rows;
        },
        ready(){
          const params=new URLSearchParams(location.search);
          for(const [label,values] of [
            [t('Six hours · Development','六小时 · 开发'),['2','0','1','3','4','5','6','7']],
            [t('Two hours · Site layouts','两小时 · 实地布局'),['lillgrund','hornsrev1']],
            [t('Six hours · Holdout 3','六小时 · 留出集 3'),[...valid].slice(10)]]){
            const group=tag(menu,'optgroup');group.label=label;
            for(const seed of values)group.append(new Option(seed==='lillgrund'?'Lillgrund · 48':seed==='hornsrev1'?'Horns Rev 1 · 80':
              farmNames[Number(seed)%4]+' · #'+seed,seed));
          }
          menu.disabled=false;
          const v=params.get('windSeed');
          menu.value=valid.has(v)?v:'2';
          setField(params.get('windView')==='vane'?'vane':'steer');
          const save=()=>{
            const url=new URL(location.href);
            url.searchParams.set('windSeed',menu.value);
            if(field==='vane')url.searchParams.set('windView',field);else url.searchParams.delete('windView');
            history.replaceState(history.state,'',url);
          };
          menu.onchange=()=>{save();start({seed:menu.value})};
          for(const button of mode){
            button.disabled=false;button.onclick=()=>{setField(button.dataset.field);save();draw()};
          }
          unit.onchange=()=>choose(+unit.value);
          jump.onclick=()=>{setField('steer');save();forwardTo(e=>e.pos===111&&e.picked!==0)};
          return {seed:menu.value};
        },
        program(){
          latest=now=null;selected=0;
          unit.replaceChildren();legend.replaceChildren();jump.disabled=true;
          for(const el of output)el.textContent='—';
          a.textContent=t('Reading vanes','读取风向标');b.textContent=clock.textContent='';
          return {size:'5,840 B',file:'v20_restart.py',lines:glossary(t)};
        },
        sourceLine:lineOf,
        statement(pos){return info.src[pathOf(pos)].split('\n')[lineOf(pos)-1].trim()},
        value(e){return reading(e,t)},
        byLine(){return byLine.checked},
        received(e){latest=e.state=observe(latest,e)},
        delay(){return byLine.checked?160:now?.yieldFrame?790:500},
        paint(e){now=e;if(e)draw()}
      }
    }
  });
}
