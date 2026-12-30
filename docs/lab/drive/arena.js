// Original top-down survey drawing. Neither of these canvases is read by the
// controller. The optical input comes exclusively from camera.wasm.
import {average,split} from './engine.js';

const {PI,sin,cos,min,max,floor,hypot}=Math;
const cyan='#67f4ed',orange='#ffa961',cream='#f7f1d6',ink='#10232a';
const line=(g,points,color,width)=>{
  if(points.length<2)return;
  g.strokeStyle=color;g.lineWidth=width;
  g.beginPath();for(const p of points)g.lineTo(...p);g.stroke();
};
function polygon(g,points,fill){
  g.fillStyle=fill;
  g.beginPath();for(const p of points)g.lineTo(...p);g.closePath();g.fill();
}
function dot(g,x,y,r,fill){
  g.fillStyle=fill;
  g.beginPath();g.arc(x,y,r,0,2*PI);g.fill();
}
function box(g,x,y,w,h,color,r=0){
  g.fillStyle=color;
  if(!r){g.fillRect(x,y,w,h);return}
  g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
}
function fit(canvas){
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(!width||!height)return;
  const factor=min(2.5,max(1,window.devicePixelRatio||1));
  const w=Math.round(width*factor),h=Math.round(height*factor);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const g=canvas.getContext('2d',{alpha:false});
  g.setTransform(w/width,0,0,h/height,0,0);
  g.lineCap=g.lineJoin='round';
  return {g,width,height};
}

function ribbon(points){
  const path=new Path2D();
  for(const p of points)path.lineTo(p[0],p[1]);
  path.closePath();return path;
}
function survey(map){
  const road=new Path2D();
  const edges=[0,1].map(i=>ribbon(map.tiles.map(t=>t.pavement[i])));
  const x=map.path.map(p=>p[2]),y=map.path.map(p=>p[3]);
  const center=ribbon(map.path.map(p=>p.slice(2)));
  const tireLines=[-1.2,1.2].map(d=>ribbon(map.path.map(([,a,x,y])=>[x+d*cos(a),y+d*sin(a)])));
  for(const t of map.tiles)road.addPath(ribbon(t.pavement));
  return {map,road,edges,center,tireLines,x:(min(...x)+max(...x))/2,y:(min(...y)+max(...y))/2,
    span:max(max(...x)-min(...x),max(...y)-min(...y))};
}

// Stable landscape detail in world coordinates. Does not consume the track RNG.
function land(g,x,y,r){
  const fract=t=>t-floor(t);
  for(let i=floor((x-r)/7);i<=(x+r)/7;i++)for(let j=floor((y-r)/7);j<=(y+r)/7;j++){
    const z=fract(sin(12.21*i+5.89*j)*7812.254);
    const u=(i+fract(z*511))*7,v=(j+fract(z*91))*7;
    dot(g,u,v,1.5+z*3,'#47745230');
    if(z<.27){
      const s=1.1+2*z;
      dot(g,u+.42,v-.55,1.21*s,'#16282f6b');
      dot(g,u,v,1.18*s,'#193d39');
      dot(g,u-.15,v+.25,1.02*s,z<.15?'#2f6751':'#538155');
      dot(g,u-.35,v+.48,.68*s,z<.15?'#478459':'#76a064');
      dot(g,u-.53,v+.53,.32*s,'#cbd5836b');
    }else{
      for(let k=0;k<3;k++){
        const a=u+fract(z*15*k),b=v+fract(z*32*k);
        line(g,[[a,b],[a+.15+z*.3,b+.18]],'#90ac664f',.14);
      }
    }
  }
}
function ground(g,s,b){
  const stroke=(path,color,width)=>{g.strokeStyle=color;g.lineWidth=width;g.stroke(path)};
  for(const edge of b.edges)stroke(edge,'#203d3890',3.15);
  for(const edge of b.edges)stroke(edge,'#9b9171',2.25);
  g.fillStyle='#3d4c56';g.fill(b.road);
  stroke(b.road,'#3d4c56',.075);
  for(const p of b.tireLines)stroke(p,'#33434e94',.72);
  for(const edge of b.edges){
    stroke(edge,'#2a3841',.68);
    stroke(edge,'#bac7bd',.23);
  }
  for(const [i,t] of s.map.tiles.entries()){
    if(t.border)polygon(g,t.border,i%2?'#e27850':'#f1ddaa');
  }
  // The timing stripe marks the start sensor. It is absent from policy input.
  g.save();g.translate(s.map.x,s.map.y);g.rotate(s.map.yaw);
  for(let i=0;i<24;i++)for(let j=0;j<2;j++)if((i+j)%2)
    box(g,(i-12)*.54,j*.54,.54,.54,'#c3cbd182');
  g.restore();
}

