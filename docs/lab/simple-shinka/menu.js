import {special as kori,walkerMenu as otherMenu} from '../koriwalker/menu.js?v=rgbg1';
import {open,link} from './engine.js';
import {program} from './program.js';

export const id='simple-shinka';
export const special=key=>key===id||kori(key);

export function walkerMenu(context){
  const {panel,pick,version,start,finish,t,params,signal,seekTo}=context;
  const other=otherMenu(context);
  const view=panel.querySelector('.cl-view');
  const display=document.createElement('div'),status=document.createElement('div');
  status.className='kw-loading';display.className='kw-motors ss-panel';
  display.innerHTML='<div></div>'+Array.from({length:4},()=>
    '<div class="kw-channel"><span></span><i><em></em></i><b></b></div>').join('')+
    '<button type="button">'+t('Step 1600 →','第 1600 步 →')+'</button>';
  status.hidden=display.hidden=true;
  view.append(status,display);
  const label=display.firstElementChild;
  const rows=Array.from(display.querySelectorAll('.kw-channel'),row=>
    [row.querySelector('span'),row.querySelector('em'),row.querySelector('b')]);
  const jump=display.querySelector('button');
  const names=[t('Hip','髋'),t('Knee','膝')];
  const standard=Array.from(start.children);
  let active=false,engine,env,previous,selected=params.get('start');
  jump.onclick=()=>seekTo(()=>env.steps>=1600,true);
  function render(reading,force,notice){
    const v=env.variables;
    const measuring=v.length===4,features=v.length>4&&v.length<=8;
    const outputs=env.pending||v.slice(8);
    const values=measuring?v:features?v.slice(4):env.applied?env.action:outputs;
    label.textContent=measuring?t('Sensors','观测'):features?t('Features','特征'):
      env.applied?t('Applied','已执行'):t('Next commands','待执行');
    rows.forEach(([name,bar,value],i)=>{
      const a=values?.[i];
      name.textContent=measuring?'abcd'[i]:features?'f'+(i+1):names[i%2]+' '+(i>>1);
      bar.style.left=50+50*Math.min(0,a||0)+'%';
      bar.style.width=Math.min(1,Math.abs(a||0))*50+'%';
      value.textContent=a==null?'—':(a>=0?'+':'')+a.toFixed(2);
    });
    jump.disabled=env.steps>=1600||env.done;
    display.dataset.pending=env.applied?'no':'yes';
    reading.textContent=t('Speed ','速度 ')+(env.state[2]/.12).toFixed(2)+' m/s';
    force.textContent=t('Feet ','着地 ')+(env.state[8]+env.state[13])+'/2';
    notice.hidden=!env.done&&env.steps!==1600;
    if(!notice.hidden){
      notice.dataset.ok=env.outcome==='finish';
      notice.textContent=env.done?(env.outcome==='finish'?t('Finish reached','抵达终点'):
        env.outcome==='limit'?t('Step limit','达到时限'):t('Fell','摔倒')):
        t('Standard limit','标准时限');
      const sub=document.createElement('small');
      sub.textContent=env.steps+t(' steps',' 步');notice.append(sub);
    }
  }
  return {
    choices:[...other.choices,[id,'SimpleShinka']],
    async preload(){
      if(pick.value==='walker'&&params.get('policy')===id)engine=await open(signal);
      else await other.preload();
    },
    bind(configure,current){
      other.bind(configure,current);
      const change=version.onchange;
      version.onchange=async()=>{
        if(version.value!==id||engine)return change();
        version.value=current();
        seekTo(()=>true,true);
        const controls=[pick,version,start,finish],prior=controls.map(b=>b.disabled);
        controls.forEach(b=>b.disabled=true);
        status.textContent=t('Checking the original 699-byte policy…','正在核对原始 699 字节代码…');
        status.hidden=false;
        try{
          engine=await open(signal);
          if(signal.aborted)return;
          version.value=id;
        }catch(e){
          if(signal.aborted)return;
          status.textContent=t('Unavailable. Select again to retry. ','加载失败，请重新选择。');
          const a=document.createElement('a');a.href=link;a.target='_blank';a.rel='noopener';
          a.textContent='policy.py';status.append(a);
          return;
        }finally{controls.forEach((b,i)=>b.disabled=prior[i])}
        configure();
      };
    },
    configure(key){
      status.hidden=true;
      if(active&&key!==id){
        selected=start.value;
        start.replaceChildren(...standard);start.value=previous;
        panel.classList.remove('kw-open');
        active=false;display.hidden=true;
      }
      const custom=other.configure(key);
      if(key!==id)return custom;
      if(!active){
        active=true;display.hidden=false;previous=start.value;
        start.replaceChildren(...[0,1,2].map(k=>new Option(t('Seed ','种子 ')+k,k)));
        if(['0','1','2'].includes(selected))start.value=selected;
        panel.classList.add('kw-open');
      }
      const caption=panel.closest('.bench')?.parentElement.querySelector('.blurb');
      if(caption)caption.textContent=t('Only four torso readings drive the motors. Try stopping at 1,600 steps, then see how far the same walker gets with the search budget of 6,000.',
        '控制器只读四个躯干数据。先停在 1,600 步，再按作者的 6,000 步评测时限继续，比较能走多远。');
      return program(engine.text,t);
    },
    reset(key){
      if(!active)return other.reset(key);
      return env=engine.reset(Number(start.value));
    },
    render(...args){return active?render(...args):other.render(...args)},
    tick(emit){return active?engine.tick(env,emit):other.tick(emit)},
    dispose(){engine?.dispose();other.dispose()}
  };
}
