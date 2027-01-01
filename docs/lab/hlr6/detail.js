// The display reads immutable copies of the latest simulator values. It has
// no access to the controller's Python namespace or to a future observation.
export function details(t,panel,button,send,options){
  const dialog=document.createElement('dialog');
  dialog.className='r6-details';
  function add(parent,tag,label){
    const node=document.createElement(tag);
    if(label)node.textContent=label;
    parent.append(node);return node;
  }
  const top=add(dialog,'header');
  const title=add(top,'strong',t('Inside the two loops','预演与执行'));
  title.id='r6-compare-title';
  dialog.setAttribute('aria-labelledby',title.id);
  const close=add(top,'button',t('Close','关闭'));
  close.type='button';close.onclick=()=>dialog.close();
  const provenance=add(dialog,'p');
  add(dialog,'p',t('The private model plans until its next photo request. The arena then applies one row every 2 ms. Angles are in radians. The last row per arm shows one finger’s travel in mm. Its partner mirrors it.',
    '预演模型一直计算到下一次拍照请求，再由评测场景每 2 毫秒执行一行指令。关节角用弧度。每臂最后一行是单侧夹指的位移，单位为毫米，另一侧镜像运动。'));
  const record=add(dialog,'section');record.className='r6-archive';
  const times=add(dialog,'div');
  const table=add(dialog,'table');
  const header=add(table,'thead');
  const row=add(header,'tr');
  for(const label of [t('Axis','关节'),t('Target','指令'),t('Arena','实际'),t('Plan','预演指令'),t('Model','预演位置')])add(row,'th',label);
  const body=add(table,'tbody');
  const columns=Array.from({length:14},(_,k)=>{
    const tr=add(body,'tr');
    add(tr,'th',(k<7?t('L','左'):t('R','右'))+' '+(k%7===6?t('mm','毫米'):k%7+1));
    return Array.from({length:4},()=>add(tr,'td'));
  });
  const eye=add(dialog,'h4',t('Images → batches','图像与指令包'));
  const caption=add(dialog,'p',t('V is the requested camera. Each number is an actual simulator step. Several views can be taken at the same step.',
    'V 表示请求的相机编号。下表使用仿真拍数，同一步可连续请求多张图。'));
  const photos=add(dialog,'div'),queue=add(dialog,'div');
  const updates=add(dialog,'div');
  const beta=options.revision==='r6b';
  add(dialog,'p',t('The planner uses calibrated RGB, known geometry and its own simulation. The viewer uses separate PiPER meshes.',
    '规划器使用标定 RGB、已知几何和私有仿真。展示画面使用独立的 PiPER 网格。'));
  add(dialog,'p',beta?t('R6b uses a 4,579 B ZIP and 123 B loader. Adding the same 284 B launcher gives 4,986 B packed and 9,635 B unpacked.',
    'R6b 含 4,579 B 的 ZIP 和 123 B 加载器。加上同一份 284 B 入口，共 4,986 B，解压后 9,635 B。'):
    t('R6 uses a 4,586 B ZIP, 123 B loader and 284 B launcher. The three files occupy 9,658 B unpacked.',
      'R6 含 4,586 B 的 ZIP、123 B 加载器和 284 B 入口。解压后三项共 9,658 B。'));
  const source=add(dialog,'a',t('See the program and release scope ↗','查看原程序与发布范围 ↗'));
  source.href='https://github.com/Liu123215/HL-R6-RGB/tree/d3e2489bffaf289616c29b7260aa4a4a4428a871';
  source.target='_blank';source.rel='noopener noreferrer';
  panel.querySelector('.bench').append(dialog);
  let current;
  button.setAttribute('aria-haspopup','dialog');
  button.onclick=()=>{
    if(!current)return;
    send('pause');
    update(current);
    if(current.verdict)compare(current);
    dialog.showModal();
    dialog.scrollTop=0;
    close.focus({preventScroll:true});
  };
  dialog.onclose=()=>button.focus({preventScroll:true});
  async function compare(currentRun){
    // This module contains only signed stop times and is never read by
    // the worker. Avoid even fetching it until this run has a verdict.
    record.replaceChildren();
    const {group,row}=options;
    const original=options.extra?'+5 mm':'0 mm';
    add(record,'b',t('Recorded verdicts','过往判定')+' · '+original+' · '+t('Live RGB','实时 RGB'));
    if(!currentRun.regular)add(record,'small',t('The public condition differs from this run.',
      '本次设置与下方原始条件不同。'));
    const list=add(record,'div');
    list.setAttribute('aria-live','polite');
    const path=options.dev?'tests/'+(beta?'r6b':'pilot'):group===7?'independent':'results/block-0'+group;
    const url='https://github.com/Liu123215/HL-R6-RGB/blob/d3e2489bffaf289616c29b7260aa4a4a4428a871/'+path+'/runs.jsonl#L'+(row+1);
    const ref=add(record,'a',t('Original record ↗','原记录 ↗'));
    ref.href=url;ref.rel='noopener noreferrer';ref.target='_blank';
    const missing=t('Recorded times unavailable.','未载入过往时长。');
    try{
      const {default:read}=await (options.dev?import('./pilot-outcomes.js'):import('./outcomes.js'));
      const values=read(group,row);
      if(!values){list.textContent=missing;return}
      const labels=[t('Published','作者记录'),t('Native','原生复测'),t('Chrome','Chrome 复测')];
      values.forEach((v,i)=>{
        const entry=add(list,'div');
        entry.dataset.outcome=v>0?'pass':'fail';
        add(entry,'span',labels[i]);
        add(entry,'b',v>0?t('Pass','通过'):t('Fail','失败'));
        add(entry,'span',(Math.abs(v)*.002).toFixed(3)+' s');
      });
    }catch{list.textContent=missing}
  }
  function jump(box,label,layout,cue){
    const link=add(box,'a',label);
    const target=new URL(location.href);
    target.hash='jepa4993';
    for(const key of ['seed','line','task'])target.searchParams.delete(key);
    target.searchParams.set('layout',layout);
    target.searchParams.set('cue',cue);
    link.href=target.href;link.target='_blank';link.rel='noopener noreferrer';
    return link;
  }
  function versions(box,cue){
    box.append(' · ');
    jump(box,'R6b ↗','b-'+options.row,cue);
    box.append(' / ');
    jump(box,'R6 ↗','p-'+options.row,cue);
  }
  function update(p){
    record.hidden=!p.verdict;
    const {group,layout,seed}=options;
    const set=options.dev?t('Development','开发组')+' · '+(beta?'R6b':'R6'):group===7?t('Independent','独立组'):t('Fixed set','冻结组');
    const imageMode=options.sight==='live'?t('Live RGB','实时 RGB'):options.sight==='stale'?
      t('First frame held','冻结首帧'):t('Reuse at #','跳过 #')+options.sight.at(-1);
    provenance.textContent=set+' · '+layout+' · '+t('Seed ','种子 ')+seed+' · '+
       (p.regular?t('Published start','公开开局'):t('Comparison','自选对照'))+
       ' · '+(p.shifted?'+5 mm':'0 mm')+' · '+imageMode+' · '+(p.samples>1?p.samples+'× MSAA':t('single sample','单采样'));
    times.textContent=t('Arena step ','评测拍 ')+p.arena+t('   /   Predicted through ','   /   预演至 ')+p.model;
    columns.forEach((cells,k)=>{
      const i=k+(k>=7?1:0);
      const f=k%7===6?1000:1;
      const v=[p.targets[k],p.joints[i],p.commands?.[k],p.private?.[i]];
      cells.forEach((cell,j)=>cell.textContent=v[j]===undefined?'—':(v[j]*f).toFixed(f===1?3:1));
    });
    eye.hidden=caption.hidden=photos.hidden=queue.hidden=!p.views.length;
    photos.textContent=p.views.map((v,i)=>{
      const from=options.sight==='stale'&&i>0?1:options.sight==='skip-'+(i+1)?i:null;
      return '#'+(i+1)+' · V'+v.view+' @'+v.tick+(from?' ← #'+from:'');
    }).join('   /   ');
    queue.textContent=t('Batch lengths   ','各包行数   ')+(p.packets.join(' + ')||'—');
    updates.replaceChildren();
    if(!p.letters)return;
    if(options.dev&&(p.comparisons.length||p.regrasp)){
      add(updates,'h4',t('Compare on this seed','同种子比较'));
      for(const x of p.comparisons){
        const letter='JEPA'[x.id];
        const row=add(updates,'div','L266 · RGB '+x.image+' · '+letter+' · '+x.mm.toFixed(2)+
          ' mm · '+(x.correct?t('correct','修正'):t('keep','保留')));
        versions(row,'check-'+x.image+'-'+letter);
      }
      if(p.regrasp){
        const row=add(updates,'div','L111 · '+t('Regrasp ','重抓 ')+'JEPA'[p.regrasp.i]);
        versions(row,'regrasp');
      }
      add(updates,'p',t('Each link computes from reset to the same test or the first final regrasp. If a branch never runs, it stops at the verdict.',
        '各链接从开局实算到同一条判断或首次末尾重抓。若没有触发该分支，就停在本局判定。'));
    }
    add(updates,'h4',t('Corrections over '+p.threshold+' mm','超过 '+p.threshold+' 毫米的校正'));
    add(updates,'p',t('These distances compare a visual estimate with the private model. They can be much larger than the push measured by the evaluator.',
      '这里的距离比较视觉估计与私有模型的预测，可能远大于评测器量出的推移距离。'));
    if(!p.fixes.length)add(updates,'p',t('None so far.','尚未发生。'));
    for(const [i,fix] of p.fixes.entries()){
      const pair=row=>row.slice(0,2).map(x=>x.toFixed(1)).join(', ');
      const moment=add(updates,'div');
      const link=jump(moment,(fix.tick*.002).toFixed(3)+' s ↗',options.layout,i===0?'repair':'repair-'+(i+1));
      link.title=t('Run again and pause on this correction','重新计算并暂停在本次修正');
      moment.append(' · '+'JEPA'[fix.i]+' · '+fix.mm.toFixed(2)+' mm');
      add(updates,'small','['+pair(fix.prior)+'] → ['+pair(fix.pose)+'] mm');
    }
  }
  return p=>{current=p;if(dialog.open)update(p)};
}
