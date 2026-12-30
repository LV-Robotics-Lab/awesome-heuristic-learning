// All vehicle geometry below is original vector artwork. The scene reads
// the real pose after bicycle(), independently of the 5 by 5 policy input.
const {sin,cos,PI,min,max,hypot}=Math;
const mint='#82ffe0',gold='#ffd59a',danger='#ff7159',sky='#9bdcff';
const clip=(x,lo,hi)=>max(lo,min(hi,x));

function camera(s,w,h,wide){
  const v=s.ego;
  if(!s.ring){
    // The perspective view is a projection of the road plane. Vehicles and
    // forecasts share the very same transform, including the rear bumper.
    const f=min(w*1.12,h*1.38),d=wide?80:36;
    if(wide){
      const k=min(w/28,h/125);
      return {at:(x,y)=>[w*.5+(y-4)*k,h*.78-(x-v.x)*k],k};
    }
    return {at:(x,y)=>{
      const r=d/max(8,d+x-v.x);
      return [w*.5+f/d*(y-4)*r,h*(-.25+.98*r)];
    },k:f/d};
  }
  const scale=wide?min(w,h)/145:min(w/77,h/86);
  let cx=wide?0:5,cy=wide?0:7;
  cx=clip(cx,v.x-.34*w/scale,v.x+.34*w/scale);
  cy=clip(cy,v.y-.36*h/scale,v.y+.36*h/scale);
  return {at:(x,y)=>[w*.5+scale*(x-cx),h*.5+scale*(y-cy)],k:scale};
}

function path(g,pts){
  g.beginPath();g.moveTo(...pts[0]);
  for(let j=1;j<pts.length;j++)g.lineTo(...pts[j]);
}
function polygon(g,color,pts){
  path(g,pts);g.closePath();g.fillStyle=color;g.fill();
}
function line(g,color,width,pts,dash=[]){
  path(g,pts);g.strokeStyle=color;g.lineWidth=width;
  if(dash.length)g.setLineDash(dash);
  g.stroke();
  if(dash.length)g.setLineDash([]);
}
function dot(g,color,[x,y],r){
  g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,2*PI);g.fill();
}
function box(g,color,x,y,w,h,r=0){
  g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
}
function text(g,text,x,y,fg='#edf5df',bg='#17302ddf'){
  const width=g.measureText(text).width+9;
  box(g,bg,x-width/2,y-7,width,14,4);
  g.fillStyle=fg;g.fillText(text,x,y+.5);
}
function grass(g,w,h){
  const sky=g.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#49745b');sky.addColorStop(1,'#678559');
  g.fillStyle=sky;g.fillRect(0,0,w,h);
}
function tree(g,[x,y],r){
  dot(g,'#102f2d69',[x+.18*r,y+.3*r],r);
  dot(g,'#315b46',[x,y],r);
  dot(g,'#4e7752',[x-.09*r,y-.18*r],r*.83);
  dot(g,'#769662',[x-.22*r,y-.4*r],r*.46);
}
function highway(g,s,cam,w,h,wide){
  const {at,k}=cam,x=s.ego.x;
  const lo=x-(wide?h/k*.25:13),hi=x+(wide?h/k:130);
  const rect=(c,u,v,a=lo,b=hi)=>polygon(g,c,[at(a,u),at(a,v),at(b,v),at(b,u)]);
  rect('#82905e',-4.1,12.1);rect('#bac4b4',-3.25,11.25);
  rect('#333f46',-3.13,11.13);
  for(const i of [0,1,2]){
    const y=i*4;
    rect(i===1?'#47555c':'#445159',y-2,y+2);
    rect('#3d4c53',y-1.05,y-.74);rect('#3d4c53',y+.74,y+1.05);
  }
  rect('#ffdc86',-2.09,-1.91);rect('#dee1d4',9.91,10.09);
  for(let p=Math.floor(lo/6)*6;p<hi;p+=6){
    for(const y of [2,6])rect('#e3e5db',y-.085,y+.085,p,p+2.8);
    for(const side of [-1,1]){
      const y=4+side*7.45;
      rect('#c0ccc0',y-.11,y+.11,p,p+1);
      const a=at(p,y);
      if(a[1]<-20||a[1]>h+40)continue;
      const r=hypot(a[0]-w/2,0)/7.45;
      for(let j=0;j<3;j++){
        const u=sin(p*341.71+side+j*12);
        const b=at(p+u*2,4+side*(10.4+4.1*j+u));
        if(b[0]<-3*r||b[0]>w+3*r)continue;
        tree(g,b,(1.35+.65*u)*r);
      }
    }
  }
  for(const d of [20,40,80]){
    const p=at(x+d,11.4);
    if(p[1]<12)continue;
    line(g,'#dce9d7',1,[p,[p[0]+5,p[1]]]);
    if(p[0]+44<w)text(g,'+'+d+' m',p[0]+24,p[1]);
  }
}

