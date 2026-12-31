import {armPlot} from '../myo-arm/plot.js';
const text=(node,s)=>{if(node.textContent!==s)node.textContent=s};
const fmt=(v,n=3)=>Number(v).toFixed(n);
export function hud(view,a,repaint,zoom){
  const arm=a.group==='arm',t=(en,cn)=>a.zh?cn:en;
  const focus={muscle:-1,only:false};
  const nodes=[];
  function field(name,body){
    const n=document.createElement('div');
    n.className='mb-'+name;n.innerHTML=body;
    view.append(n);nodes.push(n);return n;
  }
  const badge=field('badge','<strong></strong><span></span><small></small><canvas width="280" height="60"></canvas>');
  const [event,value,gate,bars]=badge.children;
  const ctx=bars.getContext('2d');
  const map=arm?armPlot(field,t):null;
  const plot=arm?null:field('plot','<small></small><canvas width="302" height="122"></canvas><small></small>');
  function plotReach(s){
    const [label,graph,read]=plot.children;
    text(label,t('Tip error · mm','指尖偏差 · 毫米'));
    const ctx=graph.getContext('2d');
    const y=x=>85-Math.min(1,Math.max(0,x/450))*80;
    ctx.clearRect(0,0,302,122);
    ctx.fillStyle='#1e3938';ctx.fillRect(0,0,302,90);
    ctx.fillStyle='#2c6054';ctx.fillRect(257,0,45,90);
    ctx.fillStyle='#ffb577';ctx.fillRect(0,y(25),302,2);
    ctx.strokeStyle='#6be4cf';ctx.lineWidth=3;ctx.beginPath();
    for(let k=0;k<s.path.length;k+=3){
      const v=Math.hypot(s.target[0]-s.path[k],s.target[1]-s.path[k+1],s.target[2]-s.path[k+2]);
      ctx.lineTo(k,y(1000*v));
    }
    ctx.stroke();
    const index=s.n===0&&s.pulses?s.pulses-1:s.group;
    const cells=[0,45,65,85,100];
    for(let j=0;j<4;j++){
      ctx.fillStyle=j===index&&(s.pulses||s.n)?'#efae6b':'#527972';
      ctx.fillRect(3*cells[j],98,3*(cells[j+1]-cells[j])-3,19);
    }
    ctx.fillStyle='#fff';ctx.fillRect(3*s.n,0,2,120);
    text(read,t('Pulse ','脉冲 ')+(s.n||s.pulses?index+1:'–')+'/4 · '+s.n+' / 100');
  }
  const inspect=field('inset','<div><button type="button" class="mb-zoom">'+t('Close up','近看')+
    '</button><button type="button" class="mb-xray">'+t('Muscles','肌肉')+'</button></div>'+
    '<b></b><span></span><small></small>');
  const [actions,error,pose,contacts]=inspect.children;
  const [close,xray]=actions.children;
  function toggle(el,v){el.setAttribute('aria-pressed',String(v))}
  close.onclick=()=>{const enabled=close.getAttribute('aria-pressed')!=='true';toggle(close,enabled);zoom(enabled)};
  xray.onclick=()=>{focus.only=!focus.only;toggle(xray,focus.only);repaint()};
  const strip=field('strip','<small></small><div>'+'<i></i>'.repeat(arm?30:15)+'</div>');
  const rack=field('rack','<div><select aria-label="'+t('Channel','肌肉通道')+'">'+
    a.muscles.map((name,i)=>'<option value="'+i+'">'+i+' · '+name+'</option>').join('')+'</select>'+
    '<span></span><b></b></div><canvas role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="'+
    (a.muscles.length-1)+'" aria-label="'+t('Inspect muscle','查看肌肉')+'" width="1062" height="58"></canvas><small></small>');
  const [head,scope,foot]=rack.children;
  const [select,stimulus,activation]=head.children;
  select.value=arm?'0':'210';
  select.onchange=()=>{focus.muscle=Number(select.value);repaint()};
  const selectAt=e=>{
    const {x,width}=scope.getBoundingClientRect();
    select.value=String(Math.min(a.muscles.length-1,Math.max(0,Math.floor((e.clientX-x)/width*a.muscles.length))));
    select.onchange();
  };
  scope.onpointerdown=e=>{scope.setPointerCapture(e.pointerId);selectAt(e)};
  scope.onpointermove=e=>{if(scope.hasPointerCapture(e.pointerId))selectAt(e)};
  scope.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    select.value=String(Math.max(0,Math.min(a.muscles.length-1,Number(select.value)+(e.key==='ArrowLeft'?-1:1))));
    select.onchange();
  };
  const sc=scope.getContext('2d');
  function watch(s,palette){
    const i=Number(select.value);
    const n=a.muscles.length,w=scope.width/n,h=scope.height;
    scope.setAttribute('aria-valuenow',String(i));scope.setAttribute('aria-valuetext',a.muscles[i]);
    text(stimulus,t('Drive ','兴奋 ')+fmt(s.ctrl[i]));
    text(activation,t('Active ','激活 ')+fmt(s.active[i]));
    text(foot,t('Candidate ','候选 ')+fmt(s.levels[i])+t(' · sent ',' · 发出 ')+fmt(s.action[i])+
         (!arm&&s.policy==='feedback'?t(' · debt ',' · 累差 ')+fmt(s.debt[i]):''));
    sc.clearRect(0,0,scope.width,h);
    for(let j=0;j<n;j++){
      const x=j*w,y=Math.max(1,Math.sqrt(Math.max(0,s.active[j]))*h);
      sc.fillStyle=palette[j];sc.fillRect(x,h-y,Math.max(1,w-1),y);
      sc.fillStyle='#e6fffa';sc.fillRect(x,h-2-Math.min(1,Math.sqrt(Math.abs(s.levels[j])))*(h-2),w-1,2);
    }
    if(!arm)for(const k of [210,242,274,314]){
      sc.fillStyle='#7fafaa';sc.fillRect(k*w,0,1.45,h);
    }
    sc.fillStyle='#ffe594';sc.fillRect(i*w-1,0,w+2,h);
  }
  function update(s,palette){
    const m=s.mark;
    text(event,m?m.fn:(s.policy==='open'?t('Open loop','开环'):arm?s.policy:t('Feedback','反馈')));
    text(value,m?.value||(arm?t('Warm up','准备'):t('Point → target','指尖 → 目标')));
    const branches=m?.gates?.map(([k,yes])=>k+(yes?'✓':'×')).join(' ')||'';
    text(gate,branches||(m?m.file+' · '+m.line:''));
    const blend=!arm&&!s.n&&s.blend;
    bars.hidden=!blend&&!(arm&&s.outcomes.length);
    if(map){
      map(s);
      if(!bars.hidden){
        const scores=s.outcomes,hi=Math.max(...scores);
        ctx.clearRect(0,0,bars.width,bars.height);
        scores.forEach((score,i)=>{
          ctx.fillStyle=(i+1===s.bestRound)?'#f6b462':'#8abfb5';
          const height=6+52*score/Math.max(1e-8,hi);
          ctx.fillRect(31*i,60-height,27,height);
        });
        bars.title=t('Practice costs · mm ','预演代价 · 毫米 ')+scores.map(x=>fmt(x,2)).join(' / ');
      }
    }
    if(blend){
      ctx.clearRect(0,0,bars.width,bars.height);
      const values=blend.scores,lo=Math.min(...values),hi=Math.max(...values),w=bars.width/values.length;
      values.forEach((score,i)=>{
        ctx.fillStyle=(blend.winner==null?score===lo:i===blend.winner)?'#f6b462':'#8abfb5';
        const height=10+48*(score-lo)/Math.max(.00001,hi-lo);
        ctx.fillRect(i*w,60-height,w-4,height);
      });
      bars.title=t('Cost · mm ','预测代价 · 毫米 ')+values.map(x=>fmt(x,2)).join(' / ');
    }
    text(error,fmt(s.metric*1000,2)+' mm');
    text(pose,arm?s.phase:t('Root ','根 ')+fmt(s.root,2)+t(' · Head ',' · 头 ')+fmt(s.head,2));
    text(contacts,arm?s.status:s.contacts+t(' contacts',' 处接触'));
    text(strip.firstChild,arm?s.window:t('Hold 86–100','保持 86–100'));
    const cells=strip.lastChild.children;
    for(let i=0;i<cells.length;i++){
      const v=s.history[i];
      cells[i].className=v==null?'':v?'pass':'miss';
    }
    if(plot)plotReach(s);
    watch(s,palette);
  }
  return {focus,update,clear(){
    focus.muscle=-1;focus.only=false;toggle(close,false);toggle(xray,false);
  },destroy(){for(const n of nodes)n.remove()}};
}
