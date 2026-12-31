const id='dex5s-pair';
const trials=['base','2','4','6','8','8.7','9.3','x-0.5','x-0.1','x0.1','x0.5'];

export function menu(head,p,t,svg){
  const plan=p.get('orbit')==='published'?'published':'wasm',published=plan==='published';
  const loop=!published&&p.get('orbit')!=='clock';
  const trial=trials.includes(p.get('slip'))?p.get('slip'):'base';
  const current=published?'published':loop?'feedback':'clock';
  const options={plan,loop,late:trial!=='base'&&!trial.startsWith('x')?Number(trial):-1,
    offset:trial.startsWith('x')?Number(trial.slice(1)):0};
  const option=(value,label,chosen)=>'<option value="'+value+'"'+(chosen===value?' selected':'')+'>'+label+'</option>';
  const names=[['feedback',t('Dex5-S · Feedback','Dex5-S · 反馈')],['clock',t('Dex5-S · Clock','Dex5-S · 定时')],
    ['published',t('Dex5-S · Published','Dex5-S · 原动作')],['wuji',t('Wuji · Two balls','舞肌 · 双球')]];
  const change=k=>k==='base'?t('No change','无扰动'):k.startsWith('x')?
    'A '+(k[1]==='-'?'':'+')+k.slice(1)+' mm':t('Skip at ','漏收 ')+k+' s';
  const overlay='<div class="orbit-select">'+
    '<label><select aria-label="'+t('Two-ball policy','盘双球策略')+'" class="orbit-mode">'+
    names.map(([key,label])=>option(key,label,current)).join('')+'</select>'+svg('down')+'</label>'+
    '<label><select class="orbit-trial" aria-label="'+t('Perturbation','扰动')+'">'+
    trials.map(k=>option(k,change(k),trial)).join('')+'</select>'+svg('down')+'</label></div>'+
    '<div class="orbit-balls"><span>40 mm</span><span>50 mm</span></div>'+
    '<div class="orbit-observation"><span class="orbit-alert"></span><button type="button" aria-expanded="false" class="orbit-data">'+
    t('22 joints','22 个关节')+'</button></div><section class="orbit-detail" hidden tabindex="0"></section>';
  const note=published?t('The 97 published poses pass in native MuJoCo. Watch where the same commands lose contact in WebAssembly.',
    '原生 MuJoCo 能用作者公布的 97 个姿势完成任务。网页中可以看到同一套动作在哪一步丢球。'):
    t('We ran the author’s search in WebAssembly to find 135 poses. Skip a command at 2 s and compare grip protection with two full turns.',
      '我们用网页物理引擎跑作者的搜索程序，得到 135 个姿势。试试在第 2 秒漏收一次指令，对照保住双球和转满两圈的区别。');
  function bind(bench,switchHand){
    const q=s=>bench.querySelector('.orbit-'+s),mode=q('mode'),test=q('trial');
    const button=q('data'),box=q('detail');
    mode.onchange=test.onchange=()=>{
      if(mode.value==='wuji')switchHand('pinky');
      else switchHand(id,null,{orbit:mode.value,slip:test.value});
    };
    let last=null;
    const groups=[t('Thumb','拇指'),t('Index','食指'),t('Middle','中指'),t('Ring','无名指'),t('Little','小指')];
    function draw(){
      if(!last||box.hidden)return;
      const state=last,fmt=v=>v==null?'—':v.toFixed(3);
      const widths=[5,4,4,4,5];
      let html='<header><b>'+t('Finger targets','手指目标')+' · rad</b><span>'+t('Tick ','第 ')+state.tick+' / '+state.total+'</span></header>'+
        '<p>'+t('Rehearsal ','预演 ')+state.preflight.degrees.toFixed(2)+'° · '+(state.preflight.success?t('Pass','通过'):t('Failed','未通过'))+
        (state.risk!==null?' · '+t('Risk ','风险偏差 ')+state.risk.toFixed(2)+' mm':'')+'</p>'+
        '<table><thead><tr><th>'+t('Joint','关节')+'</th><th>'+t('Plan','计划')+'</th><th>'+t('Sent','指令')+'</th><th>'+t('Applied','执行')+'</th></tr></thead><tbody>';
      let j=0;
      for(const [f,width] of widths.entries()){
        for(let n=0;n<width;n++,j++){
          const value=state.requested?.[j],sent=state.applied?.[j];
          html+='<tr'+(n===0?' class="boundary"':'')+'><td>'+groups[f]+' '+(n+1)+'</td><td>'+fmt(state.plan?.[j])+'</td>'+
            '<td>'+fmt(value)+'</td><td'+(Math.abs(sent-value)>1e-5?' class="different"':'')+'>'+fmt(sent)+'</td></tr>';
        }
      }
      const scroll=box.scrollTop;
      box.innerHTML=html+'</tbody></table>';
      box.scrollTop=scroll;
    }
    button.onclick=()=>{
      box.hidden=!box.hidden;button.setAttribute('aria-expanded',String(!box.hidden));
      button.textContent=box.hidden?t('22 joints','22 个关节'):t('Close','关闭');
      if(!box.hidden){draw();box.focus({preventScroll:true})}
    };
    box.onkeydown=e=>{if(e.key==='Escape'){button.click();button.focus()}};
    return msg=>{
      const a=msg.baoding;
      if(!a)return;
      last=a;
      const alert=q('alert');
      alert.textContent=a.result?(a.result.success?t('Two full turns','转满两圈'):
        a.result.drop?t('Lost ball ','掉球 ')+a.result.drop[0]:t('Held · below goal','握住 · 未通过')):
        a.missed?t('Missed 20 ms','漏收 20 ms'):
        a.brake!=null?t('Protection at ','保护于 ')+a.brake.toFixed(2)+' s':
        !a.preflight.success?t('Rehearsal failed','预演失败'):'';
      draw();
    };
  }
  return {head,options,overlay,bind,size:(published?'97':'135')+' × 22',note};
}
