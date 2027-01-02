// Orthographic cutaway of an actual MiniGrid state. No planning or motion model lives here.
const hues=['#e5524b','#25b990','#4589e9','#985dda','#ffc135','#9aa3ad'];
const directions=[[1,0],[0,1],[-1,0],[0,-1]],tau=Math.PI*2;
const shade=(hex,k)=>'rgb('+[1,3,5].map(i=>Math.min(255,Math.max(0,parseInt(hex.slice(i,i+2),16)+k))).join(',')+')';
const decode=v=>Uint8Array.from(atob(v),x=>x.charCodeAt(0));
function normal(f){
  const all=decode(f.board),obs=decode(f.image),lit=new Set([f.x+f.y*f.w]);
  const [dx,dy]=directions[f.dir];
  for(let i=0;i<7;i++)for(let j=0;j<7;j++){
    const x=f.x+(6-j)*dx-(i-3)*dy,y=f.y+(6-j)*dy+(i-3)*dx;
    if(obs[(i*7+j)*3]&&x>=0&&x<f.w&&y>=0&&y<f.h)lit.add(y*f.w+x);
  }
  return {...f,all,obs,lit};
}
export function update(prev,e){
  const next={...prev};
  if(e.frame){
    next.frame=normal(e.frame);
    if(e.mission){next.task=e.mission;next.map=new Uint8Array(e.frame.w*e.frame.h*3)}
    if(e.action!=null){
      next.before=prev.frame;next.last=e.action;next.pending=null;
      next.trail=e.action===2?prev.trail?.slice(1):prev.trail;
      next.stepped=e.cycle;
    }
  }
  if(e.memory){
    const data=prev.map.slice();
    for(const [i,k,c,s] of e.memory)if(i>=0&&i*3<data.length)data.set([k,c,s],i*3);
    const slot=3*(prev.frame.x+prev.frame.w*prev.frame.y);
    if(!data[slot])data.set([1,0,0],slot);
    next.map=data;
  }
  if(e.path){
    Object.assign(next,{trail:e.trail,target:e.target,goal:e.label,plans:e.plans,pending:null,left:e.path.length});
  }
  if(e.action!=null&&!e.frame)next.pending=e.action;
  if(e.left!=null)next.left=e.left;
  if(e.decision)next.decision=e.decision;
  if(e.repeat)next.repeat=e.repeat;
  if(e.jobs)next.jobs=e.jobs;
  return next;
}

