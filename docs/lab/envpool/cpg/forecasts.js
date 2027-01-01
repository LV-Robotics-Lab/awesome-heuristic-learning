// Forward kinematics from the pinned Walker2d-v5 capsule endpoints.
// Input is the private simulator's final qpos, including the failing step.
export function segments(q){
  const [x,z,pitch]=q;
  const endpoint=(p,length,angle)=>[p[0]+length*Math.sin(angle),p[1]-length*Math.cos(angle)];
  const top=endpoint([x,z],-.2,-pitch),hip=endpoint([x,z],.2,-pitch);
  const spans=[[top,hip]];
  for(const k of [3,6]){
    const a=q[k]-pitch,b=a+q[k+1],c=b+q[k+2];
    const knee=endpoint(hip,.45,a),heel=endpoint(knee,.50,b),toe=endpoint(heel,.20,c+Math.PI/2);
    spans.push([hip,knee],[knee,heel],[heel,toe]);
  }
  return spans;
}

export function futures(t){
  const tile='<button type="button" data-forecast disabled><svg viewBox="0 0 40 42" aria-hidden="true">'+
    '<path stroke="#85928f" stroke-width=".7" d="M1 40.5H39.5"/>'+
    '<path stroke="#e4eeeb"/><path stroke="#94b3be"/><path stroke="#ff935e"/>'+
    '</svg><span>·</span></button>';
  return '<section class="cpg-futures" hidden><strong>'+t('Inspect forecasts','逐个回看预测')+'</strong>'+
    '<div>'+tile.repeat(12)+'</div></section>';
}

export function forecastGrid(root,t,pick){
  const tiles=[...root.querySelectorAll('[data-forecast]')].map(el=>({
    el,paths:[...el.querySelectorAll('path')].slice(1),label:el.querySelector('span')
  }));
  let last;
  tiles.forEach(({el},i)=>el.onclick=()=>pick(last,i,el));
  return s=>{
    last=s;
    const forecasts=s.forecasts;
    root.hidden=!forecasts?.length;
    if(root.hidden)return;
    for(const [i,{el,paths,label}] of tiles.entries()){
      const trial=forecasts[i],selected=s.choice===i+1;
      el.classList.toggle('cpg-selected',selected);
      el.classList.toggle('cpg-current',i+1===s.candidates&&['forecast','fall'].includes(s.last));
      el.disabled=!trial;
      if(!trial){
        el.removeAttribute('title');el.removeAttribute('aria-label');label.textContent='·';
        for(const path of paths)path.removeAttribute('d');
        continue;
      }
      const {score,n,q,fell}=trial;
      label.textContent=String(Math.round(score));
      el.classList.toggle('cpg-fell',fell);
      const title='#'+(i+1)+' · '+score.toFixed(3)+' · '+(n*.008).toFixed(3)+' s · '+q[0].toFixed(3)+' m'+
        (fell?t(' · fell',' · 跌倒'):'')+(selected?t(' · best so far',' · 当前最优'):'');
      el.title=title;el.setAttribute('aria-label',title);
      const poses=segments(q);
      const x=poses.flat().map(p=>p[0]),cx=(Math.min(...x)+Math.max(...x))/2;
      const scale=Math.min(22,37/(Math.max(...x)-Math.min(...x)),39/Math.max(...poses.flat().map(p=>p[1])));
      const point=p=>(20+(p[0]-cx)*scale).toFixed(2)+' '+(40.5-p[1]*scale).toFixed(2);
      const path=spans=>'M'+point(spans[0][0])+spans.map(s=>'L'+point(s[1])).join('');
      paths[0].setAttribute('d',path(poses.slice(0,1)));
      paths[1].setAttribute('d',path(poses.slice(1,4)));
      paths[2].setAttribute('d',path(poses.slice(4,7)));
    }
  };
}

export function reviewMarkup(t){
  const row=(side,n)=>'<tr><th>'+side+' '+n+'</th><td></td><td></td><td></td></tr>';
  const rows=[t('R','右'),t('L','左')].map(leg=>[t('hip','髋'),t('knee','膝'),t('ankle','踝')].map(j=>row(leg,j)).join('')).join('');
  return '<section class="cpg-study" aria-label="'+t('Inspect a forecast','回看候选方案')+'" hidden>'+
    '<header><select data-choice aria-label="'+t('Candidate','候选方案')+'"></select><span data-score></span>'+
      '<button data-close aria-label="'+t('Back to live motion','返回主仿真')+'">×</button></header>'+
    '<div class="cpg-columns">'+
      '<div><svg viewBox="0 0 256 188" role="img" aria-label="'+t('Forecast after this command','此步执行后的预测姿态')+'">'+
        '<path d="M0 174H256" stroke="#84958e"/><g stroke="#84958e" stroke-width="1.35"></g>'+
        '<g fill="none" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">'+
          '<path stroke="#82a3ae"/><path stroke="#ff9056"/><path stroke="#f1f6f3"/></g></svg>'+
        '<output data-travel><span></span> <span></span></output></div>'+
      '<table><thead><tr><th>'+t('Motor','关节')+'</th><th>'+t('Gait','步态')+'</th><th>+ '+t('Δ','修正')+'</th><th>'+t('Clipped','限幅后')+'</th></tr></thead>'+
        '<tbody>'+rows+'</tbody></table></div>'+
    '<div class="cpg-scrub"><button data-back aria-label="'+t('Previous 8 ms','上一步 8 毫秒')+'">‹</button>'+
      '<input data-frame type="range" min="1" value="1" aria-label="'+t('Forecast step','试算步数')+'">'+
      '<button data-next aria-label="'+t('Next 8 ms','下一步 8 毫秒')+'">›</button><output data-time></output></div>'+
    '<div class="cpg-source-note"><output data-source></output><code></code></div></section>';
}

