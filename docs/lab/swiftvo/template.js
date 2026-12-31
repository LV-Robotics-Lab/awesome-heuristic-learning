import {titles} from './program.js';
import {source} from './pin.js';
export const site='https://rvp-group.net/slam-dataset.html';
export const license='https://creativecommons.org/licenses/by-sa/4.0/';
const button=(key,label)=>'<button type="button" class="vo-'+key+'">'+label+'</button>';
const link=(href,text)=>'<a href="'+href+'" target="_blank" rel="noreferrer">'+text+' ↗</a>';
const select=(key,text)=>'<select class="vo-'+key+'" aria-label="'+text+'"></select>';
export function top(t){
  return '<strong>SwiftVO</strong>'+select('mode',t('Trace mode','执行模式'))+select('frame',t('Frame','相机帧'))+
    button('open',t('Open frames','选取图像'))+'<input class="vo-file" type="file" accept="image/png,image/jpeg" multiple hidden>';
}
export function template(t){
  const tabs=[t('Camera','相机'),t('Path','轨迹'),t('Weights','权重'),t('Inputs','输入')];
  const x=t('Motion cell','运动网格');
  return '<div class="vo-wrap">'+
   '<div class="vo-tabs">'+tabs.map((s,i)=>'<button data-tab="'+i+'">'+s+'</button>').join('')+'<output class="vo-count"></output></div>'+
   '<div class="vo-bar"><span class="vo-origin"></span><output class="vo-time"></output></div>'+
   '<div class="vo-camera vo-page" data-pane="0">'+
     '<div class="vo-viewport"><canvas class="vo-view" width="1024" height="576" role="slider" tabindex="0" aria-label="'+x+'" aria-valuemin="0"></canvas>'+
       '<output class="vo-watermark"></output></div>'+
     '<div class="vo-pick">'+select('lag',t('Comparison interval in frames','比较的帧间隔'))+
      button('old',t('Previous','对照帧'))+'<span class="vo-pair"></span></div>'+
     '<div class="vo-read"><canvas width="190" height="92" class="vo-crops" aria-label="'+t('Old and current candidate cells','对照帧与当前帧候选区域')+'"></canvas>'+
       '<div><output class="vo-offset"></output><output class="vo-vote"></output></div></div>'+
   '</div>'+
   '<div class="vo-path vo-page" data-pane="1" hidden>'+
     '<div class="vo-names"><b>SwiftVO · '+t('native units','自身单位')+'</b><b class="vo-gtname">'+t('VBR reference · m','VBR 参考 · 米')+'</b></div>'+
     '<div class="vo-charts"><canvas width="400" height="310"></canvas><canvas width="400" height="310"></canvas></div>'+
     '<table class="vo-positions"><thead><tr><th></th><th>SwiftVO</th><th>VBR</th></tr></thead><tbody></tbody></table>'+
     '<p class="vo-unit"></p><output class="vo-correction"></output></div>'+
   '<div class="vo-cal vo-page" data-pane="2" hidden>'+
     '<div class="vo-heads">'+titles(t).map((s,i)=>'<button data-head="'+i+'">'+s+' · '+[465,354,246][i]+'</button>').join('')+'</div>'+
     '<p class="vo-residual"></p>'+
     '<div class="vo-terms">'+button('back','−1')+'<input type="range" min="0" max="0" value="0" aria-label="'+t('Coefficient','系数')+'">'+button('ahead','+1')+
       '<output class="vo-at"></output></div>'+
     '<table class="vo-coeff"><tbody></tbody></table>'+
     '<p>'+t('Each entry shows a measured input, its signed coefficient and the running value in z. Open line 216 for the packed bytes.',
       '每项列出实测输入、有符号系数和 z 的累计值。第 216 行可查看打包字节。')+'</p>'+button('source',t('See line 216','查看第 216 行'))+'</div>'+
   '<div class="vo-help vo-page" data-pane="3" hidden>'+
     '<strong>'+t('A left turn on the Sapienza campus','在罗马第一大学校园左转')+'</strong>'+
     '<p>'+t('VBR Campus train 1 · 25 consecutive left-camera frames, #430–454. This example starts the estimator fresh. We decoded RGGB8 and resized the full 1388 × 700 image to 512 × 288.',
       'VBR Campus train 1 左相机第 430–454 帧，共 25 张连续照片。本段从零开始估计。RGGB8 解码后将完整 1388 × 700 画面缩放至 512 × 288。')+'</p>'+
     '<p>'+t('Arrows show image displacement in pixels. Select a cell to see RGB crops around the winning candidate centers, older on the left and current on the right. The 1, 4 and 12 frame windows use the first frame when history is short.',
       '箭头表示图像位移，单位为像素。点选网格可查看峰值候选中心附近的 RGB 区域，左为对照帧，右为当前帧。回看 1、4、12 帧时，历史不足的部分以首帧填充。')+'</p>'+
     '<p>'+t('Open 2–48 RGB images of exactly 512 × 288, PNG or JPEG, up to 2 MB each. The order follows file names with numeric sorting. All processing stays on this device.',
       '可选 2 至 48 张 512 × 288 的 RGB 图片，PNG 或 JPEG，每张不超过 2 MB。按文件名中的数字顺序读取，仅在本机处理。')+'</p>'+
     '<div class="vo-links">'+button('restore',t('Use VBR','恢复 VBR'))+link(source,'SwiftVO')+link(site,'VBR')+
       link('https://arxiv.org/abs/2404.11322',t('Paper','论文'))+link(license,'CC BY-SA 4.0')+'</div>'+
     '<p>© 2024 RVP Group, Sapienza University of Rome · Brizi et al., ICRA 2024.</p></div>'+
   '<div class="vo-foot"><span></span><output></output></div>'+
   '<div class="vo-gate"><p></p>'+button('retry',t('Retry','重试'))+'</div><output class="vo-error" role="alert" hidden></output>'+
   '</div>';
}
