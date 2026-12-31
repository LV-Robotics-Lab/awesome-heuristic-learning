import {source} from './guide.js';

export function css(url){
  if([...document.styleSheets].some(x=>x.href===url.href)||[...document.querySelectorAll('link')].some(x=>x.href===url.href))return;
  const link=document.createElement('link');link.rel='stylesheet';link.href=url;document.head.append(link);
}
export function layout(t,svg,s){
  return '<div class="bench rv-bench '+s.id+'">'+
    '<div class="stage"><div class="stage-head">'+s.top+'</div>'+
      '<div class="rv-main">'+s.html+'<div class="rv-wait" role="status"></div></div>'+
      '<div class="measure"><button class="rv-prev" title="'+t('Previous computed step','回到上一计算步骤')+'">'+svg('left')+'</button>'+
      '<output class="rv-count">—</output><input class="rv-seek" type="range" min="0" value="0" max="0" aria-label="'+t('Review computed steps','回看已执行步骤')+'">'+
      '<button class="rv-end">'+t('Run to end','运行到结束')+svg('right')+'</button></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+t('Program','程序')+'</strong>'+
      '<span class="program-size"></span><div class="version">'+
      [['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['raw',t('Original','原始代码')]].map(([key,name])=>
        '<button data-version="'+key+'">'+name+'</button>').join('')+'</div></div>'+
      '<div class="scrollcode"><div class="listing"></div><div class="rv-guide" hidden></div>'+
        '<div class="rv-raw" hidden><div class="rv-rawbar"><select aria-label="'+t('Source file','源文件')+'"></select>'+
        '<a target="_blank" rel="noopener noreferrer">'+t('Open source','打开源码')+' ↗</a></div><pre></pre></div></div>'+
      '<div class="watch"><span></span><output></output><button class="rv-location"></button></div></div>'+
    '<div class="tools"><button class="toggle"></button>'+
      '<button class="step">'+svg('step')+'<span>'+t('Step','单步')+'</span></button>'+
      '<button class="reset">'+svg('reset')+'<span>'+t('Reset','重置')+'</span></button>'+
      '<label class="speed"><select aria-label="'+t('Execution speed','运行速度')+'">'+[.25,.5,1,2,4].map(x=>
        '<option value="'+x+'" '+(x===1?'selected':'')+'>'+x+'×</option>').join('')+'<option value="trace">'+t('By line','逐行')+'</option></select>'+svg('down')+'</label>'+
      '<span class="runstate"></span><button class="enlarge">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><div class="lab-caption"><span class="blurb"></span></div>'+
      '<span class="references"><button class="notes">'+t('Project details','项目详情')+'</button>'+
      '<button class="upstream check-toggle">'+t('Verification','复现核对')+'</button>'+
      '<a class="upstream original-link" href="'+s.link+'" target="_blank" rel="noopener noreferrer">'+t('Source','源码')+' ↗</a></span></div>';
}


export const names={go2:'Go2',spot:'Spot',anymal:'ANYmal C',g1:'G1',h1:'H1',a1:'A1',go1:'Go1'};
export const gains='GKORUkjyz';
export function experiment(t){
  const options=(items,f)=>items.map(x=>'<option value="'+x+'">'+f(x)+'</option>').join('');
  const select=(key,en,zh,inner)=>'<select class="w-'+key+'" aria-label="'+t(en,zh)+'" disabled>'+inner+'</select>';
  const robot=select('walker','Robot','机型',
    '<optgroup label="'+t('In run.py','原版 run.py')+'">'+options(Object.keys(names).slice(0,5),k=>names[k])+'</optgroup>'+
    '<optgroup label="'+t('Our transfer checks','本站外推')+'">'+options(['a1','go1'],k=>names[k])+'</optgroup>');
  const shove=select('shove','Side shove every 3 seconds','每 3 秒施加横推',options([0,.25,.5,.6,.8,1.2],v=>
    v?t('Push ','横推 ')+v+' m/s':t('No push','无横推')));
  const seconds=select('seconds','Episode length','运行时长',options([4,8,20],k=>k+' s'));
  const labels={track:t('Follow','跟随'),side:t('Side','侧面'),feet:t('Feet','足部'),top:t('Top','俯视')};
  const camera=select('camera','Camera','视角',options(Object.keys(labels),k=>labels[k]));
  const titles={support:t('Contact','接触'),motors:t('Motors','电机'),details:t('Solver','求解器'),gains:t('9 gains','九个参数')};
  const menu=Object.entries(titles).map(([key,name])=>
    '<button data-detail="'+key+'"><small>'+name+' ↗</small><b>—</b></button>').join('');
  const panel=[1,2,3].map(p=>'<button class="w-fit" disabled data-pass="'+p+'"><i>'+p+'</i><b>—</b></button>').join('');
  return {id:'walk977',link:source,
    top:'<strong class="walk977-title">'+t('Walk','步行')+'</strong>'+robot+shove+seconds,
    html:'<div class="w-field">'+
      '<canvas class="w-model" aria-label="'+t('MuJoCo walking simulation. Drag to orbit or scroll to zoom.','MuJoCo 步行仿真，可拖动旋转、滚轮缩放。')+'"></canvas>'+
      '<div class="w-upper"><output class="w-clock"></output><output class="w-speed"></output>'+
      camera+'<button class="w-home" title="'+t('Reset view','恢复视角')+'" aria-label="'+t('Reset view','恢复视角')+'">⌖</button></div>'+
      '<div class="w-lower"><output class="w-result"></output><output class="w-pulse"></output>'+
      '<button class="w-jump" title="'+t('Compute to the first lateral push','算到首次横推')+'">'+t('To push','到横推')+' ↦</button></div>'+
      '<output class="w-variant"></output><div class="w-decoder" hidden></div></div>'+
      '<div class="w-hud"><div class="w-summary">'+menu+'</div><div class="w-solves">'+
      '<span>'+t('Residual','残差')+' ‖r‖</span>'+panel+'</div></div>'+
      '<aside class="w-more" hidden><div class="w-bar"><strong></strong>'+
      '<button class="w-back" aria-label="'+t('Close details','关闭详情')+'">×</button></div>'+
      '<div class="w-values"></div></aside>'
  };
}