export function draw(canvas,e,mode,progress=1){
  if(!e?.state?.frame)return;
  const {state}=e,f=state.frame,first=mode==='eye';
  const box=canvas.getBoundingClientRect(),px=Math.min(2,devicePixelRatio||1);
  const width=box.width,height=box.height;
  if(width<=0||height<=0)return;
  if(canvas.width!==Math.round(width*px)||canvas.height!==Math.round(height*px)){
    canvas.width=Math.round(width*px);canvas.height=Math.round(height*px);
  }
  const c=canvas.getContext('2d');
  c.setTransform(px,0,0,px,0,0);c.clearRect(0,0,width,height);
  const w=first?7:f.w,h=first?7:f.h;
  const ax=first?0:Math.min(.28,.12+(width/height-1)*.082),u=Math.cos(ax),v=Math.sin(ax);
  const k=first?.85:Math.max(.58,Math.min(.79,(height-.01)/width*(w*u+h*v)/(h*u+w*v)));
  const unit=Math.min((width-12)/(w*u+h*v+.52),(height-5)/((h*u+w*v)*k+1.08));
  const Z=first?.29:.64;
  c.translate(width/2,height/2+unit*.14);c.scale(unit,unit);
  const pt=(x,y,z=0)=>[(x-w/2)*u-(y-h/2)*v,((x-w/2)*v+(y-h/2)*u)*k-z*Z];
  function line(xys,stroke,l=.036,close=false,fill){
    c.beginPath();xys.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(close)c.closePath();
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=l;c.stroke()}
  }
  const poly=(xys,fill,stroke,l)=>line(xys,stroke,l,true,fill);
  const oval=(x,y,a,b,fill,stroke,l=.03)=>{
    c.beginPath();c.ellipse(x,y,a,b,0,0,tau);
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.lineWidth=l;c.strokeStyle=stroke;c.stroke()}
  };
  function rect(x,y,a,b,r,color){
    c.beginPath();c.roundRect(x,y,a,b,r);c.fillStyle=color;c.fill();
  }
  function prism(x,y,a,b,z,h,cap,front,right,border){
    const base=[[x,y],[x+a,y],[x+a,y+b],[x,y+b]],d=base.map(p=>pt(...p,z)),r=base.map(p=>pt(...p,z+h));
    poly([r[1],d[1],d[2],r[2]],right);
    poly([r[2],d[2],d[3],r[3]],front);
    poly(r,cap,border,.016);
    return r;
  }
  function cell(x,y){
    if(x<0||y<0||x>=w||y>=h)return [0,0,0];
    if(first&&x===3&&y===6)return [1,0,0];
    const data=first?f.obs:mode==='map'?state.map:f.all,j=(first?x*7+y:y*w+x)*3;
    return data.subarray(j,j+3);
  }
  c.lineCap='round';c.lineJoin='round';
  c.save();
  c.shadowColor='#061613b0';c.shadowBlur=10*px;c.shadowOffsetY=6*px;
  prism(-.035,-.035,w+.07,h+.07,-.28,.245,'#516967','#263c3d','#344a47');
  c.restore();
  const cells=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const [type,col,s]=cell(x,y),i=x+y*w,active=first||f.lit.has(i);
    const color=!type?'#304542':active?'#f2edd8':mode==='map'?'#a7b7ae':'#bcc7bc';
    const top=prism(x+.013,y+.013,.974,.974,-.04,.04,color,'#948d7e','#a89f88');
    if(!type){
      const [a,b]=pt(x+.5,y+.5);oval(a,b,.036,.031,'#6c8479');continue;
    }
    if(active&&!first&&type!==2){
      for(const [j,[dx,dy]] of directions.entries()){
        if(f.lit.has(i+dx+w*dy))continue;
        line([top[(j+1)%4],top[(j+2)%4]],'#309f87',.045);
      }
    }
    if(type>=2)cells.push({x,y,type,col,s,active,depth:x*v+y*u});
    if(type===2&&y<h-1&&cell(x,y+1)[0]===1){
      poly([pt(x,y+1),pt(x+1,y+1),pt(x+1.12,y+1.18),pt(x+.12,y+1.18)],'#53655c45');
    }
  }
  const centre=i=>pt(i%w+.5,Math.floor(i/w)+.5,.04);
  if(!first&&state.trail?.length>1){
    c.setLineDash([.15,.12]);
    line(state.trail.map(centre),'#1e7c72',.078);
    c.setLineDash([]);
  }
  if(!first&&state.target>=0&&state.target<w*h&&(state.left||e.last)){
    const [x,y]=centre(state.target);
    oval(x,y,.46,.46*k,'#ff813e2c','#f4652e',.056);
  }
  function shadow(x,y,size=.36){const [m,n]=pt(x+.54,y+.56);oval(m,n,size,size*k*.80,'#1c302f40')}
  function wall({x,y,active}){
    const exterior=x===0||y===0||x===w-1||y===h-1;
    const top=active?'#82989f':'#667f83';
    const l=first?.55:y===h-1?.28:exterior?.68:.6;
    const points=prism(x+.013,y+.013,.975,.975,0,l,top,active?'#47626d':'#38555c','#344b58','#374f55');
    line(points.slice(1),'#acc4c985',.027);
    if(exterior&&y<h-1)line([pt(x+.2,y+.23,l+.01),pt(x+.8,y+.23,l+.01)],'#b8ccc854',.037);
  }
  function door({x,y,col,s}){
    const xwall=cell(x+1,y)[0]===2||cell(x-1,y)[0]===2;
    const color=hues[col];
    const cube=(a,b,d,e,z,h,shade)=>xwall
      ?prism(x+a,y+b,d,e,z,h,...shade):prism(x+b,y+a,e,d,z,h,...shade);
    const edge=['#cdcdbb','#3c5058','#273a41'];
    cube(.02,.33,.96,.34,0,.055,edge);
    for(const off of [.02,.86])cube(off,.34,.12,.32,.055,.98,edge);
    const c3=[shade(color,37),shade(color,-12),shade(color,-23)];
    if(s===0)cube(.13,.44,.11,.69,.05,.86,c3);
    else{
      cube(.13,.43,.74,.16,.055,.89,c3);
      const [u,v]=pt(x+.52,y+.56,.66);
      c.save();c.translate(u,v);
      if(s===2){
        oval(0,-.065,.074,.095,null,'#142e32',.09);
        oval(0,-.065,.074,.095,null,'#fff8db',.04);
        rect(-.142,-.054,.284,.236,.046,'#17373d');
        rect(-.115,-.037,.23,.186,.031,'#fff6cf');oval(0,.044,.036,.043,'#25363a');
      }else oval(.06,.045,.052,.052,'#ffedbc','#303b41',.021);
      c.restore();
    }
  }
  function object({x,y,col,type,s,active}){
    if(type===2)return wall({x,y,active});
    if(type===4)return door({x,y,col,s});
    const color=hues[col],[a,b]=pt(x+.5,y+.5);
    if(type===5){
      shadow(x,y,.31);
      c.save();c.translate(a,b-.13);c.rotate(-.51);
      line([[-.11,0],[.3,0],[.3,.115]],'#18353f',.142);
      line([[.148,0],[.148,.105]],'#18353f',.128);
      oval(-.195,0,.16,.16,null,'#18353f',.138);
      line([[-.11,0],[.3,0],[.3,.115]],color,.091);
      line([[.148,0],[.148,.105]],color,.075);
      oval(-.195,0,.16,.16,null,color,.088);
      line([[-.125,-.133],[-.19,-.15],[-.274,-.13]],'#ffffffad',.024);
      c.restore();
    }else if(type===6){
      shadow(x,y,.33);
      const g=c.createRadialGradient(a-.143,b-.35,.022,a,b-.23,.35);
      g.addColorStop(0,shade(color,73));g.addColorStop(.42,color);g.addColorStop(1,shade(color,-58));
      oval(a,b-.217,.314,.314,g,'#2737474f',.025);oval(a-.097,b-.365,.075,.043,'#ffffffab');
    }else if(type===7){
      shadow(x,y,.45);
      prism(x+.18,y+.18,.64,.64,.02,.54,color,shade(color,-25),shade(color,-43));
      prism(x+.155,y+.155,.69,.69,.51,.095,shade(color,26),color,shade(color,-18),'#443a3235');
      poly([pt(x+.424,y+.155,.62),pt(x+.576,y+.155,.62),pt(x+.576,y+.846,.62),pt(x+.424,y+.846,.62)],'#fff4caca');
      poly([pt(x+.424,y+.849,.62),pt(x+.576,y+.849,.62),pt(x+.576,y+.849,.38),pt(x+.424,y+.849,.38)],'#efd8a9de');
    }else if(type===8){
      oval(a,b,.4,.4*k,'#21b188','#efffcf',.035);
    }
  }
  const prev=!first&&progress<1?state.before:null;
  const x=first?3:prev?prev.x+(f.x-prev.x)*progress:f.x,y=first?6:prev?prev.y+(f.y-prev.y)*progress:f.y;
  const dir=first?3:prev?prev.dir+((f.dir-prev.dir+6)%4-2)*progress:f.dir;
  cells.push({x,y,type:100,depth:x*v+y*u+.02});
  cells.sort((a,b)=>a.depth-b.depth);
  for(const base of cells){
    if(base.type!==100){object(base);continue}
    const [m,n]=pt(x+.5,y+.5),theta=dir*Math.PI/2+ax,dx=Math.cos(theta),dy=Math.sin(theta);
    shadow(x,y,.43);
    c.save();c.translate(m,n);
    const arrow=(r,o)=>[r*dx-o*dy,k*(r*dy+o*dx)];
    poly([arrow(.68,0),arrow(.4,-.16),arrow(.4,.16)],'#ec5c2a','#f8f6de',.04);
    c.translate(0,-.055);
    for(const a of [-.22,.115])rect(a,-.197,.113,.23,.05,'#1b3641');
    rect(-.246,-.393,.492,.367,.115,'#213c45');rect(-.216,-.4,.432,.299,.106,'#fb8646');
    for(const a of [-.328,.215])rect(a,-.339,.116,.221,.046,'#fafbf1');
    rect(-.344,-.78,.688,.529,.204,'#233d47');
    rect(-.325,-.786,.646,.496,.189,'#f7f9f1');
    if(dy>-.62){
      c.save();c.translate(dx*.136,dy*.064-.525);c.scale(1-.33*Math.abs(dx),1);
      rect(-.259,-.13,.518,.267,.123,'#123540');
      for(const a of [-.096,.096])oval(a,0,.042,.064,'#79efd2');
      c.restore();
    }else rect(-.16,-.56,.32,.067,.032,'#bbc7ca');
    oval(0,-.755,.087,.041,'#ff763a');
    if(f.bag[0]>1){
      const tint=hues[f.bag[1]];
      oval(.266,-.185,.12,.122,tint,'#243c3e',.025);
      if(f.bag[0]===5)oval(.266,-.184,.05,.05,'#243c3e');
    }
    c.restore();
  }
}
