export const options=rows=>rows.map(([k,label])=>'<option value="'+k+'">'+label+'</option>').join('');
const choices=(label,cls,rows)=>'<select class="'+cls+'" aria-label="'+label+'">'+options(rows)+'</select>';

export function layout(t,pool,svg,sha){
  const course=choices(t('Race course','赛道'),'ar-course',[
    ['official',t('Official','标准赛道')],['stress',t('Stress','扰动赛道')],
    ['dev',t('Dev','开发集')],['dev_rot',t('Rotated','旋转开发集')],
    ['oval_sweep',t('Oval','椭圆')],['slalom_loop',t('Slalom','蛇形')],
    ['hairpin_circuit',t('Hairpins','发夹弯')],['figure8_3d',t('Figure eight','立体八字')],
    ['split_s_stack',t('Split S','双层 S')],['random_polygon_3d',t('Polygon','多边形')]
  ]);
  const policy=choices(t('Policy','策略'),'ar-pilot',[['perf','Perf'],['compact','Compact']]);
  const seed=choices(t('Race seed','随机种子'),'ar-seed',[]);
  const view=choices(t('Camera','视角'),'ar-camera',[
    ['follow',t('Follow','跟随')],['gate',t('Gate axis','过门')],['track',t('Track','全景')],['fpv',t('On board','机载')]
  ]);
  const gust=choices(t('Added wind for 0.20 s','额外侧风，持续 0.20 秒'),'ar-wind',[
    ['',t('Wind test','侧风实验')],[0,t('0 m/s · Check','0 m/s · 对照')],...[5,-5,2,-2,10,-10].map(n=>[n,(n>0?'+':'')+n+' m/s'])
  ]);
  const lead=t('Quadrotor racing in a hangar. Drag to turn the view.','四旋翼在机库中竞速，拖动旋转视角。');
  return {
    id:'air-race',style:new URL('./style.css?v=wind2',import.meta.url),link:'https://github.com/xinjiu612/hl-flying-robotics/tree/'+sha,
    top:pool.selector+policy+course+seed+'<input type="number" min="0" max="999999" inputmode="numeric" class="ar-custom" hidden aria-label="'+
      t('Generated course seed','生成赛道种子')+'">',
    html:`<div class="ar-room">
        <canvas aria-label="${lead}"></canvas>
        <div class="ar-left"><div><b class="ar-gate"></b><b class="ar-lap"></b></div>
          <strong class="ar-speed"></strong> <span>km/h</span>
          <div class="ar-alt"></div></div>
        <div class="ar-right">${view}<button class="ar-home" aria-label="${t('Reset the camera','复位视角')}">${svg('target')}</button></div>
        <output class="ar-clock"></output>
        <output class="ar-peer" hidden></output>
        <button class="ar-observe" aria-expanded="false">${t('Inputs','输入')} · 20</button>
        <div class="ar-info" hidden><div class="ar-data"></div></div>
        <div class="ar-chip"><span></span><output></output></div>
      </div>
      <div class="ar-steps" role="group" aria-label="${t('Gates in this lap','本圈各门')}"></div>
      <div class="ar-drives">
        <div class="ar-switch" hidden><button data-side="pilot">${t('Feedback','闭环')}</button><button data-side="tape">${t('Fixed','固定')}</button></div>
        <div class="ar-label"><span>${t('Throttle','油门')}</span><small>rad/s</small></div>
        ${[1,2,3,4].map(i=>`<div data-m="${i}"><div><b>M${i}</b><output></output></div>
          <div class="ar-gauge"><i></i><em hidden></em></div><small></small></div>`).join('')}
      </div>
      <div class="ar-btns">
        <button class="ar-next"></button><button class="ar-plan"></button>
        ${gust}
        <button class="ar-drift" hidden>${t('Stress','扰动')}</button>
        <button class="ar-compare">${t('Compare','对比')}</button>
      </div>
      <div class="ar-dialog" hidden><div role="dialog" aria-modal="true" aria-labelledby="ar-title">
        <h3 id="ar-title"></h3><p></p>
        <div class="ar-table"></div>
        <button class="ar-close">${t('Back to race','回到赛道')}</button>
      </div></div>`
  };
}
