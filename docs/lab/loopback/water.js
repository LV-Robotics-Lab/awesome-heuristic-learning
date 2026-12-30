import {arrow,beam,box,clamp,dashed,disk,frame,grain,jet,light,line,linear,mint,orange,path,peer,sample,text,trail,withPose} from './draw.js';

function water(g,w,h,deep){
  g.fillStyle=linear(g,0,0,0,h,...(deep?
    ['#0d3444','#1b6374','#145263','#0c394f','#091d32']:
    ['#0c3545','#176672','#185662','#143e51','#0e293e']));
  g.fillRect(0,0,w,h);
  if(deep){
    for(let i=0;i<12;i++){
      const x=grain(i)*w*1.4;
      path(g,[[x,0],[x+grain(i+15)*64,0],[x-w*.25,h],[x-w*.51,h]],
        linear(g,0,0,0,h,'#caffff0c','#b6ecff02'));
    }
  }
  for(let i=1;i<210;i++){
    const x=grain(i+34)*w,y=grain(i+59)*h;
    if(deep){
      const r=.4+grain(i+13)*.8;
      disk(g,x,y,r,r,'#d8fff827');
    }else{
      const a=grain(i+4)*17+5;
      path(g,[[x-a,y],[x-a*.5,y+3,x,y],[x+a*.5,y-2,x+a,y+1]],null,i%3?'#93e8ef20':'#021a2d21');
    }
  }
}

function channelLayout(w,h,opts){
  const broad=opts.controller==='candidate'&&['round','noise','sticky','ood'].includes(opts.stress);
  const cy=h*.5+10,scale=(h-70)/(broad?3.42:1.80);
  return {cy,scale,project:y=>cy-y*scale,k:clamp(Math.min(w/509,h/284),.58,1.40)};
}

export function channelBackground(g,w,h,opts){
  water(g,w,h,true);
  const {cy,project}=channelLayout(w,h,opts);
  for(const s of [-1,1]){
    const edge=project(.55*s);
    g.fillStyle=linear(g,0,edge,0,edge-h*s*.17,'#ff8b5150','#d44c2714');
    g.fillRect(0,edge,w,-s*h);
    dashed(g,[9,5],()=>line(g,0,edge,w,edge,'#ffb97da1',1.5));
    for(let i=0;i<8;i++){
      const u=(i+.5)*w/8;
      path(g,[[u-4,edge-6*s],[u,edge-3*s],[u+4,edge-6*s]],null,'#ffd7b57e');
    }
    box(g,6,edge-8,45,16,3,'#182837e0');
    text(g,s>0?'+0.55':'−0.55',28,edge+1,'#ffd0a0','center',10);
  }
  dashed(g,[3,4],()=>line(g,0,cy,w,cy,'#c3fdea99',1.2));
  text(g,'0',16,cy-9,mint,'left',11);
  for(let i=0;i<15;i++){
    const u=w*i/14,rad=8+grain(i+6)*24;
    disk(g,u,h+rad*.83,rad*1.52,rad,'#091d30','#254253',1.2);
  }
  for(let i=0;i<10;i++){
    const u=i%2?w-i*3:i*6;
    path(g,[[u,h],[u+9,h-10,u-2,h-17],[u-6,h-20,u+2,h-29]],null,'#0b293885',2);
  }
}

