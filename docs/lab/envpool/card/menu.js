const names={score:['Score','得分'],balance:['Balance','抗扰'],handstand:['Handstand','倒立']};
const option=(v,label,on)=>'<option value="'+v+'"'+(on?' selected':'')+'>'+label+'</option>';
const fixed=(v,d=4)=>Number.isFinite(v)?v.toFixed(d):'—';

export function humanoidMenu(selector,search,t,svg,base){
  const key=search.get('policy')||'';
  const mode=key.startsWith('card-')&&Object.hasOwn(names,key.slice(5))?key.slice(5):'';
  const select='<label class="pool-policy card-method"><select aria-label="'+t('Controller','控制器')+'">'+
    option('envpool','EnvPool',!mode)+Object.entries(names).map(([k,name])=>
      option('card-'+k,'CARD · '+t(...name),mode===k)).join('')+'</select>'+svg('down')+'</label>';
  if(!mode)return {...base,head:selector+select+base.head.slice(selector.length)};
  if(!document.querySelector('link[data-card-motion]')){
    const link=document.createElement('link');
    link.rel='stylesheet';link.dataset.cardMotion='';
    link.href=new URL('./style.css',import.meta.url);
    document.head.append(link);
  }
  const hand=mode==='handstand';
  const n=Number(search.get('seed'));
  const seed=search.has('seed')&&Number.isInteger(n)&&n>=0&&n<=0xffffffff?n:74;
  const seeds=new Set([74,...Array.from({length:32},(_,i)=>i),42,100,512,seed]);
  const seedLabel=t('Seed','种子');
  const head=selector+select+'<label class="seed card-seed"><select aria-label="'+seedLabel+'">'+
    Array.from(seeds,v=>option(v,'#'+v,v===seed)).join('')+'</select>'+svg('down')+'</label>';
  const side=search.get('condition')==='side',magnitude=hand?6:95;
  const overlay='<div class="card-hud">'+
    '<div><span>'+t('Forward','前进速度')+'</span><output>—</output></div>'+
    '<div><span>'+(hand?t('Torso','躯干高度'):t('Distance','前进距离'))+'</span><output>—</output></div>'+
    '<div class="card-forces" aria-label="'+t('17 motor commands','17 路电机指令')+'">'+
      '<i></i>'.repeat(17)+'</div><div class="card-phase"></div></div>'+
    '<div class="card-buttons"><button class="card-switch" aria-pressed="'+side+'" title="'+
      t('Toggle a 90 ms lateral push at 4.5 s','切换第 4.5 秒开始的 90 毫秒侧推')+'">'+
      t('Side push','侧推')+' · '+magnitude+' N</button>'+
      (side?'<div><button data-point="before">'+t('Before','推前')+'</button><button data-point="after">'+t('After','推后')+'</button></div>':'')+
    '<button class="card-show" aria-expanded="false">'+t('Gains','增益')+' ↗</button></div>'+
    '<section class="card-details" hidden><header><b></b><button aria-label="'+t('Close','关闭')+'">×</button></header>'+
    '<div class="card-form"><label><span>'+t('Row','矩阵行')+'</span> <select aria-label="'+t('Gain row','增益矩阵行')+'"></select></label><output></output></div>'+
    '<p class="card-term"></p><div class="card-grid"></div>'+
    '<details><summary>'+t('Packed parameters','打包参数')+'</summary><pre></pre></details></section>';
  let root,description,motion,metrics,gains,buttons,readings,bars,selectRow,table,view;
  function inspect(){
    if(!table||!view||gains.hidden)return;
    const r=Number(selectRow.value),w=table.gains[r];
    const input=view.input?.[hand||r<8?0:1];
    const feedback=hand||r<8?view.common?.[r]:view.diff?.[r-8];
    const terms=hand?
      t('Feedback','反馈')+' '+fixed(feedback)+' + '+t('bias','偏置')+' '+fixed(table.bias[r])+
        ' + '+t('phase','相位')+' '+fixed(view.offset?.[r])+'   →   '+fixed(view.preview?.[r]):
      t('Weighted sum','加权和')+' '+fixed(feedback,6);
    root('.card-form output').textContent=terms;
    description.textContent=hand?t('Each row drives one motor. Its bias and phase offset are added after the dot product, then clipped to ±0.4.',
      '每行驱动一个电机。点积后加入偏置和相位项，再限幅到 ±0.4。'):
      r<8?t('Rows 0–7 use sums of right and left signals. These terms enter both sides with the same sign.',
      '第 0 至 7 行使用左右信号之和，这些分量以相同符号进入两侧。'):
      t('Rows 8–16 use differences between sides. The limb terms enter opposite sides with opposite signs.',
      '第 8 至 16 行使用左右信号之差，肢体分量以相反符号进入两侧。');
    const data=w.map((weight,col)=>{
      const x=input?.[col];
      return '<tr><th>'+col+'</th><td>'+fixed(weight,6)+'</td><td>'+fixed(x,6)+'</td><td>'+fixed(x*weight,6)+'</td></tr>';
    }).join('');
    root('.card-grid').innerHTML='<table><thead><tr><th>'+t('Col','列')+'</th><th>'+t('Gain','增益')+
      '</th><th>'+t('Input','输入')+'</th><th>'+t('Product','乘积')+'</th></tr></thead><tbody>'+data+'</tbody></table>';
  }
  function mount(panel,{pause,compute}){
    root=s=>panel.querySelector(s);
    const policy=root('.card-method select');
    gains=root('.card-details');
    description=root('.card-term');
    buttons=root('.card-show');
    motion=root('.card-phase');
    metrics=root('.card-hud');
    readings=metrics.querySelectorAll('output');
    bars=metrics.querySelectorAll('i');
    selectRow=root('.card-form select');
    for(let i=0;i<17;i++)selectRow.add(new Option(hand?'k['+i+']':i<8?'a['+i+']':'b['+(i-8)+']',i));
    selectRow.value=String(hand?11:1);
    selectRow.onchange=inspect;
    root('.card-switch').onclick=()=>{
      const url=new URL(location.href);
      if(side)url.searchParams.delete('condition');
      else url.searchParams.set('condition','side');
      history.replaceState(null,'',url);
      policy.dispatchEvent(new Event('change'));
    };
    for(const button of panel.querySelectorAll('[data-point]'))button.onclick=()=>compute('checkpoint',button.dataset.point);
    function close(){
      gains.hidden=true;
      buttons.setAttribute('aria-expanded','false');
      buttons.focus({preventScroll:true});
    }
    root('.card-details header button').onclick=close;
    gains.onkeydown=e=>{
      if(e.key==='Escape'){e.stopPropagation();close()}
    };
    buttons.onclick=()=>{
      if(!table)return;
      pause();
      gains.hidden=false;buttons.setAttribute('aria-expanded','true');
      inspect();
      selectRow.focus({preventScroll:true});
    };
  }
  function paint({card,cardMotors}){
    if(!card||!root)return;
    if(cardMotors)for(const [i,name] of cardMotors.entries())bars[i].dataset.motor=name;
    view=card;
    if(card.table){
      table=card.table;
      root('.card-details header b').textContent=t('Feedback gains','反馈增益')+' · 17 × '+table.gains[0].length;
      root('.card-details pre').textContent=table.packed+(table.scales?'\n\n'+table.scales:'');
    }
    buttons.disabled=!table;
    readings[0].textContent=fixed(card.speed,2)+' m/s';
    readings[1].textContent=fixed(hand?card.height:card.distance,2)+' m';
    for(const [i,el] of Array.from(bars).entries()){
      const value=card.applied[i];
      el.style.setProperty('--amount',Math.min(50,125*Math.abs(value))+'%');
      el.classList.toggle('reverse',value<0);
      el.title=(el.dataset.motor||i)+'  '+fixed(value);
    }
    const label=hand?t('Phase ','相位 ')+(card.phase??0)+' / 17':t('17 motors','17 路电机');
    const at=card.effort>0;
    motion.textContent=label+(side?' · '+(at?'+'+card.effort+' N':card.steps<301?(t('Push','侧推')+' 4.5 s'):t('After push','推后')):'');
    metrics.classList.toggle('card-active',at);
    if(!gains.hidden)inspect();
  }
  return {scene:'humanoid',card:true,rule:mode,trial:side?'side':'free',head,overlay,mount,paint,
    bytes:({score:992,balance:991,handstand:998})[mode]+' B',
    note:hand?t('The runner starts upside down. Each command mixes 41 signals with a 17-step rhythm. Try a 6 N side push at 4.5 s.',
      '从倒立姿态起步。每个动作综合 41 路观测和 17 步节律。可在第 4.5 秒施加 6 牛侧推。'):
      t('Compare Score and Balance on the same seed. Balance also reads the torso’s horizontal force. Toggle a 95 N side push at 4.5 s.',
      '同一种子下切换得分版和抗扰版。抗扰版还读取躯干水平受力。可在第 4.5 秒施加 95 牛侧推。')};
}
