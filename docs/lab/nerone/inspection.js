import {closeView} from './recheck.js';
import {project} from './projection.js';

const colors=['#fda064','#60dbcb'];
const number=(v,d=2)=>v.toFixed(d);

function plot(canvas,p,q,focus){
  const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  g.clearRect(0,0,w,h);
  if(!p)return;
  const {xy,regions}=p,{ends,offset}=q;
  // Rotate with the actual grip axis. All distances on both axes have
  // exactly the same scale. Only the presentation coordinates change.
  let x0=ends[0]-6,x1=ends[1]+6,y0=offset-12,y1=offset+12;
  if(!focus){
    x0=Math.min(0,x0);x1=Math.max(0,x1);y0=Math.min(0,y0);y1=Math.max(0,y1);
    for(let i=0;i<xy.length;i+=2){
      x0=Math.min(x0,xy[i]);x1=Math.max(x1,xy[i]);y0=Math.min(y0,xy[i+1]);y1=Math.max(y1,xy[i+1]);
    }
  }
  const k=Math.min((w-112)/(x1-x0),(h-80)/(y1-y0)),X=x=>w/2+k*(x-.5*(x0+x1)),Y=y=>h/2-k*(y-.5*(y0+y1));
  const line=(a,b,c,d)=>{g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()};
  g.fillStyle='#324039';g.fillRect(0,Y(offset+15),w,30*k);
  g.lineWidth=1;g.strokeStyle='#445048';
  for(let x=Math.floor(x0/10)-2;x<=x1/10+2;x++)line(X(10*x),0,X(10*x),h);
  for(let y=Math.floor(y0/10)-2;y<=y1/10+2;y++)line(0,Y(10*y),w,Y(10*y));
  for(let side=0;side<2;side++){
    g.strokeStyle=colors[side];g.lineWidth=2;
    g.setLineDash([7,4]);line(X(0),Y(0),X(ends[side]),Y(offset));g.setLineDash([]);
    g.fillStyle=colors[side]+'21';
    g.fillRect(X(ends[side]-3),Y(offset+10),6*k,20*k);
    g.strokeRect(X(ends[side]-3),Y(offset+10),6*k,20*k);
  }
  for(let i=0;i<regions.length;i++){
    const code=regions[i];
    if(focus&&code<2)continue;
    const r=code>=2?3.6:2;
    g.fillStyle=code===0?'#808c87a0':code===1?'#e3ebe5bd':code===3?colors[0]:code===5?colors[1]:'#fff';
    g.fillRect(X(xy[2*i])-r,Y(xy[2*i+1])-r,2*r,2*r);
  }
  g.font='600 23px system-ui';g.textAlign='center';g.textBaseline='middle';
  for(let side=0;side<2;side++){
    const x=X(ends[side])+(side?1:-1)*(k*3+26),y=Y(offset);
    g.fillStyle=colors[side];g.beginPath();g.arc(x,y,17,0,Math.PI*2);g.fill();
    g.fillStyle='#17211d';g.fillText(side?'B':'A',x,y);
  }
  g.strokeStyle='white';g.lineWidth=4;
  g.beginPath();g.arc(X(0),Y(0),9,0,Math.PI*2);g.stroke();
  g.strokeStyle='#14201b';g.lineWidth=2;
  g.beginPath();g.arc(X(0),Y(0),6,0,Math.PI*2);g.stroke();
  const scale=k>13?5:10;
  g.strokeStyle='#e9efe9';g.fillStyle='#e9efe9';g.lineWidth=3;
  line(20,h-23,20+k*scale,h-23);
  g.textAlign='left';g.font='21px system-ui';g.fillText(scale+' mm',32+k*scale,h-23);
}

