import {forward,MALLET,PUCK,MOUTH,X,Y} from './kernel.js';

// Orthographic overhead view. Artwork units are millimetres, +y points up.
// The rim, pockets and fasteners are visual. All collisions happen in rails().
const mm=v=>v.map(z=>z*1000);
const A=X*1000,B=Y*1000,G=MOUTH*1000,R=PUCK*1000,H=MALLET*1000;
const tau=2*Math.PI;
function shade(g,x,y,u,v,...colors){
  const p=g.createLinearGradient(x,y,u,v);
  colors.forEach((c,i)=>p.addColorStop(i/(colors.length-1),c));
  return p;
}
function circle(g,x,y,r,fill,edge,width=2){
  g.beginPath();g.arc(x,y,r,0,tau);
  if(fill){g.fillStyle=fill;g.fill()}
  if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke()}
}
function rect(g,x,y,w,h,r,fill,edge,width=2){
  g.beginPath();g.roundRect(x,y,w,h,r);
  if(fill){g.fillStyle=fill;g.fill()}
  if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke()}
}
function line(g,x,y,u,v,ink,w=2){
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.strokeStyle=ink;g.lineWidth=w;g.stroke();
}
function pose(g,x,y,r,draw){
  g.save();g.translate(x,y);g.rotate(r);draw();g.restore();
}
function bolt(g,x,y,r){
  circle(g,x,y-1,r+2,'#0f2734');
  circle(g,x,y,r,shade(g,x,y+r,x,y-r,'#f0ffff','#91acb7','#375768'));
  line(g,x-r*.44,y-r*.37,x+r*.44,y+r*.37,'#2c4855',2);
}
function lamps(g,success){
  const ink=success?'#72ffac':'#ff8354',top=success?'#dffde6':'#ffe2a7';
  for(const dir of [-1,1]){
    const y=dir*(G+8);
    line(g,A-4,y,A+64,y,'#93281a',17);
    line(g,A-4,y,A+64,y,ink,12);
    line(g,A-4,y+1,A+64,y+1,top,4);
  }
}
function ice(g){
  // Recessed return chute at the scoring side.
  rect(g,A-15,-81,192,162,37,'#0b1926','#486270',6);
  rect(g,A-7,-G,167,2*G,15,shade(g,A,0,A+150,0,'#9a594f','#543f42','#233546'));
  for(let i=1;i<9;i++)line(g,A+i*18,-G+5,A+i*18,G-5,'#fab29a52',2);
  for(let i=-2;i<=2;i++)line(g,A+5,i*18,A+156,i*18,'#fab29a52',2);
  // A thick rail lifted by a shallow bevel. The playing area is 1200 × 700.
  for(const [y,d,ink] of [[-17,58,'#06111ba3'],[-10,53,'#091725'],[-4,50,'#516d7b'],[0,46,'#1f3543']]){
    rect(g,-A-d,y-B-d,2*(A+d),2*(B+d),d+7,ink);
    rect(g,A-7,-G,76,2*G,0,'#85554d');
  }
  rect(g,-A-42,-B-42,2*A+84,2*B+84,47,null,'#809ba8',3);
  rect(g,-A-35,-B-35,2*A+70,2*B+70,39,null,'#13242e',6);
  rect(g,-A-24,-B-24,2*A+48,2*B+48,27,'#537285','#7f9eab',4);
  rect(g,-A-15,-B-15,2*A+30,2*B+30,18,'#273e4e','#9cc6ce',3);
  rect(g,-A,-B,2*A,2*B,4,shade(g,0,B,0,-B,'#bee0e6','#eaf8f6','#d7eeee','#b4d8e2'));
  // Face-off markings and center stripe.
  const blue='#38849c85',red='#e66e5db3';
  line(g,0,-B,0,B,red,7);
  for(const sx of [-1,1]){
    line(g,235*sx,-B,235*sx,B,blue,6);
    for(const sy of [-1,1]){
      const x=sx*405,y=sy*188;
      circle(g,x,y,77,null,red,3);circle(g,x,y,10,red);
      for(const a of [-1,1])for(const b of [-1,1]){
        line(g,x+a*22,y+b*15,x+a*40,y+b*15,red,3);
        line(g,x+a*22,y+b*15,x+a*22,y+b*34,red,3);
      }
    }
  }
  circle(g,0,0,110,'#c4e5ec',blue,5);
  circle(g,0,0,89,null,blue,2);
  circle(g,0,0,14,red);
  for(let x=-A+10;x<A;x+=20)for(let y=-B+10;y<B;y+=20)circle(g,x,y,1.45,'#31566b55');
  // The right wall is open over exactly one 100 mm interval.
  g.beginPath();g.arc(A,0,114,Math.PI/2,Math.PI*1.5);
  g.fillStyle='#e9978130';g.fill();g.strokeStyle='#e46a53';g.lineWidth=4;g.stroke();
  rect(g,A,-G,85,2*G,0,shade(g,A,0,A+85,0,'#d37963','#643f42'));
  for(let x=12;x<80;x+=18)line(g,A+x,-G,A+x,G,'#ffd3bd59',2);
  for(let i=-2;i<=2;i++)line(g,A+2,i*18,A+87,i*18,'#ffd3bd59',2);
  for(const sy of [-1,1]){
    line(g,-A+12,sy*(B+6),A-12,sy*(B+6),'#c9f9ff',4);
    for(let i=-5;i<=5;i++)bolt(g,i*112,sy*(B+33),5);
    for(let i=-5;i<=5;i++)line(g,i*100,sy*(B+10),i*100,sy*(B+17),'#c8e3ec',3);
    line(g,A+6,sy*(G+8),A+6,sy*(B-11),'#fad6bc',4);
    for(let i=1;i<=3;i++){
      bolt(g,A+33,sy*i*103,5);bolt(g,-A-33,sy*i*103,5);
    }
  }
  line(g,-A-6,-B+8,-A-6,B-8,'#b3eef8',4);
  line(g,A-10,-G,A-10,G,'#fa5b38',5);
  lamps(g,false);
}