function sub(g,x,y,k,s,ghost){
  const outline=ghost?peer:'#192c39',shell=[[28,1],[28,-14,8,-13],[-5,-13],[-15,-13,-26,-6],[-33,-4],[-33,6],[-21,8],[-13,13,6,13],[28,13,28,1]];
  const trim=ghost?'#27697c9e':linear(g,0,-12,0,12,'#ffe2a3','#ffa736','#ef7d2c','#a6462f');
  withPose(g,x,y,0,k,()=>{
    if(ghost)g.globalAlpha=.91;
    const f=(s.thrust??0)/.095;
    if(f!==0){
      const dir=Math.sign(f);
      for(let i=0;i<9;i++){
        const u=grain(i+1)*(i+6)-(i+6)*.5,v=dir*(14+i*2.85),r=1+grain(i)*1.6;
        disk(g,u,v,r,r,'#e2f8ff1c','#d8faff9c',.8);
      }
      path(g,[[-5,9*dir],[5,9*dir],[12,32*dir],[-12,32*dir]],
        linear(g,0,dir*8,0,dir*33,'#e4ffffaf','#c2f5ff00'));
    }
    path(g,[[-32,-3],[-35,-12],[-27,-11],[-22,-4],[-22,9],[-32,12]],trim,outline,1.3);
    box(g,-39,-2,9,4,1,ghost?trim:'#637a87',outline);
    disk(g,-38,0,2.5,7.8,ghost?trim:'#836348',outline,1.2);
    path(g,[[-13,-8],[-12,-19],[-2,-20],[1,-10]],trim,outline,1.3);
    path(g,[[-7,-19],[-7,-24],[-3,-24]],null,outline,3.5);
    path(g,[[-7,-19],[-7,-24],[-3,-24]],null,ghost?peer:'#c3d4d8',1.4);
    box(g,-5,-25.5,5,3,.8,ghost?trim:'#77909e',outline);
    path(g,shell,trim,outline,1.45);
    if(!ghost){
      path(g,[[-31,3],[24,5],[20,11,7,12],[-11,14,-20,8],[-31,6]],'#ae532c81');
      line(g,-14,-10,12,-10,'#ffedbaba',1.7);
      box(g,-12,-18,9,3,.8,'#26424c');
      for(const px of [-23,-16,-9,-2,5,12,19])disk(g,px,7,1,1,'#6a483e');
      box(g,-9,4,13,4,1.5,'#ad4826','#60362e');
    }
    for(const [u,r] of [[13,7.5],[-1,3.6],[-11,3.6]]){
      disk(g,u,-2,r,r,ghost?trim:'#526876',outline,1);
      disk(g,u,-2,r*.70,r*.70,ghost?null:linear(g,u,-10,u,3,'#dbfdff','#54bcd1','#143e52'),ghost?peer:'#9cbbc4',.8);
    }
    if(!ghost){disk(g,27,-1,1.9,1.9,'#e2fff4');beam(g,29,-1,12,'#f1fff777')}
  });
}

export function channel(g,w,h,task,t){
  const {cy,scale,project,k}=channelLayout(w,h,task.options);
  const {state:a,other:b}=task.event;
  sub(g,w*.71,project(b.y_pos),k,b,true);
  sub(g,w*.314,project(a.y_pos),k,a,false);
  sample(g,task.observation,([,y])=>[w*.314,project(y)]);
  if(a.drift!=null){
    const dy=-a.drift*Math.min(1500,scale*10);
    arrow(g,w*.508,cy,0,dy,'#e0ffffb2',1.8);
  }
  if(a.px!=null&&w>=356){
    const pos=h-17;
    box(g,w/2-44,pos-9,88,18,4,'#091d3166');
    text(g,t('Edge ','边缘 ')+a.px+' px',w/2,pos+1,a.px===161?orange:light,'center',11);
  }
}

function chart(w,h,opts){
  const ood=opts.stress==='ood';
  const s=Math.min((w-62)/(ood?2.48:2.04),(h-70)/(opts.controller==='candidate'?1.54:1.10));
  const x=w/2+(ood?.235:0)*s,y=h/2+12;
  return {s,x,y,project:([u,v])=>[x+s*u,y-s*v],k:clamp(Math.min(w/500,h/301),.66,1.34)};
}

function buoy(g,x,y,s){
  const v=clamp(s/145,.62,1.3);
  withPose(g,x,y,0,v,()=>{
    disk(g,0,1,12,12,'#032c43a1');
    disk(g,0,0,10,10,'#fca56c','#273f4e',1.5);
    for(let i=0;i<6;i++)withPose(g,0,0,i*Math.PI/3,1,()=>{
      path(g,[[0,0],[9.8,-2.4],[9.8,2.4]],'#ede6ce');
    });
    disk(g,0,0,6,6,'#374452');
    beam(g,0,0,16,'#ff744f');
    disk(g,0,0,3.5,3.5,'#ffb785','#ffead4');
  });
}

