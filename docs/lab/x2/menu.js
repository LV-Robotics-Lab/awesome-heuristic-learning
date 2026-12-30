// Keep clip, condition and budget independent. Seed zero is an actual release seed.
export function x2Menu(selector,search,t,svg){
  const groups=[
    ['clip',t('Reference clip','参考动作'),[
      ['squat_and_reach',t('Squats','下蹲挥手')],['dance',t('Dance','舞蹈')]]],
    ['condition',t('Evaluator condition','评测条件'),[
      ['official_delay',t('Offsets + lag','偏移与延迟')],['official',t('Offsets','随机偏移')],
      ['clean',t('Lag only','仅延迟')],['push',t('Push + lag','推扰与延迟')],['mismatch',t('Mismatch','模型偏差')]]],
    ['budget',t('Planning budget','规划预算'),[
      ['full',t('Clock off','关闭计时')],['wall',t('Live timing','实测耗时')]]]
  ];
  const selected=groups.map(([key,,values])=>values.find(([k])=>k===search.get(key))?.[0]??values[0][0]);
  const [rule,trial,round]=selected,seed=Number(search.get('seed'));
  const menus=groups.map(([key,label,values],i)=>
    '<label class="x2-choice x2-'+key+'"><select data-x2="'+key+'" aria-label="'+label+'">'+
    values.map(([k,v])=>'<option value="'+k+'"'+(k===selected[i]?' selected':'')+'>'+v+'</option>').join('')+
    '</select>'+svg('down')+'</label>');
  const seeds='<label class="seed"><span>'+t('Seed','种子')+'</span> <select aria-label="'+t('Seed','种子')+'">'+
    [0,1,2].map(n=>'<option'+(seed===n?' selected':'')+'>'+n+'</option>').join('')+'</select>'+svg('down')+'</label>';
  const note=t('Silver X2 follows the blue target using a pelvis IMU and 31 noisy encoders. ',
    '银色 X2 用骨盆惯导和 31 个带噪声的编码器跟踪蓝色参考动作。')+
    (rule==='dance'?t('The evaluator uses the first 10 s of the 14 s dance. ','原版评测取 14 秒舞蹈的前 10 秒。'):'')+
    (round==='wall'?t('Active browser time limits the planner and delays commands. Results depend on your device.',
      '按浏览器实际执行耗时限制规划并延后下发。结果受设备性能影响。'):
      t('Clock off removes CPU deadlines and timing charges. The selected physical delay still applies.',
        '关闭计时后取消 CPU 时限和计算耗时惩罚，仍保留所选的传输延迟。'));
  const css='<link rel="stylesheet" href="'+new URL('./style.css',import.meta.url).href+'">';
  return {scene:'x2',rule,trial,round,note,bytes:'82,355 B',
    head:css+selector.replace('class="pool-scene"','class="pool-scene x2-scene"')+menus[0]+seeds+menus[1]+menus[2],
    originals(raw,scroller){
      const content=raw.firstChild;
      if(!content?.length)return;
      const nav=document.createElement('label'),select=document.createElement('select');
      nav.className='x2-source';
      nav.textContent=t('Jump to','跳转到');
      select.ariaLabel=t('Source file or parameters','源文件或参数');
      for(const m of content.data.matchAll(/^# (controllers\/x2\/\S+|cbwbt\/\S+|assets\/x2\.json|launch\.dat \+ rise\.dat)$/gm)){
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
