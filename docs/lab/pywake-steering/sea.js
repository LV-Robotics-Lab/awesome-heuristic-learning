// The farm plane is linear in rotor diameters. The turbine glyphs are enlarged
// for readability. Only the field returned by the environment drives the ribbons.
const rad=Math.PI/180;
const nodes=Array.from({length:20},(_,i)=>(10**(1.1*i/19)-1)/(10**1.1-1));
function drift(bend,d){
  let total=0,prev=Math.tan(bend);
  for(let i=1;i<20;i++){
    const g=Math.tan(bend/(1+.1*d*nodes[i])**2);
    total+=d*(nodes[i]-nodes[i-1])*(prev+g)/2;
    prev=g;
  }
  return total;
}
function stroke(c,a,b,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();
  c.moveTo(...a);c.lineTo(...b);c.stroke();
}
function fill(c,color,points){
  c.fillStyle=color;
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
  c.closePath();c.fill();
}
function dot(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function sea(c,w,h){
  const grad=c.createLinearGradient(0,0,w*.26,h);
  grad.addColorStop(0,'#194555');grad.addColorStop(.52,'#113d4c');grad.addColorStop(1,'#0c2735');
  c.fillStyle=grad;c.fillRect(0,0,w,h);
  let state=912;
  const draw=()=>{state=state*16807%2147483647;return state/2147483647};
  c.lineCap='round';
  for(let i=0;i<w*h/110;i++){
    const x=draw()*w,y=draw()*h,s=1+draw()**2*9;
    stroke(c,[x,y],[x+s,y-.15*s],draw()>.5?'#9bedec15':'#09272d27',.38+draw()*.7);
  }
}
function blades(c,x,y,s,h,phase,active,off){
  // Orthographic projection with north up and a slight view from the south.
  const z=s*1.85,r=s*.91,dx=Math.sin(h),dy=-Math.cos(h)*.72;
  c.save();c.translate(x,y);
  c.beginPath();c.ellipse(0,0,.48*s,.19*s,0,0,2*Math.PI);c.fillStyle='#bdf5ed55';c.fill();
  stroke(c,[0,0],[s*.86,s*.31],'#04172470',s*.26);
  stroke(c,[0,0],[0,-z],'#5f94a1',Math.max(2,s*.23));
  stroke(c,[-s*.05,0],[-s*.05,-z],'#d4eeef',Math.max(1.2,s*.12));
  stroke(c,[0,0],[0,-s*.34],active?'#ff8a4b':'#edb363',Math.max(2,s*.23));
  c.translate(0,-z);
  stroke(c,[-dx*.37*s,-dy*.37*s],[dx*.16*s,dy*.16*s],active?'#ff8951':'#8cafbd',Math.max(2.6,s*.37));
  c.translate(s*.18*dx,s*.18*dy);
  const flat=Math.cos(h),tilt=.72*Math.sin(h);
  for(let j=0;j<3;j++){
    const a=phase+j*2*Math.PI/3;
    const xy=(u,v)=>{
      const px=u*Math.cos(a)-v*Math.sin(a),py=u*Math.sin(a)+v*Math.cos(a);
      return [r*px*flat,r*(px*tilt+.694*py)];
    };
    const edge=xy(1,0);
    stroke(c,[0,.6],[edge[0],edge[1]+.6],'#07263688',Math.max(1.65,s*.17));
    stroke(c,[0,0],edge,off?'#9badb7':active?'#ffdeba':'#ecfbfc',Math.max(1,s*.092));
    fill(c,off?'#9dadb6':active?'#ffd1a5':'#fff',[xy(.06,0),xy(.31,-.115),edge,xy(.2,.044)]);
    if(s>11)stroke(c,xy(.91,0),edge,'#ef855f',1.35);
  }
  dot(c,0,0,Math.max(1.7,s*.15),active?'#ff7134':'#e6f9f9');
  if(s>9)dot(c,.1,-.2,s*.078,off?'#2b5361':'#ff934f');
  c.restore();
}

export function offshore(canvas,choose,signal){
  const c=canvas.getContext('2d');
  const bed=document.createElement('canvas');
  let marks=[],turn=-.55,zoom=1,sc,held=0;
  function render(frame){
    sc=frame;
    if(!frame)return;
    const {layout,wind,heading,field,selected,cycle}=frame;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const res=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==Math.round(res*w)||canvas.height!==Math.round(res*h)){
      bed.width=canvas.width=Math.round(res*w);bed.height=canvas.height=Math.round(res*h);
      const b=bed.getContext('2d');b.scale(res,res);sea(b,w,h);
    }
    c.setTransform(res,0,0,res,0,0);c.drawImage(bed,0,0,w,h);c.lineCap='round';
    const pos=layout.pos,az=turn;
    function orient([x,y]){return [x*Math.cos(az)-y*Math.sin(az),-.72*(x*Math.sin(az)+y*Math.cos(az))]}
    const local=pos.map(orient);
    const min=([x,y],p)=>[Math.min(x,p[0]),Math.min(y,p[1])];
    const max=([x,y],p)=>[Math.max(x,p[0]),Math.max(y,p[1])];
    const [x0,y0]=local.reduce(min),[x1,y1]=local.reduce(max);
    const pad=w<395?28:52,head=h<240?51:60;
    const unit=Math.min((w-pad*2)/(x1-x0),(h-head-21)/(y1-y0))*zoom;
    const sz=Math.max(4.7,Math.min(unit*1.18,w<435?14:18,h/14));
    const map=([x,y])=>[w/2+(x-(x0+x1)*.5)*unit,(h+head-21)*.5+(y-(y0+y1)*.5)*unit];
    marks=local.map(map);
    if(field){
      const theta=wind*rad;
      const down=[-Math.sin(theta),-Math.cos(theta)],side=[Math.cos(theta),-Math.sin(theta)];
      const d=orient(down),o=orient(side);
      const drawWake=(i)=>{
        const [x,y]=marks[i],ct=field.ct[i];
        if(ct<.075)return;
        const highlight=i===selected,start=highlight?'255,176,87':'101,232,219';
        const tail=Math.min(22,Math.hypot(x1-x0,(y1-y0)/.72));
        const lines=Array.from({length:31},(_,k)=>{
          const dx=k*tail/30,dy=-drift(field.bend[i],dx),sigma=field.radius[i]+field.grow[i]*dx;
          const point=a=>[x+unit*(d[0]*dx+o[0]*(dy+sigma*a)),y+unit*(d[1]*dx+o[1]*(dy+sigma*a))];
          return [point(0),point(1),point(-1),point(2),point(-2)];
        });
        const [ex,ey]=lines.at(-1)[0],g=c.createLinearGradient(x,y,ex,ey);
        const alpha=Math.min(1,ct/.75)*(highlight?.47:.24);
        g.addColorStop(0,'rgba('+start+','+alpha+')');
        g.addColorStop(.48,'rgba('+start+','+(alpha*.45)+')');
        g.addColorStop(1,'rgba('+start+',0)');
        for(const a of [3,1])fill(c,g,lines.map(l=>l[a]).concat(lines.map(l=>l[a+1]).reverse()));
        if(highlight){
          c.beginPath();for(const line of lines)c.lineTo(...line[0]);
          c.strokeStyle='#ffca87bd';c.setLineDash([4,5]);c.lineWidth=1.1;c.stroke();c.setLineDash([]);
        }
      };
      for(let i=0;i<pos.length;i++)if(i!==selected)drawWake(i);
      drawWake(selected);
    }
    const order=marks.map((p,i)=>i).sort((i,j)=>marks[i][1]-marks[j][1]);
    for(const i of order){
      const [x,y]=marks[i],active=i===selected;
      const off=field&&field.power[i]<=.00001;
      if(active){
        c.beginPath();c.ellipse(x,y,sz*1.22,sz*.79,0,0,Math.PI*2);
        c.strokeStyle='#ffac6c';c.lineWidth=1.6;c.stroke();
      }
      const phi=(heading?.[i]??wind)*rad-az;
      blades(c,x,y,sz,phi,i*7.61+(off?0:cycle*.81),active,off);
      if(off)dot(c,x,y,2,'#ff9973');
    }
    const [x,y]=marks[selected];
    c.font='600 11px ui-monospace, monospace';c.textAlign='center';c.textBaseline='middle';
    const id='T'+(selected+1),wide=c.measureText(id).width+10,yy=y>h-29?y-sz*2.7-9:y+12;
    c.fillStyle='#ffbe85';c.beginPath();c.roundRect(x-wide/2,yy-8,wide,16,4);c.fill();c.fillStyle='#122630';c.fillText(id,x,yy+.5);
    // Direction of travel on the compass, separated from the "from" measurement.
    if(Number.isFinite(wind)){
      c.save();c.translate(w-27,29);
      dot(c,0,0,19,'#06232bd9');
      c.rotate(wind*rad-az);
      fill(c,'#adf1db',[[0,14],[-6,0],[0,3],[6,0]]);
      stroke(c,[0,-11],[0,6],'#adf1db',2);
      c.restore();
    }
  }
  function pick(e){
    const r=canvas.getBoundingClientRect();
    return marks.map(([x,y],i)=>[i,Math.min(Math.hypot(x-e.clientX+r.left,y-e.clientY+r.top),
      Math.hypot(x-e.clientX+r.left,y-e.clientY+r.top-14))]).sort((a,b)=>a[1]-b[1])[0];
  }
  let anchor;
  canvas.addEventListener('pointerdown',e=>{
    if(!marks.length)return;
    canvas.setPointerCapture(e.pointerId);anchor=e.clientX;held=turn;
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if(anchor==null)return;
    if(Math.abs(e.clientX-anchor)>3){turn=held-(e.clientX-anchor)*.009;render(sc)}
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    if(anchor==null)return;
    const point=pick(e);
    if(point&&Math.abs(e.clientX-anchor)<5&&point[1]<32)choose(point[0]);
    anchor=undefined;
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>{anchor=undefined},{signal});
  const resize=new ResizeObserver(()=>render(sc));resize.observe(canvas);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return {render,home(){turn=-.55;zoom=1;render(sc)}};
}
