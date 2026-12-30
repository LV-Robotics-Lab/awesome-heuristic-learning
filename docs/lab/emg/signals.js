// Display raw samples only after the corresponding absolute-difference sum.
// The decoder consumes rows newest first, the graph shows elapsed time.
import {valid} from './samples.js';

export function wave(root,t,draw,go){
  const q=key=>root.querySelector(key),ctx=q('.em-chart').getContext('2d');
  const picker=q('.em-channel'),toggle=q('.em-switch'),caption=q('.em-which');
  let selected=0,raw=false,marker=39,history=false;
  const toggleHistory=q('.em-history');
  toggleHistory.onclick=()=>{history=!history;draw()};
  for(let i=0;i<16;i++)picker.add(new Option(t('Ch '+i,'通道 '+i),i));
  picker.onchange=()=>{selected=+picker.value;draw()};
  toggle.onclick=()=>{raw=!raw;draw()};
  const heat=q('.em-h canvas');
  heat.onclick=e=>{
    const rect=heat.getBoundingClientRect();
    selected=Math.min(15,Math.max(0,Math.floor(16*(e.clientY-rect.top)/rect.height)));
    raw=true;draw();
  };
  ctx.canvas.onclick=e=>{
    const rect=ctx.canvas.getBoundingClientRect();
    const fraction=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
    if(history)return go(43+Math.round(fraction*249));
    marker=Math.round(39*fraction);
    draw();
  };
  const ch=x=>x<8?'#76e6c1':'#b6c4ff';
  function show(r,weightsOpen,j,targets){
    q('.em-raw').hidden=weightsOpen||!(raw||history);
    picker.hidden=weightsOpen||!raw;
    toggle.hidden=weightsOpen||history;
    toggleHistory.hidden=weightsOpen||raw;
    toggleHistory.textContent=history?t('Envelopes','包络'):t('Angles','角度');
    toggleHistory.setAttribute('aria-pressed',history);
    q('.em-plot').hidden=weightsOpen||raw||history;
    toggle.textContent=raw?t('Envelopes','包络'):t('Raw input','原信号');
    if(weightsOpen||!(raw||history))return false;
    const c=r.c>=0?r.c:selected;
    picker.value=String(c);
    const k=r.t-(r.line<2?1:0);
    const width=ctx.canvas.clientWidth,height=ctx.canvas.clientHeight,dpr=Math.min(window.devicePixelRatio||1,2);
    if(!width||!height)return true;
    ctx.canvas.width=Math.round(width*dpr);
    ctx.canvas.height=Math.round(height*dpr);
    ctx.scale(dpr,dpr);
    const pen=(points,color,line=1)=>{
      ctx.beginPath();ctx.lineWidth=line;ctx.strokeStyle=color;
      for(const [x,y] of points)ctx.lineTo(x,y);ctx.stroke();
    };
    ctx.fillStyle='#14201c';ctx.fillRect(0,0,width,height);
    const tip=q('.em-raw');
    tip.dataset.block=k;tip.dataset.channel=c;
    const now=q('.em-now'),before=q('.em-then'),diff=q('.em-diff');
    if(history){
      // The same 50 Hz display samples as the meshes. Never read a future
      // label. Missing or all-zero labels introduce a gap in the green line.
      const estimate=[],truth=[];
      for(let i=0;i<r.seen;i+=40){
        estimate.push(r.O[i][j]);
        if(targets)truth.push(valid(targets[i])?targets[i][j]:null);
      }
      const p=r.p[j],range=[p,...estimate,...truth.filter(v=>v!==null)];
      const lo=Math.min(-.5,...range),hi=Math.max(1.65,...range);
      const y=v=>3+(hi-v)/(hi-lo)*(height-6),x=i=>1+i/249*(width-2);
      for(const v of [0,Math.PI/4,Math.PI/2])pen([[0,y(v)],[width,y(v)]],'#c0cdb92b');
      for(const i of [0,50,100,150,200,249])pen([[x(i),0],[x(i),height]],'#c0cdb930');
      ctx.setLineDash([4,4]);pen([[0,y(p)],[width,y(p)]],'#ddd8c8');ctx.setLineDash([]);
      function curve(values,color){
        let group=[];
        values.forEach((v,i)=>{
          if(v===null){pen(group,color,1.6);group=[]}
          else group.push([x(i),y(v)]);
        });
        pen(group,color,1.6);
        const latest=values.at(-1);
        if(latest!=null){
          ctx.beginPath();ctx.arc(x(values.length-1),y(latest),2.3,0,Math.PI*2);
          ctx.fillStyle=color;ctx.fill();
        }
      }
      curve(truth,'#76e6c1');curve(estimate,'#ff946e');
      tip.dataset.block=estimate.length+42;tip.dataset.channel='joint-'+j;
      tip.dataset.samples=estimate.length;
      tip.title=t('Click the chart to seek. Green shows valid labels at 50 Hz.','点击图表定位。绿色曲线显示每秒 50 个时刻的有效标签。');
      caption.textContent='j '+j+' · 0–5 s · 50 Hz';
      now.style.color='#76e6c1';now.textContent=targets?t('Measured','实测'):t('Test','自检');
      before.textContent=t('Predicted','预测');
      diff.textContent='p '+(p*180/Math.PI).toFixed(1)+'°';
      return true;
    }
    if(k<0){
      tip.title='';caption.textContent=t('Awaiting input','等待读取');
      now.textContent='X[m]';before.textContent='X[m−8]';diff.textContent='20 ms';
      return true;
    }
    const start=30+k*40;
    const at=i=>r.X[start+i][c];
    const x=Array.from({length:40},(_,i)=>at(i)),lag=x.map((_,i)=>at(i-8));
    let lo=Math.min(...x,...lag),hi=Math.max(...x,...lag);
    if(hi===lo){lo--;hi++}
    const y=v=>5+(hi-v)/(hi-lo)*(height-10);
    const a=i=>1+i/39*(width-2);
    if(lo<0&&hi>0)pen([[0,y(0)],[width,y(0)]],'#c0cdb955');
    for(const i of [0,8,16,24,32,39])pen([[a(i),0],[a(i),height]],'#c0cdb934');
    pen(lag.map((v,i)=>[a(i),y(v)]),'#fd9669',1.5);
    pen(x.map((v,i)=>[a(i),y(v)]),ch(c),1.65);
    caption.textContent='m '+start+'…'+(start+39);
    pen([[a(marker),0],[a(marker),height]],'#fff8e788');
    ctx.beginPath();ctx.arc(a(marker),y(x[marker]),2.5,0,2*Math.PI);ctx.fillStyle=ch(c);ctx.fill();
    now.style.color=ch(c);
    const fmt=v=>Math.abs(v)>=1000?v.toPrecision(5):v.toFixed(2);
    now.textContent='X[m] '+fmt(x[marker]);before.textContent='X[m−8] '+fmt(lag[marker]);
    diff.textContent='m '+(start+marker);
    tip.title='X[m]['+c+'] '+x.join(', ')+'\nX[m−8]['+c+'] '+lag.join(', ');
    return true;
  }
  return show;
}
