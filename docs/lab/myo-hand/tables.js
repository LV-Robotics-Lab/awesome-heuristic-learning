import spec from './assets.js';
import {colors} from './preset.js';

// Browse the already loaded, scaled NumPy arrays. This dialog never writes
// a value back to the Python heap or asks for a second controller call.
export function inspector(view,t,muscles,digits,tables){
  const ui=view.closest('.bench');
  const trigger=ui.querySelector('.myo-tables');
  const banks={
    hold:{file:'hand_pulses.npz',name:t('Hold','保持'),steps:[86,93,100],
      delta:'DRIFT',risk:'RISK',command:'COMMANDS',n:160},
    correct:{file:'hand_correction.npz',name:t('Correction','修正'),steps:[86,92,100],
      delta:'NEXT_DRIFT',risk:'NEXT_RISK',command:'NEXT_PULSES',n:130},
    burst:{file:'hand_bursts.npz',name:t('Approach & burst','接近与短脉冲'),steps:['+3','+4','+7'],
      delta:'BURST_MOTION',risk:'BURST_SPREAD',command:'NEXT_PULSES',n:130}
  };
  const panel=document.createElement('dialog');
  panel.className='myo-table-panel';
  panel.setAttribute('aria-label',t('Muscle response tables','肌肉响应表'));
  panel.innerHTML='<div class="myo-table-heading"><strong>'+t('Pulse tables','脉冲表')+'</strong><button type="button">'+
    t('Close','关闭')+'</button></div><div class="myo-table-nav"><select aria-label="'+t('Calibration table','校准表')+'">'+
    Object.entries(banks).map(([k,v])=>'<option value="'+k+'">'+v.name+'</option>').join('')+
    '</select><select aria-label="'+t('Row','行号')+'"></select><span></span></div>'+
    '<p class="myo-context"></p><div class="myo-forecast"></div><p class="myo-offsets"></p>'+
    '<div class="myo-cells"></div><div class="myo-files"></div>';
  view.append(panel);
  const [bank,row]=panel.querySelectorAll('select');
  const box=k=>panel.querySelector('.myo-'+k);
  let last=null;
  function fill(){
    const key=bank.value,b=banks[key],r=Number(row.value);
    const here=last&&last.bank===key&&r===last.row;
    panel.querySelector('.myo-table-nav span').textContent=b.risk+' '+tables[b.risk][r].toFixed(2);
    box('context').textContent=(here?t('Most recent minimum at tick ','最近一次最低代价出现在第 ')+last.n+
      t(', line ',' 拍，原文第 ')+last.src+t('. ',' 行。'):t('Manual inspection. ','手动查看。'))+
      t('Table offsets in mm, shown as x, y, z. The final prediction also includes the live tip errors and motion.',
        '表中偏移按 x、y、z 列出，单位毫米。最终预测还会加入当前误差和运动趋势。');
    const digitsRow=digits.map((name,i)=>'<tr><th style="color:'+colors[i]+'">'+name+'</th>'+
      b.steps.map((_,j)=>{
        const a=45*r+j*15+i*3;
        const vector=tables[b.delta].subarray(a,a+3);
        return '<td>'+Array.from(vector,x=>x.toFixed(key==='hold'?1:2)).join('  ')+'</td>';
      }).join('')+'</tr>').join('');
    box('forecast').innerHTML='<table><thead><tr><th>'+t('Step','步')+'</th>'+
      b.steps.map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+digitsRow+'</tbody></table>';
    box('offsets').textContent=b.command+'['+r+'] · '+t('39 recruitment increments','39 路募集增量')+
      (key==='burst'?t(' from the correction table.','，取自修正表。'):'');
    box('cells').innerHTML=muscles.map((m,i)=>{
      const v=tables[b.command][39*r+i];
      return '<span><b>'+m+'</b><i class="'+(v>0?'plus':v<0?'minus':'')+'">'+
        (v>0?'+':'')+v.toFixed(key==='hold'?4:5)+'</i></span>';
    }).join('');
    const link=file=>'<a target="_blank" rel="noreferrer" href="https://github.com/'+spec.repo+'/blob/'+spec.commit+
      '/myo_reach_hl/'+file+'">'+file+' · '+spec.files[file].bytes+' B</a>';
    box('files').innerHTML=link(b.file)+(key==='burst'?link('hand_correction.npz'):'');
  }
  function populate(index){
    row.replaceChildren(...Array.from({length:banks[bank.value].n},(_,i)=>new Option('#'+i,String(i))));
    row.value=String(index);
    fill();
  }
  function open(pulse){
    if(ui.classList.contains('playing'))ui.querySelector('.toggle').click();
    last=pulse;
    bank.value=pulse?.bank||'hold';
    populate(pulse?.row??0);
    panel.showModal();
  }
  panel.querySelector('button').onclick=()=>panel.close();
  bank.onchange=()=>populate(0);
  row.onchange=fill;
  return {trigger,open,destroy(){panel.close();panel.remove();trigger.onclick=null}};
}
