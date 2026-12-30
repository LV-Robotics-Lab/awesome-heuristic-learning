export function droneMenu(selector,search,t,svg){
  const rule=search.get('policy')==='fixed'?'fixed':'live',seed=Number(search.get('seed'));
  const choices=[['live',t('Update','修正路线')],['fixed',t('Fixed','固定路线')]];
  const policy='<label class="pool-policy"><select aria-label="'+t('Controller','控制器')+'">'+
    choices.map(([k,v])=>'<option value="'+k+'"'+(rule===k?' selected':'')+'>'+v+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const group=(title,n,count)=>'<optgroup label="'+title+'">'+Array.from({length:count},(_,i)=>
    '<option'+(n+i===seed?' selected':'')+'>'+(n+i)+'</option>').join('')+'</optgroup>';
  const extra=rule==='fixed'?t(' · Added here',' · 补充复跑'):'';
  const seeds='<label class="seed"><span>'+t('Seed','种子')+'</span> <select aria-label="'+t('Seed','种子')+'">'+
    group(t('Paired · 20','配对 · 20'),250000,20)+group(t('Race · 80','竞速 · 80')+extra,250020,80)+
    group(t('Standard · 32','标准 · 32')+extra,701000,32)+'</select>'+svg('down')+'</label>';
  const note=t('Fly through gates 1, 2, 3, 4 and 2. Inside 70 cm the pilot sees each true gate position. Compare Update and Fixed on seed 250000 at the second gate. Both pilots correct their attitude.',
    '依次穿过 1、2、3、4、2 号门。进入 70 厘米范围后才能测得真实门位。用种子 250000 对比修正路线和固定路线经过 2 号门时的表现，两者都会反馈控制姿态。');
  return {scene:'drone',head:selector.replace('class="pool-scene"','class="pool-scene dm-scene"')+policy+seeds,rule,note,bytes:'8,953 B'};
}
