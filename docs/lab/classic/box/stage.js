// Original side views in world coordinates. Every link is drawn at its
// Box2D transform. Rendering does not step the world or consume its RNG.
const {min,max,abs,cos,sin,floor,PI}=Math;
const ink='#13232c',ice='#9cf6dd',orange='#f26433';
const frac=n=>n-floor(n);
const rand=i=>frac(sin(i*31.123+6.71)*4279.42);
function polygon(g,points,color,edge,line=.025){
  g.beginPath();
  for(const p of points)g.lineTo(...p);
  g.closePath();
  if(color){g.fillStyle=color;g.fill()}
  if(edge){g.lineWidth=line;g.strokeStyle=edge;g.stroke()}
}
function stroke(g,pts,color,line){
  g.beginPath();
  for(const p of pts)g.lineTo(...p);
  g.lineWidth=line;g.strokeStyle=color;g.stroke();
}
function oval(g,x,y,a,b,color){
  g.beginPath();g.ellipse(x,y,a,b,0,0,2*PI);
  g.fillStyle=color;g.fill();
}
function dot(g,x,y,r,color){oval(g,x,y,r,r,color)}
function rect(g,x,y,w,h,color){
  g.fillStyle=color;g.fillRect(x,y,w,h);
}
function ramp(g,x,y,u,v,colors){
  const r=g.createLinearGradient(x,y,u,v);
  colors.forEach((color,i)=>r.addColorStop(i/(colors.length-1),color));
  return r;
}
function glow(g,x,y,r,color){
  const p=g.createRadialGradient(x,y,0,x,y,r);
  p.addColorStop(0,color);p.addColorStop(1,color.slice(0,7)+'00');
  dot(g,x,y,r,p);
}
function pivot(g,x,y,r,color){
  dot(g,x,y,r,ink);
  dot(g,x,y,r*.81,ramp(g,x,y+r,x,y-r,['#eff5f1','#8b9ba0','#45505c']));
  dot(g,x,y,r*.6,ink);
  dot(g,x,y,r*.4,color);
  dot(g,x-.08*r,y+.12*r,r*.2,'#ffffff65');
}
function body(g,pose,k){
  g.translate(pose[k*3],pose[k*3+1]);
  g.rotate(pose[k*3+2]);
}
function floorAt(env,x){
  const u=x/(env.key==='lunar'?2:14/30);
  const i=max(0,min(env.terrain.length-2,floor(u)));
  return env.terrain[i]+(env.terrain[i+1]-env.terrain[i])*max(0,min(1,u-i));
}
function mountain(g,w,h,x,height,size,seed,fill,lit){
  const step=size*h,offset=x*step;
  const a=floor(offset/step)-2,b=a+Math.ceil(w/step)+4;
  const pts=[];
  for(let i=a;i<=b;i++){
    const left=i*step-offset,top=h*(height+size*(rand(i+seed)-.54)*1.17);
    const last=pts.at(-1);
    if(last){
      const mid=last[1]*.6+top*.4;
      pts.push([left-step*.58,mid+(rand(i+seed+4)-.5)*step*.26]);
    }
    pts.push([left,top]);
  }
  polygon(g,[[pts[0][0],h],...pts,[pts.at(-1)[0],h]],fill);
  for(let i=1;i<pts.length-1;i++){
    const [x,y]=pts[i];
    if(pts[i-1][1]<=y)continue;
    polygon(g,[pts[i-1],[x,y],[x-.09*step,y+.17*step],[x-.06*step,y+.19*step],
      [x-.48*step,y+.61*step]],lit);
  }
}
function night(g,w,h,x){
  rect(g,0,0,w,h,ramp(g,0,0,0,h,['#070e20','#16283d','#6c6776']));
  for(let i=0;i<w*h/920;i++){
    const u=frac(rand(i*22)-x*.001),v=rand(i*23+8);
    dot(g,u*w,v*h,.3+.65*rand(i),i%4?'#acd5f182':'#fffbed');
  }
  const r=min(w*.10,h*.17),cx=w*.185-x*.9,cy=.27*h;
  glow(g,cx,cy,r*1.42,'#7ebcff55');
  dot(g,cx,cy,r,'#aadcf5');
  g.save();g.clip();
  g.translate(cx,cy);g.rotate(-.31);
  rect(g,-r,-r,2*r,2*r,ramp(g,-r,-r,r,r,['#c7fbff','#5ab1cc','#396486','#131f35']));
  for(let i=0;i<38;i++){
    const y=(rand(83*i)-.5)*2*r,x=(rand(59*i)-.5)*2*r;
    oval(g,x,y,r*(.05+.5*rand(41*i)),r*(.01+.056*rand(i+13)),i%3?'#f4f4e450':'#2088ac83');
  }
  dot(g,r*.38,r*.52,r*1.24,ramp(g,-.6*r,-.6*r,.3*r,.35*r,['#1023436e','#101f35ed','#111f35']));
  g.restore();
  mountain(g,w,h,x*.038,.615,.28,77,'#374053','#506078');
  mountain(g,w,h,x*.078,.71,.19,13,'#282d44','#3f455c');
}
function morning(g,w,h,x){
  rect(g,0,0,w,h,ramp(g,0,0,0,h,['#488992','#b5cfc1','#ffe7b7','#d6b88b']));
  const cx=.76*w-.11*x,cy=.32*h;
  glow(g,cx,cy,h*.6,'#ffe6acdf');
  dot(g,cx,cy,h*.103,'#fff6d6');
  for(let i=0;i<14;i++){
    const shift=frac(rand(i+153)-x*.0035);
    const px=shift*(w+260)-130,py=(.12+.32*rand(i*37))*h;
    oval(g,px,py,h*.32*rand(i+1),h*.012,'#fff8dd5a');
    oval(g,px+.09*h,py+.017*h,h*.13*rand(i+3),h*.005,'#fff6db50');
  }
  mountain(g,w,h,x*.04,.497,.28,18,'#92a99d','#d8d4ac');
  mountain(g,w,h,x*.088,.62,.245,45,'#608d87','#9cae94');
  mountain(g,w,h,x*.25,.738,.133,12,'#396662','#577c68');
  for(let i=0;i<w/9+12;++i){
    const p=i+floor(x*2),u=(i-frac(x*2))*9;
    const v=(.71+.048*sin(p*.3))*h,z=h*(.065+.092*rand(p));
    polygon(g,[[u-z*.25,v+z*.42],[u,v-z],[u+z*.24,v+z*.42]],'#31595499');
  }
}
function ground(g,env,left,right,pad){
  const interval=pad?2:14/30,pts=[];
  const first=max(0,floor(left/interval)),last=min(env.terrain.length-1,Math.ceil(right/interval));
  for(let i=first;i<=last;++i)pts.push([i*interval,env.terrain[i]]);
  const below=-24,color=pad?'#2c3245':'#443c38';
  if(!pts.length)return;
  if(left<0)pts.unshift([left,env.terrain[0]]);
  if(right>pts.at(-1)[0])pts.push([right,pts.at(-1)[1]]);
  polygon(g,[[left,below],...pts,[right,below]],color);
  for(let i=1;i<pts.length;++i){
    const [a,y]=pts[i-1],[b,z]=pts[i],r=rand(floor(a*32));
    const center=(b+a)*.5;
    polygon(g,[[a,y],[b,z],[center,(y+z)/2-r*.53-.17],[a,y-.21]],pad?'#414758':'#665646');
    polygon(g,[[a,y],[b,z],[a+.045,y-.14]],pad?'#7a7c86':'#9c8158');
  }
  for(let i=floor(left*6);i<right*6;i++){
    const x=i/6,y=floorAt(env,x),r=rand(i);
    if(pad){
      const z=y-.34-1.6*rand(i+9);
      if(i%5===0){
        oval(g,x,z,r*.32,.069*r,'#717081');
        oval(g,x-.025,z+.02,r*.32,.067*r,'#191f31');
      }else dot(g,x,z,r*.033,'#666879');
    }else{
      dot(g,x,y-.2-r,rand(6*i)*.042,'#252c2c87');
      if(i%3)stroke(g,[[x,y],[x+.06,y+.075*r]],'#536a41',.02);
    }
  }
  stroke(g,pts,pad?'#aaa8ac':'#4c643d',pad?.055:.135);
  stroke(g,pts,pad?'#e8d1b3':'#d4cd80',.034);
}
function pad(g,env){
  const y=env.terrain[5];
  rect(g,8,y-.175,4,.17,'#1b2734');
  rect(g,8,y-.083,4,.082,'#a2b4bc');
  rect(g,8.52,y-.044,2.96,.041,ice);
  for(let i=0;i<2;i++){
    const x=i?12:8,dir=i?1:-1;
    rect(g,x-.018,y,.036,.66,'#dfddd6');
    polygon(g,[[x,y+.47],[x,y+.68],[x+.35*dir,y+.61],[x+.26*dir,y+.48]],orange);
    rect(g,x-.1,y-.05,.2,.11,'#ffd093');
    glow(g,x,y+.06,.33,'#ffbe5aba');
    for(let j=0;j<3;j++){
      const u=x-dir*(.16+j*.13);
      stroke(g,[[u,y-.14],[u-.04*dir,y-.04]],'#ffc260',.057);
    }
  }
}
function markers(g,env,left,right,s){
  const start=14/30*10,finish=14/30*190;
  for(let i=1;i<=9;i++){
    const x=i===9?finish:start+10*i;
    if(x<left-.6||x>right+.6)continue;
    const y=floorAt(env,x);
    g.save();g.translate(x,y);g.scale(1/s,-1/s);
    const label=i===9?'◆':String(10*i)+' m',width=38;
    rect(g,-1,-30,2,30,'#d8e5c3');
    rect(g,-width/2,-41,width,16,i===9?'#c4572a':'#244341');
    g.fillStyle='#f6f5da';g.font='500 10px ui-monospace,monospace';
    g.textAlign='center';g.fillText(label,0,-29);g.restore();
  }
}
function flame(g,x,y,angle,flicker,size){
  g.save();g.translate(x,y);g.rotate(angle);g.scale(size,size);
  glow(g,0,-.25,.71,'#ffac55ad');
  polygon(g,[[-.135,0],[-.09,-.36],[0,-.65-.22*flicker],[.08,-.4],[.135,0]],
    ramp(g,0,0,0,-.8,['#fffaaf','#ff9756','#f4552a16']));
  polygon(g,[[-.078,0],[0,-.35-flicker*.18],[.078,0]],'#f9fff2');
  g.restore();
}
function craft(g,env){
  const p=env.pose;
  const dir=env.action===1?1:-1;
  for(let i=1;i<=2;i++){
    g.save();body(g,p,i);
    const hit=env.state[5+i],sign=i===1?-1:1;
    stroke(g,[[0,0],[sign*.67,.6]],ink,.11);
    stroke(g,[[0,0],[sign*.67,.6]],'#efab53',.063);
    stroke(g,[[0,.19],[sign*.43,.51]],'#c6d7df',.042);
    rect(g,-.064,-.236,.128,.49,ink);
    rect(g,-.043,-.144,.086,.33,'#d3dce1');
    rect(g,-.1,-.268,.2,.083,hit?ice:'#db9050');
    if(hit)glow(g,0,-.24,.26,'#78fbe473');
    g.restore();
  }
  g.save();body(g,p,0);
  if(env.action===2)flame(g,0,-.43,0,rand(env.steps),1);
  else if(env.action)flame(g,.51*dir,.3,dir*PI/2,rand(env.steps),.64);
  polygon(g,[[-.12,-.27],[.12,-.27],[.195,-.441],[-.195,-.441]],'#74889b',ink);
  polygon(g,[[-14/30,17/30],[14/30,17/30],[17/30,0],[17/30,-10/30],[-17/30,-10/30],[-17/30,0]],
    ramp(g,-.55,0,.55,0,['#ffedd0','#f7f8f2','#b8c9d2','#8296ae']),ink,.036);
  rect(g,-.558,-.285,1.116,.238,'#ce7133');
  for(let i=-3;i<=3;i++)rect(g,i*.15-.012,-.283,.024,.22,'#fcc772');
  rect(g,-.58,-.082,1.16,.057,ink);
  polygon(g,[[-.31,.44],[.31,.44],[.36,.13],[.23,.056],[-.23,.056],[-.36,.13]],ink);
  polygon(g,[[-.265,.39],[.26,.39],[.297,.163],[-.3,.163]],
    ramp(g,0,.39,0,.145,['#82d3e1','#173e59']));
  stroke(g,[[-.17,.37],[.04,.37]],'#f9fdee',.024);
  for(const side of [-1,1]){
    rect(g,side*.5-.05,.22,.1,.15,ink);
    dot(g,side*.456,-.155,.035,ice);
  }
  g.restore();
}
function leg(g,env,i){
  const near=i===1,p=env.pose,k=i*2+1;
  const hit=env.state[8+5*i],accent=near?orange:'#49adac';
  const metal=ramp(g,0,0,0,1,['#94bac0','#e9f0ea']);
  for(let j=0;j<2;j++){
    g.save();body(g,p,k+j);
    const a=j?.103:.134;
    polygon(g,[[-a,.52],[a,.52],[a*.76,-.42],[.068,-.568],[-.074,-.568],[-a,-.32]],
      ramp(g,-a,0,a,0,near?['#8998a1','#f2eee2','#afbabe']:['#3c6168','#739392','#33555b']),ink,.034);
    rect(g,-a*.45,-.29,a*.8,.53,ink);
    rect(g,-a*.19,-.245,a*.38,.51,near?'#fbd6ac':metal);
    rect(g,-a,.15,a*2,.22,accent);
    if(j){
      rect(g,-.114,-.567,.228,.174,ink);
      rect(g,-.095,-.548,.19,.058,hit?ice:accent);
      if(hit)glow(g,0,-.55,.32,'#5affd3ca');
    }else pivot(g,0,-17/30,.18,accent);
    g.restore();
  }
}
function robot(g,env){
  leg(g,env,0);
  g.save();body(g,env.pose,0);
  polygon(g,[[-1,.3],[.2,.3],[1.133,.033],[1.133,-.267],[-1,-.267]],
    ramp(g,0,.31,0,-.27,['#fffbe9','#e0e6df','#a0b1b5']),ink,.046);
  polygon(g,[[-.99,.28],[-.52,.28],[-.58,-.25],[-.99,-.25]],orange);
  rect(g,-.98,-.24,2.094,.112,ink);
  for(let k=0;k<4;k++)stroke(g,[[-.46+k*.078,-.022],[-.417+k*.078,.16]],'#34424a',.046);
  polygon(g,[[.48,.107],[1.106,.009],[1.106,-.178],[.42,-.178]],ink);
  rect(g,.744,-.09,.29,.062,ice);
  dot(g,.58,-.04,.056,orange);
  dot(g,-.792,.03,.103,'#a6321e');
  dot(g,-.792,.03,.061,'#ffd6aa');
  g.restore();
  leg(g,env,1);
  g.save();body(g,env.pose,0);
  pivot(g,0,-8/30,.233,orange);
  g.restore();
}