function fixture(g,x,y){
  rect(g,x-66,y-66,132,132,24,'#304d60','#132534',5);
  rect(g,x-60,y-60,120,120,20,shade(g,x-60,y+60,x+60,y-60,'#cedae1','#617e8e','#2c4555'));
  for(const a of [-1,1])for(const b of [-1,1])bolt(g,x+a*49,y+b*49,6.5);
  circle(g,x,y,51,'#101f31','#5b8395',3);
  circle(g,x,y,44,'#7f9eb4','#dceff6',3);
}

function link(g,a,b,i){
  const x=b[0]-a[0],y=b[1]-a[1],len=Math.hypot(x,y),r=[27,22,14][i];
  pose(g,...a,Math.atan2(y,x),()=>{
    const alloy=shade(g,0,r,0,-r,'#7795a6','#f1f9fc','#fcffff','#c7dce9','#819cb2');
    line(g,0,-6,len,-6,'#143243',2*r+8);
    line(g,0,0,len,0,'#213c53',2*r+7);
    line(g,0,0,len,0,alloy,2*r);
    line(g,r,r*.64,len-r,r*.64,'#fff',2.4);
    line(g,r+20,0,len-r-17,0,'#2d5067',r*.8);
    line(g,r+20,0,len-r-17,0,'#172a3f',r*.54);
    line(g,r+21,0,r+(.34*len),0,i===2?'#ff9b4c':'#36d5ce',r*.24);
    for(let j=0;j<3;j++)line(g,len-r-17-j*8,-r*.21,len-r-17-j*8,r*.21,'#7494a4',2);
  });
}
function joint(g,a,b,r,selected){
  const [x,y]=a,rot=Math.atan2(b[1]-y,b[0]-x);
  circle(g,x,y,r,'#183046',selected?'#fe7329':'#142738',selected?7:3);
  circle(g,x,y,r-5,shade(g,x-r,y+r,x+r,y-r,'#f4feff','#a7c2d6','#567387'));
  circle(g,x,y,r*.61,'#1b3649','#e3faff',2);
  pose(g,x,y,rot,()=>{
    line(g,r*.66,0,r-6,0,'#122739',5);
    circle(g,r*.82,0,3,'#eafafa');
    circle(g,0,0,r*.38,'#122536',selected?'#ffb963':'#59d6e3',2.5);
    line(g,0,0,r*.32,0,'#e7f5fb',3);
  });
}
function arm(g,nodes,active,powered){
  for(let i=0;i<3;i++){
    const a=nodes[i],b=nodes[i+1];
    line(g,a[0]+10,a[1]-16,b[0]+10,b[1]-16,'#061b3244',70-10*i);
  }
  fixture(g,...nodes[0]);
  for(let i=0;i<3;i++)link(g,nodes[i],nodes[i+1],i);
  for(let i=0;i<3;i++)joint(g,nodes[i],nodes[i+1],[37,32,24][i],i===active);
  const [x,y]=nodes[3];
  if(powered)circle(g,x,y,H+9,null,'#d65327ad',5);
  circle(g,x,y-4,H,'#673423');
  circle(g,x,y,H,shade(g,x-H,y+H,x+H,y-H,'#ffc277','#ff7629','#bd440e'),'#763013',3);
  circle(g,x,y,H-8,'#f36a25','#ffd08a',3);
  circle(g,x-2,y+2,11,'#ffcb85','#9c3912',3);
}
function puck(g,p){
  const [x,y]=p;
  circle(g,x+2,y-5,R+1,'#07142677');
  circle(g,x,y,R,'#0b1522','#f3fdff',2.5);
  circle(g,x,y+1,R-5,shade(g,x,y+19,x,y-19,'#5c7889','#18293d','#0c1a2d'),'#101927');
  circle(g,x,y+1,R-10,'#142437','#6a94a3',2);
  circle(g,x,y+1,5,'#a4fff0');
}
function guides(g,s,p,nodes){
  const forecast=s.prediction&&mm(s.prediction);
  if(forecast){
    g.setLineDash([11,10]);
    if(s.aim)line(g,...forecast,...mm(s.aim),'#246b859e',4);
    g.setLineDash([]);
    circle(g,...forecast,R+10,null,'#00778f',4);
  }
  if(s.target){
    const [x,y]=mm(s.target);
    const color=s.axis==null?'#ad481e':'#d13f1d';
    g.setLineDash([6,8]);line(g,...nodes[3],x,y,color+'bf',4);g.setLineDash([]);
    for(const d of [-1,1]){
      line(g,x+d*10,y,x+d*30,y,color,5);line(g,x,y+d*10,x,y+d*30,color,5);
    }
    if(s.axis!=null){
      const v=mm(s.input.slice(8,10));
      g.setLineDash([17,9]);line(g,...v,A,0,'#ce4a2085',4);g.setLineDash([]);
    }
  }
  // Direction is physical velocity. Length is logarithmic to keep fast
  // launches and pre-contact drift legible on the same scale.
  const [u,v]=s.velocity, speed=Math.hypot(u,v);
  if(speed>.02){
    pose(g,...p,Math.atan2(v,u),()=>{
      const length=43+Math.log(1+speed)*42,color='#0d5970';
      line(g,R+6,0,length,0,color,4.5);
      line(g,length-11,8,length,0,color,4.5);
      line(g,length-11,-8,length,0,color,4.5);
    });
  }
}
function scene(g,task,show){
  const s=task.state,p=mm(s.puck),nodes=forward(s.q).map(mm);
  if(s.goal)lamps(g,true);
  const tail=task.trail.map(mm);
  tail.push(p);
  for(let i=1;i<tail.length;i++){
    g.globalAlpha=.76*i/(tail.length-1);
    line(g,...tail[i-1],...tail[i],'#126777',5);
    if(i%3===0)circle(g,...tail[i-1],5,'#0d7282');
  }
  g.globalAlpha=1;
  if(show)guides(g,s,p,nodes);
  const op=task.live;
  const active=['delta','joint','rate'].includes(op?.key)?op.raw[0]:-1;
  arm(g,nodes,active,s.axis!=null);
  if(task.impact&&task.turn-task.impact.turn<=2){
    const [x,y]=mm(task.impact.point);
    const gap=task.turn-task.impact.turn;
    for(let i=0;i<8;i++)pose(g,x,y,i*tau/8,()=>{
      line(g,44+gap*12,0,62+gap*9,0,'#f67c28',5-gap);
    });
  }
  puck(g,p);
}
function backdrop(g,w,h){
  g.fillStyle=shade(g,0,0,0,h,'#203441','#132634','#142530');
  g.fillRect(0,0,w,h);
  for(let x=w/2%27;x<w;x+=27)for(let y=h/2%27;y<h;y+=27)circle(g,x,y,1,'#76c8cd22');
}

