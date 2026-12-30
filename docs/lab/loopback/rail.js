import {arrow,beam,box,clamp,dashed,disk,frame,grain,line,linear,mint,orange,path,peer,sample,text,withPose} from './draw.js';

function layout(w,h){
  const k=clamp(Math.min(w/500,h/288),.61,1.36);
  const half=(w-99*k)/2;
  return {k,main:h*.465,alt:h*.846,at:x=>w/2+x*half/3};
}

function screw(g,x,y){
  disk(g,x,y,3,3,'#1b2730','#81929f');
  line(g,x-1,y+1,x+1,y-1,'#c2c9c5',.8);
}

function stop(g,x,y,s,k){
  withPose(g,x,y,0,k,()=>{
    g.scale(s,1);
    path(g,[[-2,-21],[8,-21],[18,0],[-3,0]],linear(g,-1,-19,16,0,'#7d858b','#373b43'), '#181f27',1.3);
    for(let i=0;i<3;i++)line(g,0,-14+i*5,5,-18+i*5,'#e7b861',2.2);
    box(g,-6,-19,4,18,1,'#222c37','#667887');
    line(g,-5,-22,7,-22,'#eab766',1);
    screw(g,10,-5);
  });
}

function bench(g,w,y,k){
  box(g,0,y,w,12*k,1,linear(g,0,y,0,y+13*k,
    '#d8dce0','#7b939c','#304050','#1d2932'),'#152531');
  line(g,0,y+2*k,w,y+2*k,'#c8d3cc',1.2);
  line(g,0,y+6*k,w,y+6*k,'#24363d',1.2);
  for(let i=0;i<15;i++){
    const x=w*(i+.5)/15;
    disk(g,x,y+9*k,1.2,1.2,'#0f202d');
    disk(g,x+.5,y+9*k+.6,.5,.5,'#bbd4d7');
  }
  for(const s of [-1,1])stop(g,s<0?16*k:w-16*k,y,s,k);
  box(g,w*.5-6*k,y,12*k,12*k,1,'#8ce6c8');
}

export function trackBackground(g,w,h){
  const {main,alt,k,at}=layout(w,h);
  g.fillStyle=linear(g,0,0,0,h,'#112937','#344d5b','#213747','#1c2b33');
  g.fillRect(0,0,w,h);
  for(let i=0;i<6;i++){
    const x=(i-1)*w/4;
    box(g,x+2,0,w/4-4,h*.95,3,linear(g,x,0,x+w/4,0,'#1f344041','#0a19214a'),'#182d38');
    for(let j=0;j<3;j++)screw(g,x+9,10+h*j*.43);
    for(let j=0;j<6;j++){
      const u=x+w/8-14,v=h*.236+j*4;
      box(g,u,v,28,1.75,1,'#1a2f3b');
    }
  }
  for(let i=0;i<140;i++){
    const x=w*grain(i),y=h*grain(i+188);
    line(g,x,y,x+grain(i)*4,y,'#dcedf115',.55);
  }
  const barY=main+(alt-main)*.32;
  box(g,13,barY-12,w-26,24,4,'#192a35','#415364');
  for(let i=-30;i<=30;i++){
    const x=at(i/10);
    const n=i%10===0;
    line(g,x,barY-10,x,barY-(n?2:6),n?'#94aba8':'#5d7884');
    if(n)text(g,String(i/10),x,barY+5,i?'#a8c1c9':mint,'center',10.5);
  }
  bench(g,w,main,k);bench(g,w,alt,k);
  for(const y of [main,alt]){
    dashed(g,[4,3],()=>line(g,w/2,y-52*k,w/2,y-1,mint+'cc'));
    frame(g,w/2,y-20*k,21*k,38*k,mint+'99');
  }
}

function trolley(g,x,y,k,ghost,u){
  const border=ghost?peer:'#132334';
  const metal=ghost?'#306070de':linear(g,x-22,y,x+23,y,'#fae7d3','#9aabb9');
  withPose(g,x,y,0,k,()=>{
    if(ghost)g.globalAlpha=.91;
    for(const i of [-1,1]){
      disk(g,i*16,-6,6.7,6.7,'#15202a',border,1.1);
      disk(g,i*16,-6,4.8,4.8,ghost?'#326376':'#788999',ghost?peer:'#cbd8d7');
      disk(g,i*16,-6,1.8,1.8,border);
    }
    box(g,-26,-16,52,7,2,metal,border);
    box(g,-23,-30,46,16,3,ghost?'#37607a':linear(g,0,-31,0,-16,'#fed080','#f18939','#bc5228'),border);
    path(g,[[-17,-30],[-11,-39],[13,-39],[18,-30]],metal,border,1.4);
    if(!ghost){
      path(g,[[-10,-31],[-7,-37],[8,-37],[12,-31]],linear(g,-9,-38,11,-31,'#95d8dd','#193549'),border);
      for(let i=0;i<5;i++)line(g,-12+i*4,-26,-11+i*4,-20,'#9f4225',1.8);
      box(g,9,-26,9,6,1,'#26343d');
      line(g,11,-23,16,-23,mint,1.6);
      line(g,-20,-13,20,-13,'#637282');
    }
    path(g,[[-3,-10],[0,-4],[3,-10]],ghost?peer:'#ffb97c');
    for(const i of [-1,1]){
      box(g,i*23-1.7,-24,3.4,6,1,ghost?border:'#2e3a43');
      if(!ghost&&Math.sign(u)===i)beam(g,i*24,-21,12,orange);
    }
  });
  if(u!=null)arrow(g,x,y-44*k,Math.sign(u)*Math.min(Math.abs(u)*64*k,
    (u>0?g.canvas.clientWidth-x:x)-6),0,ghost?peer:orange,2.3);
}

export function track(g,w,h,task,t){
  const {main,alt,k,at}=layout(w,h),{state:a,other:b}=task.event;
  trolley(g,at(a.x_pos),main,k,false,a.u_act);
  trolley(g,at(b.x_pos),alt,k,true,b.u_act);
  sample(g,task.observation,([x])=>[at(x),main-19*k]);
}
