// The public mug index is shared by all three settings. Only the support changes.
export function graspOptions(search){
  const mode=search.get('graspScene');
  return {graspScene:['belt','bowl'].includes(mode)?mode:'static'};
}

export function graspPicker(options,t){
  const settings=[['static',t('Mug · table','杯子 · 桌面')],['belt',t('Mug · belt','杯子 · 传送带')],
    ['bowl',t('Mug · bowl','杯子 · 碗内')],['wave',t('Cube · hand','方块 · 灵巧手')],
    ['general',t('Ten objects','十种物体')],['walk',t('Finger walk','五指行走')]];
  return '<select class="ag-scene sport-picker" aria-label="'+t('Hand task','手部任务')+'">'+
    settings.map(([key,name])=>'<option value="'+key+'"'+(options.graspScene===key?' selected':'')+'>'+name+'</option>').join('')+
    '</select>';
}

export function graspInspect(kind,t){
  return kind==='belt'?t('Inspect speed','查看估速'):
    kind==='bowl'?t('Inspect alignment','查看对齐'):t('Inspect grip','查看抓握调整');
}

export function graspNote(kind,t){
  if(kind==='belt')return t('The controller estimates the mug’s speed from its point cloud and reaches ahead. Inspect speed pauses at the estimate. The stripes show measured conveyor travel.',
    '控制器根据杯子的点云估计杯速，再向前拦截。点击“查看估速”可停在计算速度的一拍。带面条纹根据滑动关节的实际位移移动。');
  if(kind==='bowl')return t('The hand waits for the mug to settle. Inspect alignment pauses when it compares two point clouds. Lift is measured from the height at release.',
    '杯子在碗中滑动时，手臂等待。点击“查看对齐”，观察控制器如何对照两次点云读数。举升量从杯子的释放高度算起。');
  return t('Switch mug positions to compare grasps. Select Cloud to see the sampled surfaces. The controller reads joint angles and point clouds at 120 Hz.',
    '切换杯子位置来比较抓法。点“点云”查看采样表面。控制器每秒接收 120 次关节角度和点云。');
}

// At the end of _register the assignment "self.align = move" is reached only
// after the geometric fit and inverse-kinematics checks pass.
export function alignmentValue(control,zh){
  if(!control.lines.includes(252))return zh?'未采用':'rejected';
  const mm=Math.hypot(...control.align)*1000;
  return mm>0&&mm<.01?(mm*1000).toFixed(3)+' µm':mm.toFixed(3)+' mm';
}