function paint(g,env,w,h,paired=false){
  const [x,y]=env.pose,lunar=env.key==='lunar',floorY=floorAt(env,x);
  // Leave room above the hull for the side-by-side jet indicators even
  // when the vehicle starts directly under them on a phone.
  const climb=y-min(3.3,floorY);
  const vertical=paired?max(1,.773*h-33)/max(3.3,climb+1):h/max(5.1,(climb+1.56)/.773);
  const scale=lunar?min(vertical,w/max(5.9,abs(x-10)+5.6)):min(h/5.13,w/7.2);
  const cx=lunar?10+(x-10)*.53:x+.115*w/scale;
  const base=lunar?min(3.3,floorY,y-.08)-.227*h/scale:min(floorY,env.pose[1]-.25)-.253*h/scale;
  if(lunar)night(g,w,h,cx-10);else morning(g,w,h,x);
  const left=cx-w/(2*scale),right=cx+w/(2*scale);
  g.save();
  g.translate(w*.5,h+base*scale);g.scale(scale,-scale);g.translate(-cx,0);
  ground(g,env,left,right,lunar);
  if(lunar)pad(g,env);else markers(g,env,left,right,scale);
  const r=lunar?.84:1.04;
  oval(g,x,floorY-.055,r,.056,'#0b13238c');
  if(lunar)craft(g,env);else robot(g,env);
  g.restore();
}
export function boxStudio(holder){
  const canvas=document.createElement('canvas');
  canvas.className='cl-physical';
  const g=canvas.getContext('2d',{alpha:false});
  holder.prepend(canvas);
  let env;
  function render(){
    if(!env||holder.dataset.scene!==env.key)return;
    const w=holder.clientWidth,h=holder.clientHeight,r=min(2,devicePixelRatio);
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){
      canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
    }
    g.setTransform(r,0,0,r,0,0);g.lineJoin='round';g.lineCap='round';
    if(!env.pair){paint(g,env,w,h);return}
    for(let i=0;i<2;i++){
      const half=w/2;
      g.save();g.translate(half*i,0);
      g.beginPath();g.rect(0,0,half,h);g.clip();
      paint(g,env.pair[i],half,h,true);
      g.restore();
    }
    rect(g,Math.floor(w/2)-1,0,2,h,'#152322');
  }
  const watch=new ResizeObserver(render);
  watch.observe(holder);
  return {
    select(key){holder.dataset.scene=key},
    paint(current){env=current;render()},
    dispose(){watch.disconnect();canvas.remove()}
  };
}
