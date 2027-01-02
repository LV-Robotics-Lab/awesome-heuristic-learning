import {view,tag} from '../program-view/view.js';
import {scope,fmt} from './display.js';
import {notes} from './guide.js';

const upstream='https://github.com/HaotheChosenOne/heuristic-learning/blob/1ef369e8500738d950e950fcf8334e5e3442f512/examples/';
const cleanPath=k=>k==='seed'?'denoise/seed/policy.py':'denoise/submissions/'+k+'.py';
const names=(select,choices,key)=>{
  select.replaceChildren();
  for(const [value,title] of choices)tag(select,'option','',title).value=value;
  if(choices.some(([v])=>v===key))select.value=key;
  select.disabled=false;
  return select.value;
};

export function mount(context){
  const {tr:t}=context;
  const sel=(k,v)=>`<select disabled class="pf-${k}" aria-label="${v}"></select>`;
  const tracking=t('Follow each line','逐行播放');
  const format=t('Stream','信号');
  const name=t('Detect','脉冲检测');
  view(context,{
    id:'pulse-filter',style:new URL('./style.css',import.meta.url),worker:new URL('./worker.js',import.meta.url),
    link:upstream+'sensor/policy.py',chunk:1100,seekChunk:360,delay:28,cycles:true,cyclesPerFrame:1,showInitial:true,
    loading:t('Loading Python and generating the sensor streams…','加载 Python，生成模拟传感器数据…'),
    note:t('The program sees one reading at a time. Jump to an alarm and compare its timing with the gold mark. Switch to denoising to see how a filter handles a sudden spike.',
      '每次程序只读入一个整数。跳到警报，比较触发时刻与金色真值线。切换到降噪可以观察滤波器如何处理毛刺。'),
    traceNote:t('Each cycle is a call to step(x) in the original Python. The evaluator keeps the event labels and clean signal separate. A return ends the current reading.',
      '每个周期是原始 Python 中的一次 step(x)。事件标签与干净信号由评分器单独保存，函数返回即完成当前采样点。'),
    top:sel('task',t('Task','任务'))+sel('split',t('Data split','数据划分'))+sel('model',t('Program','程序'))+sel('record',format),
    html:`<div class="pf-face">
       <div class="pf-numbers"></div>
       <div class="pf-meter"><canvas role="img" aria-label="${t('Input meter and recent readings','输入读数和最近的采样点')}"></canvas></div>
       <div class="pf-legend"></div>
       <div class="pf-nav"><label><input class="pf-byline" type="checkbox">${tracking}</label>
         <button class="pf-first" disabled></button></div>
     </div>`,
    bind(actions){
      const {$,start,signal}=actions;
      const task=$('.pf-task'),split=$('.pf-split'),model=$('.pf-model'),record=$('.pf-record'),lamp=$('.pf-first');
      const canvas=$('.pf-meter canvas'),legend=$('.pf-legend'),meters=$('.pf-numbers'),byline=$('.pf-byline');
      const describe=notes(t);
      let info,stream=[],now,current,outputs=[];
      const paintScope=()=>scope(canvas,now,current,stream,t);
      const resize=new ResizeObserver(paintScope);
      resize.observe(canvas);signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
      function choose(file,index,subset){
        const clean=task.value==='clean';
        const shared=[['dev',t('Dev','开发')],['fit',t('Fit','拟合')]];
        const part=names(split,(clean?[['holdout',t('Holdout','留出')]]:
          [['check',t('Unseen','未见设备')],['shift',t('Shift','偏移')]]).concat(shared),subset);
        const group=task.value+'/'+part;
        const options=clean?[['U','U'],['seed',t('Seed','初始')],['X','X']]:
          [['policy',t('Median','中位数')],['baseline',t('Baseline','基线')]];
        if(clean&&part!=='holdout')for(const k of ['W','Y','Z','R','S','T'])options.push([k,k]);
        const id=names(model,options,file);
        const key=clean?cleanPath(id):'sensor/'+id+'.py';
        const rows=info.names[group];
        const i=Number(names(record,rows.map((a,i)=>[String(i),clean?format+' '+(i+1):a]),String(index)));
        return {clean,group,file:key,index:i};
      }
      function change(source){
        const mode=source===task;
        const groupChanged=mode||source===split;
        const c=choose(mode?'':model.value,groupChanged?(task.value==='clean'?0:1):record.value,mode?'':split.value);
        const url=new URL(location.href),p=url.searchParams;
        p.set('signal',task.value);p.set('sampleSet',split.value);
        p.set('signalFile',model.value);p.set('sensor',record.value);
        history.replaceState(history.state,'',url);start(c);
      }
      function show(c){
        const clean=c.clean;
        const labels=clean?[t('Raw','读数'),t('Estimate','估计'),t('Absolute error','绝对误差'),t('Mean abs. error','平均绝对误差')]:
          [t('Hits','命中'),t('False alarms','误报'),t('Misses','漏检'),'F1'];
        meters.replaceChildren();
        outputs=labels.map(v=>{
          const item=tag(meters,'div');
          tag(item,'small','',v);
          return tag(item,'output','','—');
        });
        lamp.textContent=clean?t('Next spike →','下个毛刺 →'):t('Next alarm →','下个警报 →');
        const keys=clean?[[t('Reading','读数'),'hot'],[t('Estimate','估计'),'mint'],[t('Target','真值'),'ink']]:
          [[t('Onset','事件开始'),'gold'],[t('Hit','命中'),'mint'],[t('False alarm','误报'),'hot']];
        legend.replaceChildren();
        for(const [key,cls] of keys)tag(legend,'span',cls,key);
        tag(legend,'output');
      }
      return {
        files(meta){
          return Object.fromEntries(Object.entries(meta.src).map(([k,text])=>[k,{text,link:upstream+k}]));
        },
        ready(meta){
          info=meta;
          const p=new URLSearchParams(location.search);
          names(task,[['detect',name],['clean',t('Denoise','降噪')]],p.get('signal'));
          for(const el of [task,split,model,record])el.onchange=()=>change(el);
          lamp.onclick=()=>actions.forwardTo(e=>e.cycleEnd&&(current.clean?Math.abs(e.x-e.target)>35:e.y));
          return choose(p.get('signalFile'),p.get('sensor')??(task.value==='clean'?0:1),p.get('sampleSet'));
        },
        program(c){
          stream=[];current=c;now=null;show(c);
          return {size:new TextEncoder().encode(info.src[c.file]).length.toLocaleString('en-US')+' B',file:c.file,
            lines:info.lines[c.file].map(row=>describe(c.file,row))};
        },
        value(e,c){
          if(e.cycleEnd){
            if(c.clean)return fmt(e.y);
            return String(e.y)+(e.delayMs!=null?'  ·  +'+e.delayMs+' ms':'');
          }
          if(e.val==null)return e.key;
          if(typeof e.val==='number')return fmt(e.val);
          return String(e.val);
        },
        byLine(){return byline.checked},
        delay(){return byline.checked?165:27},
        received(e){if(e.cycleEnd)stream[e.n]=e},
        paint(e,c){
          current=c;now=e;
          if(!c)return;
          const last=e?.cycleEnd?e:stream[(e?.n??0)-1];
          const stats=c.clean?[e?.x,e?.y,e?.error,last?.mae]:
            [last?.tp,last?.fp,last?.fn,last&&(last.tp+last.fp+last.fn)?last.f1:null];
          outputs.forEach((el,i)=>el.textContent=fmt(stats[i]));
          const caption=!e?'':c.clean?(e.n+1)+' / 460':e.delayMs!=null?'+'+e.delayMs+' ms':(e.n/100).toFixed(2)+' s';
          legend.querySelector('output').textContent=caption;
          lamp.disabled=!!e?.last;
          paintScope();
        }
      }
    }
  });
}
