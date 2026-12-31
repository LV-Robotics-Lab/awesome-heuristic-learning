// Keep the G1 family selector light. No simulation or asset loads on other tasks.
export const modes=['supine','prone','walk','push','omni'];
export const recoverySkills=t=>[
  t('Rise · back','仰卧起身'),t('Rise · front','俯卧起身'),t('Solo walk','独立行走'),
  t('Two pushes','双次受推'),t('Turn & sidestep','全向行走')
].map((s,i)=>[4+i,s]);
const levels=[.4,.6,.8,1,1.2];
export function recoveryControls(search,t,picker){
  const mode=modes.includes(search.get('mode'))?search.get('mode'):'supine';
  const push=mode==='push',omni=mode==='omni',arena=push||omni,n=push?64:32;
  const i=Number(search.get('trial')),level=Number(search.get('dv'));
  const trial=Number.isInteger(i)&&i>0&&i<=n?i:1;
  const dv=levels.includes(level)?level:1.2;
  const head=(push?picker('dv',t('Velocity change per push','每次水平速度增量'),
    levels.map(d=>[d,d.toFixed(2)+' m/s']),dv):'')+
    (arena?picker('trial',t('Evaluation trial','评测局号'),
      Array.from({length:n},(_,i)=>[i+1,'#'+(i+1)]),trial):'');
  const checkpoint=push?t('First push','首次受推'):omni?t('Sidestep','横移'):
    mode==='walk'?t('Stride','迈步'):t('Start walking','起步交接');
  const extra='<div class="g1-probes g1-recovery"><span>'+t('Foot contact','足底接触')+'</span>'+
    '<div class="g1-sole">'+'<i></i>'.repeat(8)+'</div><span class="g1-air"></span>'+
    '<span class="g1-outcome"></span></div><button class="g1-inspect">'+checkpoint+'</button>';
  let dots,label,outcome;
  function bind(panel,reload,inspect){
    const q=x=>panel.querySelector(x);
    const field=(key,el)=>{
      if(!el)return;
      el.onchange=()=>{
        const url=new URL(location.href);
        url.searchParams.delete('line');url.searchParams.set(key,el.value);
        reload(url,'.g1-'+key);
      };
    };
    if(push){
      const picker=q('.g1-trial');
      Array.from(picker.options).forEach((opt,k)=>{opt.title=(k*360/64)+'° → '+((k*360/64+135)%360)+'°'});
      picker.title=picker.selectedOptions[0].title;
    }
    field('dv',q('.g1-dv'));field('trial',q('.g1-trial'));
    dots=Array.from(q('.g1-sole').children);label=q('.g1-air');outcome=q('.g1-outcome');
    q('.g1-inspect').onclick=inspect;
  }
  function paint({recovery:s}){
    if(!s)return;
    dots.forEach((dot,i)=>dot.classList.toggle('lit',!!(s.mask&(1<<i))));
    const count=s.mask.toString(2).split('1').length-1;
    label.parentNode.setAttribute('aria-label',count+t(' of 8 foot contacts',' / 8 个足底接触点'));
    let text=t('Distance ','距原点 ')+s.distance.toFixed(2)+' m';
    if(push&&s.push)text+='\nΔv '+dv.toFixed(2)+' m/s';
    else if(push)text+='\n'+((trial-1)*360/64)+'° → '+(((trial-1)*360/64+135)%360)+'°';
    if(omni&&s.cmd)text+='\n'+t('Target','目标')+'\nx '+s.cmd[0].toFixed(2)+' m/s\ny '+s.cmd[1].toFixed(2)+' m/s\nω '+s.cmd[2].toFixed(2)+' rad/s';
    if(s.other)text+='\n'+t('Body contacts ','身体触地 ')+s.other;
    if(label.textContent!==text)label.textContent=text;
    const status=s.passed==null?'':(s.check?s.check.s/500+' s · ':'')+
      (s.passed?t('Passed','通过'):t('Failed','未通过'));
    if(outcome.textContent!==status)outcome.textContent=status;
    outcome.classList.toggle('failed',s.passed===false);
  }
  return {skill:4+modes.indexOf(mode),options:{mode,trial,dv},head,extra,bind,paint};
}