function racer(g,task){
  const v=task.state.state;
  const wheel=task.rows[task.live?.line]?.fn==='tire'?task.live.raw[0]:-1;
  const brake=task.state.command[2]>0;
  g.save();g.translate(v[0],v[1]);g.rotate(v[2]);
  box(g,-1.17,-2.52,2.66,5.1,'#15252bab',.53);
  for(const z of [-1.64,1.6]){
    line(g,[[-1.1,z],[1.1,z]],'#151f25',.20);
    line(g,[[-1.1,z],[1.1,z]],'#a6a5a3',.066);
  }
  g.restore();
  for(let i=0;i<4;i++){
    const j=6+10*i;
    g.save();g.translate(v[j],v[j+1]);g.rotate(v[j+2]);
    if(i===wheel)box(g,-.43,-.70,.86,1.4,'#fbf89c',.17);
    box(g,-.28,-.54,.56,1.08,'#101921',.09);
    box(g,-.195,-.47,.39,.94,'#1c2c35',.06);
    for(const q of [-.1,.1])box(g,q-.018,-.45,.036,.90,'#0d151c');
    box(g,-.23,.12,.46,.075,'#45515b');
    g.restore();
  }
  g.save();g.translate(v[0],v[1]);g.rotate(v[2]);
  const side=[[-.91,-1.89],[-1.04,-.67],[-.93,.15],[-.55,.63],[-.36,2.09],[.36,2.09],
    [.55,.63],[.93,.15],[1.04,-.67],[.91,-1.89]];
  polygon(g,side,'#af412d');
  polygon(g,side.map(([x,y])=>[x*.9-.05,y+.085]),'#ff7440');
  polygon(g,[[-.66,-1.45],[-.59,.25],[-.32,.88],[.32,.88],[.59,.25],[.66,-1.45]],'#e8e9df');
  box(g,-.47,-1.33,.94,1.78,'#243947',.39);
  box(g,-.37,-.28,.74,.61,'#4c7584',.21);
  box(g,-.32,-1.2,.64,.34,'#162a33',.14);
  box(g,-.45,-.85,.90,.62,'#fcf5dd',.18);
  box(g,-.21,.78,.42,1.32,'#ffcf77',.09);
  box(g,-1.20,2.2,2.40,.40,'#fae8c5',.06);
  box(g,-.92,2.2,1.84,.13,'#db5531');
  box(g,-1,-2.4,2,.53,'#a42d25',.08);
  box(g,-1,-2.31,2,.25,'#ff8744');
  for(const d of [-1,1]){
    box(g,d*.87-.13,2.21,.26,.25,'#fffefa',.06);
    box(g,d*.7-.18,-2.39,.36,.16,brake?'#fff89c':'#700f26',.03);
    if(brake)dot(g,d*.7,-2.42,.29,'#ff463278');
  }
  g.restore();
}

