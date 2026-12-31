
// Cartesian observations only. All coordinates come from the current input or
// the two command lists. A command drawn as an arrow is not a measured path.
const colors=['#7fdbc5','#ff986b','#8d9b98'];
const live='#acf0e2',saved='#ffae6d',staging='#d2c68b';
export const xy=p=>p.x.toFixed(2)+', '+p.y.toFixed(2);
const coordinate=row=>({tag:row[1],x:row[3],y:row[4],side:row[0],type:row[2],hp:row[5],max:row[6]});
export function scatter(canvas,t,signal,inspect){
  const g=canvas.getContext('2d',{alpha:false});
  const host=canvas.parentElement;
  let state,seen=[],pin=null;
  const paint=()=>{
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const scale=Math.max(1,Math.min(2.5,devicePixelRatio));
    canvas.width=Math.round(w*scale);
    canvas.height=Math.round(h*scale);
    g.setTransform(scale,0,0,scale,0,0);
    g.fillStyle='#111a1a';g.fillRect(0,0,w,h);
    seen=[];
    if(!state){
      g.fillStyle='#a9b9b3';g.textAlign='center';g.font='13px system-ui';
      g.fillText(t('Waiting for input','等待读取输入'),w/2,h/2);return;
    }
    const {obs,e,idx,zoom}=state;
    const units=obs.units.map(coordinate);
    const byTag=new Map(units.map(u=>[u.tag,u]));
    const resolve=intent=>{
      if(!intent)return {};
      const a=byTag.get(intent.unit_tag);
      const b=intent.target?.kind==='point'?intent.target:byTag.get(intent.target?.tag);
      return {a,b};
    };
    const {a,b}=resolve(e.intents[idx]),alt=e.complete&&!e.equal[idx]?resolve(e.recorded[idx]):{};
    const place=(!a&&!alt.a&&!e.complete)?e.notes.staging:null;
    const pins=[a,b,alt.a,alt.b,place].filter(Boolean);
    const crop=zoom&&!!(a||alt.a);
    const points=crop?pins:units.concat(pins);
    if(!points.length)return;
    const xs=points.map(k=>k.x),ys=points.map(k=>k.y);
    const lowX=Math.min(...xs),highX=Math.max(...xs),lowY=Math.min(...ys),highY=Math.max(...ys);
    const xmid=(lowX+highX)*.5,ymid=(lowY+highY)*.5;
    const x0=30,y0=10,ww=w-45,hh=h-37;
    if(ww<20||hh<20)return;
    const px=Math.min(ww/Math.max(15,(highX-lowX)*1.21),hh/Math.max(10,(highY-lowY)*1.25));
    const X=x=>x0+ww*.5+(x-xmid)*px,Y=y=>y0+hh*.5-(y-ymid)*px;
    const xd=xmid-ww/(2*px),yd=ymid-hh/(2*px);
    const step=[.25,.5,1,2,5,10,20,25,30,40,50,100,200].find(n=>n*px>Math.min(52,ww/5,hh/2.5))||250;
    const line=(x,y,a,b,color,width=1)=>{
      g.beginPath();g.strokeStyle=color;g.lineWidth=width;g.moveTo(x,y);g.lineTo(a,b);g.stroke();
    };
    const ring=(x,y,r,c,fill=false,sw=1)=>{
      g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=g.strokeStyle=c;g.lineWidth=sw;fill?g.fill():g.stroke();
    };
    g.font='10.5px ui-monospace, monospace';g.fillStyle='#93a59e';g.textAlign='center';
    for(let x=Math.ceil(xd/step)*step;X(x)<x0+ww;x+=step){
      line(X(x),y0,X(x),y0+hh,'#23312f');if(X(x)<w-25)g.fillText(x,X(x),h-10);
    }
    g.textAlign='right';
    for(let y=Math.ceil(yd/step)*step;Y(y)>y0;y+=step){
      line(x0,Y(y),x0+ww,Y(y),'#23312f');g.fillText(y,23,Y(y)+3);
    }
    line(x0,y0,x0,y0+hh,'#4c625a');line(x0,y0+hh,x0+ww,y0+hh,'#4c625a');
    g.fillText('x',w-4,h-9);g.fillText('y',10,10);
    g.save();g.beginPath();g.rect(x0,y0,ww,hh);g.clip();
    const radius=Math.max(2,Math.min(4.7,1.7+px*.21));
    for(const u of units.slice().reverse()){
      const x=X(u.x),y=Y(u.y);
      if(x<x0||y<y0||x>x0+ww||y>y0+hh)continue;
      seen.push({...u,cx:x,cy:y});
      const color=colors[u.side];
      if(u.side===1){
        g.save();g.translate(x,y);g.rotate(Math.PI/4);g.fillStyle=color;
        g.fillRect(-radius,-radius,2*radius,2*radius);g.restore();
      }else if(u.side===2)ring(x,y,radius*.82,color,false,1.2);
      else {ring(x,y,radius+.7,'#11241f',true);ring(x,y,radius,color,true)}
    }
    if(place){
      const x=X(place.x),y=Y(place.y);
      ring(x,y,8,staging);line(x-12,y,x+12,y,staging);line(x,y-12,x,y+12,staging);
      g.textAlign=x>w*.64?'right':'left';g.fillStyle=staging;
      g.fillText(t('Plan','计划'),x+(x>w*.64?-14:14),y-4);
    }
    function arrow(from,to,color,reference=false,dim=false){
      if(!from)return;
      const x=X(from.x),y=Y(from.y);
      g.save();g.lineCap='round';g.lineJoin='round';g.strokeStyle=color;
      if(dim){g.globalAlpha=.24}
      if(reference)g.setLineDash([4,4]);
      if(!dim){
        ring(x,y,reference?12:8,color,false,1.7);
        ring(x,y,3.7,color,true);
      }
      if(to){
        const tx=X(to.x),ty=Y(to.y),dx=tx-x,dy=ty-y,len=Math.hypot(dx,dy);
        const ux=dx/(len||1),uy=dy/(len||1);
        if(len>4){
          const tip=Math.max(0,len-2),wing=Math.min(8,len*.31);
          const hx=x+tip*ux,hy=y+tip*uy;
          if(!dim)line(x,y,hx,hy,'#132824',4);
          line(x,y,hx,hy,color,dim?1.2:2);
          g.setLineDash([]);
          line(hx,hy,hx-wing*ux-wing*.62*uy,hy-wing*uy+wing*.62*ux,color,dim?1:2);
          line(hx,hy,hx-wing*ux+wing*.62*uy,hy-wing*uy-wing*.62*ux,color,dim?1:2);
        }
        if(!dim)ring(tx,ty,5.4,color,false,1.45);
      }
      g.restore();
    }
    if(!crop)e.intents.forEach((command,i)=>{
      if(i===idx)return;
      const other=resolve(command);arrow(other.a,other.b,live,false,true);
    });
    if(alt.a)arrow(alt.a,alt.b,saved,true);
    arrow(a,b,live);
    const actor=a||alt.a;
    if(actor){
      const x=X(actor.x),y=Y(actor.y);
      const label='#'+actor.tag;
      g.font='600 11px ui-monospace, monospace';
      const d=g.measureText(label).width+13;
      const left=Math.max(x0+2,Math.min(x0+ww-d-2,x+(x>w*.58?-d-11:11)));
      const top=Math.max(y0+2,Math.min(y0+hh-21,y+(y>y0+hh*.58?-23:9)));
      g.fillStyle='#152122';g.fillRect(left,top,d,19);g.fillStyle=a?live:saved;
      g.textAlign='left';g.fillText(label,left+6,top+13);
    }
    const picked=seen.find(u=>u.tag===pin);
    if(picked)ring(picked.cx,picked.cy,9,'#fefbf1',false,2);
    g.restore();
  };
  function select(u){
    pin=u?.tag||null;
    inspect(u);
    paint();
  }
  canvas.onclick=ev=>{
    const r=canvas.getBoundingClientRect();
    const x=ev.clientX-r.left,y=ev.clientY-r.top;
    let best=null,d=16;
    for(const u of seen){
      const gap=Math.hypot(u.cx-x,u.cy-y);
      if(gap<d){best=u;d=gap}
    }
    select(best);
  };
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Escape'].includes(e.key)||!seen.length)return;
    e.preventDefault();e.stopPropagation();
    if(e.key==='Escape')return select(null);
    const i=seen.findIndex(v=>v.tag===pin);
    select(seen[i<0?0:(i+(e.key==='ArrowLeft'?-1:1)+seen.length)%seen.length]);
  };
  const resize=new ResizeObserver(paint);
  resize.observe(host);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return next=>{state=next;pin=null;paint()};
}