export function draw(svg,q){
  // Recenter horizontally while keeping the private world's floor fixed.
  const poses=segments(q);
  const x=p=>128+(p-q[0])*86;
  const point=p=>x(p[0]).toFixed(3)+' '+(174-86*p[1]).toFixed(3);
  const path=group=>'M'+point(group[0][0])+group.map(e=>'L'+point(e[1])).join('');
  const [marks,body]=svg.querySelectorAll('g');
  const legs=body.querySelectorAll('path');
  legs[0].setAttribute('d',path(poses.slice(1,4)));
  legs[1].setAttribute('d',path(poses.slice(4)));
  legs[2].setAttribute('d',path(poses.slice(0,1)));
  const marksPath=[];
  for(let i=Math.floor(q[0]*2)-3;i<=Math.ceil(q[0]*2)+3;i++)
    marksPath.push('M'+x(i*.5).toFixed(3)+' 174v'+(i%2?'5':'10'));
  if(!marks.firstChild)marks.append(document.createElementNS(svg.namespaceURI,'path'));
  marks.firstChild.setAttribute('d',marksPath.join(''));
}

export function review(root,t,pause,remember){
  const q=key=>root.querySelector(key),menu=q('[data-choice]'),slider=q('[data-frame]'),close=q('[data-close]');
  const previous=q('[data-back]'),next=q('[data-next]'),time=q('[data-time]'),stats=q('[data-score]');
  const source=q('[data-source]'),caption=q('[data-travel]'),values=root.querySelectorAll('td');
  let saved,index,opener,line;
  function hide(){
    root.hidden=true;saved=null;
  }
  function save(closing=false){
    if(saved?.forecastStep===1&&saved.last==='residual')
      remember(closing?'plan':'plan-'+(index+1)+'-'+slider.value);
  }
  function render(i){
    const trial=saved.forecasts[index],{samples,q:finish,n}=trial;
    const k=Math.max(1,Math.min(n,i)),start=(k-1)*36;
    const pose=k===n?finish:samples.subarray(start+36,start+45);
    draw(q('svg'),pose);
    previous.disabled=k===1;next.disabled=k===n;
    slider.value=k;
    time.textContent=k+' / '+n+' · '+(8*k)+' ms';
    caption.children[0].textContent='x '+pose[0].toFixed(3)+' m';
    caption.children[1].textContent='z '+pose[1].toFixed(3)+' m';
    for(let leg=0;leg<6;leg++){
      for(const [j,off] of [24,30,18].entries()){
        const cell=values[3*leg+j],v=samples[start+off+leg];
        cell.textContent=v.toFixed(3);
        cell.title=String(v);
      }
      const sum=samples[start+24+leg]+samples[start+30+leg];
      values[3*leg+2].classList.toggle('cpg-limited',Math.abs(sum)>1);
    }
    source.textContent=t('Live step ','主仿真第 ')+saved.forecastStep+t(' · ',' 步 · ')+
      (k<=8?t('Adjustment','叠加修正'):t('Gait only','只用步态'))+' · MPC.score · L72';
  }
  function choose(i,k){
    const trial=saved.forecasts[index=i];
    menu.value=String(i);
    stats.textContent=trial.score.toFixed(2)+(trial.fell?t(' · fell',' · 跌倒'):'');
    slider.max=trial.n;
    render(k);save();
  }
  close.onclick=()=>{save(true);hide();opener?.focus({preventScroll:true})};
  root.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close.click()}};
  menu.onchange=()=>choose(Number(menu.value),Number(slider.value));
  slider.oninput=()=>render(Number(slider.value));
  slider.onchange=()=>save();
  previous.onclick=()=>{render(Number(slider.value)-1);save()};
  next.onclick=()=>{render(Number(slider.value)+1);save()};
  return {
    source(text){line=text.split('\n')[71]?.trim()},
    show(state,i,button,k=1){
      if(!state.forecasts?.[i])return;
      // The live worker is paused. Navigation only reads its structured clone.
      pause();saved=state;opener=button;
      menu.replaceChildren();
      for(const [j] of state.forecasts.entries()){
        const label=t('Plan ','方案 ')+(j+1)+(state.choice===j+1?t(' · best',' · 优选'):'');
        menu.add(new Option(label,String(j)));
      }
      q('code').textContent=line;
      root.hidden=false;
      choose(i,k);
      menu.focus({preventScroll:true});
    },hide
  };
}
