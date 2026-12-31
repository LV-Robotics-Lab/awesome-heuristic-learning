const choices=(key,label)=>'<select class="so-'+key+'" aria-label="'+label+'"></select>';
const tabs=(field,labels)=>labels.map(([v,x])=>'<button data-'+field+'="'+v+'">'+x+'</button>').join('');
export function top(t){
  return '<strong class="so-title">SO-101</strong>'+
    choices('mode',t('Manipulation task','操作任务'))+choices('seed',t('Random seed','随机种子'));
}
export function template(t){
  return '<div class="so-board">'+
    '<div class="so-tabs">'+tabs('so-tab',[['world','3D'],['camera',t('Camera','相机')],['servo',t('Servos','关节')],['test',t('Score','判定')]])+
      choices('param',t('Slot clearance or calibration drift','槽口间隙或标定漂移'))+'</div>'+
    '<div class="so-bar"><strong></strong><span></span><output></output></div>'+
    '<div class="so-scene so-pane" data-so-pane="world">'+
      '<canvas class="so-view" aria-label="'+t('SO-101 simulation. Drag to orbit and scroll to zoom.','SO-101 仿真。拖动旋转，滚动缩放。')+'"></canvas>'+
      '<div class="so-draw">'+tabs('so-view',[['overview',t('Arm','全景')],['near',t('Target','目标')],['tool',t('Tool','夹爪')],['top',t('Above','俯视')]])+'</div>'+
      '<button class="so-inset" hidden><canvas width="352" height="198"></canvas><span></span></button>'+
      '<button class="so-paint" aria-pressed="true">'+t('Highlight parts','突出零件')+'</button>'+
      '<span class="so-sim">MuJoCo 3.17 · 50 Hz</span>'+
      '<span class="so-no-gl" hidden>'+t('WebGL 2 is unavailable. Camera still shows both simulated sensors.','当前环境不支持 WebGL 2。相机页仍可查看两路仿真传感器。')+'</span>'+
    '</div>'+
    '<div class="so-camera so-pane" hidden data-so-pane="camera">'+
      '<div class="so-cameras">'+tabs('so-cam',[['latest',t('Latest','最新')],['top',t('Overhead','顶视')],['wrist',t('Wrist','腕视')]])+'<output></output></div>'+
      '<div class="so-window"><canvas width="1280" height="720" aria-label="'+t('Select an input pixel','点选输入像素')+'"></canvas>'+
      '<span>'+t('Waiting for this camera to be read','等待程序读取这路相机')+'</span></div>'+
      '<div class="so-pixels"><i></i><output></output><small></small></div></div>'+
    '<div class="so-servo so-pane" hidden data-so-pane="servo">'+
      '<table><thead><tr><th>'+t('Joint','关节')+'</th><th>'+t('Read','读数')+'</th><th>'+t('Plan','规划')+'</th><th>'+t('Sent','已发')+'</th><th>'+t('Actual °','物理角 °')+'</th></tr></thead><tbody></tbody></table>'+
      '<p>'+t('J1–J5 use degrees. The claw uses percent for encoder, plan and command. The last column shows the current MuJoCo joint angles in degrees.',
        'J1–J5 用角度表示。夹爪的读数、规划与指令用开度百分比表示。最后一列为当前 MuJoCo 关节角。')+'</p>'+
      '<div class="so-bias"></div><div class="so-torque"></div><div class="so-zero"></div></div>'+
    '<div class="so-test so-pane" hidden data-so-pane="test">'+
      '<h4></h4><div class="so-scores"></div><p class="so-physical"></p><p class="so-physics"></p><p class="so-rule"></p>'+
      '<p class="so-limit"></p><button class="so-example" hidden></button><p class="so-version"></p>'+
    '</div>'+
    '<div class="so-bottom"><span></span>'+choices('jump',t('Run to next event','运行到下一事件'))+'</div>'+
    '<div class="so-result"><b></b><output></output></div></div>';
}
