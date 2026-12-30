// A side view of the computed thickness, with a short extrusion to give the
// liquid a visible surface. One numerical dimension, no synthetic waves.
import {first,spacing} from './film.js?v=paths';

const lo=first-85,hi=first+6*spacing+5;
export function drawFilm(canvas,controller,signal){
  const ctx=canvas.getContext('2d');
  let saved,w=0,h=0,ports=[];
  function render(data){
    saved=data;
    if(!data||w<=0||h<=0)return;
    const {h:height,q,u}=data;
    const jet=controller.current();
    const inset=6,d=Math.min(w*.026,h*.12);
    const scale=(w-inset*2-d)/(hi-lo);
    const x=i=>inset+(i-lo)*scale;
    const drop=Math.min(.15*h,w*.045);
    const floor=i=>h*.736+drop*((i-lo)/(hi-lo)-.5);
    const thick=h*.414;
    const surface=i=>floor(i)-height[i]*thick;
    const line=(x0,y0,x1,y1,color,lw=1)=>{
      ctx.strokeStyle=color;ctx.lineWidth=lw;
      ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
    };
    const circle=(cx,cy,r,c)=>{
      ctx.fillStyle=c;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
    };
    const box=(x,y,b,t,r,c)=>{
      ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,y,b,t,r);ctx.fill();
    };
    const ridge=(start,end,dx,dy,color,lw)=>{
      ctx.beginPath();
      for(let i=start;i<=end;i++)ctx.lineTo(x(i)+dx,surface(i)+dy);
      ctx.lineWidth=lw;ctx.strokeStyle=color;ctx.stroke();
    };
    ctx.clearRect(0,0,w,h);
    const left=x(lo),right=x(hi);
    // Brushed edge of the plate.
    line(left,floor(lo)+5,right,floor(hi)+5,'#0e1110',8);
    line(left,floor(lo)+2,right,floor(hi)+2,'#869796',4);
    line(left,floor(lo)+3,right,floor(hi)+3,'#465454',2);
    for(let i=lo+6;i<hi;i+=25){
      circle(x(i),floor(i)+2,1.55,'#273833');
      circle(x(i)-.2,floor(i)+1.5,.7,'#c7d2cc');
    }
    const sheen=ctx.createLinearGradient(0,h*.11,0,h*.83);
    sheen.addColorStop(0,'#8adfd2');
    sheen.addColorStop(.47,'#3e979c');
    sheen.addColorStop(1,'#13434f');
    ctx.fillStyle=sheen;
    ctx.beginPath();
    ctx.moveTo(left,floor(lo));
    for(let i=lo;i<=hi;i++)ctx.lineTo(x(i),surface(i));
    ctx.lineTo(right,floor(hi));ctx.closePath();ctx.fill();
    ctx.save();
    ctx.clip();
    // Shade the liquid column from its computed free surface down to the plate.
    // The brightness varies with the slope of h, never with a playback timer.
    for(let i=lo;i<hi;i++){
      const grad=(surface(i+1)-surface(i-1))/(2*scale);
      const brightness=Math.max(-1,Math.min(1,grad*.75));
      ctx.fillStyle=brightness>0?'rgba(199,255,252,'+brightness*.17+')':'rgba(4,43,53,'+(-brightness)*.25+')';
      ctx.fillRect(x(i),surface(i)-d,scale+.4,h);
    }
    ridge(lo,hi,0,2.2,'#c8fff660',1.2);
    ridge(lo,hi,0,5,'#c8fff639',.8);
    // A subtle band shows which ten upstream sensors feed this jet.
    const port=first+spacing*jet;
    ctx.fillStyle='#effeff18';
    ctx.fillRect(x(port-spacing),0,scale*spacing,h);
    for(let i=0;i<5;i++){
      const k=first+i*spacing;
      const g=ctx.createRadialGradient(x(k),floor(k),0,x(k),floor(k),15*scale);
      const strength=Math.min(1,Math.abs(u[i])*4);
      g.addColorStop(0,u[i]>0?'rgba(255,147,95,'+strength+')':'rgba(118,232,255,'+strength+')');
      g.addColorStop(1,'rgba(120,230,255,0)');
      ctx.fillStyle=g;
      ctx.fillRect(x(k-15),0,30*scale,h);
    }
    ctx.restore();
    // Lighting follows the local slope, so a crest moves with the solution.
    const lift=d*.62;
    for(let i=lo;i<hi;i++){
      const a=x(i),b=x(i+1),y=surface(i),z=surface(i+1);
      const light=Math.max(-1,Math.min(1,(z-y)/(b-a)));
      ctx.fillStyle='rgb('+Math.round(101+54*light)+','+Math.round(194+35*light)+','+Math.round(188+32*light)+')';
      ctx.beginPath();
      ctx.moveTo(a,y);ctx.lineTo(b+.6,z);ctx.lineTo(b+d+.6,z-lift);ctx.lineTo(a+d,y-lift);
      ctx.closePath();ctx.fill();
    }
    // Finish the plate's outlet edge at the end of the visible section.
    ctx.fillStyle='#327d82';
    ctx.beginPath();ctx.moveTo(right,surface(hi));ctx.lineTo(right+d,surface(hi)-lift);
    ctx.lineTo(right+d,floor(hi)-lift);ctx.lineTo(right,floor(hi));ctx.closePath();ctx.fill();
    line(right,floor(hi)+1,right+d,floor(hi)-lift+1,'#72817e',3);
    ridge(lo,hi,d,-lift,'#b0eeea',1);
    ridge(lo,hi,0,0,'#ddfff9',1.2);
    ctx.setLineDash([4,4]);
    line(left,floor(lo)-thick,right,floor(hi)-thick,'#ffe1a2',1.25);
    ctx.setLineDash([]);
    // The ten dots mark actual observation indices. The probe color responds
    // to q. Their positions along the wall stay fixed.
    const probes=()=>{for(let j=0;j<10;j++){
      const k=port-spacing+5*j;
      const r=Math.max(1.3,Math.min(2.35,scale*1.58));
      circle(x(k),floor(k)-h*.078,r+.7,'#173a44');
      circle(x(k),floor(k)-h*.078,r,'hsl(39 100% '+Math.min(96,54+25*Math.abs(q[k]))+'%)');
    }};
    ports=[];
    for(let i=0;i<5;i++){
      const id=first+spacing*i,X=x(id),Y=floor(id);
      ports.push(X);
      const picked=i===jet;
      const length=h*.187,wide=Math.min(scale*20,22);
      const metal=ctx.createLinearGradient(X-wide/2,0,X+wide/2,0);
      metal.addColorStop(0,'#39403e');metal.addColorStop(.38,'#92a7a3');metal.addColorStop(1,'#45534f');
      box(X-wide*.32,Y,wide*.64,length,2,metal);
      box(X-wide/2-1,Y-3,wide+2,7,2,'#263b3b');
      box(X-wide/2,Y-2,wide,5,1,picked?'#ff955c':'#c9d9d5');
      line(X-wide*.27,Y,X+wide*.27,Y,'#202a29',1);
      const color=u[i]>0?'#ffc59d':'#c2fbff';
      const mag=Math.min(1,Math.abs(u[i])/.36);
      if(mag>.035){
        const top=Y-8-(h*.215)*mag;
        const end=u[i]>0?Y-4:top;
        const bottom=u[i]>0?top:Y-4;
        const sign=u[i]>0?-1:1;
        line(X,bottom,X,end,color,picked?2.2:1.6);
        line(X-3,end+4*sign,X,end,color,1.8);
        line(X+3,end+4*sign,X,end,color,1.8);
      }
      const rad=Math.min(10,Math.max(6,h*.082),(spacing*scale-5)/2);
      const cy=Math.min(h-rad-1,Y+length*.65);
      circle(X,cy,rad+1,'#18221f');
      circle(X,cy,rad,picked?'#ff9866':'#3b4643');
      ctx.font='600 '+Math.max(9,Math.min(13,rad*1.32))+'px system-ui';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle=picked?'#161d19':'#f3f7f6';
      ctx.fillText(String(i+1),X,cy+.4);
    }
    probes();
  }
  canvas.onclick=ev=>{
    if(!ports.length)return;
    const j=ports.reduce((k,x,i)=>Math.abs(x-ev.offsetX)<Math.abs(ports[k]-ev.offsetX)?i:k,0);
    controller.select(j);
  };
  const resize=new ResizeObserver(([e])=>{
    w=e.contentRect.width;h=e.contentRect.height;
    if(w<=0||h<=0)return;
    const ratio=Math.min(devicePixelRatio||1,2.5);
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    render(saved);
  });
  resize.observe(canvas);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return render;
}
