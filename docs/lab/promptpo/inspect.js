import {tag} from '../program-view/view.js?v=pp1';
import {baseName} from './program.js';

const complete=x=>x===undefined?'—':x===null?'None':Array.isArray(x)?
  '['+x.map(complete).join(', ')+']':typeof x==='object'?JSON.stringify(x):String(x);

export function inspector(api,node,info){
  const {t,$,signal}=api,{meta:m,files}=info;
  const controls=tag(node,'div','pp-tabs'),list=tag(node,'div','pp-data');
  const sections={stop:t('Statement','语句'),input:t('Input','输入'),params:t('Parameters','参数'),gym:'Gym'};
  let selected='stop',event;
  for(const [key,label] of Object.entries(sections)){
    const button=tag(controls,'button',null,label);
    button.dataset.ppTab=key;
    button.onclick=()=>{api.pause();selected=key;render();list.scrollTop=0};
  }
  const opener=$('.pp-values');
  const show=on=>{
    if(on)api.pause();
    node.hidden=!on;
    opener.setAttribute('aria-expanded',String(on));
    if(on){render();list.scrollTop=0}
  };
  opener.onclick=()=>show(node.hidden);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!node.hidden){
      show(false);e.preventDefault();opener.focus({preventScroll:true});
    }
  },{signal,capture:true});
  function render(){
    if(!event||node.hidden)return;
    const {kind,number,name,pos,cycle,state:s}=event;
    const {world,obs,params,command,score,reward}=s;
    for(const b of controls.children)b.setAttribute('aria-pressed',String(selected===b.dataset.ppTab));
    const block=document.createDocumentFragment();
    const source=(label,path,find)=>{
      const at=files[path].text.split('\n').findIndex(x=>x.includes(find))+1;
      const button=tag(block,'button','pp-source',label+' ↗');
      button.onclick=()=>{api.pause();api.detail(path,at||1)};
    };
    function row(label,x){
      const item=tag(block,'div');
      tag(item,'span','',label);tag(item,'code','',complete(x));
    }
    const caption=v=>tag(block,'p','',v);
    if(selected==='stop'){
      caption(event.owner+' · L'+pos);
      if(kind==='init')for(const [k,v] of Object.entries(number))row(k,v);
      else if(kind==='reward'){row('PromptPO',number[0]);row('Gym',number[1])}
      else if(kind==='total'){
        row('Σ PromptPO',score[0]);row('Σ Gym',score[1]);
        row('terminated',score[2]);row('truncated',score[3]);
        if(event.native){
          row(t('Native Python','原生 Python'),event.native.value);
          row('Δ',score[0]-event.native.value);
          row(t('Native steps','原生步数'),event.native.count);
        }
      }else row(name,number);
      if(command){
        caption((command.pending?t('Ready for step ','待执行第 '):t('Applied at step ','已执行第 '))+command.n+t('',' 步'));
        m.motors.forEach((joint,i)=>row(joint,command.value[i]));
      }
      if(reward){row('r · PromptPO',reward[0]);row('r · Gym',reward[1])}
    }else if(selected==='input'){
      source(t('Observation class','观测类'),baseName(m.programs.observation),'def fill_from_env');
      if(!obs)caption(t('Continue to fill_from_env to construct the first input.','继续到 fill_from_env，构造首次输入。'));
      else{
        caption(t('Observation for action ','第 ')+(s.obsFrom+1)+t('',' 次动作的输入'));
        for(const [k,v] of Object.entries(obs))row(k,v);
      }
    }else if(selected==='params'){
      source(t('Policy source','策略源文件'),baseName(m.programs[s.rep]),'class '+m.policyClass);
      if(!params)caption(t('Continue to the policy constructor.','继续执行到策略初始化。'));
      else if(Object.keys(params).length){
        caption(t('Values at construction. The current clock is visible on the corresponding act* line.',
          '这里是初始化时的数值。时钟的当前值可在 act* 对应行查看。'));
        for(const [k,v] of Object.entries(params))row(k,v);
      }else caption(t('This class has no instance parameters. Its constants are set inside act.',
        '此类没有实例参数，常数直接在 act 中设置。'));
      row('dt',m.dt);row('frame_skip',m.skip);
    }else{
      source(t('Gym step','Gym 步进'),m.gym,'def step(');
      source(t('Reward code','评分源码'),baseName(m.programs.reward),'def calculate_reward(');
      source('MuJoCo XML',m.xml,'<mujoco');
      row(t('Simulated seconds','仿真秒数'),world.time);
      row(t('Contacts','接触点数'),world.contacts);
      for(const k of ['qpos','qvel','site_xpos'])if(world.record[k]?.length)row(k,world.record[k]);
      for(const [k,v] of Object.entries(world.record.info))row(k,v);
    }
    list.replaceChildren(block);
  }
  return e=>{event=e;if(!node.hidden)render()};
}
