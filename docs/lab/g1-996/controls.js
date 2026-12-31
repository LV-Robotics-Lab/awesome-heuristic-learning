const angles=Array.from({length:12},(_,i)=>i*30);
function read(params,k,allowed,fallback){
  const s=params.get(k);
  return allowed.find(v=>String(v)===s)??fallback;
}
export function pulseControls(params,t,picker){
  const levels=[0,30,40,60],slots=[0,1,2,3,4,5,6,7];
  const options={
    force:read(params,'newtons',levels,40),
    degrees:read(params,'angle',angles,270),
    phase:read(params,'slot',slots,2)
  };
  const {force,degrees,phase}=options;
  const head=picker('newtons',t('Push force in newtons','推力（牛）'),levels.map(x=>[x,x+' N']),force);
  const choices=angles.map(a=>[a,a+'°']);
  const times=slots.map(i=>[i,((1500+Math.round(i*500*2*Math.PI/9.4/8))/500).toFixed(3)+' s']);
  const extra='<div class="g1-probes g1-pulse"><div class="g1-pulse-settings">'+
    '<label>'+t('Direction','方向')+picker('angle',t('Push direction','推力方向'),choices,degrees)+'</label>'+
    '<label>'+t('Onset','时机')+picker('slot',t('When to push','开始施力时间'),times,phase)+'</label></div>'+
    '<span class="pulse-state"></span><span class="pulse-detail"></span></div>'+
    '<button class="g1-inspect">'+(force?t('Before push','跳到受推前'):t('Compare time','对比时刻'))+'</button>';
  let label,detail;
  function bind(panel,reload,inspect){
    const q=s=>panel.querySelector(s);
    label=q('.pulse-state');detail=q('.pulse-detail');
    for(const key of ['newtons','angle','slot']){
      const el=q('.g1-'+key);
      el.onchange=()=>{
        const url=new URL(location.href);
        url.searchParams.set(key,el.value);url.searchParams.delete('line');
        reload(url,'.g1-'+key);
      };
    }
    q('.g1-inspect').onclick=inspect;
  }
  function paint({pulse:s}){
    if(!s||!label)return;
    const {applied,start,step,status}=s;
    const messages={
      recovered:force?t('Recovered','恢复行走'):t('On pace','速度达标'),
      drift:t('Off pace','速度偏离'),
      fell:t('Fell','失稳倒地')
    };
    const msg=messages[status]||(!force?t('No push','无推力'):applied?
      t('Pushing','正在施力')+' · '+applied+' N':step===start?t('Push next','下一步施力'):step<start?
      t('Push in ','距受推 ')+((start-step)/500).toFixed(2)+' s':t('Push ended','施力结束'));
    const sub=s.last?'x '+s.last[0].toFixed(3)+'  y '+s.last[1].toFixed(3)+' m/s':
      status==='fell'?t('Height ','高度 ')+s.low.toFixed(3)+' m':
      force&&step>start?Math.min(100,(step-start)*2)+' / 100 ms':'';
    if(msg!==label.textContent)label.textContent=msg;
    if(sub!==detail.textContent)detail.textContent=sub;
    label.dataset.status=status||(applied?'on':'');
  }
  return {pulse:true,head,extra,options,bind,paint,note:t(
    'G1 walks at a requested 0.3 m/s. Change 40 N to 60 N at 270° and 3.168 s to see the same step fail. The 996 B function runs in Python in our own test scene.',
    '目标速度 0.3 米/秒。选 270°、3.168 秒，把 40 牛换成 60 牛，观察同一步为何失稳。本站用独立场景运行 996 字节 Python 函数。')};
}