const bands=new WeakMap();
function geometry(l){
  if(bands.has(l))return bands.get(l);
  const n=l.kind==='StraightLane'?1:Math.ceil(l.length);
  const lane=d=>Array.from({length:n+1},(_,j)=>l.at(l.length*j/n,d));
  const parts=[lane(0),lane(-2),lane(2)];
  bands.set(l,parts);
  return parts;
}
function ring(g,s,{at,k}){
  const lanes=s.net.lanes;
  const plot=pts=>pts.map(p=>at(...p));
  for(const x of [-1,1])for(const y of [-1,1]){
    for(let i=0;i<16;i++){
      const u=sin(i*21.7+x+y),v=cos(i*63.1+y);
      const p=at(x*(16+(i%4)*6+u),y*(16+6*Math.floor(i/4)+v));
      if(hypot(16+(i%4)*6,16+6*Math.floor(i/4))>31)tree(g,p,k*(2.1+.6*u));
    }
  }
  g.lineCap='butt';
  for(const l of lanes)line(g,'#adb99b',k*5.2,plot(geometry(l)[0]));
  for(const l of lanes)line(g,'#424f58',k*4+.58,plot(geometry(l)[0]));
  for(const l of lanes)for(let j=0;j<2;j++){
    const type=l.line_types[j];if(!type)continue;
    line(g,type===1?'#f1eed8':'#e4dbb9',max(.75,k*.14),plot(geometry(l)[j+1]),type===1?[2*k,2.7*k]:[]);
  }
  g.lineCap='round';
  for(const r of [12,10.7,9.7])dot(g,r===12?'#789965':r===10.7?'#b3ba8b':'#59805d',at(0,0),r*k);
  for(let i=0;i<8;i++)tree(g,at(6*cos(i*PI/4),6*sin(i*PI/4)),k*(1.8+.4*cos(23*i)));
  for(let j=0;j<4;j++){
    const angle=j*PI/2+.94;
    const p=(x,y)=>at(x*cos(angle)-y*sin(angle),x*sin(angle)+y*cos(angle));
    polygon(g,'#e3e4d1',[p(20.75,.8),p(20,-1.1),p(19.25,.8),p(20,.1)]);
  }
}

function projected(g,pts,color,end=true){
  if(pts.length<2)return;
  line(g,'#162831bb',4,pts);
  line(g,color,2.1,pts,[4,3]);
  if(end){
    dot(g,'#203139',pts.at(-1),4.3);
    dot(g,color,pts.at(-1),3);
  }
}
function forecast(g,task,{at,k}){
  const a=task.action,s=task.state;
  if(!a)return;
  const key=task.live.key;
  if(s.ring){
    if(['behind','radii'].includes(key))return;
    const c=a.current;
    if(!c)return;
    projected(g,c.ego.map(p=>at(...p)),c.risky?danger:mint);
    if(c.other){
      projected(g,c.other.map(p=>at(...p)),gold);
      const end=at(...c.ego.at(-1)),pt=at(...c.other.at(-1));
      if(c.risky!=null||key==='distance'){
        g.beginPath();g.arc(...end,k*c.buffer,0,PI*2);
        g.fillStyle=c.risky?'#ff7c6840':'#87ffd921';g.fill();
        g.strokeStyle=c.risky?danger:mint;g.lineWidth=1;g.stroke();
        line(g,c.risky?danger:mint,1.5,[end,pt]);
      }
    }
  }else{
    const p=([x,y])=>at(task.origin.x+x,4*y);
    const unseen=key==='unseen'?task.live.raw:a.cars?.slice(4)||[];
    for(const car of unseen){
      const [x,y]=p(car);
      line(g,gold,1.8,[[x,y-6],[x+5,y],[x,y+6],[x-5,y],[x,y-6]]);
    }
    const points=q=>{
      const pts=q.points.map(p),last=q.points.at(-1);
      if(q.x!==last[0]||q.y!==last[1])pts.push(p([q.x,q.y]));
      return pts;
    };
    for(const q of a.candidates){
      if(!task.plan.includes(q)&&q.points.length>1)line(g,q.margin<0?'#fb8768b8':'#c3e8ff77',1.3,points(q));
    }
    for(const q of task.plan)projected(g,points(q),q.margin<0?danger:q.depth?sky:mint);
  }
}

