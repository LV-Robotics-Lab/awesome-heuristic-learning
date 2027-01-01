import {root,lab,sha} from './options.js';

export const set=(el,text)=>{if(el.textContent!==text)el.textContent=text};
export const num=(v,d=3)=>v==null?'—':v.toFixed(d);
const parts=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const indicator=v=>v?'✓':'×';
const vec=(a,n=4)=>a?a.map(x=>num(x,n)).join(' '):'—';
const mm=q=>q?q.map(x=>1000*x):null;
const clamp=x=>Math.max(0,Math.min(1,x));
const seconds=tick=>num(tick*.005)+' s';

export function strip(bars,r){
  const a=r.diag?.windows_5s||r.windows;
  const end=r.floor??r.measured;
  const i=Math.min(11,Math.floor(end/1000));
  const scale=Math.max(1.25,...a.map(Math.abs));
  for(const [k,el] of bars.entries()){
    el.style.setProperty('--ws-h',(100*Math.abs(a[k])/scale).toFixed(2)+'%');
    const bad=r.diag&&k>0&&(Math.sign(r.diag.signed_sweep)*a[k]<.55||k===11&&Math.abs(a[k])<1);
    el.className=(k<i||end===12000?'past':k===i?'now':'later')+(bad?' low':'');
    el.title=(5*k)+'–'+(5*k+5)+' s · '+(k<=i?num(a[k],5):'—');
  }
  return i;
}

function auditMarkup(t){
  return `<section class="ws-section ws-score">
    <h4>${t('Did the pen keep turning?','笔一直在转吗？')}</h4>
    <p class="ws-actual"></p>
    <div class="ws-buckets">${parts(12,i=>'<button type="button"><i></i><span>'+((i+1)*5)+'</span></button>')}</div>
    <samp class="ws-window"></samp>
    <p>${t('Each bar shows the absolute horizontal sweep in five seconds. Select a bar for its signed value. A projection below 0.70 or a successive axis dot product ≤ 0.96 breaks the interval. The 60 s check uses all poses from this run.',
      '每根柱表示五秒内笔轴水平净转量的绝对值。点选可看带符号读数。水平投影小于 0.70 或相邻笔轴点积不大于 0.96 时中断。终局检查使用这一局的全部位姿。')}</p>
    <samp class="ws-gates"></samp>
    <div class="ws-crossing" hidden>
      <label>${t('Whole turn','整圈')} <select aria-label="${t('Inspect crossing','查看整圈记录')}"></select>
      <output class="ws-duration"></output></label>
      <div class="ws-caps"></div>
      <p>${t('Top view of the two caps at the five measured crossings, from 0° through 360°. Each column shares the same scale and origin. The light end is the positive shaft axis.',
      '从 0° 到 360° 五个实测过点的两端俯视图，使用相同尺度与原点。浅色端沿笔轴正向。')}</p>
      <samp class="ws-conditions"></samp>
    </div>
    <p>${t('The authors checked the 30,019 B formal passes only. Here the same Python checker also measures passing 365 B runs. A change in direction subtracts from the net sweep.',
      '作者只给 30,019 B 程序的原判通过局追加了整圈检查。这里也用同一 Python 检查器独立测量 365 B 的通过局。反向转动抵消净转量。')}</p>
  </section>`;
}