export function inspection(bench,t,options,start,previous=false,name=x=>x){
  const {task,rule}=options,fresh=task.startsWith('fresh-'),alternate=rule===2;
  const wrap=document.createElement('section');
  wrap.className='one-inspection';
  wrap.setAttribute('aria-label',t('Grip scores and independent evaluation','夹取评分与独立判定'));
  const el=(parent,tag,text,cls)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text)n.textContent=text;
    parent.append(n);return n;
  };
  const chart=el(wrap,'button','','one-chart');
  chart.type='button';chart.setAttribute('aria-pressed','false');
  const canvas=el(chart,'canvas');canvas.width=690;canvas.height=356;
  const empty=el(chart,'span',t('Waiting for a depth group','等待深度分组'),'one-empty');
  const toggle=el(chart,'span',t('Zoom to contacts','放大接触点'),'one-focus');
  const data=el(wrap,'div','','one-data'),head=el(data,'div','','one-head');
  const title=el(head,'strong',t('Wrist points','腕部点云'));
  const actions=el(head,'div','','one-actions');
  if(task==='film'){
    const pair=el(actions,'button',t('Scissors','剪刀'));
    pair.type='button';pair.onclick=()=>start('handle-8');
  }
  if(previous){
    const url=new URL(location.pathname,location.origin);
    const lang=new URL(location.href).searchParams.get('lang');
    if(lang)url.searchParams.set('lang',lang);
    url.searchParams.set('task',task);url.hash='nero';
    const link=el(actions,'a',t('Same start · 14,098 B','同开局 · 14,098 B'));
    link.href=url.href;
    link.title=t('Run the earlier controller on this same start','在同一场景中运行旧控制器');
  }else{
    const pick=el(actions,'button',fresh?t('Try scissors','试试剪刀'):alternate?t('Try rule 13','试用规则 13'):t('Try rule 2','试用规则 2'));
    pick.type='button';pick.onclick=()=>start(fresh?'handle-8':task,fresh||alternate?13:2);
    pick.title=t('Restart the scene and compute a new trajectory','重新开始场景并计算新轨迹');
  }
  const table=el(data,'table');
  const tr=el(el(table,'thead'),'tr');
  for(const h of [t('Side','侧'),t('Points n','点数 n'),'r (mm)',alternate?t('Rule 13 cost','规则 13 代价'):'r² / (n+1)'])el(tr,'th',h);
  const body=el(table,'tbody'),cells=['A','B'].map((side,i)=>{
    const row=el(body,'tr');const name=el(row,'th',side);name.style.color=colors[i];
    return [el(row,'td','—'),el(row,'td','—'),el(row,'td','—')];
  });
  const result=el(data,'div','','one-answer');
  const locationData=el(data,'div','','one-geometry');
  const params=el(data,'div','','one-parameters');
  const desc=el(data,'p',t('The white ring marks the center weighted by height cubed. Each 6 × 20 mm box counts high points near a finger. Tap the plot to zoom.',
    '白圈是按高度三次方加权的中心。每个 6 × 20 毫米框统计指尖附近的高点。点击图像放大。'));
  if(alternate)desc.textContent=t('Only the point counts affect rule 2. Distances and rule 13 costs are included for comparison. Tap the plot to zoom.',
    '规则 2 只按点数排序。图中距离与规则 13 的代价供对照。点击图像放大。');
  const verdict=el(data,'div','','one-tool');
  const review=closeView(wrap,t,options,start);
  const end=el(wrap,'div','','one-verdict');
  end.hidden=true;
  bench.after(wrap);
  let cloud,p,q,token,focus=false,lastScore=false;
  chart.onclick=()=>{
    focus=!focus;
    chart.setAttribute('aria-pressed',String(focus));
    toggle.textContent=focus?t('Whole cloud','完整点云'):t('Zoom to contacts','放大接触点');
    plot(canvas,p,q,focus);
  };
  function finished(a){
    const s=a.score;
    end.replaceChildren();end.hidden=false;
    const view=el(end,'details');
    const summary=el(view,'summary');
    summary.textContent=t('Placement checks','放置判定')+' · '+s.first+'/'+s.total+t(' first',' 首次成功')+' · '+
      s.inside+'/'+s.total+t(' in bin',' 在箱内')+' · '+s.closures+t(s.closures===1?' closure':' closures',' 次闭爪');
    el(view,'p',t('Select a numbered object to recompute from reset and pause at its first registered attempt. The arm starts from the same scene.',
      '点选带编号的物体可从该开局重新计算，暂停在第一次登记对它的操作时。'));
    const scroll=el(view,'div','','one-scroll'),table=el(scroll,'table'),row=el(el(table,'thead'),'tr');
    for(const text of [t('Object','物体'),t('Grips','闭爪'),t('First','首次'),t('Delivered','送达'),t('In bin','箱内'),
      t('Margin mm','余量 mm'),t('Drift mm','漂移 mm')])el(row,'th',text);
    const body=el(table,'tbody');
    for(const o of s.objects){
      const r=el(body,'tr'),cell=el(r,'th'),index=a.attemptsByName.indexOf(o.name);
      if(index>=0){
        const seek=el(cell,'button','#'+(index+1)+' · '+name(o.name));
        seek.type='button';seek.title=t('Recompute through this attempt','重算并定位到这次尝试');
        seek.onclick=()=>start(task,rule,index+1);
      }else cell.textContent=name(o.name);
      el(r,'td',String(o.tries));
      for(const v of [o.first,o.delivered,o.inside])el(r,'td',v?t('Yes','是'):t('No','否'),v?'':'one-miss');
      el(r,'td',number(o.clearance_mm,3),o.inside?'':'one-miss');
      el(r,'td',number(o.drift_mm,3),o.stable?'':'one-miss');
    }
    el(view,'p',t('Support on both pads for ≥99% of the carry and on the final tick, gaps ≤5 ms, lift >75 mm, release over the opening. The final 0.5 s allows 0.5 mm of overlap and requires drift <4 mm.',
      '搬运时双指接触占比至少 99%，最后一步必须接触，断续不超 5 毫秒。抬升超过 75 毫米并在箱口上方释放。最后半秒允许 0.5 毫米接触余量，漂移须小于 4 毫米。'));
    const byGrip=el(view,'details','','one-attempts');
    el(byGrip,'summary',t('Support and release at every closure','每次闭爪的支撑与松手检查'));
    const tests=el(el(byGrip,'div','','one-scroll'),'table');
    const header=el(el(tests,'thead'),'tr');
    for(const label of [t('Attempt','尝试'),t('Close (s)','闭爪 (秒)'),t('Both pads','双指支撑'),
        t('Longest gap (ms)','最长中断 (毫秒)'),t('Lift (mm)','抬升 (毫米)'),t('Release (s)','松手 (秒)'),
        t('Over bin','箱口上方'),t('Delivered','送达')])el(header,'th',label);
    const grips=el(tests,'tbody');
    for(const [i,attempt] of s.attempts.entries()){
      const index=a.closureIds[i],line=el(grips,'tr');
      const link=el(el(line,'th'),'button','#'+index+' · '+name(attempt.name));
      link.type='button';link.title=t('Recompute through this attempt','重算并定位到这次尝试');
      link.onclick=()=>start(task,rule,index);
      const cell=(v,pass=true)=>el(line,'td',String(v),pass?'':'one-miss');
      cell(number(attempt.closure,3));
      cell(attempt.bilateral_samples+' / '+attempt.carry_samples,attempt.supported);
      cell(attempt.max_gap_ms,attempt.max_gap_ms<=5);
      cell(number(attempt.lift_mm),attempt.lift_mm>75);
      cell(attempt.release?number(attempt.release,3):'—',attempt.release!=null);
      cell(!attempt.release?'—':attempt.over_opening?t('Yes','是'):t('No','否'),attempt.release&&attempt.over_opening);
      cell(attempt.success?t('Yes','是'):t('No','否'),attempt.success);
    }
    el(view,'p',s.two_pad_samples+' / '+s.all_samples+t(' bilateral carry samples',' 个双指搬运采样点')+
      ' · '+s.replans+t(' replans',' 次重规划')+' · '+s.sweeps+t(' sweeps',' 次推开')+' · '+Math.round(s.seconds*1000)+t(' physics steps',' 个物理步'));
  }
  function paint(a,reset){
    review(a,reset);
    if(reset){
      locationData.textContent='';token=cloud=p=q=null;lastScore=false;end.hidden=true;end.replaceChildren();
      params.textContent=t('Seed ','种子 ')+a.seed+t(' · depth σ ',' · 深度噪声 σ ')+number(a.sigma*1000,3)+' mm · 1 kHz';
    }
    if(a.cloud)cloud=a.cloud;
    if(a.score&&!lastScore){finished(a);lastScore=true}
    if(a.tool){
      const b=a.tool;
      verdict.textContent=t('Blade contact ','刃部接触 ')+b.blade_steps+' ms · '+t('Any tool contact ','工具受力 ')+b.touches+' ms';
      verdict.classList.toggle('one-miss',b.blade_steps>0);
    }
    if(!a.offer){
      chart.disabled=true;empty.hidden=false;toggle.hidden=true;
      if(reset){
        plot(canvas,null);title.textContent=t('Wrist points','腕部点云');
        for(const row of cells)for(const c of row){c.textContent='—';c.classList.remove('one-bind')}
      }
      result.textContent=alternate?t('Rule 2 · maximize the weaker count','规则 2 · 最大化较小点数'):
        t('Rule 13 · minimize the larger cost','规则 13 · 最小化较大代价');
      return;
    }
    const key=[a.reviewing,a.offer.scan,a.offer.index,...a.offer.xy].join('/');
    if(token===key&&!a.cloud)return;
    token=key;q=a.offer;
    if(!cloud)return;
    chart.disabled=false;empty.hidden=true;toggle.hidden=false;
    p=project(cloud,q);
    const cost=q.r.map((v,j)=>v*v/(q.n[j]+1));
    title.textContent=(a.reviewing?t('Last scan ','上次扫描 '):t('Scan ','扫描 '))+q.scan+' · '+number(q.step/1000,2)+' s · #'+(q.index+1)+' / '+q.candidates;
    const governing=alternate?Math.min(...q.n):Math.max(...cost);
    for(const i of [0,1]){
      const [n,r,k]=cells[i];
      n.textContent=String(q.n[i]);r.textContent=number(q.r[i]);k.textContent=number(cost[i]);
      k.classList.toggle('one-bind',!alternate&&cost[i]===governing);
      n.classList.toggle('one-bind',alternate&&q.n[i]===governing);
    }
    result.textContent=alternate?t('Rule 2 · minimum count ','规则 2 · 较小点数 ')+governing:
      t('Rule 13 · cost ','规则 13 · 代价 ')+number(q.cost)+' · s = '+number(-q.cost);
    locationData.textContent=t('Grip xy ','夹取点 xy ')+'('+q.xy.map(x=>number(1000*x)).join(', ')+') mm'+
      t(' · gap ',' · 开口 ')+number(q.gap*1000)+' mm';
    plot(canvas,p,q,focus);
  }
  return {paint};
}
