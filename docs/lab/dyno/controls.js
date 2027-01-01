import {names} from './notes.js';

export function raceControls(search,t,picker){
  const choices=Object.entries(names);
  const race=choices.find(([id])=>id===search.get('race'))?.[0]??'sonnet';
  const seeds=Array.from({length:20},(_,i)=>100+i);
  const raceSeed=seeds.find(s=>String(s)===search.get('raceSeed'))??100;
  const head=picker('race',t('Dyno controller','Dyno 控制器'),choices,race)
    +picker('raceSeed',t('Held-out start','保留开局'),seeds.map(s=>[s,t('Seed ','种子 ')+s]),raceSeed);
  const extra='<div class="g1-probes dyno-probes">'+
    '<span class="dyno-height"></span>'+
    '<div class="dyno-knees"><span>'+t('Knee','膝角')+'</span><span>'+t('Left','左')+'</span><span>'+t('Right','右')+'</span>'+
    [t('Angle','实测'),t('Aim','目标'),'rad/s'].map(label=>'<span>'+label+'</span><b></b><b></b>').join('')+
    '</div></div><button class="g1-inspect" title="'+t('Pause after the left knee command','在左膝指令发出后暂停')+'">'+
    t('Inspect knee','查看膝控')+'</button>';
  const note=t('Change programs while keeping the same start. G1 has 20 s to cover ground without falling or leaving the 2 m lane. Byte counts exclude a shared 3,149 B interface.',
    '保持开局不变，切换程序。G1 要在 20 秒内尽量走远，跌倒或离开两米宽的赛道即结束。字节数不含共用的 3,149 字节接口。');
  let cells,height,size,seen=false;
  const set=(el,v)=>{if(el.textContent!==v)el.textContent=v};
  function bind(panel,reload,inspect){
    panel.querySelector('.g1-inspect').onclick=inspect;
    for(const key of ['race','raceSeed']){
      const el=panel.querySelector('.g1-'+key);
      el.onchange=()=>{
        const url=new URL(location.href);
        url.searchParams.delete('line');
        url.searchParams.set(key,el.value);
        reload(url,'.g1-'+key);
      };
    }
    cells=panel.querySelectorAll('.dyno-knees b');
    height=panel.querySelector('.dyno-height');
    size=panel.querySelector('.program-size');
  }
  function paint({race:s,own}){
    if(!s)return;
    if(own)set(size,own.toLocaleString('en-US')+' B');
    set(height,t('Hip ','髋高 ')+s.height.toFixed(3)+' m');
    for(let i=0;i<6;i++){
      const v=s.knees[i%2][i>>1];
      set(cells[i],v.toFixed(i<4?2:1));
    }
  }
  function originals(raw,scroller,task,render){
    if(seen||!task.typed)return;
    seen=true;
    const label=document.createElement('label'),files=document.createElement('select');
    label.className='g1-files';
    files.setAttribute('aria-label',t('Published race files','作者公开的赛跑源码'));
    task.typed.forEach((file,i)=>files.append(new Option(file.name,String(i))));
    label.append(files);raw.before(label);
    files.onchange=()=>{
      const file=task.typed[Number(files.value)];
      task.language=files.value==='1'?'Python':'Dyno · '+names[race];
      task.raw=file.text;task.source=file.href;
      render();scroller.scrollTop=0;
      set(raw.closest('.bench').querySelector('.watch output'),task.language);
    };
  }
  return {race:true,options:{race,raceSeed},head,extra,bind,paint,note,originals};
}
