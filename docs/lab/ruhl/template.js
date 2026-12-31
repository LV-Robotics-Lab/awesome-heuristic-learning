import {repository,source} from './guide.js';
const select=(id,label)=>'<select class="rh-'+id+'" aria-label="'+label+'"></select>';
const link=(url,text)=>'<a target="_blank" rel="noreferrer" href="'+url+'">'+text+' ↗</a>';
export function top(t){
  return '<strong class="rh-title">RUHL</strong>'+select('kind',t('Regression test','回归用例'))+
    select('travel',t('Belt direction or active arm','带速方向或活动手臂'));
}
export function template(t){
  const tabs=[t('Motion','动作'),'RGB',t('Joints','关节'),t('Test','用例')];
  return '<div class="rh-wrap">'+
    '<div class="rh-tabs">'+tabs.map((v,i)=>'<button data-tab="'+i+'">'+v+'</button>').join('')+
      select('jump',t('Revisit a computed step','回到已完成的步骤'))+'</div>'+
    '<div class="rh-bar"><strong class="rh-label"></strong><span class="rh-call"></span><output class="rh-clock"></output></div>'+
    '<div class="rh-scene rh-pane" data-pane="0">'+
      '<canvas class="rh-world" aria-label="'+t('Commanded joint poses and synthetic test objects. Drag to orbit.','关节指令与测试物体。拖动以旋转视角。')+'"></canvas>'+
      '<button class="rh-inset" title="'+t('Inspect synthetic RGB','查看合成 RGB')+'"><canvas width="640" height="480"></canvas><span></span></button>'+
      '<div class="rh-views">'+[t('Home','全景'),t('Top','俯视'),t('Near','近看')].map((s,k)=>'<button data-view="'+['full','top','near'][k]+'">'+s+'</button>').join('')+'</div>'+
      '<span class="rh-watermark"></span><output class="rh-legend"></output>'+
    '</div>'+
    '<div class="rh-camera rh-pane" data-pane="1" hidden>'+
      '<div class="rh-pickers">'+['head','left','right'].map((s,i)=>'<button data-camera="'+s+'">'+
      [t('Head','头部'),t('Left wrist','左腕'),t('Right wrist','右腕')][i]+'</button>').join('')+
      '<label><input type="checkbox" class="rh-boxes" checked>'+t('Boxes','检测框')+'</label></div>'+
      '<div class="rh-viewport"><canvas class="rh-image" width="640" height="480" aria-label="'+t('Select a pixel','点选像素')+'"></canvas></div>'+
      '<div class="rh-pixel"><i></i><output></output><span></span></div>'+
      '<div class="rh-age"></div></div>'+
    '<div class="rh-joints rh-pane" data-pane="2" hidden>'+
      '<div class="rh-read"></div><table><thead><tr><th>rad</th><th>'+t('Sent','已发')+'</th><th>'+t('Goal','目标')+
      '</th><th>'+t('IK trial','IK 候选')+'</th></tr></thead><tbody></tbody></table>'+
      '<div class="rh-jaw"><label>'+t('Opening','目标开口')+'</label><meter value="1" min="0" max="1"></meter><output></output></div>'+
      '<div class="rh-sol"></div><p>'+t('The candidate can change before a goal is selected. The drawing follows only the issued joint commands. The green marker projects the commanded tool center onto the table.',
        '候选值在选定关节目标前可继续变化。动作图只随实际发出的关节指令更新。绿色圆圈是工具中心在桌面上的投影。')+'</p></div>'+
    '<div class="rh-about rh-pane" data-pane="3" hidden>'+
      '<strong>RUHL · ARX X5</strong><p class="rh-objective"></p>'+
      '<p>'+t('This runs the author’s synthetic RGB regression tests. The fixture updates the head image on observation requests. The two wrist images show the stationary rail at the home pose.',
        '这里执行作者的合成 RGB 回归用例。测试夹具按策略的观察请求更新头部画面，两路腕部图像只显示初始姿态下的轨道边线。')+'</p>'+
      '<p>'+t('The 3D view draws the latest painted shapes and the forward kinematics of commanded joints. Shadows, shells and table edges are visual guides. No contact forces or carried object are simulated.',
        '三维图根据最近一次绘制的测试物体和指令关节的正运动学显示。阴影、外壳和桌缘用于辅助观察。测试不模拟接触力或随动搬运。')+'</p>'+
      '<p class="rh-scope"></p><output class="rh-verdict"></output>'+
      '<div class="rh-links">'+link(source+'test_r36_conveyor.py#L200','R36')+
        link(source+'test_w5_dynmem.py#L30','W5')+link(source+'dynamic_mem.py#L2275','RUHL')+
        link(repository.replace('/tree/','/blob/')+'/LICENSE','MIT')+'</div></div>'+
    '<div class="rh-detail"><output></output><span></span></div>'+
    '<div class="rh-foot"><b></b><output></output></div>'+
    '<div class="rh-empty">'+t('Step to build the three camera views.','点击单步，初始化三路相机。')+'</div></div>';
}
