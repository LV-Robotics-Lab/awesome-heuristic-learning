import {create,trace,reflect} from './policy.js';

const pinned='https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/atari/_paddle.py';
const clipURL='https://trinkle23897.github.io/beating-neural-nets/figures/breakout.mp4';
const n=x=>x==null?'—':x.toFixed(1);
const commands=['NOOP','FIRE','UP','RIGHT','LEFT'];
const colors=['#a4c8bf','#f2f4ef','#ff7840','#e8cb89'];
function program(pong,t){
  const lines=[
    'x, y = ball_position(frame)',
    'dx, dy = velocity(x, y, tick)',
    ...(pong?['wait = frames_to_reach(x, dx, 140)','hit = reflect(y + wait*round(dy), 34, 195)','target = aim_off_center(hit, 7.5)']:
      ['hit, wait, vy = intercept(flight)','side, offset = aim_at_bricks(wall, hit)','target = aim(hit, side, offset, width)']),
    'turn = choose_turn(dial, target, wait)',
    'paddle = advance(paddle, dial)',
    'dial = clip(dial + turn, -16.58, 16.58)'
  ];
  const guide={
    title:pong?t('Why aim off center?','为什么要偏着接球？'):t('Where will the ball land?','球会落在哪里？'),
    summary:pong?t('Try a different incoming slope. This controlled test sends synthetic ball positions to the EnvPool Pong controller. The chart follows vertical position over time. The controller only sees the current and past samples.','改变入射斜率，给 EnvPool 的 Pong 控制器一段合成来球。图上画的是纵坐标随时间的变化。控制器只能看到当前和之前的采样。'):
      t('This is Weng’s 4.9-second clip. For every frame we measured the ball, paddle and remaining bricks. The browser runs the EnvPool v1.4.0 raw-screen rule on these measurements. The orange trace is a new calculation. It cannot change the recorded ball or earn a game score.','作者的 4.9 秒视频共有 294 帧。我们逐帧测出球、挡板和剩余砖块的位置。浏览器在这些测量上运行 EnvPool v1.4.0 的原始画面策略。橙线是本次重算的结果，无法改变录像里的球路，也不会产生新的游戏分数。'),
    notes:[
      pong?t('The probe supplies the ball center in 160 × 210 coordinates. The paddle is on the right.','输入为 160 × 210 坐标系中的球心。挡板在右侧。'):
        t('Read the measured center in 160 × 210 coordinates. Only the band from rows 96 to 188 is visible to this detector. A dash means the ball is outside the band.','读取 160 × 210 坐标系中的球心。探测器只查看第 96 到 188 行。横线表示这次没有看到球。'),
      t('Divide the displacement by the time since the last sighting. Coordinates grow to the right and down. The first sighting has zero velocity.','位移除以上一次看到球以来的帧数。向右和向下为正。首次观测时速度设为零。'),
      ...(pong?[
        t('When the ball travels right, round its speed and estimate the number of frames before it reaches x = 140.','球向右飞时，把水平速度取整，估算到达 x = 140 还需几帧。'),
        t('Fold the projected vertical path at y = 34 and y = 195. Each wall reverses the direction.','在 y = 34 和 195 两面墙处折返。每次撞墙会改变竖直方向。'),
        t('Aim 7.5 pixels away from the predicted contact, on the side farther from the middle. On an outgoing shot the controller asks to return to 114.','向远离中线的一侧偏移 7.5 像素。球飞离时，控制器会回到 114。')
      ]:[
        t('Fit possible horizontal speeds to the last 17 sightings. The estimate reflects at x = 8 and x = 152. Use the fitted descent speed to predict contact at y = 187.5.','用最近最多 17 次观测拟合水平速度。在 x = 8 和 152 处折返，再用下落速度预测到达 y = 187.5 时的横坐标。'),
        t('After eight frames of descent and below row 132, compare two return paths against remaining bricks. Penalize a return direction already tried at the same spot.','下落满 8 帧且到达第 132 行后，比较两种回球路线与剩余砖块的距离。已经在同一区域试过的方向会被扣分。'),
        t('The ball’s arrival point and the paddle’s target are different. The controller offsets the catch to choose the return direction. It also adjusts for a narrow paddle and recenters on the way up.','预测落点和挡板目标并不相同。控制器会偏移接球点以改变回球方向，窄挡板另有修正。球向上时通常回到中间。')
      ]),
      t('Choose decrease, hold or increase. With two to four frames left, try every short sequence and choose the first command of the lowest-cost one.','选择减小、保持或增大。还剩 2 到 4 帧时，枚举短指令序列，执行代价最低方案的第一步。'),
      t('The paddle lags behind the dial. First compute the position for the current setting. Its initial position and lag come from the published rule.','挡板会滞后于旋钮。先根据当前旋钮计算位置，初值和滞后系数来自原规则。'),
      t('Apply the command to the dial. The visible position starts responding on the next frame. The chart reports the simulated paddle position in pixels.','更新旋钮，下一帧才影响可见位置。图表用像素表示计算出来的挡板位置。')
    ]
  };
  return {lines,guide};
}
export async function load({id,view,zh,signal,seekTo,restart}){
  const pong=id==='pong',t=(a,b)=>zh?b:a;
  const source=pinned+(pong?'#L129-L162':'#L169-L356');
  const get=async file=>{
    const res=await fetch(new URL(file,import.meta.url),{signal});
    if(!res.ok)throw Error(file);
    return res;
  };
  const [raw,obs]=await Promise.all([get('paddle.py.txt').then(r=>r.text()),pong?null:get('observations.json').then(r=>r.json())]);
  const root=document.createElement('div');
  root.className='flight-lab '+(pong?'probe':'recorded');
  const legend=pong?[t('Ball y','球 y'),null,t('Paddle','挡板'),t('Intercept','预计落点')]:[t('Ball x','球 x'),t('Video','原挡板'),t('Policy','重算挡板'),t('Intercept','预计落点')];
  root.innerHTML=`<div class="flight-body">
    ${pong?'':`<div class="flight-video"><video preload="auto" playsinline muted aria-label="${t('Jiayi Weng’s original clip','Jiayi Weng 的原始视频')}"></video>
      <a href="${clipURL}" target="_blank" rel="noopener">${t('Original clip','原视频')} ↗</a></div>`}
    <div class="flight-analysis">
      <div class="flight-readings">${legend.map((label,i)=>label?`<span style="color:${colors[i]}"><small>${label}</small><b data-flight="${i}">—</b></span>`:'').join('')}</div>
      <canvas aria-label="${t('Measured and calculated positions in pixels by frame','每帧的测量和计算位置，单位为像素')}"></canvas>
      <div class="flight-caption">${pong?t('Synthetic input · vertical position (px)','合成输入 · 纵坐标（像素）'):t('Horizontal position (px)','横坐标（像素）')}</div>
    </div></div>
    <div class="flight-panel">
    ${pong?`<label>${t('Start y','起点 y')} <input aria-label="${t('Starting height','起始高度')}" type="range" min="40" max="185" value="80"><output>80</output></label>
    <label>${t('Slope','斜率')} <select aria-label="${t('Slope','斜率')}">${[-3,-2,-1,0,1,2,3].map(v=>`<option ${v===2?'selected':''}>${v}</option>`).join('')}</select></label>`:
    `<button data-frame="138">${t('Before bounce','撞墙前')}</button><button data-frame="176">${t('Contact','接球')}</button>`}
    <input class="flight-seek" type="range" aria-label="${t('Seek frame','跳到指定帧')}" min="0" value="0"></div>`;
  view.append(root);
  const $=s=>root.querySelector(s),canvas=$('canvas'),vid=$('video'),range=$('.flight-seek');
  let frame=-1,shown=0,measurements,positions,player,dirty=true,desired=0;
  function align(){
    if(!vid||vid.readyState<1||vid.seeking||!vid.isConnected)return;
    const sec=(desired+.3)/60;
    if(Math.abs(vid.currentTime-sec)>.007)vid.currentTime=sec;
  }
  if(vid){
    const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
    vid.onloadedmetadata=vid.onseeked=align;
    vid.onerror=()=>{
      if(signal.aborted)return;
      if(vid.src!==clipURL)vid.src=clipURL;
      else vid.hidden=true;
    };
    vid.src=local?new URL('../../media/breakout.mp4',import.meta.url):clipURL;
  }
  function reset(){
    frame=-1;shown=0;positions=[];player=create(id);dirty=true;
    if(pong){
      const y=+$('.flight-panel label input').value;
      const slope=+$('.flight-panel select').value;
      $('output').textContent=y;
      measurements=Array.from({length:59},(_,i)=>[22+2*i,reflect(y+i*slope,37,191)]);
    }else measurements=obs.frames;
    range.max=measurements.length-1;
    range.value=0;
  }
  reset();
  function* tick(){
    const index=++frame;
    const row=measurements[index];
    shown=index;
    const iterator=trace(player,row,index,obs?.walls[row[4]]);
    for(const op of iterator){
      dirty=true;
      positions[index]=[row[+pong],row[2]??null,player.sprite,player.projection?.hit??null];
      if(op.line===7)positions[index].complete=true;
      yield op;
    }
    return index>=measurements.length-1;
  }
  function seek(i){
    const end=clampIndex(i);
    reset();
    seekTo(()=>frame===end&&positions[frame]?.complete);
  }
  function clampIndex(i){return Math.min(measurements.length-1,Math.max(0,Math.round(i)||0))}
  range.oninput=()=>seek(+range.value);
  for(const button of root.querySelectorAll('[data-frame]'))button.onclick=()=>seek(+button.dataset.frame);
  for(const input of root.querySelectorAll('label input,select'))input.oninput=()=>{reset();restart()};
  function draw(){
    if(!dirty)return;
    dirty=false;
    const W=canvas.clientWidth,H=canvas.clientHeight,dpr=Math.min(devicePixelRatio,3);
    if(W<1||H<1){dirty=true;return}
    if(vid){desired=shown;align()}
    range.value=shown;
    canvas.width=W*dpr;canvas.height=H*dpr;
    const g=canvas.getContext('2d');g.scale(dpr,dpr);
    const low=pong?20:0,high=pong?200:160,steps=measurements.length-1;
    const X=i=>27+i*(W-37)/steps,Y=v=>11+(high-v)/(high-low)*(H-31);
    g.font='11px ui-monospace,monospace';g.fillStyle='#a7afa9';g.textAlign='right';g.textBaseline='middle';
    for(let j=0;j<=4;j++){
      const a=low+(high-low)*j/4;
      g.fillText(a,22,Y(a));g.strokeStyle='#353c37';g.beginPath();g.moveTo(X(0),Y(a));g.lineTo(X(steps),Y(a));g.stroke();
    }
    for(const i of [0,Math.floor(steps/2),steps]){
      g.textAlign=i===steps?'right':'center';g.fillText(i+'f',X(i),H-6);
    }
    g.beginPath();g.strokeStyle='#888e87';g.moveTo(X(shown),Y(high));g.lineTo(X(shown),Y(low));g.stroke();
    const now=positions[shown]??[measurements[0][+pong],measurements[0][2],player.sprite,null];
    for(const k of [1,0,3,2]){
      if(!legend[k])continue;
      $('[data-flight="'+k+'"]').textContent=n(now[k]);
      g.strokeStyle=g.fillStyle=colors[k];g.lineWidth=k===2?2.1:1.5;
      g.beginPath();g.setLineDash(k===3?[4,3]:[]);
      let attached=false;
      for(let i=0;i<=shown;i++){
        const v=positions[i]?.[k];
        if(v==null){attached=false;continue}
        if(!attached)g.moveTo(X(i),Y(v));else g.lineTo(X(i),Y(v));
        attached=true;
      }
      g.stroke();g.setLineDash([]);
      if(now[k]!=null){g.beginPath();g.arc(X(shown),Y(now[k]),k===2?3.8:2.5,0,Math.PI*2);g.fill()}
    }
  }
  const watch=new ResizeObserver(()=>{dirty=true;draw()});watch.observe(canvas);
  return {
    ...program(pong,t),source,raw,dt:pong?1/9:1/60,draw,reset,seek,
    *tick(){return yield* tick()},
    time:()=>t('Frame ','帧 ')+shown+' / '+range.max,
    readout:()=>[[t('ALE action','指令'),commands[player.command]],[t('Target','目标'),n(player.target)+' px']],
    destroy(){watch.disconnect();if(vid){vid.onerror=vid.onseeked=vid.onloadedmetadata=null;vid.removeAttribute('src');vid.load()}root.remove()}
  };
}