function checker(block,t){
  const el=s=>block.querySelector(s);
  const buttons=[...block.querySelectorAll('.ws-buckets button')];
  const select=el('.ws-crossing select');
  let latest,focus=null,previous=null,selected=-1;
  function crossing(){
    const diag=latest.diag,index=Number(select.value);
    if(!diag?.events?.length||selected===index)return;
    selected=index;
    const row=diag.events[index];
    const [,start,,,,end,sign,projection,opposite,back,reach,span,direct,ok]=row;
    set(el('.ws-duration'),seconds(start)+' → '+seconds(end)+(sign>0?' ↺':' ↻'));
    // Project the actual cap positions from the five threshold crossings.
    const tips=diag.samples[index],xs=tips.flatMap(r=>[r[0],r[2]]),ys=tips.flatMap(r=>[r[1],r[3]]);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
    const scale=78/Math.max(maxX-minX,maxY-minY,.001);
    const x=v=>num(50+(v-(minX+maxX)/2)*scale,2),y=v=>num(50-(v-(minY+maxY)/2)*scale,2);
    el('.ws-caps').innerHTML=tips.map(([a,b,c,d],i)=>`<div><svg viewBox="0 0 100 100" role="img" aria-label="${90*i}° · ${seconds(row[i+1])}">
      <path d="M5,50H95 M50,5V95" stroke="#39423f" stroke-width="1"/>
      <line x1="${x(c)}" y1="${y(d)}" x2="${x(a)}" y2="${y(b)}" stroke="#ff7042" stroke-width="5"/>
      <circle cx="${x(a)}" cy="${y(b)}" r="6" fill="#fff7e0"/>
      <circle cx="${x(c)}" cy="${y(d)}" r="6" fill="#181b1e" stroke="#a9bbb8" stroke-width="1.6"/>
      </svg>${90*i}°</div>`).join('');
    const test=(value,symbol,level,pass,unit='')=>indicator(pass)+' '+num(value)+' '+symbol+' '+level+unit;
    set(el('.ws-conditions'),[
      indicator(ok)+' '+t('Whole crossing','整圈判定'),
      indicator(projection>=.70)+' '+t('Min. projection ','最小投影 ')+num(projection)+' ≥ 0.70',
      t('Opposite ','对向 ')+test(opposite,'<','−0.48',opposite<-.48),
      t('Return ','复位 ')+test(back,'>','0.48',back>.48),
      t('Travel ','端点行程 ')+test(1000*reach,'>',135,reach>.135,' mm'),
      t('Span ','跨度 ')+test(1000*span,'>',86,span>.086,' mm'),
      t('Directness ','方向性 ')+test(direct,'>',.57,direct>.57),
    ].join('\n'));
  }
  function update(r){
    latest=r;
    const d=r.diag,score=r.score;
    const i=strip(buttons,r);
    if(r.key==='ready')focus=null;
    const k=focus??i;
    buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(k===j)));
    const value=(d?.windows_5s||r.windows)[k];
    const final=d&&k===11;
    const text=(5*k)+'–'+(5*k+5)+' s · '+(k<=i?num(value,5):'—')+t(' turns',' 圈');
    set(el('.ws-window'),text+(final?' · '+(Math.abs(value)>=1?'|Δ| ≥ 1':'|Δ| < 1'):''));
    set(el('.ws-actual'),(score?indicator(score.passed)+' ':'')+t('Effective turns ','有效圈数 ')+num(r.turns,5)+
      (r.floor?' · '+t('floor at ','触地 ')+seconds(r.floor):'')+
      (d?' · '+(d.passed==null?'':indicator(d.passed)+' ')+d.verified_turns+t(' whole turns',' 整圈'):''));
    if(!d){
      set(el('.ws-gates'),score&&!score.passed?t('No extra test after a formal failure.','原判失败，未追加整圈检查。'):
        t('The extra test starts after a formal pass.','原判通过后才进行整圈检查。'));
      previous=null;selected=-1;el('.ws-crossing').hidden=true;
    }else{
      const min=Math.min(...d.windows_5s.slice(1).map(x=>x*Math.sign(d.signed_sweep)));
      const ratio=d.total_travel?Math.abs(d.signed_sweep)/d.total_travel:0,late=Math.abs(d.final_5s_sweep);
      set(el('.ws-gates'),[
        indicator(d.verified_turns>=10)+' '+t('Verified ','有效整圈 ')+d.verified_turns+t(' · need 10',' · 至少 10'),
        indicator(late>=1)+' '+t('Last 5 s ','末五秒 ')+num(late,5)+t(' · need 1',' · 至少 1'),
        indicator(min>=.55)+' '+t('Min after 5 s ','除首段外最小 ')+num(min,5)+t(' · need 0.55',' · 至少 0.55'),
        indicator(ratio>.63)+' '+t('Net / travel ','净转量 / 总转量 ')+num(ratio,4)+t(' · above 0.63',' · 须大于 0.63')
      ].join('\n'));
      if(previous!==r.seed){
        previous=r.seed;
        el('.ws-crossing').hidden=!d.events.length;
        select.innerHTML=d.events.map(([n,...rest],i)=>
          '<option value="'+i+'">#'+n+' '+indicator(rest.at(-1))+'</option>').join('');
        selected=-1;crossing();
      }
    }
  }
  buttons.forEach((b,k)=>b.onclick=()=>{focus=focus===k?null:k;update(latest)});
  select.onchange=crossing;
  return update;
}

