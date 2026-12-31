const rows=['cos θ₁','sin θ₁','cos θ₂','sin θ₂','ω₁','ω₂'];
const max=[1,1,1,1,4*Math.PI,9*Math.PI];
const el=(name,s)=>{const e=document.createElement(name);if(s)e.textContent=s;return e};
export const turn=x=>x===0?'0':x>0?'+1':'−1';
const tone=k=>k[0]==='B'?'#ffa87b':k[0]==='C'?'#68e8cc':'#b9c3ff';
const full=k=>k.replace('_2','');
const short=(x,n=3)=>x.toFixed(n).replace('-','−');
const tip=([a,b])=>[Math.sin(a)+Math.sin(a+b),Math.cos(a)+Math.cos(a+b)];
const wait=(lane)=>lane.steps+(lane.applied?0:1);
const act=(lane)=>lane.answer===null?null:lane.answer[0]-1;
const latest=(lane,...phases)=>lane.events.findLast(e=>phases.includes(e.phase));
const stroke=(c,a,b,color,w)=>{
  c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=color;c.lineWidth=w;c.stroke();
};
function disk(c,point,r,color){
  c.beginPath();c.arc(...point,r,0,2*Math.PI);c.fillStyle=color;c.fill();
}

function draw(canvas,cur){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const ratio=Math.min(2.5,Math.max(1.5,devicePixelRatio||1));
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  const c=canvas.getContext('2d');
  c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  c.clearRect(0,0,w,h);
  const sx=w/2,sy=h*.49,len=Math.min(w-13,h-16)/4.22;
  const proj=([x,y])=>[sx+len*x,sy+len*y];
  const elbow=x=>proj([Math.sin(x[0]),Math.cos(x[0])]);
  const p0=[sx,sy],p1=elbow(cur.state),p2=proj(tip(cur.state));
  const ink=tone(cur.name);
  const line=sy-len,strong=cur.status==='won';
  c.fillStyle=strong?'#9ce8d41e':'#c5d6bf07';c.fillRect(0,0,w,line);
  c.beginPath();c.arc(sx,sy,len*2,0,Math.PI*2);c.strokeStyle='#bad8d61f';c.lineWidth=1;c.stroke();
  c.lineWidth=1;c.strokeStyle='#bed8d425';
  for(let i=0;i<32;i++){
    const theta=i*Math.PI/16,x=Math.cos(theta),y=Math.sin(theta);
    stroke(c,proj([2*x,2*y]),proj([(i%4===0?1.86:1.94)*x,(i%4===0?1.86:1.94)*y]),'#bed8d432',1);
  }
  c.setLineDash([2,4]);stroke(c,[sx,1],[sx,h],'#b9dbd12e',1);
  c.setLineDash([5,4]);stroke(c,[5,line],[w-5,line],strong?'#b1ffbd':'#b4c4a3aa',1);
  c.setLineDash([]);
  c.font=(w<185?'10px':'11px')+' ui-monospace, Menlo, monospace';
  c.fillStyle=strong?'#b1ffbd':'#c0ccb7';c.fillText('> 1',8,line-5);
  c.lineCap='round';c.lineJoin='round';
  for(let i=1;i<cur.trail.length;i++){
    const f=i/cur.trail.length;
    c.globalAlpha=f*.56;
    stroke(c,proj(tip(cur.trail[i-1])),proj(tip(cur.trail[i])),ink,Math.max(1,2.6*f));
  }
  c.globalAlpha=1;
  if(!cur.applied){
    const guess=latest(cur,'predict','state','refine','estimate');
    if(guess){
      const state=guess.data[0],pr=proj(tip(state));
      c.setLineDash([3,4]);
      stroke(c,p0,elbow(state),'#e3f7ff99',1.5);stroke(c,elbow(state),pr,'#e3f7ff99',1.5);
      c.setLineDash([]);
      c.beginPath();c.arc(...pr,5,0,2*Math.PI);c.stroke();
    }
  }
  const r=Math.min(9,Math.max(4,len*.135));
  for(const [a,b,color] of [[p0,p1,'#a9c2c4'],[p1,p2,ink]]){
    stroke(c,a,b,'#0c191fa6',r*1.9);
    stroke(c,a,b,color,r*1.38);
    stroke(c,[a[0]-1,a[1]-1],[b[0]-1,b[1]-1],'#ffffff57',Math.max(1,r*.24));
  }
  disk(c,p0,1.32*r,'#111f25');disk(c,p0,r,'#a9b9b8');disk(c,p0,r*.52,'#273432');
  disk(c,p1,r*1.35,'#142424');disk(c,p1,r*1.06,ink);disk(c,p1,r*.56,'#243d42');
  c.shadowColor=strong?'#b8ff9d':ink;c.shadowBlur=strong?14:8;
  disk(c,p2,r*.91,strong?'#c7ffac':ink);c.shadowBlur=0;disk(c,p2,r*.38,'#fffbe5');
  const torque=act(cur);
  if(torque){
    const rad=r*2.12,t0=torque>0?-.35:Math.PI-.35,t1=t0-torque*3.16;
    c.save();c.translate(...p1);
    c.beginPath();c.arc(0,0,rad,t0,t1,torque>0);c.strokeStyle='#ffda8b';c.lineWidth=2;c.stroke();
    c.translate(rad*Math.cos(t1),rad*Math.sin(t1));c.rotate(t1-torque*Math.PI/2);
    c.beginPath();c.moveTo(3.4,0);c.lineTo(-3,-3);c.lineTo(-3,3);c.closePath();c.fillStyle='#ffda8b';c.fill();
    c.restore();
  }
}

