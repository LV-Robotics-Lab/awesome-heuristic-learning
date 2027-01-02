const masses=[17.5,35,70];
const modes=['record','sensor','slow','smooth'];
const first=23660000;

export function settings(search){
  const input=Number(search.get('seed')),g=Number(search.get('mass')),mode=search.get('motion');
  return {
    seed:Number.isInteger(input)&&input>=first&&input<first+64?input:first+3,
    mass:masses.includes(g)?g:17.5,mode:modes.includes(mode)?mode:'record'
  };
}

export function gripMenu(variant,t,svg){
  const option=(key,name)=>'<option value="'+key+'"'+(variant===key?' selected':'')+'>'+name+'</option>';
  return '<label class="pen-grip"><select aria-label="'+t('Pen diameter, grip and mass','笔直径、抓握策略与重量')+'">'+
    '<optgroup label="'+t('Diameter and grip','粗细与抓握')+'">'+
    option('standard',t('16 mm · Original grip','16 mm · 原始抓握'))+
    option('pearl-wide',t('PEARL · One demonstration','PEARL · 单次示范'))+
    option('eason',t('Plan each turn','逐轮规划'))+
    option('smooth',t('Smooth catch','平滑接笔'))+
    option('swivel',t('Horizontal spin','水平转笔'))+
    option('whole',t('16 mm · Whole turns','16 mm · 整圈检查'))+
    option('seven',t('16 mm · 7 or 8 poses','16 mm · 七姿与八姿'))+
    option('noesis',t('16 / 17.6 mm · Noesis','16 / 17.6 mm · Noesis'))+
    option('look',t('16 mm · Camera inputs','16 mm · 相机读数'))+
    option('fingers',t('Finger lengths','手指长短'))+
    option('drag',t('16 mm · Joint friction','16 mm · 关节摩擦'))+
    option('wide',t('17.6 mm · Original grip','17.6 mm · 原始抓握'))+
    option('adjusted',t('17.6 mm · Adjusted grip','17.6 mm · 调整抓握'))+'</optgroup>'+
    '<optgroup label="'+t('Before the spin','旋转之前')+'">'+
    option('catch995',t('16 mm · Catch and adjust','16 mm · 接笔微调'))+
    option('catch995-wide',t('17.6 mm · Catch and adjust','17.6 mm · 接笔微调'))+
    option('catch995-spread',t('16 mm · Wider drops','16 mm · 扩大散布'))+
    option('settle',t('16 mm · Wait or spin','16 mm · 等待再转'))+
    option('rehearse',t('16 mm · Rehearse','16 mm · 试算选招'))+'</optgroup>'+
    '<optgroup label="'+t('Same release · PR 22','同一开局 · PR 22')+'">'+
    option('reach',t('16 mm · Reach','16 mm · 伸指接笔'))+
    option('reach-wide',t('17.6 mm · Reach','17.6 mm · 伸指接笔'))+'</optgroup>'+
    '<optgroup label="'+t('Rulf · Full state','Rulf · 完整状态')+'">'+
    option('rulf','16 mm · Rulf')+
    option('rulf-wide','17.6 mm · Rulf')+'</optgroup>'+
    '<optgroup label="'+t('Change the mass · 16 mm','换笔重 · 直径 16 mm')+'">'+
    masses.map((g,i)=>option(g,g+t(' g · ',' 克 · ')+[t('Light pen','轻笔'),t('Standard pen','标准笔'),t('Heavy pen','重笔')][i])).join('')+
    '</optgroup></select>'+svg('down')+'</label>';
}

export function controls(o,t,svg){
  const head='<label class="seed"><span>'+t('Seed','种子')+'</span><select aria-label="'+t('Seed','种子')+'">'+
    Array.from({length:64},(_,i)=>'<option'+(o.seed===i+first?' selected':'')+'>'+(first+i)+'</option>').join('')+
    '</select>'+svg('down')+'</label><label class="load-rule"><select aria-label="'+t('Motion selector','动作选择')+'">'+
    [t('Recorded sensor','记录读数'),t('Live sensor','实时测量'),t('Always slow','固定慢速'),t('Always smooth','固定平滑')].map((name,i)=>
      '<option value="'+modes[i]+'"'+(o.mode===modes[i]?' selected':'')+'>'+name+'</option>').join('')+'</select>'+svg('down')+'</label>';
  const jump='<button type="button" class="load-decision" title="'+t('Jump to the decision at 0.96 seconds','跳至 0.96 秒的决策')+'">'+
    svg('step')+'<span></span></button>';
  function mount(q,change,jumpToDecision){
    const button=q('.load-decision'),out=button.querySelector('span');
    const seed=q('.seed select'),mode=q('.load-rule select'),mass=q('.pen-grip select');
    seed.onchange=mode.onchange=mass.onchange=()=>change(mass.value,mode.value,seed.value);
    button.onclick=jumpToDecision;
    const manual=['smooth','slow'].includes(o.mode);
    function paint({load}){
      const {median,blend}=load;
      const label=median==null?(manual?t('Switch at 0.96 s','0.96 秒切换'):t('Decide at 0.96 s','0.96 秒决策')):
        (median*1e3).toFixed(3)+(median<.0025?' < ':' ≥ ')+'2.50 mrad';
      if(out.textContent!==label)out.textContent=label;
      button.classList.toggle('chosen',blend!=null);
    }
    paint({load:{}});
    return paint;
  }
  return {head,jump,mount};
}

export function destination(variant,mode,seed){
  const u=new URL(location.href);
  for(const p of ['mass','motion','grip','jointDrag','phase','seed','line'])u.searchParams.delete(p);
  if(masses.includes(Number(variant))){
    u.hash='kori-load';u.searchParams.set('mass',variant);
    if(mode&&mode!=='record')u.searchParams.set('motion',mode);
    if(seed)u.searchParams.set('seed',seed);
  }else{
    if(variant!=='standard')u.searchParams.set('grip',variant);
    if(/^(pearl|eason|smooth|swivel|fingers|reach|rulf|rehearse|whole|seven|noesis|catch995|settle|look)/.test(variant)&&seed)u.searchParams.set('seed',seed);
    u.hash='pen';
  }
  return u;
}
