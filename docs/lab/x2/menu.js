import {robots,isCross} from './cross/robots.js';

// Keep clip, condition and budget independent. Seed zero is an actual release seed.
export function x2Menu(selector,search,t,svg){
  const cross=isCross(search.get('clip')),booster=search.get('clip')==='booster';
  const groups=[
    ['clip',t('Robot and motion','机器人与动作'),[
      ['squat_and_reach',t('X2 · Squats','X2 · 下蹲挥手')],['dance',t('X2 · Dance','X2 · 舞蹈')],
      ['booster',t('T2 · Dedicated','T2 · 专用版')],
      ...Object.entries(robots).map(([k,v])=>[k,k==='x2_ultra'?'X2 · Cross':k==='t2'?t('T2 · Cross','T2 · 跨机型'):v])]],
    ['condition',t('Evaluator condition','评测条件'),cross?[
      ['official_delay',t('Offsets + lag','偏移与延迟')],['official',t('Offsets','随机偏移')],
      ['hardware',t('Hardware sim','硬件扰动仿真')]]:[
      ...(booster?[['hardware',t('Hardware sim','硬件扰动仿真')]]:[]),
      ['official_delay',t('Offsets + lag','偏移与延迟')],['official',t('Offsets','随机偏移')],
      ['clean',t('Lag only','仅延迟')],['push',t('Push + lag','推扰与延迟')],['mismatch',t('Mismatch','模型偏差')]]],
    ['budget',t('Planning budget','规划预算'),[
      ['full',cross?t('Full','完整'):t('Clock off','关闭计时')],['wall',cross?t('Timed','计时'):t('Live timing','实测耗时')]]],
    ['level',t('Scale the control constants to the robot','按机器人缩放控制常数'),[
      ['1',t('Scaled','按机型缩放')],['0',t('Fixed','固定常数')]]]
  ];
  const selected=groups.map(([key,,values])=>values.find(([k])=>k===search.get(key))?.[0]??values[0][0]);
  const [rule,trial,round,level]=selected,seed=Number(search.get('seed'));
  const menus=groups.map(([key,label,values],i)=>
    '<label class="x2-choice x2-'+key+'"><select data-x2="'+key+'" aria-label="'+label+'">'+
    values.map(([k,v],j)=>(key==='clip'&&j===3?'<optgroup label="'+t('Cross-robot · Squats and turn','跨机型 · 下蹲与转身')+'">':'')+
      '<option value="'+k+'"'+(k===selected[i]?' selected':'')+'>'+v+'</option>').join('')+
    (key==='clip'?'</optgroup>':'')+
    '</select>'+svg('down')+'</label>');
  const seeds='<label class="seed"><span>'+t('Seed','种子')+'</span> <select aria-label="'+t('Seed','种子')+'">'+
    [0,1,2].map(n=>'<option'+(seed===n?' selected':'')+'>'+n+'</option>').join('')+'</select>'+svg('down')+'</label>';
  const note=(booster?
    t('The T2 controller estimates motion and command delay from the IMU and 31 encoders. Watch the left knee target travel through the queue, then compare the bend with the reference. ',
      'T2 专用控制器用惯导和 31 个编码器估计运动与指令延迟。可逐步查看左膝目标如何经过队列到达电机，再与参考动作对比。')+
    (trial==='hardware'?t('The simulation adds a slope, sensor lag, packet loss and a shove. ',
      '仿真还加入了坡度、传感器滞后、丢包和一次推扰。'):''):cross?
    t(robots[rule]+' follows the same two squats and turn, adapted to each body. Compare scaled and fixed control constants with the same seed. ',
      robots[rule]+' 跟踪按机型适配的两次下蹲和转身动作。保持种子不变，比较按机型缩放和固定的控制常数。')+
    (trial==='hardware'?t('The simulation adds stale readings, dropped commands and one shove. ',
      '仿真中还会有传感器滞后、指令丢包和一次推扰。'):''):
    t('Silver X2 follows the blue target using a pelvis IMU and 31 noisy encoders. ',
    '银色 X2 用骨盆惯导和 31 个带噪声的编码器跟踪蓝色参考动作。')+
    (rule==='dance'?t('The evaluator uses the first 10 s of the 14 s dance. ','原版评测取 14 秒舞蹈的前 10 秒。'):''))+
    (round==='wall'?t('Active browser time limits the planner and delays commands. Results depend on your device.',
      '按浏览器实际执行耗时限制规划并延后下发。结果受设备性能影响。'):
      t('Clock off removes CPU deadlines and timing charges. The selected physical delay still applies.',
        '关闭计时后取消 CPU 时限和计算耗时惩罚，仍保留所选的传输延迟。'));
  const css='<link rel="stylesheet" href="'+new URL('./style.css?v=t2ded',import.meta.url).href+'">';
  const tick=Number(search.get('trackFrame')??NaN);
  const trackFrame=booster&&Number.isInteger(tick)&&tick>=0&&tick<500?tick:undefined;
  return {scene:'x2',rule,trial,round,trackFrame,level:cross?Number(level):undefined,cross,booster,note,bytes:booster?'89,587 B':cross?'93,788 B':'82,355 B',
    head:css+selector.replace('class="pool-scene"','class="pool-scene x2-scene"')+menus[0]+seeds+menus[1]+(cross?menus[3]:'')+menus[2],
    originals(raw,scroller){
      const content=raw.firstChild;
      if(!content?.length)return;
      const nav=document.createElement('label'),select=document.createElement('select');
      nav.className='x2-source';
      nav.textContent=t('Jump to','跳转到');
      select.ariaLabel=t('Source file or parameters','源文件或参数');
      for(const m of content.data.matchAll(/^# (controllers\/(?:x2|t2)\/\S+|controller\/\S+|cbwbt\/\S+|robots\/\S+|assets\/(?:x2|t2)\.json|launch\.dat \+ rise\.dat)$/gm)){
        const opt=document.createElement('option');
        opt.value=String(m.index);opt.textContent=m[1].split('/').at(-1);
        select.append(opt);
      }
      select.onchange=()=>{
        const at=Number(select.value),range=document.createRange();
        range.setStart(content,at);range.setEnd(content,at+3);
        scroller.scrollTop+=range.getBoundingClientRect().top-scroller.getBoundingClientRect().top-nav.offsetHeight-9;
        scroller.scrollLeft=0;
      };
      nav.append(select);
      raw.prepend(nav);
    }};
}