// Invert the same affine camera used by capture(). Centers here denote the
// nominal 96 x 96 pixel footprints. The sampler keeps integer bin boundaries.
export function pixelPoint(origin,col,row){
  const {pose:[x,y,a],clock}=origin;
  const z=.6*max(0,1-clock)+2.7*6*min(1,clock);
  const u=((col+.5)*1000/96-500)/z,v=(600-(row+.5)*800/96)/z;
  return [x+u*cos(a)-v*sin(a),y+v*cos(a)+u*sin(a)];
}
function trace(g,task,overview,scale){
  const rows=task.action?.rows;
  if(!rows?.length)return;
  const points=[],means=[];
  for(const row of rows){
    const point=x=>pixelPoint(task.origin,x,row.y);
    const current=row===rows.at(-1)&&task.rows[task.live?.line]?.fn==='trace';
    if(!overview){
      if(current)line(g,[point(0),point(94)],'#ffedac72',.19);
      for(const interval of row.bands||[]){
        const use=interval===row.choice;
        line(g,interval.map(point),current?(use?cyan:'#f99263'):(use?'#57bfc054':'#fa915b82'),current?.28:.13);
      }
    }
    if(row.mid!=null){
      const p=point(row.mid);points.push(p);
      if(!overview)dot(g,...p,current?.36:.15,cyan);
      if(split(row)){
        const q=point(average(row));
        means.push(q);if(!overview){dot(g,...q,current?.42:.21,orange);if(current)line(g,[q,p],'#ffb764',.12)}
      }
    }
  }
  if(!overview){
    line(g,means,'#ffa961b5',.14);
    line(g,points,'#063444bd',.50);
  }
  line(g,points,cyan,max(.23,1.65/scale));
}
function mini(g,width,height,b,s){
  const side=max(65,min(110,width*.31,height*.3));
  g.save();g.translate(0,height-side-55);
  const k=(side-19)/b.span;
  box(g,9,9,side,side,'#0e2128e8',10);
  g.save();g.translate(9+side/2,9+side/2);g.scale(k,-k);g.translate(-b.x,-b.y);
  g.strokeStyle='#839ca3';g.lineWidth=2.4/k;g.stroke(b.center);
  g.strokeStyle=cyan;g.beginPath();
  for(let i=0;i<s.map.n;i++)if(s.flags[i]&1){
    const a=s.map.path.at(i-1),b=s.map.path[i];
    g.moveTo(a[2],a[3]);g.lineTo(b[2],b[3]);
  }
  g.stroke();
  dot(g,s.map.x,s.map.y,2.4/k,cream);
  dot(g,s.state[0],s.state[1],4.5/k,ink);
  dot(g,s.state[0],s.state[1],3.2/k,'#ff8752');
  g.restore();g.restore();
}
function scene(canvas,task,b,overview,guides){
  const size=fit(canvas);if(!size)return;
  const {g,width,height}=size;
  const s=task.state,[x,y,a]=s.state;
  const scale=overview?min(width,height)/(b.span+42):min(width/42,height/42);
  box(g,0,0,width,height,'#426a4f');
  g.save();
  g.translate(width*.5,height*(overview?.5:.76));g.scale(scale,-scale);
  if(overview)g.translate(-b.x,-b.y);
  else{
    g.rotate(-a);g.translate(-x,-y);
    land(g,x,y,hypot(width,height)/scale);
  }
  ground(g,s,b);
  const trail=task.trail.map(p=>[p[0],p[1]]);
  line(g,trail,'#ffb376a5',max(.20,1.7/scale));
  if(guides)trace(g,task,overview,scale);
  if(overview){
    g.save();g.translate(x,y);g.rotate(a);
    const r=1/scale;
    dot(g,0,0,r*8,ink);
    polygon(g,[[-4*r,-4*r],[0,7*r],[4*r,-4*r]],'#ff8752');g.restore();
  }else racer(g,task);
  g.restore();
  if(!overview)mini(g,width,height,b,s);
  canvas.dataset.pose=[x,y,a].join(',');
  canvas.dataset.sensor=task.action?.t??0;
}

const paint=Array.from({length:256},(_,i)=>'rgb('+floor(.44*i)+','+i+','+floor(.52*i+18)+')');
function sensor(canvas,task,guides){
  const size=fit(canvas);if(!size)return;
  const {g,width,height}=size,a=task.action;
  const u=width/48,v=height/19;
  const x=col=>(col/2+.5)*u,y=j=>(18.5-j)*v;
  const data=a?.pixels??task.state.observation;
  for(let j=0;j<19;j++)for(let i=0;i<48;i++)
    box(g,i*u,(18-j)*v,u+.4,v+.4,paint[data[j*48+i]]);
  const rows=a?.rows||[];
  const points=[];
  const scanning=task.rows[task.live?.line]?.fn==='trace';
  const dotSize=min(2.2,u*.52);
  if(guides)for(const row of rows){
    const h=y(row.index),live=scanning&&row===rows.at(-1);
    if(live)box(g,0,h-v*.5,width,v,'#fffecd8f');
    for(const band of row.bands||[]){
      const active=band===row.choice;
      box(g,x(band[0])-u*.5,h-v*.43,(1+(band[1]-band[0])/2)*u,v*.86,
        active?'#073a4bca':row.near?.includes(band)?'#704439b3':'#5e3521d1');
    }
    if(row.mid!=null){
      if(split(row)){
        const q=x(average(row));
        dot(g,q,h,dotSize+1.2,'#56331af0');dot(g,q,h,dotSize,orange);
      }
      points.push([x(row.mid),h]);
    }
  }
  line(g,points,'#004951',4);line(g,points,cyan,1.6);
  for(const p of points)dot(g,...p,dotSize*.87,cyan);
  if(guides&&scanning&&points.length&&rows.at(-1)?.mid!=null)dot(g,...points.at(-1),dotSize+1,cream);
  canvas.dataset.frame=a?.pixels?a.t:task.state.t;
  canvas.dataset.count=points.length;
  canvas.dataset.scan=scanning?rows.at(-1)?.y??'':'';
}

export function arena(canvas,eye,task){
  let map,overview=false,guides=true;
  function draw(){
    if(map?.map!==task.state.map)map=survey(task.state.map);
    scene(canvas,task,map,overview,guides);
    sensor(eye,task,guides);
  }
  const resize=new ResizeObserver(draw);
  resize.observe(canvas);resize.observe(eye);
  return {draw,close(){resize.disconnect()},
    map(on){overview=on;draw()},overlay(on){guides=on;draw()}};
}