function gripMarkup(t,base){
  return `<section class="ws-section">
    <h4>${t('What the hand can see','手能看见什么')}</h4>
    <samp class="ws-eye"></samp>
    <details><summary>${t('Evaluator only · initial position','仅供评测器使用 · 真实初始位置')}</summary>
       <samp class="ws-true"></samp><p>${t('Read from the first simulation frame. Only the six noisy values go to the controller.',
         '取自首个仿真帧。控制器只有六个带噪数值。')}</p></details>
    ${base?'':`<h4>${t('How a catch is chosen','如何选出抓握动作')}</h4>
      <samp class="ws-choice"></samp>
      <div class="ws-stages"></div>
      <div class="ws-dot"></div>
      <samp class="ws-patch"></samp>
      <details><summary>${t('All 36 × 5 offset coefficients','全部 36 × 5 个偏移系数')}</summary>
        <div class="ws-overflow ws-coeff"></div></details>`}
  </section>`;
}

function gripInspector(task,block,t,base){
  const el=s=>block.querySelector(s);
  const {names,offset}=task.guide.tables;
  const inputs=['1','100(x + .1)','100y','10(h − .5)','10s · sign'];
  const initial=task.whole.pen.slice(0,3);
  let selected=-1;
  if(!base)el('.ws-coeff').innerHTML='<table><thead><tr><th>#</th>'+inputs.map(x=>'<th>'+x+'</th>').join('')+
    '</tr></thead><tbody>'+offset.map((a,i)=>'<tr><th>'+i+' '+names[i]+'</th>'+a.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  function render(r,eye){
    set(el('.ws-eye'),(eye?'e[0:3]   '+vec(eye.slice(0,3),5)+'\ne[3:6]   '+vec(eye.slice(3),5):'—')+
      (base&&r.phase!=null?'\n'+t('Starting tick ','起拍 ')+r.phase+'/48':'')+
      (r.center?'\n'+t('Estimated xyz ','估计 xyz ')+vec(mm(r.center),2)+' mm':''));
    set(el('.ws-true'),vec(mm(initial),2)+' mm'+(r.center?'\n'+t('Error ','误差 ')+
      vec(mm(r.center.map((x,j)=>x-initial[j])),2)+' mm':''));
    if(base)return;
    const group=r.group;
    if(selected!==group){
      selected=group;
      [...el('.ws-coeff').querySelectorAll('tbody tr')].forEach((tr,j)=>tr.classList.toggle('selected',j===group));
    }
    const writes=r.changes.map(([line,g])=>'L'+line+' #'+g);
    set(el('.ws-choice'),(writes.length?writes.join(' → ')+'\n':'')+
      (group!=null?'#'+group+' '+names[group]+' · '+num(r.angle,2)+'°':'—')+
      (r.prefix?'\n'+t('Prefix ','起手 ')+r.prefix+t(' ticks · loop at ',' 拍 · 半转表起拍 ')+r.phase+'/119':'')+
      (r.flight!=null?'\n'+t('Fall estimate ','预计飞行 ')+r.flight+
       t(' ticks · first touch ',' 拍 · 首次触手 ')+(r.touch?seconds(r.touch):'—'):''));
    const stages=el('.ws-stages');
    stages.hidden=!r.retimed;
    if(r.retimed){
      const s=r.stage;
      if(stages.dataset.timing!==s.join('')){
        stages.dataset.timing=s.join('');
        stages.innerHTML=s.map((v,j)=>'<i data-k="'+v+'" title="'+j+' → C'+(v+1)+'"></i>').join('');
      }
      [...stages.children].forEach((x,j)=>x.classList.toggle('selected',j===r.applied));
    }else if(stages.childElementCount){stages.replaceChildren();delete stages.dataset.timing}
    const dot=el('.ws-dot');
    if(!r.features)dot.replaceChildren();
    else if(!dot.childElementCount){
      dot.innerHTML='<table><thead><tr><th>'+t('Feature','特征')+'</th><th>'+t('Value','数值')+'</th><th>'+t('Weight','系数')+
        '</th><th>'+t('Product','乘积')+'</th></tr></thead><tbody>'+r.features.map((x,i)=>
          '<tr><th>'+inputs[i]+'</th><td>'+num(x,4)+'</td><td>'+num(offset[group][i])+'</td><td>'+num(x*offset[group][i],4)+'</td></tr>'
        ).join('')+'</tbody></table>';
    }
    set(el('.ws-patch'),r.offset==null?'':t('Offset ','轴向估计 ')+num(r.offset)+' mm'+
      (r.threshold?' · '+t('threshold ','阈值 ')+r.threshold+' mm':'')+
      (r.ready?'\n'+t('Ticks 56–71 · ','第 56 至 71 拍 · ')+(r.adjust||t('unchanged','沿用原动作')):''));
  }
  return render;
}

function anglesMarkup(t,base){
  return `<section class="ws-section">
    <h4>${t('Joint targets and motion','关节目标与实际运动')}</h4>
    <samp class="ws-pose"></samp>
    <div class="ws-joints">${parts(22,j=>'<button type="button"><i></i>'+j+'</button>')}</div>
    <samp class="ws-joint"></samp>
    <p>${base?t('P marks the eight decoded poses.','P 表示解码后的八个手势。'):
      t('C = catch, H = half turn, R = recenter, T = transfer. Pose labels start at 1. Table indices start at 0.',
        'C 表示接笔，H 表示半转，R 表示居中，T 表示换指。画面手势从 1 编号，原始数组从 0 编号。')}</p>
    <p><span class="ws-amber">●</span> ${t('Target','目标')} <span class="ws-blue">●</span> ${t('Measured','实测')}
      · ${t('±4 rad scale. Select a joint for its exact values.','图示范围为 ±4 弧度。点选关节可读精确数值。')}</p>
    <details><summary>${base?t('All 176 decoded integers','全部 176 个解码整数'):t('All keyframes and durations','所有手势与持续拍数')}</summary>
      <label>${t('Table','手势表')} <select class="ws-table"></select></label>
      <p>${base?t('Each integer is multiplied by 0.014 rad. Each row lasts six ticks.','每个整数乘以 0.014 弧度。每个手势持续六拍。'):
        t('The first column identifies the Python line. The next gives the nominal hold in ticks. Divide each joint value by 100 for radians. Timed catches replace the first 36 ticks.','首列为 Python 原文行号，其后为名义持续拍数。各关节整数除以 100 得弧度。定时抓握另行改写前 36 拍。')}</p>
      <div class="ws-overflow ws-grid"></div>
    </details>
  </section>`;
}

function angles(task,block,t,base){
  const el=s=>block.querySelector(s);
  const tables=task.guide.tables;
  const source=base?{'365b':Array.from({length:8},(_,i)=>[6,...Array.from({length:22},(_,j)=>task.weights[8*j+i])])}:tables.rows;
  const select=el('.ws-table');
  select.innerHTML='<option value="">'+t('Follow hand','跟随动作')+'</option>'+
    Object.keys(source).map(k=>'<option>'+k+'</option>').join('');
  let j=0,latest,table,marked=-1,cells;
  const bars=[...block.querySelectorAll('.ws-joints button')];
  function update(r){
    latest=r;
    const pose=r.pose;
    const name=select.value||pose?.table||(base?'365b':tables.names[r.group])||(base?'365b':'HALF_TURN');
    const active=pose&&pose.table===name?pose.index:-1;
    if(table!==name){
      table=name;
      el('.ws-grid').innerHTML='<table><thead><tr><th>'+(!base?'L':'P')+'</th><th>n</th>'+
        parts(22,k=>'<th>q'+k+'</th>')+'</tr></thead><tbody>'+
        source[name].map(([n,...a],i)=>'<tr><th>'+(base?i+1:tables.lines[name][i])+'</th><td>'+n+'</td>'+
          a.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
      cells=[...el('.ws-grid').querySelectorAll('tbody tr')];marked=-1;
    }
    if(marked!==active){
      cells[marked]?.classList.remove('selected');cells[active]?.classList.add('selected');marked=active;
    }
    const span=pose?source[pose.table][pose.index]:null;
    set(el('.ws-pose'),pose?
      t('Tick ','拍 ')+r.applied+' · '+pose.table+' ['+pose.index+']'+(base?'':' · L'+pose.line):
      t('Waiting for the first write.','等待第一条命令。'));
    const value=(v)=>100*clamp(.5-(v??0)/8)+'%';
    bars.forEach((b,k)=>{
      const target=r.row?.[k],actual=r.actual[k];
      b.classList.toggle('empty',target==null);
      b.style.setProperty('--ws-goal',value(target));b.style.setProperty('--ws-now',value(actual));
      b.setAttribute('aria-pressed',String(j===k));b.title='q['+k+'] · '+num(target,4)+' / '+num(actual,4)+' rad';
    });
    const code=base&&pose?'('+task.packed.charCodeAt(8*j+pose.index)+' + 26) % 226 − 127 → ':'';
    set(el('.ws-joint'),'q['+j+'] '+(span?code+span[j+1]+(base?' × .014':' / 100')+' → '+num(r.row[j],5)+' rad':'—')+
      '\n'+t('Measured ','实测 ')+num(r.actual[j],5)+' rad');
  }
  select.onchange=()=>update(latest);
  bars.forEach((b,k)=>b.onclick=()=>{j=k;update(latest)});
  return update;
}

export function inspect(task,intro,annotate,cfg,t){
  const block=document.createElement('div');block.className='ws-guide';
  const links=[t('Turn test','整圈检查'),t('Reading','开局读数'),t('Joints','关节角度'),'SHA-256'];
  block.innerHTML='<div class="ws-sections">'+links.map(x=>'<button type="button">'+x+'</button>').join('')+
    '</div>'+auditMarkup(t)+gripMarkup(t,cfg.base)+anglesMarkup(t,cfg.base)+
    `<details class="ws-refs"><summary>${t('Code and input checks','代码与输入核对')}</summary>
      <p>Python ${task.guide.version} · MuJoCo 3.15.0</p>
      <a href="${cfg.source}" target="_blank" rel="noreferrer noopener">${cfg.base?'365b.py':'policy.py'} ↗</a>
      <samp>SHA-256 · ${cfg.digest}</samp>
      <a href="${root}evaluate.py" target="_blank" rel="noreferrer noopener">evaluate.py ↗</a> ·
      <a href="${lab}eval.py" target="_blank" rel="noreferrer noopener">eval.py ↗</a>
      <samp>Dex5-S MJB · SHA-256 · c8e7f83c2552225a2f46370e9b04e6d736e67bd8f725d709502a6dcf58fbcc7b</samp>
      <samp>draws.bin · SHA-256 · ${sha.draws}</samp>
      <a href="${root}motion_oracle.py" target="_blank" rel="noreferrer noopener">motion_oracle.py ↗</a>
      <samp>SHA-256 · ${sha.oracle}</samp><pre></pre>
    </details>`;
  block.querySelector('pre').textContent=task.guide.oracle;
  intro.append(block);
  const nav=block.querySelector('.ws-sections');
  const sections=block.querySelectorAll('.ws-section,.ws-refs');
  [...nav.children].forEach((b,i)=>b.onclick=()=>{
    const item=sections[i],box=block.closest('.scrollcode');
    if(item.tagName==='DETAILS')item.open=true;
    box.scrollTop+=item.getBoundingClientRect().top-box.getBoundingClientRect().top-nav.offsetHeight-12;
  });
  const sensor=gripInspector(task,block,t,cfg.base),motion=checker(block,t),targets=angles(task,block,t,cfg.base);
  return (state,all,...args)=>{
    annotate(state,all,...args);
    if(!state.whole||!all)return;
    motion(state.whole);
    sensor(state.whole,state.observation);
    targets(state.whole);
  };
}
