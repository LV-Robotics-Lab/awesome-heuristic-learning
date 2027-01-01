// Only the lander state, trajectory, command and pad bounds come from Python.
// Terrain and vehicle details are scenery. NumPy tests contact at one point.
function draw(ctx,w,h,frame){
  const {state:[x,y,,,angle],action,step,path}=frame;
  function ellipse(cx,cy,rx,ry,c){
    ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
  }
  function shape(points,fill,line,width=1){
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke()}
  }
  const edge='#08181f',ink='#293e48';
  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#06101f');sky.addColorStop(.63,'#102941');sky.addColorStop(1,'#4b6371');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  let seed=1432;
  const rng=()=>((seed=Math.imul(48271,seed)>>>0)/4294967296);
  for(let i=0;i<w*.36;i++)ellipse(rng()*w,rng()*h*.79,rng()*.85+.15,rng()*.6+.3,i%3?'#bed5e68c':'#e3ebfbdb');
  const cx=w*.79,cy=h*.31,r=Math.min(w,h)*.098;
  const globe=ctx.createRadialGradient(cx-r*.42,cy-r*.45,1,cx,cy,r);
  globe.addColorStop(0,'#eff8f6');globe.addColorStop(.8,'#3f8aa9');globe.addColorStop(1,'#91c7d5');
  ctx.save();ctx.translate(cx,cy);ctx.rotate(-.31);
  ctx.shadowColor='#83c2fe61';ctx.shadowBlur=14;ellipse(0,0,r,r,globe);ctx.shadowBlur=0;
  ctx.clip();
  for(let i=0;i<17;i++)ellipse((rng()-.55)*r*1.8,(rng()-.5)*r*1.8,r*rng()*.65,r*(rng()*.1+.02),'#eaf7ff74');
  ellipse(r*.47,r*.53,r*1.1,r*1.12,'#0a192ded');ctx.restore();
  // Fixed aspect keeps horizontal and vertical world units equal.
  const ground=h-33;
  const scale=Math.min((ground-65)/1.53,(w-44)/(2*Math.max(.91,...path.map(p=>Math.abs(p[0])+.24))));
  const px=v=>w/2+v*scale,py=v=>ground-v*scale;
  for(let layer=0;layer<3;layer++){
    const vertices=[[-1,h+1]];
    for(let i=0;i<w+25;i+=17){
      const d=i/w,near=1-Math.exp(-((d-.5)**2)*52);
      vertices.push([i-1,ground+(layer-1)*10-near*(25+61*rng())*(1-layer*.31)]);
    }
    vertices.push([w+1,h+1]);
    shape(vertices,['#617485','#495e6e','#344654'][layer],['#b6c5cb','#74889a','#556878'][layer],.7);
  }
  const rock=ctx.createLinearGradient(0,ground-12,0,h);
  rock.addColorStop(0,'#76838d');rock.addColorStop(1,'#334450');
  shape([[-1,h],[-1,ground-10],[w*.21,ground-3],[w*.47,ground],[w*.9,ground-4],[w+1,ground-6],[w+1,h]],rock);
  for(let i=0;i<53;i++){
    const a=rng()*w,b=ground+3+rng()*32,d=rng()*6+1;
    ellipse(a,b,d,d*.24,'#afbac344');ellipse(a,b-.85,d,d*.23,'#172a3885');
  }
  const left=px(-.6),right=px(.6),band=right-left;
  ctx.fillStyle='#152227';ctx.fillRect(left,ground,band,8);
  ctx.fillStyle='#a7f0d3';ctx.fillRect(left,ground,band,2);
  for(let i=0;i<10;i+=2){
    const z=left+band*i/10;
    shape([[z+2,ground+2],[z+band/10+2,ground+2],[z+band/10,ground+6],[z,ground+6]],'#e5bd83');
  }
  for(const xx of [left,right]){
    shape([[xx,ground],[xx,ground-16]],null,'#d0dadd',1.5);
    ellipse(xx,ground-16,3,3,'#ffa76c');
  }
  ctx.textAlign='center';ctx.fillStyle='#e4fbef';ctx.font='11px ui-monospace, monospace';ctx.fillText('|x| < 0.6',w/2,h-8);
  const X=px(x),Y=py(y);
  if(path.length>1){
    ctx.setLineDash([2,4]);shape(path.map(([a,b])=>[px(a),py(b)]),null,'#b4eadf',1.3);ctx.setLineDash([]);
  }
  ctx.strokeStyle='#b3d8d550';ctx.setLineDash([4,4]);
  shape([[X,Y],[X,ground]],null,'#adcfd380');ctx.setLineDash([]);
  const size=Math.max(.62,Math.min(1.13,scale/116));
  const shadow=Math.max(.08,1-Math.abs(y)*.62);
  ellipse(X,ground+1,18*size*(.45+shadow),2.5,'rgba(9,17,20,'+(.19+.4*shadow)+')');
  ctx.save();ctx.translate(X,Y);
  ctx.scale(size,size);ctx.translate(0,-18);ctx.rotate(angle);
  ctx.lineCap='round';ctx.lineJoin='round';
  function plume(dx,dy,a,t){
    ctx.save();ctx.translate(dx,dy);ctx.rotate(a);
    const len=(step%3)*2+t;
    shape([[-5,0],[-3,len*.55],[.5,len],[4,len*.47],[5,0]],'#ff7628d9');
    shape([[-2.8,0],[.3,len*.73],[3,0]],'#ffefab');
    ctx.restore();
  }
  if(!frame.done&&action===2)plume(0,11,0,15);
  for(const dir of [-1,1]){
    ctx.save();ctx.scale(dir,1);
    shape([[7,4],[18,18],[8,11]],null,edge,4.1);
    shape([[7,4],[18,18],[8,11]],null,'#dae0d8',2);
    shape([[14,18],[23,18]],null,'#0c1c26',4);
    shape([[14,17],[23,17]],null,'#fa9c56',1.3);
    shape([[11,1],[19,1],[19,-4],[11,-4]],'#9aa9ae',edge);
    if(!frame.done&&action===(dir===-1?1:3))plume(19,-2,-Math.PI/2,9);
    ctx.restore();
  }
  shape([[-4,5],[-7,12],[7,12],[4,5]],'#4a5964',edge,1.7);
  shape([[-9,-11],[-6,-17],[5,-17],[11,-10],[13,1],[-13,1]],'#ecede3',edge,1.5);
  shape([[6,-16],[11,-10],[13,1],[6,1]],'#abb8c3');
  shape([[-11,-7],[-5,-12],[4,-12],[7,-7],[4,-3],[-7,-3]],'#15384a',ink,1.4);
  shape([[-9,-7],[-4,-10],[1,-10]],null,'#97e2f6',1.6);
  shape([[-13,-1],[-15,7],[15,7],[13,-1]],'#ed9d4c',edge,1.4);
  shape([[-5,0],[5,0],[4,7],[-4,7]],'#f6d79c',ink);
  shape([[-6,-16],[-9,-23]],null,'#cedddc',1);
  ellipse(-9,-23,1.6,1.6,'#ff8153');
  ctx.restore();
}