function frame(q,t){
  const labels=q('.rg-names'),canvas=q('.rg-bars canvas'),readings=q('.rg-values');
  const marks=q('.rg-bars div'),aside=q('.rg-sensors aside');
  const grid=q('.rg-sensors'),title=q('.rg-sensor-head b'),head=q('.rg-sensor-head span');
  const plan=aside.querySelector('.rg-plan');
  const image=new ImageData(257,6);
  let focus=-1,active,current='';
  const cells=rows.map((label,i)=>{
    const left=el('span',label),right=el('span'),tick=el('i');
    labels.append(left);readings.append(right);marks.append(tick);
    return {left,right,tick};
  });
  function highlight(){
    if(!active)return;
    const op=active.events.at(-1);
    const row=focus>=0?focus:op.phase==='tick'?op.data[0]:op.phase==='speed'?5:-1;
    cells.forEach(({left,right,tick},i)=>{
      for(const cell of [left,right,tick])cell.classList.toggle('hot',i===row);
    });
    head.textContent=row<0?t('6 × 257 RGB · inspect a row','6 × 257 RGB · 点选一行'):
      rows[row]+' · x = '+active.ticks[row]+' · '+short((active.ticks[row]-128)*max[row]/128,4);
  }
  function point(ev){
    const a=labels.getBoundingClientRect();
    return Math.min(5,Math.max(0,Math.floor((ev.clientY-a.y)/a.height*6)));
  }
  grid.onpointermove=e=>{
    if(e.pointerType!=='mouse'||aside.contains(e.target))return;
    focus=point(e);highlight();
  };
  grid.onpointerleave=e=>{if(e.pointerType==='mouse'){focus=-1;highlight()}};
  grid.onclick=e=>{if(!aside.contains(e.target)){const p=point(e);focus=p===focus?-1:p;highlight()}};
  return lane=>{
    active=lane;
    const stamp=lane.name+':'+wait(lane)+':'+lane.rgb;
    if(stamp!==current){
      current=stamp;
      const rgb=atob(lane.rgb);
      if(rgb.length!==4626)throw Error('Invalid RGB input');
      for(let i=0,p=0;i<rgb.length;i+=3){
        image.data[p++]=rgb.charCodeAt(i);
        image.data[p++]=rgb.charCodeAt(i+1);
        image.data[p++]=rgb.charCodeAt(i+2);
        image.data[p++]=255;
      }
      canvas.getContext('2d').putImageData(image,0,0);
      cells.forEach(({right,tick},i)=>{
        const x=lane.ticks[i];
        tick.style.left=(100*(x+.5)/257)+'%';
        right.textContent=short((x-128)*max[i]/128);
      });
    }
    title.textContent=full(lane.name)+t(' · input ',' · 输入 ')+wait(lane);
    highlight();
    const action=act(lane);
    const step=lane.events.at(-1);
    const move=latest(lane,'plan','edit','best','beam');
    const planList=move?.data[0]||[];
    const E=latest(lane,'energy');
    const speed=latest(lane,'speed');
    const shown=planList.length?planList:action!==null?[action]:[];
    aside.querySelector('span').textContent=action===null?t('Planning','决策中'):
      lane.applied?t('Applied τ','已施加 τ'):t('Chosen τ','已选 τ');
    aside.querySelector('b').textContent=action===null?'—':turn(action);
    const rects=shown.map((v,i)=>{
      const bar=el('i');bar.dataset.sign=String(v);
      bar.title=t('Torque ','力矩 ')+(i+1)+' · '+turn(v);
      return bar;
    });
    plan.replaceChildren(...rects);
    plan.title=shown.map(turn).join(' ');
    aside.querySelector('small').textContent=step.phase==='layer'?t('Branches ','分支 ')+step.data[0]:
      E?'E '+short(E.data[0],2):speed?'ω₂ '+short(speed.data[0],2):
      planList.length?t('Plan ','计划 ')+planList.length:t('Elbow','肘关节');
  };
}

