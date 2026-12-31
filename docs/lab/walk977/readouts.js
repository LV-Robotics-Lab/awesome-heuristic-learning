import {gains,names} from './layout.js';
import {n} from './guide.js';
import {pinned} from './pin.js';

const text=(node,x)=>{if(node.textContent!==x)node.textContent=x};
const vec=(x,d=3)=>x?.map(y=>n(y,d)).join('  ')||'—';
function table(head,values,kind=''){
  const line=(row,key)=>'<tr>'+row.map(x=>'<'+key+'>'+x+'</'+key+'>').join('')+'</tr>';
  return '<table class="'+kind+'"><thead>'+line(head,'th')+'</thead><tbody>'+values.map(row=>line(row,'td')).join('')+'</tbody></table>';
}

export function readouts({$,all,t,pause,inspect,signal}){
  const drawer=$('.w-more'),title=$('.w-bar strong'),values=$('.w-values');
  const clock=$('.w-clock'),speed=$('.w-speed'),status=$('.w-result'),force=$('.w-pulse');
  const fits=all('.w-fit'),buttons=all('button[data-detail]');
  const heads={
    gains:t('Nine decoded parameters','九个解码参数'),
    support:t('Live contacts and support points','实时接触和支点'),
    motors:t('Actuator limits and commands','电机上限与命令'),
    details:t('Three weighted least-squares solves','三轮加权最小二乘')
  };
  const roles=[t('Velocity error','速度误差'),t('Posture error','姿态误差'),t('Swing target','摆动目标'),
    t('Point damping','支点阻尼'),t('Foot lift','抬脚高度'),t('Posture weight','姿态权重'),
    t('Force penalty','接触惩罚'),t('Lateral spacing','横向间距'),t('Contact scale','接触缩放')];
  let mode='',state,init,config,source,ref;
  const decoder=$('.w-decoder');
  function change(key){
    mode=key;drawer.hidden=!key;
    if(!key)return;
    pause();title.textContent=heads[mode];values.scrollTop=0;details();
    $('.w-back').focus({preventScroll:true});
  }
  function passAt(i){
    const hits=state.rows.flatMap(([op],j)=>op==='solve'?[state.first+j]:[]);
    if(hits[i]==null)return;
    change('');inspect(hits[i]);
  }
  function gainMarkup(){
    let data='';
    const bytes=source['walk.py'].split('\n')[2].match(/b'([^']{9})'/)?.[1];
      if(!bytes)throw Error('Unexpected parameter encoding');
      data+='<p>walk.py L3　 exp('+t('byte','字节')+' / 7 − 9)　·　'+t('shared by every robot','所有机型共用')+'</p>';
      data+='<div class="w-grid">'+Array.from(gains,(name,i)=>
        '<div><small>'+name+' · '+roles[i]+'</small><b>'+n(init.params[i],6)+'</b><code>“'+bytes[i]+'” → '+bytes.charCodeAt(i)+'</code></div>').join('')+'</div>';
    return data;
  }
  function details(){
    if(!mode||!init)return;
    const {groups:g}=state;
    const stamp='<p class="w-record">'+names[config.robot]+' · '+n(state.time)+' s · '+t('Control step ','控制步 ')+state.cycle+'</p>';
    let data=stamp;
    if(mode==='gains'){
      data+=gainMarkup();
      data+='<p>'+t('The bytes and decoded values come from the running program. The requested speed is set separately in run.py.',
        '字符和解码结果来自当前运行的原程序。各机型的要求速度由运行脚本另行设置。')+'</p>';
      data+='<button data-at="0">'+t('Visit the decoder','查看参数解码')+' ↗</button>';
    }else if(mode==='support'){
      data+='<p>'+t('Sampling time ','采样时刻 ')+n(state.sample)+' s · '+t('centre of mass ','质心 ')+vec(state.com)+' m</p>';
      data+=table([t('Contact','接触'),t('World position (m)','世界坐标（米）')],
        state.contact.map((p,i)=>['#'+(i+1),vec(p,4)]));
      data+='<p>'+t('The controller follows the initial list of points even when the number of current contacts changes. Choose a point to see its Jacobian call.',
        '当前接触数量可能变化，控制器仍追踪初始支点。点选一个支点可回看对应的雅可比计算。')+'</p>';
      const indices=state.rows.flatMap(([key],i)=>key==='point'?[i]:[]);
      data+=table([t('Link','连杆'),'u',t('Phase','阶段'),t('Point (m)','支点（米）')],state.feet.map((a,i)=>[
        '<button data-at="'+(state.first+indices[i])+'">#'+(i+1)+' '+init.bodies[a[0]]+' ↗</button>',n(a[2],2),
        a[3]?t('swing','摆动'):t('stance','支撑'),vec(a[1],2)]));
      if(!state.feet.length)data+='<p>'+t('Waiting for the first point update in this step.','本步尚未更新第一个支点。')+'</p>';
      if(g.point)data+='<p>'+t('Last computed target ','最近一次计算的目标 ')+vec(g.point[4])+' m · Zᵥ '+n(g.point[5])+'</p>';
    }else if(mode==='motors'){
      const raw=g.torque?.[0],clamped=g.clip?.[0];
      data+='<p>'+t('Peak magnitude and limits shown in N·m. An empty column is waiting for this cycle’s calculation.',
        '力矩和上限单位均为 N·m。空列表示本周期尚未算到该步骤。')+'</p>';
      data+=table([t('Joint','关节'),t('Raw','原值'),t('Limit','上限'),t('Command','命令')],
        init.motor.map((j,i)=>[
          init.joints[j-5]||'#'+(i+1),n(raw?.[j],3),'±'+n(init.limit[i],1),
          clamped&&Math.abs(clamped[i])>=init.limit[i]?'<em>'+n(clamped[i],3)+'</em>':n(clamped?.[i],3)]));
    }else{
      data+='<p>'+t('Each row shows one real solve. The least-squares residual ‖r‖ mixes weighted constraints. A smaller value across passes is not guaranteed.',
        '每行对应一次实际求解。残差范数 ‖r‖ 来自多类加权约束，轮间不保证下降。')+'</p>';
      data+=table(['#',t('Shape','形状'),t('Rank','秩'),'‖r‖','σ min'],
        state.fits.map(([[r,c,rank,loss,v]],i)=>['<button data-i="'+i+'">'+(i+1)+' ↗</button>',
          r+'×'+c,rank,n(loss,6),n(v,5)]));
      const last=state.fits.at(-1);
      if(last){
        data+='<p>'+t('Scaled vertical variables by point. Negative values set the next weight to 99. These are solver estimates, in the controller’s normalized coordinates.',
          '下表按支点列出归一化的竖直接触变量。负数会把下一轮的权重改为 99。这些值来自求解器估计。')+'</p>';
        data+=table([t('Point','支点'),'①','②','③',t('Z after','更新后 Z')],
          last[0][5].map((_,i)=>['#'+(i+1),...[0,1,2].map(j=>{
            const x=state.fits[j]?.[0][5][i];return x<0?'<em>'+n(x,4)+'</em>':n(x,4);
          }),n(last[1][i],3)]));
      }else data+='<p>'+t('Waiting for a solve in this control step.','等待本控制步的求解结果。')+'</p>';
    }
    values.innerHTML=data;
  }
  function reset(episode,cfg,src){
    init=episode;config=cfg;source=src;change('');
    const software=$('.w-model').dataset.engine==='kinematics';
    const variant=$('.w-variant');
    variant.textContent=[software?t('Joint projection','关节投影'):'',init.extension?t('Transfer test','本站外推'):''].filter(Boolean).join(' · ');
    variant.hidden=!variant.textContent;
    const label=t('Target ','要求 ')+n(init.speed,1)+' m/s';
    speed.textContent=label;
    const detail=t('Mass ','质量 ')+n(init.mass,2)+' kg · '+t('Initial height ','初始质心高度 ')+n(init.height)+' m';
    speed.title=detail;
    $('.blurb').textContent=t('Optimax14 · Simulation with full state. Green rings mark contact samples. Blue traces the centre of mass. Drag to orbit. ',
      'Optimax14 · 全状态仿真。绿圈标出采样接触点，蓝线表示质心轨迹。拖动可旋转。')+
      (init.extension?t('We added this body with the default pose and a target of 0.8 m/s.','本站外推使用该模型的默认姿态，要求速度为 0.8 m/s。'):
       config.robot==='g1'?t('G1 stays up in both 20 s checks, though its path differs from native Python.','G1 在两组 20 秒对照中均未倒，路径与原生 Python 有差异。'):
       t('Try a 0.5 m/s push, then compare Go2 and Go1.','可设 0.5 m/s 横推，对照 Go2 和 Go1。'));
    ref=document.createElement('a');ref.target='_blank';ref.rel='noopener noreferrer';
    ref.href='https://github.com/google-deepmind/mujoco_menagerie/tree/'+pinned.menagerie+'/'+src.folder;
    ref.textContent=t(' Robot model ↗',' 模型来源 ↗');$('.blurb').append(ref);
  }
  function paint(s){
    state=s;
    decoder.hidden=s.op!=='params';
    if(!decoder.hidden&&!decoder.childElementCount)decoder.innerHTML=gainMarkup();
    const g=s.groups,failed=!!g.test?.[0],done=s.done;
    const label=n(s.time)+' s';
    text(clock,label);
    clock.title=t('COM sampled at ','质心采样于 ')+n(s.sample)+' s';
    text(status,(done?failed?t('Fell','跌倒'):t('Upright','未跌倒'):'X')+'  '+n(s.com[0],3)+' m');
    status.dataset.verdict=done?failed?'fell':'upright':'';
    const active=!!s.force;
    force.hidden=!active&&s.op!=='point';
    text(force,active?'Fᵧ '+n(s.force,1)+' N':s.op==='point'?'#'+s.feet.length+' '+(g.point[3]?t('Swing','摆动'):t('Stance','支撑')):'');
    force.classList.toggle('w-red',active);
    force.title=s.forceFresh?t('Force written this tick','本步横推力'):t('Last force written','上一步写入的推力');
    const peak=g.clip?Math.max(...g.clip[0].map(Math.abs)):null;
    const latest=s.fits.at(-1)?.[0];
    const numbers=[s.contact.length+' · '+n(s.com[2],2)+' m',
      peak==null?t('Pending','待计算'):n(peak,1)+' N·m',latest?latest[0]+'×'+latest[1]:s.fits.length+'/3',gains];
    const hot=[['sample','anchor','state','point','test'].includes(s.op),['torque','clip'].includes(s.op),
      ['weights','solve'].includes(s.op),s.op==='params'];
    buttons.forEach((b,i)=>{text(b.lastChild,numbers[i]);b.classList.toggle('w-hot',hot[i])});
    buttons[0].title=t('Contact count and centre-of-mass height sampled at ','接触数与质心高度，采样时刻 ')+n(s.sample)+' s';
    buttons[1].title=t('Peak absolute motor torque in this step','本步电机力矩绝对值峰值');
    fits.forEach((b,i)=>{
      const v=s.fits[i]?.[0];
      b.disabled=!v;
      text(b.lastChild,v?n(v[3],3):'—');
      b.classList.toggle('w-here',s.op==='solve'&&i===s.fits.length-1);
      b.title=(v?t('Visit pass ','查看第 ')+(i+1)+t(' · rank ',' 轮 · 秩 ')+v[2]:t('Not computed yet','尚未计算'));
    });
    if(mode)details();
  }
  values.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.at){change('');inspect(+b.dataset.at)}
    else passAt(+b.dataset.i);
  };
  fits.forEach((b,i)=>b.onclick=()=>passAt(i));
  buttons.forEach(b=>b.onclick=()=>change(b.dataset.detail));
  $('.w-back').onclick=()=>change('');
  document.addEventListener('keydown',e=>{
    if(mode&&e.key==='Escape'){e.preventDefault();change('')}
  },{signal});
  return {paint,reset,close:()=>change('')};
}
