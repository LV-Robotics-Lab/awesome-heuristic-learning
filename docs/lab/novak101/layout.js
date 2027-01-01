const buttons=(id,labels)=>labels.map(([v,x])=>'<button data-nv-'+id+'="'+v+'">'+x+'</button>').join('');
const choose=(id,label)=>'<select class="nv-'+id+'" aria-label="'+label+'" disabled></select>';
export function top(t){
  return '<strong class="nv-title">SO-101</strong>'+choose('seed',t('Episode seed and orientation','种子与初始朝向'));
}
export function layout(t){
  const tabs=buttons('tab',[['arm','3D'],['rgb','RGB'],['axes',t('Joints','关节')],['tests',t('Score','判定')]]);
  const cams=buttons('cam',[['arm',t('Arm','全景')],['jaw',t('Grip','夹持')],['top',t('Top','俯视')]]);
  const inputs=buttons('input',[['top',t('Top','顶视')],['front',t('Front','正面')],['mask',t('Mask','掩膜')]]);
  return '<div class="nv-board">'+
    '<div class="nv-config"><label>'+t('Policy','策略')+choose('program',t('Policy revision','策略版本'))+'</label>'+
      '<label>'+t('Collision','碰撞体')+choose('geometry',t('Workpiece collision shape','工件碰撞形状'))+'</label></div>'+
    '<div class="nv-nav">'+tabs+
      '<button class="nv-lines" aria-pressed="false" title="'+t('Play one source stop at a time','按代码停点逐条播放')+'">'+t('By line','逐条')+'</button>'+choose('jump',t('Run to a phase','运行至指定阶段'))+'</div>'+
    '<section data-nv-page="arm" class="nv-arm">'+
      '<canvas class="nv-view" aria-label="'+t('SO-101. Drag to orbit and scroll to zoom.','SO-101。可拖动旋转和滚轮缩放。')+'"></canvas>'+
      '<div class="nv-cam">'+cams+'</div><button class="nv-proxy" aria-pressed="false" title="'+t('Show only the workpiece boxes. The physics stays the same.','仅切换工件的碰撞体显示，仿真模型保持不变。')+'">'+t('Collision boxes','显示碰撞体')+'</button>'+
      '<span class="nv-stamp">MuJoCo 3.15 · 50 Hz</span>'+
      '<button class="nv-inset" title="'+t('Orange dots project the jaw centres. Switch between side and overhead views of the collision boxes.','橙点表示夹爪接触面的中心。点击可在工件碰撞体的侧视与俯视投影间切换。')+'">'+
        '<canvas width="330" height="224"></canvas><span></span></button>'+
      '<p class="nv-nogl" hidden>'+t('WebGL 2 is unavailable. The RGB and result views still work.','此处无法使用 WebGL 2。仍可查看输入图像与结果。')+'</p>'+
    '</section>'+
    '<section data-nv-page="rgb" class="nv-rgb" hidden>'+
      '<div class="nv-lens">'+inputs+'<button class="nv-mark" aria-pressed="true">'+t('Overlay','叠加标记')+'</button></div>'+
      '<div class="nv-photo"><canvas width="960" height="540" aria-label="'+t('Select an input pixel','选择输入像素')+'"></canvas><span></span></div>'+
      '<div class="nv-pixel"><i></i><output></output><small></small></div><p class="nv-frame"></p></section>'+
    '<section data-nv-page="axes" class="nv-axes nv-scroll" hidden>'+
      '<table><thead><tr><th>'+t('Joint','关节')+'</th><th>'+t('Target','目标')+'</th><th>'+t('Measured','实际')+'</th><th>rad/s</th></tr></thead><tbody></tbody></table>'+
      '<p class="nv-rate"></p><p class="nv-location"></p><p class="nv-width"></p><p class="nv-planned"></p><p class="nv-manifold"></p></section>'+
    '<section data-nv-page="tests" class="nv-tests nv-scroll" hidden>'+
      '<strong class="nv-here"></strong><div class="nv-rules"></div><p class="nv-why"></p>'+
      '<strong>'+t('Native runs · select a pair to try it','原生结果 · 点选一个组合来复算')+'</strong>'+
      '<div class="nv-refs"></div><p class="nv-legend"></p><p class="nv-bound"></p><p class="nv-environment"></p></section>'+
    '<div class="nv-state"><strong></strong><span></span><output></output></div>'+
    '<div class="nv-values"><span></span><output></output></div>'+
    '<div class="nv-tip"><span></span><button class="nv-compare"></button></div></div>';
}
