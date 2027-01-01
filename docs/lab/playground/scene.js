import {cfg} from './runtime.js';

const mint='#66edcf',orange='#ff9963',probe='#f9df77',wheel='#0b100f',ink='#121916';
const palette=[mint,orange];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function line(points){
  const p=new Path2D();
  for(const v of points)p.lineTo(v.x,v.y);
  return p;
}
function roads({centerline,leftBoundary:left,rightBoundary:right}){
  const fill=line(left);
  for(let i=right.length-1;i>=0;i--)fill.lineTo(right[i].x,right[i].y);
  fill.closePath();
  return {fill,line:line(centerline),sides:[line(left),line(right)],bounds:[...left,...right],
    start:centerline[0],end:centerline.at(-1)};
}
function surface(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return null;
  const dpr=clamp(devicePixelRatio||1,1,2);
  const W=Math.round(dpr*w),H=Math.round(dpr*h);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  const g=canvas.getContext('2d',{alpha:false});
  g.setTransform(W/w,0,0,H/h,0,0);
  const glow=g.createRadialGradient(w*.52,h*.46,0,w*.52,h*.46,w*.66);
  glow.addColorStop(0,'#243e36');glow.addColorStop(1,'#14251f');
  g.fillStyle=glow;g.fillRect(0,0,w,h);
  return {w,h,g};
}
// Pick a fixed, nearly horizontal camera from the supplied boundaries, independent
// of either policy. Short hairpins and long straights both use the available area.
function fit(road,w,h){
  let best;
  for(const degrees of [0,6,-6,12,-12,20,-20,30,-30,45,-45,60,-60,75,-75,90]){
    const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    let l=Infinity,r=-Infinity,b=Infinity,u=-Infinity;
    for(const v of road.bounds){
      const x=v.x*c+v.y*s,y=v.y*c-v.x*s;
      l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);u=Math.max(u,y);
    }
    const z=Math.min((w-45)/(r-l+1.35),(h-29)/(u-b+1.1));
    const score=z*(1-Math.abs(degrees)*.0016);
    if(!best||score>best.score){
      const X=(l+r)/2,Y=(b+u)/2;
      best={score,z,x:X*c-Y*s,y:X*s+Y*c,a,cx:w*.5,cy:h*.5};
    }
  }
  return best;
}
function screen({cx,cy,x,y,a,z},p){
  const c=Math.cos(a),s=Math.sin(a),dx=p.x-x,dy=p.y-y;
  return {x:cx+z*(c*dx+s*dy),y:cy-z*(c*dy-s*dx)};
}
function path(g,shape,color,width,dash=[]){
  g.lineWidth=width;g.strokeStyle=color;g.setLineDash(dash);g.stroke(shape);
  g.setLineDash([]);
}
function dot(g,x,y,r,color){
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=color;g.fill();
}
function round(g,x,y,w,h,r,color){
  g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=color;g.fill();
}
function finish(g,point,end){
  g.save();g.translate(point.x,point.y);g.rotate(point.theta);
  if(end){
    const size=3.6/12;
    for(let y=0;y<12;y++)for(let x=0;x<2;x++){
      g.fillStyle=(x+y)%2?'#fcf9ea':'#172121';
      g.fillRect((x-2)*size,y*size-1.8,size+.006,size+.006);
    }
  }else{
    g.fillStyle='#e7f4ed';g.fillRect(0,-1.8,.105,3.6);
    for(const y of [-1.2,.75])g.fillRect(.25,y,.07,.46);
  }
  g.restore();
}
function track(g,road,z){
  g.lineJoin='round';g.lineCap='butt';
  const k=1/z;
  path(g,road.fill,'#0b181780',Math.max(.76,5*k));
  g.fillStyle='#424c50';g.fill(road.fill);
  path(g,road.line,'#53606373',2.7);
  for(const edge of road.sides){
    path(g,edge,'#dddcd3',Math.max(.16,k*1.7));
    path(g,edge,'#bd684c',Math.max(.16,k*1.7),[1.05,1.05]);
  }
  path(g,road.line,'#f7f1d79c',Math.max(.049,k*.95),[.72,.49]);
  finish(g,road.start,false);finish(g,road.end,true);
}
function grid(g,view,w,h){
  const gap=view.z>12?1:5,n=Math.hypot(w,h)/view.z;
  const x=Math.round(view.x/gap)*gap,y=Math.round(view.y/gap)*gap;
  const p=new Path2D();
  for(let i=-Math.ceil(n/gap);i<=Math.ceil(n/gap);i++){
    p.moveTo(x+i*gap,y-n);p.lineTo(x+i*gap,y+n);
    p.moveTo(x-n,y+i*gap);p.lineTo(x+n,y+i*gap);
  }
  path(g,p,'#9ce0be13',.8/view.z);
}
function car(g,lane,color,z,detail){
  const pose=lane.pose;
  const k=1/z;
  g.save();
  g.translate(pose.x,pose.y);g.rotate(pose.yaw);
  const scale=detail?1:Math.max(1,9*k);
  g.scale(scale,scale);
  round(g,-.64,-.54,1.23,1.08,.19,'#0006');
  round(g,-.63,-.337,1.24,.674,.17,ink);
  round(g,-.573,-.29,1.092,.58,.135,color);
  round(g,-.43,-.228,.51,.456,.074,'#142624');
  round(g,-.4,-.183,.22,.366,.046,'#415453');
  for(const side of [1,-1]){
    const y=.4*side;
    round(g,-.38,y-.12,.76,.24,.068,wheel);
    round(g,-.348,y-.087,.697,.174,.035,'#313837');
    const distance=lane.travel[side===1?0:1],offset=distance%0.138;
    for(let i=0;i<=4;i++)round(g,-.328+offset+i*.138,y-.077,.035,.154,.012,'#798987');
    round(g,.275,side*.195-.035,.14,.07,.03,'#fff5cf');
    round(g,-.565,side*.179-.041,.058,.082,.018,'#fe5641');
  }
  dot(g,0,0,.115,'#091917');dot(g,0,0,.068,color);
  g.beginPath();g.moveTo(.13,-.12);g.lineTo(.34,0);g.lineTo(.13,.12);
  g.fillStyle=ink;g.fill();
  g.restore();
  if(!lane.now.after&&lane.now.probe){
    const p=lane.now.probe;
    const rod=line([pose,p]),beam=line([p,{x:p.px,y:p.py}]);
    path(g,rod,'#162322',.07+1.8*k);path(g,rod,color,Math.max(.045,k));
    path(g,beam,'#191d17',Math.max(.07,3*k));path(g,beam,probe,Math.max(.045,1.55*k));
    dot(g,p.px,p.py,Math.max(.056,1.9*k),'#fff9e0');
    dot(g,p.x,p.y,Math.max(.135,3.5*k),ink);dot(g,p.x,p.y,Math.max(.081,2.25*k),probe);
    dot(g,pose.x,pose.y,Math.max(.046,1.2*k),color);
  }
  if(lane.done&&!lane.result.metrics.pass){
    const p=new Path2D();p.arc(pose.x,pose.y,.92,0,Math.PI*2);
    path(g,p,'#ff806f',2.3*k);
  }
}
function paint({w,h,g},road,view,lanes,indices,local){
  g.save();
  g.translate(view.cx,view.cy);g.scale(view.z,-view.z);g.rotate(-view.a);g.translate(-view.x,-view.y);
  grid(g,view,w,h);track(g,road,view.z);
  for(const i of indices){
    const lane=lanes[i],p=line(local?lane.trail.slice(-120):lane.trail);
    if(lane.now.after)p.lineTo(lane.pose.x,lane.pose.y);
    path(g,p,'#151c1c85',3.4/view.z);
    path(g,p,palette[i],1.95/view.z,i?[.36,.17]:[]);
  }
  for(const i of indices)car(g,lanes[i],palette[i],view.z,local);
  g.restore();
}
function badge(g,pos,letter,color,w,h){
  if(pos.x<0||pos.x>w||pos.y<0||pos.y>h)return;
  const x=clamp(pos.x+(letter==='A'?-13:13),11,w-11),
    y=clamp(pos.y+(letter==='A'?pos.y<30?23:-23:pos.y>h-30?-23:23),11,h-11);
  g.beginPath();g.moveTo(pos.x,pos.y);g.lineTo(x,y);g.lineWidth=1.3;g.strokeStyle=color;g.stroke();
  round(g,x-10,y-9,20,18,6,ink);round(g,x-9,y-8,18,16,5,color);
  g.textAlign='center';g.textBaseline='middle';g.fillStyle=ink;
  g.font='bold 11px system-ui';g.fillText(letter,x,y+.5);
}
function scaleBar({w,h,g},z){
  const meters=[10,5,2,1,.5].find(n=>n*z<w*.17)||.5;
  const x=12,y=h-8,width=z*meters;
  g.save();g.strokeStyle='#e6eee9';g.lineWidth=1;
  g.beginPath();g.moveTo(x,y-3);g.lineTo(x,y);g.lineTo(x+width,y);g.lineTo(x+width,y-3);g.stroke();
  g.font='10px ui-monospace,monospace';g.textAlign='left';g.fillStyle='#e6eee9';
  g.fillText(meters+' m',x,y-5);g.restore();
}
const signed=(n,d=2)=>n==null?'—':(n>=0?'+':'−')+Math.abs(n).toFixed(d);
const put=(el,s)=>{if(el.textContent!==s)el.textContent=s};
export function scene(q,t,signal,focus){
  const map=q('.lp-map'),mode=q('.lp-mapmode'),clock=q('.elapsed');
  const cards=['.lp-a','.lp-b'].map((sel,i)=>{
    const card=q(sel),button=card.querySelector('.lp-zoom'),pick=card.querySelector('.lp-focus');
    button.onclick=pick.onclick=()=>focus(i);
    return {card,pick,button,canvas:button.querySelector('canvas'),label:button.querySelector('span'),
      speed:card.querySelector('.lp-speed'),values:card.querySelectorAll('output'),bar:card.querySelector('.lp-meter')};
  });
  let current,geometry,road,frame,zoom=false;
  function update(){
    if(!current||signal.aborted)return;
    const pair=current,{lanes}=pair;
    const board=surface(map);
    if(!board)return;
    if(geometry!==pair.scene.trackGeometry){
      geometry=pair.scene.trackGeometry;road=roads(geometry);frame=null;
      put(q('.lp-length'),geometry.totalLength.toFixed(1)+' m');
    }
    const {g,w,h}=board;
    const usable=h-17;
    if(!frame||frame.w!==w||frame.h!==h)frame={w,h,...fit(road,w,usable)};
    const pose=pair.active.pose;
    const view=zoom?{x:pose.x,y:pose.y,a:pose.yaw,cx:w*.36,cy:h/2,z:Math.min(w/13,h/8)}:frame;
    const order=pair.focus?[0,1]:[1,0];
    paint(board,road,view,lanes,order,false);
    for(const i of order)badge(g,screen(view,lanes[i].pose),i?'B':'A',palette[i],w,usable);
    scaleBar(board,view.z);
    put(clock,(pair.tick*cfg.dt).toFixed(2)+' s');
    cards.forEach(({card,pick,button,canvas,label,speed,values,bar},i)=>{
      const lane=lanes[i],{now:s,pose:p}=lane;
      const selected=pair.focus===i;
      card.classList.toggle('lp-chosen',selected);
      pick.setAttribute('aria-pressed',String(selected));
      button.setAttribute('aria-pressed',String(selected));
      const v=(p.left+p.right)/2;
      put(speed,v.toFixed(2)+' m/s');
      const given=s.command,request=given?(given[1]-given[0])/cfg.width:null;
      const actual=(p.right-p.left)/cfg.width;
      const ends=lane.done?lane.result.metrics:null;
      put(values[0],signed(!s.after?s.probe?.e:null));
      put(values[1],signed(!s.after?s.at.e:null));
      const precision=card.clientWidth<168?2:3;
      put(values[2].firstElementChild,signed(request,precision));
      put(values[2].lastElementChild,signed(actual,precision));
      const lag=request==null?0:Math.abs(request-actual);
      values[2].parentNode.classList.toggle('lp-gap',lag>.15);
      for(const [el,value] of [[bar.firstElementChild,request],[bar.lastElementChild,actual]]){
        el.hidden=value==null;
        if(value!=null)el.style.left=clamp(50+47*value/cfg.maxYaw,2,98)+'%';
      }
      const delta=bar.children[1];
      delta.hidden=lag<=.15;
      if(!delta.hidden){
        const a=parseFloat(bar.firstElementChild.style.left),b=parseFloat(bar.lastElementChild.style.left);
        delta.style.left=Math.min(a,b)+'%';delta.style.width=Math.abs(a-b)+'%';
      }
      card.classList.toggle('lp-out',!!ends&&!ends.pass);
      const numeric=lanes[1].device?(i?t('Device','本机'):t('V8 ref.','V8 参考')):'';
      const flag=ends?(ends.pass?t('Finish','完赛'):ends.reason==='out_of_bounds'?t('Out','出界'):ends.reason)+' · '+ends.time.toFixed(2)+' s':numeric;
      put(label,flag);
      label.hidden=!flag;
      const board=surface(canvas);
      if(!board)return;
      const probe=s.after?null:s.probe;
      const offset=probe?(probe.py-p.y)*Math.cos(p.yaw)-(probe.px-p.x)*Math.sin(p.yaw):0;
      const z=Math.min(board.w/5.3,board.h/Math.max(3.4,Math.abs(offset)+1.75));
      const local={x:p.x,y:p.y,a:p.yaw,cx:board.w*.36,cy:board.h*.5+offset*z*.44,z};
      paint(board,road,local,lanes,[i],true);
    });
  }
  function toggle(){
    zoom=!zoom;mode.setAttribute('aria-pressed',String(zoom));
    put(mode,zoom?t('Full track','全景'):t('Follow','跟车'));
    update();
  }
  mode.onclick=toggle;
  mode.textContent=t('Follow','跟车');
  function compact(){
    for(const picker of [q('.lp-family'),q('.lp-a select'),q('.lp-b select')]){
      const family=picker.classList.contains('lp-family');
      const narrow=family?map.clientWidth<418:picker.parentNode.clientWidth<182;
      for(const item of picker.options){
        if(family&&item.value!=='line')continue;
        item.title||=item.text;
        const text=narrow?(family?t('Line','循迹'):item.value):item.title;
        if(item.text!==text)item.text=text;
      }
    }
  }
  const observer=new ResizeObserver(()=>{compact();update()});
  observer.observe(map);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  return pair=>{if(current!==pair)compact();current=pair;update()};
}
