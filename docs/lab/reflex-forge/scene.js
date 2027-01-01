// Side elevation. Coordinates are the simulator's own 800 × 500 pixels.
const W=800,H=500,TAU=Math.PI*2;
function path(c,points,fill,stroke,width=1){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function dot(c,x,y,r,col){
  c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=col;c.fill();
}
function box(c,x,y,w,h,fill,r=0,stroke){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  if(stroke){c.lineWidth=1;c.strokeStyle=stroke;c.stroke()}
}
function arrow(c,x,y,X,Y,color,width=2,tip=6){
  const angle=Math.atan2(Y-y,X-x);
  path(c,[[x,y],[X,Y]],null,color,width);
  c.save();c.translate(X,Y);c.rotate(angle);
  path(c,[[0,0],[-tip,-tip*.5],[-tip,tip*.5]],color);c.restore();
}
function grad(c,x,y,endX,endY,...colors){
  const g=c.createLinearGradient(x,y,endX,endY);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
}
function skyline(c){
  c.fillStyle=grad(c,0,0,0,435,'#739fab','#bad1d0','#f7dbaf','#d2c8aa');
  c.fillRect(0,0,W,H);
  const haze=c.createRadialGradient(637,198,15,637,198,280);
  haze.addColorStop(0,'#fff6cbbb');haze.addColorStop(1,'#fff8c500');
  c.fillStyle=haze;c.fillRect(0,0,W,H);dot(c,662,142,35,'#fff7d9');
  for(const [x,y,w] of [[55,79,132],[244,103,90],[495,167,171],[628,171,129],[20,185,224]]){
    c.fillStyle='#fff7e538';c.beginPath();c.ellipse(x+w/2,y,w/2,3,-.018,0,TAU);c.fill();
    c.beginPath();c.ellipse(x+w*.55,y-3,w*.22,5,0,0,TAU);c.fill();
  }
  for(let layer=0;layer<3;layer++){
    let x=-14;
    while(x<820){
      const width=12+Math.abs((x*19+layer*31)%23);
      const y=251+Math.round(56*layer+69*(1+Math.sin(x*1.61803+layer*5))*.5+
          14*Math.sin(x/45+3*layer));
      box(c,x,y,width,H-y,['#a6b4aa66','#8d9e9666','#6a8580a3'][layer]);
      if(width>21)box(c,x+3,y-5,width*.38,5,'#85999150');
      if(layer>0)for(let j=4;j<46;j+=9)box(c,x+3,y+j,width-7,3,'#c6d0b52a');
      x+=width+1;
    }
  }
  // A far quay, a cargo crane and a few containers stay outside the collision layer.
  c.save();c.translate(95,420);const steel='#697f798c';
  path(c,[[-39,0],[-16,-60],[16,-60],[39,0]],null,steel,8);
  path(c,[[-15,-56],[-11,-143],[6,-143],[13,-56]],steel);
  path(c,[[-62,-103],[98,-103],[98,-98],[-62,-90]],steel);
  path(c,[[-55,-98],[-3,-154],[92,-103]],null,steel,2);
  path(c,[[70,-101],[70,-61],[59,-48],[81,-48],[70,-61]],null,steel,1.5);
  box(c,52,-49,37,16,steel);c.restore();
  box(c,0,410,W,90,grad(c,0,410,0,500,'#96ab9e','#546f6e'));
  for(let i=0;i<36;i++)box(c,(i*317)%800,414+(i*83)%52,36+(i*5)%78,1,'#ebddbd61');
  for(let i=0;i<14;i++){
    const x=i*61,y=454+(i*41)%21;
    box(c,x,y,58,32,i%3===0?'#957662':'#526d72',1);
    for(let j=3;j<58;j+=5)box(c,x+j,y+3,2,24,'#314b5240');
  }
  box(c,0,482,W,18,grad(c,0,482,0,500,'#677b7d','#263f49'));
  box(c,0,482,W,2,'#eff0df');
  for(let i=0;i<80;i++)box(c,i*10,493,1,i%5?4:7,'#789398');
}
function stripes(c,x,y,w,h,tint){
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
  box(c,x,y,w,h,tint);
  for(let i=-h;i<w+h;i+=14)path(c,[[x+i,y+h],[x+i+8,y+h],[x+i+15,y],[x+i+7,y]],'#253940');
  c.restore();
}
function barrier(c,r,focus){
  const {x,y,w,h,isGate,userAdded}=r;
  const body=isGate?'#314e5a':userAdded?'#853f30':'#485968';
  const cap=isGate?'#61e2c8':'#ffc567';
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
  box(c,x,y,w,h,grad(c,x,0,x+w,0,'#172f37',body,body,'#19333e'));
  for(let Y=y+6;Y<y+h;Y+=40){
    box(c,x+3,Y,w-6,38,'#11293372',1);
    path(c,[[x+4,Y+36],[x+w-4,Y+2],[x+4,Y+2]],null,body,4);
    dot(c,x+4,Y+4,1.4,'#aec8ca');dot(c,x+w-4,Y+36,1.4,'#aec8ca');
  }
  box(c,x,y,3,h,'#283a43');box(c,x+3,y,2,h,'#99b4b4');box(c,x+w-5,y,3,h,'#678389');
  const floor=y+h>=499;
  for(const Y of isGate?[floor?y:y+h-15]:[y,y+h-15]){
    box(c,x,Y,w,15,'#183844');
    stripes(c,x,Y+3,w,9,cap);
    box(c,x,Y+(Y===y?0:13),w,2,cap);
  }
  if(focus){c.strokeStyle='#fff799';c.lineWidth=4;c.strokeRect(x,y,w,h)}
  c.restore();
}
function pad(c,s,t){
  const {padX:x,padY:y,padW:w,passed}=s;
  c.save();c.translate(x,y);
  const tint=passed?'#64f4bc':'#adffdc';
  box(c,-w/2+5,27,10,H-y,'#1f3c48');box(c,w/2-15,27,10,H-y,'#1f3c48');
  path(c,[[-43,32],[42,79],[42,32],[-43,79]],null,'#384f55',5);
  box(c,-w/2-5,24,w+10,10,'#183b47',2);box(c,-w/2-4,24,w+8,3,tint);
  box(c,-w*.52,-20,w*1.04,34,'#23b78345',3);
  c.strokeStyle='#1b6b5a';c.setLineDash([5,4]);c.strokeRect(-w*.52,-20,w*1.04,34);c.setLineDash([]);
  for(const side of [-1,1]){
    const p=(w/2-3)*side;
    path(c,[[p,-26],[p,24]],null,'#234450',3);dot(c,p,-26,4,tint);
    path(c,[[p-13*side,-10],[p-20*side,-3],[p-13*side,4]],null,'#e7fff0',3);
  }
  box(c,-30,36,60,21,'#153f43',4);
  c.fillStyle=tint;c.font='bold 13px system-ui';c.textAlign='center';c.fillText(t('DROP','送达区'),0,51);
  c.restore();
}
function drone(c,s,ghost,act){
  const {x,y,cargoX:cx,cargoY:cy,step}=s;
  c.save();
  path(c,[[x,y],[cx,cy]],null,ghost?'#752a21':'#0f2633',ghost?1.7:2.7);
  if(!ghost)path(c,[[x+.65,y],[cx+.65,cy]],null,'#b8c8b9',.9);
  dot(c,(x+cx)/2,(y+cy)/2,2.8,'#172936');
  c.save();c.translate(cx,cy);c.rotate(-s.ropeAngle*.3);
  box(c,-10,-10,20,20,ghost?'#fe7f57':'#ee9f36',2,'#432f1b');
  box(c,-9,-9,18,4,'#ffdb8f');box(c,-2,-9,4,18,'#ae5a1c');box(c,3,-2,5,5,'#fff4ce');
  c.restore();
  if(act && !ghost){
    const X=x+act.fx*57,Y=y+act.fy*57;
    arrow(c,x,y,X,Y,'#174456',5,11);arrow(c,x,y,X,Y,'#fafff8',2.7,8);
  }
  c.translate(x,y);c.rotate(s.angle);
  for(const side of [-1,1]){
    const p=side*17;
    path(c,[[side*4,0],[p,-3],[p,-8]],null,'#1d2c30',4);
    c.fillStyle=ghost?'#b74728':'#38525e';c.beginPath();c.ellipse(p,-10,11,2.7,0,0,TAU);c.fill();
    path(c,[[p-10*Math.cos(step),-10],[p+10*Math.cos(step),-10]],null,'#e7ebd9',2);
    path(c,[[side*4,5],[side*8,11],[side*12,11]],null,'#1b333c',2.5);
    dot(c,p,-4,2,side===1?'#fe6145':'#52f4cb');
  }
  box(c,-12,-8,24,16,ghost?'#d8633a':'#ff6b31',5,'#1a3845');
  box(c,-8,-9,17,6,'#fbf4d8',3);box(c,-10,-1,21,7,'#182f3a',3);
  dot(c,5,2,2.3,'#8efff0');dot(c,5,2,1,'#f6fff1');c.restore();
}
function showRays(c,s,index){
  for(const [k,x,y,rays,range] of [['D',s.x,s.y,s.rays,220],['C',s.cargoX,s.cargoY,s.cargoRays,160]]){
    for(const [i,d] of rays.entries()){
      const active=index?.maxDist===range&&index.i===i;
      const a=i*Math.PI/4,len=(active?index.range:d)*range,X=x+len*Math.cos(a),Y=y+len*Math.sin(a);
      path(c,[[x,y],[X,Y]],null,active?'#ff7133':k==='D'?'#056a7eb0':'#a45a07bc',active?3:1.2);
      dot(c,X,Y,active?4:2,active?'#ff7133':k==='D'?'#17495a':'#894612');
    }
  }
}
function trail(c,states,n,key,tint,dashed=false){
  const points=[];
  for(let i=0;i<=n;i+=3)points.push([states[i][key+'X'],states[i][key+'Y']]);
  if(dashed)c.setLineDash([5,5]);
  path(c,points,null,tint,dashed?2.5:2);c.setLineDash([]);
}
export function painter(canvas,t){
  const c=canvas.getContext('2d'),bg=document.createElement('canvas');
  bg.width=1600;bg.height=1000;
  const b=bg.getContext('2d');b.scale(2,2);skyline(b);
  function paint({state:s,states,ghost,rays,draft,focus,goal,action}){
    const scale=Math.min(3,Math.max(1,canvas.clientWidth*(devicePixelRatio||1)/W));
    const w=Math.round(scale*W),h=Math.round(scale*H);
    if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
    c.setTransform(w/W,0,0,h/H,0,0);c.drawImage(bg,0,0,W,H);
    c.lineCap='round';c.lineJoin='round';
    if(s.windX){
      for(let i=0;i<16;i++){
        const Y=25+(i*117)%370;
        const X=(i*197+s.step*s.windX*25+W*2)%W;
        const len=8+Math.abs(s.windX)*650;
        arrow(c,X,Y,X+Math.sign(s.windX)*len,Y,'#ffffffa8',1.5,5);
      }
    }
    pad(c,s,t);
    for(const obs of s.obstacles)barrier(c,obs,focus?.id===obs.id);
    for(const [i,g] of s.gateSnapshots.entries()){
      const x=g.x+g.w/2, y=g.gapY, dir=Math.sign(g.gapVy);
      box(c,x-10,y-g.gapH/2-42,20,20,'#e9f4da',4);
      c.textAlign='center';c.fillStyle='#233d43';c.font='bold 13px system-ui';c.fillText(String(i+1),x,y-g.gapH/2-27);
      arrow(c,x+g.w/2+9,y-12*dir,x+g.w/2+9,y+12*dir,'#266757',2,7);
      path(c,[[x-8,y],[x+8,y]],null,'#1a826a',2);
      if(focus?.id===g.id){
        c.setLineDash([4,6]);path(c,[[x,y-g.gapH/2],[x,y+g.gapH/2]],null,'#176754',1.6);c.setLineDash([]);
      }
    }
    if(rays||focus?.maxDist)showRays(c,s,focus);
    const n=Math.min(states.length-1,s.step);
    trail(c,states,n,'cargo','#77531ea6');
    if(ghost){
      const end=Math.min(s.step,ghost.length-1);
      trail(c,ghost,end,'cargo','#b8532d',true);
      c.save();c.globalAlpha=.6;drone(c,ghost[end],true);c.restore();
    }
    if(Number.isFinite(goal)){
      const x=Math.min(770,s.x+39);
      c.setLineDash([5,4]);path(c,[[s.x,s.y],[x,s.y],[x,goal]],null,'#156576',1.5);c.setLineDash([]);
      path(c,[[x-8,goal],[x+8,goal]],null,'#104556',3);
      dot(c,x,goal,3,'#e4ffec');
    }
    drone(c,s,false,action);
    if(s.done){
      const atDrone=s.reason.startsWith('drone'),x=atDrone?s.x:s.cargoX,y=atDrone?s.y:s.cargoY;
      c.beginPath();c.arc(x,y,18,0,TAU);c.strokeStyle=s.passed?'#10926d':'#dc3c1c';c.lineWidth=3;c.stroke();
    }
    if(draft){
      const {x,y,w,h}=draft;box(c,x,y,w,h,'#77522e85');c.strokeStyle='#733916';c.lineWidth=2;
      c.setLineDash([4,4]);c.strokeRect(x,y,w,h);c.setLineDash([]);
    }
  }
  return paint;
}
