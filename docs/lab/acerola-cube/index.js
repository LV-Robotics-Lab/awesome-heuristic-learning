import {view} from '../program-view/view.js';
import {describe,locations,project} from './guide.js';
import {stage} from './stage.js';
import {faces} from './control.js';

function bind({$,signal,t,start,forwardTo}){
  const simulation=stage($('.acb-world'),signal),trial=$('.acb-seed'),mode=$('.acb-mode');
  const phases=[t('Grip','抓住'),t('Approach','接近'),t('Hold','握稳'),t('Release','松开'),t('Roll','翻转'),t('Regrip','重握'),t('Retreat','后移'),t('Clear','撤离')];
  const url=new URL(location.href);
  let guide,options,prior;
  const choose=()=>({seed:Number(trial.value),mode:mode.value});
  const modes={none:t('No push','无推力'),push1:'1 N',push2:'2 N',late:t('50 ms delay','延迟 50 ms')};
  for(const [k,label] of Object.entries(modes))mode.add(new Option(label,k));
  function change(){
    const u=new URL(location.href);
    u.searchParams.set('turnSeed',trial.value);
    u.searchParams.set('turnCase',mode.value);
    history.replaceState(history.state,'',u);start(choose());
  }
  mode.onchange=trial.onchange=change;
  $('.acb-center').onclick=simulation.focus;
  const next=$('.acb-next');
  next.onclick=()=>{
    const current=prior?.policy.turn&&prior.policy.step===3?prior.policy.index:-1;
    forwardTo(e=>e.frame.policy.turn&&e.frame.policy.step===3&&e.pos===6&&e.frame.policy.index!==current);
  };
  return {
    files(info){
      for(const v of Object.values(info.raw)){
        if(v.text===null){
          v.text=t('The source host is unavailable. Open the pinned file above.','暂时无法连接源码站点，请用上方链接查看固定版本。');v.archive=true;
        }
      }
      return info.raw;
    },
    ready(info){
      guide=describe(t,String.fromCharCode(...info.bytes));simulation.init(info.scene);
      options=info.options;
      for(const [id,item] of Object.entries(options))trial.add(new Option('#'+id+' · '+item.moves.join(' '),id));
      const seed=url.searchParams.get('turnSeed'),key=url.searchParams.get('turnCase');
      trial.value=Object.hasOwn(options,seed)?seed:'10210';
      mode.value=Object.hasOwn(modes,key)?key:'none';
      trial.disabled=mode.disabled=false;
      return choose();
    },
    program:()=>({file:'810b.py',size:'810 B',lines:guide.lines}),
    statement:i=>guide.statement(i),
    sourceLine:i=>locations[i-1],
    value(e){
      return e.last?(e.frame.result.ok?t('Pass','通过'):e.frame.result.fell?t('Dropped','掉落'):t('Incomplete','未通过')):e.value;
    },
    paint(e,c){
      const frame=e?.frame,pose=frame?.pose;
      if(!frame||pose!==prior?.pose||frame.force!==prior?.force)simulation.show(frame);
      prior=frame;
      next.disabled=!e||e.last;
      if(!e)return;
      const {policy:{face,step,turn,index},force,result}=frame;
      const state=turn&&step===3?t('Twist','转面'):turn&&step===4?t('Return','回转'):phases[step];
      const pulse=Math.hypot(...force);
      $('.acb-state').textContent=result?e.value:state;
      $('.acb-state').dataset.result=result?(result.ok?'pass':'fail'):'';
      $('.acb-time').textContent=pose.time.toFixed(2)+' s';
      $('.acb-pulse').textContent=pulse?pulse.toFixed(0)+' N':'';
      $('.acb-queue').previousElementSibling.textContent=result?t('Worst error','最大误差'):t('Quarter turn','目标转动');
      $('.acb-queue').textContent=result?result.error.toFixed(1)+'°':
        faces[face]+' · '+(index+1)+' / '+options[c.seed].turns.length;
      $('.acb-angle').textContent=faces[face]+' '+(pose.angles[face]*90).toFixed(1)+'°';
      $('.acb-gap').textContent=pose.offset.toFixed(1)+' mm';
    }
  };
}
export function mount(context){
  const t=context.tr;
  view(context,{id:'acerola-cube',worker:new URL('worker.js',import.meta.url),style:new URL('style.css',import.meta.url),
    link:project+'810b.py',cycles:true,cyclesPerFrame:3,chunk:330,seekChunk:180,delay:10,showInitial:true,
    loading:t('Loading two Wuji hands and MuJoCo 4.1…','加载两只舞肌灵巧手和 MuJoCo 4.1…'),
    top:(context.handHead||'<strong>Wuji Hand 2</strong>')+'<output class="acb-time">0.00 s</output>',
    html:'<div class="acb-world"></div><div class="acb-controls"><select class="acb-seed" disabled aria-label="'+t('Seed and moves','种子和目标转动')+'"></select>'+
      '<select class="acb-mode" disabled aria-label="'+t('Disturbance','扰动')+'"></select>'+
      '<button class="acb-center" title="'+t('Reset view','视角复位')+'" aria-label="'+t('Reset view','视角复位')+'">◎</button></div>'+
      '<div class="acb-state"></div><output class="acb-pulse"></output>'+
      '<div class="acb-info"><div><small>'+t('Quarter turn','目标转动')+'</small><output class="acb-queue">—</output></div>'+
      '<div><small>'+t('Face angle','面角')+'</small><output class="acb-angle">—</output></div>'+
      '<div><small>'+t('Center offset','中心偏移')+'</small><output class="acb-gap">—</output></div>'+
      '<button class="acb-next" disabled>'+t('To twist','到转面')+' ↗</button></div>',
    note:t('Wuji Hand 2 · Follow three given moves using the cube pose and six face angles. Drag to orbit. Try the same start with a push.',
      '舞肌 Hand 2 · 根据魔方位姿和六个面角执行给定三步。拖动查看双手，也可在相同开局加入推力。'),
    traceNote:t('The live code summarizes the JavaScript port. The line numbers point to the original Python. Each 100 Hz decision drives ten MuJoCo steps.',
      '逐行展示浏览器移植版实际执行的操作，行号对应原始 Python。每秒控制 100 次，每次推进十个物理步。'),bind});
}
