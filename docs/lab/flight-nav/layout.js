export const root='https://github.com/xinjiu612/hl-flying-robotics/blob/778e819caa50bb8fb56bb23ba7173f47ce0d7226/python/cpp/';
export const options=rows=>rows.map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('');
function select(name,label,rows=[]){
  return '<select class="na-'+name+'" aria-label="'+label+'">'+options(rows)+'</select>';
}
export const mapNames=t=>({
  pillars:t('Pillars','立柱'),walls:t('Walls','墙阵'),open:t('Open','空场'),forest:t('Forest','林地'),maze:t('Maze','迷宫'),
  cave:t('Cave','洞穴'),rooms:t('Rooms','房间'),office:t('Office','办公室'),pillar_hall:t('Hall','大厅'),maze3d:t('3D maze','立体迷宫')
});
export const maps=task=>task==='explore'?['cave','rooms','office','pillar_hall','maze3d']:
  task==='track'?['pillars','walls','forest']:['pillars','walls','open','forest','maze'];
export const tasks=t=>[
  ['moving',t('Moving','动态避障')],['static',t('Static','静态避障')],
  ['track',t('Pursuit','追踪')],['explore',t('Explore','探索')]
];

export function layout(t,pool,svg){
  const head=pool.selector+select('task',t('Task','任务'),tasks(t))+
    select('sensor',t('Sensor','传感器'),[['lidar',t('LiDAR','雷达')],['depth',t('Depth','深度')]])+
    select('model',t('Program','程序'),[['perf','Perf'],['compact','Compact']]);
  const camera=select('cam',t('Camera position','视角'),[
    ['chase',t('Follow','跟随')],['path',t('Pull back','拉远')],['pilot',t('On board','机载')],
    ['overhead',t('Top','俯视')],['wide',t('Map','全景')],['other',t('Target','目标机')]
  ]);
  return {
    id:'air-nav',style:new URL('./style.css',import.meta.url),link:root+'planner.cpp',top:head,
    html:`<div class="na-sky">
      <canvas class="na-field" aria-label="${t('Live quadrotor simulation. Drag to orbit.','四旋翼实时仿真。可拖动旋转视角。')}"></canvas>
      <div class="na-left">
        <span class="na-badge"><b class="na-clock">0.000 s</b><output class="na-speed"></output></span>
        <button class="na-screen" aria-expanded="false"><canvas class="na-view"></canvas><span></span></button>
      </div>
      <div class="na-right">${camera}<button class="na-hints" aria-pressed="true">${t('Show plan','显示规划')}</button></div>
      <div class="na-metric"></div><span class="na-result" hidden></span>
      <section class="na-detail" hidden>
        <div><strong></strong><button class="na-back">${t('Back to flight','返回飞行')}</button></div>
        <canvas></canvas><output></output>
      </section>
    </div>
    <div class="na-call"><b></b><span></span><output></output></div>
    <div class="na-mixer">
      <div><span>${t('Rotor speed','旋翼转速')} <small>rpm</small></span><span class="na-motor-legend"><b></b><span>${t('↑ Cmd','↑ 指令')}</span></span></div>
      ${[1,2,3,4].map(i=>'<div class="na-m"><span>M'+i+'</span><output>—</output><i></i><small></small></div>').join('')}
    </div>
    <div class="na-actions">
      <button class="na-setup" aria-expanded="false"></button>
      ${select('cue',t('Jump to an event','跳到事件'))}
      <button class="na-compare"></button>
    </div>
    <section class="na-form na-page" hidden>
      <div class="na-title"><strong>${t('Flight setup','飞行设置')}</strong><button class="na-dismiss">${t('Close','关闭')}</button></div>
      <div class="na-presets"></div>
      <form>
        <label>${t('Layout','场地')}${select('map',t('Layout','场地'))}</label>
        <label>${t('Seed','种子')}<input class="na-seed" type="number" required inputmode="numeric" min="0" max="999999" step="1"></label>
        <label class="na-pace"><span></span><input class="na-max" type="number" min="1" max="6" step=".5" required></label>
        <label class="na-n">${t('Moving columns','移动柱数量')}<input class="na-count" type="number" min="0" max="24" step="1" required></label>
        <label class="na-motion">${t('Column speed · m/s','柱速 · m/s')}<input class="na-patrol" type="number" min=".5" max="4" step=".5" required></label>
        <button class="na-submit">${t('Start flight','开始飞行')}</button>
      </form><p></p>
      <a class="na-source" href="${new URL('./source.zip',import.meta.url)}" download>${t('Simulator source · GPLv3','仿真器源码 · GPLv3')} ↓</a>
    </section>
    <section class="na-match na-page" hidden>
      <div class="na-title"><strong>${t('Same map and seed','同场地、同种子')}</strong><button class="na-leave">${t('Close','关闭')}</button></div>
      <p></p><div class="na-pairs"></div><div class="na-decide"></div>
    </section>`
  };
}
