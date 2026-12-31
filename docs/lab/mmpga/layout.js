
export const source='https://github.com/york1to/mmpga/tree/5ab57a37461845c04f8f3c87f26457f51fcfa64a';
export function css(url){
  if([...document.querySelectorAll('link')].some(x=>x.href===url.href))return;
  const link=document.createElement('link');link.rel='stylesheet';link.href=url;document.head.append(link);
}
export function layout(t,svg){
  const button=(k,a,b)=>'<button type="button" data-jump="'+k+'">'+t(a,b)+' ↦</button>';
  const meter=(k,a,b)=>'<button data-metric="'+k+'"><small>'+t(a,b)+' ↗</small><b>—</b></button>';
  const way=t('Original plan','原生规划');
  const view=t('View','视角');
  const camera=['auto','room','hand','object','top'].map((k,j)=>'<option value="'+k+'">'+
    t(['Follow','Room','Gripper','Headphones','Above'][j],['跟随','全景','夹爪','耳机','俯视'][j])+'</option>').join('');
  const info=t('A Python planner chose the waypoints offline. The browser drives, grips and tests support in MuJoCo using simulator state.',
    'Python 离线规划路点。浏览器读取仿真状态，在 MuJoCo 中实时行驶、夹取和检测支撑。');
  return '<div class="bench rv-bench mmpga">'+
    '<div class="stage"><div class="stage-head">'+
      '<strong class="mmpga-title">'+t('Headphones','耳机抓放')+'</strong>'+
      '<span class="mp-mode">'+t('Offline plan · Live control','离线规划 · 在线控制')+'</span>'+
      '<select class="mp-way" aria-label="'+way+'" disabled><option value="2">'+t('2 · Check start','方案 2 · 重查起点')+'</option>'+
      '<option value="1">'+t('1 · Direct','方案 1 · 直接')+'</option></select></div>'+
      '<div class="rv-main"><div class="mp-room">'+
        '<canvas class="mp-model" aria-label="'+t('Live simulation. Drag to orbit and scroll to zoom.','实时仿真。拖动旋转，滚动缩放。')+'"></canvas>'+
        '<span class="mp-label mp-pick" hidden>'+t('Pick','取')+'</span><span class="mp-label mp-place" hidden>'+t('Place','放')+'</span>'+
        '<div class="mp-top"><output class="mp-time"></output><output class="mp-phase"></output>'+
          '<select class="mp-camera" aria-label="'+view+'" disabled>'+camera+'</select>'+
          '<button class="mp-reset-view" disabled title="'+t('Reset view','恢复视角')+'" aria-label="'+t('Reset view','恢复视角')+'">⌖</button></div>'+
        '<div class="mp-low"><output class="mp-event"></output>'+
          '<button class="mp-shapes" aria-pressed="false" disabled>'+t('Collisions','碰撞体')+'</button></div>'+
        '<div class="mp-fallback" hidden></div>'+
      '</div>'+
      '<div class="mp-telemetry"><div class="mp-metrics">'+meter('drive','Base','底盘')+meter('gap','Jaw gap','夹爪开度')+
        meter('contact','Jaw load','夹持力')+meter('support','Support test','支撑判定')+'</div>'+
        '<div class="mp-jumps"><span>'+t('Inspect','定位')+'</span>'+button('grasp','Grip','夹取')+button('support','Check','验支撑')+
          button('let','Release','松手')+button('placement','Landing','落点')+'</div></div>'+
      '<aside class="mp-detail" hidden><div><strong></strong><button class="mp-close" aria-label="'+t('Close','关闭')+'">×</button></div><article></article></aside>'+
      '<div class="rv-wait" role="status"></div></div>'+
    '<div class="measure"><button class="rv-prev" title="'+t('Previous computed step','上一已算操作')+'">'+svg('left')+'</button>'+
      '<output class="rv-count">—</output><input class="rv-seek" type="range" min="0" value="0" max="0" aria-label="'+t('Review computed operations','回看已算操作')+'">'+
      '<button class="rv-end">'+t('Run to end','运行到结束')+svg('right')+'</button></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+t('Controller','控制器')+'</strong>'+
      '<span class="program-size">JS · 500 Hz</span><div class="version">'+
      [['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['raw',t('Original','原始代码')]].map(([key,name])=>
        '<button data-version="'+key+'">'+name+'</button>').join('')+'</div></div>'+
      '<div class="scrollcode"><div class="listing"></div><div class="rv-guide" hidden></div>'+
        '<div class="rv-raw" hidden><div class="rv-rawbar"><select aria-label="'+t('Source file','源文件')+'"></select>'+
        '<a target="_blank" rel="noopener noreferrer">'+t('Open source','打开源码')+' ↗</a></div><pre></pre></div></div>'+
      '<div class="watch"><span></span><output></output><button class="rv-location"></button></div></div>'+
    '<div class="tools"><button class="toggle"></button>'+
      '<button class="step">'+svg('step')+'<span>'+t('Step','单步')+'</span></button>'+
      '<button class="reset">'+svg('reset')+'<span>'+t('Reset','重置')+'</span></button>'+
      '<label class="speed"><select aria-label="'+t('Target speed','目标倍速')+'">'+[.25,.5,1,2,4].map(x=>
        '<option value="'+x+'" '+(x===1?'selected':'')+'>'+x+'×</option>').join('')+'<option value="trace">'+t('By line','逐行')+'</option></select>'+svg('down')+'</label>'+
      '<span class="runstate"></span><button class="enlarge">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><div class="lab-caption"><span class="blurb">'+info+'</span></div>'+
      '<span class="references"><button class="notes">'+t('Project details','项目详情')+'</button>'+
      '<button class="upstream check-toggle">'+t('Verification','复现核对')+'</button>'+
      '<a class="upstream original-link" href="'+source+'" target="_blank" rel="noopener noreferrer">'+t('Source','源码')+' ↗</a></span></div>';
}