export function bayBackground(g,w,h,options){
  water(g,w,h,false);
  const {s,x,y,project,k}=chart(w,h,options);
  const r=.36*s,[target]=project([.78,0]);
  for(const side of [-1,1]){
    withPose(g,side<0?0:w,0,0,1,()=>{
      g.scale(-side,1);
      g.fillStyle=linear(g,0,0,14,0,'#04192e9e','#0e415824');g.fillRect(0,0,14,h);
      for(let j=-2;j<=h;j+=34)box(g,-1,j,7,33,1,'#53697a','#112e41');
      for(let j=-2;j<h;j+=8)line(g,2,j,5,j,'#d5e5e564');
    });
  }
  disk(g,x,y,r,r,'#e66f4c39','#ff92669d',1.3);
  dashed(g,[7,5],()=>disk(g,x,y,r,r,null,'#ffb284',1.5));
  g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();
  for(let i=-r*2;i<=r*2;i+=9)line(g,x+i-r,y+r,x+i+r,y-r,'#ffa5722e');
  g.restore();
  for(let i=0;i<4;i++){
    const dir=i*Math.PI*.5,px=x+r*Math.cos(dir),py=y+r*Math.sin(dir);
    disk(g,px,py,3.5*k,3.5*k,'#d45e33','#fff3df',1);
  }
  buoy(g,x,y,s);
  const d=22*k;
  beam(g,target,y,46*k,'#4ce4b8a3');
  disk(g,target,y,d,d,'#0967626e',mint,1.5);
  frame(g,target,y,d*2.3,d*2.3,mint,2);
  disk(g,target,y,6*k,6*k,mint,'#dbfff4');
}

function vessel(g,s,xy,k,ghost){
  const outline=ghost?peer:'#132f44';
  withPose(g,...xy,0,k,()=>{
    const x=s.ux??0,y=s.uy??0;
    if(!ghost){
      // Two independent components of applied planar control. The craft is
      // drawn axis-aligned because the benchmark has no heading variable.
      if(x!==0)withPose(g,-16*Math.sign(x),0,Math.sign(x)*Math.PI/2,1,()=>jet(g,0,0,3.7,Math.abs(x)*17,'#a9f7ff'));
      if(y!==0)withPose(g,0,16*Math.sign(y),y>0?0:Math.PI,1,()=>jet(g,0,0,3.7,Math.abs(y)*17,'#a9f7ff'));
    }
    disk(g,0,0,15,15,ghost?'#9be7f333':'#2f5264',outline,1.4);
    for(let i=0;i<4;i++)withPose(g,0,0,i*Math.PI/2,1,()=>{
      box(g,-4.8,-17,9.6,6,1.4,ghost?'#336579':'#506679',outline);
      if(!ghost)line(g,-2.8,-15,2.8,-15,'#152e41',1.3);
      path(g,[[0,-12],[4,-17],[10,-14,14,-10,17,-4],[12,0]],ghost?'#a9e4fa3d':'#ff9249',outline);
    });
    disk(g,0,0,12,12,ghost?'#26495e80':'#eeece0',outline,1);
    disk(g,0,0,8,8,ghost?null:linear(g,-7,-7,8,8,'#8dc6cc','#3e7d94','#12304a'),outline,1.1);
    if(!ghost){
      disk(g,0,0,2.5,2.5,'#e2faff');
      path(g,[[-4,-2],[-3,-5,0,-5]],null,light,1.2);
      disk(g,12,3,1,1,orange);
    }
  });
}

export function bay(g,w,h,task,t){
  const {s,x,y,project,k}=chart(w,h,task.options);
  const {state:a,other:b}=task.event;
  const pos=[a.x_pos,a.y_pos],alt=[b.x_pos,b.y_pos];
  if(w>345){
    text(g,t('Goal','目标'),...project([.78,-.33]),mint,'center',11);
    text(g,t('Risk','风险'),x,y+Math.min(.238*s,26), '#ffd3bb','center',10.5);
  }
  trail(g,task.peerPath.map(project),peer+'da',true);
  trail(g,task.path.map(project),orange);
  vessel(g,b,project(alt),k,true);
  vessel(g,a,project(pos),k,false);
  sample(g,task.observation,project);
}
