import {at} from './traffic.js';
const orange='#ff5725',gold='#ffbd43',ink='#152b3b';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

function base(scene,scale){
  const map=document.createElement('canvas'),{w,h,rows}=scene;
  map.width=w*scale;map.height=h*scale;
  const g=map.getContext('2d');
  g.fillStyle='#d7e1df';g.fillRect(0,0,map.width,map.height);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(!'.GS'.includes(rows[y][x])){
    g.fillStyle='#718991';g.fillRect(x*scale,y*scale,scale,scale);
  }
  return map;
}
function rack(g,x,y,s){
  g.save();g.translate(x*s,y*s);g.scale(s,s);
  g.fillStyle='#435967';g.fillRect(.01,.07,.98,.93);
  g.fillStyle='#233e50';g.fillRect(.01,.03,.98,.9);
  const box=['#668491','#8caaa9','#63818c','#799198','#92a6a5'][(x*13+y*7)%5];
  g.fillStyle=box;g.fillRect(.08,.08,.84,.74);
  g.fillStyle='#c3d2cd';g.fillRect(.08,.07,.84,.055);
  g.fillStyle='#0002';g.fillRect(.08,.74,.84,.085);
  g.fillStyle='#fff4';g.fillRect(.435,.115,.13,.625);
  g.fillStyle='#d0d9d8';g.fillRect(.16,.23,.19,.13);
  g.fillStyle='#ffc56b';g.fillRect(.015,.78,.065,.12);g.fillRect(.92,.78,.065,.12);
  g.restore();
}
function robot(g,x,y,s,angle,color,ring,arrived){
  g.save();g.translate(x,y);g.scale(s,s);g.rotate(angle);
  function rect(x,y,w,h,r,c){g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
  if(ring){
    g.beginPath();g.arc(0,0,.555,0,Math.PI*2);
    g.lineWidth=.074;g.strokeStyle=color;g.stroke();
  }
  rect(-.41,-.39,.86,.85,.2,'#06152d40');
  for(const y of [-.415,.27])rect(-.26,y,.52,.145,.045,ink);
  rect(-.41,-.37,.82,.74,.18,ink);
  rect(-.375,-.33,.746,.66,.15,color);
  rect(.12,-.26,.19,.52,.095,'#193448');
  for(const y of [-.17,.09])rect(.18,y,.075,.08,.03,'#edfffc');
  rect(-.288,-.21,.34,.42,.07,arrived?'#26836a':'#ffffffcd');
  if(arrived){
    g.strokeStyle='white';g.lineWidth=.047;g.beginPath();g.moveTo(-.216,0);g.lineTo(-.141,.09);g.lineTo(-.029,-.1);g.stroke();
  }else{
    g.fillStyle=ring?ink:'#56808d';g.beginPath();g.arc(-.12,0,.087,0,Math.PI*2);g.fill();
  }
  g.restore();
}

export function warehouse(canvas,onPick,signal){
  const g=canvas.getContext('2d'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previous,current,art,points=[],frame=0;
  function paint(progress=1){
    if(!current)return;
    const {scene,overview,event,plan,focus,conflict,planning,route,rank}=current;
    const {w,h,n,rows,pairs}=scene,W=canvas.clientWidth,H=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio);
    if(!W||!H)return;
    if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){
      canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
    }
    g.setTransform(dpr,0,0,dpr,0,0);
    g.fillStyle='#becfcd';g.fillRect(0,0,W,H);
    const xy=k=>[k%w+.5,Math.floor(k/w)+.5],tick=event?.t??0;
    const place=i=>{
      if(planning)return [...xy(pairs[i][0]),0];
      const p=plan.paths[i],v=at(p,tick),u=at(p,Math.max(0,tick-1)),[x,y]=xy(v),[a,b]=xy(u);
      const [nx,ny]=xy(at(p,tick+1));
      return [a+(x-a)*progress,b+(y-b)*progress,v===u?Math.atan2(ny-y,nx-x):Math.atan2(y-b,x-a)];
    };
    const full=planning||overview,s=full?Math.min((W-12)/w,(H-12)/h):Math.max(19,Math.min(W/15,H/9));
    const [cx,cy]=place(focus);
    const center=(v,z,d)=>z*s<=d?(d-z*s)/2:clamp(d/2-v*s,d-z*s,0);
    const ox=center(cx,w,W),oy=center(cy,h,H);
    g.save();g.translate(ox,oy);
    if(full)g.drawImage(art,0,0,w*s,h*s);
    else{
      const left=Math.max(0,Math.floor(-ox/s)),right=Math.min(w,Math.ceil((W-ox)/s));
      const top=Math.max(0,Math.floor(-oy/s)),bottom=Math.min(h,Math.ceil((H-oy)/s));
      g.fillStyle='#e3ebe8';g.fillRect(0,0,w*s,h*s);
      for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
        if(!'.GS'.includes(rows[y][x]))rack(g,x,y,s);
        else{
          g.fillStyle=(x+y)%2?'#d8e4e1':'#dde8e5';g.fillRect(x*s+.3,y*s+.3,s-.6,s-.6);
          g.fillStyle='#708d9552';g.fillRect((x+.5)*s-1,(y+.5)*s-1,2,2);
        }
      }
    }
    function line(p,start,end,color,width){
      if(!p?.length)return;
      g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';
      g.beginPath();
      for(let j=start;j<Math.min(end,p.length);j++){const [x,y]=xy(p[j]);g.lineTo(x*s,y*s)}
      g.stroke();
    }
    if(planning&&rank>=0){
      const pass=plan.passes[event.attempt-1];
      for(let k=Math.max(0,rank-18);k<rank;k++)line(pass.jobs[k].route,0,Infinity,'#00838555',1.8);
    }
    if(!full){
      for(let i=0;i<n;i++)if(i!==focus&&tick<plan.paths[i].length){
        line(plan.paths[i],tick,tick+5,'#008f9d82',1.7);
      }
    }
    const [tx,ty]=xy(pairs[focus][1]);
    if(route){
      line(route,Math.max(0,tick-16),tick+1,'#eb61268a',full?1.5:2.4);
      g.setLineDash(full?[]:[s*.23,s*.17]);
      line(route,tick,Infinity,orange,full?2.2:Math.max(3,.115*s));
      g.setLineDash([]);
    }
    const r=Math.max(3.8,s*.42);
    g.strokeStyle=orange;g.lineWidth=2;g.beginPath();g.arc(tx*s,ty*s,r,0,7);g.stroke();
    g.fillStyle=orange;g.beginPath();g.arc(tx*s,ty*s,r*.53,0,7);g.fill();
    points=[];
    for(let j=0;j<n;j++){
      const i=(j+focus+1)%n,[x,y,theta]=place(i);
      if(x*s+ox<-s||y*s+oy<-s||x*s+ox>W+s||y*s+oy>H+s)continue;
      const chosen=i===focus,other=i===conflict?.other,parked=!planning&&tick>=plan.paths[i].length-1;
      const color=chosen?orange:other?gold:parked?'#66a795':'#1492a5';
      points.push({i,x:x*s+ox,y:y*s+oy,r:Math.max(10,s*.6)});
      if(s<14){
        g.beginPath();g.fillStyle=color;g.strokeStyle=chosen?'white':'#164354c9';g.lineWidth=chosen?1.5:.65;
        g.arc(x*s,y*s,chosen?Math.max(4,s*.52):Math.max(1.35,s*.37),0,7);g.fill();g.stroke();
      }else robot(g,x*s,y*s,s,theta,color,chosen||other,parked);
    }
    g.restore();
    if(!full&&w>100){
      const width=Math.min(126,.25*W),height=h/w*width,p=width/w;
      g.save();g.translate(10,H-height-10);
      g.fillStyle=ink;g.fillRect(-3,-3,width+6,height+6);
      g.drawImage(art,0,0,width,height);
      g.strokeStyle='#e54013';g.lineWidth=1.7;
      g.strokeRect(-ox/s*p,-oy/s*p,W/s*p,H/s*p);
      g.restore();
    }
  }
  const observer=new ResizeObserver(()=>paint());
  observer.observe(canvas);
  signal.addEventListener('abort',()=>{cancelAnimationFrame(frame);observer.disconnect()},{once:true});
  canvas.addEventListener('click',e=>{
    const box=canvas.getBoundingClientRect();
    const hit=points.map(r=>({...r,d:Math.hypot(e.clientX-box.left-r.x,e.clientY-box.top-r.y)}))
      .filter(r=>r.d<=r.r).sort((a,b)=>a.d-b.d)[0];
    if(hit)onPick(hit.i);
  },{signal});
  return state=>{
    cancelAnimationFrame(frame);
    previous=current;current=state;
    if(state.scene!==previous?.scene)art=base(state.scene,3);
    if(!reduced&&state.ms>24&&state.focus===previous?.focus&&previous?.event?.t===state.event?.t-1){
      const start=performance.now();
      const slide=()=>{const f=Math.min(1,(performance.now()-start)/state.ms);paint(f);if(f<1)frame=requestAnimationFrame(slide)};
      slide();
    }else paint();
  };
}