export function scene(q,signal,t,names){
  const canvas=q('canvas'),ctx=canvas.getContext('2d');
  const stats=q('.luo-stats'),bids=q('.luo-bids'),badge=q('.luo-verdict'),status=q('.luo-choice');
  const clock=q('.luo-clock'),total=q('.luo-score');
  let frame;
  function paint(){
    if(!frame||signal.aborted)return;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    draw(ctx,w,h,frame);
  }
  const resize=new ResizeObserver(paint);
  resize.observe(canvas);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return next=>{
    frame=next;paint();
    const [x,y,vx,vy,a,,,both]=frame.state;
    [y,vx,vy,a].forEach((value,index)=>{
      stats.children[index].querySelector('b').textContent=value.toFixed(3)+(index===3?' rad':'');
    });
    const highest=Math.max(.001,...frame.scores);
    for(let i=0;i<4;i++){
      const cell=bids.children[i],s=frame.scores[i];
      cell.dataset.chosen=String(i===frame.proposal);
      cell.querySelector('b').textContent=s==null?'—':s.toFixed(3);
      cell.style.setProperty('--value',s==null?'0%':100*s/highest+'%');
    }
    clock.textContent='x '+x.toFixed(3)+'  ·  '+(frame.step*.05).toFixed(2)+' s';
    total.textContent=frame.score.toFixed(2);
    const command=frame.proposal===null?t('Scoring jets','计算推进得分'):names[frame.proposal];
    status.textContent=frame.done?(both?t('Both feet','双脚触地'):t('No flags','无触地标记'))+' · '+frame.step+t(' steps',' 步'):
      (frame.committed?t('Applied','已执行'):t('Next','待执行'))+'  '+command;
    badge.hidden=!frame.done;
    badge.dataset.ok=status.dataset.ok=String(!frame.done||frame.success);
    if(frame.done)badge.textContent=frame.success?t('Landed','着陆成功'):both?t('Too fast','超速'):
      y===0?t('Hard landing','着陆失败'):frame.step===300?t('Time limit','超时'):t('Out of bounds','越界');
  };
}
