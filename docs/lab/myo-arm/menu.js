import {preset} from './preset.js';

export function menu(head,q,t,trackSource,picker,connect){
  const cfg=preset(q.get('myoPath'),q.get('myoSample'),q.get('myoPolicy'),q.get('myoNoise'));
  const current=cfg.path+'/'+cfg.index;
  const option=(key,value,selected)=>'<option value="'+key+'"'+(selected?' selected':'')+'>'+value+'</option>';
  const shapes=[['eight',t('Eight','八字')],['line',t('Line','直线')],['circle',t('Circle','圆形')]];
  const methods=[['direct',t('Direct','直接开环')],['feedback',t('Feedback','实时反馈')],['rehearsed',t('Rehearsed','预演开环')]];
  const data=shapes.map(([key,name])=>{
    const bank=[-1,...Array.from({length:32},(_,i)=>i)];
    return '<optgroup label="'+name+'">'+bank.map(i=>{
      const id=key+'/'+i;
      return option(id,name+' '+(i===-1?t('demo','示例'):'#'+i),id===current);
    }).join('')+'</optgroup>';
  }).join('');
  const noise=cfg.index<0?t('Published demos use clean commands','原作示例只测无噪声')
    :t('Gaussian noise on 50 actions, σ = 0.01','50 路动作加高斯噪声，σ = 0.01');
  const overlay='<div class="myo-options body-controls arm-controls">'+picker('arm',t)+
    '<select class="arm-path" aria-label="'+t('Tracking path and index','跟踪路径及编号')+'">'+data+'</select>'+
    '<select class="arm-method" aria-label="'+t('Arm controller','手臂控制器')+'">'+
      methods.map(([k,label])=>option(k,label,cfg.policy===k)).join('')+'</select>'+
    '<button type="button" class="arm-noise" aria-pressed="'+!!cfg.sigma+'" title="'+noise+'"'+
       (cfg.index<0?' disabled aria-disabled="true" tabindex="-1"':'')+'>'+t('Noise','噪声')+'</button>'+
    '<button type="button" class="dex-check" title="'+t('Compute through setup and pause at the scored start',
       '计算完准备过程，停在正式计分的起点')+'">'+t('Track','跟踪')+'</button></div>';
  function bind(bench,switchHand){
    connect(bench,switchHand);
    const path=bench.querySelector('.arm-path'),method=bench.querySelector('.arm-method');
    const change=sigma=>{
      const [kind,index]=path.value.split('/');
      switchHand('myo-reach',null,preset(kind,index,method.value,sigma));
    };
    method.onchange=path.onchange=()=>change(cfg.sigma);
    bench.querySelector('.arm-noise').onclick=()=>{if(cfg.index>=0)change(cfg.sigma?0:.01)};
    return trackSource(bench,t);
  }
  return {head,overlay,options:cfg,bind,size:t('50 muscles','50 路肌肉'),liveSource:!!globalThis.CSS?.highlights,
    note:t('Compare feedback and rehearsed open loop on Eight #24. Noise adds σ = 0.01 to actions after warm-up. Track runs the setup and all selected rehearsals before pausing. Every scored 3D error must stay under 12.5 mm.',
      '试试八字 #24 的反馈和预演开环，再开噪声。准备后每拍给动作加 σ = 0.01 的噪声。点「跟踪」会实算所选预演和准备，再停在计分起点。每拍三维误差都要小于 12.5 毫米。')};
}
