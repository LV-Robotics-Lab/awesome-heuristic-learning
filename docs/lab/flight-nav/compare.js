import {tag} from '../program-view/view.js?v=survey4';
import {status} from './events.js';
import {limit} from './tape.mjs';

export function compare(panel,t,signal,open,rerun){
  const $=k=>panel.querySelector('.na-'+k);
  let worker;
  function stop(){
    worker?.terminate();worker=null;
  }
  signal.addEventListener('abort',stop,{once:true});
  function begin(input){
    stop();
    open('match');
    const isDynamic=input.mode.startsWith('dynamic');
    const banner=$('match').querySelector('p'),rows=$('pairs'),footer=$('decide');
    rows.replaceChildren();footer.replaceChildren();
    const track=input.mode==='tracking',ex=['lidar','depth'].includes(input.mode);
    banner.textContent='#'+input.seed+' · '+(track?t('Visibility during 20 s','20 秒内可见帧占比'):ex?
      t('Reachable space mapped','可达空间覆盖率'):t('Distance remaining · least clearance at tick boundaries','终点余距 · 控制周期边界处的最小净空'));
    const configs=[];
    const alt=input.mode==='dynamic_depth'?'dynamic_lidar':'dynamic_depth';
    for(const mode of (isDynamic?[input.mode,alt]:[input.mode])){
      for(const model of ['compact','perf']){
        const config={...input,model,mode};
        const b=tag(rows,'button');b.disabled=true;
        tag(b,'strong','',(isDynamic?mode.endsWith('depth')?t('Depth · ','深度 · '):t('LiDAR · ','雷达 · '):'')+
          (model==='compact'?'Compact':'Perf'));
        const label=tag(b,'span','',t('Waiting','排队中'));
        const out=tag(b,'output','', '—');
        configs.push({config,b,label,out});
      }
    }
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    let i=0;
    function submit(){
      if(i>=configs.length){
        stop();footer.textContent=t('Choose a result to inspect its final step.','点一个结果，查看那一局的最后一步。');
        return;
      }
      const {config,label}=configs[i];
      label.textContent=t('Running…','运行中…');
      worker.postMessage({trial:i+1,id:i+1,config,at:limit});
    }
    worker.onmessage=({data:d})=>{
      const {config,label,b,out}=configs[i];
      if(d.error){label.textContent=t('Failed','失败');out.textContent=d.error;b.title=d.error}
      else if(d.busy){out.textContent=d.time.toFixed(2)+' s';return}
      else{
        const v=d.view,f=v.frame;
        const result=status(t,d.cfg.task,f[11]||3);
        label.textContent=result+' · '+f[8].toFixed(3)+' s';
        out.textContent=f[15].toFixed(2)+(track||ex?'%':' m  /  '+v.smallest.toFixed(3)+' m');
        b.dataset.outcome=f[11]===1||track&&f[11]===3?'pass':'other';
        b.onclick=()=>rerun(config,false,v.t);b.disabled=false;
      }
      ++i;submit();
    };
    worker.onerror=()=>{stop();footer.textContent=t('Unable to run the comparison.','对比运行失败。')};
    submit();
  }
  return {begin,stop};
}
