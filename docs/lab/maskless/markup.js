import {root} from './program.js';
import {credits} from './source.js';

export function markup(svg,t){
  return '<div class="bench maskless"><div class="stage"><div class="stage-head">'+
    '<strong class="ms-title">Maskless</strong>'+
    '<select class="ms-clip" aria-label="'+t('Camera sequence','画面序列')+'">'+
      '<option value="rink">'+t('Puck collision','圆盘碰撞')+'</option>'+
      '<option value="chair">'+t('Chair reflection','椅子倒影')+'</option></select>'+
    '<select class="ms-model" aria-label="'+t('Tracker','跟踪程序')+'">'+
      '<option value="kernel">'+t('Core','基础版')+'</option>'+
      '<option value="refine">'+t('Refined','改进版')+'</option></select></div>'+
    '<div class="viewport ms-screen"><div class="ms-toolbar"><strong class="ms-phase"></strong>'+
      '<select class="ms-view" aria-label="'+t('Image layer','图层')+'">'+
        '<option value="auto">'+t('Auto','自动')+'</option><option value="rgb">'+t('Raw RGB','原始 RGB')+'</option>'+
        '<option value="posterior">'+t('Posterior','后验概率')+'</option><option value="labels">'+t('Labels','掩码')+'</option></select>'+
      '<button class="ms-edit">'+t('Edit frame 1','编辑首帧')+'</button>'+
      '<div class="ms-brushes" hidden><select class="ms-class" aria-label="'+t('Label','标签')+'"></select>'+
        '<input class="ms-size" type="range" min="3" max="45" step="1" value="13" aria-label="'+t('Brush radius','画笔半径')+'"></div></div>'+
      '<div class="ms-picture"><canvas class="ms-canvas" role="img"></canvas><canvas class="ms-lens" aria-hidden="true" width="224" height="224" hidden></canvas></div>'+
      '<div class="ms-details"><div class="ms-numbers"></div><output class="ms-probe"></output></div>'+
      '<div class="ms-status" role="status"></div></div>'+
    '<div class="measure"><strong class="ms-count">—</strong>'+
      '<input class="ms-history" type="range" min="0" max="59" step="1" value="0" aria-label="'+t('Review computed frames','回看已计算的帧')+'">'+
      '<button class="ms-next">'+t('Next frame','下一帧')+'</button><button class="ms-end">'+t('Run to end','运行到结束')+'</button></div>'+
    '<div class="measure ms-accept" hidden><span role="status"></span>'+
      '<button class="ms-revert">'+t('Restore','恢复')+'</button><button class="ms-cancel">'+t('Cancel','取消')+'</button>'+
      '<button class="ms-apply">'+t('Apply','应用')+'</button></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+t('Program','程序')+'</strong>'+
      '<span class="program-size"></span><div class="version"><button data-version="trace">'+t('Live trace','逐行执行')+'</button>'+
      '<button data-version="guide">'+t('Explain','讲解')+'</button><button data-version="raw">'+t('Original','原始代码')+'</button></div></div>'+
      '<div class="scrollcode"><div class="listing"></div><div class="ms-guide ms-reading" hidden></div><div class="ms-source" hidden></div>'+
      '<div class="ms-guide ms-drawing" hidden><h3>'+t('Change the first mask','修改首帧掩码')+'</h3><p>'+
        t('Choose a label and paint over the image. Use Erase to mark background. The slider sets the radius in camera pixels.',
          '选择标签，在画面上涂抹。「擦除」把像素设为背景。滑块调整画笔半径，单位是原图像素。')+'</p><p>'+
        t('With the image focused, use the arrow keys to move the brush and Space to paint. Hold Shift to move faster.',
          '聚焦到画面后，用方向键移动画笔，按空格涂色。按住 Shift 可以加速移动。')+'</p>'+
      '<section><h4></h4><p>'+t('Keep some background and at least one pixel of each object. Apply starts a new run. Restore returns to the supplied labels. Cancel leaves the run unchanged.',
        '保留部分背景和每个目标的至少一个像素。「应用」会开始新的一轮，「恢复」会取回原始标注。「取消」会保留之前的运行。')+'</p></section></div></div>'+
      '<div class="watch"><span></span><output></output><button class="ms-link"></button></div></div>'+
    '<div class="tools"><button class="toggle"></button><button class="step">'+svg('step')+'<span>'+t('Step','单步')+'</span></button>'+
      '<button class="reset">'+svg('reset')+'<span>'+t('Reset','重置')+'</span></button>'+
      '<label class="speed"><select aria-label="'+t('Execution speed','执行速度')+'">'+
        '<option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1" selected>1×</option>'+
        '<option value="2">2×</option><option value="4">4×</option></select>'+svg('down')+'</label>'+
      '<span class="runstate"></span><button class="enlarge">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><div class="lab-caption"><span class="blurb"></span></div>'+
    '<span class="references"><button class="notes">'+t('Project details','项目详情')+'</button>'+
      '<button class="upstream check-toggle">'+t('Verification','复现核对')+'</button>'+
      '<a class="upstream original-link" href="'+root+'" target="_blank" rel="noopener noreferrer">'+t('Source','源码')+' ↗</a></span></div>';
}

export function blurb(clip,t){
  return clip==='chair'?t('Track the dark reflection behind the green chair as people pass. Only the first frame is labeled. ',
    '跟踪绿色椅子后方的深色倒影，观察行人遮挡时的变化。只提供首帧标注。')+credits():
    t('Track two pucks through a collision. Edit their first labels or compare the two trackers. The only inputs are camera frames from MuJoCo and the initial mask.',
      '观察两枚圆盘碰撞后的跟踪结果。可以修改首帧标注，或切换两个版本比较。程序只读 MuJoCo 相机画面和初始掩码。');
}
