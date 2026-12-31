import {revision} from './source.js';

const labels={
  nominal:['Nominal','无扰动'],delay10:['Delay 10 ms','延迟 10 ms'],delay20:['Delay 20 ms','延迟 20 ms'],
  noise:['Sensor noise','传感器噪声'],heavy:['Mass +5%','增重 5%'],slippery:['Friction 0.55','摩擦 0.55'],
  push:['Side push','侧推 100 N'],friction:['Vary friction','随机摩擦'],com:['Shift COM','躯干质心偏移'],
  encoder:['Encoder bias','编码器偏置'],heading:['Yaw drift','航向漂移'],noise_delay20:['Noise + lag','噪声与延迟'],
  random:['Random mix','随机组合'],all:['Five factors','五项叠加']
};

export function danceControls(search,t,picker){
  const id=search.get('condition'),seed=Number(search.get('trial'));
  const condition=Object.hasOwn(labels,id)?id:'nominal',trial=[42,43,44,45,46].includes(seed)?seed:42;
  const push=['push','all'].includes(condition);
  const head=picker('condition',t('Dance test','舞蹈测试工况'),Object.entries(labels).map(([k,v])=>[k,t(...v)]),condition)+
    picker('trial',t('Simulation seed','仿真种子'),[42,43,44,45,46].map(i=>[i,'#'+i]),trial);
  const extra='<div class="g1-probes g1-recovery ct-probes"><span>'+t('Foot contact','足底接触')+'</span>'+
    '<div class="g1-sole">'+'<i></i>'.repeat(8)+'</div><span class="g1-air"></span>'+
    '<span class="g1-outcome"></span></div>'+
    '<div class="ct-ankle"><span>'+t('Left ankle','左踝俯仰')+'</span>'+
    ['q','cmd','τ'].map(key=>'<span><i>'+key+'</i><b>—</b></span>').join('')+'</div>'+
    '<button class="g1-inspect">'+
    (push?t('First push','首次侧推'):t('Balance at 0.5 s','0.5 秒的平衡'))+'</button>';
  const note=t('G1 tracks a dance for 18.6 s in MuJoCo. The browser fetches the LAFAN1 motion separately. On hardware a trained standing policy runs before and after the dance.',
    'G1 在 MuJoCo 中跟随 18.6 秒舞蹈。浏览器单独获取 LAFAN1 动作。真机舞蹈前后的站立由训练好的策略完成。');
  let dots,label,outcome,ankle,published,source,last,opening=false;
  function bind(panel,reload,inspect){
    const q=x=>panel.querySelector(x);
    for(const name of ['condition','trial']){
      const field=q('.g1-'+name);
      field.onchange=()=>{
        const url=new URL(location.href);
        url.searchParams.delete('line');
        if(field.value===(name==='condition'?'nominal':'42'))url.searchParams.delete(name);
        else url.searchParams.set(name,field.value);
        reload(url,'.g1-'+name);
      };
    }
    q('.g1-trial').title=['nominal','delay10','delay20','heavy','slippery','push'].includes(condition)?
      t('This condition is deterministic. All five seeds use the same inputs.','本工况没有随机扰动，5 个种子的输入一致。'):
      t('Choose the random seed for this condition.','选择此工况的随机种子。');
    q('.g1-condition').title=condition==='random'?
      t('Friction, torso mass centre, sensor noise, delay, encoder bias and yaw drift',
        '摩擦、躯干质心、传感器噪声、延迟、编码器偏置与航向漂移'):
      condition==='all'?t('Noise, 20 ms delay, extra mass, low friction and pushes',
        '噪声、20 毫秒延迟、增重、低摩擦和侧推'):t(...labels[condition]);
    dots=Array.from(q('.g1-sole').children);
    ankle=Array.from(q('.ct-ankle').querySelectorAll('b'));
    q('.ct-ankle').setAttribute('aria-label',t('Left ankle pitch sensor, latest queued target and applied torque','左踝俯仰读数、最新入队目标与施加力矩'));
    label=q('.g1-air');outcome=q('.g1-outcome');
    q('.g1-inspect').onclick=inspect;
    const film=document.createElement('a');
    film.href='https://github.com/Huy-Quang-Dao/codeTrack/blob/'+revision+'/media/sim_vs_real.mp4';
    film.className='upstream ct-film';film.rel='noopener noreferrer';film.target='_blank';
    film.textContent=t('G1 hardware video','G1 真机对照视频');
    q('.references').prepend(film);
  }
  function originals(raw,scroller,task,render,signal){
    published??={raw,scroller,task,render,signal};
  }
  function paint({recovery:r,track:s}){
    if(!s)return;
    dots.forEach((dot,i)=>dot.classList.toggle('lit',!!(r.mask&(1<<i))));
    const n=r.mask.toString(2).split('1').length-1;
    label.parentNode.setAttribute('aria-label',n+t(' of 8 foot contacts',' / 8 个足底接触点'));
    const detail=s.force?'100 N →':r.other?t('Body contacts ','身体触地 ')+r.other:'';
    if(label.textContent!==detail)label.textContent=detail;
    const end=s.result===null?'':s.result==='complete'?t('Complete','完成'):t('Stopped','停止');
    if(outcome.textContent!==end)outcome.textContent=end;
    outcome.classList.toggle('failed',s.result!==null&&s.result!=='complete');
    [s.sensed,s.issued,s.applied].forEach((x,i)=>{
      const v=x===null?'—':i<2?(180*x/Math.PI).toFixed(1)+'°':x.toFixed(1)+' N·m';
      if(ankle[i].textContent!==v)ankle[i].textContent=v;
      ankle[i].classList.toggle('active',s.last===['sense','queue','apply'][i]);
    });
    last=s.last;
    if(source)return source(last);
    if(!opening&&published&&!published.raw.hidden){
      opening=true;
      const {raw,signal}=published;
      raw.firstChild.textContent=t('Loading the source…','正在载入代码…');
      import('./original.js').then(({bindSource})=>{
        if(!signal?.aborted&&raw.isConnected){
          source=bindSource(published,t);source(last);
        }
      }).catch(()=>{
        opening=false;raw.firstChild.textContent=t('Open the linked source.','请打开原始出处。');
      });
    }
  }
  return {head,extra,note,options:{condition,trial},bind,originals,paint};
}
