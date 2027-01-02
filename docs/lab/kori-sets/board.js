import {inspect} from './engine.js';
import {signed} from './guide.js';

// A column is a switch, a required row is a lamp. For cuts, the switches
// represent vertices. This is an instrument for inspecting the real incidence
// lists. No geometry or electrical model enters the objective.
export function board(ctx,pause){
  const {panel,signal,tr:t}=ctx,$=s=>panel.querySelector(s);
  const canvas=$('.kset-canvas'),g=canvas.getContext('2d'),pick=$('.kset-picked');
  const range=$('.kset-switch'),prev=$('.kset-prev'),next=$('.kset-next');
  let trial,event,view,at=0,count,raf=0,manual=false,spots=[];
  const round=(x,y,w,h,b,r=6)=>{
    g.fillStyle=b;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
  };
  const line=(x,y,u,v,b,w=1)=>{
    g.strokeStyle=b;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  };
  const dot=(x,y,r,b)=>{
    g.fillStyle=b;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  };
  const label=(s,x,y,size,b='#223c35',align='center',bold=500)=>{
    g.font=bold+' '+size+'px ui-monospace,Menlo,Consolas,monospace';g.fillStyle=b;
    g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y);
  };
  function metal(x,y,w,h,colors,vertical=true){
    const a=g.createLinearGradient(x,y,x+(vertical?0:w),y+(vertical?h:0));
    colors.forEach((b,i)=>a.addColorStop(i/(colors.length-1),b));return a;
  }
  function paint(p=1){
    if(!trial)return;
    const w=Math.round(canvas.clientWidth),h=Math.round(canvas.clientHeight),d=Math.min(2.5,Math.max(1,devicePixelRatio));
    if(w<100||h<100)return;
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
      canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    }
    g.setTransform(d,0,0,d,0,0);
    spots=[];
    const info=trial.info,cover=trial.task==='cover',on=view.switches[at],all=cover?view.lamps:view.switches;
    const green='#24795e',blue='#33789c',orange='#ce582b',ink='#20332e',dim='#526661';
    const active=cover?on?green:dim:on?orange:blue;
    const small=w<450,fs=small?10.5:12,ft=small?14:17;
    const margin=small?7:14,head=small?43:50,base=h-18,body=base-head;
    const center=head+body/2;
    const gw=Math.min(Math.max(94,w*.32),body-30,240),gx=w-margin-gw;
    const sx=margin,sw=Math.min(w*.21,124),sh=Math.min(body-18,164),sy=center-sh/2,mid=sx+sw/2;
    const bx=sx+sw,rx=gx-(small?64:89);
    const lines=cover?info.cols[at]:info.adj[at],limit=Math.max(2,Math.min(7,Math.floor((body-20)/27)));
    const desired=cover&&[45,50,58].includes(event.line)?event.args[0]:-1;
    const targets=lines.slice(0,limit);
    if(desired>=0&&lines.includes(desired)&&!targets.includes(desired))targets[targets.length-1]=desired;
    round(0,0,w,h,metal(0,0,w,h,['#f3f5f1','#e4e9e4']),0);
    const score=event.score,best=event.line===34?score:event.record;
    const metrics=cover?[[t('Lit','已亮'),view.lit+'/'+info.n],[t('Cost ↓','费用 ↓'),score],[t('Best','最优'),best??'–']]:
      [[t('Crossing ±','跨组 ±'),'+'+view.positive+' −'+view.negative],[t('Score ↑','得分 ↑'),score],[t('Best','最优'),best??'–']];
    const mx=[margin,w*(cover?.41:.45),w*.755];
    metrics.forEach(([key,value],i)=>{
      label(key,mx[i],head*.28,fs,dim,'left');
      label(value,mx[i],head*.71,small&&!cover&&!i?12:ft,i===1?'#a44220':ink,'left',650);
    });
    line(margin,head,w-margin,head,'#c8d1ca');
    // Wires are a deterministic window over this switch's incidence list.
    const dy=Math.min(35,(body-8)/Math.max(1,targets.length));
    targets.forEach((edge,k)=>{
      const [target,weight]=cover?[edge,1]:edge;
      const y=center+dy*(k-(targets.length-1)/2),z=center+(k-(targets.length-1)/2)*Math.min(9,sh/targets.length);
      const hot=cover?on:on!==all[target],c=hot?weight>0?green:orange:'#98a6a2';
      g.beginPath();g.moveTo(bx-2,z);
      const dx=rx-bx;
      g.bezierCurveTo(bx+dx*.46,z,bx+dx*.45,y,rx,y);
      g.lineCap='round';g.strokeStyle=hot?'#acbbb4':'#d2d9d6';g.lineWidth=5;g.stroke();
      g.strokeStyle=c;g.lineWidth=hot?3.2:2;g.stroke();
      if(hot&&p<1){g.setLineDash([3,13]);g.lineDashOffset=-p*33;g.lineWidth=1.5;g.strokeStyle='#eafce6';g.stroke();g.setLineDash([])}
      dot(rx,y,8,'#b4bdb9');dot(rx,y,7,ink);
      if(cover){
        const light=!!all[target];
        if(light){g.shadowColor='#7ce5ac';g.shadowBlur=8}
        dot(rx,y,5.5,light?'#8defbe':'#52625c');g.shadowBlur=0;
        dot(rx-1.4,y-1.8,1.6,light?'#f0fff5':'#808d83');
        if(target===desired){g.beginPath();g.arc(rx,y,9.4,0,2*Math.PI);g.lineWidth=1.8;g.strokeStyle=orange;g.stroke()}
      }else{
        dot(rx,y,6.4,all[target]?orange:blue);label(all[target]?'B':'A',rx,y+.5,9,'#fff');
        label(weight>0?'+':'−',rx-15,y-5,fs,weight>0?green:orange,'right',700);
      }
      label('#'+(target+1),rx+11,y,fs,ink,'left',600);
      if(!cover)spots.push({x:rx-8,y:y-dy/2,w:gx-rx+8,h:dy,at:target});
    });
    // Recessed rocker. The bevel changes sides, retaining visible A/B or I/O.
    round(sx,sy+3,sw,sh,'#9fada7',8);
    round(sx,sy,sw,sh,metal(sx,sy,sw,sh,['#dae3de','#fefffa','#ccd8d1'],false),8);
    for(const x of [sx+6,bx-6])for(const y of [sy+7,sy+sh-7]){
      dot(x,y,2.5,'#94a69e');line(x-1,y+1,x+1,y-1,'#50645a');
    }
    label('#'+(at+1),mid,sy+18,fs+1,ink,'center',700);
    const rw=Math.min(sw*.65,56),rh=Math.min(sh*.5,84),xx=mid-rw/2,yy=center-rh/2;
    round(xx-3,yy-3,rw+6,rh+7,'#899b94',7);
    round(xx-2,yy-2,rw+4,rh+5,'#15211e',7);
    const top=on?1:6,bot=on?6:1;
    round(xx,yy,rw,rh,'#152723');
    round(xx+1,yy+top,rw-2,rh-top-bot,metal(xx,yy,rw,rh,on?['#203831',active,'#669282']:['#567b87',active,'#21353c']),5);
    label(cover?'I':'B',mid,yy+rh*.27,ft,on?'white':'#aec0bf','center',700);
    label(cover?'O':'A',mid,yy+rh*.74,ft,on?'#c0cfc7':'white','center',700);
    round(mid-rw*.28,yy+(on?5:rh-8),rw*.56,3,on?'#ffe2b7':'#c0e8ff',2);
    const delta=cover?info.fees[at]:lines.reduce((sum,[j,k])=>sum+(on===all[j]?k:-k),0);
    label(cover?t('Fee ','费 ')+delta:'Δ '+signed(delta),mid,sy+sh-18,fs,ink,'center',600);
    const desc=cover?t('Lamps','灯'):t('Switches','开关');
    label(desc,gx+gw/2,head+13,fs,dim);
    const gh=Math.min(body-32,gw*1.06),gy=center-gh/2+5;
    round(gx,gy,gw,gh,'#becac4',7);
    round(gx+1,gy+1,gw-2,gh-3,'#192d28',7);
    const inset=small?5:8,wide=gw-2*inset,tall=gh-2*inset;
    const nx=Math.ceil(Math.sqrt(all.length*wide/tall)),ny=Math.ceil(all.length/nx);
    const gap=Math.min(wide/nx,tall/ny),ox=gx+(gw-gap*nx)/2,oy=gy+(gh-gap*ny)/2;
    const hl=cover?new Set(lines):null;
    for(let i=0;i<all.length;i++){
      const x=ox+i%nx*gap,y=oy+Math.floor(i/nx)*gap;
      const lit=all[i],hot=cover?hl.has(i):i===at;
      const color=cover?lit?'#8de5b5':'#475a54':lit?'#ff9969':'#80c4ee';
      if(gap>=4.5){
        dot(x+gap/2,y+gap/2,gap*.36,color);
        if(hot){g.beginPath();g.arc(x+gap/2,y+gap/2,gap*.44,0,Math.PI*2);g.lineWidth=1.2;g.strokeStyle='#ffe296';g.stroke()}
      }else{
        g.fillStyle=hot?'#fff3a1':color;
        g.fillRect(x,y,gap*.88,gap*.88);
      }
    }
    if(!cover)spots.push({x:ox,y:oy,w:gap*nx,h:gap*ny,grid:(x,y)=>Math.floor((x-ox)/gap)+nx*Math.floor((y-oy)/gap)});
    if(!cover){
      let a=0;for(const s of all)if(!s)a++;
      label('A '+a+'  B '+(all.length-a),gx+gw/2,h-11,small?10:fs,dim);
    }else label(view.switches.reduce((x,b)=>x+b,0)+t(' on',' 个已开'),gx+gw/2,h-11,fs,dim);
    label(targets.length+'/'+lines.length+t(' wires',' 条连线'),(sx+gx)/2,h-11,fs,dim);
    const summary=metrics.map(([key,value])=>key+' '+value).join(' · ');
    canvas.ariaLabel=summary+' · '+pick.value;
    Object.assign(canvas.dataset,{line:event.line,score,focus:at,lit:view.lit??'',state:on});
  }
  function refresh(ms=0){
    cancelAnimationFrame(raf);
    range.value=at;
    prev.disabled=at<=0;next.disabled=at>=count-1;
    pick.value=t('Switch ','开关 ')+(at+1)+' / '+count;
    pick.title=manual?t('Inspecting a switch. Step to follow execution.','查看开关，单步后跟随执行。'):pick.value;
    paint(ms?0:1);
    if(!ms)return;
    const start=performance.now();
    function frame(now){
      const p=Math.min(1,(now-start)/ms);
      paint(p);
      if(p<1)raf=requestAnimationFrame(frame);
    }
    raf=requestAnimationFrame(frame);
  }
  function choose(i){
    if(!trial||i<0||i>=count)return;
    pause();at=i;manual=true;refresh();
  }
  prev.onclick=()=>choose(at-1);next.onclick=()=>choose(at+1);
  range.oninput=()=>choose(+range.value);
  canvas.onclick=({offsetX:x,offsetY:y})=>{
    const spot=spots.find(o=>x>=o.x&&x<o.x+o.w&&y>=o.y&&y<o.y+o.h);
    if(spot)choose(spot.grid?spot.grid(x,y):spot.at);
  };
  const obs=new ResizeObserver(()=>paint());obs.observe(canvas);
  signal.addEventListener('abort',()=>{obs.disconnect();cancelAnimationFrame(raf)},{once:true});
  return (r,e,ms)=>{
    if(trial!==r){
      trial=r;at=0;
      count=r.task==='cover'?r.info.m:r.info.n;
      range.max=count-1;
    }
    if(e!==event){
      event=e;manual=false;view=inspect(r.info,e.state);
      if(e.focus>=0)at=e.focus;
      else if(r.task==='cover'){
        at=e.line===45?r.info.rows[e.args[0]][0]:e.state.at(-1)??0;
      }else at=0;
    }
    refresh(ms);
  };
}
