// One sphere menu. The two evaluators use different MuJoCo releases.
const offsets=Array.from({length:10},(_,i)=>String(i+1));
const pilots=['nominal',...offsets,'low','static'];

export function ballSettings(search){
  if(search.get('ballPolicy')==='91'){
    const key=search.get('ballTrial');
    const ballTrial=pilots.includes(key)?key:'nominal';
    return {ballPolicy:'91',ballTrial,duration:20,size:ballTrial==='static'?'9 B':ballTrial==='low'?'92 B':'91 B'};
  }
  const dot=search.get('thumb')==='dot';
  return {thumb:dot?'dot':'comma',duration:!dot&&search.get('duration')==='20'?20:10};
}

export function ballMenu(t,svg){
  const option=(key,en,zh)=>'<option value="'+key+'">'+t(en,zh)+'</option>';
  return '<label class="pen-grip duration"><select aria-label="'+t('Sphere rotation trial','转球实验')+'">'+
    '<optgroup label="Xu · 103 B">'+
    option('10','10 s · Original script','10 秒 · 原脚本')+
    option('20','20 s · Extended run','20 秒 · 延长运行')+
    option('dot','10 s · Flip one thumb bit','10 秒 · 拇指改一位')+
    '</optgroup><optgroup label="'+t('zirui · 20 s','zirui · 20 秒')+'">'+
    option('91','91 B · Original start','91 B · 原始开局')+
    offsets.map(k=>option('91-'+k,'91 B · Offset #'+k,'91 B · 偏移 #'+k)).join('')+
    option('91-low','92 B · Low amplitude','92 B · 小振幅')+
    option('91-static','9 B · Static','9 B · 静态')+
    '</optgroup></select>'+svg('down')+'</label>';
}

export function bindTrials({select,options,t,note,description,reload,reset}){
  const newer=options.ballPolicy==='91';
  select.value=newer?'91'+(options.ballTrial==='nominal'?'':'-'+options.ballTrial):
    options.thumb==='dot'?'dot':String(options.duration);
  function explain(){
    if(!newer){
      if(options.thumb==='dot')return t('One bit changed the thumb command. Compare both 10 s runs from the same grasp. Original keeps Xu’s exact code.',
        '只改了拇指编码的一位。切换两个 10 秒实验可比较同一次抓握，原始代码保留 Xu 的原版。');
      return description;
    }
    if(options.ballTrial==='static')return t('Static control for 20 s. Each motor gets 0.5. Counting begins after 0.4 s.',
      '20 秒静态对照。每路指令固定为 0.5，0.4 秒后开始计圈。');
    if(options.ballTrial==='low')return t('20 s control with amplitude 0.22. The 91 B program uses 0.30 with the same 21 bytes.',
      '20 秒小振幅对照。沿用相同的 21 个字节，把 91 B 版的振幅 0.30 改为 0.22。');
    return t('One byte sets each joint’s bias and phase. The clock drives the hand for 20 s. Counting begins after 0.4 s.',
      '每个关节用一个字节设定偏置和相位。时钟驱动 20 秒，0.4 秒后开始计圈。');
  }
  note.textContent=explain();
  select.onchange=()=>{
    const url=new URL(location.href),next=select.value;
    for(const name of ['duration','thumb','ballPolicy','ballTrial','line'])url.searchParams.delete(name);
    if(next.startsWith('91')){
      url.searchParams.set('ballPolicy','91');
      if(next!=='91')url.searchParams.set('ballTrial',next.slice(3));
    }else if(next==='20')url.searchParams.set('duration','20');
    else if(next==='dot')url.searchParams.set('thumb','dot');
    url.hash='ball';
    history.replaceState(null,'',url);
    if(newer||next.startsWith('91'))return reload();
    Object.assign(options,ballSettings(url.searchParams));
    note.textContent=explain();
    reset();
  };
}

// Highlight the source expression corresponding to the operation which just
// ran in the port. Keep the original controller as the first copyable node.
export function bindOriginal91(task,panel,t,signal){
  const ref=task.revo91.reference;
  const out=panel.querySelector('.watch output'),compact=panel.querySelector('.compact');
  const marks=globalThis.CSS?.highlights;
  let code,scroller,lastRange;
  task.liveSource=true;
  const clear=()=>{if(marks?.get('piper-current')===lastRange)marks?.delete('piper-current')};
  signal.addEventListener('abort',clear,{once:true});
  task.originals=(raw,scroll)=>{
    scroller=scroll;
    const lab=document.createElement('a');
    lab.href=ref.lab;
    lab.textContent=t('Evaluator · lab.py L31–53','评测代码 · lab.py L31–53');
    lab.target='_blank';lab.rel='noopener noreferrer';
    code=document.createTextNode(ref.evaluator);
    raw.append(document.createElement('br'),lab,document.createElement('br'),code);
  };
  task.paint91=state=>{
    clear();
    const cursor=state.revo91.cursor;
    if(compact.hidden||!cursor)return;
    const {row,policy}=cursor;
    out.textContent=(policy?ref.file:'lab.py')+' · L'+row;
    const node=policy?compact.firstChild:code;
    const rows=node.textContent.split('\n');
    const start=policy?cursor.start:rows.slice(0,row-31).reduce((n,line)=>n+line.length+1,0);
    const end=policy?cursor.end:start+rows[row-31].length;
    const range=document.createRange();
    range.setStart(node,start);range.setEnd(node,end);
    if(marks&&globalThis.Highlight){
      lastRange=new Highlight(range);
      marks.set('piper-current',lastRange);
    }
    const rect=range.getBoundingClientRect(),frame=scroller.getBoundingClientRect();
    if(rect.top<frame.top||rect.bottom>frame.bottom)scroller.scrollTop+=rect.top-frame.top-frame.height*.35;
  };
}
