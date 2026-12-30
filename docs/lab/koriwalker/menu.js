// The Classic selector switches numerical profiles and seed panels together.
const options=['feedback','nofoot','gym'];
export const special=key=>options.includes(key);
export function walkerMenu({panel,pick,version,start,finish,t,params,signal,seekTo}){
  const standard=Array.from(start.children);
  const labels={holdout:t('Holdout','留出集'),replication:t('Replication','复核集')};
  const phases=['',t('Swing','摆动'),t('Plant','落脚'),t('Push','蹬地')];
  const parts=[t('Hip','髋'),t('Knee','膝')];
  const viewport=panel.querySelector('.cl-view');
  const status=document.createElement('div'),display=document.createElement('div');
  status.className='kw-loading';
  display.className='kw-motors';
  display.innerHTML='<div></div>'+[0,1,2,3].map((n)=>
    '<div class="kw-channel"><span>'+parts[n%2]+' '+Math.floor(n/2)+'</span>'+
    '<i><em></em></i><b></b></div>').join('')+
    '<button type="button">'+t('Next phase →','下一阶段 →')+'</button>';
  const action=display.firstElementChild;
  const channels=Array.from(display.querySelectorAll('.kw-channel'),r=>[r.querySelector('em'),r.querySelector('b')]);
  const next=display.querySelector('button');
  status.hidden=display.hidden=true;
  viewport.append(status,display);
  let engine,env,caption,basic,active=false,previous=start.value,selected=params.get('start');
  const prepare=async()=>{
    engine=await (await import('./engine.js')).open(signal);
  };
  function setSeeds(enable){
    if(enable===active)return;
    if(enable){
      previous=start.value;
      start.replaceChildren(...Object.entries(engine.panels).map(([name,entries])=>{
        const group=document.createElement('optgroup');
        group.label=labels[name]+' · '+entries.length;
        for(const [seed] of entries)group.append(new Option(String(seed),String(seed)));
        return group;
      }));
      if(Array.from(start.options).some(o=>o.value===selected))start.value=selected;
    }else{
      selected=start.value;
      start.replaceChildren(...standard);
      start.value=previous;
    }
    active=enable;
    panel.classList.toggle('kw-open',active);
    display.hidden=!active;
  }
  next.onclick=()=>{
    const old=env.gait.phase;
    seekTo(()=>env.gait.phase!==old,true);
  };
  function render(reading,force,notice){
    const [flag0,flag1]=[env.state[8],env.state[13]];
    reading.textContent=t('Feet down ','脚触地 ')+(flag0+flag1)+'/2';
    force.textContent=phases[env.gait.phase]+' · '+env.gait.moving;
    const motors=env.pending||env.action;
    const label=env.pending?t('Next','待执行'):t('Applied','已执行');
    const cohort=start.selectedOptions[0].parentElement.label.split(' · ')[0];
    action.textContent=motors?cohort+' · '+label:cohort;
    display.dataset.pending=env.pending?'yes':'no';
    channels.forEach(([bar,number],i)=>{
      const v=motors?.[i]||0;
      bar.style.left=Math.min(50,50+v*50)+'%';
      bar.style.width=Math.abs(v*50)+'%';
      number.textContent=motors?(v>=0?'+':'')+v.toFixed(2):'—';
    });
    next.disabled=env.done;
    notice.hidden=!env.done;
    if(env.done){
      notice.dataset.ok=env.outcome==='finish';
      notice.textContent=env.outcome==='finish'?t('Finish reached','走完全程'):
        env.outcome==='fell'?t('Fell','摔倒'):t('Step limit','步数上限');
      const cost=document.createElement('small');
      cost.textContent=t('Effort ','消耗 ')+env.effort.toFixed(2);
      notice.append(cost);
    }
  }
  return {
    choices:[['feedback',t('Kori · Adapt','Kori · 修正')],['nofoot',t('Kori · Fixed','Kori · 固定')],['gym','Gymnasium']],
    preload:()=>pick.value==='walker'&&special(params.get('policy'))?prepare():null,
    bind(configure,current){
      version.onchange=async()=>{
        if(special(version.value)&&!engine){
          const requested=version.value;
          version.value=current();
          seekTo(()=>true,true);
          const controls=[pick,version,start,finish];
          const prior=controls.map(c=>c.disabled);
          controls.forEach(c=>c.disabled=true);
          status.textContent=t('Loading Python and Box2D…','载入 Python 和 Box2D…');
          status.hidden=false;
          try{
            await prepare();
            if(signal.aborted)return;
            version.value=requested;
            status.hidden=true;
          }catch(e){
            if(signal.aborted)return;
            status.textContent=t('Load failed. Select the policy to retry.','加载失败，请重新选择策略。');
            console.error(e);
            return;
          }finally{controls.forEach((c,i)=>c.disabled=prior[i])}
        }
        configure();
      };
    },
    configure(policy){
      status.hidden=true;
      setSeeds(special(policy));
      if(!caption){
        caption=panel.closest('.bench')?.parentElement.querySelector('.blurb');
        basic=caption?.textContent;
      }
      if(caption)caption.textContent=active?t(
        'Adapt adjusts the landing angle for speed and lean. Fixed removes just those two corrections. Both still read foot contact. Try seed 1009515986.',
        '修正版根据速度和倾角调整落脚点，固定版只去掉这两项修正。两版都读取脚底接触。可试种子 1009515986。'):basic;
      return active?engine.script(policy,t):null;
    },
    reset(policy){
      env=engine.reset(start.value,policy);
      return env;
    },
    tick:emit=>engine.tick(env,emit),
    render,
    dispose(){engine?.dispose()}
  };
}
