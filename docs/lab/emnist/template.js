import {dataURL,link} from './data.js';
import {letters} from './guide.js';

export function layout(t){
  const b=(cls,name)=>'<button type="button" class="em-'+cls+'">'+name+'</button>';
  return {
    id:'emnist',style:new URL('style.css',import.meta.url),link,
    loading:t('Loading the 650-byte program and NumPy…','正在载入 650 字节程序和 NumPy…'),
    delay:320,chunk:24,note:t('Try the same letter with and without the transpose.','试试同一张字母图像转置前后的效果。'),
    top:'<span class="em-picker"></span><div class="em-index">'+
      '<button class="em-prev" aria-label="'+t('Previous letter','上一张')+'">‹</button>'+
      '<input type="number" value="0" min="0" max="20799" step="1" aria-label="'+t('Test image index','测试图编号')+'">'+
      '<button class="em-next" aria-label="'+t('Next letter','下一张')+'">›</button></div>'+
      '<select class="em-orient" aria-label="'+t('Image orientation','图像方向')+'">'+
        '<option value="upright">'+t('Upright','转正')+'</option><option value="stored">'+t('As stored','文件原图')+'</option></select>',
    html:'<div class="em-body"><div role="group" class="em-bar" aria-label="'+t('Letter inspector','字母分析')+'">'+
       [t('Trace','过程'),t('Draw','手写'),t('Weights','权重'),t('Samples','样本')].map((x,i)=>
         '<button data-ep="'+i+'" aria-pressed="'+!i+'">'+x+'</button>').join('')+
       '<span class="em-reveal"></span></div>'+
       '<section class="em-page em-main"><div class="em-pair">'+
        '<div class="em-side"><div class="em-cap"><b class="em-cap-name">28 × 28</b><span class="em-ref">—</span></div>'+
          '<canvas width="392" height="392" class="em-raster" aria-label="'+t('Input pixels with a slant axis','输入像素和倾斜轴')+'"></canvas></div>'+
        '<div class="em-side"><div class="em-cap"><b class="em-title"></b><span class="em-k"></span></div>'+
          '<canvas width="420" height="420" class="em-maps" aria-label="'+t('Intermediate maps','中间计算结果')+'"></canvas>'+
          '<div class="em-rank" hidden>'+Array.from({length:5},()=>'<button><b></b><span><i></i></span><code></code></button>').join('')+'</div></div>'+
      '</div><div class="em-lower"><div class="em-cap"><span class="em-desc"></span><span class="em-fval"></span></div>'+
      '<canvas width="900" height="100" class="em-f" aria-label="'+t('Four grids of pooled edge strengths','四个方向的特征网格')+'"></canvas></div>'+
      '<div class="em-tag"></div></section>'+
      '<section class="em-page em-draw" hidden><div class="em-padbox"><canvas width="560" height="560" class="em-pad" aria-label="'+t('Write one letter','写一个字母')+'"></canvas>'+
      '<span>'+t('Draw A–Z','写一个字母')+'</span></div><div class="em-controls">'+
       b('undo',t('Undo stroke','撤销一笔'))+b('clear',t('Clear','清空'))+
       b('file-open',t('Open image','打开图片'))+'<input class="em-file" type="file" hidden accept="image/png,image/jpeg,image/webp">'+
       b('run',t('Classify','识别'))+'</div><small>'+t('Your drawing is fitted to 28 × 28 and stays on this device.','手写输入会缩放到 28 × 28，仅在本机处理。')+'</small></section>'+
      '<section class="em-page em-inspect" hidden><div class="em-select"><label>'+t('Score row','得分行')+
       ' <select class="em-row"></select></label><label>'+t('Feature','特征')+' <select class="em-col"></select></label></div>'+
       '<code class="em-key"></code><div class="em-info"><span class="em-ord"></span><span class="em-digits"></span></div>'+
       '<div class="em-weights"></div><div class="em-info"><span class="em-coef"></span><span class="em-power"></span></div>'+
       '<div class="em-product"></div><small>'+t('Eight characters supply this row. Select any of its 64 weights.','八个字符对应一行，选择任意一个权重查看解码。')+'</small></section>'+
      '<section class="em-page em-samples" hidden><div class="em-class">'+letters.split('').map((ch,i)=>'<button data-group="'+i+'">'+ch+'</button>').join('')+'</div>'+
       '<div class="em-sheet"></div><div class="em-page-nav">'+b('prev10','‹ 10')+'<output></output>'+b('next10','10 ›')+'</div>'+
       '<small>'+t('800 examples per label. Uppercase and lowercase share a label.','每类 800 张，大小写共用同一标签。')+'</small></section>'+
      '<div class="em-foot"><a href="'+dataURL+'" rel="noopener noreferrer" target="_blank">EMNIST Letters ↗</a><span class="em-status"></span></div>'+
      '<div class="em-busy"><span role="status">'+t('Checking the 20,800 test images…','正在校验 20,800 张测试图…')+'</span>'+
       b('retry',t('Retry','重试'))+b('hand',t('Write a letter','手写字母'))+'</div></div>'
  };
}
