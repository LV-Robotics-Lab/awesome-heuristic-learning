import {prefix,project} from './engine.js';

const palette=['#db5833','#148073','#52649f','#b07620','#9a4a70','#287991','#697b38','#7d59a4'];
export function columns(s){
  const stacks=[],top=new Map();
  s.forEach((below,i)=>{if(below>=0)top.set(below,i)});
  for(let i=0;i<s.length;i++)if(s[i]===-1){
    const stack=[i];
    while(top.has(stack.at(-1)))stack.push(top.get(stack.at(-1)));
    stacks.push(stack);
  }
  return stacks;
}
function layout(events){
  let slots=[],count=1;
  const frames=events.map(e=>{
    const state=project(e),stacks=columns(state),roots=stacks.map(r=>r[0]);
    slots=slots.map(v=>roots.includes(v)?v:-1);slots[0]=0;
    for(const root of roots){
      if(slots.includes(root))continue;
      const free=slots.indexOf(-1);
      if(free<0)slots.push(root);else slots[free]=root;
    }
    count=Math.max(count,slots.length);
    return {state,stacks,at:stacks.map(blocks=>slots.indexOf(blocks[0]))};
  });
  return {frames,count};
}
const blend=(a,b,p)=>a+(b-a)*p;
const ease=u=>{const v=Math.min(1,Math.max(0,u));return v*v*(3-2*v)};
export function tower({panel,signal,tr:t}){
  const canvas=panel.querySelector('.kt-canvas'),box=canvas.parentNode,tip=panel.querySelector('.kt-tip');
  const c=canvas.getContext('2d');
  let last,trial,geometry,index,frameID,marks=[];
  function rect(x,y,w,h,r,fill,stroke){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke()}
  }
  function line(x,y,a,b,color,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
  }
  function label(word,x,y,size,color,align='center'){
    c.font='600 '+size+'px system-ui,sans-serif';c.fillStyle=color;
    c.textAlign=align;c.textBaseline='middle';c.fillText(word,x,y);
  }
  function bolt(x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();
  }
  function draw(p=1){
    if(!last)return;
    const e=last[index],frame=geometry.frames[index],s=frame.state,n=s.length,q=prefix(s);
    const w=box.clientWidth,h=box.clientHeight,ratio=Math.min(2,devicePixelRatio||1);
    if(w<1||h<1)return;
    const W=Math.round(w*ratio),H=Math.round(h*ratio);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
    const floor=h-29,top=56,usable=floor-top;
    const lens=n>16?Math.min(110,Math.max(79,w*.2)):0;
    const pad=12,goal=Math.min(84,w*.16),pitch=(w-goal-pad*2-lens)/Math.max(1,geometry.count-1);
    const bw=Math.max(3.5,Math.min(50,pitch*.83,goal*.76)),bh=Math.min(36,usable/n);
    const goalWidth=Math.min(goal*.7,Math.max(bw,22));
    const slot=i=>pad+(i===0?goal*.5:goal+(i-.5)*pitch);
    const coords=f=>{
      const points=[];
      if(f)f.stacks.forEach((blocks,j)=>blocks.forEach((b,k)=>{
        points[b]=[slot(f.at[j]),floor-(k+.5)*bh];
      }));
      return points;
    };
    const pos=coords(frame),prev=coords(geometry.frames[index-1]);
    rect(pad,top-7,goal,usable+7,5,'#c4e3d556');
    c.save();c.setLineDash([3,4]);
    line(pad+goal+2,top,pad+goal+2,floor,'#82ada5');
    c.restore();
    for(let i=q;i<n;i++){
      const y=floor-(i+.5)*bh;
      rect(slot(0)-goalWidth*.5,y-bh*.5+.35,goalWidth,Math.max(.5,bh-.65),1,'#aacdc04d');
      if(bh>=11&&bw>17)label(trial.labels[i],slot(0),y,Math.min(12,bh*.64),'#779b90');
    }
    const table=c.createLinearGradient(0,floor,0,h);
    table.addColorStop(0,'#dcb67e');table.addColorStop(.24,'#eac798');table.addColorStop(.28,'#b38854');
    table.addColorStop(.35,'#d5af79');table.addColorStop(1,'#bc925e');
    rect(0,floor,w,h-floor,0,table);
    line(0,floor+.5,w,floor+.5,'#976b3c',1);
    for(let i=0;i<19;i++){
      const x=(i*101)%w,y=floor+11+(i*7)%15;
      line(x,y,Math.min(w,x+28+i%12),y,'#8b603b39');
    }
    rect(slot(0)-goal*.45,floor+5,goal*.9,19,4,'#185d58');
    label(t('Goal','目标'),slot(0),floor+14.5,10,'#fff');
    const hot=e.line===79?e.b:-1;
    const danger=i=>i===hot||hot>=0&&s[hot]===i;
    const candidate=e.line===91||e.line===92||e.line===93||e.line===80||e.line===61||e.line===72||e.line===73||e.line===78;
    const moving=e.line===91||e.line===92;
    marks=[];
    function block(i,x,y,held=false){
      const labelText=trial.labels[i],color=palette[i%palette.length],stable=i<q&&!held;
      const width=x===slot(0)&&!held?goalWidth:bw;
      const left=x-width*.5,up=y-bh*.5+Math.min(1,bh*.1),r=Math.min(4,bh*.17);
      const selected=candidate&&e.b===i;
      if(danger(i)||selected){
        rect(left-2,up-2,width+4,bh+3,r+2,danger(i)?'#ff522c':'#f38b26');
      }
      rect(left,up,width,bh-.3,r,color);
      rect(left,up,width,bh*.18,r,'#ffffff32');
      rect(left,up+bh*.8,width,bh*.14,r,'#30241041');
      if(bh>9&&width>12){
        rect(left+2.2,up+1.6,width-4.4,bh-4,r*.75,'#9e421200','#fff4df51');
        const size=Math.min(width/(labelText.length===1?1.4:1.85),bh*.62,22);
        label(labelText,x,y+.5,size,'#fffdf4');
      }
      if(stable&&width>=21&&bh>8)bolt(left+width-4,y,1.55,'#c1ffcb');
      marks.push({x,y,i,bw:width,bh});
    }
    frame.stacks.forEach((blocks,j)=>{
      const x=slot(frame.at[j]);
      rect(x-bw*.57,floor-1,bw*1.16,3,1.5,'#54361b35');
      for(const i of blocks)if(!moving||i!==e.b)block(i,...pos[i]);
    });
    const before=last[index-1],b=e.b;
    let x=slot(0),y=29,closed=false,lifted=false;
    if(e.line===91){
      x=prev[b][0];
      const old=before?.line===93?prev[before.b]:null;
      if(old)x=blend(old[0],x,ease(p/.24));
      const drop=ease((p-.24)/.33),up=ease((p-.57)/.43);
      y=blend(29,prev[b][1],drop)-up*(prev[b][1]-39);
      closed=p>.55;lifted=true;
      block(b,prev[b][0],closed?y:prev[b][1],true);
    }else if(e.line===92){
      const src=coords(geometry.frames[index-2])[b],dest=pos[b];
      x=blend(src[0],dest[0],ease(p/.42));y=blend(39,dest[1],ease((p-.42)/.55));
      closed=p<.97;lifted=true;
      block(b,x,y,closed);
    }else if(e.line===93){
      x=pos[b][0];y=blend(pos[b][1],29,ease(p));
    }else if(b>=0&&pos[b])x=pos[b][0];
    rect(0,7,w,10,1,'#586b69');
    rect(0,8,w,2,1,'#9bb0ac');rect(0,13,w,2,1,'#30403f');
    for(let a=8;a<w;a+=28)bolt(a,11,1.5,'#b1c2bc');
    const claw=Math.max(3,(x===slot(0)?goalWidth:bw)*.5)+Number(!closed)*2,arm=Math.max(20,y-bh*.39);
    c.lineCap='round';
    line(x,12,x,arm,'#334542',6);line(x+1,12,x+1,arm,'#8aa19b',2);
    rect(x-12,3,24,17,4,'#233a3a');
    for(let j=-1;j<=1;j++)rect(x+j*5-1,8,2,7,1,j?'#fe995e':'#eb7839');
    rect(x-claw-2,arm-5,claw*2+4,5,2,'#384e4c');
    for(let j of [-1,1]){
      const xx=x+j*claw;
      line(xx,arm-3,xx,Math.max(arm+4,y+bh*.12),'#334442',3.5);
      bolt(xx,arm-3,1.25,'#f8c676');
    }
    if(lifted&&bw<18)label(trial.labels[b],Math.min(w-13,x+18),Math.max(30,y),12,'#213934');
    if(lens){
      const left=w-lens+1,width=lens-7,which=b>=0?b:Math.max(0,q-1);
      const focus=frame.stacks.find(stack=>stack.includes(which))||[which];
      const loc=focus.indexOf(which),from=Math.max(0,Math.min(loc-2,focus.length-5)),group=focus.slice(from,from+5);
      const item=Math.min(27,(floor-54)/5);
      const base=floor-11;
      const height=group.length*item;
      rect(left,base-height-28,width,height+34,6,'#ffffffed','#cadbd2');
      label(t('Close-up','局部放大'),left+width/2,base-height-14,10,'#31635b');
      group.forEach((v,i)=>{
        const y=base-(i+.5)*item;
        const x=left+7;
        if(v===which)rect(x-2,y-item*.5,width-23,item,4,'#e55b1d');
        rect(x,y-item*.5+2,width-27,item-4,3,palette[v%palette.length]);
        label(trial.labels[v],x+(width-27)/2,y,Math.min(13,item*.62),'#fff');
        label(String(from+i+1),left+width-10,y,9,'#334f47');
      });
      const anchor=marks.find(m=>m.i===which);
      if(anchor){
        c.save();c.setLineDash([2,4]);
        line(anchor.x+anchor.bw*.5,anchor.y,left,base-(loc-from+.5)*item,'#71452c80',1.25);
        c.restore();
      }
    }
    if(hot>=0&&pos[hot]){
      const [x,topY]=pos[hot];
      rect(x-13,topY-bh*.5-22,26,17,5,'#ad4026');
      label('!',x,topY-bh*.5-13,13,'#fff');
    }
  }
  function hover(e){
    const bounds=canvas.getBoundingClientRect(),x=e.clientX-bounds.left,y=e.clientY-bounds.top;
    const m=marks.find(block=>Math.abs(block.x-x)<=block.bw/2+1&&Math.abs(block.y-y)<=block.bh/2+1);
    tip.hidden=!m;
    if(!m)return;
    const v=geometry.frames[index].state[m.i];
    const on=v===-2?t('gripper','夹爪'):v<0?t('table','桌面'):trial.labels[v];
    tip.textContent=trial.labels[m.i]+' · '+t('Goal level ','目标层 ')+(m.i+1)+' · '+t('On ','位于 ')+on;
    tip.style.left=Math.max(4,Math.min(box.clientWidth-tip.offsetWidth-4,x+9))+'px';
    tip.style.top=Math.max(4,y-tip.offsetHeight-10)+'px';
  }
  canvas.addEventListener('pointermove',hover,{signal});canvas.addEventListener('pointerdown',hover,{signal});
  canvas.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')tip.hidden=true},{signal});
  const resize=new ResizeObserver(()=>draw());resize.observe(box);
  signal.addEventListener('abort',()=>{resize.disconnect();cancelAnimationFrame(frameID)},{once:true});
  return (data,k,i,seconds)=>{
    cancelAnimationFrame(frameID);tip.hidden=true;
    if(last!==data.runs[k]){trial=data;last=data.runs[k];geometry=layout(last)}
    index=i;
    const e=last[i],state=geometry.frames[i].state;
    Object.assign(canvas.dataset,{line:e.line,state:state.join(','),built:prefix(state),held:e.line===91?data.labels[e.b]:''});
    canvas.ariaLabel=t('Bottom to top','从底向上')+' · '+geometry.frames[i].stacks.map(ids=>ids.map(j=>data.labels[j]).join(' ')).join(' / ')+(e.line===91?' · '+e.value:'');
    if(seconds>0&&[91,92,93].includes(e.line)){
      const start=performance.now();
      const frame=now=>{
        const p=Math.min(1,Math.max(0,(now-start)/seconds));
        draw(p);
        if(p<1)frameID=requestAnimationFrame(frame);
      };
      frame(start);
    }else draw();
    return prefix(state);
  };
}
