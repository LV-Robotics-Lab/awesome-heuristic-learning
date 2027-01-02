import {script} from './source.js';

export function program(t){
  return {size:'73,356 B',file:script,lines:[
    [55,t('Start the detector','启动检测器'),t('The original SIMD WebAssembly module implements the detector. Its 37,534 bytes and the 35,822-byte model are counted separately from this JavaScript bridge.','检测算法在原版 SIMD WebAssembly 模块内。37,534 字节的模块与 35,822 字节的模型合计 73,356 字节，另有这份 JavaScript 接口。')],
    [56,t('Reserve parameter space','申请参数空间'),t('sb_buffer returns an address inside the module’s memory.','sb_buffer 返回模块内存中的首地址。')],
    [58,t('Copy the trained parameters','复制已拟合参数'),t('The .sbx file holds detector parameters fitted on labeled examples. The pixels of your photo have yet to enter the detector.','程序把使用标注数据拟合的 .sbx 参数放到这个地址。此时尚未输入照片。')],
    [59,t('Load the model','加载模型'),t('sb_open validates and opens the parameter block.','sb_open 校验并读取参数块。')],
    [64,t('Read the label order','读取类别顺序'),t('The module supplies the VOC category names. The loop stops at the first null pointer, after 20 names. Box labels index this list from zero.','模块依次提供 VOC 类名。读完 20 个类别后返回空指针，循环结束。每个框用从零开始的索引指向这里的类别。')],
    [68,t('Set detection options','选择检测配置'),t('Each preset selects a scanning budget and an overlap limit. Scores below 0.01 are dropped inside the detector. The display slider works on the returned boxes.','每档对应不同的搜索预算和重叠限制。检测器内部丢弃得分低于 0.01 的框，界面滑块只影响返回后显示的框。')],
    [70,t('Reserve image space','申请图像空间'),t('Four bytes per pixel store red, green, blue and alpha.','每个像素的红、绿、蓝和透明度共占四字节。')],
    [72,t('Copy the image','复制图像'),t('These are the pixels of the selected photo after the author’s browser resizing step. For ordinary images the long side is capped at 1,600 pixels.','输入是按原网页规则缩放后的像素。普通照片的长边最多为 1,600 像素。')],
    [74,t('Run all views','运行所有视图'),t('sb_run scores regions with gradient features, ternary templates and boosted trees. It suppresses overlapping same-class boxes. Only the total count and elapsed time are visible here.','sb_run 用梯度特征、三值模板和提升树为区域打分，抑制同类重叠框。此处只拿到总框数和耗时。')],
    [77,t('Read the results buffer','读取结果缓冲区'),t('Each 24-byte record stores five float32 values and an integer category.','每个记录用 24 字节存储五个单精度数和一个类别整数。')],
    [81,t('Decode one box','解码一个框'),t('Read the upper-left corner, lower-right corner, score and label. The dashed outline marks a read below the display cutoff. Scores rank detections and need not be calibrated probabilities.','读取左上角、右下角、得分和类别。虚线标记正在读取且低于显示阈值的框。得分用于排序，不能直接解释为概率。')],
    [85,t('Query a completed view','查询已完成的视图'),t('After detection, sb_dimensions reports the pixel dimensions used in each pass. A zero ends the list. These calls read metadata, without running another detection.','检测完成后，sb_dimensions 依次报告各次检测所用的分辨率。返回零代表读完，查询本身不会再次执行检测。')],
    [89,t('Unpack width and height','解码宽和高'),t('The high 16 bits give the width and the low 16 bits give the height. Thumbnail sizes compare the reported rasters. The module does not export per-view pixels or boxes.','高 16 位表示宽，低 16 位表示高。缩略图按返回的分辨率比较大小，模块没有导出各视图的像素或单独检测结果。')],
    [91,t('Return detections','返回检测结果'),t('The bridge returns boxes, detector time and view sizes. Change the cutoff to inspect weaker detections, or try another preset to run the detector again.','程序返回检测框、检测耗时和各视图尺寸。降低阈值可查阅低分框，切换档位会重新运行检测器。')]
  ]};
}
export const modeNames=t=>[t('Fast','快速'),t('Balanced','均衡'),t('Detail','细节'),t('Quality','高质量')];
export function label(t,labels,i){
  return t(labels[i],['飞机','自行车','鸟','船','瓶子','公交车','汽车','猫','椅子','牛','餐桌','狗','马','摩托车','人','盆栽','羊','沙发','火车','显示器'][i]);
}
export function reading(t,e,labels){
  if(e.bytes!=null)return e.bytes.toLocaleString('en-US')+' B';
  if(e.labels)return e.labels.length+t(' classes',' 类');
  if(e.width)return e.width+' × '+e.height;
  if(e.mode!=null)return modeNames(t)[e.mode]+' · IoU '+e.iou+' · ≥ '+e.threshold;
  if(e.ms!=null)return e.n+t(' boxes',' 框')+' · '+e.ms.toFixed(1)+' ms';
  if(e.box)return '#'+e.number+' '+label(t,labels,e.box.label)+' · '+e.box.score.toFixed(3);
  if(e.packed!=null)return e.packed?'v'+(e.v+1)+' · 0x'+e.packed.toString(16).padStart(8,'0'):t('0 · End','0 · 读完');
  if(e.raster)return '#'+e.number+' · '+e.raster.join(' × ');
  return e.n+t(' boxes · ',' 框 · ')+e.numViews+t(' views',' 视图');
}