export function scene(q,t,choose,signal){
  const meter=frame(q,t),box=q('.rg-race');
  const cards=new Map();
  let cur;
  function create(name){
    const card=el('button');card.type='button';card.className='rg-lane';
    card.dataset.name=name;card.style.setProperty('--lane',tone(name));
    const label=el('span'),status=el('span'),canvas=el('canvas'),stats=el('span');
    const tag=name==='A'?t('Initial','初版'):name[0]==='B'?t('Rules only','仅规则'):t('+ training reports','加训练反馈');
    label.append(el('b',full(name)),el('small',tag),status);
    const reading=el('span'),drive=el('span');
    stats.append(reading,drive);
    card.append(label,canvas,stats);card.onclick=()=>choose(name);box.append(card);
    card.title=t('Inspect the controller for ','查看执行程序 ')+name;
    cards.set(name,{card,canvas,status,reading,drive});
  }
  function repaint(){
    if(cur)for(const lane of cur.lanes)draw(cards.get(lane.name).canvas,lane);
  }
  const observer=new ResizeObserver(repaint);
  observer.observe(box);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  return function paint(value){
    cur=value;
    if(!cards.has(value.focus)){
      box.replaceChildren();cards.clear();
      for(const lane of value.lanes)create(lane.name);
    }
    for(const lane of value.lanes){
      const {card,status,reading,drive}=cards.get(lane.name);
      const active=lane.name===value.focus;
      card.setAttribute('aria-pressed',String(active));
      card.dataset.solved=String(lane.status==='won');
      card.dataset.steps=String(lane.steps);
      status.textContent=(lane.status==='won'?'✓ ':lane.status==='lost'?'× ':'')+lane.steps;
      reading.textContent='h '+short(-tip(lane.state)[1],3);
      drive.textContent='τ '+(lane.answer===null?'—':turn(act(lane)));
      if(active)meter(lane);
    }
    repaint();
    const [a,b]=value.lanes;
    q('.rg-seed').textContent=(value.kind==='test'?t('Standard','标准'):t('Wider','压力'))+' · '+value.seed;
    q('.rg-seed').title='SHA-256 · '+value.fingerprint+(a.resetULP?' · 1 ULP':'');
    let msg=t('Tip height > 1 · 500 steps','末端高度 > 1 · 限 500 步');
    if(value.done){
      if(!b)msg=a.status==='won'?a.steps+t(' steps',' 步'):t('Limit reached','超时');
      else{
        const gain=b.score-a.score;
        msg=gain?full((gain>0?b:a).name)+t(' saves ',' 少用 ')+Math.abs(gain)+t(' steps',' 步'):t('Same cost','步数相同');
      }
    }
    q('.rg-result').textContent=msg;
  };
}
