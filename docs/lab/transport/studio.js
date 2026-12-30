// Orthographic VMAS view. No tweening between physics steps.
const colors=['#5edff4','#fe89b1','#bfabff','#ffdc67'],letters='ABCD',tau=2*Math.PI;
export function transportStage(view,initial){
  const {zh,team}=initial.camera,t=(en,cn)=>zh?cn:en;
  const canvas=document.createElement('canvas'),choose=document.createElement('button');
  const g=canvas.getContext('2d',{alpha:false});
  canvas.className='transport-canvas';canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',t('Four disks A to D push the orange box to the green target','圆盘 A 到 D 合作将橙色箱子推至绿色目标'));
  choose.type='button';choose.className='transport-angle';
  choose.title=t('Cycle between follow, close and fixed world views','切换跟随、近景和全场视角');
  view.replaceChildren(canvas,choose);
  let a=initial.transport,w=0,h=0,dpr=1,angle=0;
  function line(x,y,u,v,color,width=1,dash=[]){
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.lineWidth=width;g.strokeStyle=color;
    g.setLineDash(dash);g.stroke();g.setLineDash([]);
  }
  function dot(x,y,r,fill,stroke,width=1){
    g.beginPath();g.arc(x,y,r,0,tau);
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
  }
  function rect(x,y,b,c,r,fill,stroke){
    g.beginPath();g.roundRect(x,y,b,c,r);
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke()}
  }
  function label(text,x,y,color,size=11,align='left',weight=530){
    g.font=weight+' '+size+'px Geist, system-ui, sans-serif';g.textBaseline='middle';g.textAlign=align;
    g.fillStyle=color;g.fillText(text,x,y);
  }
  function arrow(x,y,u,v,color){
    const d=Math.hypot(u,v);
    if(d<1)return;
    const m=Math.min(5,d*.32),dx=m*u/d,dy=m*v/d;
    line(x,y,x+u,y+v,color,1.65);
    line(x+u-dx-dy*.65,y+v-dy+dx*.65,x+u,y+v,color,1.65);
    line(x+u-dx+dy*.65,y+v-dy-dx*.65,x+u,y+v,color,1.65);
  }
  function sidebar(x,y,width,height){
    const mid=x+width/2;
    const slots=team&&a.axes,commands=a.command;
    rect(x,y,width,height,11,'#101a20eb','#384b52');
    const list=team?t('Push axes','推力轴'):t('Commands','动作');
    label(list,x+12,y+19,'#deeded',12,'left',620);
    const step=Math.min(37,(height-(team?112:66))/4);
    for(let i=0;i<4;i++){
      const u=x+20,v=y+33+step*(i+.5),c=colors[i];
      dot(u,v,8,c);label(letters[i],u,v+.2,'#172629',10,'center',730);
      if(team){
        const s=slots?(slots[i]?'X':'Y'):'–';
        label(s,x+38,v,'#e3edef',12,'left',620);
        label(slots?'#'+a.which[i]:'–',x+58,v,'#9fb2b9',11);
      }else{
        label(commands?Math.hypot(commands[2*i],commands[2*i+1]).toFixed(2):'–',x+37,v,'#e3edef',12);
      }
      if(commands){
        const q=x+width-21;
        dot(q,v,11,'#233740');
        arrow(q,v,8*commands[2*i],-8*commands[2*i+1],c);
      }
      if(a.contact&(1<<i))dot(u,v,10.5,null,'#fff5df',1.5);
    }
    if(team){
      const b=y+height-12;
      line(x+11,b-56,x+width-11,b-56,'#385058');
      label(t('24 costs','24 种代价'),x+12,b-41,'#b9cbd0',11);
      if(a.costs){
        const min=Math.min(...a.costs),max=Math.max(...a.costs),p=(width-24)/24;
        const winner=a.costs.indexOf(min);
        for(let i=0;i<24;i++){
          const k=5+22*(a.costs[i]-min)/Math.max(max-min,1e-8);
          g.fillStyle=i===winner?'#6df2b2':'#4a676f';g.fillRect(x+12+i*p,b-k,p*.73,k);
        }
        label('t '+(a.planned??a.clock),x+width-12,b-41,'#78979e',10,'right');
      }else{
        line(x+12,b-8,x+width-12,b-8,'#49606a',1,[2,4]);
      }
    }else{
      label(t('Shared aim','同一击打点'),mid,y+height-18,'#bacbd1',11,'center');
    }
  }
  function draw(){
    if(!w||!h)return;
    const state=a.state,goal=a.goal,small=w<455;
    const side=w>=490&&h>=285?Math.min(144,w*.22):0;
    const left=small?8:14,right=w-(side?side+26:left),top=small?34:44,bottom=h-(small?40:51);
    const bx=state[16],by=state[17],rw=right-left,rh=bottom-top;
    let cx=0,cy=0,scale=Math.min(rh,rw)/2.55;
    if(angle===1){
      cx=bx;cy=by;scale=Math.min(rw,rh)/.68;
    }else if(angle===0){
      let lo=goal[0]-.18,hi=goal[0]+.18,low=goal[1]-.18,high=goal[1]+.18;
      for(let i=0;i<5;i++){
        const x=state[4*i],y=state[4*i+1],p=.135;
        lo=Math.min(lo,x-p);hi=Math.max(hi,x+p);
        low=Math.min(low,y-p);high=Math.max(high,y+p);
      }
      cx=(hi+lo)/2;cy=(high+low)/2;
      scale=Math.min((rw-14)/(hi-lo),(rh-10)/(high-low),Math.min(rw,rh)/.71);
    }
    const X=x=>(left+right)/2+(x-cx)*scale,Y=y=>(top+bottom)/2-(y-cy)*scale;
    const x=X(bx),y=Y(by),u=X(goal[0]),v=Y(goal[1]),s=.15*scale,r=.03*scale;
    g.setTransform(dpr,0,0,dpr,0,0);g.lineCap='round';g.lineJoin='round';
    const field=g.createRadialGradient(w*.42,h*.5,0,w*.44,h*.5,Math.max(w,h)*.65);
    field.addColorStop(0,'#223940');field.addColorStop(1,'#0d181e');
    g.fillStyle=field;g.fillRect(0,0,w,h);
    const grid=scale<122?.25:scale>350?.1:.2;
    const ox=X(0),oy=Y(0),d=grid*scale;
    for(let q=ox%d;q<w;q+=d)line(q,0,q,h,'#86b3bd14');
    for(let q=oy%d;q<h;q+=d)line(0,q,w,q,'#86b3bd14');
    for(let i=ox%d;i<w;i+=d)for(let j=oy%d;j<h;j+=d){
      g.fillStyle='#91bec23a';g.fillRect(i-.7,j-.7,1.4,1.4);
    }
    rect(X(-1.21),Y(1.21),2.42*scale,2.42*scale,1,null,'#58747a97');
    g.save();g.beginPath();g.rect(left,top-4,rw,rh+8);g.clip();
    const off=u<left||u>right||v<top||v>bottom;
    const green=a.delivered?'#5ff7a3':'#57d699';
    // Radius 0.15 plus the scenario’s 4/600 edge tolerance.
    dot(u,v,s+4*scale/600,'#42ec9126',green+'60');
    dot(u,v,s,a.delivered?'#42ec9175':'#42ec9126');
    g.setLineDash([4,3]);dot(u,v,s,null,green,1.6);g.setLineDash([]);
    dot(u,v,s*.64,null,'#89edb748');
    dot(u,v,3,green);
    if(off){
      const dx=u-x,dy=v-y,k=Math.min((rw*.5-17)/Math.abs(dx),(rh*.5-17)/Math.abs(dy));
      const tx=x+k*dx,ty=y+k*dy;
      arrow(tx,ty,10*dx/Math.hypot(dx,dy),10*dy/Math.hypot(dx,dy),green);
    }
    line(x,y,u,v,'#a9d6b55e',1,[4,5]);
    if(a.trail.length>=2){
      g.beginPath();
      for(let i=0;i<a.trail.length;i+=2)g.lineTo(X(a.trail[i]),Y(a.trail[i+1]));
      g.lineTo(x,y);g.strokeStyle='#ffa670bb';g.lineWidth=2.1;g.stroke();
      dot(X(a.trail[0]),Y(a.trail[1]),2.5,'#ffaf7e');
    }
    const points=Array.from({length:4},(_,i)=>[X(state[4*i]),Y(state[4*i+1])]);
    for(let i=0;i<4;i++){
      const [px,py]=points[i],k=2*i;
      if(a.target)line(px,py,X(a.target[k]),Y(a.target[k+1]),colors[i]+'73',1,[2,4]);
    }
    const box=g.createLinearGradient(x-s/2,y-s/2,x+s*.5,y+s*.5);
    box.addColorStop(0,'#ffbd77');box.addColorStop(.36,'#ff884a');box.addColorStop(1,'#e6532d');
    const inset=Math.max(2,s*.09);
    rect(x-s/2+1,y-s/2+2,s,s,1,'#0d121752');
    rect(x-s/2,y-s/2,s,s,1,box,'#ffd3a9');
    if(s>14){
      rect(x-s/2+inset,y-s/2+inset,s-2*inset,s-2*inset,1,null,'#90381a76');
      line(x-.15*s,y,x+.15*s,y,'#8e341976',1);
      line(x,y-.15*s,x,y+.15*s,'#8e341976',1);
    }
    if(a.delivered){
      const tx=Math.max(x-s/2,Math.min(x+s/2,u)),ty=Math.max(y-s/2,Math.min(y+s/2,v));
      dot(tx,ty,3.4,'#e7ffe5','#51c78e',1.4);
    }
    if(a.hit)dot(X(a.hit[0]),Y(a.hit[1]),3.2,'#fff9e8','#6b5142');
    for(let i=0;i<4;i++){
      const [px,py]=points[i],k=2*i,c=colors[i],contact=a.contact&(1<<i);
      if(a.target){
        const tx=X(a.target[k]),ty=Y(a.target[k+1]);
        line(tx-3.3,ty,tx+3.3,ty,c,1.4);line(tx,ty-3.3,tx,ty+3.3,c,1.4);
      }
      if(a.command){
        const m=Math.min(scale*.11,25);
        arrow(px,py,a.command[k]*m,-a.command[k+1]*m,c);
      }
      dot(px,py,r+2.3,null,contact?'#ffffff':'#172831ac',contact?1.6:1);
      dot(px,py,r,c,'#eaf9ffaf');
      if(r>=7)label(letters[i],px,py+.5,'#172225',Math.min(12,r*1.39),'center',690);
      else dot(px-r*.25,py-r*.25,r*.25,'#fff9');
    }
    if(r<7){
      const placed=[];
      for(let i=0;i<4;i++){
        const [px,py]=points[i],start=Math.atan2(py-y,px-x);
        let best;
        for(const offset of [0,.7,-.7,1.5,-1.5,2.3,-2.3,Math.PI]){
          const tx=px+(r+10)*Math.cos(start+offset),ty=py+(r+10)*Math.sin(start+offset);
          if(tx<left+4||tx>right-4||ty<top+2||ty>bottom-2)continue;
          if(Math.abs(tx-x)<s/2+5&&Math.abs(ty-y)<s/2+5)continue;
          if([...placed,...points].some(([ax,ay])=>Math.hypot(tx-ax,ty-ay)<11))continue;
          best=[tx,ty];break;
        }
        if(best){
          placed.push(best);dot(...best,6.5,'#132128dc');
          label(letters[i],...best,colors[i],10,'center',670);
        }
      }
    }
    g.restore();
    if(side){
      const height=Math.min(266,h-101);
      sidebar(w-side-12,(h-height)/2,side,height);
    }
  }
  function setAngle(n){
    angle=n;
    choose.textContent=(zh?['近景','全场','跟随']:['Close','Field','Follow'])[angle];
    draw();
  }
  choose.onclick=()=>setAngle((angle+1)%3);
  function resize(){
    w=view.clientWidth;h=view.clientHeight;dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);draw();
  }
  const observer=new ResizeObserver(resize);observer.observe(view);setAngle(0);resize();
  return {pose(state){a=state.transport;draw()},home:()=>setAngle(0),
    destroy(){observer.disconnect();canvas.remove();choose.remove()}};
}