export function arena(canvas,task){
  const g=canvas.getContext('2d'),base=document.createElement('canvas');
  const bg=base.getContext('2d');
  let show=true,lastView='',dead=false,previousState,previousOp,previousGuides;
  function draw(){
    if(dead)return;
    const {width:w,height:h}=canvas.getBoundingClientRect();
    if(!w||!h)return;
    const pixel=Math.min(2.5,Math.max(1.5,window.devicePixelRatio||1));
    const W=Math.round(w*pixel),H=Math.round(h*pixel);
    // The fixed camera includes links that can fold across the left rail,
    // the entire outgoing goal trajectory and each transient servo update.
    const k=Math.min(w/1610,h/(task.options.kind==='random'?982:866));
    const view=[W,H,w,h,k].join();
    if(view===lastView&&task.state===previousState&&task.live===previousOp&&show===previousGuides)return;
    previousState=task.state;previousOp=task.live;previousGuides=show;
    const world=ctx=>{
      ctx.translate(w/2-26*k,h/2);ctx.scale(k,-k);
      ctx.lineCap='round';ctx.lineJoin='round';
    };
    if(lastView!==view){
      lastView=view;
      canvas.width=base.width=W;canvas.height=base.height=H;
      bg.setTransform(W/w,0,0,H/h,0,0);
      backdrop(bg,w,h);world(bg);ice(bg);
    }
    g.setTransform(1,0,0,1,0,0);
    g.drawImage(base,0,0);
    g.setTransform(W/w,0,0,H/h,0,0);world(g);
    scene(g,task,show);
  }
  const observer=new ResizeObserver(draw);
  observer.observe(canvas);
  return {draw,show(value){show=value;draw()},close(){dead=true;observer.disconnect()}};
}
