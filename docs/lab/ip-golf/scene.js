// Orthographic side view of the three MJCF capsules. The measured hinge
// angle rotates the original (.001,0,.6) endpoint about +Y. The lower chart
// is the separate, explicitly scaled angle history. Nothing reads the canvas.
import {brief} from '../classic-golf/details.js';

const C={bg:'#102128',text:'#eef6ef',muted:'#a7c2c9',mint:'#83edd2',blue:'#a2cbff',
  warm:'#ffb476',red:'#ff937f',ink:'#081922',line:'#32505a'};
const tau=2*Math.PI;
const sign=(v,n=5)=>v==null?'—':(v>0?'+':'')+brief(v,n);
export function scene(canvas,t,signal){
  const ctx=canvas.getContext('2d',{alpha:false});
  let w=0,h=0,last;
  function line(x,y,u,v,color,lw=1){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.stroke();
  }
  function box(x,y,width,height,fill,r=0){
    ctx.beginPath();ctx.roundRect(x,y,width,height,r);ctx.fillStyle=fill;ctx.fill();
  }
  function dot(x,y,r,fill){
    ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=fill;ctx.fill();
  }
  function label(text,x,y,size=12,color=C.text,align='left',mono=true,maxWidth=w){
    ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';
    ctx.font=(mono?'500 ':'550 ')+size+'px '+(mono?'ui-monospace,Menlo,monospace':'system-ui,sans-serif');
    ctx.fillText(text,x,y,maxWidth);
  }
  function grad(x,y,u,v,stops){
    const g=ctx.createLinearGradient(x,y,u,v);
    for(const [k,c] of stops)g.addColorStop(k,c);
    return g;
  }
  function arrow(start,y,end,col){
    if(Math.abs(end-start)<2)return;
    const d=Math.sign(end-start);
    line(start,y,end-d*3,y,col,2.4);
    ctx.beginPath();ctx.moveTo(end,y);ctx.lineTo(end-d*7,y-4);ctx.lineTo(end-d*7,y+4);
    ctx.fillStyle=col;ctx.fill();
  }
  function readings(left,right,state,compact,small){
    const pad=compact?9:14,x=left+pad,y=right-pad,center=(x+y)/2;
    const h1=compact?11:12,h2=compact?11:13,active=state.raw!=null;
    const values=state.input||state.obs;
    box(left,0,right-left,h,'#122129');
    line(left,0,left,h,'#31505b');
    const title=active?t('Dot product','点积各项'):t('Observation','观测');
    label(title,x,17,h1,C.muted,'left',false,y-x-20);
    label(state.gains?'@':'o',y,17,h2,C.mint,'right');
    const step=(h-68)/4;
    const weight=state.gains||[1,1,1,1];
    const terms=values.map((v,i)=>v*(active?weight[i]:1));
    const bound=Math.max(.025,...terms.map(Math.abs));
    for(let i=0;i<4;i++){
      const top=30+step*i,mid=top+step*.36;
      const alpha=['x','θ','v','ω'][i],color=active&&i===0?'#7b949d':i<2?C.mint:C.blue;
      const factor=active?'×'+weight[i]:'';
      label(alpha+factor,x,mid,h2,color);
      label(sign(terms[i],small?4:5),y,mid,h1,active&&i===0?'#7b949d':C.text,'right',true,y-x-(factor?29:12));
      const lineY=top+step*.79;
      box(x,lineY-2,y-x,4,'#2b4049',2);
      const len=(center-x-1)*terms[i]/bound;
      if(len)box(center+Math.min(0,len),lineY-2,Math.abs(len),4,color,2);
      line(center,lineY-4,center,lineY+4,'#93afba',1);
    }
    line(x,h-35,y,h-35,C.line);
    label('Σ',x,h-17,h2,C.mint);
    label(sign(state.raw,5),y,h-17,h2,C.mint,'right',true,y-x-15);
  }

  function anglePlot(width,top,history,end,trial,small){
    const left=small?9:13,right=width-left,mid=(h+top)/2+5;
    const start=Math.max(0,end-200),height=(h-top-21)*.48;
    let extent=.02;
    for(let i=start;i<=end;i++)if(Math.abs(history[i])>.02){extent=.22;break}
    const y=a=>mid-a/extent*height,x=i=>left+(right-left)*(i-start)/200;
    const latest=history[end];
    line(0,top,width,top,C.line);
    box(0,top+1,width,h-top-1,'#0c1c24');
    label('θ  '+sign(latest,5)+' rad',left,top+12,small?10:11,Math.abs(latest)>.2?C.red:C.mint);
    label('±'+extent,right,top+12,small?10:11,C.muted,'right');
    line(left,mid,right,mid,'#54808e80');
    for(let n=0;n<5;n++)line(left+(right-left)*n/4,mid-height,left+(right-left)*n/4,mid+height,'#33505b66');
    if(extent>.2){
      for(const a of [.2,-.2])line(left,y(a),right,y(a),'#ed977ca6');
    }
    ctx.save();ctx.beginPath();ctx.rect(left-4,top+15,right-left+8,h-top-15);ctx.clip();
    const split=trial?.step*2;
    for(let i=start+1;i<=end;i++)
      line(x(i-1),y(history[i-1]),x(i),y(history[i]),i>split?C.warm:C.mint,1.6);
    if(trial&&start<=split&&split<=end)line(x(split),mid-height,x(split),mid+height,C.warm);
    dot(x(end),y(latest),2.6,trial?C.warm:C.mint);
    ctx.restore();
  }
  function dial(width,space,a,trial){
    // A separate graduated inclinometer, in milliradians. This magnifies
    // readings without rotating or distorting the real pole's side view.
    const r=Math.min(94,(space-31)*.86,width*.295);
    if(r<27)return;
    const x=width/2,y=29+r+Math.max(0,space-31-r)*.35;
    const limit=Math.abs(a)>.02?.22:.02,span=1.02,col=Math.abs(a)>.2?C.red:trial?C.warm:C.mint;
    const point=(value,radius)=>[x+Math.sin(value*span/limit)*radius,y-Math.cos(value*span/limit)*radius];
    const arc=(radius,lo,hi,stroke,lw)=>{
      ctx.beginPath();ctx.arc(x,y,radius,lo-Math.PI*.5,hi-Math.PI*.5);
      ctx.lineWidth=lw;ctx.strokeStyle=stroke;ctx.stroke();
    };
    arc(r*.9,-span,span,'#142531',r*.21);
    arc(r*.91,-span,span,'#517681',1);
    const sweep=Math.max(-1,Math.min(1,a/limit))*span;
    arc(r*.91,Math.min(0,sweep),Math.max(0,sweep),col,3);
    for(let i=-10;i<=10;i++){
      const v=limit*i/10;
      line(...point(v,r*(i%5?.98:.94)),...point(v,r*1.04),i%5?'#77a1ac':'#d4e2df',i%5?.9:1.6);
    }
    line(x,y,...point(a,r*.83),col,2.1);
    dot(x,y,5,'#082431');dot(x,y,3,col);
    const size=r<52?10:11;
    for(const k of [-1,1]){
      const [px,py]=point(k*limit,r*1.05);
      label((k<0?'−':'+')+(limit*1000),px+k*3,py,size,C.muted,k<0?'right':'left');
    }
    const value=sign(a*1000,2)+' mrad';
    const pad=4;
    ctx.font='500 '+(size+1)+'px ui-monospace,Menlo,monospace';
    const textWidth=ctx.measureText(value).width;
    box(x-textWidth*.5-pad,y-r*.26-8,textWidth+pad*2,16,'#122831dc',4);
    label(value,x,y-r*.26,size+1,col,'center');
  }
  function rig(width,bottom,state,trial,small){
    const [x0,a]=state.pose;
    const margin=small?11:16,unit=Math.max(10,Math.min((width-2*margin)/2.04,(bottom-50)/.76));
    const ox=width/2,x=ox+x0*unit,cy=bottom-Math.max(20,unit*.12+9);
    const length=.6*unit;
    const g=ctx.createRadialGradient(ox,cy-length*.58,0,ox,cy-length*.5,Math.max(width,bottom)*.72);
    g.addColorStop(0,'#254552');g.addColorStop(1,C.bg);
    box(0,0,width,bottom,g);
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,width,bottom);ctx.clip();
    const spacing=unit/5;
    for(let i=-5;i<=5;i++)for(let j=0;cy-j*spacing>0;j++)
      dot(ox+i*spacing,cy-j*spacing,1,'#a7d8e322');
    const warm=state.manual||trial;
    // The fail fan is drawn against the hinge angle. Its limits are ±0.2 rad.
    const L=length*1.08,limit=.2;
    dial(width,cy-L-unit*.05,a,trial);
    ctx.beginPath();ctx.moveTo(x,cy);ctx.arc(x,cy,L,-Math.PI/2-limit,-Math.PI/2+limit);
    ctx.closePath();ctx.fillStyle='#abf2d814';ctx.fill();
    ctx.setLineDash([3,4]);
    for(const sign of [-1,1])
      line(x,cy,x+Math.sin(limit)*L*sign,cy-Math.cos(limit)*L,'#ffb4778f',1.1);
    line(ox,31,ox,bottom,'#a5d9ed77');
    ctx.setLineDash([]);
    const labelX=x+Math.sin(limit)*L+7;
    if(labelX+47<width)label('0.2 rad',labelX,cy-L+8,10.5,'#eac1a4');
    // Rail and slider use the exact capsule radii and centre distances.
    const u=ox-unit,v=ox+unit;
    line(u,cy+2,v,cy+2,'#081820bb',unit*.04+4);
    line(u,cy,v,cy,grad(0,cy-unit*.02,0,cy+unit*.02,
      [[0,'#c7ddf4'],[.28,'#949fd0'],[.76,'#565f93'],[1,'#3c4672']]),unit*.04);
    for(let i=-10;i<=10;i++){
      const tx=ox+i*unit*.1;
      line(tx,cy+unit*.02+2,tx,cy+unit*.02+(i%5?5:8),'#9abac188');
    }
    label('−1',u,bottom-8,10,C.muted,'center');
    label('+1 m',v,bottom-8,10,C.muted,'center');
    const ex=x+Math.sin(a)*length+Math.cos(a)*unit*.001,
          ey=cy-Math.cos(a)*length+Math.sin(a)*unit*.001,rad=unit*.049;
    const off=rad*Math.cos(a),dy=rad*Math.sin(a);
    const pole=grad(x-off,cy-dy,x+off,cy+dy,[
      [0,'#166367'],[.23,'#affae5'],[.46,'#55d7bd'],[.79,'#14978d'],[1,'#0f716d']]);
    line(x+1,cy+2,ex+1,ey+2,'#09232cbb',rad*2+2);
    line(x,cy,ex,ey,pole,rad*2);
    dot(ex,ey,rad*.47,'#c1fff0');
    const b=unit*.1;
    line(x-b,cy+1,x+b,cy+1,'#08202880',b*2+4);
    line(x-b,cy,x+b,cy,grad(0,cy-b,0,cy+b,[
      [0,'#d1d26d'],[.21,'#fff0b5'],[.48,'#dbc067'],[.91,'#ba7837'],[1,'#945a2e']]),b*2);
    dot(x,cy,b*.7,'#252c32');dot(x,cy,b*.49,'#8d9a98');dot(x,cy,b*.28,'#d5e4dd');
    if(state.force!=null){
      const dir=Math.sign(state.force);
      const o=x+dir*(b*2+6),end=o+dir*Math.min(Math.abs(state.force)*width*.046,Math.min(o,width-o)-9);
      arrow(o,cy,end,warm?C.warm:C.mint);
    }
    ctx.restore();
    const head=small?10:12;
    label('x  '+sign(x0,4)+' m',margin,15,head,C.text);
    label(state.time.toFixed(2)+' s',width-margin,15,head,C.muted,'right');
    if(state.ended||state.term){
      const msg=state.term?t('Angle limit','摆角越界'):t('Time limit','达到时限');
      const size=small?10:12,span=ctx.measureText(msg).width+18;
      const pos=margin+2,y=cy-L+10;
      box(pos-5,y-11,span,22,'#091b24d9',6);
      label(msg,pos,y,size,state.term?C.red:C.mint,'left',false);
    }
  }
  function draw(){
    if(!last||w<120||h<100)return;
    const {event,angles,trial}=last;
    const compact=w<520||h<240,small=w<410;
    ctx.lineCap='round';
    const right=Math.round(Math.min(w*.37,Math.max(small?109:130,w*.29)));
    const left=w-right,top=h-Math.round(Math.max(51,Math.min(85,h*.24)));
    rig(left,top,event.state,trial,small);
    readings(left,w,event.state,compact,small);
    anglePlot(left,top,angles,event.ticks,trial,small);
  }
  const resize=new ResizeObserver(()=>{
    const scale=Math.min(2.5,window.devicePixelRatio||1);
    w=canvas.clientWidth;h=canvas.clientHeight;
    if(!w||!h)return;
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    draw();
  });
  resize.observe(canvas);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return (event,angles,trial)=>{
    last={event,angles,trial};
    const v=event.state;
    canvas.dataset.ticks=String(event.ticks);
    canvas.dataset.pose=v.pose.join(',');
    canvas.dataset.force=v.force==null?'':String(v.force);
    canvas.setAttribute('aria-label',t('Cart position ','小车位置 ')+brief(v.pose[0],5)+' m · θ '+
        brief(v.pose[1],6)+' rad · '+v.time.toFixed(2)+' s');
    draw();
  };
}
