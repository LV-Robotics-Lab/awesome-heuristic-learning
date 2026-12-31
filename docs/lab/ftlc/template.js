import {tree} from './source.js';
export const post='https://x.com/catethos/status/2138194233022706127';
const btn=(name,text)=>'<button type="button" class="ft-'+name+'">'+text+'</button>';
const external=(href,text)=>'<a href="'+href+'" target="_blank" rel="noopener noreferrer">'+text+' ↗</a>';
const select=(name,label)=>'<select class="ft-'+name+'" aria-label="'+label+'" title="'+label+'"></select>';
export function heading(t){
  return '<select class="digit-picker" aria-label="'+t('MNIST task','手写数字任务')+'"></select>'+
    select('variant',t('Classifier','分类程序'))+'<small class="ft-status"></small>';
}
export function markup(t){
  const tabs=[t('Trace','执行'),t('Draw','手写'),t('Bytes','参数'),t('Tests','核对')];
  const src=t('MNIST test index','MNIST 测试集索引'),bin=t('Feature index','特征下标');
  return '<div class="ft-stage">'+
   '<div class="ft-tabs" role="group">'+tabs.map((v,i)=>'<button type="button" data-pane="'+i+'">'+v+'</button>').join('')+
     '<strong class="ft-result">f → —</strong></div>'+
   '<div class="ft-in">'+btn('prev','‹')+
     '<input type="number" class="ft-index" aria-label="'+src+'" title="'+src+'" min="0" max="9999" step="1" value="0">'+
     btn('next','›')+btn('upload',t('Open','选图'))+
     '<input class="ft-file" type="file" accept="image/png,image/jpeg" hidden>'+
     select('turn',t('Turn the supplied image clockwise','输入图像顺时针旋转'))+
     select('pivot',t('Rotation center on both axes','横纵轴旋转中心'))+'</div>'+
   '<div class="ft-pane ft-viz" data-tab="0">'+
    '<div class="ft-meta"><span class="ft-from"></span><button class="ft-facing" disabled></button></div>'+
    '<div class="ft-top">'+
      '<div class="ft-ink"><canvas width="448" height="448" aria-label="'+t('Pixels and centroid','输入像素及重心')+'"></canvas>'+
        '<output class="ft-xy"></output><output class="ft-skew"></output></div>'+
      '<div class="ft-read"><div class="ft-row"><span>'+t('Raw scores','原始得分')+'</span><output class="ft-heading"></output></div>'+
        '<div class="ft-scores"></div><output class="ft-selected"></output></div>'+
    '</div>'+
    '<div class="ft-row ft-key"><span>'+t('16 cells × 8 directions','16 格 × 8 方向')+'</span><output class="ft-bin"></output></div>'+
    '<canvas class="ft-grid" role="slider" aria-valuemin="0" aria-valuemax="127" aria-label="'+bin+'" width="960" height="160"></canvas>'+
    '<output class="ft-foot"></output>'+
   '</div>'+
   '<div class="ft-pane ft-write" data-tab="1" hidden>'+
     '<canvas width="560" height="560" aria-label="'+t('Draw one digit','手写单个数字')+'"></canvas>'+
     '<div class="ft-copy"><strong>'+t('Write a digit','手写一个数字')+'</strong>'+
     '<p>'+t('Draw one or more strokes, then run f. The pad fits the ink into 20 pixels and centers its mass in a 28 × 28 input.',
       '写完笔画后运行 f。先把笔迹缩放到 20 像素内，再根据重心平移到 28 × 28 图像。')+'</p>'+
       '<div>'+btn('undo',t('Undo','撤销'))+btn('clear',t('Clear','清空'))+'</div>'+
       btn('apply',t('Read drawing','识别笔迹'))+
       '<p>'+t('Open a PNG or JPEG up to 5 MB. Images stay on this device.',
         '可选 5 MB 以内的 PNG 或 JPEG。图像仅在本机处理。')+'</p></div></div>'+
   '<div class="ft-pane ft-params" data-tab="2" hidden>'+
     '<div class="ft-row"><label>b[<input type="number" class="ft-k" min="0" max="127" step="1" value="127" aria-label="'+bin+'">]</label>'+
       btn('follow',t('Follow','跟随'))+'<span class="ft-pack"></span></div>'+
     '<div class="ft-row"><output class="ft-address"></output><output class="ft-byte"></output></div>'+
     '<output class="ft-weight"></output><table><thead><tr><th>'+t('Digit','数字')+'</th><th>int32</th><th>ΔS</th><th>S</th></tr></thead><tbody></tbody></table>'+
     '<div class="ft-small">'+t('The integer factors decode from the selected bytes. ΔS is the observed score change. Unread groups have no scores.',
       '整数系数由当前字节解码。ΔS 为得分的实测变化。尚未执行的组不显示得分。')+'</div></div>'+
   '<div class="ft-pane ft-tests" data-tab="3" hidden>'+
     '<strong>'+t('MNIST · 10,000 public test images','MNIST · 公开测试集 10,000 张')+'</strong>'+
     '<div class="ft-cases">'+[0,18,211,149,259,73].map(n=>'<button data-index="'+n+'">#'+n+'</button>').join('')+'</div>'+
     '<p>'+t('The programs disagree on #18 and #211. Both miss #149. For 6 and 9, try #259 and #73.',
       '两版在 #18 和 #211 分歧，#149 均错。选 #259 和 #73 查看 6 和 9。')+'</p>'+
     '<table><thead><tr><th>'+t('C source','C 源码')+'</th><th>'+t('Original','原图')+'</th><th>'+t('Rotated × 6','旋转 × 6')+
       '</th></tr></thead><tbody><tr><td>stroke · 992 B</td><td>9,912</td><td>—</td></tr>'+
       '<tr><td>jointspin · 975 B</td><td>9,641</td><td>9,641 × 6</td></tr></tbody></table>'+
     '<p>'+t('The browser matched native C on both original runs. With jointspin, rotating the inputs 90°, 180° or 270° around 13.5 or 14 left all predictions unchanged at full grayscale (255).',
       '原图两版浏览器均逐张吻合原生 C。四视角版外部输入以 13.5 或 14 为中心，旋转 90°、180° 或 270°，灰度上限 255，六组预测均未变。')+'</p>'+
     '<p>'+t('This check covers those images and angles only. The author consulted the test set during development.',
       '仅核对这些图像和角度。作者开发时多次参考了测试集。')+'</p>'+
     '<div class="ft-links">'+external(post,t('Author','原帖'))+external(tree+'jointspin/results.csv',t('Results','原表'))+
       external('https://catethos.github.io/ftlc-mnist/',t('Original demo','原版演示'))+'</div></div>'+
   '<div class="ft-loading" role="status"><p></p>'+btn('retry',t('Retry','重试'))+btn('manual',t('Draw instead','手写输入'))+
     external('https://catethos.github.io/ftlc-mnist/',t('Author’s page','作者网页'))+'</div>'+
   '<div class="ft-error" role="status" hidden></div></div>';
}
