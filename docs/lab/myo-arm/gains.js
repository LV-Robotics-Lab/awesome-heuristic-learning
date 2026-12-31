import spec from './assets.js';
import {verified} from '../upstream.js';

function features(){
  const xyz=['x','y','z'],p=xyz.map(i=>'p'+i),v=xyz.map(i=>'v'+i),acc=xyz.map(i=>'a'+i);
  const h=t=>xyz.map(i=>'h'+i+'('+t+')');
  const tags=['1',...p,...v,...acc,...h('.26'),...h('.9'),...h('2.2')];
  for(const tau of ['.045','.12','.4','1.2'])tags.push('exp(−t/'+tau+')');
  const pv=[...p,...v];
  pv.forEach((a,i)=>pv.slice(i).forEach(b=>tags.push(a+'·'+b)));
  for(let i=0;i<3;i++){
    tags.push(p[i]+'·|'+p[i]+'|',p[i]+'³',v[i]+'·|'+v[i]+'|',v[i]+'³');
    for(let j=0;j<3;j++)tags.push(p[i]+'·'+acc[j],p[i]+'·'+h('.9')[j],v[i]+'·'+h('.26')[j]);
  }
  return tags;
}

async function gains(){
  const r=await fetch(new URL('gain.npy',import.meta.url),{credentials:'omit'});
  if(!r.ok)throw Error('Missing gain.npy');
  const raw=await verified(await r.arrayBuffer(),spec.files['gain.npy'].sha);
  const view=new DataView(raw),offset=10+view.getUint16(8,true);
  if(raw.byteLength!==offset+8*249)throw Error('Bad gain layout');
  return Array.from({length:249},(_,i)=>view.getFloat64(offset+i*8,true));
}

export async function show(button,t){
  const ui=button.closest('.bench');
  if(ui.classList.contains('playing'))ui.querySelector('.toggle')?.click();
  let panel=ui.querySelector('.arm-gains-panel');
  if(panel){panel.showModal();return}
  const values=await gains();
  if(!button.isConnected)return;
  const head=t('Published gains · 83 × 3','公开增益矩阵 · 83 × 3');
  const title=[t('Feature','特征'),t('Lateral','横移'),t('Flexion','屈肘'),t('Elevation','抬高')];
  panel=document.createElement('dialog');
  panel.className='myo-table-panel arm-gains-panel';
  panel.setAttribute('aria-label',head);
  panel.innerHTML='<div class="myo-table-heading"><strong>'+head+'</strong><button type="button">'+t('Close','关闭')+'</button></div>'+
    '<p>'+t('Direct and feedback modes multiply each target feature by these gains. Practice starts from zero group pulses. p, v and a denote scaled position, velocity and acceleration. h is a filtered position with time constant in seconds.',
      '直接开环与实时反馈把目标特征乘上这些增益。预演从零肌群脉冲开始。p、v、a 表示缩放后的位置、速度和加速度。h 是滤波位置，括号内为时间常数，单位秒。')+
    '</p><output aria-live="polite">'+t('Select a value for full precision.','点任一数值查看完整精度。')+
    '</output><div class="arm-matrix"><table><thead><tr>'+title.map(s=>'<th>'+s+'</th>').join('')+
    '</tr></thead><tbody>'+features().map((label,i)=>'<tr><th>'+i+' '+label+'</th>'+
      values.slice(3*i,3*i+3).map((v,j)=>'<td><button data-at="'+(3*i+j)+'" class="'+
      (v>0?'positive':v<0?'negative':'zero')+'">'+(v===0?'0':v.toPrecision(4))+'</button></td>').join('')+'</tr>').join('')+
    '</tbody></table></div><p><a target="_blank" rel="noopener noreferrer" href="https://github.com/'+spec.repo+
    '/blob/'+spec.commit+'/myo_reach_hl/tracking/motor.py#L29-L51">motor.py · features()</a> · '+
    '<a href="'+new URL('gain.npy',import.meta.url).href+'" download>gain.npy</a></p>';
  panel.querySelector('button').onclick=()=>panel.close();
  panel.querySelector('tbody').onclick=e=>{
    const i=Number(e.target.dataset.at);
    if(!Number.isInteger(i))return;
    panel.querySelector('output').textContent='gain['+Math.floor(i/3)+', '+(i%3)+'] = '+String(values[i]);
  };
  ui.querySelector('.viewport').append(panel);
  panel.showModal();
}