function vehicle(g,v,cam,w,h,seen,focus){
  const {at}=cam,[x,y]=at(v.x,v.y);
  if(x< -50||x>w+50||y< -50||y>h+65)return;
  const c=cos(v.a),d=sin(v.a);
  const p=(u,b)=>at(v.x+u*c-b*d,v.y+u*d+b*c);
  const poly=(color,pts)=>polygon(g,color,pts.map(pair=>p(...pair)));
  const band=(u,b,l,r,color)=>poly(color,[[u,l],[b,l],[b,r],[u,r]]);
  const body=[[-2.5,-.75],[-2.24,-1],[1.94,-1],[2.5,-.72],[2.5,.72],[1.94,1],[-2.24,1],[-2.5,.75]];
  const color=v.crash?danger:!v.id?'#ffba4b':seen?'#65d5e1':'#a4b6bd';
  const silhouette=body.map(pair=>p(...pair));
  const [fx,fy]=p(2.5,0),[bx,by]=p(-2.5,0),size=hypot(fx-bx,fy-by);
  if(!v.id||focus||v.crash){
    dot(g,v.crash?'#ff766b57':focus?'#86ffe744':'#ffca6044',[x,y],max(8,size*.78));
  }
  path(g,silhouette);g.closePath();g.lineWidth=focus?2.2:1.8;
  g.strokeStyle=v.crash?'#ff9e87':focus?mint:'#102936';g.stroke();
  g.fillStyle=color;g.fill();
  poly('#213842',[[-1.76,-.68],[.87,-.81],[1.48,-.62],[1.48,.62],[.87,.81],[-1.76,.68]]);
  band(-1.04,.65,-.62,.62,color);
  band(-.87,.47,-.56,.56,'#ffffff36');
  for(const side of [-1,1]){
    band(2,2.31,side*.42,side*.77,'#fff4d0');
    band(-2.4,-2.1,side*.37,side*.77,'#ed574b');
  }
  if(v.crash)line(g,'#fdf6db',1.9,[[x-4,y-4],[x+4,y+4],[x,y],[x-4,y+4],[x+4,y-4]]);
}

export function activeRow(task){
  const a=task.action,key=task.live?.key;
  if(key==='ego'||key==='position'||key==='norm'||key==='direction')return 0;
  if(key==='intent')return a.row;
  if(['behind','bypass','neighbor'].includes(key))return task.live.raw[0];
  if(['egoArc','otherArc','distance','conflict'].includes(key))return a.current.id;
  return -1;
}

export function scene(canvas,task){
  let wide=false,guides=true;
  const g=canvas.getContext('2d',{alpha:false});
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const ratio=min(2,window.devicePixelRatio||1);
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    g.setTransform(width/w,0,0,height/h,0,0);
    g.lineJoin='round';g.lineCap='round';g.font='550 10.5px system-ui,sans-serif';
    g.textBaseline='middle';g.textAlign='center';
    const s=task.state,cam=camera(s,w,h,wide);
    grass(g,w,h);
    if(s.ring)ring(g,s,cam);else highway(g,s,cam,w,h,wide);
    const visible=task.origin?.visible||s.visible,focus=activeRow(task);
    if(guides){
      if(task.trail.length>1)line(g,'#fbc264cd',2.6,task.trail.map(pt=>cam.at(...pt)));
      forecast(g,task,cam);
    }
    for(let i=s.cars.length-1;i>=0;i--){
      const v=s.cars[i],row=visible.indexOf(i);
      vehicle(g,v,cam,w,h,row>=0,guides&&row===focus&&row>=0);
    }
    if(guides){
      const labels=[];
      for(const [i,id] of visible.entries()){
        if(!i)continue;
        const v=s.cars[id],[x,y]=cam.at(v.x,v.y);
        if(x<0||x>w||y<0||y>h)continue;
        const side=x>w/2?1:-1;
        for(const [dx,dy] of [[side*17,0],[-side*17,0],[0,-17],[0,17]]){
          const u=x+dx,z=y+dy;
          if(u<10||u>w-10||z<10||z>h-10)continue;
          if(labels.some(([a,b])=>hypot(u-a,z-b)<18))continue;
          if(s.cars.some(q=>q.id!==id&&hypot(u-cam.at(q.x,q.y)[0],z-cam.at(q.x,q.y)[1])<12))continue;
          labels.push([u,z]);
          line(g,'#11262a',1,[[x+dx*.55,y+dy*.55],[u,z]]);
          text(g,i,u,z,i===focus?'#192320':mint,i===focus?mint:'#102727ef');
          break;
        }
      }
    }
  }
  const resize=new ResizeObserver(draw);
  resize.observe(canvas);
  return {draw,close(){resize.disconnect()},map(on){wide=on;draw()},overlay(on){guides=on;draw()}};
}
