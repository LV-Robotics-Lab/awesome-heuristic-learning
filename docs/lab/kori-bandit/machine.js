import {arm,percent} from './guide.js';
import {names} from './engine.js';

const colors=['#ff9269','#80dfc1','#ffd47b','#a7beff','#ef9eae','#c2de84'];
function machine(i){
  const ref='kb'+i;
  const grad=(name,stops,axis='x2="1" y2="0"')=>'<linearGradient id="'+ref+name+'" '+axis+'>'+
    stops.map(([at,c])=>'<stop offset="'+at+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
  const paint=name=>'url(#'+ref+name+')';
  const ball=(x,y,color,tilt,r=1)=>'<g transform="translate('+x+' '+y+') rotate('+tilt+') scale('+r+')">'+
    '<circle r="10" fill="'+color+'" stroke="#14222c" stroke-opacity=".24"/>'+
    '<path d="M-10 0a10 10 0 0 0 20 0z" fill="#fffaef"/>'+
    '<circle r="10" fill="'+paint('shade')+'"/><path d="M-10 0H10" stroke="#0e141b" opacity=".27"/>'+
    '<ellipse cx="-3" cy="-6" rx="3.1" ry="1.7" fill="#fff" opacity=".8"/></g>';
  const balls=[[25,78,-17],[45,80,47],[65,75,-8],[85,79,88],[105,75,18],[32,59,28],[52,60,-16],[74,53,-28],[94,57,-2],
    [63,38,8],[42,40,51],[84,39,14],[18,68,-22],[55,75,30],[83,76,-42],[34,77,-14],[98,72,74],[70,70,-29],[49,59,-40],[86,59,0],[31,58,-20]];
  return '<svg viewBox="0 0 124 180" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs>'+
    grad('rim',[[0,'#293730'],[.08,'#87968f'],[.18,'#f1f4e9'],[.58,'#bac9c4'],[.83,'#798e8e'],[1,'#273634']])+
    grad('face',[[0,'#ffffff'],[.33,'#c7d2d0'],[1,'#667571']],'x2="0.4" y2="1"')+
    grad('glass',[[0,'#cae1eb'],[.18,'#a6cbce'],[.8,'#779eaa'],[1,'#465963']])+
    grad('body',[[0,'#0a191a'],[.16,'#ffffff'],[.3,'#e1e7d7'],[.67,'#8a9a87'],[1,'#07130d']])+
    '<radialGradient id="'+ref+'shade" cx=".34" cy=".28" r=".73"><stop stop-color="white" stop-opacity=".16"/>'+
    '<stop offset=".6" stop-color="#061820" stop-opacity=".03"/><stop offset="1" stop-color="#011419" stop-opacity=".48"/></radialGradient>'+
    '<clipPath id="'+ref+'clip"><path d="M33 19H91C119 35 122 68 97 91H27C2 68 5 35 33 19Z"/></clipPath></defs>'+
    '<ellipse cx="62" cy="166" rx="57" ry="8" fill="#000" opacity=".33"/>'+
    '<path d="M32 17H92Q86 6 62 6T32 17" fill="currentColor"/><rect x="54" y="4" width="16" height="5" rx="2" fill="'+paint('rim')+'"/>'+
    '<g clip-path="url(#'+ref+'clip)"><rect x="7" y="17" width="110" height="80" fill="'+paint('glass')+'" opacity=".32"/>'+
    '<g class="kb-balls">'+balls.map(([x,y,r],j)=>ball(x,y,colors[(j*j+j*3+i*5+Math.floor(j/2))%6],r+i*11,.94+(j%3)*.05)).join('')+'</g>'+
    '<path d="M41 12Q12 32 24 72Q22 41 51 12M91 13Q118 42 100 77Q116 53 111 31" fill="#fff" opacity=".46"/>'+
    '<path d="M33 19H91C119 35 122 68 97 91H27C2 68 5 35 33 19Z" stroke="#ccecf9" opacity=".77" stroke-width="3.2" fill="none"/></g>'+
    '<rect x="27" y="13" width="70" height="8" rx="3" fill="currentColor"/>'+
    '<rect x="28" y="18" width="68" height="3" rx="1" fill="'+paint('rim')+'"/>'+
    '<path d="M27 90L18 160Q62 168 106 160L97 90Z" fill="currentColor"/>'+
    '<path d="M27 90L18 160Q62 168 106 160L97 90Z" fill="'+paint('body')+'" opacity=".28"/>'+
    '<rect x="23" y="87" width="78" height="7" rx="3" fill="'+paint('rim')+'"/>'+
    '<rect x="16" y="158" width="92" height="9" rx="3.5" fill="'+paint('rim')+'"/>'+
    '<rect x="34" y="99" width="24" height="27" rx="4" fill="#1e2826"/>'+
    '<text x="46" y="119" text-anchor="middle" font-family="monospace" font-size="18" font-weight="700" fill="#fbf5d9">'+arm(i)+'</text>'+
    '<circle cx="76" cy="112" r="14" fill="'+paint('rim')+'" stroke="#0c2521" stroke-width="1"/>'+
    '<circle cx="76" cy="112" r="10" fill="#384040"/><g class="kb-wheel"><rect x="61" y="108" width="30" height="8" rx="3" fill="'+paint('face')+'"/></g>'+
    '<rect x="37" y="132" width="50" height="24" rx="6" fill="#1c2621" stroke="'+paint('rim')+'" stroke-width="2"/>'+
    '<rect x="44" y="134" width="36" height="17" rx="5" fill="#0a100e"/>'+
    '<g class="kb-prize">'+ball(62,145,colors[i],-12,1.04)+'</g></svg>';
}

// Project only the prefix of this pull that the reader has reached.
// Shift, beta draw, chosen arm, paid reward and updated counts are separate.
export function snapshot(player,op){
  const state=player.state.map(({odds,w0,l0,n0})=>({odds,w:w0,l:l0,pulls:n0}));
  let action=-1,reward,focus=-1,retest=false;
  for(let i=0;i<=op;i++){
    const [n,a,b,c,d]=player.events[i];
    if([36,39,40,41,55,56,57,59,-47,-49,65,81,86,90,98,100].includes(n))focus=a;
    switch(n){
      case 41:state[a].retested=true;retest=true; // fall through
      case 81:case 100:state[a].w=b;state[a].l=c;break;
      case 56:state[a].draw=b;break;
      case 59:action=a;break;
      case -49:reward=d;state[a].pulls++;break;
      case 86:state[a].w=c;state[a].l=d;break;
      case 98:state[a].w=0;state[a].l=0;break;
    }
  }
  const complete=op===player.events.length-1;
  if(complete)focus=action;
  const paid=player.paid-(complete?0:player.reward);
  return {state,action,reward,focus,paid,retest,complete};
}

export function cabinet({panel,tr:t},sample){
  const row=panel.querySelector('.kb-arcade');
  let slots=[],previous;
  function set(count){
    row.innerHTML='';row.dataset.count=count;
    slots=Array.from({length:count},(_,i)=>{
      const b=document.createElement('button');b.className='kb-machine';
      b.style.setProperty('--machine',colors[i]);
      b.innerHTML='<strong></strong><span class="kb-model">'+machine(i)+'</span><output>—</output><small></small>';
      row.append(b);b.onclick=()=>sample(i);
      const $=s=>b.querySelector(s);
      return {b,odds:$('strong'),draw:$('output'),record:$('small'),wheel:$('.kb-wheel'),balls:$('.kb-balls')};
    });
  }
  function paint(players,side,op){
    const player=players[side],{state,action,reward,focus,paid,retest,complete}=snapshot(player,op);
    if(slots.length!==state.length)set(state.length);
    const n=player.events[op][0],key=player.turn+'-'+side;
    slots.forEach(({b,odds,draw,record,wheel,balls},i)=>{
      const s=state[i],win=i===action&&reward===1;
      const result=s.draw===undefined?'—':s.draw.toFixed(3);
      b.dataset.state=i===action?(win?'win':reward===0?'miss':'pick'):i===focus?'focus':'';
      b.classList.toggle('kb-scaler',!!s.retested&&n===41);
      b.dataset.arm=i;b.dataset.n=s.pulls;
      b.dataset.wins=s.w;b.dataset.losses=s.l;
      odds.textContent=percent(s.odds);
      draw.textContent='β '+result;
      const counts=s.w.toFixed(1)+' / '+s.l.toFixed(1);
      record.textContent=s.pulls+' '+t(s.pulls===1?'pull':'pulls','次');
      b.title=arm(i)+' · '+t('True odds ','真实概率 ')+odds.textContent+' · '+t('Sample ','抽样 ')+result+
        '\n'+t('Effective wins / losses ','有效成功 / 失败 ')+counts+' · '+t('Inspect draw','回看抽样');
      b.setAttribute('aria-label',b.title);
      wheel.style.transform='rotate('+((s.pulls%2)*90)+'deg)';
      balls.style.transform='rotate('+([0,2,-3,4][s.pulls%4])+'deg)';
      if(key!==previous&&win&&b.dataset.state==='win'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
        b.querySelector('.kb-prize').animate([{transform:'translateY(-8px)',opacity:.25},{transform:'translateY(0)',opacity:1}],{duration:130});
    });
    previous=key;
    const current=panel.querySelector('.kb-head output');
    current.textContent=action<0?names[side]+' · '+t('Choosing','选择中'):names[side]+' → '+arm(action)+' '+(reward===undefined?'…':reward?'+1':'+0');
    current.dataset.win=reward===1;
    panel.querySelector('.kb-wins').textContent=t('Prizes ','奖品 ')+paid;
    panel.querySelector('.kb-phase').textContent=t('Phase ','阶段 ')+(player.phase+1);
    const event=panel.querySelector('.kb-event');
    const currentReset=player.events.slice(0,op+1).some(([line])=>line===97);
    const tested=state.findIndex(s=>s.retested);
    event.textContent=currentReset?t('Reset','重置'):(retest?t('Retest ','重试 ')+arm(tested):'');
    for(const [j,card] of [...panel.querySelectorAll('.kb-card')].entries()){
      const p=players[j],{state,action,regret,resets}=p;
      const before=!complete&&j>=side;
      const gap=Math.max(...state.map(s=>s.odds))-state[action].odds;
      const value=(regret-(before?gap:0)).toFixed(3);
      const reset=resets-Number(before&&p.events.some(([line])=>line===97));
      card.setAttribute('aria-pressed',side===j);
      card.querySelector('output').textContent=value;
      card.querySelector('small').textContent=names[j]==='W500'?t('500 pulls','500 轮'):t('Resets ','重置 ')+reset;
      card.title=names[j]+' · '+t('Total regret ','累积遗憾 ')+value+' · '+card.querySelector('small').textContent;
    }
  }
  return {paint};
}
